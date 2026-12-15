/* Hóng Sub API (Cloudflare): takes the app's small messages off honggame.store (15/12/2026).
   The apps used to send each of these straight to WordPress, which started the whole shop website for every one:
     POST /ping      the anonymous "this machine opened the app / translated today" count  (was wp-json/hgs-sub/v1/ping)
     POST /report    error reports sent by the app or by the customer                       (was .../report)
     POST /tm/add    newly translated lines for the shared library (kho dịch chung)          (was .../tm/add)
   Here they are kept in D1 (table inbox) and handed to honggame.store ONCE A MINUTE in one batch
   (POST wp-json/hgs-sub/v1/cf/inbox with the key), where WordPress files them with its own code, the same as before:
   the admin pages (Khách dùng app, báo lỗi, kho dịch chung) do not change. Only the number of calls does:
   thousands a day of single calls become one call a minute.
   Secret KEY: the same text as the WordPress option hgs_cfin_key. */

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};
const KINDS = { ping: 1, report: 1, 'tm/add': 1 };
const MAX_BODY = { ping: 2000, report: 400000, 'tm/add': 200000 };
const PING_K = ['o', 't', 'p', 'f', 'c', 's', 'r'];
const BATCH_BYTES = 1500000;   /* one call to WordPress at most ~1.5 MB */

function json(o, status) {
  return new Response(JSON.stringify(o), { status: status || 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS } });
}
/* the day in Vietnam (UTC+7), the way WordPress counts it */
function vnDay(ms) { return new Date((ms || Date.now()) + 7 * 3600e3).toISOString().slice(0, 10); }

async function take(req, env, kind) {
  const ip = req.headers.get('CF-Connecting-IP') || '';
  let text = '';
  try { text = await req.text(); } catch (e) { return json({ ok: false, error: 'body' }, 400); }
  if (text.length > MAX_BODY[kind]) return json({ ok: false, error: 'too big' }, 413);
  let p;
  try { p = JSON.parse(text); } catch (e) { return json({ ok: false, error: 'json' }, 400); }
  if (!p || typeof p !== 'object' || Array.isArray(p)) return json({ ok: false, error: 'json' }, 400);

  if (kind === 'ping') {
    const d = String(p.d || ''), k = String(p.k || '');
    if (!/^d[0-9a-f]{16,30}$/.test(d) || PING_K.indexOf(k) < 0) return json({ ok: false }, 400);
    /* a machine says the same thing many times a day: only the first of each kind (and each VIP state) goes on */
    const r = await env.DB.prepare('INSERT OR IGNORE INTO pingseen (day, d, k) VALUES (?, ?, ?)')
      .bind(vnDay(), d, k + (p.vip ? 'v' : '') + (p.sv ? 's' : '')).run();
    if (!r.meta || !r.meta.changes) return json({ ok: true });
  } else if (kind === 'report') {
    /* the same limit as honggame.store: 12 reports an hour from one address */
    const hour = Math.floor(Date.now() / 3600e3);
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM inbox WHERE kind = ? AND ip = ? AND t >= ?').bind('report', ip, hour * 3600e3).first('n');
    if (n >= 12) return json({ ok: false, code: 'busy', message: 'too many' }, 429);
  } else if (kind === 'tm/add') {
    if (!Array.isArray(p.items) || !p.items.length || String(p.game || '').trim().length < 2) return json({ ok: false, code: 'bad' }, 400);
    p.items = p.items.slice(0, 25);
  }
  /* WordPress keeps this much at most: anything piling up past it means honggame.store has not taken the batches */
  const waiting = await env.DB.prepare('SELECT COUNT(*) AS n FROM inbox').first('n');
  if (waiting > 200000) return json({ ok: false, error: 'busy' }, 503);
  await env.DB.prepare('INSERT INTO inbox (kind, ip, body, t) VALUES (?, ?, ?, ?)').bind(kind, ip, JSON.stringify(p), Date.now()).run();
  return json(kind === 'tm/add' ? { ok: true, saved: p.items.length } : { ok: true });
}

/* hand what came in to honggame.store, oldest first, in batches */
async function drain(env) {
  const wp = env.WP || 'https://honggame.store/wp-json/hgs-sub/v1/cf/inbox';
  let sent = 0;
  for (let round = 0; round < 8; round++) {
    const rows = (await env.DB.prepare('SELECT id, kind, ip, body, t FROM inbox ORDER BY id LIMIT 400').all()).results || [];
    if (!rows.length) break;
    const items = []; let bytes = 0;
    for (const r of rows) {
      if (items.length && bytes + r.body.length > BATCH_BYTES) break;
      items.push(r); bytes += r.body.length + 80;
    }
    let res, out = null;
    try {
      res = await fetch(wp + '?_=' + Date.now(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-hgs-key': env.KEY, 'User-Agent': 'hongsub-api' },
        body: JSON.stringify({ items: items.map((r) => ({ id: r.id, kind: r.kind, ip: r.ip, t: r.t, body: r.body })) }),
      });
      out = await res.json().catch(() => null);
    } catch (e) { console.log('wp down', String(e)); break; }
    if (!res.ok || !out || !out.ok) { console.log('wp said', res.status, JSON.stringify(out).slice(0, 300)); break; }
    /* WordPress answers which ids it filed; a row it could not read is dropped too, so one bad row never blocks the rest */
    const last = items[items.length - 1].id;
    await env.DB.prepare('DELETE FROM inbox WHERE id <= ?').bind(last).run();
    sent += items.length;
    if (rows.length < 400 && items.length === rows.length) break;
  }
  /* the "seen today" marks of past days are not needed any more */
  await env.DB.prepare('DELETE FROM pingseen WHERE day < ?').bind(vnDay(Date.now() - 2 * 86400e3)).run();
  return sent;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = url.pathname.replace(/^\/+|\/+$/g, '');
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (path === '') return json({ ok: true, app: 'hongsub-api' });
    if (req.method === 'POST' && KINDS[path]) return take(req, env, path);
    /* how much is waiting (for checking the hand-over to honggame.store) */
    if (path === 'stat' && url.searchParams.get('key') === env.KEY) {
      const r = (await env.DB.prepare('SELECT kind, COUNT(*) AS n, MIN(t) AS oldest FROM inbox GROUP BY kind').all()).results;
      return json({ ok: true, waiting: r });
    }
    if (path === 'drain' && req.method === 'POST' && url.searchParams.get('key') === env.KEY) return json({ ok: true, sent: await drain(env) });
    return json({ ok: false, error: 'not found' }, 404);
  },
  async scheduled(ev, env, ctx) {
    ctx.waitUntil(drain(env).then((n) => { if (n) console.log('handed to honggame.store:', n); }));
  },
};
