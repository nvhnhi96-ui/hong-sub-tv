/* Hóng Sub: kết bạn và chat giữa game thủ (shop 13/12/2026: "có chức năng kết bạn, chat", "Làm chat trên Cloudflare").

   One Durable Object (Hub) keeps every player's friends, messages, blocks and reports in its SQLite, and holds the
   WebSockets of the players who have Hồ sơ game thủ open. It uses the WebSocket Hibernation API: a quiet hub costs
   nothing, and "ping" is answered "pong" without waking it.

   Who is who: WordPress (honggame.store, snippet "Hong Sub - Nguoi choi 3", POST /me/chat) signs a pass for the device:
   base64url(JSON {p: pid, n: name, a: av, i: pic, f: frame, g: gold, e: expires}) + "." + base64url(HMAC-SHA256(KEY, first part)).
   The hub trusts nothing else a client says about itself.

     GET  /ws?t=PASS                 WebSocket. Client sends JSON:
            {t:'req', to:PID}         friend request (or accept, when PID already asked me)
            {t:'acc', pid} / {t:'del', pid}   accept / decline, cancel or unfriend
            {t:'msg', to:PID, x:TEXT, c:CLIENT_ID}   message to a friend
            {t:'hist', pid, before?}  older messages with a friend
            {t:'read', pid}           I have read the chat with pid
            {t:'block', pid} / {t:'unblock', pid}
            {t:'rep', pid, mid?, why?}  report a player (and a message)
          Hub sends {t:'state', ...} on connect and after any change to friends, {t:'msg', m}, {t:'hist', ...},
          {t:'ack', c, id}, {t:'err', c?, e}.
     GET  /admin/reports?key=KEY     reports for the shop's admin page in WordPress
     POST /admin/ban?key=KEY  {pid, on: 1|0}  ban or unban a player from chat; {rep, st} marks a report done
     GET  /admin/isfriend?key=KEY&a=PID&b=PID  {f: 1|0}  used by honggame.store before one friend gifts Hóng Xu to another
     POST /admin/purge?key=KEY {pid}  takes one player out of chat: used by honggame.store when the player deletes the profile
   WebSocket {t:'online'} -> {t:'online', n, pids, list}: players with the app open now

   Chat chung (15/12/2026, shop: "tạo thêm chỗ chat chung"): one room for every player.
     {t:'rinfo'}               -> {t:'rinfo', n, off}   (an old hub does not answer, so the app keeps the tab hidden)
     {t:'rjoin'} / {t:'rleave'} join or leave the room; join answers {t:'room', ms, us, more, n, pin, off}
     {t:'rmsg', x, c}          send to the room; everyone in the room gets {t:'rmsg', m, u, c}
     {t:'rhist', before}       older room messages -> {t:'rhist', ms, us, more}
     {t:'rrep', id, why}       report a room message; 3 players reporting the same message hide it at once ({t:'rdel', id})
   A player never sees room messages of someone they blocked or who blocked them. Links, phone numbers and bad words are
   cleaned the same way as in private chats. At most one message every 4 seconds and 8 a minute.
     GET  /admin/room?key=KEY  the last 150 room messages (hidden ones too), muted players, pin, off
     POST /admin/ban?key=KEY  {rdel: id, on: 1|0} hide or show a room message; {mute: pid, mins} keep a player out of
          the room for mins minutes (0 lets them back); {roomoff: 1|0}; {pin: text} the shop's note above the room

   Limits (16/12/2026, audit): one player, and one network, may send only so many friend requests (req) and block /
   unblock commands an hour; over that the hub answers {t:'err', e} and does nothing. The hub asks honggame.store
   (/me/pub) only about a player it already knows of (connected once, or in a friend or block list), and keeps the
   answer, found or not, in memory for a few minutes; an unknown code gets "not found" without asking the website.
   The shop's admin (ban, mute) may still ask about any player.
*/
import { DurableObject } from 'cloudflare:workers';

const MAX_TEXT = 500;
const MAX_FRIENDS = 200;
const MAX_OUT_REQ = 30;
const PER_MIN = 20;            /* messages one player may send in a minute */
const KEEP_DAYS = 90;          /* messages older than this are deleted */
const KEEP_PER_CHAT = 300;     /* at most this many messages kept per pair of friends */
const ROOM_GAP = 4000;         /* chat chung: ms between two messages of one player */
const ROOM_PER_MIN = 8;
const ROOM_KEEP_DAYS = 30;
const ROOM_KEEP = 3000;
const ROOM_HIDE_AT = 3;        /* reports from this many players hide a room message */
const REQ_PER_HOUR = 20;       /* friend requests one player may send in an hour */
const REQ_PER_HOUR_IP = 60;    /* ... and from one network address (players on one mobile network can share it) */
const BLOCK_PER_HOUR = 30;     /* block + unblock commands one player may send in an hour */
const BLOCK_PER_HOUR_IP = 90;
const PUB_KEEP = 10 * 60000;   /* ms a /me/pub answer (found or not found) is kept in memory */
const PUB_KEEP_ERR = 60000;    /* ms when the website did not answer at all */
const PUB_MAX = 5000;          /* at most this many answers kept */

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};
function json(o, status) {
  return new Response(JSON.stringify(o), { status: status || 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS } });
}
const PID = (s) => { s = String(s == null ? '' : s).toLowerCase().replace(/[^a-f0-9]/g, ''); return s.length === 10 ? s : ''; };

function b64u(buf) {
  let s = ''; const b = new Uint8Array(buf);
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unb64u(s) {
  s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
  const bin = atob(s); const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
async function hmac(key, data) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(data)));
}
/* the pass WordPress signed; null when it is not right or too old */
export async function readPass(t, key) {
  if (!key || typeof t !== 'string' || t.length > 2000) return null;
  const i = t.indexOf('.'); if (i < 1) return null;
  const body = t.slice(0, i), sig = t.slice(i + 1);
  const want = await hmac(key, body);
  if (want.length !== sig.length) return null;
  let d = 0; for (let j = 0; j < want.length; j++) d |= want.charCodeAt(j) ^ sig.charCodeAt(j);
  if (d) return null;
  let p; try { p = JSON.parse(new TextDecoder().decode(unb64u(body))); } catch (e) { return null; }
  if (!p || !PID(p.p) || !(p.e > Date.now() / 1000)) return null;
  return card(p.p, p);
}
function cut(s, n) { return Array.from(String(s == null ? '' : s).replace(/<[^>]*>/g, '').trim()).slice(0, n).join(''); }
function card(pid, p) {
  const pic = String(p.i || p.pic || '');
  return {
    pid: PID(pid), name: cut(p.n != null ? p.n : p.name, 24) || 'Game thủ', av: String(p.a || p.av || 'pad').replace(/[^a-z]/g, '').slice(0, 12) || 'pad',
    pic: /^https:\/\/honggame\.store\/[A-Za-z0-9_./-]+$/.test(pic) ? pic : '', fr: String(p.f != null ? p.f : (p.fr || '')).replace(/[^a-z]/g, '').slice(0, 12), gold: (p.g || p.gold) ? 1 : 0,
  };
}

/* words nobody should get in a message: masked with *. Kept short on purpose (Apple asks for a filter on what players
   send each other); the shop can add words here. Matched as whole words, with their Vietnamese marks, so ordinary words
   that lose their marks the same way ("lớn", "các", "buổi") are never touched. */
const BAD = ['địt', 'đjt', 'djt', 'dit me', 'đm', 'đmm', 'dm', 'dmm', 'đcm', 'dcm', 'đkm', 'dkm', 'vcl', 'vkl', 'vl', 'clgt', 'lồn', 'l0n', 'buồi', 'cặc', 'cak',
  'đụ', 'đụ má', 'đụ mẹ', 'đéo', 'đếch', 'fuck', 'fucking', 'shit', 'bitch', 'cunt', 'nigger'];
const W = 'a-z0-9à-ỹđ';
const BAD_RE = new RegExp('(^|[^' + W + '])(' + BAD.slice().sort((x, y) => y.length - x.length).map((w) => w.replace(/ /g, '[^' + W + ']+')).join('|') + ')(?=$|[^' + W + '])', 'gu');
export function cleanText(x) {
  let s = Array.from(String(x == null ? '' : x).normalize('NFC').replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '').replace(/\n{3,}/g, '\n\n').trim()).slice(0, MAX_TEXT).join('');
  if (!s) return '';
  /* links and phone numbers are not passed on: they are how strangers sell or scam */
  s = s.replace(/\b(?:https?:\/\/|www\.)\S+/gi, '[link]').replace(/\b[a-z0-9-]+\.(?:com|net|vn|org|io|me|xyz|shop|store|link|top|ly|gg)(?:\/\S*)?(?![a-z0-9])/gi, '[link]');
  s = s.replace(/(?:\+?84|\b0)(?:[\s.-]?\d){8,10}\b/g, '[số điện thoại]');
  const low = s.toLowerCase();
  if (low.length !== s.length) return s;
  let out = '', last = 0, m;
  BAD_RE.lastIndex = 0;
  while ((m = BAD_RE.exec(low))) {
    const a = m.index + m[1].length, b = a + m[2].length;
    out += s.slice(last, a) + s.slice(a, b).replace(/[^\s]/g, '*'); last = b;
    BAD_RE.lastIndex = b;
  }
  return out + s.slice(last);
}

/* The key shared with honggame.store. It is the secret KEY when one is set; otherwise WordPress links it once:
   POST /link {key}, and the worker keeps it only when honggame.store confirms the key's hash (POST /me/chat-link),
   so nobody else can set it and the key is never copied by hand (15/12/2026). */
let KEYC = '';
async function keyOf(env, hub) {
  if (env.KEY) return env.KEY;
  if (KEYC) return KEYC;
  KEYC = (await hub.getKey()) || '';
  return KEYC;
}
/* the caller's network for the limits: an IPv4 address, or the /64 of an IPv6 one (one home or phone gets a whole /64) */
export function ipKey(s) {
  s = String(s || '').trim().toLowerCase();
  if (!s) return '';
  if (s.indexOf(':') < 0) return s.replace(/[^0-9.]/g, '').slice(0, 15);
  s = s.replace(/[^0-9a-f:]/g, '');
  const i = s.indexOf('::');
  let g;
  if (i < 0) g = s.split(':');
  else { const a = s.slice(0, i) ? s.slice(0, i).split(':') : [], b = s.slice(i + 2) ? s.slice(i + 2).split(':') : []; g = a.concat(Array(Math.max(0, 8 - a.length - b.length)).fill('0'), b); }
  return g.slice(0, 4).map((x) => (parseInt(x, 16) || 0).toString(16)).join(':') + '::/64';
}
async function sha256hex(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, '');
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (path === '' || path === '/') return json({ ok: true, app: 'hongsub-chat' });
    const hub = env.HUB.get(env.HUB.idFromName('hub'));
    if (path === '/link' && req.method === 'POST') {
      if (await keyOf(env, hub)) return json({ ok: false, error: 'linked' }, 409);
      let p = {}; try { p = await req.json(); } catch (e) { p = {}; }
      const k = String((p && p.key) || '');
      if (!/^[A-Za-z0-9]{32,80}$/.test(k)) return json({ ok: false, error: 'key' }, 400);
      const wp = String(env.WP || 'https://honggame.store/wp-json/hgs-sub/v1/me/pub').replace(/\/me\/pub$/, '/me/chat-link');
      let ok = false;
      try {
        const r = await fetch(wp, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ h: await sha256hex(k) }) });
        const j = await r.json(); ok = r.status === 200 && !!(j && j.ok === true);
      } catch (e) { ok = false; }
      if (!ok) return json({ ok: false, error: 'not confirmed' }, 403);
      await hub.setKey(k); KEYC = k;
      return json({ ok: true });
    }
    const KEY = await keyOf(env, hub);
    if (path === '/ws') {
      if ((req.headers.get('Upgrade') || '').toLowerCase() !== 'websocket') return json({ ok: false, error: 'websocket' }, 426);
      const me = KEY ? await readPass(url.searchParams.get('t'), KEY) : null;
      if (!me) return json({ ok: false, error: 'pass' }, 401);
      const h = new Headers(req.headers); h.set('X-Me', JSON.stringify(me)); h.set('X-Ip', ipKey(req.headers.get('CF-Connecting-IP')));
      return hub.fetch(new Request(req.url, { headers: h }));
    }
    if (path.startsWith('/admin/')) {
      if (!KEY) return json({ ok: false, error: 'nokey' }, 403);
      if (url.searchParams.get('key') !== KEY) return json({ ok: false, error: 'key' }, 403);
      if (path === '/admin/reports') return json(await hub.reports());
      /* 15/12/2026 (shop: "kết bạn tặng xu cho nhau"): honggame.store hỏi hai game thủ có là bạn bè không trước khi chuyển xu */
      if (path === '/admin/room') return json(await hub.roomAdmin());
      if (path === '/admin/isfriend') return json(await hub.friendCheck(url.searchParams.get('a'), url.searchParams.get('b')));
      /* 17/12/2026: a player deleted the profile in the app; honggame.store has this player taken out of chat first */
      if (path === '/admin/purge' && req.method === 'POST') {
        let p = {}; try { p = await req.json(); } catch (e) { p = {}; }
        return json(await hub.purge(p && p.pid));
      }
      if (path === '/admin/ban' && req.method === 'POST') {
        let p = {}; try { p = await req.json(); } catch (e) { p = {}; }
        return json(await hub.admin(p || {}));
      }
    }
    return json({ ok: false, error: 'not found' }, 404);
  },
};

export class Hub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.rate = new Map();
    this.pub = new Map();      /* pid -> {at, ttl, p: Promise<bool>}: answers of honggame.store /me/pub */
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => {
      this.sql.exec(`CREATE TABLE IF NOT EXISTS users (pid TEXT PRIMARY KEY, name TEXT, av TEXT, pic TEXT, fr TEXT, gold INTEGER DEFAULT 0, seen INTEGER DEFAULT 0, ban INTEGER DEFAULT 0)`);
      /* st 1: a asked b to be friends; st 2: friends (one row each way) */
      this.sql.exec(`CREATE TABLE IF NOT EXISTS fr (a TEXT, b TEXT, st INTEGER, at INTEGER, PRIMARY KEY (a, b))`);
      this.sql.exec(`CREATE INDEX IF NOT EXISTS fr_b ON fr (b, st)`);
      this.sql.exec(`CREATE TABLE IF NOT EXISTS blk (a TEXT, b TEXT, at INTEGER, PRIMARY KEY (a, b))`);
      this.sql.exec(`CREATE TABLE IF NOT EXISTS msg (id INTEGER PRIMARY KEY AUTOINCREMENT, k TEXT, f TEXT, t TEXT, x TEXT, at INTEGER)`);
      this.sql.exec(`CREATE INDEX IF NOT EXISTS msg_k ON msg (k, id)`);
      this.sql.exec(`CREATE TABLE IF NOT EXISTS rd (a TEXT, b TEXT, id INTEGER, PRIMARY KEY (a, b))`);
      this.sql.exec(`CREATE TABLE IF NOT EXISTS rep (id INTEGER PRIMARY KEY AUTOINCREMENT, by TEXT, pid TEXT, mid INTEGER, x TEXT, why TEXT, at INTEGER, st INTEGER DEFAULT 0)`);
      /* chat chung */
      this.sql.exec(`CREATE TABLE IF NOT EXISTS room (id INTEGER PRIMARY KEY AUTOINCREMENT, f TEXT, x TEXT, at INTEGER, del INTEGER DEFAULT 0)`);
      this.sql.exec(`CREATE TABLE IF NOT EXISTS rrep (id INTEGER, by TEXT, PRIMARY KEY (id, by))`);
      this.sql.exec('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT)');
      /* hourly counters for the limits on friend requests and blocks; in SQLite so a hub that sleeps keeps counting */
      this.sql.exec('CREATE TABLE IF NOT EXISTS lim (k TEXT PRIMARY KEY, h INTEGER, n INTEGER)');
      for (const c of ['ALTER TABLE users ADD COLUMN mute INTEGER DEFAULT 0', 'ALTER TABLE rep ADD COLUMN room INTEGER DEFAULT 0']) { try { this.sql.exec(c); } catch (e) { /* already there */ } }
      if (!(await ctx.storage.getAlarm())) await ctx.storage.setAlarm(Date.now() + 6 * 3600e3);
    });
  }

  getKey() { this.sql.exec('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT)'); const r = this.one("SELECT v FROM kv WHERE k='key'"); return r ? r.v : ''; }
  setKey(v) { this.sql.exec('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT)'); this.sql.exec("INSERT OR IGNORE INTO kv (k, v) VALUES ('key', ?)", v); return true; }
  q(s, ...a) { return this.sql.exec(s, ...a).toArray(); }
  one(s, ...a) { const r = this.q(s, ...a); return r.length ? r[0] : null; }
  key(a, b) { return a < b ? a + '|' + b : b + '|' + a; }
  user(pid) { return this.one('SELECT * FROM users WHERE pid=?', pid); }
  cardOf(pid) { const u = this.user(pid); return u ? { pid, name: u.name, av: u.av, pic: u.pic, fr: u.fr, gold: u.gold, seen: u.seen } : { pid, name: 'Game thủ', av: 'pad', pic: '', fr: '', gold: 0, seen: 0 }; }
  online(pid) { return this.ctx.getWebSockets(pid).some((w) => w.readyState === 1); }
  send(pid, o) { const s = JSON.stringify(o); for (const w of this.ctx.getWebSockets(pid)) { try { w.send(s); } catch (e) { /* gone */ } } }
  kvGet(k) { const r = this.one('SELECT v FROM kv WHERE k=?', k); return r ? r.v : ''; }
  kvSet(k, v) { this.sql.exec('INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)', k, String(v)); }
  roomOff() { return this.kvGet('roomoff') === '1'; }
  /* the sockets of players who have chat chung open */
  roomWs() { return this.ctx.getWebSockets().filter((w) => { if (w.readyState !== 1) return false; const a = w.deserializeAttachment() || {}; return !!a.room; }); }
  roomN() { const s = new Set(); for (const w of this.roomWs()) s.add((w.deserializeAttachment() || {}).pid); return s.size; }
  blocksOf(pid) { const s = new Set(); for (const r of this.q('SELECT a, b FROM blk WHERE a=? OR b=?', pid, pid)) s.add(r.a === pid ? r.b : r.a); return s; }
  roomPage(me, before) {
    const bl = this.blocksOf(me), out = [];
    let at = before || Number.MAX_SAFE_INTEGER, more = 0;
    for (let n = 0; n < 6 && out.length < 50; n++) {
      const rows = this.q('SELECT id, f, x, at FROM room WHERE del=0 AND id<? ORDER BY id DESC LIMIT 80', at);
      if (!rows.length) break;
      let all = true;
      for (const r of rows) { at = r.id; if (!bl.has(r.f)) out.push(r); if (out.length >= 50) { all = r === rows[rows.length - 1]; break; } }
      if (rows.length < 80 && all) { at = 0; break; }
    }
    if (out.length >= 50 && at && this.one('SELECT 1 AS x FROM room WHERE del=0 AND id<? LIMIT 1', at)) more = 1;
    out.reverse();
    const us = {}; for (const r of out) if (!us[r.f]) { const c = this.cardOf(r.f); us[r.f] = { name: c.name, av: c.av, pic: c.pic, fr: c.fr, gold: c.gold }; }
    return { ms: out, us, more };
  }
  blocked(a, b) { return !!this.one('SELECT 1 AS x FROM blk WHERE (a=? AND b=?) OR (a=? AND b=?)', a, b, b, a); }
  isFriend(a, b) { return !!this.one('SELECT 1 AS x FROM fr WHERE a=? AND b=? AND st=2', a, b); }

  /* a player we have not seen yet: their card from honggame.store. A player's command asks the website only about a
     player the hub already knows of (in a friend or block list); the shop's admin (any=true) may ask about anyone.
     Answers are kept PUB_KEEP ms, so the same code asked again does not reach the website. */
  async learn(pid, any) {
    if (this.user(pid)) return true;
    const now = Date.now(), c0 = this.pub.get(pid);
    if (c0 && now - c0.at < c0.ttl) return c0.p;
    if (!any && !this.one('SELECT 1 AS x FROM fr WHERE a=? OR b=? UNION ALL SELECT 1 AS x FROM blk WHERE a=? OR b=? LIMIT 1', pid, pid, pid, pid)) return false;
    const ent = { at: now, ttl: PUB_KEEP, p: null };
    ent.p = (async () => {
      try {
        const r = await fetch(this.env.WP || 'https://honggame.store/wp-json/hgs-sub/v1/me/pub', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pid }) });
        if (r.status >= 500) { ent.ttl = PUB_KEEP_ERR; return false; }
        if (r.status !== 200) return false;
        const c = card(pid, await r.json());
        this.sql.exec('INSERT OR IGNORE INTO users (pid,name,av,pic,fr,gold,seen) VALUES (?,?,?,?,?,?,0)', pid, c.name, c.av, c.pic, c.fr, c.gold);
        return true;
      } catch (e) { ent.ttl = PUB_KEEP_ERR; return false; }
    })();
    this.pub.delete(pid); this.pub.set(pid, ent);
    if (this.pub.size > PUB_MAX) this.pub.delete(this.pub.keys().next().value);
    return ent.p;
  }

  /* one more command of this kind from player me (and network ip) this hour; minutes until the hour ends when over */
  overHour(kind, me, ip, maxMe, maxIp) {
    const now = Date.now(), h = Math.floor(now / 3600e3), ks = [[kind + '|' + me, maxMe]];
    if (ip) ks.push([kind + '|ip|' + ip, maxIp]);
    for (const [k, max] of ks) { const r = this.one('SELECT h, n FROM lim WHERE k=?', k); if (r && r.h === h && r.n >= max) return Math.max(1, Math.ceil(((h + 1) * 3600e3 - now) / 60000)); }
    for (const [k] of ks) this.sql.exec('INSERT INTO lim (k,h,n) VALUES (?,?,1) ON CONFLICT(k) DO UPDATE SET n=CASE WHEN h=excluded.h THEN n+1 ELSE 1 END, h=excluded.h', k, h);
    return 0;
  }

  state(pid) {
    const friends = this.q('SELECT b FROM fr WHERE a=? AND st=2', pid).map((r) => {
      const c = this.cardOf(r.b), k = this.key(pid, r.b);
      const last = this.one('SELECT id, f, x, at FROM msg WHERE k=? ORDER BY id DESC LIMIT 1', k);
      const rd = this.one('SELECT id FROM rd WHERE a=? AND b=?', pid, r.b);
      const un = this.one('SELECT COUNT(*) AS n FROM msg WHERE k=? AND f=? AND id>?', k, r.b, rd ? rd.id : 0);
      return Object.assign(c, { on: this.online(r.b) ? 1 : 0, last: last ? { id: last.id, mine: last.f === pid ? 1 : 0, x: last.x, at: last.at } : null, un: un ? un.n : 0 });
    }).sort((a, b) => ((b.last ? b.last.at : 0) - (a.last ? a.last.at : 0)) || (b.on - a.on));
    const reqIn = this.q('SELECT a, at FROM fr WHERE b=? AND st=1 ORDER BY at DESC', pid).filter((r) => !this.blocked(pid, r.a)).map((r) => Object.assign(this.cardOf(r.a), { at: r.at }));
    const reqOut = this.q('SELECT b, at FROM fr WHERE a=? AND st=1 ORDER BY at DESC', pid).map((r) => Object.assign(this.cardOf(r.b), { at: r.at }));
    const blocked = this.q('SELECT b FROM blk WHERE a=?', pid).map((r) => this.cardOf(r.b));
    return { t: 'state', me: pid, friends, reqIn, reqOut, blocked, max: MAX_TEXT };
  }

  async fetch(req) {
    let me; try { me = JSON.parse(req.headers.get('X-Me') || ''); } catch (e) { me = null; }
    if (!me || !PID(me.pid)) return new Response('no', { status: 400 });
    const old = this.user(me.pid);
    if (old && old.ban) return json({ ok: false, error: 'ban' }, 403);
    this.sql.exec('INSERT INTO users (pid,name,av,pic,fr,gold,seen) VALUES (?,?,?,?,?,?,?) ON CONFLICT(pid) DO UPDATE SET name=excluded.name, av=excluded.av, pic=excluded.pic, fr=excluded.fr, gold=excluded.gold, seen=excluded.seen',
      me.pid, me.name, me.av, me.pic, me.fr, me.gold, Date.now());
    const wasOn = this.online(me.pid);
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server, [me.pid]);
    server.serializeAttachment({ pid: me.pid, ip: String(req.headers.get('X-Ip') || '').slice(0, 60) });
    server.send(JSON.stringify(this.state(me.pid)));
    if (!wasOn) this.tellFriends(me.pid);
    return new Response(null, { status: 101, webSocket: client });
  }

  /* friends who are connected get a fresh list (someone came online, went offline or changed their picture) */
  tellFriends(pid) {
    for (const r of this.q('SELECT b FROM fr WHERE a=? AND st=2', pid)) if (this.online(r.b)) this.send(r.b, this.state(r.b));
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw === 'ping' || raw.length > 4000) return;
    let p; try { p = JSON.parse(raw); } catch (e) { return; }
    if (!p || typeof p !== 'object') return;
    const att = ws.deserializeAttachment() || {}, me = att.pid, ip = att.ip || '';
    if (!me) return;
    const u = this.user(me);
    if (!u || u.ban) { try { ws.close(4003, 'ban'); } catch (e) { /* gone */ } return; }
    const err = (e) => { try { ws.send(JSON.stringify({ t: 'err', c: p.c || '', e })); } catch (x) { /* gone */ } };
    const both = (a, b) => { this.send(a, this.state(a)); if (this.online(b)) this.send(b, this.state(b)); };
    const now = Date.now();

    if (p.t === 'req') {
      const to = PID(p.to);
      if (!to || to === me) return err('Mã game thủ không đúng.');
      const wait = this.overHour('req', me, ip, REQ_PER_HOUR, REQ_PER_HOUR_IP);
      if (wait) return err('Bạn gửi lời mời kết bạn nhiều quá, thử lại sau ' + wait + ' phút nhé.');
      if (this.blocked(me, to)) return err('Không kết bạn được với game thủ này.');
      if (this.isFriend(me, to)) return both(me, to);
      if (this.one('SELECT 1 AS x FROM fr WHERE a=? AND b=? AND st=1', to, me)) return this.accept(me, to, err, both);
      if (this.one('SELECT COUNT(*) AS n FROM fr WHERE a=? AND st=1', me).n >= MAX_OUT_REQ) return err('Bạn đang chờ nhiều lời mời quá, đợi bạn bè đồng ý đã nhé.');
      if (!(await this.learn(to))) return err('Không tìm thấy game thủ có mã này.');
      this.sql.exec('INSERT OR REPLACE INTO fr (a,b,st,at) VALUES (?,?,1,?)', me, to, now);
      return both(me, to);
    }
    if (p.t === 'acc') {
      const b = PID(p.pid);
      if (!b || !this.one('SELECT 1 AS x FROM fr WHERE a=? AND b=? AND st=1', b, me)) return this.send(me, this.state(me));
      return this.accept(me, b, err, both);
    }
    if (p.t === 'del') {
      const b = PID(p.pid); if (!b) return;
      this.sql.exec('DELETE FROM fr WHERE (a=? AND b=?) OR (a=? AND b=?)', me, b, b, me);
      return both(me, b);
    }
    if (p.t === 'block' || p.t === 'unblock') {
      const b = PID(p.pid); if (!b || b === me) return;
      const wait = this.overHour('blk', me, ip, BLOCK_PER_HOUR, BLOCK_PER_HOUR_IP);
      if (wait) return err('Bạn chặn / bỏ chặn nhiều quá, thử lại sau ' + wait + ' phút nhé.');
      if (p.t === 'block') {
        /* asked before the block is written, so a code nobody knows stays unknown and the website is not asked */
        if (!this.user(b)) await this.learn(b);
        this.sql.exec('INSERT OR REPLACE INTO blk (a,b,at) VALUES (?,?,?)', me, b, now);
        this.sql.exec('DELETE FROM fr WHERE (a=? AND b=?) OR (a=? AND b=?)', me, b, b, me);
      } else this.sql.exec('DELETE FROM blk WHERE a=? AND b=?', me, b);
      return both(me, b);
    }
    if (p.t === 'msg') {
      const to = PID(p.to), c = String(p.c || '').slice(0, 40);
      if (!to || !this.isFriend(me, to) || this.blocked(me, to)) return err('Chỉ nhắn được cho bạn bè.');
      const x = cleanText(p.x); if (!x) return;
      const m = Math.floor(now / 60000), r = this.rate.get(me);
      if (r && r.m === m && r.n >= PER_MIN) return err('Bạn nhắn nhanh quá, đợi một chút nhé.');
      this.rate.set(me, { m, n: r && r.m === m ? r.n + 1 : 1 });
      const k = this.key(me, to);
      this.sql.exec('INSERT INTO msg (k,f,t,x,at) VALUES (?,?,?,?,?)', k, me, to, x, now);
      const id = this.one('SELECT last_insert_rowid() AS id').id;
      this.sql.exec('INSERT OR REPLACE INTO rd (a,b,id) VALUES (?,?,?)', me, to, id);
      const out = { t: 'msg', m: { id, f: me, t: to, x, at: now }, c };
      this.send(me, out); this.send(to, out);
      return;
    }
    if (p.t === 'hist') {
      const b = PID(p.pid); if (!b || !this.isFriend(me, b)) return;
      const before = Math.max(0, parseInt(p.before, 10) || 0);
      const ms = (before ? this.q('SELECT id, f, t, x, at FROM msg WHERE k=? AND id<? ORDER BY id DESC LIMIT 40', this.key(me, b), before)
        : this.q('SELECT id, f, t, x, at FROM msg WHERE k=? ORDER BY id DESC LIMIT 40', this.key(me, b))).reverse();
      const rd = this.one('SELECT id FROM rd WHERE a=? AND b=?', b, me);
      try { ws.send(JSON.stringify({ t: 'hist', pid: b, ms, more: ms.length === 40 ? 1 : 0, seenBy: rd ? rd.id : 0 })); } catch (e) { /* gone */ }
      return;
    }
    if (p.t === 'read') {
      const b = PID(p.pid); if (!b) return;
      const last = this.one('SELECT MAX(id) AS id FROM msg WHERE k=?', this.key(me, b));
      if (last && last.id) { this.sql.exec('INSERT OR REPLACE INTO rd (a,b,id) VALUES (?,?,?)', me, b, last.id); if (this.online(b)) this.send(b, { t: 'seen', pid: me, id: last.id }); }
      return;
    }
    if (p.t === 'online') {
      const r = this.rate.get('on|' + me);
      if (r && now - r < 5000) return;
      this.rate.set('on|' + me, now);
      try { ws.send(JSON.stringify(this.onlineNow(me))); } catch (e) { /* gone */ }
      return;
    }
    if (p.t === 'rinfo') { try { ws.send(JSON.stringify({ t: 'rinfo', n: this.roomN(), off: this.roomOff() ? 1 : 0 })); } catch (e) { /* gone */ } return; }
    if (p.t === 'rjoin' || p.t === 'rleave') {
      const a = ws.deserializeAttachment() || {}; a.room = p.t === 'rjoin' ? 1 : 0; ws.serializeAttachment(a);
      if (p.t === 'rjoin') { const pg = this.roomPage(me, 0); try { ws.send(JSON.stringify(Object.assign({ t: 'room', n: this.roomN(), pin: this.kvGet('pin'), off: this.roomOff() ? 1 : 0, mute: (u.mute || 0) > now ? u.mute : 0 }, pg))); } catch (e) { /* gone */ } }
      return;
    }
    if (p.t === 'rhist') {
      const pg = this.roomPage(me, Math.max(0, parseInt(p.before, 10) || 0));
      try { ws.send(JSON.stringify(Object.assign({ t: 'rhist' }, pg))); } catch (e) { /* gone */ }
      return;
    }
    if (p.t === 'rmsg') {
      const c = String(p.c || '').slice(0, 40);
      if (this.roomOff()) return err('Chat chung đang tạm nghỉ, quay lại sau nhé.');
      if ((u.mute || 0) > now) { const d = new Date(u.mute + 7 * 3600e3); return err('Bạn đang bị tạm khóa chat chung tới ' + String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0') + ' ngày ' + d.getUTCDate() + '/' + (d.getUTCMonth() + 1) + '.'); }
      const x = cleanText(p.x); if (!x) return;
      const k = 'room|' + me, r = this.rate.get(k), m = Math.floor(now / 60000);
      if (r && now - r.last < ROOM_GAP) return err('Bạn gửi nhanh quá, đợi vài giây nhé.');
      if (r && r.m === m && r.n >= ROOM_PER_MIN) return err('Bạn gửi nhiều quá, đợi một phút nhé.');
      this.rate.set(k, { last: now, m, n: r && r.m === m ? r.n + 1 : 1 });
      this.sql.exec('INSERT INTO room (f,x,at) VALUES (?,?,?)', me, x, now);
      const id = this.one('SELECT last_insert_rowid() AS id').id;
      const cd = this.cardOf(me), out = JSON.stringify({ t: 'rmsg', m: { id, f: me, x, at: now }, u: { name: cd.name, av: cd.av, pic: cd.pic, fr: cd.fr, gold: cd.gold }, c });
      const bl = this.blocksOf(me);
      for (const w of this.roomWs()) { const a = w.deserializeAttachment() || {}; if (a.pid !== me && bl.has(a.pid)) continue; try { w.send(out); } catch (e) { /* gone */ } }
      if (!(ws.deserializeAttachment() || {}).room) { try { ws.send(out); } catch (e) { /* gone */ } }
      return;
    }
    if (p.t === 'rrep') {
      const id = Math.max(0, parseInt(p.id, 10) || 0);
      const m = id ? this.one('SELECT f, x, del FROM room WHERE id=?', id) : null;
      if (!m || m.f === me) return;
      this.sql.exec('INSERT OR IGNORE INTO rrep (id, by) VALUES (?, ?)', id, me);
      if (!this.one('SELECT 1 AS x FROM rep WHERE by=? AND pid=? AND mid=? AND room=1', me, m.f, id))
        this.sql.exec('INSERT INTO rep (by,pid,mid,x,why,at,room) VALUES (?,?,?,?,?,?,1)', me, m.f, id, m.x, cut(p.why, 200) || 'Báo từ chat chung', now);
      if (!m.del && this.one('SELECT COUNT(*) AS n FROM rrep WHERE id=?', id).n >= ROOM_HIDE_AT) this.roomDel(id, 2);
      try { ws.send(JSON.stringify({ t: 'reported', pid: m.f })); } catch (e) { /* gone */ }
      return;
    }
    if (p.t === 'rep') {
      const b = PID(p.pid); if (!b || b === me) return;
      const mid = Math.max(0, parseInt(p.mid, 10) || 0);
      const m = mid ? this.one('SELECT x FROM msg WHERE id=? AND f=? AND k=?', mid, b, this.key(me, b)) : null;
      if (!this.one('SELECT 1 AS x FROM rep WHERE by=? AND pid=? AND mid=? AND st=0', me, b, m ? mid : 0))
        this.sql.exec('INSERT INTO rep (by,pid,mid,x,why,at) VALUES (?,?,?,?,?,?)', me, b, m ? mid : 0, m ? m.x : '', cut(p.why, 200), now);
      try { ws.send(JSON.stringify({ t: 'reported', pid: b })); } catch (e) { /* gone */ }
      return;
    }
  }

  /* hide (2 by reports, 1 by the shop) or show again (0) a room message */
  roomDel(id, v) {
    this.sql.exec('UPDATE room SET del=? WHERE id=?', v, id);
    const s = JSON.stringify(v ? { t: 'rdel', id } : { t: 'rback', id });
    for (const w of this.roomWs()) { try { w.send(s); } catch (e) { /* gone */ } }
  }
  roomTell(o) { const s = JSON.stringify(o); for (const w of this.roomWs()) { try { w.send(s); } catch (e) { /* gone */ } } }

  accept(me, b, err, both) {
    const n = this.one('SELECT COUNT(*) AS n FROM fr WHERE a=? AND st=2', me).n;
    if (n >= MAX_FRIENDS) return err('Bạn đã có ' + MAX_FRIENDS + ' bạn, bỏ bớt rồi kết bạn tiếp nhé.');
    const now = Date.now();
    this.sql.exec('INSERT OR REPLACE INTO fr (a,b,st,at) VALUES (?,?,2,?)', me, b, now);
    this.sql.exec('INSERT OR REPLACE INTO fr (a,b,st,at) VALUES (?,?,2,?)', b, me, now);
    return both(me, b);
  }

  async webSocketClose(ws) {
    const me = (ws.deserializeAttachment() || {}).pid;
    try { ws.close(); } catch (e) { /* gone */ }
    if (me && !this.online(me)) { this.sql.exec('UPDATE users SET seen=? WHERE pid=?', Date.now(), me); this.tellFriends(me); }
  }
  async webSocketError(ws) { return this.webSocketClose(ws); }

  /* every 6 hours: old messages go */
  async alarm() {
    const cut = Date.now() - KEEP_DAYS * 864e5;
    this.sql.exec('DELETE FROM msg WHERE at<?', cut);
    for (const r of this.q('SELECT k, COUNT(*) AS n FROM msg GROUP BY k HAVING n>?', KEEP_PER_CHAT)) {
      const edge = this.one('SELECT id FROM msg WHERE k=? ORDER BY id DESC LIMIT 1 OFFSET ?', r.k, KEEP_PER_CHAT - 1);
      if (edge) this.sql.exec('DELETE FROM msg WHERE k=? AND id<?', r.k, edge.id);
    }
    this.sql.exec('DELETE FROM room WHERE at<?', Date.now() - ROOM_KEEP_DAYS * 864e5);
    const re = this.one('SELECT id FROM room ORDER BY id DESC LIMIT 1 OFFSET ?', ROOM_KEEP - 1);
    if (re) this.sql.exec('DELETE FROM room WHERE id<?', re.id);
    this.sql.exec('DELETE FROM rrep WHERE id NOT IN (SELECT id FROM room)');
    this.sql.exec('DELETE FROM lim WHERE h<?', Math.floor(Date.now() / 3600e3));
    await this.ctx.storage.setAlarm(Date.now() + 6 * 3600e3);
  }

  friendCheck(a, b) { a = PID(a); b = PID(b); if (!a || !b || a === b) return { ok: false, error: 'pid' }; const ua = this.user(a), ub = this.user(b); return { ok: true, f: this.isFriend(a, b) && this.isFriend(b, a) && !this.blocked(a, b) && !(ua && ua.ban) && !(ub && ub.ban) ? 1 : 0 }; }

  /* 15/12/2026 (shop: "Hiện thị game thủ đang online"): who has the app open right now */
  onlineNow(me) {
    const seen = new Set();
    for (const w of this.ctx.getWebSockets()) {
      if (w.readyState !== 1) continue;
      const t = this.ctx.getTags(w); if (t && t[0]) seen.add(t[0]);
    }
    const pids = [...seen].filter((p) => { const u = this.user(p); return u && !u.ban; });
    const list = pids.filter((p) => p !== me && !this.blocked(me, p)).slice(0, 400).map((p) => this.cardOf(p))
      .sort((a, b) => (b.gold - a.gold) || ((b.seen || 0) - (a.seen || 0))).slice(0, 30);
    return { t: 'online', n: pids.length, pids: pids.slice(0, 500), list };
  }

  /* the shop's admin page */
  reports() {
    const reps = this.q('SELECT * FROM rep ORDER BY st ASC, id DESC LIMIT 200').map((r) => Object.assign(r, { who: this.cardOf(r.pid), byWho: this.cardOf(r.by) }));
    const bans = this.q('SELECT pid FROM users WHERE ban=1').map((r) => this.cardOf(r.pid));
    const n = this.one('SELECT (SELECT COUNT(*) FROM users) AS users, (SELECT COUNT(*) FROM fr WHERE st=2)/2 AS pairs, (SELECT COUNT(*) FROM msg) AS msgs');
    return { ok: true, reports: reps, bans, stats: n };
  }
  roomAdmin() {
    const ms = this.q('SELECT id, f, x, at, del FROM room ORDER BY id DESC LIMIT 150').map((r) => Object.assign(r, { who: this.cardOf(r.f), reps: this.one('SELECT COUNT(*) AS n FROM rrep WHERE id=?', r.id).n }));
    const now = Date.now();
    const muted = this.q('SELECT pid, mute FROM users WHERE mute>?', now).map((r) => Object.assign(this.cardOf(r.pid), { until: r.mute }));
    return { ok: true, ms, muted, pin: this.kvGet('pin'), off: this.roomOff() ? 1 : 0, n: this.roomN(), total: this.one('SELECT COUNT(*) AS n FROM room').n };
  }
  /* 17/12/2026 (shop: nút "Xóa hồ sơ" trong app; App Store guideline 5.1.1(v)). One player is taken out: friends and
     requests, private conversations (a conversation is one list, so it goes for the friend too), read marks, the
     player's own block list, the player's room messages and room reports, reports about the player's messages.
     Kept: other players' blocks of this code and a ban or a room mute, on a row with nothing else in it (the code is
     made from the device, so a player who comes back on the same device stays blocked or banned); reports the player
     made about others, without the player's code. Friends who are online get their new list at once. */
  async purge(raw) {
    const pid = PID(raw); if (!pid) return { ok: false, error: 'pid' };
    const near = this.q('SELECT a, b FROM fr WHERE a=? OR b=?', pid, pid).map((r) => (r.a === pid ? r.b : r.a));
    for (const w of this.ctx.getWebSockets(pid)) { try { w.close(4004, 'gone'); } catch (e) { /* gone */ } }
    this.sql.exec('DELETE FROM msg WHERE k LIKE ? OR k LIKE ?', pid + '|%', '%|' + pid);
    this.sql.exec('DELETE FROM rd WHERE a=? OR b=?', pid, pid);
    this.sql.exec('DELETE FROM fr WHERE a=? OR b=?', pid, pid);
    this.sql.exec('DELETE FROM blk WHERE a=?', pid);
    for (const r of this.q('SELECT id FROM room WHERE f=? AND del=0', pid)) this.roomTell({ t: 'rdel', id: r.id });
    this.sql.exec('DELETE FROM room WHERE f=?', pid);
    this.sql.exec('DELETE FROM rrep WHERE by=?', pid);
    this.sql.exec('DELETE FROM rrep WHERE id NOT IN (SELECT id FROM room)');
    this.sql.exec('DELETE FROM rep WHERE pid=?', pid);
    this.sql.exec("UPDATE rep SET by='' WHERE by=?", pid);
    const u = this.user(pid);
    if (u && (u.ban || (u.mute || 0) > Date.now())) this.sql.exec("UPDATE users SET name='', av='pad', pic='', fr='', gold=0, seen=0 WHERE pid=?", pid);
    else this.sql.exec('DELETE FROM users WHERE pid=?', pid);
    for (const o of new Set(near)) this.send(o, this.state(o));
    return { ok: true };
  }
  async admin(p) {
    if (p.rdel) { const id = parseInt(p.rdel, 10) || 0; if (id) this.roomDel(id, p.on ? 1 : 0); return { ok: true }; }
    if (p.roomoff != null) { this.kvSet('roomoff', p.roomoff ? '1' : '0'); this.roomTell({ t: 'roff', off: p.roomoff ? 1 : 0 }); return { ok: true }; }
    if (p.pin != null) { const t = cut(p.pin, 300); this.kvSet('pin', t); this.roomTell({ t: 'rpin', pin: t }); return { ok: true }; }
    if (p.mute != null) {
      const pid = PID(p.mute); if (!pid) return { ok: false, error: 'pid' };
      if (!this.user(pid)) await this.learn(pid, true);
      const mins = Math.max(0, Math.min(60 * 24 * 30, parseInt(p.mins, 10) || 0));
      this.sql.exec('UPDATE users SET mute=? WHERE pid=?', mins ? Date.now() + mins * 60000 : 0, pid);
      return { ok: true };
    }
    if (p.rep) { this.sql.exec('UPDATE rep SET st=? WHERE id=?', p.st ? 1 : 0, parseInt(p.rep, 10) || 0); return { ok: true }; }
    const pid = PID(p.pid); if (!pid) return { ok: false, error: 'pid' };
    if (!this.user(pid)) await this.learn(pid, true);
    this.sql.exec('UPDATE users SET ban=? WHERE pid=?', p.on ? 1 : 0, pid);
    if (p.on) for (const w of this.ctx.getWebSockets(pid)) { try { w.close(4003, 'ban'); } catch (e) { /* gone */ } }
    return { ok: true };
  }
}
