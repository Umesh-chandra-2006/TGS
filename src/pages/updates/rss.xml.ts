import type { APIRoute } from 'astro';
import { alerts } from '../../lib/catalog';
import { site } from '../../config/site';

const esc = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!);

export const GET: APIRoute = ({ site: base }) => {
  const home = base!.href;
  const items = alerts
    .slice(0, 50)
    .map((a) => {
      const link = a.link ?? new URL(`/updates/#${a.id}`, base).href;
      return `<item><title>${esc(a.title)}</title><link>${esc(link)}</link><guid isPermaLink="false">${a.id}</guid><pubDate>${new Date(a.date + 'T06:00:00+05:30').toUTCString()}</pubDate><category>${a.category === 'exam-alert' ? 'Exam alert' : 'Current affairs'}</category>${a.summary ? `<description>${esc(a.summary)}</description>` : ''}</item>`;
    })
    .join('');
  const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${esc(site.name)} updates</title><link>${home}updates/</link><description>Exam alerts and current affairs from ${esc(site.fullName)}</description><language>en-in</language>${items}</channel></rss>`;
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
};
