// TGS admin panel. Reads GET /api/admin/summary from the Worker with the admin token (kept in
// sessionStorage for this tab only) and the build's SEO audit (/admin/seo-audit.json). Without a
// configured API it offers clearly labelled demo data built from the real catalogue.
import qrcode from 'qrcode-generator';
import { h, s, icon, num, pct, delta, dayLabel, table, download, type Col } from './dom';
import { lineChart, barList, vitalsBars, tile } from './charts';
import { demoSummary } from './demo';
import type { Summary, SiteData, SeoAudit } from './types';

const data: SiteData = JSON.parse(document.getElementById('admin-data')!.textContent!);
const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const TOKEN = 'tgs-admin-token';
const istToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const addDays = (d: string, n: number) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};

const state = {
  demo: false,
  token: sessionStorage.getItem(TOKEN) ?? '',
  from: addDays(istToday(), -27),
  to: istToday(),
  tab: (location.hash.slice(1) || 'overview') as string,
  summary: null as Summary | null,
  audit: null as SeoAudit | null | 'missing',
};
data.today = istToday();

// ---- Labels -------------------------------------------------------------------------------
const courseTitle = (slug: string) => data.courses.find((c) => c.slug === slug)?.title ?? slug;
const fileTitle = (id: string) => data.resources[id]?.t ?? id;
const regionName = (() => {
  try {
    const d = new Intl.DisplayNames(['en'], { type: 'region' });
    return (c: string) => d.of(c) ?? c;
  } catch {
    return (c: string) => c;
  }
})();
const langName = (() => {
  try {
    const d = new Intl.DisplayNames(['en'], { type: 'language' });
    return (c: string) => d.of(c) ?? c;
  } catch {
    return (c: string) => c;
  }
})();
function targetLabel(t: string) {
  const [kind, ...rest] = t.split(':');
  const id = rest.join(':');
  if (kind === 'course') return `Course card · ${courseTitle(id)}`;
  if (kind === 'res') return `File in a list · ${fileTitle(id)}`;
  if (kind === 'promo') return `Announcement · ${data.promos.find((p) => p.id === id)?.text.slice(0, 50) ?? id}`;
  if (kind === 'exam') return `Countdown · ${data.exams.find((x) => x.id === id)?.name ?? id}`;
  return ({ qotd: 'Question of the day card', 'mentor-banner': 'Mentor banner', community: 'Community card' } as Record<string, string>)[t] ?? t;
}
const MEDIUM: Record<string, string> = { organic: 'Search', none: 'Direct', social: 'Social', share: 'Shared link', referral: 'Other sites', qr: 'QR code', campaign: 'Campaign' };
const siteUrl = (path: string) => new URL(path, data.site).href;

// ---- Layout pieces ------------------------------------------------------------------------
const card = (title: string, sub: string | null, ...body: (Node | null)[]) =>
  h('section', { class: 'a-card' }, h('header', {}, h('h2', {}, title), sub ? h('p', {}, sub) : null), ...body);
const grid = (...items: (Node | null)[]) => h('div', { class: 'a-grid' }, ...items);
const callout = (tone: 'info' | 'good' | 'warn', title: string, body: string | Node) =>
  h('div', { class: `callout is-${tone}` }, icon(tone === 'good' ? 'check' : tone === 'warn' ? 'info' : 'sparkle', 18), h('div', {}, h('b', {}, title), h('p', {}, body)));

// ---- Data loading ---------------------------------------------------------------------------
async function fetchSummary(): Promise<Summary> {
  if (state.demo || !data.apiBase) return demoSummary(data, state.from, state.to);
  const res = await fetch(`${data.apiBase}/api/admin/summary?from=${state.from}&to=${state.to}`, {
    headers: { Authorization: `Bearer ${state.token}` },
  });
  if (res.status === 401) throw Object.assign(new Error('unauthorised'), { status: 401 });
  if (!res.ok) throw new Error(`The API answered HTTP ${res.status}.`);
  return res.json();
}

async function loadAudit() {
  if (state.audit) return;
  try {
    const r = await fetch('/admin/seo-audit.json', { cache: 'no-cache' });
    state.audit = r.ok ? await r.json() : 'missing';
  } catch {
    state.audit = 'missing';
  }
}

async function refresh() {
  const panel = $('#panel');
  panel.setAttribute('aria-busy', 'true');
  $('#status').textContent = 'Loading…';
  try {
    const [summary] = await Promise.all([fetchSummary(), loadAudit()]);
    state.summary = summary;
    $('#status').textContent = `${summary.demo ? 'Demo data' : 'Live data'} · ${dayLabel(summary.range.from)} to ${dayLabel(summary.range.to, { day: 'numeric', month: 'short', year: 'numeric' })} · updated ${new Date(summary.generated).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`;
    $('#demo-flag').hidden = !summary.demo;
    render();
  } catch (e) {
    if ((e as { status?: number }).status === 401) return logout('That token was not accepted. Check it and try again.');
    $('#status').textContent = '';
    panel.replaceChildren(callout('warn', 'Could not load analytics', `${(e as Error).message} Check that the Worker is deployed and reachable at ${data.apiBase}.`));
  } finally {
    panel.removeAttribute('aria-busy');
  }
}

// ---- Tabs -----------------------------------------------------------------------------------
function render() {
  const sum = state.summary;
  if (!sum) return;
  document.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === state.tab)));
  const views: Record<string, () => Node> = { overview, traffic, content, seo, marketing, health };
  $('#panel').replaceChildren((views[state.tab] ?? overview)());
  $('#panel').setAttribute('aria-labelledby', `tab-${state.tab}`);
}

function overview() {
  const S = state.summary!;
  const t = S.totals;
  const p = S.prev;
  const g = S.gsc;
  const tiles = h(
    'div',
    { class: 'tiles' },
    tile('Page views', num(t.views), delta(t.views, p.views)),
    tile('Visits', num(t.visits), delta(t.visits, p.visits)),
    tile('Daily visitors', num(t.visitors), delta(t.visitors, p.visitors), { hint: 'Browsers seen on a day, summed' }),
    tile('Files opened', num(t.opens), delta(t.opens, p.opens)),
    tile('Downloads', num(t.downloads), delta(t.downloads, p.downloads)),
    tile('Google clicks', g.totals.clicks ? num(g.totals.clicks) : '–', g.totals.clicks ? delta(g.totals.clicks ?? 0, g.prev.clicks ?? 0) : null, { hint: 'From Search Console' }),
  );
  return h(
    'div',
    { class: 'stack' },
    tiles,
    card('Traffic', 'Page views and visits per day.', lineChart(S.daily.map((d) => d.day), [
      { name: 'Page views', color: '--c1', values: S.daily.map((d) => d.views) },
      { name: 'Visits', color: '--c2', values: S.daily.map((d) => d.visits) },
    ], { label: 'Page views and visits per day', csv: 'traffic-daily' })),
    card('What to do next', 'Picked from this period\'s numbers.', insights(S)),
    grid(
      card('Top pages', null, barList(S.pages.map((x) => ({ label: x.path, value: x.views, href: siteUrl(x.path) })), { limit: 6, valueLabel: 'Views', csv: 'top-pages' })),
      card('Where visits come from', null, barList(S.sources.map((x) => ({ label: x.source, sub: MEDIUM[x.medium] ?? x.medium, value: x.visits })), { limit: 6, valueLabel: 'Visits', csv: 'sources' })),
      card('Most opened notes', null, barList(S.files.map((f) => ({ label: fileTitle(f.id), value: f.opens + f.downloads, href: siteUrl(`/notes/${f.id}/`) })), { limit: 6, valueLabel: 'Opens and downloads', csv: 'top-files' })),
    ),
  );
}

function insights(S: Summary) {
  const out: Node[] = [];
  const zero = S.searches.filter((q) => q.zero > 0).sort((a, b) => b.zero - a.zero)[0];
  if (zero) out.push(callout('warn', `Students searched "${zero.query}" and found nothing`, `${num(zero.zero)} searches with no results. Add notes for it, or add the term as a topic tag.`));
  const opp = S.gsc.opportunities[0];
  if (opp) out.push(callout('info', `"${opp.query}" is close to the top of Google`, `Seen ${num(opp.impressions)} times at position ${opp.position.toFixed(1)}. Improving ${opp.page} (title, description, more notes) can lift clicks.`));
  const slow = S.vitals.metrics.find((m) => m.good / (m.good + m.ni + m.poor || 1) < 0.75 && ['LCP', 'INP', 'CLS'].includes(m.metric));
  if (slow) out.push(callout('warn', `${slow.metric} needs attention`, `Only ${pct(slow.good / (slow.good + slow.ni + slow.poor), 0)} of visits had a good ${slow.metric}. Google uses this in ranking. See the SEO tab.`));
  const ch = S.sources.filter((x) => x.medium !== 'none' && x.medium !== 'organic')[0];
  if (ch) out.push(callout('good', `${ch.source} is your strongest channel outside search`, `${num(ch.visits)} visits. Keep sharing there, and use the Marketing tab for tagged links.`));
  const shares = S.actions.filter((a) => a.kind === 'share').reduce((a, b) => a + b.n, 0);
  if (shares) out.push(callout('good', `Students shared TGS ${num(shares)} times`, 'Each share is a free referral. The share buttons are on every note, course and the daily question.'));
  if (!out.length) out.push(callout('info', 'Nothing stands out yet', 'Tips appear here once there is enough data.'));
  return h('div', { class: 'callouts' }, ...out);
}

function traffic() {
  const S = state.summary!;
  const aud = (k: string, fmt: (v: string) => string) =>
    barList((S.audience[k] ?? []).map((a) => ({ label: fmt(a.value), value: a.n })), { limit: 6, valueLabel: 'Visits', csv: `audience-${k}` });
  const pageCols: Col<Summary['pages'][number]>[] = [
    { label: 'Page', value: (r) => r.path, cell: (r) => h('a', { href: siteUrl(r.path), target: '_blank', rel: 'noopener' }, r.path) },
    { label: 'Views', value: (r) => r.views, num: true },
    { label: 'Landed here', value: (r) => r.entries, num: true },
  ];
  return h(
    'div',
    { class: 'stack' },
    card('Visits per day', 'A visit starts when someone opens the site in a new tab; daily visitors count each browser once a day.', lineChart(S.daily.map((d) => d.day), [
      { name: 'Visits', color: '--c1', values: S.daily.map((d) => d.visits) },
      { name: 'Daily visitors', color: '--c2', values: S.daily.map((d) => d.visitors) },
    ], { label: 'Visits and daily visitors per day', csv: 'visits-daily' })),
    grid(
      card('Channels', 'Grouped by type of source.', barList(groupBy(S.sources, (x) => MEDIUM[x.medium] ?? x.medium, (x) => x.visits), { valueLabel: 'Visits', csv: 'channels' })),
      card('Sources', 'Referring sites and utm_source tags.', barList(S.sources.map((x) => ({ label: x.source, sub: MEDIUM[x.medium] ?? x.medium, value: x.visits })), { limit: 10, valueLabel: 'Visits', csv: 'sources' })),
    ),
    card('Pages', 'Views per page, and how many visits started there (landing page).', table(pageCols, S.pages, { csv: 'pages' })),
    grid(
      card('Devices', null, aud('device', (v) => v[0].toUpperCase() + v.slice(1))),
      card('Countries', 'From Cloudflare, per visit. No IP address is stored.', aud('country', regionName)),
      card('Browser language', null, aud('lang', langName)),
      card('Theme', null, aud('theme', (v) => (v === 'dark' ? 'Dark' : 'Light'))),
    ),
  );
}

function groupBy<T>(list: T[], key: (x: T) => string, val: (x: T) => number) {
  const m = new Map<string, number>();
  for (const x of list) m.set(key(x), (m.get(key(x)) ?? 0) + val(x));
  return [...m].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
}

function content() {
  const S = state.summary!;
  const fileCols: Col<Summary['files'][number]>[] = [
    { label: 'Notes', value: (r) => fileTitle(r.id), cell: (r) => h('a', { href: siteUrl(`/notes/${r.id}/`), target: '_blank', rel: 'noopener' }, fileTitle(r.id)) },
    { label: 'Course', value: (r) => courseTitle(data.resources[r.id]?.c ?? '') },
    { label: 'Opened', value: (r) => r.opens, num: true },
    { label: 'Downloaded', value: (r) => r.downloads, num: true },
  ];
  const opened = new Set(S.files.map((f) => f.id));
  const never = Object.keys(data.resources).filter((id) => !opened.has(id));
  const searchCols: Col<Summary['searches'][number]>[] = [
    { label: 'Search', value: (r) => r.query },
    { label: 'Searches', value: (r) => r.n, num: true },
    { label: 'No results', value: (r) => r.zero, num: true, cell: (r) => (r.zero ? h('span', { class: 'flag' }, icon('info', 14), num(r.zero)) : '0') },
  ];
  const impCols: Col<Summary['impressions'][number]>[] = [
    { label: 'Element', value: (r) => targetLabel(r.target) },
    { label: 'Seen', value: (r) => r.imp, num: true },
    { label: 'Clicked', value: (r) => r.clicks, num: true },
    { label: 'Click rate', value: (r) => pct(r.imp ? r.clicks / r.imp : null), num: false },
  ];
  const byCourse = groupBy(S.files, (f) => courseTitle(data.resources[f.id]?.c ?? 'other'), (f) => f.opens + f.downloads);
  return h(
    'div',
    { class: 'stack' },
    h('div', { class: 'tiles' },
      tile('Files opened', num(S.totals.opens), delta(S.totals.opens, S.prev.opens)),
      tile('Downloads', num(S.totals.downloads), delta(S.totals.downloads, S.prev.downloads)),
      tile('Searches', num(S.totals.searches), delta(S.totals.searches, S.prev.searches)),
      tile('Mentor chats started', num(S.totals.mentor), delta(S.totals.mentor, S.prev.mentor)),
    ),
    grid(
      card('Notes by course', 'Opens and downloads.', barList(byCourse, { valueLabel: 'Opens and downloads', csv: 'files-by-course' })),
      card('Site search: content gaps', 'What students typed. Terms with no results are notes to add next.', table(searchCols, S.searches, { csv: 'site-search', limit: 10, empty: 'No searches yet.' })),
    ),
    card('Notes', 'Every file opened or downloaded in this period.', table(fileCols, S.files, { csv: 'notes' })),
    card('Impressions', 'How often key elements were at least half on screen, and how often they were clicked.', table(impCols, S.impressions, { csv: 'impressions' })),
    never.length
      ? card(`Not opened in this period (${never.length})`, 'Consider linking these from related notes, or check that their titles say what students search for.',
          table([{ label: 'Notes', value: (id: string) => fileTitle(id), cell: (id: string) => h('a', { href: siteUrl(`/notes/${id}/`), target: '_blank', rel: 'noopener' }, fileTitle(id)) }, { label: 'Course', value: (id: string) => courseTitle(data.resources[id].c) }], never, { csv: 'not-opened', limit: 8 }))
      : null,
  );
}

function seo() {
  const S = state.summary!;
  const g = S.gsc;
  const ctr = (x: { clicks?: number; impressions?: number }) => (x.impressions ? (x.clicks ?? 0) / x.impressions : null);
  const qCols: Col<{ query: string; clicks: number; impressions: number; position: number }>[] = [
    { label: 'Query', value: (r) => r.query },
    { label: 'Clicks', value: (r) => r.clicks, num: true },
    { label: 'Impressions', value: (r) => r.impressions, num: true },
    { label: 'CTR', value: (r) => pct(ctr(r)) },
    { label: 'Position', value: (r) => r.position.toFixed(1) },
  ];
  const pCols: Col<{ page: string; clicks: number; impressions: number; position: number }>[] = [
    { label: 'Page', value: (r) => r.page, cell: (r) => h('a', { href: siteUrl(r.page), target: '_blank', rel: 'noopener' }, r.page) },
    { label: 'Clicks', value: (r) => r.clicks, num: true },
    { label: 'Impressions', value: (r) => r.impressions, num: true },
    { label: 'CTR', value: (r) => pct(ctr(r)) },
    { label: 'Position', value: (r) => r.position.toFixed(1) },
  ];
  const oCols: Col<{ query: string; page: string; clicks: number; impressions: number; position: number }>[] = [
    { label: 'Query', value: (r) => r.query },
    { label: 'Page', value: (r) => r.page },
    { label: 'Impressions', value: (r) => r.impressions, num: true },
    { label: 'Clicks', value: (r) => r.clicks, num: true },
    { label: 'Position', value: (r) => r.position.toFixed(1) },
  ];
  const syncBtn = h('button', { type: 'button', class: 'btn btn-sm', onclick: syncNow }, icon('refresh', 16), 'Sync now');
  const gscBody = g.daily.length
    ? [
        h('div', { class: 'tiles' },
          tile('Clicks from Google', num(g.totals.clicks), delta(g.totals.clicks ?? 0, g.prev.clicks ?? 0)),
          tile('Impressions in Google', num(g.totals.impressions), delta(g.totals.impressions ?? 0, g.prev.impressions ?? 0)),
          tile('Click rate', pct(ctr(g.totals)), ctr(g.totals) !== null && ctr(g.prev) ? delta(ctr(g.totals)!, ctr(g.prev)!) : null),
          tile('Average position', g.totals.position ? g.totals.position.toFixed(1) : '–', g.totals.position && g.prev.position ? delta(g.totals.position, g.prev.position) : null, { invert: true, hint: 'Lower is better' }),
        ),
        grid(
          card('Clicks per day', null, lineChart(g.daily.map((d) => d.day), [{ name: 'Clicks', color: '--c1', values: g.daily.map((d) => d.clicks) }], { label: 'Clicks from Google per day', height: 200, csv: 'gsc-clicks' })),
          card('Impressions per day', null, lineChart(g.daily.map((d) => d.day), [{ name: 'Impressions', color: '--c2', values: g.daily.map((d) => d.impressions) }], { label: 'Impressions in Google per day', height: 200, csv: 'gsc-impressions' })),
        ),
        card('Opportunities', 'Queries where TGS ranks between 4 and 20 and is seen often. Better titles, descriptions and more notes on these pages are the cheapest wins.', table(oCols, g.opportunities, { csv: 'gsc-opportunities', limit: 10, empty: 'No opportunities yet.' })),
        grid(
          card('Top queries', null, table(qCols, g.queries, { csv: 'gsc-queries', limit: 10 })),
          card('Top pages in Google', null, table(pCols, g.pages, { csv: 'gsc-pages', limit: 10 })),
        ),
      ]
    : [
        callout('info', g.configured ? 'Waiting for the first Search Console sync' : 'Connect Google Search Console', g.configured
          ? (g.lastError ? `The last sync failed: ${g.lastError}` : 'The Worker syncs every morning at 08:00 IST. Search Console data lags by 2 to 3 days.')
          : 'Search clicks, impressions, queries and positions appear here once the Worker has a Search Console service account. Steps are in HANDOVER.md, "Search Console".'),
      ];
  return h(
    'div',
    { class: 'stack' },
    card('Google Search', g.lastSync ? `Search Console, last synced ${new Date(g.lastSync).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}.` : 'Search Console.', ...gscBody, S.demo ? null : h('div', { class: 'row-end' }, syncBtn)),
    card('Core Web Vitals', 'Measured on real visits, scored against Google\'s thresholds. 75% of visits should be good.', vitalsBars(S.vitals.metrics),
      S.vitals.pages.length ? h('div', { class: 'mt' }, h('h3', {}, 'Pages to look at'), table([
        { label: 'Page', value: (r: Summary['vitals']['pages'][number]) => r.path },
        { label: 'Metric', value: (r) => r.metric },
        { label: 'Good', value: (r) => pct(r.good / r.n, 0) },
        { label: 'Poor', value: (r) => pct(r.poor / r.n, 0) },
        { label: 'Visits', value: (r) => r.n, num: true },
      ], S.vitals.pages, { csv: 'vitals-pages', limit: 8 })) : null),
    auditCard(),
  );
}

const AUDIT_LABEL: Record<string, string> = {
  'title-missing': 'No title', 'title-long': 'Title longer than Google shows', 'title-short': 'Very short title',
  'description-missing': 'No meta description', 'description-long': 'Description longer than Google shows', 'description-short': 'Very short description',
  'canonical-missing': 'No canonical link', 'canonical-mismatch': 'Canonical points elsewhere', 'h1-missing': 'No main heading',
  'h1-multiple': 'More than one main heading', 'lang-missing': 'No page language', 'og-image-missing': 'No link-preview image',
  'img-alt-missing': 'Images without alt text', 'jsonld-invalid': 'Broken structured data', 'thin-content': 'Very little text',
};

function auditCard() {
  const a = state.audit;
  if (!a || a === 'missing')
    return card('On-page SEO audit', null, callout('info', 'No audit file', 'The audit is written by `npm run build` to /admin/seo-audit.json. It is not available in the dev server.'));
  const rows = a.issues.flatMap((p) => p.issues.map((i) => ({ path: p.path, ...i })));
  rows.sort((x, y) => (x.level === y.level ? 0 : x.level === 'error' ? -1 : 1));
  const byCode = groupBy(rows, (r) => AUDIT_LABEL[r.code] ?? r.code, () => 1);
  return card(
    'On-page SEO audit',
    `Checked at build time, ${new Date(a.generated).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}. Errors fail the build.`,
    h('div', { class: 'tiles' },
      tile('Score', `${a.score}/100`, undefined, { hint: 'Pages without errors, minus warning types' }),
      tile('Pages checked', num(a.pages), undefined, { hint: `${num(a.indexable)} can be indexed` }),
      tile('Errors', num(a.errors), undefined),
      tile('Warnings', num(a.warnings), undefined),
    ),
    h('p', { class: 'muted' }, `Structured data found: ${a.structuredData.join(', ') || 'none'}.`),
    ...a.siteIssues.map((i) => callout(i.level === 'error' ? 'warn' : 'info', i.message, (i.paths ?? []).slice(0, 6).join(', '))),
    rows.length
      ? h('div', { class: 'mt' }, h('h3', {}, 'Most common'), barList(byCode, { limit: 6, valueLabel: 'Pages' }), h('h3', { class: 'mt' }, 'All findings'),
          table([
            { label: 'Level', value: (r: (typeof rows)[number]) => r.level, cell: (r) => h('span', { class: `lvl is-${r.level}` }, icon(r.level === 'error' ? 'x' : 'info', 14), r.level === 'error' ? 'Error' : 'Warning') },
            { label: 'Page', value: (r) => r.path, cell: (r) => h('a', { href: r.path, target: '_blank', rel: 'noopener' }, r.path) },
            { label: 'Finding', value: (r) => r.message },
          ], rows, { csv: 'seo-audit', limit: 12 }))
      : callout('good', 'No on-page issues', 'Every page has a title, description, canonical link and one main heading.'),
  );
}

async function syncNow(e: Event) {
  const b = e.currentTarget as HTMLButtonElement;
  b.disabled = true;
  b.lastChild!.textContent = 'Syncing…';
  try {
    const r = await fetch(`${data.apiBase}/api/admin/gsc-sync`, { method: 'POST', headers: { Authorization: `Bearer ${state.token}` } });
    const j = await r.json();
    b.lastChild!.textContent = j.error ? 'Sync failed' : j.skipped ? 'Not configured' : `Synced ${j.rows} rows`;
    if (!j.error && !j.skipped) setTimeout(refresh, 600);
  } catch {
    b.lastChild!.textContent = 'Sync failed';
  } finally {
    b.disabled = false;
  }
}

// ---- Marketing ------------------------------------------------------------------------------
function marketing() {
  const S = state.summary!;
  const promoRows = data.promos.map((p) => {
    const imp = S.impressions.find((i) => i.target === `promo:${p.id}`);
    const status = p.end < data.today ? 'Ended' : p.start > data.today ? 'Scheduled' : 'Live';
    return { ...p, status, imp: imp?.imp ?? 0, clicks: imp?.clicks ?? 0 };
  });
  const shareRows = S.actions.filter((a) => a.kind === 'share').map((a) => ({ label: a.target === 'copy' ? 'Copy link' : a.target[0].toUpperCase() + a.target.slice(1), value: a.n }));
  const qotd = S.actions.filter((a) => a.kind === 'qotd');
  const right = qotd.find((a) => a.target === 'right')?.n ?? 0;
  const answered = qotd.reduce((a, b) => a + b.n, 0);
  const install = S.actions.filter((a) => a.kind === 'install').reduce((a, b) => a + b.n, 0);
  return h(
    'div',
    { class: 'stack' },
    card('Campaign link builder', 'Make a tagged link for a WhatsApp post, a YouTube description or a poster. Visits from it show up under Campaigns.', linkBuilder()),
    grid(
      card('Campaigns', 'Visits from links with utm_campaign.', table([
        { label: 'Campaign', value: (r: Summary['campaigns'][number]) => r.campaign },
        { label: 'Source', value: (r) => r.source },
        { label: 'Medium', value: (r) => r.medium },
        { label: 'Visits', value: (r) => r.visits, num: true },
      ], S.campaigns, { csv: 'campaigns', empty: 'No tagged visits yet. Build a link above and share it.' })),
      card('Shares', 'Taps on the share buttons, by channel.', barList(shareRows, { valueLabel: 'Shares', empty: 'No shares yet.' })),
    ),
    h('div', { class: 'tiles' },
      tile('Daily question answers', num(answered), undefined, { hint: answered ? `${pct(right / answered, 0)} correct` : undefined }),
      tile('App installs', num(install), undefined, { hint: 'Accepted install prompts' }),
      tile('Mentor chats started', num(S.totals.mentor), delta(S.totals.mentor, S.prev.mentor)),
    ),
    card('Announcements', 'From src/content/promos.json. Seen = shown on screen; click rate = clicks ÷ seen.', table([
      { label: 'Announcement', value: (r: (typeof promoRows)[number]) => r.text },
      { label: 'Status', value: (r) => r.status, cell: (r) => h('span', { class: `lvl is-${r.status === 'Live' ? 'good' : 'muted'}` }, r.status) },
      { label: 'Dates', value: (r) => `${r.start} to ${r.end}` },
      { label: 'Seen', value: (r) => r.imp, num: true },
      { label: 'Click rate', value: (r) => pct(r.imp ? r.clicks / r.imp : null) },
    ], promoRows, { empty: 'No announcements. Add one to src/content/promos.json.' })),
    card('Exam countdowns', 'From src/content/exams.json.', table([
      { label: 'Exam', value: (r: SiteData['exams'][number]) => r.name },
      { label: 'Course', value: (r) => courseTitle(r.course) },
      { label: 'Date', value: (r) => `${r.date}${r.tentative ? ' (expected)' : ''}` },
      { label: 'Days left', value: (r) => Math.round((Date.parse(r.date) - Date.parse(data.today)) / 86400000), num: true },
      { label: 'Seen', value: (r) => S.impressions.find((i) => i.target === `exam:${r.id}`)?.imp ?? 0, num: true },
    ], data.exams.filter((x) => x.date >= data.today), { empty: 'No upcoming exams. Add them to src/content/exams.json.' })),
  );
}

function linkBuilder() {
  const opt = (v: string, l = v) => h('option', { value: v }, l);
  const pageSel = h('select', { id: 'lb-page' }, ...data.pages.map((p) => opt(p.path, p.label)), opt('custom', 'Other page…'));
  const custom = h('input', { id: 'lb-custom', type: 'text', placeholder: '/notes/…/', hidden: true, autocomplete: 'off' });
  const source = h('select', { id: 'lb-source' }, ...['whatsapp', 'telegram', 'youtube', 'instagram', 'facebook', 'poster', 'sms', 'email', 'coaching-centre'].map((x) => opt(x)));
  const medium = h('select', { id: 'lb-medium' }, ...[['social', 'Social post'], ['qr', 'QR code / print'], ['referral', 'Partner site'], ['message', 'Direct message'], ['video', 'Video description']].map(([v, l]) => opt(v, l)));
  const campaign = h('input', { id: 'lb-campaign', type: 'text', value: `${new Date().toLocaleString('en-IN', { month: 'short' }).toLowerCase()}-${data.today.slice(0, 4)}`, autocomplete: 'off', spellcheck: 'false' });
  const out = h('output', { class: 'lb-url', for: 'lb-page lb-source lb-medium lb-campaign' });
  const qrBox = h('div', { class: 'qr', 'aria-label': 'QR code for the link', role: 'img' });
  const headline = h('input', { id: 'lb-head', type: 'text', value: 'Free notes for SSC, Police, Railway and NCERT', autocomplete: 'off' });
  let url = '';
  const tag = (v: string) => v.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-|-$/g, '');
  const update = () => {
    custom.hidden = pageSel.value !== 'custom';
    const path = pageSel.value === 'custom' ? (custom.value.startsWith('/') ? custom.value : `/${custom.value}`) : pageSel.value;
    const u = new URL(path || '/', data.site);
    u.searchParams.set('utm_source', tag(source.value));
    u.searchParams.set('utm_medium', tag(medium.value));
    if (tag(campaign.value)) u.searchParams.set('utm_campaign', tag(campaign.value));
    url = u.href;
    out.textContent = url;
    qrBox.replaceChildren(qrSvg(url, 4));
  };
  for (const el of [pageSel, custom, source, medium, campaign]) el.addEventListener('input', update);
  source.addEventListener('change', () => {
    if (source.value === 'poster' || source.value === 'coaching-centre') medium.value = 'qr';
    update();
  });
  update();
  const copy = h('button', { type: 'button', class: 'btn btn-sm btn-primary', onclick: async () => {
    await navigator.clipboard.writeText(url).catch(() => prompt('Copy this link', url));
    copy.lastChild!.textContent = 'Copied';
    setTimeout(() => (copy.lastChild!.textContent = 'Copy link'), 1500);
  } }, icon('copy', 16), 'Copy link');
  const png = h('button', { type: 'button', class: 'btn btn-sm', onclick: () => qrPng(url) }, icon('download', 16), 'QR as PNG');
  const svgBtn = h('button', { type: 'button', class: 'btn btn-sm', onclick: () => download('tgs-qr.svg', new XMLSerializer().serializeToString(qrSvg(url, 10)), 'image/svg+xml') }, icon('download', 16), 'QR as SVG');
  const poster = h('button', { type: 'button', class: 'btn btn-sm', onclick: () => printPoster(url, headline.value) }, icon('qr', 16), 'Print poster');
  const field = (label: string, el: HTMLElement, hint?: string) => h('label', { class: 'field' }, h('span', {}, label), el, hint ? h('small', {}, hint) : null);
  return h(
    'div',
    { class: 'lb' },
    h('div', { class: 'lb-form' },
      field('Page', h('div', { class: 'stack-s' }, pageSel, custom)),
      field('Where it will be posted', source, 'utm_source'),
      field('Kind of post', medium, 'utm_medium'),
      field('Campaign name', campaign, 'utm_campaign, e.g. cgl-2027-launch'),
      field('Poster headline', headline),
    ),
    h('div', { class: 'lb-out' }, qrBox, out, h('div', { class: 'btn-row' }, copy, png, svgBtn, poster)),
  );
}

function qrMatrix(text: string) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return qr;
}

/** QR code as an SVG element (built with DOM calls; nothing injected as HTML). */
function qrSvg(text: string, cell: number) {
  const qr = qrMatrix(text);
  const n = qr.getModuleCount();
  const size = (n + 8) * cell;
  const svg = s('svg', { xmlns: 'http://www.w3.org/2000/svg', viewBox: `0 0 ${n + 8} ${n + 8}`, width: size, height: size, 'shape-rendering': 'crispEdges' });
  svg.append(s('rect', { width: n + 8, height: n + 8, fill: '#ffffff' }));
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + 4},${r + 4}h1v1h-1z`;
  svg.append(s('path', { d, fill: '#151832' }));
  return svg;
}

function qrPng(text: string) {
  const qr = qrMatrix(text);
  const n = qr.getModuleCount();
  const cell = 16;
  const c = h('canvas', { width: (n + 8) * cell, height: (n + 8) * cell });
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#151832';
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.isDark(r, k)) ctx.fillRect((k + 4) * cell, (r + 4) * cell, cell, cell);
  c.toBlob((b) => b && download('tgs-qr.png', b, 'image/png'));
}

function printPoster(url: string, headline: string) {
  const p = $('#poster');
  p.replaceChildren(
    h('div', { class: 'poster-in' },
      h('p', { class: 'poster-brand' }, 'Tirumal Sir General Studies'),
      h('h1', {}, headline),
      h('p', { class: 'poster-sub' }, 'Scan to open. Free PDF and PPT notes. No sign-up.'),
      qrSvg(url, 12),
      h('p', { class: 'poster-url' }, new URL(data.site).host),
    ),
  );
  p.hidden = false;
  window.print();
  p.hidden = true;
}

// ---- Health ---------------------------------------------------------------------------------
function health() {
  const H = data.health;
  const C = data.config;
  const days = (d: string | null) => (d ? Math.round((Date.parse(d) - Date.parse(data.today)) / 86400000) : null);
  const qLeft = days(H.questionsUntil);
  const alertAge = H.lastAlert ? -days(H.lastAlert)! : null;
  const check = (ok: boolean, label: string, hint: string) =>
    h('li', { class: ok ? 'ok' : 'todo' }, h('span', { class: 'ck' }, icon(ok ? 'check' : 'info', 16)), h('div', {}, h('b', {}, label), h('small', {}, hint)));
  const gsc = state.summary?.gsc;
  return h(
    'div',
    { class: 'stack' },
    h('div', { class: 'tiles' },
      tile('Courses', num(H.counts.courses), undefined),
      tile('Notes files', num(H.counts.resources), undefined),
      tile('Questions scheduled', qLeft === null ? '–' : qLeft < 0 ? 'None left' : `${num(qLeft + 1)} days`, undefined, { hint: H.questionsUntil ? `Until ${dayLabel(H.questionsUntil, { day: 'numeric', month: 'short', year: 'numeric' })}` : undefined }),
      tile('Last alert', alertAge === null ? '–' : alertAge <= 0 ? 'Today' : `${num(alertAge)} days ago`, undefined),
    ),
    qLeft !== null && qLeft < 7 ? callout('warn', 'The daily question is about to run out', 'Add more dated questions to src/content/questions.json. After the last one, the card keeps showing it.') : null,
    alertAge !== null && alertAge > 14 ? callout('warn', 'Updates look quiet', 'No exam alert or current-affairs post for two weeks. Regular updates bring students back and help search.') : null,
    card('Setup checklist', 'What is switched on for this build.', h('ul', { class: 'checklist', role: 'list' },
      check(!!data.apiBase, 'Analytics API', 'PUBLIC_API_BASE_URL and the Worker with D1. Without it this panel shows demo data.'),
      check(!state.summary?.demo && !!gsc?.configured, 'Google Search Console sync', 'GSC_SERVICE_ACCOUNT secret and GSC_PROPERTY on the Worker.'),
      check(C.verification.google, 'Google ownership tag', 'PUBLIC_GOOGLE_SITE_VERIFICATION (or verify by DNS instead).'),
      check(C.verification.bing, 'Bing ownership tag', 'PUBLIC_BING_SITE_VERIFICATION. Bing also powers DuckDuckGo results.'),
      check(C.indexNow, 'IndexNow', 'PUBLIC_INDEXNOW_KEY: the deploy tells Bing which pages changed.'),
      check(C.whatsappMentor, 'Mentor WhatsApp number', 'PUBLIC_WHATSAPP_NUMBER.'),
      check(Object.values(C.social).some(Boolean), 'Community channels', `Set: ${Object.entries(C.social).filter(([, v]) => v).map(([k]) => k).join(', ') || 'none'}. PUBLIC_WHATSAPP_CHANNEL_URL, PUBLIC_TELEGRAM_URL, PUBLIC_YOUTUBE_URL, PUBLIC_INSTAGRAM_URL.`),
      check(C.cfAnalytics, 'Cloudflare Web Analytics (optional)', 'PUBLIC_CF_ANALYTICS_TOKEN. A second, independent view of traffic.'),
    )),
    grid(
      card(`Topics without notes (${H.emptyTopics.length})`, 'Listed in a course but no file yet. Students see an empty topic.', table([
        { label: 'Course', value: (r: SiteData['health']['emptyTopics'][number]) => courseTitle(r.course) },
        { label: 'Subject', value: (r) => r.subject },
        { label: 'Topic', value: (r) => r.topic },
      ], H.emptyTopics, { csv: 'topics-without-notes', limit: 10, empty: 'Every topic has at least one file.' })),
      card(`Oldest notes (${H.stale.length})`, 'Not updated for over a year. Check they are still correct for the current syllabus.', table([
        { label: 'Notes', value: (r: SiteData['health']['stale'][number]) => r.title },
        { label: 'Updated', value: (r) => r.updated },
      ], H.stale, { csv: 'stale-notes', limit: 10, empty: 'Everything was updated within the last year.' })),
    ),
    H.emptySubjects.length ? card('Subjects without notes', null, table([
      { label: 'Course', value: (r: SiteData['health']['emptySubjects'][number]) => courseTitle(r.course) },
      { label: 'Subject', value: (r) => r.subject },
    ], H.emptySubjects, { limit: 10 })) : null,
  );
}

// ---- Login, range, tabs wiring -------------------------------------------------------------
function logout(message?: string) {
  sessionStorage.removeItem(TOKEN);
  state.token = '';
  state.summary = null;
  $('#app').hidden = true;
  $('#login').hidden = false;
  $('#login-error').textContent = message ?? '';
  $('#login-error').hidden = !message;
}

function start() {
  $('#login').hidden = true;
  $('#app').hidden = false;
  refresh();
}

$('#login-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = $<HTMLInputElement>('#token').value.trim();
  if (!v) return;
  state.token = v;
  state.demo = false;
  sessionStorage.setItem(TOKEN, v);
  $<HTMLInputElement>('#token').value = '';
  start();
});
document.querySelectorAll('[data-demo]').forEach((b) =>
  b.addEventListener('click', () => {
    state.demo = true;
    start();
  }),
);
$('#logout').addEventListener('click', () => (state.demo && !data.apiBase ? location.reload() : logout()));
$('#reload').addEventListener('click', () => refresh());

document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) =>
  b.addEventListener('click', () => {
    state.tab = b.dataset.tab!;
    history.replaceState(null, '', `#${state.tab}`);
    render();
  }),
);
$('#tabs').addEventListener('keydown', (e) => {
  const tabs = [...document.querySelectorAll<HTMLButtonElement>('[data-tab]')];
  const i = tabs.findIndex((t) => t.dataset.tab === state.tab);
  const k = (e as KeyboardEvent).key;
  if (k !== 'ArrowRight' && k !== 'ArrowLeft') return;
  const next = tabs[(i + (k === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
  next.focus();
  next.click();
});

const setRange = (days: number) => {
  state.to = istToday();
  state.from = addDays(state.to, -(days - 1));
  $<HTMLInputElement>('#from').value = state.from;
  $<HTMLInputElement>('#to').value = state.to;
};
document.querySelectorAll<HTMLButtonElement>('[data-range]').forEach((b) =>
  b.addEventListener('click', () => {
    document.querySelectorAll('[data-range]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    setRange(Number(b.dataset.range));
    refresh();
  }),
);
for (const id of ['#from', '#to'])
  $<HTMLInputElement>(id).addEventListener('change', () => {
    const f = $<HTMLInputElement>('#from').value;
    const t = $<HTMLInputElement>('#to').value;
    if (!f || !t || f > t) return;
    state.from = f;
    state.to = t;
    document.querySelectorAll('[data-range]').forEach((x) => x.setAttribute('aria-pressed', 'false'));
    refresh();
  });
$<HTMLInputElement>('#from').max = istToday();
$<HTMLInputElement>('#to').max = istToday();
setRange(28);

$('#export').addEventListener('click', () => {
  if (state.summary) download(`tgs-analytics-${state.from}-to-${state.to}.json`, JSON.stringify(state.summary, null, 2), 'application/json');
});

// Start: no API configured -> demo straight away; token from this tab -> live; else login.
if (!data.apiBase) {
  $('#login-live').hidden = true;
  $('#login-nolive').hidden = false;
} else if (state.token) start();
