// Google Search Console sync. Runs from the Worker's daily cron trigger (and on demand from the
// admin panel). Uses a Google service account that has been added as a user on the Search
// Console property. Pulls the last few days (Google finalises data with a 2 to 3 day lag), so
// each run overwrites recent days with the latest numbers.

const SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly';
const b64url = (buf) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64urlText = (s) => b64url(new TextEncoder().encode(s));

function pemToDer(pem) {
  const body = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const bin = atob(body);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

/** Signed JWT for Google's OAuth token endpoint (RS256). */
export async function signJwt({ client_email, private_key }, now = Math.floor(Date.now() / 1000)) {
  const header = b64urlText(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64urlText(
    JSON.stringify({ iss: client_email, scope: SCOPE, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }),
  );
  const key = await crypto.subtle.importKey('pkcs8', pemToDer(private_key), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${claims}`));
  return `${header}.${claims}.${b64url(sig)}`;
}

async function accessToken(sa, fetchImpl) {
  const res = await fetchImpl('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: await signJwt(sa) }),
  });
  if (!res.ok) throw new Error(`Google token request failed: HTTP ${res.status}`);
  return (await res.json()).access_token;
}

async function query(property, token, body, fetchImpl) {
  const url = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(property)}/searchAnalytics/query`;
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Search Console query failed: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  return (await res.json()).rows ?? [];
}

/** Turns a full URL into a site path for display ("https://tgs.in/notes/x/" -> "/notes/x/"). */
export const pathOf = (page) => {
  try {
    return new URL(page).pathname;
  } catch {
    return page;
  }
};

/**
 * @param {{ DB: D1Database, GSC_SERVICE_ACCOUNT?: string, GSC_PROPERTY?: string }} env
 * @param {{ days?: number, today?: string, fetchImpl?: typeof fetch }} [opts]
 */
export async function syncSearchConsole(env, opts = {}) {
  const { days = 5, fetchImpl = fetch } = opts;
  if (!env.GSC_SERVICE_ACCOUNT || !env.GSC_PROPERTY) return { skipped: 'GSC_SERVICE_ACCOUNT or GSC_PROPERTY not set' };
  const db = env.DB;
  const setMeta = (key, value) =>
    db.prepare('INSERT INTO meta (key, value) VALUES (?1, ?2) ON CONFLICT (key) DO UPDATE SET value = ?2').bind(key, value);
  try {
    const sa = JSON.parse(env.GSC_SERVICE_ACCOUNT);
    const token = await accessToken(sa, fetchImpl);
    const end = opts.today ?? new Date().toISOString().slice(0, 10);
    const start = new Date(Date.parse(end) - (days - 1) * 86400000).toISOString().slice(0, 10);

    const daily = await query(env.GSC_PROPERTY, token, { startDate: start, endDate: end, dimensions: ['date'], dataState: 'all' }, fetchImpl);
    const rows = [];
    for (let startRow = 0; startRow < 100000; startRow += 25000) {
      const page = await query(
        env.GSC_PROPERTY, token,
        { startDate: start, endDate: end, dimensions: ['date', 'query', 'page'], rowLimit: 25000, startRow, dataState: 'all' },
        fetchImpl,
      );
      rows.push(...page);
      if (page.length < 25000) break;
    }

    const stmts = [
      db.prepare('DELETE FROM gsc_daily WHERE day BETWEEN ?1 AND ?2').bind(start, end),
      db.prepare('DELETE FROM gsc_rows WHERE day BETWEEN ?1 AND ?2').bind(start, end),
      ...daily.map((r) =>
        db.prepare('INSERT INTO gsc_daily (day, clicks, impressions, position) VALUES (?1, ?2, ?3, ?4)').bind(r.keys[0], r.clicks, r.impressions, r.position),
      ),
      ...rows.map((r) =>
        db
          .prepare(`INSERT INTO gsc_rows (day, query, page, clicks, impressions, position) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
                    ON CONFLICT (day, query, page) DO UPDATE SET clicks = ?4, impressions = ?5, position = ?6`)
          .bind(r.keys[0], r.keys[1].slice(0, 200), pathOf(r.keys[2]).slice(0, 200), r.clicks, r.impressions, r.position),
      ),
      setMeta('gsc_property', env.GSC_PROPERTY),
      setMeta('gsc_last_sync', new Date().toISOString()),
      db.prepare("DELETE FROM meta WHERE key = 'gsc_last_error'"),
    ];
    for (let i = 0; i < stmts.length; i += 100) await db.batch(stmts.slice(i, i + 100));
    return { start, end, days: daily.length, rows: rows.length };
  } catch (err) {
    await db.batch([setMeta('gsc_property', env.GSC_PROPERTY), setMeta('gsc_last_error', `${new Date().toISOString()} ${String(err.message ?? err)}`)]);
    return { error: String(err.message ?? err) };
  }
}
