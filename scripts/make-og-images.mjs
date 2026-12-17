#!/usr/bin/env node
// Draws the link-preview images (1200x630) that WhatsApp, Telegram and search show when a page
// is shared: one for the site (public/og.png) and one per course (public/og/<slug>.png), each
// with the course's line drawing in its accent colour. Run after adding a course or changing
// its title:  npm run og-images
// The PNGs are committed; the build does not run this.
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const fonts = ['ExtraBold', 'SemiBold'].map((w) => path.join(root, 'scripts/assets', `PlusJakartaSans-${w}.ttf`));
const ACCENT = { indigo: '#3446b4', teal: '#0e7c78', sky: '#1f6fb2', rose: '#c0365a', violet: '#6b46c1', amber: '#a86408', green: '#2f7d32' };
const SOFT = { indigo: '#e8ebfa', teal: '#dff3f1', sky: '#e0eefa', rose: '#fbe6ec', violet: '#efe9fb', amber: '#fbefd9', green: '#e4f3e4' };

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Greedy word wrap by an approximate character budget (good enough for short titles). */
function wrap(text, max) {
  const lines = [];
  let line = '';
  for (const w of text.split(/\s+/)) {
    if ((line + ' ' + w).trim().length > max && line) {
      lines.push(line);
      line = w;
    } else line = (line + ' ' + w).trim();
  }
  if (line) lines.push(line);
  return lines;
}

async function art(slug, color) {
  try {
    const svg = await readFile(path.join(root, 'public/art', `${slug}.svg`), 'utf8');
    const inner = svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/#000(000)?\b/g, color);
    // Draw the 320x200 artwork at 1.9x on the right, in the course colour.
    return `<g transform="translate(600 150) scale(1.75)" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${inner}</g>`;
  } catch {
    return '';
  }
}

function card({ kicker, title, sub, accent, soft, artSvg }) {
  const lines = wrap(title, 15).slice(0, 4);
  const size = lines.length > 2 ? 58 : 68;
  const titleY = 250;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <pattern id="dots" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="2" fill="${accent}" opacity="0.16"/></pattern>
  </defs>
  <rect width="1200" height="630" fill="#f6f5f0"/>
  <rect x="560" y="0" width="640" height="630" fill="${soft}"/>
  <rect x="560" y="0" width="640" height="630" fill="url(#dots)"/>
  ${artSvg}
  <rect x="0" y="0" width="1200" height="12" fill="${accent}"/>
  <g font-family="Plus Jakarta Sans">
    <rect x="72" y="72" width="64" height="64" rx="16" fill="#2a3a8c"/>
    <text x="104" y="114" text-anchor="middle" font-size="26" font-weight="800" fill="#ffffff">TGS</text>
    <text x="156" y="100" font-size="24" font-weight="800" fill="#151832">Tirumal Sir</text>
    <text x="156" y="128" font-size="20" font-weight="600" fill="#454a63">General Studies</text>
    <text x="72" y="${titleY - 30}" font-size="24" font-weight="600" fill="${accent}" letter-spacing="1">${esc(kicker.toUpperCase())}</text>
    ${lines.map((l, i) => `<text x="72" y="${titleY + 40 + i * (size + 8)}" font-size="${size}" font-weight="800" fill="#151832">${esc(l)}</text>`).join('\n    ')}
    <rect x="72" y="520" width="${Math.min(470, 30 + sub.length * 13)}" height="50" rx="25" fill="#f0a020"/>
    <text x="97" y="553" font-size="22" font-weight="800" fill="#151832">${esc(sub)}</text>
  </g>
</svg>`;
}

function render(svg) {
  return new Resvg(svg, { font: { fontFiles: fonts, loadSystemFonts: false, defaultFontFamily: 'Plus Jakarta Sans' } }).render().asPng();
}

const dir = path.join(root, 'src/content/courses');
const courses = await Promise.all(
  (await readdir(dir)).filter((f) => f.endsWith('.json')).map(async (f) => JSON.parse(await readFile(path.join(dir, f), 'utf8'))),
);
await mkdir(path.join(root, 'public/og'), { recursive: true });

await writeFile(
  path.join(root, 'public/og.png'),
  render(card({ kicker: 'SSC · Police · Railway · NCERT', title: 'Free notes for govt. exams', sub: 'Free · No sign-up · PDF and PPT', accent: '#2a3a8c', soft: '#e7eaf7', artSvg: await art('ssc', '#2a3a8c') })),
);
for (const c of courses) {
  const svg = card({
    kicker: c.group === 'ncert' ? 'Classes 6 to 12' : c.exams.slice(0, 3).join(' · ') || c.short,
    title: `${c.title} notes`,
    sub: 'Free · No sign-up · PDF and PPT',
    accent: ACCENT[c.accent],
    soft: SOFT[c.accent],
    artSvg: await art(c.slug, ACCENT[c.accent]),
  });
  await writeFile(path.join(root, 'public/og', `${c.slug}.png`), render(svg));
  console.log(`public/og/${c.slug}.png`);
}
console.log('public/og.png');
