#!/usr/bin/env node
// Performance budget (HLD: first page under 150 KB of HTML, CSS and JS).
// Sums the home page HTML plus every stylesheet and module script it references,
// and reports raw and gzip sizes. Fails CI if the raw total is over budget.
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import path from 'node:path';

const BUDGET = 150 * 1024;
const dist = path.resolve('dist');
const pages = process.argv.slice(2).length ? process.argv.slice(2) : ['index.html', 'library/index.html', 'courses/ssc/quantitative-aptitude/index.html'];
let failed = false;

for (const page of pages) {
  const html = await readFile(path.join(dist, page), 'utf8');
  const assets = new Set();
  for (const m of html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/g)) assets.add(m[1]);
  for (const m of html.matchAll(/<script[^>]+src="([^"]+)"/g)) if (m[1].startsWith('/')) assets.add(m[1]);
  let raw = Buffer.byteLength(html);
  let gz = gzipSync(html).length;
  const rows = [[page, raw, gz]];
  for (const a of assets) {
    const buf = await readFile(path.join(dist, a.split('?')[0]));
    raw += buf.length;
    gz += gzipSync(buf).length;
    rows.push(['  ' + a, buf.length, gzipSync(buf).length]);
  }
  const kb = (n) => (n / 1024).toFixed(1).padStart(7) + ' KB';
  console.log(`\n${page}`);
  for (const [n, r, g] of rows.slice(1)) console.log(`${kb(r)} raw ${kb(g)} gzip  ${n}`);
  const isHome = page === 'index.html';
  const status = raw <= BUDGET ? 'OK' : isHome ? 'OVER BUDGET' : 'over (informational)';
  console.log(`${kb(raw)} raw ${kb(gz)} gzip  total  [${status}]`);
  if (isHome && raw > BUDGET) failed = true;
}
process.exit(failed ? 1 : 0);
