/* Hóng Sub: kho lồng tiếng chung (shared voice store), 08/12/2026.
   Like the kho dịch chung for text: the voice of a Vietnamese line is made ONCE and kept here; every player who meets
   that line plays the same clip, no AI is asked again.
   - Main characters (for GTA VI: Jason, Lucia) get an ElevenLabs voice, made the first time any player needs the line
     (only lines players really meet are paid for), never more than the monthly cap (owner, 08/12/2026: cheap option 3).
   - Every other character gets a free VieNeu voice, made ahead of time by GitHub Actions (voicekho workflow).

   Storage: Workers KV (namespace bound as VOICE).
     a:<game>:<h>   the clip (mp3), metadata {ct, who, by}
     p:<game>:<h>   a main-character line not voiced yet: {t: text, v: ElevenLabs voice id}
     g:<game>       {n, at} the game has a voice store (the apps ask once per game)
     s:<YYYY-MM>    ElevenLabs characters used this month
   <h> = the first 16 hex digits of SHA-256 of the line (NFC, spaces collapsed, trimmed), the same in every app.

   GET  /g?game=G            {n, at} or {n:0}
   GET  /a/<game>/<h>        the clip, or 404 (the app then reads the line with its own voice as before)
   GET  /stat                this month's ElevenLabs use and the cap
   POST /put?game=G&h=H      clip bytes (Content-Type audio/*), x-who header          GitHub Actions only
   POST /prem?game=G         [{h,t,v}]                                                 GitHub Actions only
   POST /meta?game=G         {n}                                                       GitHub Actions only
   POST /tag                 {lines:[{i,en,who}]} -> {labels:{i:"J|L|M|F|U"}}           GitHub Actions only
   "GitHub Actions only": the request carries a GitHub OIDC token of the hong-sub-tv repository (no password kept). */

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-who', 'Access-Control-Max-Age': '86400' };
const REPO = 'nvhnhi96-ui/hong-sub-tv';
const AUD = 'hongsub-voice';
/* 31/12/2026: the cache version. Clips are kept 30 days in each Cloudflare place and on each device (immutable); a clip
   voiced again under the same hash was heard old until then. A new number here makes every place fetch the clips again
   (cache key), and the app adds it to each clip's address (?v=, from /g), so devices fetch them again too. */
const CV = 2;
async function h16(t) { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normLine(t))); return [...new Uint8Array(d)].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join(''); }

function json(o, st = 200, h = {}) { return new Response(JSON.stringify(o), { status: st, headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS, ...h } }); }
export function gameKey(g) { return String(g || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 80); }
export function normLine(t) { return String(t || '').normalize('NFC').replace(/\s+/g, ' ').trim(); }
export async function lineHash(t) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normLine(t)));
  return [...new Uint8Array(d)].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
}
function month() { return new Date().toISOString().slice(0, 7); }

/* ---- GitHub OIDC (Actions of this repository only) ---- */
let JWKS = null, JWKS_AT = 0;
function b64u(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); }
async function fromActions(req) {
  const m = /^Bearer\s+(.+)$/.exec(req.headers.get('Authorization') || ''); if (!m) return false;
  const [h, p, s] = m[1].split('.'); if (!s) return false;
  let head, cl; try { head = JSON.parse(new TextDecoder().decode(b64u(h))); cl = JSON.parse(new TextDecoder().decode(b64u(p))); } catch (e) { return false; }
  if (cl.iss !== 'https://token.actions.githubusercontent.com' || cl.aud !== AUD || cl.repository !== REPO) return false;
  const now = Date.now() / 1000; if (!(cl.exp > now) || (cl.nbf && cl.nbf > now + 60)) return false;
  if (!JWKS || Date.now() - JWKS_AT > 3600e3) { JWKS = (await (await fetch('https://token.actions.githubusercontent.com/.well-known/jwks')).json()).keys; JWKS_AT = Date.now(); }
  const jwk = JWKS.find(k => k.kid === head.kid); if (!jwk) return false;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  return crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64u(s), new TextEncoder().encode(h + '.' + p));
}

/* ---- ElevenLabs, first time a main-character line is needed ---- */
async function eleven(env, text, voice) {
  const models = [env.MODEL || 'eleven_v4', 'eleven_multilingual_v2'];
  for (const model_id of models) {
    const r = await fetch('https://api.elevenlabs.io/v1/text-to-speech/' + voice + '?output_format=mp3_44100_64', {
      method: 'POST', headers: { 'xi-api-key': env.ELEVEN_KEY, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
      body: JSON.stringify({ text, model_id, language_code: 'vi' }),
    });
    if (r.ok) return new Uint8Array(await r.arrayBuffer());
    if (r.status !== 400 && r.status !== 422) throw new Error('eleven ' + r.status);
  }
  throw new Error('eleven model');
}

async function clip(env, ctx, game, h) {
  const got = await env.VOICE.getWithMetadata('a:' + game + ':' + h, { type: 'arrayBuffer' });
  if (got.value) return { body: got.value, ct: (got.metadata && got.metadata.ct) || 'audio/mpeg' };
  const p = await env.VOICE.get('p:' + game + ':' + h, { type: 'json' });
  if (!p || !env.ELEVEN_KEY) return null;
  const cap = parseInt(env.CAP_CHARS || '90000', 10), mk = 's:' + month();
  const used = parseInt((await env.VOICE.get(mk)) || '0', 10);
  if (used + p.t.length > cap) return null;                 /* the month's cap is reached: the app reads with its own voice */
  /* two players asking the same new line at once: only one asks ElevenLabs */
  const lock = 'l:' + game + ':' + h;
  if (await env.VOICE.get(lock)) return null;
  await env.VOICE.put(lock, '1', { expirationTtl: 60 });
  const mp3 = await eleven(env, p.t, p.v);
  await env.VOICE.put(mk, String(used + p.t.length), { expirationTtl: 40 * 86400 });
  await env.VOICE.put('a:' + game + ':' + h, mp3, { metadata: { ct: 'audio/mpeg', who: p.w || '', by: 'eleven' } });
  ctx.waitUntil(env.VOICE.delete('p:' + game + ':' + h));
  return { body: mp3, ct: 'audio/mpeg' };
}

/* ---- speaker labels for the voice cast (Workers AI, no key) ---- */
async function tag(env, lines) {
  const list = lines.map(l => l.i + '\t' + (l.who ? '[' + l.who + '] ' : '') + String(l.en).replace(/\s+/g, ' ').slice(0, 200)).join('\n');
  const sys = 'You label who speaks each subtitle line of the game Grand Theft Auto VI. Main characters: Jason Duval (man) and Lucia Caminos (woman), a criminal couple. ' +
    'Lines are in story order; a [name] hint was guessed by a machine and can be wrong (a line saying "Jason, ..." is usually said TO Jason, not by him). ' +
    'For every line answer one letter: J = Jason, L = Lucia, M = another man, F = another woman, U = cannot tell. ' +
    'Reply only with lines "number letter", one per input line, nothing else.';
  const r = await env.AI.run('@cf/meta/llama-3.3-70b-instruct-fp8-fast', { messages: [{ role: 'system', content: sys }, { role: 'user', content: list }], max_tokens: 2048, temperature: 0 });
  const out = {}, txt = String((r && (r.response || r.result || '')) || '');
  for (const m of txt.matchAll(/(\d+)\s*[:.\-)]?\s*([JLMFU])\b/g)) out[m[1]] = m[2];
  return out;
}

export default {
  async fetch(req, env, ctx) {
    const u = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    try {
      if (req.method === 'GET' && u.pathname === '/g') {
        const g = gameKey(u.searchParams.get('game'));
        const m = g ? await env.VOICE.get('g:' + g, { type: 'json', cacheTtl: 300 }) : null;
        return json(m ? { ...m, cv: CV } : { n: 0 }, 200, { 'Cache-Control': 'public, max-age=300' });
      }
      const am = /^\/a\/([^/]+)\/([0-9a-f]{16})(?:\.mp3)?$/.exec(u.pathname);
      if (req.method === 'GET' && am) {
        const game = gameKey(decodeURIComponent(am[1])), h = am[2];
        const cache = caches.default, ck = new Request('https://voice-cache/v' + CV + '/' + game + '/' + h);
        const hit = await cache.match(ck); if (hit) return hit;
        const c = await clip(env, ctx, game, h);
        if (!c) return new Response('', { status: 404, headers: { ...CORS, 'Cache-Control': 'no-store' } });
        const res = new Response(c.body, { headers: { 'Content-Type': c.ct, 'Cache-Control': 'public, max-age=2592000, immutable', ...CORS } });
        ctx.waitUntil(cache.put(ck, res.clone()));
        return res;
      }
      if (req.method === 'GET' && u.pathname === '/stat') {
        const used = parseInt((await env.VOICE.get('s:' + month())) || '0', 10);
        return json({ month: month(), elevenChars: used, cap: parseInt(env.CAP_CHARS || '90000', 10), eleven: !!env.ELEVEN_KEY });
      }
      if (req.method === 'POST') {
        if (!(await fromActions(req))) return json({ error: 'forbidden' }, 403);
        const g = gameKey(u.searchParams.get('game'));
        if (u.pathname === '/put') {
          const h = String(u.searchParams.get('h') || ''); if (!g || !/^[0-9a-f]{16}$/.test(h)) return json({ error: 'bad' }, 400);
          const body = await req.arrayBuffer(); if (body.byteLength < 200 || body.byteLength > 2e6) return json({ error: 'size' }, 400);
          await env.VOICE.put('a:' + g + ':' + h, body, { metadata: { ct: req.headers.get('Content-Type') || 'audio/mpeg', who: (req.headers.get('x-who') || '').slice(0, 30), by: 'vieneu' } });
          return json({ ok: 1 });
        }
        if (u.pathname === '/prem') {
          const arr = await req.json(); let n = 0;
          for (const x of arr) { if (/^[0-9a-f]{16}$/.test(x.h) && x.t && x.v) { await env.VOICE.put('p:' + g + ':' + x.h, JSON.stringify({ t: String(x.t).slice(0, 600), v: x.v, w: x.w || '' })); n++; } }
          return json({ ok: n });
        }
        if (u.pathname === '/meta') {
          /* 31/12/2026: the roles list (which lines have a clip per role) lives at the hash of '#vai|' + at; a new 'at'
             left it behind (30/12: every role clip unheard). It moves with 'at' now. */
          const b = await req.json(), old = await env.VOICE.get('g:' + g, { type: 'json' }), at = Date.now();
          let moved = 0;
          if (old && old.at) {
            const v = await env.VOICE.getWithMetadata('a:' + g + ':' + await h16('#vai|' + old.at), { type: 'arrayBuffer' });
            if (v && v.value) { await env.VOICE.put('a:' + g + ':' + await h16('#vai|' + at), v.value, { metadata: v.metadata || { ct: 'application/json' } }); moved = 1; }
          }
          await env.VOICE.put('g:' + g, JSON.stringify({ n: b.n | 0, at }));
          return json({ ok: 1, at, roles: moved });
        }
        if (u.pathname === '/tag') { const b = await req.json(); return json({ labels: await tag(env, (b.lines || []).slice(0, 80)) }); }
      }
      return json({ error: 'not found' }, 404);
    } catch (e) {
      return json({ error: String(e && e.message || e).slice(0, 200) }, 500);
    }
  },
};
