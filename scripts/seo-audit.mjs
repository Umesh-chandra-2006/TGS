#!/usr/bin/env node
// On-page SEO audit of the built site (run after `astro build`). Writes dist/admin/seo-audit.json
// for the admin panel's SEO tab and prints a summary. Exits 1 when any page has an error,
// so CI (npm run check:seo) catches a missing title, description, canonical or <h1>.
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { inspect, rules, siteRules, score } from './lib/seo-audit.mjs';

const dist = path.resolve('dist');
const site = process.env.SITE_URL || 'https://tgs.example.in';

async function* walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (['pagefind', 'files', 'admin'].includes(e.name)) continue; // admin: private, noindex
      yield* walk(p);
    } else if (e.name.endsWith('.html')) yield p;
  }
}

const toPath = (file) => {
  const rel = path.relative(dist, file).split(path.sep).join('/');
  return rel === 'index.html' ? '/' : rel.endsWith('/index.html') ? `/${rel.slice(0, -10)}` : `/${rel}`;
};

const pages = [];
for await (const file of walk(dist)) {
  const p = toPath(file);
  const facts = inspect(await readFile(file, 'utf8'));
  pages.push({ path: p, ...facts, issues: rules(facts, { path: p, site }) });
}
pages.sort((a, b) => a.path.localeCompare(b.path));

let sitemapPaths = null;
try {
  const xml = await readFile(path.join(dist, 'sitemap.xml'), 'utf8');
  sitemapPaths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
} catch {}

const siteIssues = siteRules(pages, sitemapPaths);
const errors = pages.reduce((n, p) => n + p.issues.filter((i) => i.level === 'error').length, 0) + siteIssues.filter((i) => i.level === 'error').length;
const warnings = pages.reduce((n, p) => n + p.issues.filter((i) => i.level === 'warning').length, 0) + siteIssues.filter((i) => i.level === 'warning').length;
const report = {
  generated: new Date().toISOString(),
  site,
  score: score(pages),
  pages: pages.length,
  indexable: pages.filter((p) => !p.noindex).length,
  errors,
  warnings,
  structuredData: [...new Set(pages.flatMap((p) => p.jsonLd.flatMap((l) => l.types ?? [])))].sort(),
  siteIssues,
  // Only what the panel needs per page, to keep the file small.
  issues: pages
    .filter((p) => p.issues.length)
    .map((p) => ({ path: p.path, title: p.title, issues: p.issues })),
};

await mkdir(path.join(dist, 'admin'), { recursive: true });
await writeFile(path.join(dist, 'admin', 'seo-audit.json'), JSON.stringify(report));

console.log(`SEO audit: ${report.pages} pages (${report.indexable} indexable), score ${report.score}/100, ${errors} errors, ${warnings} warnings.`);
for (const p of report.issues)
  for (const i of p.issues.filter((x) => x.level === 'error')) console.log(`  ERROR ${p.path}: ${i.message}`);
for (const i of siteIssues) console.log(`  ${i.level.toUpperCase()} ${i.message}${i.paths ? `: ${i.paths.slice(0, 5).join(', ')}` : ''}`);
if (errors) process.exit(1);
