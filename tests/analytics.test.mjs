// Worker analytics: what a beacon turns into, what is refused, and the admin date ranges.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { statementsFor, sourceOf, cleanQuery, cleanPath, bucket, deviceOf, isBot } from '../worker/src/collect.js';
import { rangeFrom, addDays } from '../worker/src/admin.js';

const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36';
const meta = { ua: UA, country: 'IN', ownHost: 'tgs.in', day: '2026-12-17' };
const kinds = (stmts) => stmts.map((s) => s.sql.match(/INSERT INTO (\w+)/)[1]);

test('a first page view of a visit counts the page, the source and the audience', () => {
  const st = statementsFor({ t: 'pv', p: '/courses/ssc/?x=1#top', r: 'www.google.co.in', v: 1, n: 1, l: 'te', th: 'dark' }, meta);
  assert.deepEqual(kinds(st), ['pageviews', 'events', 'sources', 'audience', 'audience', 'audience', 'audience']);
  assert.deepEqual(st[0].args, ['2026-12-17', '/courses/ssc/', 1]);
  assert.deepEqual(st[2].args, ['2026-12-17', 'google', 'organic', '']);
  assert.deepEqual(st.slice(3).map((s) => s.args.slice(1)), [['device', 'mobile'], ['country', 'IN'], ['lang', 'te'], ['theme', 'dark']]);
});

test('later page views in a visit only count the page', () => {
  const st = statementsFor({ t: 'pv', p: '/library/', v: 0, n: 0, r: 'google.com' }, meta);
  assert.deepEqual(kinds(st), ['pageviews']);
  assert.deepEqual(st[0].args, ['2026-12-17', '/library/', 0]);
});

test('no row ever holds an IP, a user agent or an id', () => {
  const st = [
    ...statementsFor({ t: 'pv', p: '/', v: 1, n: 1, r: 'wa.me', u: { s: 'whatsapp', m: 'share', c: 'note' } }, { ...meta, ip: '1.2.3.4' }),
    ...statementsFor({ t: 'ev', p: '/', e: [['open', 'x-y', 1]], i: ['course:ssc'], q: ['time and work', 3], w: { LCP: 1200 } }, meta),
  ];
  const all = JSON.stringify(st.map((s) => s.args));
  assert.ok(!all.includes('1.2.3.4'));
  assert.ok(!all.includes('Mozilla'));
});

test('bots and malformed beacons are ignored', () => {
  assert.deepEqual(statementsFor({ t: 'pv', p: '/' }, { ...meta, ua: 'Googlebot/2.1' }), []);
  assert.deepEqual(statementsFor({ t: 'pv', p: '/' }, { ...meta, ua: '' }), []);
  assert.deepEqual(statementsFor({ t: 'pv', p: 'https://evil.example/' }, meta), []);
  assert.deepEqual(statementsFor({ t: 'pv', p: '//evil.example/' }, meta), []);
  assert.deepEqual(statementsFor({ t: 'zz', p: '/' }, meta), []);
  assert.deepEqual(statementsFor(null, meta), []);
  assert.ok(isBot('HeadlessChrome/120'));
  assert.ok(!isBot(UA));
});

test('events: only known kinds and safe targets, counts are capped', () => {
  const st = statementsFor(
    { t: 'ev', p: '/notes/a/', e: [['open', 'ssc-a', 1], ['open', 'ssc-a', 1], ['hack', 'x', 1], ['share', '<script>', 1], ['download', 'ssc-a', 9999]], i: ['course:ssc', 'course:ssc', 'bad target!'] },
    meta,
  );
  const rows = st.map((s) => s.args.slice(1));
  assert.deepEqual(rows, [['open', 'ssc-a', 2], ['download', 'ssc-a', 50], ['imp', 'course:ssc', 1]]);
});

test('UTM tags win over the referrer; referrers are classified', () => {
  assert.deepEqual(sourceOf('t.co', { s: 'WhatsApp', m: 'Share', c: 'CGL Launch!' }), { source: 'whatsapp', medium: 'share', campaign: 'cgl-launch' });
  assert.deepEqual(sourceOf('www.bing.com'), { source: 'bing', medium: 'organic', campaign: '' });
  assert.deepEqual(sourceOf('l.instagram.com'), { source: 'l.instagram.com', medium: 'social', campaign: '' });
  assert.deepEqual(sourceOf('m.youtube.com'), { source: 'youtube.com', medium: 'social', campaign: '' });
  assert.deepEqual(sourceOf('blog.example.org'), { source: 'blog.example.org', medium: 'referral', campaign: '' });
  assert.deepEqual(sourceOf('www.tgs.in', null, 'tgs.in'), { source: 'direct', medium: 'none', campaign: '' });
  assert.deepEqual(sourceOf(''), { source: 'direct', medium: 'none', campaign: '' });
});

test('search terms that could be personal are dropped', () => {
  assert.equal(cleanQuery('  Time   and WORK '), 'time and work');
  assert.equal(cleanQuery('ravi@gmail.com'), null);
  assert.equal(cleanQuery('call 9876543210'), null);
  assert.equal(cleanQuery('roll no 12345'), null);
  assert.equal(cleanQuery('https://x.com'), null);
  assert.equal(cleanQuery('a'), null);
  assert.equal(cleanQuery('x'.repeat(61)), null);
  assert.equal(cleanQuery('class 10 2024'), 'class 10 2024');
});

test('web vitals are bucketed by Google thresholds; junk is ignored', () => {
  assert.equal(bucket('LCP', 2500), 'good');
  assert.equal(bucket('LCP', 2501), 'ni');
  assert.equal(bucket('LCP', 4001), 'poor');
  assert.equal(bucket('CLS', 0.05), 'good');
  assert.equal(bucket('INP', 600), 'poor');
  assert.equal(bucket('XYZ', 1), null);
  assert.equal(bucket('LCP', -1), null);
  assert.equal(bucket('LCP', 'fast'), null);
  const st = statementsFor({ t: 'ev', p: '/', w: { LCP: 3000, CLS: 0.3, NOPE: 1 } }, meta);
  assert.deepEqual(st.map((s) => s.args.slice(2, 6)), [['LCP', 0, 1, 0], ['CLS', 0, 0, 1]]);
});

test('paths and devices', () => {
  assert.equal(cleanPath('/notes/x/?utm_source=a'), '/notes/x/');
  assert.equal(cleanPath('/a b/'), null);
  assert.equal(deviceOf('Mozilla/5.0 (iPad; CPU OS 17_0)'), 'tablet');
  assert.equal(deviceOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64)'), 'desktop');
  assert.equal(deviceOf(UA), 'mobile');
});

test('admin ranges default to 28 days and compare with the period before', () => {
  const r = rangeFrom(new URLSearchParams(''), '2026-12-17');
  assert.deepEqual(r, { from: '2026-11-20', to: '2026-12-17', prevFrom: '2026-10-23', prevTo: '2026-11-19', days: 28 });
  const c = rangeFrom(new URLSearchParams('from=2026-12-01&to=2026-12-07'), '2026-12-17');
  assert.equal(c.days, 7);
  assert.equal(c.prevTo, '2026-11-30');
  assert.equal(rangeFrom(new URLSearchParams('to=2030-01-01'), '2026-12-17').to, '2026-12-17');
  assert.equal(rangeFrom(new URLSearchParams('from=2020-01-01'), '2026-12-17').from, addDays('2026-12-17', -400));
  assert.equal(rangeFrom(new URLSearchParams("from=1;DROP TABLE"), '2026-12-17').from, '2026-11-20');
});
