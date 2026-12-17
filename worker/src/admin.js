// Admin API: one summary of every aggregate for a date range and the period before it.
// Read-only. Auth is checked in index.ts before any of this runs.

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function addDays(day, n) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Validated range; defaults to the last 28 days ending today. Max 400 days. */
export function rangeFrom(params, today) {
  let to = params.get('to');
  let from = params.get('from');
  if (!to || !DAY.test(to) || to > today) to = today;
  if (!from || !DAY.test(from) || from > to) from = addDays(to, -27);
  if (addDays(from, 400) < to) from = addDays(to, -400);
  const span = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
  return { from, to, prevFrom: addDays(from, -span), prevTo: addDays(from, -1), days: span };
}

const Q = {
  daily: `SELECT day, SUM(views) AS views, SUM(entries) AS visits FROM pageviews WHERE day BETWEEN ?1 AND ?2 GROUP BY day ORDER BY day`,
  visitorsDaily: `SELECT day, SUM(n) AS visitors FROM events WHERE kind = 'visitor' AND day BETWEEN ?1 AND ?2 GROUP BY day`,
  kinds: `SELECT kind, SUM(n) AS n FROM events WHERE day BETWEEN ?1 AND ?2 GROUP BY kind`,
  pageTotals: `SELECT SUM(views) AS views, SUM(entries) AS visits FROM pageviews WHERE day BETWEEN ?1 AND ?2`,
  searchTotal: `SELECT SUM(n) AS n FROM searches WHERE day BETWEEN ?1 AND ?2`,
  pages: `SELECT path, SUM(views) AS views, SUM(entries) AS entries FROM pageviews WHERE day BETWEEN ?1 AND ?2
          GROUP BY path ORDER BY views DESC LIMIT 60`,
  files: `SELECT target AS id, SUM(CASE WHEN kind = 'open' THEN n ELSE 0 END) AS opens,
                 SUM(CASE WHEN kind = 'download' THEN n ELSE 0 END) AS downloads
          FROM events WHERE kind IN ('open', 'download') AND day BETWEEN ?1 AND ?2
          GROUP BY target ORDER BY opens + downloads DESC LIMIT 60`,
  sources: `SELECT source, medium, SUM(visits) AS visits FROM sources WHERE day BETWEEN ?1 AND ?2
            GROUP BY source, medium ORDER BY visits DESC LIMIT 40`,
  campaigns: `SELECT source, medium, campaign, SUM(visits) AS visits FROM sources
              WHERE campaign != '' AND day BETWEEN ?1 AND ?2 GROUP BY source, medium, campaign ORDER BY visits DESC LIMIT 40`,
  audience: `SELECT dim, value, SUM(n) AS n FROM audience WHERE day BETWEEN ?1 AND ?2 GROUP BY dim, value ORDER BY n DESC`,
  searches: `SELECT query, SUM(n) AS n, SUM(zero) AS zero FROM searches WHERE day BETWEEN ?1 AND ?2
             GROUP BY query ORDER BY n DESC LIMIT 80`,
  impressions: `SELECT target, SUM(CASE WHEN kind = 'imp' THEN n ELSE 0 END) AS imp,
                       SUM(CASE WHEN kind = 'iclick' THEN n ELSE 0 END) AS clicks
                FROM events WHERE kind IN ('imp', 'iclick') AND day BETWEEN ?1 AND ?2
                GROUP BY target ORDER BY imp DESC LIMIT 100`,
  actions: `SELECT kind, target, SUM(n) AS n FROM events WHERE kind IN ('share', 'promo', 'qotd', 'install', 'outbound', 'mentor')
            AND day BETWEEN ?1 AND ?2 GROUP BY kind, target ORDER BY n DESC LIMIT 80`,
  vitals: `SELECT metric, SUM(good) AS good, SUM(ni) AS ni, SUM(poor) AS poor, SUM(total) / SUM(n) AS avg
           FROM vitals WHERE day BETWEEN ?1 AND ?2 GROUP BY metric`,
  vitalPages: `SELECT path, metric, SUM(good) AS good, SUM(ni) AS ni, SUM(poor) AS poor, SUM(total) / SUM(n) AS avg, SUM(n) AS n
               FROM vitals WHERE metric IN ('LCP', 'INP', 'CLS') AND day BETWEEN ?1 AND ?2
               GROUP BY path, metric HAVING SUM(n) >= 5 ORDER BY (SUM(poor) + SUM(ni)) * 1.0 / SUM(n) DESC LIMIT 30`,
  gscDaily: `SELECT day, clicks, impressions, position FROM gsc_daily WHERE day BETWEEN ?1 AND ?2 ORDER BY day`,
  gscTotals: `SELECT SUM(clicks) AS clicks, SUM(impressions) AS impressions,
                     SUM(position * impressions) / NULLIF(SUM(impressions), 0) AS position
              FROM gsc_daily WHERE day BETWEEN ?1 AND ?2`,
  gscQueries: `SELECT query, SUM(clicks) AS clicks, SUM(impressions) AS impressions,
                      SUM(position * impressions) / SUM(impressions) AS position
               FROM gsc_rows WHERE day BETWEEN ?1 AND ?2 GROUP BY query ORDER BY clicks DESC, impressions DESC LIMIT 80`,
  gscPages: `SELECT page, SUM(clicks) AS clicks, SUM(impressions) AS impressions,
                    SUM(position * impressions) / SUM(impressions) AS position
             FROM gsc_rows WHERE day BETWEEN ?1 AND ?2 GROUP BY page ORDER BY clicks DESC, impressions DESC LIMIT 60`,
  // Seen often, rarely clicked, ranking just off the top: the cheapest search wins.
  gscOpportunities: `SELECT query, page, SUM(clicks) AS clicks, SUM(impressions) AS impressions,
                            SUM(position * impressions) / SUM(impressions) AS position
                     FROM gsc_rows WHERE day BETWEEN ?1 AND ?2 GROUP BY query, page
                     HAVING SUM(impressions) >= 20 AND position BETWEEN 3.5 AND 20
                     ORDER BY impressions DESC LIMIT 40`,
  meta: `SELECT key, value FROM meta`,
};

const all = async (db, sql, ...args) => (await db.prepare(sql).bind(...args).all()).results ?? [];
const one = async (db, sql, ...args) => (await all(db, sql, ...args))[0] ?? {};

async function totals(db, from, to) {
  const [pt, kinds, s] = await Promise.all([one(db, Q.pageTotals, from, to), all(db, Q.kinds, from, to), one(db, Q.searchTotal, from, to)]);
  const k = Object.fromEntries(kinds.map((r) => [r.kind, r.n]));
  return {
    views: pt.views ?? 0, visits: pt.visits ?? 0, visitors: k.visitor ?? 0,
    opens: k.open ?? 0, downloads: k.download ?? 0, mentor: k.mentor ?? 0, shares: k.share ?? 0,
    searches: s.n ?? 0, impressions: k.imp ?? 0, impClicks: k.iclick ?? 0,
  };
}

export async function summary(db, r) {
  const [cur, prev, daily, visitors, pages, files, sources, campaigns, audience, searches, impressions, actions,
    vitals, vitalPages, gscDaily, gscCur, gscPrev, gscQueries, gscPages, gscOpp, meta] = await Promise.all([
    totals(db, r.from, r.to), totals(db, r.prevFrom, r.prevTo),
    all(db, Q.daily, r.from, r.to), all(db, Q.visitorsDaily, r.from, r.to),
    all(db, Q.pages, r.from, r.to), all(db, Q.files, r.from, r.to),
    all(db, Q.sources, r.from, r.to), all(db, Q.campaigns, r.from, r.to), all(db, Q.audience, r.from, r.to),
    all(db, Q.searches, r.from, r.to), all(db, Q.impressions, r.from, r.to), all(db, Q.actions, r.from, r.to),
    all(db, Q.vitals, r.from, r.to), all(db, Q.vitalPages, r.from, r.to),
    all(db, Q.gscDaily, r.from, r.to), one(db, Q.gscTotals, r.from, r.to), one(db, Q.gscTotals, r.prevFrom, r.prevTo),
    all(db, Q.gscQueries, r.from, r.to), all(db, Q.gscPages, r.from, r.to), all(db, Q.gscOpportunities, r.from, r.to),
    all(db, Q.meta),
  ]);
  // Fill every day of the range so charts have no gaps.
  const byDay = new Map(daily.map((d) => [d.day, d]));
  const vByDay = new Map(visitors.map((d) => [d.day, d.visitors]));
  const series = [];
  for (let d = r.from; d <= r.to; d = addDays(d, 1))
    series.push({ day: d, views: byDay.get(d)?.views ?? 0, visits: byDay.get(d)?.visits ?? 0, visitors: vByDay.get(d) ?? 0 });
  const aud = {};
  for (const a of audience) (aud[a.dim] ??= []).push({ value: a.value, n: a.n });
  const m = Object.fromEntries(meta.map((x) => [x.key, x.value]));
  return {
    range: r, generated: new Date().toISOString(), demo: false,
    totals: cur, prev, daily: series, pages, files, sources, campaigns, audience: aud,
    searches, impressions, actions, vitals: { metrics: vitals, pages: vitalPages },
    gsc: {
      configured: m.gsc_property ? true : false, lastSync: m.gsc_last_sync ?? null, lastError: m.gsc_last_error ?? null,
      daily: gscDaily, totals: gscCur, prev: gscPrev, queries: gscQueries, pages: gscPages, opportunities: gscOpp,
    },
  };
}
