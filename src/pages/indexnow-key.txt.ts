// IndexNow key file. Search engines (Bing, Yandex, Seznam...) fetch it to confirm that pings
// sent by the deploy workflow for this site are genuine. The key is public by design.
import type { APIRoute } from 'astro';
import { site } from '../config/site';

export const GET: APIRoute = () => new Response(site.indexNowKey, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
