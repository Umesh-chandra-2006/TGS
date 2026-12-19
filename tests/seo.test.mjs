// SEO audit rules, sitemap diff for IndexNow, Search Console sync, and promo/exam content rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, verify } from 'node:crypto';
import { inspect, rules, siteRules, score } from '../scripts/lib/seo-audit.mjs';
import { changedUrls } from '../scripts/lib/sitemap-diff.mjs';
import { signJwt, syncSearchConsole, pathOf } from '../worker/src/gsc.js';
import { crossCheck, promoSchema, examSchema } from '../src/lib/schema.mjs';

const page = ({ title = 'Percentages notes | SSC | TGS', desc = 'Free SSC percentages notes as PDF: shortcuts, solved examples and practice questions.', canonical = 'https://tgs.in/notes/a/', h1 = '<h1>Percentages</h1>', extra = '', robots = '' } = {}) => `<!doctype html><html lang="en"><head>
<title>${title}</title><meta name="description" content="${desc}"><link rel="canonical" href="${canonical}">
<meta property="og:image" content="https://tgs.in/og.png">${robots}
<script type="application/ld+json">{"@context":"https://schema.org","@type":"LearningResource"}</script></head>
<body><main>${h1}<p>${'word '.repeat(80)}</p>${extra}</main></body></html>`;

test('a good page has no issues', () => {
  const f = inspect(page());
  assert.equal(f.h1, 1);
  assert.deepEqual(f.jsonLd, [{ ok: true, types: ['LearningResource'] }]);
  assert.deepEqual(rules(f, { path: '/notes/a/', site: 'https://tgs.in' }), []);
});

test('missing basics are errors; style problems are warnings', () => {
  const bad = inspect(page({ desc: '', h1: '', canonical: 'https://tgs.in/other/', extra: '<img src="/x.png"><script type="application/ld+json">{oops</script>' }).replace('<meta name="description" content="">', ''));
  const codes = rules(bad, { path: '/notes/a/', site: 'https://tgs.in' }).map((i) => `${i.level}:${i.code}`);
  for (const c of ['error:description-missing', 'error:canonical-mismatch', 'error:h1-missing', 'error:img-alt-missing', 'error:jsonld-invalid'])
    assert.ok(codes.includes(c), `${c} in ${codes}`);
  assert.ok(codes.every((c) => c.startsWith('error:')));
  const long = rules(inspect(page({ title: 'x'.repeat(80) })), { path: '/notes/a/', site: 'https://tgs.in' });
  assert.deepEqual(long.map((i) => i.code), ['title-long']);
});

test('an empty alt counts as alt text, also when written as a bare attribute', () => {
  for (const img of ['<img src="/a.webp" alt="">', '<img src="/a.webp" alt sizes="100vw">', '<img alt src="/a.webp">', "<img src='/a.webp' alt='Map'>"])
    assert.equal(inspect(page({ extra: img })).imgsWithoutAlt, 0, img);
  for (const img of ['<img src="/a.webp">', '<img src="/a.webp" data-alt="x" alternate>'])
    assert.equal(inspect(page({ extra: img })).imgsWithoutAlt, 1, img);
});

test('noindex pages only need a title', () => {
  const f = inspect(page({ desc: '', canonical: '', h1: '', robots: '<meta name="robots" content="noindex">' }));
  assert.equal(f.noindex, true);
  assert.deepEqual(rules(f, { path: '/search/', site: 'https://tgs.in' }), []);
});

test('site rules find duplicates and sitemap gaps; score drops with errors', () => {
  const pages = [
    { path: '/a/', title: 'Same', description: 'd1', noindex: false, issues: [] },
    { path: '/b/', title: 'Same', description: 'd2', noindex: false, issues: [{ level: 'error', code: 'h1-missing' }] },
    { path: '/search/', title: 'Search', noindex: true, issues: [] },
  ];
  const out = siteRules(pages, ['/a/', '/gone/']);
  assert.deepEqual(out.map((i) => i.code), ['title-duplicate', 'sitemap-missing', 'sitemap-stale']);
  assert.deepEqual(out[1].paths, ['/b/']);
  assert.equal(score(pages), 50);
});

test('IndexNow submits only new or updated pages, and nothing without a baseline', () => {
  const before = '<urlset><url><loc>https://tgs.in/a/</loc><lastmod>2026-12-01</lastmod></url><url><loc>https://tgs.in/b/</loc></url></urlset>';
  const after = '<urlset><url><loc>https://tgs.in/a/</loc><lastmod>2026-12-17</lastmod></url><url><loc>https://tgs.in/b/</loc></url><url><loc>https://tgs.in/c/</loc></url></urlset>';
  assert.deepEqual(changedUrls(before, after), ['https://tgs.in/a/', 'https://tgs.in/c/']);
  assert.deepEqual(changedUrls('', after), []);
  assert.deepEqual(changedUrls(after, after), []);
});

test('Search Console: the service-account JWT is a valid RS256 signature', async () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const jwt = await signJwt({ client_email: 'sa@x.iam.gserviceaccount.com', private_key: pem }, 1000);
  const [h, c, sig] = jwt.split('.');
  const claims = JSON.parse(Buffer.from(c, 'base64url').toString());
  assert.equal(claims.iss, 'sa@x.iam.gserviceaccount.com');
  assert.equal(claims.exp, 4600);
  assert.ok(verify('RSA-SHA256', Buffer.from(`${h}.${c}`), publicKey, Buffer.from(sig, 'base64url')));
});

test('Search Console sync writes days and rows, and records errors without throwing', async () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const sa = JSON.stringify({ client_email: 'sa@x', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) });
  const ran = [];
  const db = {
    prepare: (sql) => ({ bind: (...args) => ({ sql, args }) }),
    batch: async (stmts) => ran.push(...stmts),
  };
  const fetchImpl = async (url, init) => {
    if (url.includes('oauth2')) return new Response(JSON.stringify({ access_token: 't' }));
    const body = JSON.parse(init.body);
    if (body.dimensions.length === 1) return new Response(JSON.stringify({ rows: [{ keys: ['2026-12-15'], clicks: 3, impressions: 100, position: 8.2 }] }));
    return new Response(JSON.stringify({ rows: [{ keys: ['2026-12-15', 'ssc notes', 'https://tgs.in/courses/ssc/'], clicks: 2, impressions: 40, position: 6 }] }));
  };
  const env = { DB: db, GSC_SERVICE_ACCOUNT: sa, GSC_PROPERTY: 'sc-domain:tgs.in' };
  const res = await syncSearchConsole(env, { today: '2026-12-17', fetchImpl });
  assert.deepEqual(res, { start: '2026-12-13', end: '2026-12-17', days: 1, rows: 1 });
  const row = ran.find((s) => s.sql.includes('INSERT INTO gsc_rows'));
  assert.deepEqual(row.args, ['2026-12-15', 'ssc notes', '/courses/ssc/', 2, 40, 6]);

  ran.length = 0;
  const failing = await syncSearchConsole(env, { today: '2026-12-17', fetchImpl: async () => new Response('no', { status: 403 }) });
  assert.match(failing.error, /HTTP 403/);
  assert.ok(ran.some((s) => s.args[0] === 'gsc_last_error'));
  assert.deepEqual(await syncSearchConsole({ DB: db }), { skipped: 'GSC_SERVICE_ACCOUNT or GSC_PROPERTY not set' });
  assert.equal(pathOf('https://tgs.in/notes/x/'), '/notes/x/');
});

test('promos and exams: schema and cross-checks', () => {
  const promo = promoSchema.parse({ id: 'cgl-launch', text: 'New CGL notes are here', start: '2026-12-01', end: '2026-12-31', link: '/courses/ssc/' });
  assert.deepEqual(promo.courses, []);
  assert.equal(promo.tone, 'brand');
  assert.throws(() => promoSchema.parse({ ...promo, link: 'javascript:alert(1)' }));
  assert.throws(() => examSchema.parse({ id: 'x', name: 'Exam', course: 'ssc', date: '17-12-2026' }));
  const base = { courses: [{ slug: 'ssc', subjects: [] }], resources: [], alerts: [], questions: [] };
  const errs = crossCheck({ ...base, promos: [{ ...promo, end: '2026-11-01', courses: ['nope'] }], exams: [{ id: 'e', name: 'E', course: 'nope', date: '2027-01-01' }] });
  assert.equal(errs.filter((e) => /promo|exam/.test(e)).length, 3);
});
