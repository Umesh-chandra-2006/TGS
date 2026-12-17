#!/usr/bin/env node
// Tells IndexNow search engines (Bing, Yandex, Seznam, Naver...) which pages changed in a deploy,
// so new notes are crawled within hours instead of days. Google does not use IndexNow; it reads
// the sitemap (submitted once in Search Console).
//
//   node scripts/indexnow.mjs --before old-sitemap.xml [--dry-run]
//
// Compares the live sitemap saved before the deploy with dist/sitemap.xml and submits pages that
// are new or have a newer <lastmod>. Needs SITE_URL and PUBLIC_INDEXNOW_KEY; skips otherwise.
import { readFile } from 'node:fs/promises';
import { changedUrls } from './lib/sitemap-diff.mjs';

const args = process.argv.slice(2);
const before = args.includes('--before') ? args[args.indexOf('--before') + 1] : null;
const dry = args.includes('--dry-run');
const site = process.env.SITE_URL;
const key = process.env.PUBLIC_INDEXNOW_KEY;

if (!site || !key) {
  console.log('IndexNow skipped: SITE_URL or PUBLIC_INDEXNOW_KEY is not set.');
  process.exit(0);
}
const next = await readFile('dist/sitemap.xml', 'utf8');
const prev = before ? await readFile(before, 'utf8').catch(() => '') : '';
const urls = changedUrls(prev, next).slice(0, 10000);
if (!urls.length) {
  console.log('IndexNow: no changed pages.');
  process.exit(0);
}
const host = new URL(site).host;
const body = { host, key, keyLocation: new URL('/indexnow-key.txt', site).href, urlList: urls };
console.log(`IndexNow: ${urls.length} changed page(s)${dry ? ' (dry run)' : ''}`);
for (const u of urls.slice(0, 20)) console.log(`  ${u}`);
if (dry) process.exit(0);
const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify(body),
});
// 200/202 = accepted. Anything else is reported but never fails the deploy.
console.log(`IndexNow answered HTTP ${res.status}`);
if (!res.ok && res.status !== 202) console.log(`::warning title=IndexNow::HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
