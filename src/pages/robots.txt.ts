import type { APIRoute } from 'astro';

// /admin/ is the private analytics panel; /search/ result pages are thin duplicates.
export const GET: APIRoute = ({ site }) =>
  new Response(`User-agent: *\nAllow: /\nDisallow: /search/\nDisallow: /admin/\n\nSitemap: ${new URL('/sitemap.xml', site).href}\n`, {
    headers: { 'Content-Type': 'text/plain' },
  });
