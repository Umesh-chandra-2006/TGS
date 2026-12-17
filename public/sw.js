// TGS service worker: makes pages a student has opened work offline, and the site installable.
// Deliberately conservative:
//   - pages: network first (always fresh when online), saved copy when offline;
//   - build assets, artwork, icons, fonts: cache first (their URLs change when they change);
//   - never touches /api/, /admin/, note files (PDF/PPT), search index, or other sites.
const PAGES = 'tgs-pages-v1';
const ASSETS = 'tgs-assets-v1';
const OFFLINE = '/offline/';
const MAX_PAGES = 60;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(PAGES).then((c) => c.addAll([OFFLINE, '/'])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('tgs-') && k !== PAGES && k !== ASSETS).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function trim(cache, max) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (/^\/(api|admin|files|pagefind)\//.test(url.pathname) || /\.(pdf|pptx?)$/i.test(url.pathname)) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(PAGES).then((c) => c.put(url.pathname, copy).then(() => trim(c, MAX_PAGES)));
          }
          return res;
        })
        .catch(async () => (await caches.match(url.pathname, { cacheName: PAGES })) || (await caches.match(OFFLINE)) || Response.error()),
    );
    return;
  }

  if (/^\/(_astro|art|icons)\//.test(url.pathname) || /\.(woff2|svg|png)$/.test(url.pathname)) {
    e.respondWith(
      caches.open(ASSETS).then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) c.put(req, res.clone()).then(() => trim(c, 200));
        return res;
      }),
    );
  }
});
