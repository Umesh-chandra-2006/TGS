import type { APIRoute } from 'astro';
import { courses, resources } from '../lib/catalog';

export const GET: APIRoute = ({ site }) => {
  const today = new Date().toISOString().slice(0, 10);
  const latest = (list: { updated: string }[]) => list.reduce((m, r) => (r.updated > m ? r.updated : m), '2000-01-01');
  const urls: { loc: string; lastmod?: string }[] = [
    { loc: '/', lastmod: today },
    { loc: '/courses/' },
    { loc: '/library/', lastmod: latest(resources) },
    { loc: '/updates/', lastmod: today },
    { loc: '/practice/', lastmod: today },
    { loc: '/mentor/' },
    { loc: '/about/' },
    { loc: '/privacy/' },
  ];
  for (const c of courses) {
    urls.push({ loc: `/courses/${c.slug}/`, lastmod: latest(resources.filter((r) => r.course === c.slug)) });
    for (const s of c.subjects)
      urls.push({ loc: `/courses/${c.slug}/${s.slug}/`, lastmod: latest(resources.filter((r) => r.course === c.slug && r.subject === s.slug)) });
    if (c.group === 'ncert') for (let n = 6; n <= 12; n++) urls.push({ loc: `/courses/${c.slug}/class-${n}/` });
  }
  for (const r of resources) urls.push({ loc: `/notes/${r.id}/`, lastmod: r.updated });
  const body = urls
    .map((u) => `<url><loc>${new URL(u.loc, site).href}</loc>${u.lastmod && u.lastmod !== '2000-01-01' ? `<lastmod>${u.lastmod}</lastmod>` : ''}</url>`)
    .join('');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>`, {
    headers: { 'Content-Type': 'application/xml' },
  });
};
