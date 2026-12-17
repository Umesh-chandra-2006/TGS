/**
 * TGS serverless API (Cloudflare Worker). The site works without it; it adds:
 *
 *   GET  /api/qotd          today's question (Indian time), read from the site's /data/questions.json
 *   POST /api/hit           { id, action } -> increments an aggregate counter (no cookies, no IPs stored)
 *   GET  /api/counts?ids=a,b  aggregate open/download counts for the given resource ids
 *   GET  /api/health        uptime check
 *
 * Storage: one KV namespace (COUNTS). Keys look like  hit:<action>:<id>  and  day:<yyyy-mm-dd>:<action>.
 * KV increments are not atomic; for aggregate popularity counts that small error is acceptable.
 * Abuse control: Cloudflare rate-limiting rule on /api/hit (see README), plus the id/action checks below.
 */
export interface Env {
  COUNTS: KVNamespace;
  SITE_ORIGIN: string; // e.g. https://tgs.example.in
}

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ACTIONS = new Set(['open', 'download', 'mentor']);

function istDate(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
}

function cors(env: Env, res: Response) {
  const h = new Headers(res.headers);
  h.set('Access-Control-Allow-Origin', env.SITE_ORIGIN);
  h.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  h.set('Access-Control-Allow-Headers', 'Content-Type');
  h.set('Vary', 'Origin');
  return new Response(res.body, { status: res.status, headers: h });
}

const json = (data: unknown, status = 200, maxAge = 0) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': maxAge ? `public, max-age=${maxAge}` : 'no-store',
    },
  });

async function bump(env: Env, key: string) {
  const n = Number((await env.COUNTS.get(key)) ?? 0) + 1;
  await env.COUNTS.put(key, String(n));
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return cors(env, new Response(null, { status: 204 }));

    if (url.pathname === '/api/health') return cors(env, json({ ok: true, date: istDate() }));

    if (url.pathname === '/api/qotd' && req.method === 'GET') {
      const res = await fetch(`${env.SITE_ORIGIN}/data/questions.json`, { cf: { cacheTtl: 300 } });
      if (!res.ok) return cors(env, json({ error: 'questions unavailable' }, 502));
      const data = (await res.json()) as { questions: { date: string }[] };
      const today = istDate();
      const q = [...data.questions].reverse().find((x) => x.date <= today) ?? null;
      return cors(env, json({ date: today, question: q }, 200, 300));
    }

    if (url.pathname === '/api/hit' && req.method === 'POST') {
      const len = Number(req.headers.get('content-length') ?? 0);
      if (len > 512) return cors(env, json({ error: 'too large' }, 413));
      let body: { id?: string; action?: string };
      try {
        body = await req.json();
      } catch {
        return cors(env, json({ error: 'bad json' }, 400));
      }
      const { id = '', action = '' } = body;
      if (!ID.test(id) || id.length > 120 || !ACTIONS.has(action)) return cors(env, json({ error: 'bad input' }, 400));
      ctx.waitUntil(Promise.all([bump(env, `hit:${action}:${id}`), bump(env, `day:${istDate()}:${action}`)]));
      return cors(env, new Response(null, { status: 204 }));
    }

    if (url.pathname === '/api/counts' && req.method === 'GET') {
      const ids = (url.searchParams.get('ids') ?? '').split(',').filter((x) => ID.test(x)).slice(0, 50);
      const out: Record<string, { open: number; download: number }> = {};
      await Promise.all(
        ids.map(async (id) => {
          const [o, d] = await Promise.all([env.COUNTS.get(`hit:open:${id}`), env.COUNTS.get(`hit:download:${id}`)]);
          out[id] = { open: Number(o ?? 0), download: Number(d ?? 0) };
        }),
      );
      return cors(env, json(out, 200, 60));
    }

    return cors(env, json({ error: 'not found' }, 404));
  },
};
