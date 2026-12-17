// Privacy-safe, cookie-free analytics (F9, extended). Sends aggregate signals to the site's own
// Worker (/api/collect). What is sent, and what is not:
//
//   sent:     the page path; on the first page of a visit, the referring site's name and any
//             utm_ tags in the link; "first visit today" (a date kept in this browser, never an
//             id); browser language and theme; which tracked elements were shown or clicked;
//             file opens and downloads; the last search typed (cleaned again on the server);
//             Core Web Vitals timings.
//   never:    cookies, IP addresses (the Worker does not store them), user ids, fingerprints,
//             full URLs with query strings, form contents.
//
// Off when PUBLIC_API_BASE_URL is empty, on /admin/, and when the browser sends Global Privacy
// Control or Do Not Track.

type Ev = [kind: string, target: string, n: number];
type Nav = Navigator & { globalPrivacyControl?: boolean };

const api = (import.meta.env.PUBLIC_API_BASE_URL || '').replace(/\/$/, '');
const nav = navigator as Nav;
const optedOut = nav.globalPrivacyControl === true || nav.doNotTrack === '1';
const path = location.pathname;

export const enabled = !!api && !optedOut && !path.startsWith('/admin');

function send(body: object) {
  if (!enabled) return;
  const data = new Blob([JSON.stringify(body)], { type: 'text/plain' }); // text/plain: no CORS preflight
  try {
    if (!navigator.sendBeacon(`${api}/api/collect`, data)) throw 0;
  } catch {
    fetch(`${api}/api/collect`, { method: 'POST', body: data, keepalive: true }).catch(() => {});
  }
}

const store = (s: Storage, k: string, v?: string) => {
  try {
    if (v === undefined) return s.getItem(k);
    s.setItem(k, v);
  } catch {}
  return null;
};

const events = new Map<string, number>();
const shown = new Set<string>();
let search: [string, number] | null = null;
const vitals: Record<string, number> = {};
const vitalsSent = new Set<string>();
// LCP, FCP and TTFB are final once the page has settled; CLS and INP keep changing until the
// page is hidden, so they go with the last send.
const SETTLED = ['LCP', 'FCP', 'TTFB'];

// Batch: send a few seconds after the last new signal, and again when the page is hidden.
// (Sends during page unload are sometimes dropped, so most data goes out while the page is open.)
let timer: number | undefined;
function schedule() {
  clearTimeout(timer);
  timer = window.setTimeout(() => flush(false), 4000);
}

/** Count an action, e.g. track('share', 'whatsapp'). Safe to call when analytics is off. */
export function track(kind: string, target = '') {
  if (!enabled) return;
  const k = `${kind}|${target}`;
  events.set(k, (events.get(k) ?? 0) + 1);
  schedule();
}

function flush(final = true) {
  if (!enabled) return;
  clearTimeout(timer);
  const e: Ev[] = [...events].map(([k, n]) => {
    const [kind, target] = k.split('|');
    return [kind, target, n];
  });
  const body: Record<string, unknown> = { t: 'ev', p: path };
  if (e.length) body.e = e;
  if (shown.size) body.i = [...shown];
  if (search) body.q = search;
  const w: Record<string, number> = {};
  for (const [k, v] of Object.entries(vitals))
    if (!vitalsSent.has(k) && (final || (SETTLED.includes(k) && document.readyState === 'complete'))) {
      w[k] = v;
      vitalsSent.add(k);
    }
  if (Object.keys(w).length) body.w = w;
  if (Object.keys(body).length > 2) send(body);
  events.clear();
  shown.clear();
  search = null;
}

if (enabled) {
  // ---- Page view --------------------------------------------------------------------------
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const newVisit = !store(sessionStorage, 'tgs-visit');
  store(sessionStorage, 'tgs-visit', '1');
  const firstToday = store(localStorage, 'tgs-seen') !== today;
  store(localStorage, 'tgs-seen', today);
  const pv: Record<string, unknown> = { t: 'pv', p: path, v: newVisit ? 1 : 0, n: firstToday ? 1 : 0 };
  if (newVisit) {
    try {
      const ref = document.referrer ? new URL(document.referrer).host : '';
      if (ref && ref !== location.host) pv.r = ref;
    } catch {}
    const q = new URLSearchParams(location.search);
    const u = { s: q.get('utm_source') ?? '', m: q.get('utm_medium') ?? '', c: q.get('utm_campaign') ?? '' };
    if (u.s || u.m || u.c) pv.u = u;
    pv.l = (navigator.language || '').slice(0, 2).toLowerCase();
    pv.th = document.documentElement.dataset.theme;
  }
  send(pv);

  // ---- Clicks -----------------------------------------------------------------------------
  document.addEventListener(
    'click',
    (e) => {
      const t = e.target as Element | null;
      const tracked = t?.closest<HTMLElement>('[data-track]');
      if (tracked) track(tracked.dataset.track!, tracked.dataset.resource ?? tracked.dataset.target ?? '');
      const imp = t?.closest<HTMLElement>('[data-imp]');
      if (imp) track('iclick', imp.dataset.imp!);
      const a = t?.closest<HTMLAnchorElement>('a[href^="http"]');
      if (a && !tracked && a.host !== location.host) track('outbound', a.host.replace(/^www\./, '').toLowerCase());
    },
    { capture: true },
  );

  // ---- Impressions: tracked elements at least half on screen ------------------------------
  if ('IntersectionObserver' in window) {
    const seen = new Set<string>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const en of entries) {
          if (!en.isIntersecting) continue;
          const id = (en.target as HTMLElement).dataset.imp!;
          io.unobserve(en.target);
          if (!seen.has(id)) {
            seen.add(id);
            shown.add(id);
            schedule();
          }
        }
      },
      { threshold: 0.5 },
    );
    const watch = (root: ParentNode) => root.querySelectorAll<HTMLElement>('[data-imp]').forEach((el) => io.observe(el));
    watch(document);
    new MutationObserver((list) => {
      for (const m of list) m.addedNodes.forEach((n) => n instanceof HTMLElement && (n.dataset.imp ? io.observe(n) : watch(n)));
    }).observe(document.body, { childList: true, subtree: true });
  }

  // ---- Site search (the search page dispatches this) ---------------------------------------
  addEventListener('tgs:search', (e) => {
    const d = (e as CustomEvent<{ query: string; count: number }>).detail;
    if (d?.query?.trim()) {
      search = [d.query.trim().slice(0, 80), d.count];
      schedule();
    }
  });

  // ---- Core Web Vitals (field data) -----------------------------------------------------------
  const po = (type: string, cb: (list: PerformanceEntryList) => void, opts: Record<string, unknown> = {}) => {
    try {
      new PerformanceObserver((l) => cb(l.getEntries())).observe({ type, buffered: true, ...opts } as PerformanceObserverInit);
    } catch {}
  };
  po('largest-contentful-paint', (l) => (vitals.LCP = Math.round(l[l.length - 1].startTime)));
  po('paint', (l) => l.forEach((p) => p.name === 'first-contentful-paint' && (vitals.FCP = Math.round(p.startTime))));
  // CLS: largest burst of layout shifts (gaps under 1 s, bursts up to 5 s), as Google defines it.
  let burst = 0, burstStart = 0, last = 0;
  po('layout-shift', (l) => {
    for (const s of l as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) {
      if (s.hadRecentInput) continue;
      if (s.startTime - last > 1000 || s.startTime - burstStart > 5000) {
        burst = 0;
        burstStart = s.startTime;
      }
      burst += s.value;
      last = s.startTime;
      vitals.CLS = Math.max(vitals.CLS ?? 0, Math.round(burst * 1000) / 1000);
    }
  });
  // INP (approximate): the slowest interaction on the page.
  po('event', (l) => {
    for (const ev of l as (PerformanceEntry & { interactionId?: number })[])
      if (ev.interactionId) vitals.INP = Math.max(vitals.INP ?? 0, Math.round(ev.duration));
  }, { durationThreshold: 40 });
  const navEntry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  if (navEntry && navEntry.responseStart > 0) vitals.TTFB = Math.round(navEntry.responseStart);

  // ---- Send when the page is hidden (tab switch, app switch, navigation) --------------------
  addEventListener('load', () => setTimeout(schedule, 3000));
  addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());
  addEventListener('pagehide', () => flush());
}
