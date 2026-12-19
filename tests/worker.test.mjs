// The Worker's router (worker/src/index.ts), run in Node against a fake D1 database.
// Node 22.18+ strips TypeScript types, so the real index.ts is imported as is.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/src/index.ts';

const SITE = 'https://tgs.example.in';
const TOKEN = 'x'.repeat(32);

/** A fake D1: records every statement, answers SELECTs with `rows`. */
function fakeDb(rows = []) {
  const db = { statements: [], batches: [] };
  db.prepare = (sql) => {
    const st = { sql, args: [] };
    st.bind = (...args) => ((st.args = args), st);
    st.all = async () => (db.statements.push(st), { results: rows.filter((r) => !r.match || sql.includes(r.match)).map(({ match, ...r }) => r) });
    st.first = async () => (db.statements.push(st), null);
    st.run = async () => (db.statements.push(st), { success: true });
    return st;
  };
  db.batch = async (list) => (db.batches.push(list), list.map(() => ({ success: true })));
  return db;
}

function setup({ token = TOKEN, limiter, rows } = {}) {
  const env = { DB: fakeDb(rows), SITE_ORIGIN: SITE, ADMIN_TOKEN: token, GSC_PROPERTY: '', COLLECT_LIMITER: limiter };
  const waits = [];
  const ctx = { waitUntil: (p) => waits.push(p) };
  const call = async (path, init = {}) => {
    const res = await worker.fetch(new Request(`https://tgs.example.in${path}`, init), env, ctx);
    await Promise.all(waits);
    return res;
  };
  return { env, call };
}

const browser = { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) Mobile Safari/537.36', Origin: SITE };
const beacon = (body, headers = browser) => ({ method: 'POST', headers, body: JSON.stringify(body) });

test('health, CORS and unknown paths', async () => {
  const { call } = setup();
  const h = await call('/api/health');
  assert.equal(h.status, 200);
  assert.equal((await h.json()).ok, true);
  assert.equal(h.headers.get('Access-Control-Allow-Origin'), SITE);
  assert.equal((await call('/api/health', { method: 'OPTIONS' })).status, 204);
  const nf = await call('/nope');
  assert.equal(nf.status, 404);
  assert.equal(nf.headers.get('X-Robots-Tag'), 'noindex');
});

test('collect stores a page view as day totals only', async () => {
  const { env, call } = setup();
  const res = await call('/api/collect', beacon({ t: 'pv', p: '/notes/a/?utm_source=x', v: 1, n: 1, r: 'www.google.com', l: 'te', th: 'dark' }));
  assert.equal(res.status, 204);
  const sql = env.DB.batches.flat().map((s) => s.sql).join('\n');
  assert.match(sql, /INSERT INTO pageviews/);
  assert.match(sql, /INSERT INTO sources/);
  const args = env.DB.batches.flat().flatMap((s) => s.args);
  assert.ok(args.includes('/notes/a/'), 'query string dropped from the path');
  assert.ok(args.includes('google'));
  assert.ok(!args.some((a) => typeof a === 'string' && /Mozilla|Android 14/.test(a)), 'user agent never stored');
});

test('collect refuses bad input, bots, other websites and floods', async () => {
  let { env, call } = setup();
  assert.equal((await call('/api/collect', { method: 'POST', headers: browser, body: '{oops' })).status, 400);
  assert.equal((await call('/api/collect', { method: 'POST', headers: browser, body: 'x'.repeat(9000) })).status, 413);
  assert.equal((await call('/api/collect', beacon({ t: 'pv', p: '/' }, { ...browser, 'User-Agent': 'curl/8.0' }))).status, 204);
  assert.equal((await call('/api/collect', beacon({ t: 'pv', p: '//evil.example/' }))).status, 204);
  assert.equal(env.DB.batches.length, 0, 'bots and bad paths write nothing');
  assert.equal((await call('/api/collect', beacon({ t: 'pv', p: '/' }, { ...browser, Origin: 'https://evil.example' }))).status, 403);
  assert.equal(env.DB.batches.length, 0);

  // Same-site beacons without an Origin header (older browsers) are still counted.
  const { 'Origin': _, ...noOrigin } = browser;
  assert.equal((await call('/api/collect', beacon({ t: 'pv', p: '/' }, noOrigin))).status, 204);
  assert.equal(env.DB.batches.length, 1);

  // Rate limit: the limiter sees a hash, never the raw address.
  const keys = [];
  let allow = 2;
  ({ env, call } = setup({ limiter: { limit: async ({ key }) => (keys.push(key), { success: allow-- > 0 }) } }));
  const hdr = { ...browser, 'CF-Connecting-IP': '203.0.113.7' };
  assert.equal((await call('/api/collect', beacon({ t: 'pv', p: '/' }, hdr))).status, 204);
  assert.equal((await call('/api/collect', beacon({ t: 'pv', p: '/' }, hdr))).status, 204);
  assert.equal((await call('/api/collect', beacon({ t: 'pv', p: '/' }, hdr))).status, 429);
  assert.equal(env.DB.batches.length, 2);
  assert.ok(keys.every((k) => /^[0-9a-f]{24}$/.test(k) && !k.includes('203')), 'hashed key');
  assert.equal(new Set(keys).size, 1, 'same address, same key');

  // A failing limiter never blocks counting.
  ({ env, call } = setup({ limiter: { limit: async () => { throw new Error('down'); } } }));
  assert.equal((await call('/api/collect', beacon({ t: 'pv', p: '/' }))).status, 204);
  assert.equal(env.DB.batches.length, 1);
});

test('counts returns totals for valid ids only', async () => {
  const { env, call } = setup({ rows: [{ target: 'ssc-qa-percentages-notes', kind: 'open', n: 5 }] });
  const res = await call('/api/counts?ids=ssc-qa-percentages-notes,Bad%20Id,other-id');
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { 'ssc-qa-percentages-notes': { open: 5, download: 0 }, 'other-id': { open: 0, download: 0 } });
  assert.match(res.headers.get('Cache-Control'), /max-age=300/);
  assert.deepEqual(env.DB.statements[0].args, ['ssc-qa-percentages-notes', 'other-id']);
  assert.equal((await (await call('/api/counts')).json()) && env.DB.statements.length, 1, 'no ids, no query');
});

test('admin API needs the exact token', async () => {
  const { call } = setup();
  assert.equal((await call('/api/admin/summary')).status, 401);
  assert.equal((await call('/api/admin/summary', { headers: { Authorization: 'Bearer wrong-token-wrong-token-wrong' } })).status, 401);
  assert.equal((await call('/api/admin/summary', { headers: { Authorization: `Bearer ${TOKEN}x` } })).status, 401);
  const ok = await call('/api/admin/summary?range=7d', { headers: { Authorization: `Bearer ${TOKEN}` } });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('Cache-Control'), 'no-store');
  assert.equal(typeof (await ok.json()), 'object');
  const sync = await call('/api/admin/gsc-sync', { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}` } });
  assert.match((await sync.json()).skipped, /GSC_SERVICE_ACCOUNT/);
});

test('admin API is off without a long enough token', async () => {
  for (const token of [null, 'short']) {
    const { call } = setup({ token });
    const res = await call('/api/admin/summary', { headers: { Authorization: `Bearer ${token}` } });
    assert.equal(res.status, 401);
    if (!token) assert.match((await res.json()).error, /admin disabled/);
  }
});

test("question of the day is today's (or the latest past) question", async (t) => {
  const { call } = setup();
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const questions = [{ date: '2000-01-01', stem: 'old' }, { date: today, stem: 'today' }, { date: '2999-01-01', stem: 'future' }];
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ questions })));
  const res = await call('/api/qotd');
  assert.equal((await res.json()).question.stem, 'today');
  t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 500 }));
  assert.equal((await call('/api/qotd')).status, 502);
});
