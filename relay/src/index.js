/* Hóng Sub relay: carries subtitles from the computer / phone (Hóng Sub) to the TV apps by TV code.
   Replaces the relay on honggame.store (wp-json/hgs-sub/v1/push + pull), which every TV asked twice a second and
   which loaded the shop's website. Here each TV keeps ONE WebSocket open and gets every line the moment it is sent.

   One Durable Object per room (a TV code, or the TV's own back room: code + "T").
     GET  /ws?room=CODE[&listen=0]   WebSocket. Every text message the client sends is a push into CODE.
                                     listen=1 (default): gets every push made by others into CODE.
                                     listen=0: send only (the computer sending to the TV); it is told how many
                                     listeners (TVs) the room has: {"listeners":n}.
                                     "ping" is answered "pong" without waking the room (keep-alive).
     POST /push   {room, vi, en, who, size, pos, kind, mid, speak, zid, x, y, w, h, hold, name}   same as before
     GET  /pull?room=CODE[&since=SEQ]                                                        same as before
   Messages are cleaned the same way honggame.store did (same fields, same limits), so the apps need no changes in
   what they send. seq is a millisecond time, so it only ever goes up, even after the room was asleep. */
import { DurableObject } from 'cloudflare:workers';

const KINDS = { notice: 1, hello: 1, alive: 1, ctl: 1, zone: 1 };
/* how many messages one TV code takes in 10 s. 40 until 7/12/2026: a menu or the in-game phone (one message per box of
   screen text) went over it and subtitle lines were dropped. The apps are told the number ("rl" in the hello), so they
   can keep under it by themselves. */
const RL = 120;
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};

function roomOf(r) {
  r = String(r == null ? '' : r).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return r.length >= 4 && r.length <= 10 ? r : '';
}
function clean(s, max) {
  s = String(s == null ? '' : s).replace(/<[^>]*>/g, '').trim();
  return Array.from(s).slice(0, max).join('');
}
function num(v) { const n = typeof v === 'number' ? v : parseFloat(v); return Number.isFinite(n) ? n : null; }
function int(v) { const n = parseInt(v, 10); return Number.isFinite(n) ? n : 0; }

/* the same message honggame.store kept: anything else is dropped */
export function cleanMsg(p) {
  const kind = KINDS[p.kind] ? p.kind : 'sub';
  const d = {
    vi: clean(p.vi, 600),
    en: clean(p.en, 1500),          /* the apps pack their extra settings here (HSX1:...): a little more room */
    who: clean(p.who, 40),
    size: Math.max(0, Math.min(90, int(p.size))),
    pos: p.pos === 'top' || p.pos === 'bottom' ? p.pos : '',
    kind,
    t: Math.floor(Date.now() / 1000),
  };
  if (p.speak !== undefined && p.speak !== null) d.speak = !!p.speak && p.speak !== '0' && p.speak !== 'false';
  const mid = String(p.mid == null ? '' : p.mid).replace(/[^a-z0-9]/gi, '');
  if (mid) d.mid = mid.slice(0, 24);
  if (kind === 'zone') {
    d.zid = String(p.zid == null ? '' : p.zid).replace(/[^a-z0-9_-]/gi, '').slice(0, 24);
    for (const k of ['x', 'y', 'w', 'h']) { const v = num(p[k]); if (v !== null) d[k] = Math.max(0, Math.min(1, v)); }
    d.hold = Math.max(0, Math.min(600, int(p.hold)));
    d.name = clean(p.name, 40);
  }
  if (p.via === 'wp') d.via = 'wp';   /* sent through honggame.store by an older app */
  return d;
}

/* 23/12/2026 (shop 22:32: "LÀM 5, 1"; item 5 of the Cloudflare cost list: "đo theo từng đường gọi trong 1 ngày cho kho
   và đường truyền TV, để biết chính xác phần còn lại"). Cloudflare's pages give one number for the whole relay; this
   counts the calls per route and kind of caller: a WebSocket opened to listen (L) or to send (S), into a TV code or
   into the TV's own back room (code + T), /push, /pull, the Google voice (kept / asked from Google), preflights.
   Counted in memory and written at most once in 3 minutes per isolate to the store's database (binding DB in
   wrangler.toml, table u, "<day>|r|relay|<name>": beside the store's own count, cleaned with it after 2 days), read
   with the store's kho/idcount {routestat:'<day>'}. The first hour (23/12 22:56) gave the counts to a Durable Object
   of the relay instead: each isolate that had counted a few calls made one more Durable Object request, about 1 for
   every 4 calls counted, and those requests are the very thing being measured against the free plan. D1 has no
   charge per query, and the rows written are a few thousand a day.
   No TV code, no address, no line is kept: names and numbers only. Stops by itself at the end of 25/12/2026 (Vietnam
   time); nothing here may ever fail a call (every step is in a try). Remove once the numbers are reported (the
   binding DB too). The messages that go through an open WebSocket never pass here: Cloudflare's Durable Objects page
   counts those. */
const ST_END = Date.parse('2026-12-26T00:00:00+07:00');
const ST_SQL = 'INSERT INTO u(d,n) VALUES(?1,?2) ON CONFLICT(d) DO UPDATE SET n=n+excluded.n';
const ST = { p: new Map(), at: 0 };
const vnDay = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const stOn = () => Date.now() < ST_END;
function st(k, n) {
  try {
    if (!stOn()) return;
    if (n == null) n = 1; if (!n) return;
    if (!ST.p.has(k) && ST.p.size >= 200) return;
    if (!ST.at) ST.at = Date.now();
    ST.p.set(k, (ST.p.get(k) || 0) + n);
  } catch (e) { /* never fails a call */ }
}
function stFlush(env, ctx) {
  try {
    if (!ST.p.size) return;
    const ms = env.ST_MS != null ? +env.ST_MS : 180000;
    if (Date.now() - ST.at < ms) return;
    ST.at = Date.now();
    if (!env.DB) { ST.p.clear(); return; }   /* no database bound: nothing is kept */
    const P = [...ST.p], day = vnDay(); ST.p.clear();
    const back = () => { try { for (const [k, n] of P) ST.p.set(k, (ST.p.get(k) || 0) + n); } catch (e) { /* lost */ } };
    ctx.waitUntil((async () => { await env.DB.batch(P.concat([['flush', 1]]).map(([k, n]) => env.DB.prepare(ST_SQL).bind(day + '|r|relay|' + k, n))); })().catch(back));
  } catch (e) { /* never fails a call */ }
}
/* the kind of caller, from what its browser part says about itself */
export function uaClass(ua) {
  ua = String(ua || '');
  if (!ua) return 'none';
  if (/CFNetwork|Darwin\//.test(ua)) return 'ios-native';
  if (/^HongSub\//.test(ua)) return 'pc-main';   /* the Windows / Mac app's own sender (not its page) */
  if (/^okhttp\/|^Dalvik\//i.test(ua)) return 'tv-android';   /* the Android TV app: its sockets (okhttp) and its hello / alive by /push (Dalvik) */
  if (/Electron\//.test(ua)) return /Macintosh/.test(ua) ? 'mac' : 'win';
  if (/Tizen/i.test(ua)) return 'tv-samsung';
  if (/Web0S|webOS/i.test(ua)) return 'tv-lg';
  if (/iPhone|iPad|iPod/.test(ua)) return /Safari\//.test(ua) ? 'ios-web' : 'ios-app';
  if (/Android/.test(ua)) return /; wv\)/.test(ua) ? (/\bTV\b|BRAVIA|AFT[A-Z]|SHIELD|Chromecast|MiTV|MIBOX|SmartTV/i.test(ua) ? 'tv-android' : 'android-app') : 'android-web';
  if (/^Mozilla\//.test(ua)) return /Macintosh/.test(ua) && !/Chrome\/|Safari\//.test(ua) ? 'ios-app' : 'web';   /* an iPad's app page says "Macintosh" */
  return 'server';   /* honggame.store passing on an older app's line, tools */
}

function json(o, status) {
  return new Response(JSON.stringify(o), {
    status: status || 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS },
  });
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, '');
    /* 23/12/2026: the calls per route, for 2 days (see ST) */
    let cls = ''; try { if (stOn()) cls = uaClass(req.headers.get('User-Agent')); } catch (e) { cls = ''; }
    const mark = (name) => st(name + '|' + cls);
    stFlush(env, ctx);
    if (req.method === 'OPTIONS') { mark('options'); return new Response(null, { status: 204, headers: CORS }); }
    if (path === '' || path === '/') { mark('home'); return json({ ok: true, app: 'hongsub-relay' }); }

    if (path === '/ws') {
      if ((req.headers.get('Upgrade') || '').toLowerCase() !== 'websocket') { mark('ws-bad'); return json({ ok: false, error: 'websocket' }, 426); }
      const room = roomOf(url.searchParams.get('room'));
      if (!room) { mark('ws-bad'); return json({ ok: false, error: 'room' }, 400); }
      /* a TV code has 6 characters; the TV's own back room is its code + T */
      mark('ws.' + (url.searchParams.get('listen') !== '0' ? 'L' : 'S') + '.' + (room.length === 7 && room.endsWith('T') ? 'back' : 'code'));
      return env.ROOM.get(env.ROOM.idFromName(room)).fetch(req);
    }

    /* 23/12/2026: the counts of a day, for the relay's own test only (test.mjs starts it with --var ST_MS:0; at
       Cloudflare ST_MS is not set and this path does not exist: the shop reads the counts through the store) */
    if (path === '/stats' && req.method === 'GET' && env.DB && env.ST_MS != null && +env.ST_MS === 0) {
      const day = String(url.searchParams.get('day') || vnDay()).slice(0, 10);
      if (!/^\d{4}-\d\d-\d\d$/.test(day)) return json({ ok: false, error: 'day' }, 400);
      const rs = (await env.DB.prepare('SELECT d, n FROM u WHERE d >= ?1 AND d < ?2 ORDER BY n DESC LIMIT 600').bind(day + '|r|relay|', day + '|r|relay}').all()).results || [];
      return json({ ok: true, day, rows: rs.map((r) => [String(r.d).slice(19), r.n]) });
    }

    if (path === '/push' && req.method === 'POST') {
      let p = {};
      try { p = JSON.parse(await req.text()); } catch (e) { p = {}; }
      if (!p || typeof p !== 'object') p = {};
      for (const [k, v] of url.searchParams) if (p[k] === undefined) p[k] = v;
      const room = roomOf(p.room);
      if (!room) { mark('push-bad'); return json({ ok: false, error: 'room' }, 400); }
      const r = await env.ROOM.get(env.ROOM.idFromName(room)).push(room, cleanMsg(p));
      mark(p.via === 'wp' ? 'push-wp' : 'push'); if (!r.ok) mark('push-slow'); else if (!r.tv) mark('push-no-tv');
      return json(r, r.ok ? 200 : 429);
    }

    /* the Google voice for phones and TVs without a Vietnamese voice of their own (was honggame.store/wp-json/.../tts,
       where every sentence started WordPress: about 0.7 s before the sound). The sound of a sentence is kept at
       Cloudflare, so the same sentence asked again never goes to Google twice. */
    if (path === '/tts' && req.method === 'GET') {
      const q = Array.from(String(url.searchParams.get('q') || '').replace(/\s+/g, ' ').trim()).slice(0, 200).join('');
      if (!q) return json({ ok: false, error: 'empty' }, 400);
      const key = new Request('https://tts.hongsub.invalid/vi?q=' + encodeURIComponent(q));
      const cache = caches.default;
      let hit = await cache.match(key);
      mark(hit ? 'tts-kept' : 'tts-google');
      if (!hit) {
        let r;
        try {
          r = await fetch('https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=vi&q=' + encodeURIComponent(q), { headers: { 'User-Agent': 'Mozilla/5.0' } });
        } catch (e) { return json({ ok: false, error: 'google' }, 502); }
        if (r.status !== 200) return json({ ok: false, error: 'google ' + r.status }, 502);
        const body = await r.arrayBuffer();
        if (body.byteLength < 200) return json({ ok: false, error: 'google empty' }, 502);
        hit = new Response(body, { status: 200, headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'public, max-age=2592000', ...CORS } });
        try { await cache.put(key, hit.clone()); } catch (e) { /* not kept: still answered */ }
      }
      return hit;
    }

    if (path === '/pull') {
      const room = roomOf(url.searchParams.get('room'));
      if (!room) return json({ ok: false, error: 'room' }, 400);
      mark('pull');
      const since = url.searchParams.has('since') ? int(url.searchParams.get('since')) : null;
      return json(await env.ROOM.get(env.ROOM.idFromName(room)).pull(since));
    }

    mark('other');
    return json({ ok: false, error: 'not found' }, 404);
  },
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.seq = 0;
    this.items = [];       /* the last 40 messages, for /pull?since= (kept while the room is awake) */
    this.rl = { b: 0, n: 0 };
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  listeners(except) {
    return this.ctx.getWebSockets('L').filter((w) => w !== except && w.readyState === 1);
  }

  tellSenders(except) {
    const n = this.listeners(except).length;
    const m = JSON.stringify({ listeners: n });
    for (const w of this.ctx.getWebSockets('S')) if (w !== except && w.readyState === 1) { try { w.send(m); } catch (e) { /* gone */ } }
  }

  async fetch(req) {
    const url = new URL(req.url);
    const room = roomOf(url.searchParams.get('room'));
    const listen = url.searchParams.get('listen') !== '0';
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server, [listen ? 'L' : 'S']);
    server.serializeAttachment({ room, listen });
    if (listen) {
      server.send(JSON.stringify({ seq: this.seq, hello: 1 }));
      this.tellSenders(null);
    } else {
      server.send(JSON.stringify({ seq: this.seq, hello: 1, listeners: this.listeners(null).length, rl: RL }));
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  push(room, d, from) {
    const b = Math.floor(Date.now() / 10000);
    if (this.rl.b !== b) this.rl = { b, n: 0 };
    if (++this.rl.n > RL) return { ok: false, error: 'slow' };
    this.seq = Math.max(this.seq + 1, Date.now());
    d.seq = this.seq;
    this.items.push(d);
    if (this.items.length > 40) this.items = this.items.slice(-40);
    const out = JSON.stringify(Object.assign({}, d, { items: [d] }));
    let n = 0;
    for (const w of this.listeners(from)) { try { w.send(out); n++; } catch (e) { /* gone */ } }
    return { ok: true, seq: this.seq, tv: n };
  }

  pull(since) {
    if (!this.items.length) return { seq: this.seq };
    const last = this.items[this.items.length - 1];
    const out = Object.assign({}, last);
    if (since !== null) out.items = this.items.filter((it) => it.seq > since);
    return out;
  }

  async webSocketMessage(ws, msg) {
    if (typeof msg !== 'string' || msg === 'ping') return;
    let p;
    try { p = JSON.parse(msg); } catch (e) { return; }
    if (!p || typeof p !== 'object') return;
    const a = ws.deserializeAttachment() || {};
    if (!a.room) return;
    const r = this.push(a.room, cleanMsg(p), ws);
    if (!r.ok || p.ack) { try { ws.send(JSON.stringify({ ack: p.mid || '', ok: r.ok, seq: r.seq, tv: r.tv, error: r.error })); } catch (e) { /* gone */ } }
  }

  async webSocketClose(ws, code) {
    const a = ws.deserializeAttachment() || {};
    try { ws.close(code === 1005 || code === 1006 ? 1000 : code, 'bye'); } catch (e) { /* already closed */ }
    if (a.listen) this.tellSenders(ws);
  }

  async webSocketError(ws) {
    const a = ws.deserializeAttachment() || {};
    if (a.listen) this.tellSenders(ws);
  }
}
