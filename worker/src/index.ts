/**
 * TGS serverless API (Cloudflare Worker). The site works without it; it adds:
 *
 *   GET  /api/health                 uptime check
 *   GET  /api/qotd                   today's question (Indian time), from the site's /data/questions.json
 *   POST /api/collect                privacy-safe analytics beacon (aggregate counters only)
 *   GET  /api/counts?ids=a,b         all-time open/download counts for resource ids
 *   GET  /api/admin/summary          admin panel data (Bearer ADMIN_TOKEN)
 *   POST /api/admin/gsc-sync         pull Search Console now (Bearer ADMIN_TOKEN)
 *   cron (daily)                     Search Console sync and data retention
 *
 * Storage: one D1 database (binding DB, schema in ../schema.sql). No table holds an IP address,
 * a user agent, a cookie or any identifier: every row is a per-day counter.
 */
import { statementsFor, istDay } from './collect.js';
import { summary, rangeFrom, addDays } from './admin.js';
import { syncSearchConsole } from './gsc.js';

export interface Env {
  DB: D1Database;
  SITE_ORIGIN: string; // e.g. https://tgs.in
  ADMIN_TOKEN?: string; // secret: wrangler secret put ADMIN_TOKEN
  GSC_SERVICE_ACCOUNT?: string; // secret: the service account's JSON key
  GSC_PROPERTY?: string; // e.g. sc-domain:tgs.in
  /** Cloudflare rate limiter for /api/collect (wrangler.toml [[ratelimits]]). Optional: absent locally. */
  COLLECT_LIMITER?: { limit(opts: { key: string }): Promise<{ success: boolean }> };
}

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function withCors(env: Env, res: Response) {
  const h = new Headers(res.headers);
  h.set('Access-Control-Allow-Origin', env.SITE_ORIGIN);
  h.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  h.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  h.set('Vary', 'Origin');
  return new Response(res.body, { status: res.status, headers: h });
}

const json = (data: unknown, status = 200, maxAge = 0) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': maxAge ? `public, max-age=${maxAge}` : 'no-store',
      'X-Robots-Tag': 'noindex',
    },
  });

async function digest(s: string) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
}

/** Constant-time comparison of the Bearer token with ADMIN_TOKEN (compares SHA-256 digests). */
async function isAdmin(req: Request, env: Env) {
  const token = env.ADMIN_TOKEN;
  const given = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token || token.length < 24 || !given) return false;
  const [a, b] = await Promise.all([digest(token), digest(given)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/**
 * Abuse protection for the analytics beacon, without storing anything about the visitor:
 * - a beacon that says it comes from another website (Origin header) is refused;
 * - each network address may send at most the limiter's quota per minute. The limiter only sees
 *   a SHA-256 hash of the address, keeps it in memory for that minute, and nothing is written to
 *   D1. If the limiter is missing or fails, the beacon is accepted (counting is best effort).
 */
async function collectAllowed(req: Request, env: Env): Promise<'ok' | 'origin' | 'rate'> {
  const origin = req.headers.get('Origin');
  if (origin && origin !== env.SITE_ORIGIN) return 'origin';
  if (!env.COLLECT_LIMITER) return 'ok';
  const addr = req.headers.get('CF-Connecting-IP') ?? '';
  const key = [...(await digest(`collect:${addr}`)).slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
  try {
    const { success } = await env.COLLECT_LIMITER.limit({ key });
    return success ? 'ok' : 'rate';
  } catch {
    return 'ok';
  }
}

async function retention(env: Env) {
  // Counters are small; keep 25 months for year-on-year comparison. Search Console keeps 16.
  const cut = addDays(istDay(), -760);
  const gscCut = addDays(istDay(), -490);
  await env.DB.batch([
    ...['pageviews', 'events', 'sources', 'audience', 'searches', 'vitals'].map((t) =>
      env.DB.prepare(`DELETE FROM ${t} WHERE day < ?1`).bind(cut),
    ),
    env.DB.prepare('DELETE FROM gsc_rows WHERE day < ?1').bind(gscCut),
    env.DB.prepare('DELETE FROM gsc_daily WHERE day < ?1').bind(gscCut),
  ]);
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return withCors(env, new Response(null, { status: 204 }));

    if (url.pathname === '/api/health') return withCors(env, json({ ok: true, date: istDay() }));

    if (url.pathname === '/api/qotd' && req.method === 'GET') {
      const res = await fetch(`${env.SITE_ORIGIN}/data/questions.json`, { cf: { cacheTtl: 300 } });
      if (!res.ok) return withCors(env, json({ error: 'questions unavailable' }, 502));
      const data = (await res.json()) as { questions: { date: string }[] };
      const today = istDay();
      const q = [...data.questions].reverse().find((x) => x.date <= today) ?? null;
      return withCors(env, json({ date: today, question: q }, 200, 300));
    }

    if (url.pathname === '/api/collect' && req.method === 'POST') {
      const allowed = await collectAllowed(req, env);
      if (allowed === 'origin') return withCors(env, json({ error: 'forbidden origin' }, 403));
      if (allowed === 'rate') return withCors(env, json({ error: 'too many requests' }, 429));
      const text = await req.text();
      if (text.length > 8192) return withCors(env, json({ error: 'too large' }, 413));
      let body: unknown;
      try {
        body = JSON.parse(text);
      } catch {
        return withCors(env, json({ error: 'bad json' }, 400));
      }
      const cf = (req as unknown as { cf?: { country?: string } }).cf;
      const stmts = statementsFor(body, {
        ua: req.headers.get('User-Agent') ?? '',
        country: cf?.country,
        ownHost: new URL(env.SITE_ORIGIN).host,
      });
      if (stmts.length) ctx.waitUntil(env.DB.batch(stmts.map((s) => env.DB.prepare(s.sql).bind(...s.args))));
      return withCors(env, new Response(null, { status: 204 }));
    }

    if (url.pathname === '/api/counts' && req.method === 'GET') {
      const ids = (url.searchParams.get('ids') ?? '').split(',').filter((x) => ID.test(x)).slice(0, 50);
      const out: Record<string, { open: number; download: number }> = Object.fromEntries(ids.map((id) => [id, { open: 0, download: 0 }]));
      if (ids.length) {
        const marks = ids.map((_, i) => `?${i + 1}`).join(',');
        const { results } = await env.DB.prepare(
          `SELECT target, kind, SUM(n) AS n FROM events WHERE kind IN ('open', 'download') AND target IN (${marks}) GROUP BY target, kind`,
        )
          .bind(...ids)
          .all<{ target: string; kind: 'open' | 'download'; n: number }>();
        for (const r of results ?? []) out[r.target][r.kind] = r.n;
      }
      return withCors(env, json(out, 200, 300));
    }

    if (url.pathname.startsWith('/api/admin/')) {
      if (!(await isAdmin(req, env))) return withCors(env, json({ error: env.ADMIN_TOKEN ? 'unauthorised' : 'admin disabled: set ADMIN_TOKEN' }, 401));
      if (url.pathname === '/api/admin/summary' && req.method === 'GET')
        return withCors(env, json(await summary(env.DB, rangeFrom(url.searchParams, istDay()))));
      if (url.pathname === '/api/admin/gsc-sync' && req.method === 'POST')
        return withCors(env, json(await syncSearchConsole(env, { days: Number(url.searchParams.get('days')) || 5 })));
    }

    return withCors(env, json({ error: 'not found' }, 404));
  },

  async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(Promise.all([syncSearchConsole(env), retention(env)]));
  },
};
