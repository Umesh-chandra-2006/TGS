// Demo data for the admin panel: plausible, clearly labelled numbers built from the real
// catalogue, so the panel can be explored before the Worker and Search Console are connected.
// Seeded, so the same range always shows the same numbers.
import type { Summary, SiteData, Totals } from './types';

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const addDays = (d: string, n: number) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};

export function demoSummary(data: SiteData, from: string, to: string): Summary {
  const days: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  const span = days.length;
  const prevFrom = addDays(from, -span);
  const prevTo = addDays(from, -1);
  const dayIndex = (d: string) => Math.round((Date.parse(d) - Date.parse('2026-01-01')) / 86400000);

  // Traffic grows slowly, dips on Sundays, has noise.
  const visitsOn = (d: string) => {
    const r = rng(dayIndex(d) * 7919)();
    const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
    return Math.round((180 + dayIndex(d) * 0.9) * (dow === 0 ? 0.7 : dow === 6 ? 0.85 : 1) * (0.85 + r * 0.3));
  };
  const daily = days.map((day) => {
    const visits = visitsOn(day);
    return { day, visits, views: Math.round(visits * 3.1), visitors: Math.round(visits * 0.72) };
  });
  const sum = (k: 'views' | 'visits' | 'visitors', list = daily) => list.reduce((a, d) => a + d[k], 0);
  const prevDaily = [] as typeof daily;
  for (let d = prevFrom; d <= prevTo; d = addDays(d, 1)) {
    const visits = visitsOn(d);
    prevDaily.push({ day: d, visits, views: Math.round(visits * 3.1), visitors: Math.round(visits * 0.72) });
  }
  const r = rng(dayIndex(from) * 31 + span);
  const totalsFor = (list: typeof daily, k: number): Totals => {
    const v = sum('visits', list);
    return {
      views: sum('views', list), visits: v, visitors: sum('visitors', list),
      opens: Math.round(v * 0.9 * k), downloads: Math.round(v * 0.35 * k), mentor: Math.round(v * 0.02 * k),
      shares: Math.round(v * 0.05 * k), searches: Math.round(v * 0.18 * k), impressions: Math.round(v * 6 * k), impClicks: Math.round(v * 0.8 * k),
    };
  };
  const totals = totalsFor(daily, 1);
  const prev = totalsFor(prevDaily, 0.93);

  const ids = Object.keys(data.resources);
  const pick = <T,>(list: T[], n: number) => [...list].sort(() => r() - 0.5).slice(0, n);
  const zipf = (n: number, total: number) => {
    const w = Array.from({ length: n }, (_, i) => 1 / (i + 1) ** 0.9);
    const ws = w.reduce((a, b) => a + b, 0);
    return w.map((x) => Math.max(1, Math.round((x / ws) * total)));
  };

  const pagePaths = ['/', ...data.courses.map((c) => `/courses/${c.slug}/`), '/library/', '/practice/', '/updates/', ...pick(ids, 20).map((id) => `/notes/${id}/`), '/search/', '/mentor/'];
  const pv = zipf(pagePaths.length, totals.views);
  const pages = pagePaths.map((path, i) => ({ path, views: pv[i], entries: Math.round(pv[i] * (path.startsWith('/notes/') ? 0.5 : 0.3)) }));

  const fileIds = pick(ids, 40);
  const fo = zipf(fileIds.length, totals.opens);
  const files = fileIds.map((id, i) => ({ id, opens: fo[i], downloads: Math.round(fo[i] * (0.25 + r() * 0.3)) }));

  const srcList: [string, string][] = [
    ['google', 'organic'], ['direct', 'none'], ['whatsapp', 'social'], ['whatsapp', 'share'], ['telegram', 'share'], ['youtube.com', 'social'],
    ['bing', 'organic'], ['instagram.com', 'social'], ['poster', 'qr'], ['duckduckgo', 'organic'],
  ];
  const sv = zipf(srcList.length, totals.visits);
  const sources = srcList.map(([source, medium], i) => ({ source, medium, visits: sv[i] }));
  const campaigns = [
    { source: 'whatsapp', medium: 'share', campaign: 'note', visits: Math.round(sv[3] * 0.6) },
    { source: 'whatsapp', medium: 'share', campaign: 'qotd', visits: Math.round(sv[3] * 0.3) },
    { source: 'telegram', medium: 'share', campaign: 'course', visits: Math.round(sv[4] * 0.7) },
    { source: 'poster', medium: 'qr', campaign: 'coaching-centre-dec', visits: sv[8] },
    { source: 'youtube', medium: 'social', campaign: 'video-description', visits: Math.round(sv[5] * 0.8) },
  ].sort((a, b) => b.visits - a.visits);

  const v = totals.visits;
  const audience = {
    device: [{ value: 'mobile', n: Math.round(v * 0.83) }, { value: 'desktop', n: Math.round(v * 0.13) }, { value: 'tablet', n: Math.round(v * 0.04) }],
    country: [{ value: 'IN', n: Math.round(v * 0.96) }, { value: 'AE', n: Math.round(v * 0.015) }, { value: 'SA', n: Math.round(v * 0.01) }, { value: 'US', n: Math.round(v * 0.008) }, { value: 'NP', n: Math.round(v * 0.007) }],
    lang: [{ value: 'en', n: Math.round(v * 0.71) }, { value: 'te', n: Math.round(v * 0.12) }, { value: 'hi', n: Math.round(v * 0.11) }, { value: 'ta', n: Math.round(v * 0.04) }],
    theme: [{ value: 'light', n: Math.round(v * 0.64) }, { value: 'dark', n: Math.round(v * 0.36) }],
  };

  const qs = [
    'percentage', 'time and work', 'indian polity', 'ncert class 10 science', 'reasoning', 'simplification', 'history notes', 'si previous papers',
    'geography', 'current affairs december', 'profit and loss', 'telangana history', 'constable syllabus', 'blood relations', 'economy notes',
  ];
  const qv = zipf(qs.length, totals.searches);
  const searches = qs.map((query, i) => ({ query, n: qv[i], zero: /previous papers|syllabus|telangana|december/.test(query) ? Math.round(qv[i] * 0.9) : 0 }));

  const targets = [
    ...data.courses.map((c) => `course:${c.slug}`), 'qotd', 'mentor-banner', 'community',
    ...data.promos.map((p) => `promo:${p.id}`), ...data.exams.map((x) => `exam:${x.id}`), ...pick(ids, 12).map((id) => `res:${id}`),
  ];
  const iv = zipf(targets.length, totals.impressions);
  const impressions = targets.map((target, i) => ({ target, imp: iv[i], clicks: Math.round(iv[i] * (0.04 + r() * 0.12)) }));

  const actions = [
    { kind: 'share', target: 'whatsapp', n: Math.round(totals.shares * 0.68) },
    { kind: 'share', target: 'copy', n: Math.round(totals.shares * 0.2) },
    { kind: 'share', target: 'telegram', n: Math.round(totals.shares * 0.12) },
    { kind: 'qotd', target: 'right', n: Math.round(v * 0.09) },
    { kind: 'qotd', target: 'wrong', n: Math.round(v * 0.05) },
    { kind: 'mentor', target: '', n: totals.mentor },
    { kind: 'install', target: 'accepted', n: Math.round(v * 0.006) },
    ...data.promos.map((p) => ({ kind: 'promo', target: p.id, n: Math.round(v * 0.03) })),
  ];

  const vit = (good: number, ni: number, avg: number) => {
    const n = Math.round(v * 0.7);
    return { good: Math.round(n * good), ni: Math.round(n * ni), poor: Math.round(n * (1 - good - ni)), avg };
  };
  const vitals = {
    metrics: [
      { metric: 'LCP', ...vit(0.82, 0.13, 1940) },
      { metric: 'INP', ...vit(0.9, 0.08, 132) },
      { metric: 'CLS', ...vit(0.95, 0.04, 0.032) },
      { metric: 'FCP', ...vit(0.78, 0.17, 1520) },
      { metric: 'TTFB', ...vit(0.71, 0.24, 690) },
    ],
    pages: [
      { path: '/library/', metric: 'INP', good: 120, ni: 41, poor: 12, avg: 238, n: 173 },
      { path: '/search/', metric: 'LCP', good: 88, ni: 30, poor: 9, avg: 2610, n: 127 },
      { path: '/', metric: 'LCP', good: 410, ni: 52, poor: 14, avg: 1870, n: 476 },
    ],
  };

  // Search Console: impressions grow, clicks follow at 3 to 5 %.
  const gscDaily = days
    .filter((d) => d <= addDays(data.today, -2))
    .map((day) => {
      const g = rng(dayIndex(day) * 104729)();
      const impressions = Math.round((1400 + dayIndex(day) * 6) * (0.85 + g * 0.3));
      return { day, impressions, clicks: Math.round(impressions * (0.035 + g * 0.015)), position: 14 - dayIndex(day) * 0.01 + g };
    });
  const gT = (list: typeof gscDaily) => {
    const imp = list.reduce((a, d) => a + d.impressions, 0);
    return { clicks: list.reduce((a, d) => a + d.clicks, 0), impressions: imp, position: imp ? list.reduce((a, d) => a + d.position * d.impressions, 0) / imp : 0 };
  };
  const gq = [
    ['ssc notes pdf', '/courses/ssc/'], ['tgs notes', '/'], ['percentage shortcuts pdf', '/notes/ssc-quantitative-aptitude-percentages-notes/'],
    ['ncert class 10 science notes', '/courses/ncert/class-10/'], ['police constable notes telugu', '/courses/pc/'], ['rrb ntpc notes free', '/courses/rrb/'],
    ['indian polity notes pdf', '/courses/ssc/general-awareness/'], ['time and work tricks', '/courses/ssc/quantitative-aptitude/'],
    ['group 2 notes pdf free', '/courses/group-2/'], ['si exam notes', '/courses/si/'], ['ib acio notes', '/courses/ib/'], ['reasoning notes pdf', '/courses/ssc/reasoning/'],
  ];
  const gtot = gT(gscDaily);
  const gi = zipf(gq.length, gtot.impressions);
  const queries = gq.map(([query], i) => {
    const position = 2 + i * 1.6 + r() * 3;
    const ctr = position < 3 ? 0.18 : position < 6 ? 0.07 : position < 10 ? 0.025 : 0.008;
    return { query, impressions: gi[i], clicks: Math.round(gi[i] * ctr), position };
  });
  const gpages = gq.map(([, page], i) => ({ page, impressions: gi[i], clicks: queries[i].clicks, position: queries[i].position }));
  const opportunities = gq
    .map(([, page], i) => ({ page, ...queries[i] }))
    .filter((o) => o.position >= 3.5 && o.position <= 20)
    .sort((a, b) => b.impressions - a.impressions);
  let pg: typeof gscDaily = [];
  for (let d = prevFrom; d <= prevTo; d = addDays(d, 1)) {
    const g = rng(dayIndex(d) * 104729)();
    const impressions = Math.round((1400 + dayIndex(d) * 6) * (0.85 + g * 0.3));
    pg.push({ day: d, impressions, clicks: Math.round(impressions * (0.035 + g * 0.015)), position: 14 - dayIndex(d) * 0.01 + g });
  }
  pg = pg.filter((d) => d.day <= addDays(data.today, -2));

  return {
    range: { from, to, prevFrom, prevTo, days: span },
    generated: new Date().toISOString(),
    demo: true,
    totals, prev, daily, pages, files, sources, campaigns, audience, searches, impressions, actions, vitals,
    gsc: {
      configured: true, lastSync: new Date().toISOString(), lastError: null,
      daily: gscDaily, totals: gtot, prev: gT(pg), queries, pages: gpages, opportunities,
    },
  };
}
