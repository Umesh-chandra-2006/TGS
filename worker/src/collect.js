// Turns one analytics beacon into aggregate counter updates. Pure functions (no Worker APIs),
// so tests can run them in Node. Nothing here stores or returns an identifier: the output is
// "add N to this day's counter" statements only.

export const KINDS = new Set(['open', 'download', 'mentor', 'share', 'install', 'qotd', 'promo', 'outbound', 'imp', 'iclick']);
export const METRICS = {
  // [good up to, needs improvement up to]; above = poor. Google's Core Web Vitals thresholds.
  LCP: [2500, 4000],
  INP: [200, 500],
  CLS: [0.1, 0.25],
  FCP: [1800, 3000],
  TTFB: [800, 1800],
};
const TARGET = /^[a-z0-9][a-z0-9:_./-]{0,119}$/;
const SEARCH_ENGINES = /(^|\.)(google|bing|duckduckgo|yahoo|yandex|ecosia|baidu|startpage)\./;
const SOCIAL = /(^|\.)(whatsapp|wa\.me|facebook|fb|instagram|t\.co|twitter|x\.com|telegram|t\.me|youtube|linkedin|reddit|quora|pinterest|snapchat|sharechat|kooapp)/;
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|monitor|curl|wget|python|axios|node-fetch|go-http/i;

export const istDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);

export function isBot(ua = '') {
  return !ua || BOT.test(ua);
}

export function deviceOf(ua = '') {
  if (/iPad|Tablet|(Android(?!.*Mobile))/i.test(ua)) return 'tablet';
  if (/Mobi|iPhone|Android/i.test(ua)) return 'mobile';
  return 'desktop';
}

/** "/notes/x/?a=1#b" -> "/notes/x/". Rejects anything that is not a plain site path. */
export function cleanPath(p) {
  if (typeof p !== 'string' || !p.startsWith('/') || p.startsWith('//')) return null;
  const path = p.split(/[?#]/)[0].slice(0, 160);
  return /^\/[a-zA-Z0-9/_.-]*$/.test(path) ? path : null;
}

const clip = (s, n) => (typeof s === 'string' ? s.trim().toLowerCase().slice(0, n) : '');
const tag = (s) => clip(s, 60).replace(/[^a-z0-9 _.+-]/g, '').replace(/\s+/g, '-');

/** Source / medium / campaign for a visit, from UTM tags first, then the referrer's host. */
export function sourceOf(refHost, utm, ownHost) {
  const host = clip(refHost, 100).replace(/^www\./, '').replace(/^m\./, '');
  if (utm && (utm.s || utm.m || utm.c)) {
    return { source: tag(utm.s) || host || 'direct', medium: tag(utm.m) || 'campaign', campaign: tag(utm.c) };
  }
  if (!host || (ownHost && host === ownHost.replace(/^www\./, ''))) return { source: 'direct', medium: 'none', campaign: '' };
  const engine = SEARCH_ENGINES.exec(host);
  if (engine) return { source: engine[2], medium: 'organic', campaign: '' };
  if (SOCIAL.test(host)) return { source: host, medium: 'social', campaign: '' };
  return { source: host, medium: 'referral', campaign: '' };
}

/**
 * Cleans a search query. Returns null for anything that could be personal: e-mail addresses,
 * phone-like digit runs, or long free text.
 */
export function cleanQuery(q) {
  if (typeof q !== 'string') return null;
  const s = q.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
  if (s.length < 2 || s.length > 60) return null;
  if (/@|\d{5,}|https?:|www\./.test(s)) return null;
  return s;
}

export function bucket(metric, value) {
  const t = METRICS[metric];
  if (!t || typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 600000) return null;
  return value <= t[0] ? 'good' : value <= t[1] ? 'ni' : 'poor';
}

const up = (sql) => sql; // marker for readability
const SQL = {
  pv: up(`INSERT INTO pageviews (day, path, views, entries) VALUES (?1, ?2, 1, ?3)
          ON CONFLICT (day, path) DO UPDATE SET views = views + 1, entries = entries + ?3`),
  ev: up(`INSERT INTO events (day, kind, target, n) VALUES (?1, ?2, ?3, ?4)
          ON CONFLICT (day, kind, target) DO UPDATE SET n = n + ?4`),
  src: up(`INSERT INTO sources (day, source, medium, campaign, visits) VALUES (?1, ?2, ?3, ?4, 1)
           ON CONFLICT (day, source, medium, campaign) DO UPDATE SET visits = visits + 1`),
  aud: up(`INSERT INTO audience (day, dim, value, n) VALUES (?1, ?2, ?3, 1)
           ON CONFLICT (day, dim, value) DO UPDATE SET n = n + 1`),
  q: up(`INSERT INTO searches (day, query, n, zero) VALUES (?1, ?2, 1, ?3)
         ON CONFLICT (day, query) DO UPDATE SET n = n + 1, zero = zero + ?3`),
  vit: up(`INSERT INTO vitals (day, path, metric, good, ni, poor, total, n) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 1)
           ON CONFLICT (day, path, metric) DO UPDATE SET good = good + ?4, ni = ni + ?5, poor = poor + ?6, total = total + ?7, n = n + 1`),
};

/**
 * @param {any} body  the beacon payload (see src/scripts/analytics.ts)
 * @param {{ ua?: string, country?: string, ownHost?: string, day?: string }} meta  request facts
 * @returns {{ sql: string, args: any[] }[]}  statements to run; empty when the beacon is ignored
 */
export function statementsFor(body, meta = {}) {
  if (!body || typeof body !== 'object' || isBot(meta.ua)) return [];
  const path = cleanPath(body.p);
  if (!path) return [];
  const day = meta.day ?? istDay();
  const out = [];
  const add = (sql, ...args) => out.push({ sql, args });

  if (body.t === 'pv') {
    const entry = body.v === 1 ? 1 : 0;
    add(SQL.pv, day, path, entry);
    if (body.n === 1) add(SQL.ev, day, 'visitor', '', 1);
    if (entry) {
      const s = sourceOf(typeof body.r === 'string' ? body.r : '', body.u, meta.ownHost);
      add(SQL.src, day, s.source || 'direct', s.medium, s.campaign);
      add(SQL.aud, day, 'device', deviceOf(meta.ua));
      if (meta.country && /^[A-Z]{2}$/.test(meta.country)) add(SQL.aud, day, 'country', meta.country);
      if (typeof body.l === 'string' && /^[a-z]{2}$/.test(body.l)) add(SQL.aud, day, 'lang', body.l);
      if (body.th === 'dark' || body.th === 'light') add(SQL.aud, day, 'theme', body.th);
    }
    return out;
  }

  if (body.t !== 'ev') return [];
  // Events: [[kind, target, count], ...]
  const counts = new Map();
  for (const e of Array.isArray(body.e) ? body.e.slice(0, 40) : []) {
    if (!Array.isArray(e)) continue;
    const [kind, target = '', n = 1] = e;
    if (!KINDS.has(kind) || (target !== '' && !TARGET.test(target))) continue;
    const k = `${kind}\u0000${target}`;
    counts.set(k, Math.min(50, (counts.get(k) ?? 0) + Math.max(1, Math.min(50, Number(n) | 0 || 1))));
  }
  // Impressions: targets shown on screen at least once on this page view.
  for (const target of Array.isArray(body.i) ? [...new Set(body.i)].slice(0, 60) : []) {
    if (typeof target === 'string' && TARGET.test(target)) counts.set(`imp\u0000${target}`, 1);
  }
  for (const [k, n] of counts) {
    const [kind, target] = k.split('\u0000');
    add(SQL.ev, day, kind, target, n);
  }
  if (Array.isArray(body.q)) {
    const query = cleanQuery(body.q[0]);
    if (query) add(SQL.q, day, query, Number(body.q[1]) === 0 ? 1 : 0);
  }
  if (body.w && typeof body.w === 'object') {
    for (const [metric, value] of Object.entries(body.w)) {
      const b = bucket(metric, value);
      if (b) add(SQL.vit, day, path, metric, +(b === 'good'), +(b === 'ni'), +(b === 'poor'), Math.round(value * 1000) / 1000);
    }
  }
  return out;
}
