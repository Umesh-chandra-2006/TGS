#!/usr/bin/env node
// Link checker for the built site: every internal href/src in dist/**/*.html must resolve
// to a file in dist (or, for note files, in public/files when testing with sample files).
import { readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const dist = path.resolve('dist');
const filesBase = (process.env.PUBLIC_FILES_BASE_URL || '/files').replace(/\/$/, '');

async function* walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else if (e.name.endsWith('.html')) yield p;
  }
}

const broken = new Map();
let pages = 0;
let links = 0;
for await (const file of walk(dist)) {
  pages++;
  const html = await readFile(file, 'utf8');
  for (const m of html.matchAll(/\s(?:href|src)="([^"#?]*)(?:[?#][^"]*)?"/g)) {
    const url = m[1];
    if (!url.startsWith('/') || url.startsWith('//')) continue;
    links++;
    let target = path.join(dist, decodeURIComponent(url));
    const ok =
      existsSync(target) && !url.endsWith('/')
        ? true
        : existsSync(path.join(target, 'index.html')) || existsSync(target + '.html') || (existsSync(target) && !url.endsWith('/'));
    if (!ok && url.startsWith(filesBase + '/') && existsSync(path.join('public', decodeURIComponent(url)))) continue;
    if (!ok) {
      const from = path.relative(dist, file);
      if (!broken.has(url)) broken.set(url, []);
      broken.get(url).push(from);
    }
  }
}
if (broken.size) {
  console.error(`\n${broken.size} broken internal link(s):`);
  for (const [url, from] of broken) console.error(`  ${url}  (from ${from.slice(0, 3).join(', ')}${from.length > 3 ? ', ...' : ''})`);
  process.exit(1);
}
console.log(`Links OK: ${links} internal links across ${pages} pages.`);
