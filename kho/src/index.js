/* Hóng Sub: kho dịch chung trên Cloudflare (hongsub-kho), 08/12/2026.
   Shop owner: "đẩy kho chung lên Cloudflare, không để khách tải về nữa".
   The app no longer downloads a game's whole store. For each line it reads it asks here; the answer is that line (exact, or
   nearly the same when the reader misread a letter) and the next lines of the store, which the app keeps in memory only.
   A device and a network address get a daily number of lines, so nobody can copy the whole store through here.
   9/12/2026: a sentence not in the chosen game's store is looked for in every game's store before the AI is asked.

   The store itself stays in WordPress (honggame.store, table hgs_tm): every other part (players adding lines, the shop's
   own files, labels voted by 2 machines, the admin pages) keeps writing there. This worker copies it into D1 every minute
   (wp/kho-dich-chung-cloudflare.php: a first full copy, then the change log kept by MySQL triggers).

   POST /q      {g, dev, t:[texts], k:[keys], hs:[seq fingerprints], w:0|1, wn}  -> {r:[[id,kind,en,vi,who,gd,std,lk(,game)],...], win:[[[ids],end],...]}
                g may be '' (no game chosen); a line of another game than g carries that game, or '*' when several games
                have it (9/12/2026)
                win: each run of next lines, in the store's order (end 1: the game's store ends there). wn: how many next lines
                (40 by default; up to 250 when the app asks for the lines after the end of a run the player is going through)
                28/12/2026 (shop: "Cho app lấy lời dịch từ bảng từng câu thoại"): with tl 1, sp (the speaker's name of each text,
                or one name), po (the places, tl's ord, where the player may be) and pk (the last lines read, the last
                first, up to 3), each text found in the game's script
                (table tl, one row per dialogue line) also gets tl: [[text, key, ord, vi, who, gd, emo, how, [places]]]
                (ord 0: not sure, the app shows l's line) and tw: [[ord, [[ord, en, vi, who, gd, emo], ...], end]], the
                script's next rows. src/tl.js says how a row is chosen. l is read as before; nothing of it changes.
   POST /labels {g, dev}                                                     -> {r:[...]}  the game's menu labels the shop locked (kind z), once
                when the game is chosen; the app keeps them in memory only (9/12/2026, shop proposal D)
   POST /which  {t:[lines]}                                                  -> {games:[{g,hits,lk}]}   (no text)
   15/12/2026 (shop: "không có vip có sử dụng được kho thuộc vip không" ... "Sửa đi"): a VIP game's lines go only to a
   VIP member. The app sends kt, a ticket honggame.store gives a device whose VIP code is valid (wp/hong-sub-kho-ve.php,
   signed with KEY, about a day). Without it: the free games' lines (the list the shop sets, /vip/khofree, copied here
   every 10 minutes) and the shared labels only. A VIP game's line found while no game is chosen, or while a free game
   is chosen, comes back as lg [[key, game]] (no Vietnamese): the app still knows the game and shows its lock.
   The iPhone app (page served at http://127.0.0.1) has the whole library, as before.
   16/12/2026 (shop: "ok chuyển đi mấy cái bạn đề xuất"): the app's other library questions leave honggame.store too:
   GET  /pack?game=zz nhan chung&since=N  the labels shared by 3 games or more, as wp-json/hgs-sub/v1/tm/pack (only that
                store: a game's whole store is never sent)                  -> {lines:[[kind,en,vi,who,gd,std,lk]], last, more}
   POST /which  also takes {lines} (as wp-json .../tm/which) and then answers each game with its name (the app needs it)
   GET  /wp/games | /wp/aigames | /wp/hot | /wp/ps-games   the library's game lists, the "hot" games and the PS4/PS5
                game list (ps-games.json): read from honggame.store at most every 10 minutes (ps-games: 6 hours) by this
                worker, kept here (memory, then D1), so the app's many reads no longer reach the website
   POST /see    {g, dev, l:[[speaker, en], ...]}                            -> {ok, n}   the lines a player saw (17/12/2026)
   GET  /admin/stat|/admin/sync  with header x-hgs-key                        (shop only)
   GET  /admin/see?g=  /admin/see-rows?g=&who=&aw=&ak=  with header x-hgs-key (shop only): who says which line, how far
                each player got
   16/12/2026 (shop: "ZeroTTS, chạy 1 ngày"): the kho lồng tiếng (voicekho workflow, branch kho-long-tieng) voices every
   line the shop locked in a game. It used to download the game from honggame.store, closed since 9/12. Now:
   GET  /gh/lines?game=G&after=ID&n=N  the game's locked subtitle lines, in the store's order (tl=1: the per-line script, by ord)
                -> {r:[[id,en,vi,who,gd]], last, more}. Only a GitHub Actions job of this repository on the branch
                kho-long-tieng (GitHub OIDC token, audience hongsub-kho; no password kept anywhere).
   Bodies are sent as text/plain so the browser sends them without an extra CORS round trip. */

import { ensureM, addLines, ADMIN, gamesList, row19, UPSERT19, nowT, md5 } from './master.js';
import { fuzzy, fzBuild, fzState, naOf, FZ_MS } from './fuzzy.js';
import { tvcGet, tvcPut } from './tvc.js';
import { tlRowsSql, tlNearSql, tlWinSql, tlChoose, tlOut, twOut, TL_WIN, tlMigrate, tlKeys, tlPrevSql, tlAfter } from './tl.js';

const WIN = 40;                 // lines after a line found
const WIN_MAX = 250;            // lines after a line, when the app asks for more (the player is going through the run: 9/12/2026)
const CAP_DEV = 20000;          // lines a device may receive a day
const CAP_IP = 150000;          // lines a network address may receive a day
const SHARED = 'zz nhan chung'; // labels shared by 3 games or more
const XMIN = 12;                // a sentence of this many letters (key) or more is also looked for in the other games (9/12/2026)
const XWIN = 45;                // ...and of this many, found in another game, brings that game's next lines
const FREE_MS = 10 * 60e3;       // the free games' list is copied from honggame.store this often
const IOS = /^http:\/\/127\.0\.0\.1(:\d+)?$/;   // the iPhone app's page: the whole library (15/12/2026)
/* 16/12/2026 (audit; shop: "iphone vẫn miễn phí"): the Origin header alone can be written by anyone, so it no longer opens
   the whole library. The iPhone app (ios/HongSub/MainViewController.swift) puts a ticket i.<until>.<sig> in the page
   (window.HSIOS.kk), signed with IOSKEY (a secret of this worker and of the iPhone build, never in the repository), and the
   page sends it as kt. IOS_OLD=1 (a var, for the days the older iPhone builds are still in use) keeps the old rule. */
const IOS_TTL = 3 * 86400;      // an iPhone ticket is valid at most this long (s)

/* ---------- the same keys as the app (pc/web.html: norm, trKey, seqHash, tmGame) ---------- */
export function norm(s) { return String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); }
export function trKey(s) { return norm(s).replace(/ /g, ''); }
export function seqHash(k) { let a = 0x811c9dc5 | 0, b = 0x9747b28c | 0; for (let i = 0; i < k.length; i++) { const c = k.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x5bd1e995); b ^= b >>> 13; } return (a >>> 0).toString(36) + '.' + (b >>> 0).toString(36); }
export function gameOf(n) { return String(n || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 80); }
/* 53-bit hash (cyrb53): a number SQLite keeps as an INTEGER */
export function h53(str, seed = 0) {
  let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) { const ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}
export const hk = (kind, ck) => h53(kind + '|' + ck);
/* near matches: 3 words at the start, in the middle and at the end. A misread letter changes one word, so at least one of
   the three stays as it was (two, in a line of 7 words or more) */
export function anchors(text) {
  const w = norm(text).split(' ').filter(Boolean);
  if (w.length < 4) return [null, null, null];
  const m = Math.max(0, Math.floor(w.length / 2) - 1);
  return [h53('a|' + w.slice(0, 3).join(' ')), h53('m|' + w.slice(m, m + 3).join(' ')), h53('b|' + w.slice(-3).join(' '))];
}
/* one stored row -> the columns kept in D1 */
export function dbRow(r) {
  const [id, g, kind, en, vi, who, gd, std, lk] = r, ck = trKey(en), [a1, a2, a3] = kind === 's' ? anchors(en) : [null, null, null];
  return [id, g, kind, en, vi, who || '', gd || '', std ? 1 : 0, lk ? 1 : 0, hk(kind, ck), a1, a2, a3, kind === 's' ? seqHash(ck) : null];
}

/* the forms a line on screen may have in the store (as the app's tmFind0 looks: whole, without "NAME:", line by line,
   sentence by sentence, a label with its numbers written NUM) */
const NAME = /^([A-Z][A-Za-z0-9' .\-]{1,24}):\s+([\s\S]{4,})$/;
export function forms(text) {
  const t = String(text || '').trim(), main = [t], more = [];
  const m = NAME.exec(t); if (m) main.push(m[2]);
  const L = t.split('\n').map(s => s.trim()).filter(Boolean);
  if (L.length >= 2 && L.length <= 6) L.forEach(l => { more.push(l); const m2 = NAME.exec(l); if (m2) more.push(m2[2]); });
  const one = t.replace(/\s*\n\s*/g, ' ');
  if (L.length >= 2) more.push(one);
  const parts = one.split(/(?<=[.!?…。！？])\s+(?=[A-Z"'“(¿¡]|$)/).map(s => s.trim()).filter(s => s.length > 1);
  if (parts.length >= 2 && parts.length <= 6) parts.forEach(p => more.push(p));
  if (/\d/.test(t) && !/\n/.test(t) && t.split(/\s+/).length <= 6 && !/[.!?]["”’)]*$/.test(t)) { const n = (t.match(/\d[\d,.]*/g) || []).length; if (n && n <= 3) more.push(t.replace(/\d[\d,.]*/g, 'NUM')); }
  return { main: main.map(trKey).filter(k => k.length >= 2), more: more.map(trKey).filter(k => k.length >= 2) };
}
function pairs(s) { const n = s.length - 1, a = new Array(Math.max(0, n)); for (let i = 0; i < n; i++) a[i] = s.charCodeAt(i) * 65536 + s.charCodeAt(i + 1); return a.sort((x, y) => x - y); }
export function dice(a, b) {
  if (a.length < 2 || b.length < 2) return a === b ? 1 : 0;
  const x = pairs(a), y = pairs(b); let i = 0, j = 0, h = 0;
  while (i < x.length && j < y.length) { if (x[i] === y[j]) { h++; i++; j++; } else if (x[i] < y[j]) i++; else j++; }
  return 2 * h / (x.length + y.length);
}

const COLS = 'id,kind,en,vi,who,gd,std,lk';
const out = r => [r.id, r.kind, r.en, r.vi, r.who, r.gd, r.std, r.lk];
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', 'Access-Control-Expose-Headers': 'Server-Timing', 'Timing-Allow-Origin': '*' };
const json = (o, st = 200, h = {}) => new Response(JSON.stringify(o), { status: st, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors, ...h } });
const today = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);   // Vietnam's day

/* 9/12/2026 ("hiện sẵn luôn"): the same question asked again within 2 minutes on this Cloudflare machine (another player
   of the same game, near Vietnam) is answered from memory, without the database: no wait for D1. The day's line count
   of the device and its network is known here from its last question, and is still added to in the database. */
const MEM = new Map(), USE = new Map();
const MEM_MS = 120000, MEM_N = 4000;
function memGet(k) { const e = MEM.get(k); if (!e) return null; if (Date.now() - e.t > MEM_MS) { MEM.delete(k); return null; } return e; }
function memPut(k, v) { MEM.set(k, { t: Date.now(), v }); if (MEM.size > MEM_N) { for (const x of MEM.keys()) { MEM.delete(x); if (MEM.size <= MEM_N * 0.9) break; } } }
/* 15/12/2026: the free games (gameOf names). 16/12/2026 (audit): an empty list (the shop saved "no game free") or no list
   yet means no game is free; before, both opened every game */
let FREE = null, FREE_AT = 0, VDEV = null, VDEV_AT = 0;
/* 15/12/2026 (shop chose "cách 2"): the devices with a VIP code still valid, copied from honggame.store every minute,
   so an older app that sends no ticket still gets every game's lines. {dev: until (s, 0 = no end)} */
async function vdevMap(env) {
  if (Date.now() - VDEV_AT < 60000) return VDEV;
  VDEV_AT = Date.now();
  try { const v = await env.DB.prepare("SELECT v FROM meta WHERE k='vdev'").first('v'); VDEV = v ? JSON.parse(v) : null; } catch (e) {}
  return VDEV;
}
async function freeSet(env) {
  if (Date.now() - FREE_AT < 60000) return FREE;
  FREE_AT = Date.now();
  try { const v = await env.DB.prepare("SELECT v FROM meta WHERE k='free'").first('v'); const a = v ? JSON.parse(v) : null; FREE = new Set(Array.isArray(a) ? a : []); } catch (e) {}
  return FREE;
}
let HK = null; const HKS = new Map();
async function hmac32(key, s) {
  let c = HKS.get(key); if (!c) { c = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); HKS.set(key, c); }
  return b64u(await crypto.subtle.sign('HMAC', c, new TextEncoder().encode(s))).slice(0, 32);
}
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function ktSig(env, s) {
  if (!HK || HK.k !== env.KEY) HK = { k: env.KEY, c: await crypto.subtle.importKey('raw', new TextEncoder().encode(env.KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']) };
  return b64u(await crypto.subtle.sign('HMAC', HK.c, new TextEncoder().encode(s))).slice(0, 32);
}
/* may this device have every game's lines? (a VIP ticket for this device, still valid; or the iPhone app) */
async function iosOk(env, req, kt) {
  if (!IOS.test(req.headers.get('origin') || '')) return false;
  if (env.IOS_OLD === '1') return true;
  const m = /^i\.(\d{9,11})\.([A-Za-z0-9_-]{32})$/.exec(kt);
  if (!m || !env.IOSKEY) return false;
  const e = +m[1], now = Date.now() / 1000;
  if (e < now || e > now + IOS_TTL + 600) return false;
  return (await hmac32(env.IOSKEY, 'ios|' + m[1])) === m[2];
}
async function vipOk(env, req, b) {
  if (await iosOk(env, req, String(b.kt || ''))) return true;
  const dev = String(b.dev || '').slice(0, 64);
  if (dev.length < 8) return false;
  const m = /^(\d{9,11})\.([A-Za-z0-9_-]{32})$/.exec(String(b.kt || ''));
  if (m && env.KEY && +m[1] * 1000 >= Date.now() && (await ktSig(env, 'kt|' + dev + '|' + m[1])) === m[2]) return true;
  const vd = await vdevMap(env), u = vd && Object.prototype.hasOwnProperty.call(vd, dev) ? +vd[dev] : -1;
  return u === 0 || u * 1000 > Date.now();
}
async function gate(env, req, b) {
  const [vip, free] = await Promise.all([vipOk(env, req, b), freeSet(env)]);
  return { vip, open: g => vip || g === SHARED || !!(free && free.has(g)) };
}
function useOf(k) { const e = USE.get(k); return e && Date.now() - e.t < 600000 ? e : null; }
function useAdd(k, n, base) { const e = useOf(k); USE.set(k, { t: base != null || !e ? Date.now() : e.t, n: (base != null ? base : e ? e.n : 0) + n }); if (USE.size > 20000) USE.clear(); }
/* 20/12/2026 (shop: "làm đề xuất"): a machine's daily count is the number of DIFFERENT lines it got that day. Before,
   every answer counted all its lines, and the lines sent ahead (40 after each line found) came again with the next
   line and were counted again: a player who saw ~1,300 lines was counted 20,000-28,000 (26 machines of 52 over the
   cap on 20/12), lost the lines ahead and the near matches, and went to the AI. Each (machine, day, line) is kept once
   in us; only the new ones are added to the machine's and the network's count. VIP machines have no cap (gate.vip). */
/* 21/12/2026 (shop: "làm", the Cloudflare bill): the lines a machine got are no longer written one row each (table us:
   ~600,000 rows written a day for 55 machines, the 50 million a month of the plan would go at ~150 machines). Each
   isolate keeps the lines it already counted for a machine today (in memory) and adds only the new ones to the
   machine's and the network's count; the counts go to D1 together, at most every 30 s (env.CNT_MS), one row per
   machine. A count still waiting when an isolate ends is lost (at most 30 s of lines: the cap only gets kinder). */
const CNT = { p: new Map(), at: 0, seen: new Map() };
const countIds = (env, ctx, kd, ki, ids) => {
  let S = CNT.seen.get(kd); if (!S) { if (CNT.seen.size > 5000) CNT.seen.clear(); S = new Set(); CNT.seen.set(kd, S); }
  let n = 0; for (const x of ids || []) { const v = +x; if (!Number.isFinite(v) || S.has(v)) continue; S.add(v); n++; }
  if (S.size > 30000) S.clear();
  if (!n) return;
  useAdd(kd, n); useAdd(ki, n);
  CNT.p.set(kd, (CNT.p.get(kd) || 0) + n); CNT.p.set(ki, (CNT.p.get(ki) || 0) + n);
  const ms = env.CNT_MS != null ? +env.CNT_MS : 30000;
  if (Date.now() - CNT.at < ms && CNT.p.size < 400) return;
  CNT.at = Date.now(); const P = [...CNT.p]; CNT.p.clear();
  ctx.waitUntil((async () => { await ensure(env);
    await env.DB.batch(P.map(([d, k]) => env.DB.prepare('INSERT INTO u(d,n) VALUES(?1,?2) ON CONFLICT(d) DO UPDATE SET n=n+excluded.n').bind(d, k)));
  })().catch(e => { for (const [d, k] of P) CNT.p.set(d, (CNT.p.get(d) || 0) + k); if (globalThis.HS_DEBUG) console.log('countIds', String(e)); }));
};
const count = (env, ctx, kd, ki, n) => { if (n) ctx.waitUntil(env.DB.batch([kd, ki].map(d => env.DB.prepare('INSERT INTO u(d,n) VALUES(?1,?2) ON CONFLICT(d) DO UPDATE SET n=n+excluded.n').bind(d, n))).catch(() => {})); };

/* 23/12/2026 (shop 22:32: "LÀM 5, 1"; item 5 of the Cloudflare cost list: "đo theo từng đường gọi trong 1 ngày cho kho
   và đường truyền TV, để biết chính xác phần còn lại"). Cloudflare's own pages give one number per Worker; this
   counts the calls per route and per kind of caller (Android app, iPhone app, Windows / Mac app, TV, browser, the
   website's server), and for /q what each call did (answered from memory, second round, the near search, lines
   returned, rows D1 read). Counted in memory, written to u together at most once in 2 minutes per isolate under
   "<day>|r|<name>" (the hourly cleaning of u removes them after 2 days), read with kho/idcount {routestat:'<day>'}.
   The relay (relay/src/index.js) writes its own count into the same table, as "<day>|r|relay|<name>".
   No code, no address, no text of a line is kept: names and numbers only. Stops by itself at the end of 25/12/2026
   (Vietnam time); nothing here may ever fail a call (every step is in a try). Remove once the numbers are reported. */
const RT_END = Date.parse('2026-12-26T00:00:00+07:00');
const RT = { p: new Map(), at: 0 };
export function rt(k, n) {
  try {
    if (Date.now() >= RT_END) return;
    if (n == null) n = 1; if (!n) return;
    if (!RT.p.has(k) && RT.p.size >= 300) return;
    if (!RT.at) RT.at = Date.now();
    RT.p.set(k, (RT.p.get(k) || 0) + n);
  } catch (e) {}
}
export function rtFlush(env, ctx) {
  try {
    if (!RT.p.size) return;
    const ms = env.RT_MS != null ? +env.RT_MS : 120000;
    if (Date.now() - RT.at < ms) return;
    RT.at = Date.now(); const P = [...RT.p], day = today(); RT.p.clear();
    ctx.waitUntil((async () => { await ensure(env);
      await env.DB.batch(P.concat([['f|flush', 1]]).map(([k, n]) => env.DB.prepare('INSERT INTO u(d,n) VALUES(?1,?2) ON CONFLICT(d) DO UPDATE SET n=n+excluded.n').bind(day + '|r|' + k, n)));
    })().catch(() => { try { for (const [k, n] of P) RT.p.set(k, (RT.p.get(k) || 0) + n); } catch (e) {} }));
  } catch (e) {}
}
/* the kind of caller, from what its browser part says about itself (the Windows / Mac app also says its version) */
export function uaClass(ua) {
  ua = String(ua || '');
  if (!ua) return 'none';
  if (/Electron\//.test(ua)) return /Macintosh/.test(ua) ? 'mac' : 'win';
  if (/CFNetwork|Darwin\//.test(ua)) return 'ios-native';
  if (/^okhttp\/|^Dalvik\//i.test(ua)) return 'android-native';
  if (/Tizen/i.test(ua)) return 'tv-samsung';
  if (/Web0S|webOS/i.test(ua)) return 'tv-lg';
  if (/iPhone|iPad|iPod/.test(ua)) return /Safari\//.test(ua) ? 'ios-web' : 'ios-app';
  if (/Android/.test(ua)) return /; wv\)/.test(ua) ? 'android-app' : 'android-web';
  if (/^Mozilla\//.test(ua)) return /Macintosh/.test(ua) && !/Chrome\/|Safari\//.test(ua) ? 'ios-app' : 'web';   // an iPad's app page says "Macintosh"
  return 'server';   // honggame.store, GitHub Actions, the shop's tools
}
const RT_WP = new Set(['tm/add', 'tm/add-many', 'tm/pack', 'tm/which']);
function rtName(req, u) {
  const p = u.pathname, m = req.method;
  if (m === 'OPTIONS') return 'options';
  if (m === 'POST' && (p === '/q' || p === '/which' || p === '/labels' || p === '/add' || p === '/see' || p === '/gk')) return p.slice(1);
  if (m === 'GET' && p === '/pack') return 'pack';
  if (p === '/tvc') return 'tvc';
  if (m === 'GET' && p.startsWith('/wp/')) return WPGET[p.slice(4)] ? 'wp/' + p.slice(4) : 'other';
  if (p === '/gh/lines' || p === '/gh/goi-games' || p === '/gh/goi-rows') return p.slice(1);
  if (p.startsWith('/admin/wp/')) return RT_WP.has(p.slice(10)) ? 'admin/wp/' + p.slice(10) : 'admin/wp';
  if (p.startsWith('/admin/')) return 'admin';
  if (p === '/') return 'home';
  return 'other';
}
function rtCall(req, u) {
  try {
    if (Date.now() >= RT_END) return;
    const name = rtName(req, u), ua = req.headers.get('user-agent') || '', c = uaClass(ua);
    rt('c|' + name + '|' + c);
    if (name === 'q' && (c === 'win' || c === 'mac')) { const v = /\) [^\s\/]+\/(\d{1,2}\.\d{1,3}\.\d{1,5}) Chrome\//.exec(ua);   /* "... like Gecko) HóngSub/1.0.765 Chrome/...": the app's name comes with its accent, as bytes */ rt('v|' + c + '|' + (v ? v[1] : '?')); }
  } catch (e) {}
}
const rrOf = a => { let n = 0; try { for (const r of a || []) n += (r && r.meta && +r.meta.rows_read) || 0; } catch (e) {} return n; };

/* 9/12/2026 16:49 (shop, proposal D: "có trong kho dịch chung mà xuất hiện quá lâu"): the game's own menu labels the
   shop locked (kind 'z', lk) are sent once when the game is chosen, so the first menu shows them with no question per
   label. Only those labels (GTA VI: about 500, a few tens of KB), never the story's lines; counted like other lines. */
async function labels(env, ctx, req, b) {
  const g = gameOf(b.g); if (g.length < 2) return json({ r: [] });
  const GL = await gate(env, req, b); if (!GL.open(g)) return json({ r: [], lock: 1 });
  const ip = req.headers.get('cf-connecting-ip') || '';
  const dev = String(b.dev || '').slice(0, 64) || ip, day = today(), kd = day + '|d|' + dev, ki = day + '|i|' + ip;
  const [uu, rr] = await env.DB.batch([
    env.DB.prepare('SELECT d,n FROM u WHERE d IN (?1, ?2)').bind(kd, ki),
    env.DB.prepare(`SELECT ${COLS} FROM l INDEXED BY l_gz WHERE g=?1 AND kind='z' AND lk=1 ORDER BY id LIMIT 3000`).bind(g),
  ]);
  const used = {}; (uu.results || []).forEach(x => { used[x.d] = x.n; });
  if (!GL.vip && ((used[kd] || 0) > CAP_DEV || (used[ki] || 0) > CAP_IP)) return json({ r: [], cap: 1 });
  const res = (rr.results || []).map(out); countIds(env, ctx, kd, ki, res.map(x => x[0]));
  const na = await naOf(env, g);   // a game with a whole Việt hóa: the app must know before its first question (its lines come from the ready files)
  return json({ r: res, n: res.length, ...(na ? { na } : {}) });
}

async function lookup(env, ctx, req, b) {
  /* 9/12/2026 ("khỏi chọn game lúc đầu"): no game chosen yet (g ''): the lines are looked for in the whole store, and
     each line found says its game (the 9th column), so the app chooses the game by itself after 2 lines */
  const g = gameOf(b.g); if (g.length === 1) return json({ r: [] });
  const G = await gate(env, req, b);
  if (G.vip) rt('x|q.vip'); if (!g) rt('x|q.nogame');
  if (g && !G.open(g)) { rt('x|q.lock'); return json({ r: [], win: [], lock: 1 }); }   // a VIP game chosen, no VIP: none of its lines
  const texts = (Array.isArray(b.t) ? b.t : []).slice(0, 12).map(x => String(x || '').slice(0, 1500));
  const keys = (Array.isArray(b.k) ? b.k : []).slice(0, 8).map(x => trKey(x)).filter(k => k.length >= 2);
  const hs = (Array.isArray(b.hs) ? b.hs : []).slice(0, 16).map(x => String(x).slice(0, 30));
  const wantWin = b.w !== 0, wn = Math.max(WIN, Math.min(WIN_MAX, Math.floor(+b.wn) || WIN));
  const ip = req.headers.get('cf-connecting-ip') || '';
  const dev = String(b.dev || '').slice(0, 64) || ip, day = today(), kd = day + '|d|' + dev, ki = day + '|i|' + ip;
  /* 28/12/2026: tl (tl.js): the app asks with tl 1, the speaker's name of each text (sp) and where the player is (po) */
  const wantTl = !!b.tl && !!g, spA = Array.isArray(b.sp) ? b.sp.slice(0, 12).map(x => String(x || '').slice(0, 40)) : [], sp1 = typeof b.sp === 'string' ? b.sp.slice(0, 40) : '';
  const po = (Array.isArray(b.po) ? b.po : []).slice(0, 12).map(x => Math.floor(+x)).filter(x => x > 0);
  const pk = wantTl ? (Array.isArray(b.pk) ? b.pk : []).slice(0, 3).map(x => trKey(String(x || '').slice(0, 300))).filter(k => k.length >= 2) : [];
  const spOf = i => { if (i < 0) return sp1; const m = NAME.exec(String(texts[i] || '').trim()); return spA[i] || sp1 || (m ? m[1] : ''); };
  const mk = JSON.stringify([g, texts, keys, hs, wantWin ? wn : 0, G.vip ? 1 : 0].concat(wantTl ? [spA, sp1, po, pk] : []));
  if (texts.length || keys.length || hs.length) {
    const m = memGet(mk), ud = useOf(kd), ui = useOf(ki);
    if (m && ud && ui && (G.vip || (ud.n <= CAP_DEV && ui.n <= CAP_IP))) {
      rt('x|q.mem');
      countIds(env, ctx, kd, ki, m.v.r.map(x => x[0]));
      return json({ ...m.v, cap: 0 }, 200, { 'Server-Timing': 'mem;dur=0' });
    }
  }
  const T0 = Date.now(); let T1 = 0, T2 = 0, T3 = 0;

  const F = texts.map(forms);
  const sKeys = new Set(keys), zKeys = new Set();
  F.forEach(f => { f.main.concat(f.more).forEach(k => { sKeys.add(k); zKeys.add(k); }); });
  const hks = [...[...sKeys].map(k => hk('s', k)), ...[...zKeys].map(k => hk('z', k))];

  /* 9/12/2026 (shop owner: "ok" to "tra câu trong toàn bộ kho, không chỉ kho của game đã chọn"): a sentence the chosen
     game's store does not have is looked for in every game's store, in the same round trip (the hk index is already
     the whole store's), before the app sends it to the AI. A player who chose the wrong game, or a game that shares
     lines with another (DLC, remaster, a series), still gets the line, at no API cost. Sentences only, of 12 letters or
     more (short words and labels change with the game: those stay the game's own and the shared labels). */
  const xKeys = [...sKeys].filter(k => k.length >= XMIN);
  const q1 = [
    env.DB.prepare(`SELECT ${COLS},hk,g FROM l INDEXED BY l_hk WHERE hk IN (SELECT value FROM json_each(?1)) AND g IN (?2, ?3)`).bind(JSON.stringify(hks), g, SHARED),
    env.DB.prepare('SELECT d,n FROM u WHERE d IN (?1, ?2)').bind(kd, ki),
    xKeys.length ? env.DB.prepare(`SELECT ${COLS},hk,g FROM l WHERE hk IN (SELECT value FROM json_each(?1)) AND kind='s' AND g NOT IN (?2, ?3) ORDER BY lk DESC, std DESC, id LIMIT 200`).bind(JSON.stringify(xKeys.map(k => hk('s', k))), g, SHARED) : null,
  ].filter(Boolean);
  const iX = xKeys.length ? 2 : -1, iH = q1.length;
  if (hs.length) q1.push(env.DB.prepare(`SELECT ${COLS},hk FROM l WHERE g=?1 AND sh IN (SELECT value FROM json_each(?2))`).bind(g, JSON.stringify(hs)));
  /* tl's rows, beside the batch (not in it: a store whose tl has no index yet answers the rest as before) */
  const TK = wantTl ? texts.map(tlKeys) : [], tKeys = new Set(keys); TK.forEach(a => a.forEach(k => tKeys.add(k)));
  const tHk = JSON.stringify([...tKeys].map(k => hk('s', k)));
  const tlP = wantTl && tKeys.size ? env.DB.prepare(tlRowsSql).bind(g, tHk).all().catch(() => null) : null;
  const tlN = tlP && po.length ? env.DB.prepare(tlNearSql).bind(g, tHk, JSON.stringify(po)).all().catch(() => null) : null;
  const r1 = await env.DB.batch(q1); T1 = Date.now() - T0;
  const rT = tlP ? await tlP : null, rN = tlN ? await tlN : null;
  rt('x|q.d1'); rt('x|q.rows-read', rrOf(r1)); rt('x|q.texts', texts.length); if (!texts.length) rt('x|q.notext');
  let rows = r1[0].results || [];
  const used = {}; (r1[1].results || []).forEach(x => { used[x.d] = x.n; });
  useAdd(kd, 0, used[kd] || 0); useAdd(ki, 0, used[ki] || 0);
  const over = !G.vip && ((used[kd] || 0) > CAP_DEV || (used[ki] || 0) > CAP_IP), way = !G.vip && ((used[kd] || 0) > 2 * CAP_DEV || (used[ki] || 0) > 2 * CAP_IP);
  if (over) rt(way ? 'x|q.cap2' : 'x|q.cap1');
  if (way) return json({ r: [], cap: 2 });
  /* this game's own line first, the shared labels only where the game has none */
  const byHk = new Map(); rows.forEach(r => { const o = byHk.get(r.hk); if (!o || (o.g === SHARED && r.g !== SHARED) || (!o.lk && r.lk && r.g === g)) byHk.set(r.hk, r); });
  const got = new Map(); const take = r => { if (!got.has(r.id)) got.set(r.id, r); };
  for (const r of byHk.values()) take(r);
  /* the other games' line, only where the chosen game (and the shared labels) has none; the shop's own line first */
  const alt = new Map(), altGs = new Map(), shut = new Map();
  if (iX >= 0) (r1[iX].results || []).forEach(r => {
    if (byHk.has(r.hk)) return;
    (altGs.get(r.hk) || altGs.set(r.hk, new Set()).get(r.hk)).add(r.g);
    if (!G.open(r.g)) { if (!shut.has(r.hk)) shut.set(r.hk, r); return; }   // a VIP game's line, no VIP: only its game is said
    if (!alt.has(r.hk)) alt.set(r.hk, r);
  });
  /* a line several games have ("What are you doing here?") says '*', not a game: it tells nothing of the game being played */
  const many = new Set(); for (const [h, r] of alt) if (altGs.get(h).size > 1) many.add(r.id);
  for (const r of alt.values()) take(r);
  if (!over && hs.length && r1[iH]) (r1[iH].results || []).forEach(take);

  /* 21/12/2026 (shop: "làm cái phương án dứt điểm này"): the texts not found, searched the new way (fuzzy.js): a few
     letters read wrong, a piece of the line, a speaker's name or menu words stuck to it. Runs beside the next lines'
     question and never makes the answer later than FZ_MS; fm tells the app which line each text is */
  let fzP = null;
  if (!over && g) {
    const tg = [];
    texts.forEach((t, i) => {
      const L = String(t).split('\n').map(s => s.trim()).filter(Boolean);
      if (L.length >= 2 && L.length <= 6) L.forEach((l, j) => { const k = trKey(l.replace(NAME, '$2')); if (k.length >= 4 && !byHk.has(hk('s', k)) && !byHk.has(hk('z', k)) && !alt.has(hk('s', k))) tg.push({ ti: i, li: j, text: l }); });
      else {
        /* found when the whole text is in the store, or every sentence of it (as the app looks): one short sentence of
           it in the store ("Bet.") does not make the rest found */
        const has = k => byHk.has(hk('s', k)) || byHk.has(hk('z', k)) || alt.has(hk('s', k));
        const one = String(t).replace(/\s*\n\s*/g, ' '), parts = one.split(/(?<=[.!?…。！？])\s+(?=[A-Z"'“(¿¡]|$)/).map(s => s.trim()).filter(s => s.length > 1);
        const whole = F[i].main.some(has), allParts = parts.length >= 2 && parts.length <= 6 && parts.every(p => has(trKey(p)) || has(trKey(p.replace(NAME, '$2'))));
        if (!whole && !allParts) tg.push({ ti: i, li: -1, text: t });
      }
    });
    rt('x|q.texts-checked', texts.length); rt('x|q.texts-miss', new Set(tg.map(x => x.ti)).size);
    if (tg.length) { rt('x|q.fz'); const t0 = Date.now(); fzP = Promise.race([fuzzy(env, g, tg).catch(() => []), new Promise(ok => setTimeout(() => ok(null), FZ_MS))]).then(v => { T3 = Date.now() - t0; return v; }); }
  }
  /* tl: one row per text (tl.js); its next rows come with the next lines' question */
  let tlA = null; const twAt = [];
  if (rT && !over) {
    const T = rT.results || []; rt('x|q.tl'); rt('x|q.tl-rows', T.length); rt('x|q.rows-read', rrOf([rT, rN]));
    tlA = tlChoose(TK, T, spOf, po, keys, rN ? rN.results : null);
    /* still not sure: just after one of the lines read before (pk) */
    const un = pk.length ? tlA.filter(x => !x.p && x.n > 1) : [];
    if (un.length) {
      const R = await env.DB.prepare(tlPrevSql).bind(g, JSON.stringify([...new Set(un.map(x => hk('s', x.key)))]), JSON.stringify(pk.map(k => hk('s', k)))).all().catch(() => null);
      if (R) { rt('x|q.tl-prev'); rt('x|q.rows-read', rrOf([R]));
        tlA = tlA.map(x => { if (x.p || x.n <= 1) return x; const h = hk('s', x.key), y = tlAfter((R.results || []).filter(r => r.hk === h), spOf(x.i)); return y ? { ...x, ...y } : x; }); }
    }
    /* the next rows only where the place is sure (one place) */
    for (const x of tlA) if (x.p && x.c.length === 1 && twAt.length < 2 && !twAt.includes(x.c[0])) twAt.push(x.c[0]);
  }
  const win = [], tw = [];
  if (!over) {
    const q2 = [], wins = [];
    /* the line's place in its store: the chosen game's, or another game's for a long line (a short one is too common to
       say the player is in that game's story); its next lines come from that same game */
    const hitAt = k => { const h = hk('s', k), r = byHk.get(h); if (r && r.g === g) return [r.id, g]; const x = alt.get(h); return x && k.length >= XWIN ? [x.id, x.g] : null; };
    const addWin = w => { if (w && wantWin && wins.length < 2 && !wins.some(o => o[0] === w[0])) wins.push(w); };
    const inStore = k => { const h = hk('s', k), r = byHk.get(h); return (r && r.g === g) || alt.has(h); };
    keys.forEach(k => addWin(hitAt(k)));
    const near = [];
    /* 20/12/2026 (shop: "làm 1"): a near line for up to 6 texts a question (was 3), and for each line of a text of 2-6
       lines on its own (a subtitle with the mission's objective under it: the subtitle line is found near even when the
       objective line is not in the store, and the other way round) */
    const nearQ = (ck, c) => { const [a1, a2, a3] = anchors(c); if (a1 == null) return; near.push({ k: ck, i: q2.length }); q2.push(env.DB.prepare(`SELECT * FROM (SELECT ${COLS} FROM l WHERE g=?1 AND a1=?2 LIMIT 30) UNION ALL SELECT * FROM (SELECT ${COLS} FROM l WHERE g=?1 AND a2=?3 LIMIT 30) UNION ALL SELECT * FROM (SELECT ${COLS} FROM l WHERE g=?1 AND a3=?4 LIMIT 30)`).bind(g, a1, a2, a3)); };
    F.forEach((f, i) => {
      let at = null, found = false;
      for (const k of f.main.concat(f.more)) { if (inStore(k)) { found = true; at = hitAt(k); if (at) break; } }
      if (found) addWin(at);
      const L = String(texts[i]).split('\n').map(s => s.trim()).filter(Boolean);
      const cands = L.length >= 2 && L.length <= 6 ? L.map(l => l.replace(NAME, '$2')) : found ? [] : [String(texts[i]).replace(NAME, '$2')];   // without "NAME:" when there is one
      for (const c of cands) {
        if (near.length >= 6) return;
        const ck = trKey(c); if (ck.length < 10 || inStore(ck)) continue;
        nearQ(ck, c);
      }
    });
    const w0 = q2.length;
    wins.forEach(([id, wg]) => q2.push(env.DB.prepare(`SELECT ${COLS},g FROM l WHERE g=?1 AND id>?2 AND kind='s' ORDER BY id LIMIT ?3`).bind(wg, id, wn)));
    const t0 = q2.length;
    twAt.forEach(o => q2.push(env.DB.prepare(tlWinSql).bind(g, o, TL_WIN)));
    if (q2.length) {
      const t2 = Date.now(), r2 = await env.DB.batch(q2); T2 = Date.now() - t2;
      rt('x|q.d1b'); rt('x|q.rows-read', rrOf(r2));
      near.forEach(n => {
        const c = (r2[n.i].results || []).map(r => ({ r, s: dice(n.k, trKey(r.en)) })).filter(x => x.s >= 0.7).sort((x, y) => y.s - x.s).slice(0, 4);
        c.forEach(x => take(x.r));
      });
      for (let i = w0; i < t0; i++) { const L = r2[i].results || []; L.forEach(take); if (L.length) win.push([L.map(r => r.id), L.length < wn ? 1 : 0]); }
      for (let i = t0; i < r2.length; i++) { const L = r2[i].results || []; if (L.length) tw.push([twAt[i - t0], L.map(twOut), L.length < TL_WIN ? 1 : 0]); }
    }
  }
  /* a line of another game than the one chosen carries that game's name: the app learns which game is being played */
  const fm = [];
  if (fzP) { const fz = await fzP; if (fz) fz.forEach(x => { take(x.row); fm.push([x.ti, x.li, x.row.id, x.how, x.sc]); }); else T3 = -1;
    if (!fz) rt('x|q.fz-late'); else if (fm.length) rt('x|q.texts-fz', new Set(fm.map(x => x[0])).size); }
  /* a text found the new way (a misread letter, a piece of the line): its line's rows in tl too, one more read */
  if (tlA && fm.length) {
    const fk = []; fm.forEach(([ti, li, id]) => { const r = got.get(id); if (r && r.kind === 's' && !tlA.some(x => x.i === ti && x.p)) fk.push([ti, trKey(r.en)]); });
    if (fk.length) {
      const fh = JSON.stringify(fk.map(x => hk('s', x[1])));
      const [R, RN] = await Promise.all([env.DB.prepare(tlRowsSql).bind(g, fh).all().catch(() => null), po.length ? env.DB.prepare(tlNearSql).bind(g, fh, JSON.stringify(po)).all().catch(() => null) : null]);
      const add = tlChoose(fk.map(x => [x[1]]), (R || {}).results, j => spOf(fk[j][0]), po, [], (RN || {}).results).map(x => ({ ...x, i: fk[x.i][0] }));
      tlA = tlA.filter(x => !add.some(y => y.i === x.i)).concat(add);
    }
  }
  const res = [...got.values()], body = { r: res.map(r => r.g && r.g !== g && r.g !== SHARED ? [...out(r), many.has(r.id) ? '*' : r.g] : out(r)), win };
  if (tlA) { body.tl = tlA.map(tlOut); if (tw.length) body.tw = tw; }
  if (fm.length) body.fm = fm;
  const na = await naOf(env, g); if (na) body.na = na;
  const lg = []; for (const [h, r] of shut) if (!alt.has(h) && lg.length < 12) lg.push([trKey(r.en), altGs.get(h).size > 1 ? '*' : r.g]);
  if (lg.length) body.lg = lg;
  rt('x|q.lines', res.length); if (!res.length) rt('x|q.empty');
  countIds(env, ctx, kd, ki, res.map(r => r.id));
  if (!over) memPut(mk, body);
  return json({ ...body, cap: over ? 1 : 0 }, 200, { 'Server-Timing': `d1a;dur=${T1}` + (T2 ? `, d1b;dur=${T2}` : '') + (T3 ? `, fz;dur=${T3}` : '') + (alt.size ? `, alt;desc="${alt.size}"` : '') });
}

/* which game these lines belong to: only how many lines each game has, never a line */
async function which(env, ctx, b) {
  const named = Array.isArray(b.lines) && !Array.isArray(b.t);
  const ks = [...new Set((Array.isArray(b.t) ? b.t : Array.isArray(b.lines) ? b.lines : []).slice(0, 12).map(x => trKey(String(x || '').replace(NAME, '$2'))).filter(k => k.length >= 12))];
  if (!ks.length) return json({ games: [] });
  const r = await env.DB.prepare("SELECT g, lk FROM l WHERE hk IN (SELECT value FROM json_each(?1)) AND kind='s'").bind(JSON.stringify(ks.map(k => hk('s', k)))).all();
  const m = {}; (r.results || []).forEach(x => { if (x.g === SHARED) return; const o = m[x.g] || (m[x.g] = { g: x.g, hits: 0, lk: 0 }); o.hits++; o.lk += x.lk ? 1 : 0; });
  let games = Object.values(m).sort((a, b2) => (b2.lk - a.lk) || (b2.hits - a.hits));
  if (named) {   // 16/12/2026: the app's "which game is this" (was honggame.store tm/which): each game with its name
    const nm = await gameNames(env, ctx);
    games = games.filter(x => nm.has(x.g)).map(x => ({ ...x, name: nm.get(x.g) }));
  }
  return json({ games: games.slice(0, 5), n: ks.length });
}

/* ---------- 16/12/2026: the shared labels and the game lists, off honggame.store ---------- */
async function pack(env, u) {
  const g = gameOf(u.searchParams.get('game'));
  if (g !== SHARED) return json({ lines: [], last: 0, more: false, total: 0 });
  const since = Math.max(0, Math.floor(+u.searchParams.get('since') || 0));
  const r = await env.DB.prepare('SELECT id,kind,en,vi,who,gd,std,lk FROM l WHERE g=?1 AND id>?2 ORDER BY id LIMIT 10000').bind(g, since).all();
  const rows = r.results || [], out = { lines: rows.map(x => [x.kind, x.en, x.vi, x.who || '', x.gd || '', x.std ? 1 : 0, x.lk ? 1 : 0]), last: rows.length ? rows[rows.length - 1].id : since, more: rows.length === 10000 };
  if (!since) out.total = await env.DB.prepare('SELECT COUNT(*) n FROM l WHERE g=?1').bind(g).first('n');
  return json(out, 200, { 'Cache-Control': 'public, max-age=300' });
}
const WPGET = {
  games: ['https://honggame.store/wp-json/hgs-sub/v1/tm/games', 600],
  aigames: ['https://honggame.store/wp-json/hgs-sub/v1/tm/aigames', 600],
  hot: ['https://honggame.store/wp-json/hgs-sub/v1/hot', 900],
  'ps-games': ['https://honggame.store/wp-content/uploads/hgs-tm/ps-games.json', 6 * 3600],
};
const WMEM = new Map();
async function gz(buf, back) { const s = new Response(buf).body.pipeThrough(back ? new DecompressionStream('gzip') : new CompressionStream('gzip')); return new Uint8Array(await new Response(s).arrayBuffer()); }
/* a list from honggame.store: this machine's memory, then the copy in D1, then the website (and the last good copy
   when the website does not answer). Kept gzipped. */
async function wpList(env, ctx, name) {
  const [src, ttl] = WPGET[name], now = Date.now(), fresh = t => now - t < ttl * 1000;
  const m = WMEM.get(name); if (m && fresh(m.t)) return m;
  /* 19/12/2026: the store is here: its game lists are made here, not asked of honggame.store */
  if ((name === 'games' || name === 'aigames') && await isMaster(env)) {
    const o = { t: now, ct: 'application/json; charset=utf-8', b: await gz(new TextEncoder().encode(JSON.stringify(await gamesList(env, name)))) };
    WMEM.set(name, o); return o;
  }
  let row = null; try { row = await env.DB.prepare('SELECT t, ct, b FROM wc WHERE k=?1').bind(name).first(); } catch (e) {}
  if (row && fresh(row.t)) { const o = { t: row.t, ct: row.ct, b: new Uint8Array(row.b) }; WMEM.set(name, o); return o; }
  try {
    const r = await fetch(src + '?_=' + Math.floor(now / 60000), { headers: { 'User-Agent': 'hongsub-kho' }, cf: { cacheTtl: 0 } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const raw = await r.arrayBuffer(); JSON.parse(new TextDecoder().decode(raw));   // a good answer only
    const o = { t: now, ct: (r.headers.get('content-type') || 'application/json').split(';')[0] + '; charset=utf-8', b: await gz(raw) };
    WMEM.set(name, o);
    ctx.waitUntil(env.DB.prepare('INSERT INTO wc(k,t,ct,b) VALUES(?1,?2,?3,?4) ON CONFLICT(k) DO UPDATE SET t=excluded.t, ct=excluded.ct, b=excluded.b').bind(name, now, o.ct, o.b).run().catch(() => {}));
    return o;
  } catch (e) {
    if (m) return m;
    if (row) { const o = { t: row.t, ct: row.ct, b: new Uint8Array(row.b) }; WMEM.set(name, { ...o, t: now - ttl * 1000 + 60000 }); return o; }
    throw e;
  }
}
async function wpGet(env, ctx, name) {
  const o = await wpList(env, ctx, name), age = Math.floor((Date.now() - o.t) / 1000), ttl = WPGET[name][1];
  return new Response(o.b, { status: 200, encodeBody: 'manual', headers: { 'Content-Type': o.ct, 'Content-Encoding': 'gzip', 'Cache-Control': 'public, max-age=' + Math.max(60, Math.min(ttl - age, ttl)), ...cors } });
}
let NAMES = null, NAMES_AT = 0;
async function gameNames(env, ctx) {
  if (NAMES && Date.now() - NAMES_AT < 600000) return NAMES;
  const nm = new Map();
  for (const k of ['aigames', 'games']) {
    try { const j = JSON.parse(new TextDecoder().decode(await gz((await wpList(env, ctx, k)).b, true))); (Array.isArray(j) ? j : []).forEach(x => { if (x && x.g && x.name) nm.set(gameOf(x.g), String(x.name)); }); } catch (e) {}
  }
  NAMES = nm; NAMES_AT = Date.now(); return nm;
}

/* ---------- copying the store from WordPress ---------- */
/* the tables (kho/schema.sql), made on the first run */
const SCHEMA = "CREATE TABLE IF NOT EXISTS l (id INTEGER PRIMARY KEY, g TEXT NOT NULL, kind TEXT NOT NULL, en TEXT, vi TEXT, who TEXT, gd TEXT, std INTEGER, lk INTEGER, hk INTEGER, a1 INTEGER, a2 INTEGER, a3 INTEGER, sh TEXT);\nCREATE INDEX IF NOT EXISTS l_hk ON l(hk);\nCREATE INDEX IF NOT EXISTS l_g ON l(g, id);\nCREATE INDEX IF NOT EXISTS l_a1 ON l(g, a1) WHERE a1 IS NOT NULL;\nCREATE INDEX IF NOT EXISTS l_a2 ON l(g, a2) WHERE a2 IS NOT NULL;\nCREATE INDEX IF NOT EXISTS l_a3 ON l(g, a3) WHERE a3 IS NOT NULL;\nCREATE INDEX IF NOT EXISTS l_sh ON l(g, sh) WHERE sh IS NOT NULL;\nCREATE INDEX IF NOT EXISTS l_gz ON l(g, id) WHERE kind='z' AND lk=1;\nCREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);\nCREATE TABLE IF NOT EXISTS u (d TEXT PRIMARY KEY, n INTEGER NOT NULL DEFAULT 0);\nCREATE TABLE IF NOT EXISTS wc (k TEXT PRIMARY KEY, t INTEGER, ct TEXT, b BLOB);\nCREATE TABLE IF NOT EXISTS us (d TEXT NOT NULL, id INTEGER NOT NULL, PRIMARY KEY (d, id)) WITHOUT ROWID;";
/* 21/12/2026 (shop: the Cloudflare bill, $455 in a month, 43 billion rows read a day): D1 keeps no table statistics, so
   for "hk IN (...) AND g IN (...)" SQLite took the index on g and read the whole game (GTA VI: about 400,000 rows) for
   each question (95,000 a day). Every lookup by hk now names its index (INDEXED BY l_hk): a few rows each. The shop
   labels of a game have an index of their own (l_gz). A new query on l that filters by hk must say INDEXED BY l_hk.
   (A commit with "[skip ci]" in its message is not deployed by Workers Builds: kho changes go without it.) */
async function ensure(env) { if (ensure.done) return; await env.DB.exec(SCHEMA); ensure.done = true; }
async function meta(env) { const r = await env.DB.prepare('SELECT k,v FROM meta').all(); const m = {}; (r.results || []).forEach(x => { m[x.k] = x.v; }); return m; }
const setMeta = (env, k, v) => env.DB.prepare('INSERT INTO meta(k,v) VALUES(?1,?2) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind(k, String(v));
async function wp(env, path) {
  const r = await fetch((env.WP || 'https://honggame.store/wp-json/hgs-sub/v1/tm/cf/') + path + (path.includes('?') ? '&' : '?') + '_=' + Date.now(), { headers: { 'x-hgs-key': env.KEY, 'User-Agent': 'hongsub-kho' }, cf: { cacheTtl: 0 } });
  if (r.status === 429) { const e = new Error('WordPress ' + path.split('?')[0] + ': HTTP 429'); e.busy = true; throw e; }
  if (!r.ok) throw new Error('WordPress ' + path.split('?')[0] + ': HTTP ' + r.status);
  return r.json();
}
/* 19/12/2026: honggame.store gives every column (?ex=1): [id,g,kind,en,vi,who,gd,std,lk, q,n,t,dv,ok,gn,emo]. A screen label
   still waiting for its second machine (ok 0) goes into lp, not into the store the app reads. */
export function upserts(env, rows) {
  const ok = [], pend = [], names = new Map(), st = [];
  for (const r of rows) {
    if (r.length > 9) {
      if (r[14]) names.set(r[1], r[14]);
      if (+r[13] === 0) { pend.push([r[1], hk(r[2], trKey(r[3])), r[2], r[3], r[4], +r[9] || 2, +r[7] || 0, +r[10] || 1, r[11] || '', r[12] || '', r[0]]); continue; }
      ok.push(row19(r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], +r[9] || (r[8] ? 3 : 2), +r[10] || 1, r[11] || null, r[12], r[15]));
    } else ok.push([...dbRow(r), r[8] ? 3 : null, null, null, '', '']);
  }
  const chunk = (a, f) => { let cur = [], size = 0; for (const d of a) { const s = JSON.stringify(d).length; if (cur.length && size + s > 700000) { st.push(...f(cur)); cur = []; size = 0; } cur.push(d); size += s; } if (cur.length) st.push(...f(cur)); };
  chunk(ok, c => [env.DB.prepare(UPSERT19).bind(JSON.stringify(c)), env.DB.prepare('DELETE FROM lp WHERE wid IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(c.map(x => x[0])))]);
  chunk(pend, c => [env.DB.prepare('DELETE FROM l WHERE id IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(c.map(x => x[10]))),
    env.DB.prepare("INSERT INTO lp(g,hk,kind,en,vi,q,std,n,t,dv,wid) SELECT value->>0,value->>1,value->>2,value->>3,value->>4,value->>5,value->>6,value->>7,value->>8,value->>9,value->>10 FROM json_each(?1) WHERE true ON CONFLICT(g,hk) DO UPDATE SET kind=excluded.kind,en=excluded.en,vi=excluded.vi,q=excluded.q,std=excluded.std,n=excluded.n,t=excluded.t,dv=excluded.dv,wid=excluded.wid").bind(JSON.stringify(c))]);
  if (names.size) st.push(env.DB.prepare("INSERT INTO gm(g,gn) SELECT value->>0, value->>1 FROM json_each(?1) WHERE true ON CONFLICT(g) DO UPDATE SET gn=excluded.gn").bind(JSON.stringify([...names])));
  return st;
}
/* 19/12/2026: once the store is here (meta master = 1), nothing is copied from honggame.store any more */
let MASTER = null, MASTER_AT = 0;
export async function isMaster(env) {
  if (MASTER !== null && Date.now() - MASTER_AT < 30000) return MASTER;
  try { MASTER = (await env.DB.prepare("SELECT v FROM meta WHERE k='master'").first('v')) === '1'; MASTER_AT = Date.now(); } catch (e) { MASTER = false; }
  return MASTER;
}
export async function sync(env, budgetMs = 45000) {
  await ensure(env); await ensureM(env);
  const t0 = Date.now(), now = Date.now();
  const lk = await env.DB.prepare("INSERT INTO meta(k,v) VALUES('lock',?1) ON CONFLICT(k) DO UPDATE SET v=excluded.v WHERE CAST(meta.v AS INTEGER) < ?2").bind(String(now), now - 90000).run();
  if (!lk.meta || !lk.meta.changes) return { busy: true };
  const log = { full: 0, up: 0, del: 0 };
  try {
    let m = await meta(env);
    /* the shop's web host refuses (429) an address that asks many times in a row, for some minutes (7/12/2026): a few
       big pages a run, a pause between them, and after a refusal nothing for 5 minutes */
    if (+m.pause > Date.now()) return { pause: true };
    if (!(+m.freeAt > Date.now() - FREE_MS)) {   // 15/12/2026: the free games' list, every 10 minutes
      try {
        const r = await fetch(env.FREEURL || 'https://honggame.store/wp-json/hgs-sub/v1/vip/khofree?_=' + Date.now(), { headers: { 'User-Agent': 'hongsub-kho' }, cf: { cacheTtl: 0 } });
        const j = r.ok ? await r.json() : null;
        if (j && j.ok && Array.isArray(j.games)) { await env.DB.batch([setMeta(env, 'free', JSON.stringify(j.games.map(gameOf).filter(x => x.length >= 2))), setMeta(env, 'freeAt', Date.now())]); log.free = j.games.length; }
        else await setMeta(env, 'freeAt', Date.now() - FREE_MS + 60000).run();
      } catch (e) { await setMeta(env, 'freeAt', Date.now() - FREE_MS + 60000).run().catch(() => {}); }
    }
    try {   // 15/12/2026: the devices with VIP, every minute
      const r = await fetch((env.VDEVURL || 'https://honggame.store/wp-json/hgs-sub/v1/vip/kdev') + '?_=' + Date.now(), { headers: { 'x-hgs-key': env.KEY, 'User-Agent': 'hongsub-kho' }, cf: { cacheTtl: 0 } });
      const j = r.ok ? await r.json() : null;
      if (j && j.ok && Array.isArray(j.d)) { const o = {}; for (const x of j.d) if (x && String(x[0]).length >= 8) o[String(x[0]).slice(0, 64)] = +x[1] || 0; await setMeta(env, 'vdev', JSON.stringify(o)).run(); log.vdev = j.d.length; }
    } catch (e) {}
    let pages = 0;
    if (m.master === '1') { log.master = 1; return log; }
    if (!m.phase) {
      const h = await wp(env, 'head');
      if (!h.db) throw new Error('WordPress chưa có nhật ký thay đổi (chạy setup)');
      await env.DB.batch([setMeta(env, 'phase', 'full'), setMeta(env, 'rowid', 0), setMeta(env, 'chg', h.maxchg), setMeta(env, 'start', new Date().toISOString())]);
      m = await meta(env);
    }
    while (Date.now() - t0 < budgetMs && pages < 6) {
      if (pages++) await new Promise(ok => setTimeout(ok, 2500));
      if (m.phase === 'full' || m.phase === 'full1') {
        /* full1 (19/12/2026, before the move): only the website's machine translations (q 1) and labels waiting for a second
           machine again, with every column; the change log carries on from where it was */
        const d = await wp(env, 'rows?after=' + (+m.rowid || 0) + '&n=8000&ex=1' + (m.phase === 'full1' ? '&sel=q1' : ''));
        const st = upserts(env, d.rows || []); st.push(setMeta(env, 'rowid', d.last));
        if (!d.more) st.push(setMeta(env, 'phase', 'chg'));
        await env.DB.batch(st); log.full += (d.rows || []).length;
        m.rowid = d.last; if (!d.more) m.phase = 'chg';
      } else {
        const d = await wp(env, 'chg?after=' + (+m.chg || 0) + '&n=2000&ex=1');
        const st = upserts(env, d.up || []);
        if ((d.del || []).length) st.push(env.DB.prepare('DELETE FROM l WHERE id IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(d.del)), env.DB.prepare('DELETE FROM lp WHERE wid IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(d.del)));
        st.push(setMeta(env, 'chg', d.last)); st.push(setMeta(env, 'synced', new Date().toISOString()));
        await env.DB.batch(st); log.up += (d.up || []).length; log.del += (d.del || []).length;
        m.chg = d.last; if (!d.more) { log.caught = 1; break; }
      }
    }
  } catch (e) { log.err = String(e && e.message || e); await env.DB.batch([setMeta(env, 'err', new Date().toISOString() + ' ' + log.err)].concat(e && e.busy ? [setMeta(env, 'pause', Date.now() + 300000)] : [])).catch(() => {}); }
  finally { await env.DB.prepare("DELETE FROM meta WHERE k='lock'").run().catch(() => {}); }
  return log;
}

/* ---------- GitHub Actions of this repository, branch kho-long-tieng only (16/12/2026) ---------- */
const GH_REPO = 'nvhnhi96-ui/hong-sub-tv', GH_AUD = 'hongsub-kho', GH_REF = 'refs/heads/kho-long-tieng';
let GH_JWKS = null, GH_JWKS_AT = 0;
export function _setJwks(k) { GH_JWKS = k; GH_JWKS_AT = Date.now(); }    // tests
function b64d(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); }
export async function fromActions(req, refs) {
  const m = /^Bearer\s+(.+)$/.exec(req.headers.get('Authorization') || ''); if (!m) return false;
  const [h, p, sg] = m[1].split('.'); if (!sg) return false;
  let head, cl; try { head = JSON.parse(new TextDecoder().decode(b64d(h))); cl = JSON.parse(new TextDecoder().decode(b64d(p))); } catch (e) { return false; }
  if (head.alg !== 'RS256' || cl.iss !== 'https://token.actions.githubusercontent.com' || cl.aud !== GH_AUD || cl.repository !== GH_REPO || !(refs || [GH_REF]).includes(cl.ref)) return false;
  const now = Date.now() / 1000; if (!(cl.exp > now) || (cl.nbf && cl.nbf > now + 60)) return false;
  if (!GH_JWKS || Date.now() - GH_JWKS_AT > 3600e3) { GH_JWKS = (await (await fetch('https://token.actions.githubusercontent.com/.well-known/jwks')).json()).keys; GH_JWKS_AT = Date.now(); }
  const jwk = GH_JWKS.find(k => k.kid === head.kid); if (!jwk) return false;
  const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  return crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64d(sg), new TextEncoder().encode(h + '.' + p));
}
/* ---------- 21/12/2026 (shop: "làm đi", Cloudflare costs): the shop's locked lines as ready files ----------
   A GitHub Actions job of the main branch (.github/workflows/goi.yml, GitHub OIDC like /gh/lines) takes every game's
   locked lines each night and makes them into files on hongsub-goi (Workers static assets: no charge per request).
   Each game has a key (meta gk|<game>) the files are locked with; the app gets it from /gk, which says it only to a
   machine the game is open to (VIP, a free game, the iPhone app): the files of a VIP game are no use without it. Every
   line is also locked with its own English text: the files alone give nothing. When the shop changes a game's locked
   lines (load, fix, speaker, purge, rename, a proposal accepted), the game's version moves (meta gv|<game>, gv|* for all)
   and the app leaves that game's files aside until the next night's files carry the new version. */
const GOI_REFS = ['refs/heads/main'];
const GV_BUMP = new Set(['tm/import', 'tm/import2', 'tm/d1/import', 'tm/d1/who', 'tm/d1/purge', 'tm/who', 'tm/who2', 'tm/markall', 'tm/rename', 'tm/admin-delete', 'tm/purge', 'tm/restore', 'tm/purge-old', 'tm/clean', 'tm/clean-undo', 'kho/prop-act', 'kho/hist-restore', 'tm/lines']);   /* tm/lines: the script (tl), in the ready files since 28/12/2026 */
async function gvBump(env, games) {
  const gs = [...new Set((games || []).map(x => x === '*' ? '*' : gameOf(x)).filter(x => x === '*' || x.length >= 2))]; if (!gs.length) return;
  try { await env.DB.batch(gs.map(g => env.DB.prepare('INSERT INTO meta(k,v) VALUES(?1,?2) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind('gv|' + g, String(Date.now())))); GOI.at = 0; } catch (e) {}
}
const GOI = { at: 0, m: new Map() };
async function goiMeta(env) {
  if (Date.now() - GOI.at < 60000) return GOI.m;
  const rs = (await env.DB.prepare("SELECT k, v FROM meta WHERE k LIKE 'gk|%' OR k LIKE 'gv|%' OR k LIKE 'gs|%'").all()).results || [];
  const m = new Map(); rs.forEach(x => m.set(x.k, x.v)); GOI.m = m; GOI.at = Date.now(); return m;
}
/* 02/01/2027: the files' own make (goi/build.mjs) is part of the version: files made another way are at another address,
   so no machine puts an old file it kept together with a new one */
export const GOI_FMT = '-2', GOI_LIVE = '-2';   /* FMT: what the job makes; LIVE: what the apps are sent to (changed once the new files are on the site, so nobody is sent to files that are not there yet) */
const gvOf = (m, g) => String(Math.max(+(m.get('gv|' + g) || 0), +(m.get('gv|*') || 0)));
async function gkOf(env, g) {
  const m = await goiMeta(env); let k = m.get('gk|' + g); if (k) return k;
  const a = new Uint8Array(16); crypto.getRandomValues(a); k = [...a].map(x => x.toString(16).padStart(2, '0')).join('');
  await env.DB.prepare('INSERT INTO meta(k,v) VALUES(?1,?2) ON CONFLICT(k) DO NOTHING').bind('gk|' + g, k).run();
  GOI.at = 0; return (await goiMeta(env)).get('gk|' + g) || k;
}
/* 02/01/2027: a second word per game that only the job making the files is told (never /gk, never an app): the keys that
   stay the same when a line is corrected (goi/build.mjs, x/) are made from it */
async function gsAll(env, games) {
  const m = await goiMeta(env), no = games.filter(g => !m.get('gs|' + g)); if (!no.length) return m;
  for (let i = 0; i < no.length; i += 50) await env.DB.batch(no.slice(i, i + 50).map(g => { const a = new Uint8Array(16); crypto.getRandomValues(a);
    return env.DB.prepare('INSERT INTO meta(k,v) VALUES(?1,?2) ON CONFLICT(k) DO NOTHING').bind('gs|' + g, [...a].map(x => x.toString(16).padStart(2, '0')).join('')); }));
  GOI.at = 0; return goiMeta(env);
}
async function goiGames(env) {
  await ensure(env); await ensureM(env);
  /* the games' list (gm, kept by master.js): a whole count of the lines (4 million rows) failed now and then */
  const gs = ((await env.DB.prepare('SELECT g, q3 n FROM gm WHERE q3 > 0 ORDER BY g').all()).results || []);
  if (!gs.some(x => x.g === SHARED)) gs.push({ g: SHARED, n: 0 });
  await goiMeta(env); const want = gs.filter(x => !GOI.m.get('gk|' + x.g));
  for (const x of want) await gkOf(env, x.g);
  const m = await gsAll(env, gs.map(x => x.g)), out = gs.map(x => ({ g: x.g, n: x.n, k: m.get('gk|' + x.g), s: m.get('gs|' + x.g) })).filter(x => x.k && x.s);
  out.forEach(x => { x.v = gvOf(m, x.g) + GOI_FMT; });
  /* 28/12/2026: a game with a script (tl) gets its files too (goi/build.mjs, t/): one row read per game (index tl_ord) */
  try { const T = await env.DB.batch(out.map(x => env.DB.prepare('SELECT 1 h FROM tl WHERE g=?1 LIMIT 1').bind(x.g))); T.forEach((r, i) => { if ((r.results || []).length) out[i].tl = 1; }); } catch (e) {}
  return json({ games: out, at: Date.now() });
}
async function goiRows(env, u) {
  const g = gameOf(u.searchParams.get('game')), after = Math.max(0, +u.searchParams.get('after') || 0), n = Math.min(20000, Math.max(1, +u.searchParams.get('n') || 10000));
  if (!g) return json({ err: 'bad' }, 400);
  if (u.searchParams.get('tl')) {   /* the game's script, in its order (after: the last ord had) */
    const a2 = Math.max(-1, Math.floor(+u.searchParams.get('after') || 0)), ts = (await env.DB.prepare('SELECT ord,v,en,vi,who,gd,emo FROM tl INDEXED BY tl_ord WHERE g=?1 AND ord>?2 ORDER BY ord,v LIMIT ?3').bind(g, a2, n).all()).results || [];
    /* the last ord may go on in the next page (several v of one ord): the page ends before it, unless it is all one ord */
    let L = ts; if (ts.length === n) { const lo = ts[ts.length - 1].ord, cut = ts.findIndex(x => x.ord === lo); if (cut > 0) L = ts.slice(0, cut); }
    return json({ r: L.map(x => [x.ord, x.en || '', x.vi || '', x.who || '', x.gd || '', x.emo || '']), last: L.length ? L[L.length - 1].ord : a2, more: ts.length === n ? 1 : 0 });
  }
  const rs = (await env.DB.prepare('SELECT id,kind,en,vi,who,gd,std FROM l INDEXED BY l_g WHERE g=?1 AND id>?2 AND lk=1 ORDER BY id LIMIT ?3').bind(g, after, n).all()).results || [];
  return json({ r: rs.map(x => [x.id, x.kind, x.en, x.vi, x.who || '', x.gd || '', x.std ? 1 : 0]), last: rs.length ? rs[rs.length - 1].id : after, more: rs.length === n ? 1 : 0 });
}
async function goiKey(env, req, b) {
  const g = gameOf(b.g); if (g.length < 2) return json({ err: 'g' }, 400);
  const G = await gate(env, req, b); if (!G.open(g)) return json({ lock: 1 });
  const m = await goiMeta(env); if (!m.get('gk|' + g)) return json({ none: 1 });   // no ready files for this game yet
  const v = gvOf(m, g) + GOI_LIVE; return json({ k: m.get('gk|' + g), v, p: h53(g).toString(36) + '/' + v + '/', na: (await naOf(env, g)) || undefined }, 200, { 'Cache-Control': 'private, max-age=600' });
}
async function ghLines(env, u) {
  const g = gameOf(u.searchParams.get('game')), after = Math.max(0, +u.searchParams.get('after') || 0), n = Math.min(20000, Math.max(1, +u.searchParams.get('n') || 10000));
  if (!g) return json({ err: 'bad' }, 400);
  /* tl=1 (28/12/2026, "lời hiện trên màn hình và giọng đọc phải lấy cùng một dòng"): the per-line script instead, in its
     order, so the voice job can voice the wordings that are only in tl (after = the last ord it got) */
  if (u.searchParams.get('tl') === '1') {
    const ts = (await env.DB.prepare("SELECT ord,en,vi,who,gd FROM tl INDEXED BY tl_ord WHERE g=?1 AND ord>?2 ORDER BY ord LIMIT ?3").bind(g, after, n).all()).results;
    return json({ r: ts.map(x => [x.ord, x.en, x.vi, x.who || '', x.gd || '']), last: ts.length ? ts[ts.length - 1].ord : after, more: ts.length === n ? 1 : 0 });
  }
  const rs = (await env.DB.prepare("SELECT id,en,vi,who,gd FROM l WHERE g=?1 AND kind='s' AND lk=1 AND id>?2 ORDER BY id LIMIT ?3").bind(g, after, n).all()).results;
  return json({ r: rs.map(x => [x.id, x.en, x.vi, x.who || '', x.gd || '']), last: rs.length ? rs[rs.length - 1].id : after, more: rs.length === n ? 1 : 0 });
}

/* ---------- 17/12/2026: who says each line, and how far the players got ----------
   Shop owner (asked "có khách nào đã chơi hết GTA 6 chưa" and "tách từng câu thoại của từng nhân vật"): "cần ghi lại. và
   tách riêng câu thoại từng nhân vật". The game files hold every line but not who says it (GTA VI: 490,000 lines, 109
   speaker names, no line tied to a name), and nothing kept which lines a player went through. The app now reports the
   lines it showed (pc/web.html seeAdd2): the line and the speaker's name only when the game writes it on screen
   ("Speaker Names": "Lucia: ..."), never a name the app guessed. Kept here:
     sp  one row per game, line and speaker: how many times and by how many players it was seen with that name
     sn  the lines each player has seen (h = the store's key of the line), for how far each got
     sd  per player and game: lines seen, lines with a name, first and last day
   A player is a hash of the app's device code (the code itself is not kept); no screen, no picture, no translation. */
const SEE_N = 60;               // lines in one report
const SEE_DAY = 8000;           // lines a device may report a day
const SEE_SCHEMA = "CREATE TABLE IF NOT EXISTS sp (g TEXT NOT NULL, k TEXT NOT NULL, who TEXT NOT NULL, en TEXT, h INTEGER, n INTEGER NOT NULL DEFAULT 0, dv INTEGER NOT NULL DEFAULT 0, t1 TEXT, t2 TEXT, PRIMARY KEY (g, who, k)) WITHOUT ROWID;\nCREATE INDEX IF NOT EXISTS sp_k ON sp(g, k);\nCREATE TABLE IF NOT EXISTS sn (d TEXT NOT NULL, g TEXT NOT NULL, h INTEGER NOT NULL, t TEXT, PRIMARY KEY (d, g, h)) WITHOUT ROWID;\nCREATE TABLE IF NOT EXISTS sd (d TEXT NOT NULL, g TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, nw INTEGER NOT NULL DEFAULT 0, t1 TEXT, t2 TEXT, PRIMARY KEY (d, g)) WITHOUT ROWID;";
async function ensureSee(env) { if (ensureSee.done) return; await env.DB.exec(SEE_SCHEMA); ensureSee.done = true; }
const NAME1 = /^\s*([A-Z][A-Za-z0-9' .\-]{1,24}):\s+/;
/* "LUCIA", "lucia", " Lucia " -> "Lucia"; "DJ PRETZEL" -> "Dj Pretzel" (one form per name, whatever the game's case) */
export function whoName(w) {
  w = String(w || '').replace(/[:：]+\s*$/, '').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (w.length < 2 || !/\p{L}/u.test(w) || w.split(' ').length > 4) return '';
  return w.toLowerCase().replace(/(^|[\s\-'.])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
}
export async function see(env, ctx, req, b) {
  const g = gameOf(b.g); if (g.length < 2) return json({ ok: 0 });
  const ip = req.headers.get('cf-connecting-ip') || '';
  const raw = String(b.dev || '').slice(0, 64) || ip; if (!raw) return json({ ok: 0 });
  const d = h53('see|' + raw).toString(36), day = today(), now = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
  const L = new Map();
  (Array.isArray(b.l) ? b.l : []).slice(0, SEE_N).forEach(x => {
    if (!Array.isArray(x)) return; let who = whoName(x[0]), en = String(x[1] || '').trim().slice(0, 600);
    const m = NAME1.exec(en); if (m) { if (!who) who = whoName(m[1]); en = en.slice(m[0].length).trim(); }
    const k = trKey(en); if (k.length < 2) return;
    const o = L.get(k); if (!o) L.set(k, { k, en, who, h: hk('s', k) }); else if (who && !o.who) o.who = who;
  });
  if (!L.size) return json({ ok: 1, n: 0 });
  const ku = day + '|s|' + d, ud = useOf(ku);
  if (ud && ud.n > SEE_DAY) return json({ ok: 1, n: 0, cap: 1 });
  await ensureSee(env);
  const A = [...L.values()];
  /* which of these lines this player sees for the first time */
  const nw = await env.DB.prepare('INSERT INTO sn(d,g,h,t) SELECT ?1, ?2, value, ?3 FROM json_each(?4) WHERE true ON CONFLICT DO NOTHING RETURNING h').bind(d, g, day, JSON.stringify(A.map(x => x.h))).all();
  const fresh = new Set((nw.results || []).map(r => Number(r.h)));
  const named = A.filter(x => x.who);
  const st = [env.DB.prepare('INSERT INTO sd(d,g,n,nw,t1,t2) VALUES(?1,?2,?3,?4,?5,?5) ON CONFLICT(d,g) DO UPDATE SET n=n+excluded.n, nw=nw+excluded.nw, t2=excluded.t2').bind(d, g, fresh.size, named.filter(x => fresh.has(x.h)).length, now)];
  if (named.length) st.push(env.DB.prepare("INSERT INTO sp(g,k,who,en,h,n,dv,t1,t2) SELECT ?1, value->>0, value->>1, value->>2, value->>3, 1, value->>4, ?2, ?2 FROM json_each(?3) WHERE true ON CONFLICT(g,who,k) DO UPDATE SET n=n+1, dv=dv+excluded.dv, t2=excluded.t2")
    .bind(g, now, JSON.stringify(named.map(x => [x.k, x.who, x.en, x.h, fresh.has(x.h) ? 1 : 0]))));
  st.push(env.DB.prepare('INSERT INTO u(d,n) VALUES(?1,?2) ON CONFLICT(d) DO UPDATE SET n=n+excluded.n').bind(ku, A.length));
  ctx.waitUntil(env.DB.batch(st).catch(() => {}));
  useAdd(ku, A.length);
  return json({ ok: 1, n: A.length });
}
/* the shop's view: who speaks and how much, how far each player got (against the lines of the game's store) */
async function seeStat(env, g) {
  await ensureSee(env);
  const [a, w, d, t] = await env.DB.batch([
    env.DB.prepare('SELECT COUNT(DISTINCT k) lines, COUNT(*) pairs FROM sp WHERE g=?1').bind(g),
    env.DB.prepare('SELECT who, COUNT(*) lines, SUM(n) seen, MAX(dv) players FROM sp WHERE g=?1 GROUP BY who ORDER BY lines DESC LIMIT 300').bind(g),
    env.DB.prepare('SELECT d, n, nw, t1, t2 FROM sd WHERE g=?1 ORDER BY n DESC LIMIT 100').bind(g),
    env.DB.prepare("SELECT COUNT(*) n FROM l WHERE g=?1 AND kind='s'").bind(g),
  ]);
  const games = (await env.DB.prepare('SELECT g, COUNT(*) players, SUM(n) lines, MAX(n) best FROM sd GROUP BY g ORDER BY lines DESC LIMIT 50').all()).results;
  return { g, named: a.results[0], who: w.results, players: d.results, store: t.results[0].n, games };
}
async function seeRows(env, g, who, aw, ak, n) {
  await ensureSee(env);
  const q = who
    ? env.DB.prepare("SELECT sp.who, sp.k, sp.en, sp.n, sp.dv, sp.t1, sp.t2, l.id, l.vi FROM sp LEFT JOIN l INDEXED BY l_hk ON l.hk=sp.h AND l.g=sp.g AND l.kind='s' WHERE sp.g=?1 AND sp.who=?2 AND sp.k>?3 ORDER BY sp.k LIMIT ?4").bind(g, who, ak, n)
    : env.DB.prepare("SELECT sp.who, sp.k, sp.en, sp.n, sp.dv, sp.t1, sp.t2, l.id, l.vi FROM sp LEFT JOIN l INDEXED BY l_hk ON l.hk=sp.h AND l.g=sp.g AND l.kind='s' WHERE sp.g=?1 AND (sp.who>?2 OR (sp.who=?2 AND sp.k>?3)) ORDER BY sp.who, sp.k LIMIT ?4").bind(g, aw, ak, n);
  const rs = (await q.all()).results || [], z = rs[rs.length - 1];
  return { r: rs.map(x => [x.who, x.en, x.n, x.dv, x.t1, x.t2, x.id || 0, x.vi || '']), aw: z ? z.who : aw, ak: z ? z.k : ak, more: rs.length === n ? 1 : 0 };
}

/* ---------- 19/12/2026: the store moves here ----------
   goMaster: the website's last changes are copied, then this copy is the store (meta master = 1: no more copying), the
   games' counts are made once, and the website's hidden games are kept here. The website sends its writes here from then
   on (its option hgs_kcf_master, set in the same step by wp/kho-dich-chung-cloudflare.php). */
async function goMaster(env, b) {
  if (await isMaster(env)) return { ok: true, already: 1 };
  let caught = false, log = null;
  for (let i = 0; i < 3 && !caught; i++) {
    log = await sync(env, 20000);
    if (log.busy || log.pause) { await new Promise(ok => setTimeout(ok, 8000)); continue; }
    if (log.err) return { ok: false, err: log.err };
    caught = !!log.caught;
  }
  if (!caught) return { ok: false, err: 'chua chep kip thay doi cua website, thu lai', log };
  const hide = (Array.isArray(b.hide) ? b.hide : []).map(String).filter(x => x.length > 1);
  await env.DB.batch([
    env.DB.prepare('UPDATE gm SET hide=CASE WHEN g IN (SELECT value FROM json_each(?1)) THEN 1 ELSE 0 END').bind(JSON.stringify(hide)),
    env.DB.prepare("INSERT INTO meta(k,v) VALUES('nid', 100000000) ON CONFLICT(k) DO UPDATE SET v=MAX(CAST(v AS INTEGER), (SELECT IFNULL(MAX(id),0) FROM l), 100000000)"),
    env.DB.prepare("INSERT INTO meta(k,v) VALUES('master','1') ON CONFLICT(k) DO UPDATE SET v='1'"),
    env.DB.prepare("INSERT INTO meta(k,v) VALUES('masterAt',?1) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(nowT()),
  ]);
  MASTER = true; MASTER_AT = Date.now(); WMEM.delete('games'); WMEM.delete('aigames');
  return { ok: true, log, games: await env.DB.prepare('SELECT COUNT(*) n FROM gm WHERE n>0').first('n') };
}
/* the website's waiting proposals and its list of replaced lines, carried over once: {prop:[[g,en,vi_old,vi_new,n,t]], hist:[[g,en,vi_old,vi_new,who,net,why,t]]} */
async function carry(env, b) {
  const one = async (g, en) => {
    for (const kind of ['s', 'z']) { const h = hk(kind, trKey(en)); if (await env.DB.prepare('SELECT 1 x FROM l INDEXED BY l_hk WHERE g=?1 AND hk=?2 AND kind=?3').bind(g, h, kind).first('x')) return [h, kind]; }
    return [hk('s', trKey(en)), 's'];
  };
  let p = 0, h = 0;
  /* the games' names ([[g, name]]): a game whose lines all live here only has none from the copy */
  /* [[g, name, n, ns, s3, q3]]: the counts as the website had them (its table + the locked lines moved here), at the move */
  const nm = (Array.isArray(b.names) ? b.names : []).filter(x => Array.isArray(x) && x[0]).map(x => [String(x[0]), String(x[1] || '').slice(0, 120), +x[2] || 0, +x[3] || 0, +x[4] || 0, +x[5] || 0]);
  for (let i = 0; i < nm.length; i += 500) await env.DB.prepare("INSERT INTO gm(g,gn,n,ns,s3,q3) SELECT value->>0, value->>1, value->>2, value->>3, value->>4, value->>5 FROM json_each(?1) WHERE true ON CONFLICT(g) DO UPDATE SET gn=CASE WHEN IFNULL(gm.gn,'')='' THEN excluded.gn ELSE gm.gn END, n=excluded.n, ns=excluded.ns, s3=excluded.s3, q3=excluded.q3").bind(JSON.stringify(nm.slice(i, i + 500))).run();
  for (const r of (Array.isArray(b.prop) ? b.prop : []).slice(0, 3000)) {
    const [k, kind] = await one(r[0], r[1]);
    const x = await env.DB.prepare('INSERT INTO prop(g,hk,kind,h,en,vi_old,vi_new,n,t) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9) ON CONFLICT(g,hk,h) DO NOTHING').bind(r[0], k, kind, hmd5(r[3]), r[1], r[2], r[3], +r[4] || 1, r[5]).run(); p += x.meta.changes || 0;
  }
  for (const r of (Array.isArray(b.hist) ? b.hist : []).slice(0, 3000)) {
    const [k, kind] = await one(r[0], r[1]);
    await env.DB.prepare('INSERT INTO hist(g,hk,kind,en,vi_old,vi_new,who,net,why,t) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)').bind(r[0], k, kind, r[1], r[2], r[3], r[4], r[5], r[6], r[7]).run(); h++;
  }
  return { ok: true, prop: p, hist: h, names: nm.length };
}
const hmd5 = vi => md5(trKey(vi)).slice(0, 12);
/* ---------- 19/12/2026: the shop's locked lines live here only ----------
   Shop owner (honggame.store's database near the web host's limit, "Chuyển kho sang Cloudflare trước"): the lines the shop
   loaded and locked (kind s, lk 1: game files, Việt hóa) are no longer kept in WordPress. They stay in D1, where they
   already were, and WordPress keeps only what players change (open lines, screen labels, votes, proposals). From then on:
     kind 's' and lk 1  = owned here: WordPress no longer has them; the admin paths below change them
     everything else    = WordPress's, copied here every minute as before
   POST /admin/lk      {items:[{g,kind,en}]}                  -> {r:[[i, vi]]}  which lines are locked here (and their text)
   POST /admin/import  {g, items:[{en,vi,who,gd,emo}]}        -> {set, added, dropped}  locked lines in (an open copy of the
                       same line goes; WordPress deletes its own)
   POST /admin/who     {g, items:[{en,who,gd,emo}]}           -> {set}   speaker, gender, expression of locked lines
   POST /admin/emo     {r:[[id, emo]]}                        -> {set}
   GET  /admin/rows?g=&after=&n=&lk=1                         -> {r:[[id,kind,en,vi,who,gd,std,lk,emo]], last, more}
   GET  /admin/gcount                                         -> {r:[{g, n, s}]}   lines (kind s) and locked lines per game
   POST /admin/has     {ids:[...]}                            -> {ids:[...]}  those here as locked lines
   POST /admin/purge   {g}                                    -> {deleted}  a game's locked lines
   POST /admin/rename  {from, to}                             -> {moved, dropped}  (the line already in "to" stays)
   /admin/reset is gone: it emptied D1, and D1 is now the only copy of the locked lines. */
const NID0 = 20e9;   // ids of the lines first made here (WordPress's own ids are far below)
async function ensureEmo(env) { if (ensureEmo.done) return; try { await env.DB.exec('ALTER TABLE l ADD COLUMN emo TEXT'); } catch (e) {} ensureEmo.done = true; }
const s60 = (v, n) => v == null ? null : String(v).slice(0, n);
async function adminLk(env, b) {
  const q = (Array.isArray(b.items) ? b.items : []).slice(0, 500).map((x, i) => ({ i, g: String(x && x.g || ''), h: hk(x && x.kind === 'z' ? 'z' : 's', trKey(x && x.en)) }));
  if (!q.length) return { r: [] };
  const rs = (await env.DB.prepare('SELECT g,hk,vi FROM l WHERE hk IN (SELECT value FROM json_each(?1)) AND lk=1').bind(JSON.stringify([...new Set(q.map(x => x.h))])).all()).results || [];
  const m = new Map(rs.map(r => [r.g + '|' + r.hk, r.vi]));
  return { r: q.filter(x => m.has(x.g + '|' + x.h)).map(x => [x.i, m.get(x.g + '|' + x.h)]) };
}
async function adminImport(env, b) {
  await ensureEmo(env);
  const g = String(b.g || ''); if (g.length < 2) return { err: 'g' };
  const byK = new Map();
  for (const x of (Array.isArray(b.items) ? b.items : []).slice(0, 1000)) {
    if (!x) continue;
    const en = String(x.en || '').slice(0, 1500), vi = String(x.vi || '').slice(0, 2000), ck = trKey(en);
    if (ck.length < 2 || !vi) continue;
    byK.set(ck, { en, vi, who: s60(x.who, 60), gd: s60(x.gd, 8), emo: s60(x.emo, 40), h: hk('s', ck) });
  }
  const list = [...byK.values()]; if (!list.length) return { set: 0, added: 0, dropped: 0 };
  const ex = (await env.DB.prepare("SELECT id,hk,lk FROM l INDEXED BY l_hk WHERE g=?1 AND kind='s' AND hk IN (SELECT value FROM json_each(?2))").bind(g, JSON.stringify(list.map(x => x.h))).all()).results || [];
  const exM = new Map(); for (const r of ex) (exM.get(r.hk) || exM.set(r.hk, []).get(r.hk)).push(r);
  let nid = Math.max(NID0, +((await env.DB.prepare("SELECT v FROM meta WHERE k='nid'").first('v')) || 0));
  const st = [], drop = []; let set = 0, added = 0;
  for (const x of list) {
    const rows = exM.get(x.h) || [], locked = rows.filter(r => r.lk);
    rows.filter(r => !r.lk).forEach(r => drop.push(r.id));
    if (locked.length) {
      for (const r of locked) {
        const d = dbRow([r.id, g, 's', x.en, x.vi, '', '', 1, 1]);
        st.push(env.DB.prepare('UPDATE l SET en=?2, vi=?3, std=1, a1=?4, a2=?5, a3=?6, sh=?7, who=COALESCE(?8,who), gd=COALESCE(?9,gd), emo=COALESCE(?10,emo) WHERE id=?1').bind(r.id, x.en, x.vi, d[10], d[11], d[12], d[13], x.who, x.gd, x.emo));
        set++;
      }
    } else {
      const d = dbRow([++nid, g, 's', x.en, x.vi, x.who || '', x.gd || '', 1, 1]);
      st.push(env.DB.prepare('INSERT INTO l(id,g,kind,en,vi,who,gd,std,lk,hk,a1,a2,a3,sh,emo) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15)').bind(...d, x.emo));
      added++;
    }
  }
  if (drop.length) st.push(env.DB.prepare('DELETE FROM l WHERE id IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(drop)));
  st.push(setMeta(env, 'nid', nid));
  for (let i = 0; i < st.length; i += 400) await env.DB.batch(st.slice(i, i + 400));
  return { set, added, dropped: drop.length };
}
async function adminWho(env, b) {
  await ensureEmo(env);
  const g = String(b.g || ''); if (g.length < 2) return { err: 'g' };
  const st = [];
  for (const x of (Array.isArray(b.items) ? b.items : []).slice(0, 1000)) {
    if (!x) continue; const ck = trKey(x.en); if (ck.length < 2) continue;
    st.push(env.DB.prepare("UPDATE l INDEXED BY l_hk SET who=COALESCE(?3,who), gd=COALESCE(?4,gd), emo=COALESCE(?5,emo) WHERE g=?1 AND hk=?2 AND kind='s' AND lk=1").bind(g, hk('s', ck), s60(x.who, 60), s60(x.gd, 8), s60(x.emo, 40)));
  }
  let set = 0;
  for (let i = 0; i < st.length; i += 200) (await env.DB.batch(st.slice(i, i + 200))).forEach(r => { set += (r.meta && r.meta.changes) || 0; });
  return { set };
}
async function adminEmo(env, b) {
  await ensureEmo(env);
  const r = (Array.isArray(b.r) ? b.r : []).slice(0, 5000).filter(x => Array.isArray(x) && +x[0] > 0).map(x => [+x[0], String(x[1] || '').slice(0, 40)]);
  if (!r.length) return { set: 0 };
  /* one statement per line, by id (a join with the list made D1 go through the whole table: "D1 DB is overloaded") */
  let set = 0;
  for (let i = 0; i < r.length; i += 250) (await env.DB.batch(r.slice(i, i + 250).map(x => env.DB.prepare('UPDATE l SET emo=?2 WHERE id=?1').bind(x[0], x[1])))).forEach(y => { set += (y.meta && y.meta.changes) || 0; });
  return { set };
}
async function adminRows(env, u) {
  await ensureEmo(env);
  const g = String(u.searchParams.get('g') || ''), after = +u.searchParams.get('after') || 0, n = Math.min(10000, Math.max(1, +u.searchParams.get('n') || 5000)), lk = u.searchParams.get('lk') === '1';
  const rs = (await env.DB.prepare(`SELECT id,kind,en,vi,who,gd,std,lk,emo FROM l WHERE g=?1 AND id>?2${lk ? " AND lk=1 AND kind='s'" : ''} ORDER BY id LIMIT ?3`).bind(g, after, n).all()).results || [];
  return { r: rs.map(x => [x.id, x.kind, x.en, x.vi, x.who || '', x.gd || '', x.std ? 1 : 0, x.lk ? 1 : 0, x.emo || '']), last: rs.length ? rs[rs.length - 1].id : after, more: rs.length === n ? 1 : 0 };
}

export default {
  async fetch(req, env, ctx) {
    const u = new URL(req.url);
    rtCall(req, u); rtFlush(env, ctx);   // 23/12/2026: the calls per route, for 2 days (see RT)
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      if (req.method === 'POST' && (u.pathname === '/q' || u.pathname === '/which' || u.pathname === '/labels')) {
        let b = {}; try { b = JSON.parse(await req.text()); } catch (e) { return json({ err: 'bad' }, 400); }
        return u.pathname === '/q' ? await lookup(env, ctx, req, b) : u.pathname === '/labels' ? await labels(env, ctx, req, b) : await which(env, ctx, b);
      }
      /* 19/12/2026: a player's new lines come here (were honggame.store /tm/add through hongsub-api) */
      if (req.method === 'POST' && u.pathname === '/add') {
        const t = await req.text(); if (t.length > 200000) return json({ ok: false, code: 'big' }, 413);
        let b = {}; try { b = JSON.parse(t); } catch (e) { return json({ ok: false, code: 'bad' }, 400); }
        const [st, o] = await addLines(env, b, { ip: req.headers.get('cf-connecting-ip') || '', vdev: vdevMap });
        return json(o, st);
      }
      if (req.method === 'POST' && u.pathname === '/see') { let b = {}; try { b = JSON.parse(await req.text()); } catch (e) { return json({ err: 'bad' }, 400); } return await see(env, ctx, req, b); }
      if (req.method === 'GET' && u.pathname === '/pack') return await pack(env, u);
      if (u.pathname === '/tvc' && req.method === 'GET') return json(await tvcGet(env, u));   // 30/12/2026: the patch colours by TV model (tvc.js)
      if (u.pathname === '/tvc' && req.method === 'POST') { const t = await req.text(); if (t.length > 1000) return json({ ok: false, code: 'big' }, 413); let b = null; try { b = JSON.parse(t); } catch (e) { b = null; } await ensure(env); const [st, o] = await tvcPut(env, b, today(), req.headers.get('cf-connecting-ip') || ''); return json(o, st); }
      if (req.method === 'GET' && u.pathname.startsWith('/wp/') && WPGET[u.pathname.slice(4)]) return await wpGet(env, ctx, u.pathname.slice(4));
      if (req.method === 'GET' && u.pathname === '/gh/lines') return (await fromActions(req)) ? await ghLines(env, u) : json({ err: 'no' }, 403);
      if (req.method === 'GET' && (u.pathname === '/gh/goi-games' || u.pathname === '/gh/goi-rows')) return (await fromActions(req, GOI_REFS)) ? await (u.pathname === '/gh/goi-games' ? goiGames(env) : goiRows(env, u)) : json({ err: 'no' }, 403);
      if (req.method === 'POST' && u.pathname === '/gk') { let b = {}; try { b = JSON.parse(await req.text()); } catch (e) { return json({ err: 'bad' }, 400); } return await goiKey(env, req, b); }
      if (u.pathname.startsWith('/admin/')) {
        if (!env.KEY || req.headers.get('x-hgs-key') !== env.KEY) return json({ err: 'no' }, 403);
        if (u.pathname === '/admin/sync') return json(await sync(env, Math.min(25000, +u.searchParams.get('ms') || 20000)));
        if (u.pathname === '/admin/stat') {
          const [n, gs, uu] = await env.DB.batch([env.DB.prepare('SELECT COUNT(*) n FROM l'), env.DB.prepare('SELECT g, COUNT(*) n FROM l GROUP BY g ORDER BY n DESC LIMIT 15'), env.DB.prepare('SELECT d,n FROM u ORDER BY n DESC LIMIT 10')]);
          return json({ rows: n.results[0].n, games: gs.results, meta: await meta(env), top: uu.results });
        }
        if (u.pathname === '/admin/see') return json(await seeStat(env, gameOf(u.searchParams.get('g'))));
        if (u.pathname === '/admin/see-rows') return json(await seeRows(env, gameOf(u.searchParams.get('g')), whoName(u.searchParams.get('who')), String(u.searchParams.get('aw') || ''), String(u.searchParams.get('ak') || ''), Math.min(5000, Math.max(1, +u.searchParams.get('n') || 5000))));
        /* 19/12/2026: what reaches honggame.store for the store is passed on here: /admin/wp/<its route> with its
           parameters as JSON (and the player's address for tm/add) */
        if (u.pathname.startsWith('/admin/wp/') && req.method === 'POST') {
          await ensure(env); await ensureM(env);
          let b = {}; try { b = JSON.parse(await req.text() || '{}'); } catch (e) { return json({ err: 'bad' }, 400); }
          const r = u.pathname.slice(10);
          if (GV_BUMP.has(r)) ctx.waitUntil(gvBump(env, r === 'kho/prop-act' || r === 'kho/hist-restore' ? ['*'] : [b.game, b.g, b.from, b.to]));
          if (r === 'tm/add') { const [st, o] = await addLines(env, b.p || {}, { ip: String(b.ip || ''), vdev: vdevMap }); return json(o, st); }
          if (r === 'tm/add-many') {   // the website's minute batch of older apps' lines, in one call
            let n = 0; for (const x of (Array.isArray(b.list) ? b.list : []).slice(0, 400)) { try { const [st] = await addLines(env, x.p || {}, { ip: String(x.ip || ''), vdev: vdevMap }); if (st === 200) n++; } catch (e) {} }
            return json({ ok: true, filed: n });
          }
          if (r === 'tm/pack') return await pack(env, new URL('https://x/pack?game=' + encodeURIComponent(String(b.game || '')) + '&since=' + (+b.since || 0)));
          if (r === 'tm/which') return await which(env, ctx, b);
          if (r === 'kho/master') return json(await goMaster(env, b));
          if (r === 'kho/carry') return json(await carry(env, b));
          if (!ADMIN[r]) return json({ err: 'khong co tren Cloudflare: ' + r }, 404);
          const [st, o] = await ADMIN[r](env, b); return json(o, st);
        }
        if (u.pathname === '/admin/reset') return json({ err: 'gone: D1 keeps the only copy of the locked lines (19/12/2026)' }, 410);
        if (req.method === 'GET' && u.pathname === '/admin/rows') return json(await adminRows(env, u));
        if (req.method === 'GET' && u.pathname === '/admin/meta') return json(await meta(env));
        if (req.method === 'GET' && u.pathname === '/admin/fz') return json(await fzState(env));
        if (u.pathname === '/admin/fz-build') return json(await fzBuild(env, Math.min(25000, +u.searchParams.get('ms') || 20000)));
        if (req.method === 'GET' && u.pathname === '/admin/gcount') return json({ r: (await env.DB.prepare("SELECT g, SUM(kind='s') n, SUM(kind='s' AND lk=1) s FROM l GROUP BY g").all()).results || [] });
        if (req.method === 'POST') {
          let b = {}; try { b = JSON.parse(await req.text()); } catch (e) { return json({ err: 'bad' }, 400); }
          if (['/admin/lk', '/admin/import', '/admin/who', '/admin/emo', '/admin/purge', '/admin/rename'].includes(u.pathname)) ctx.waitUntil(gvBump(env, u.pathname === '/admin/lk' ? ['*'] : [b.game, b.g, b.from, b.to]));
          if (u.pathname === '/admin/lk') return json(await adminLk(env, b));
          if (u.pathname === '/admin/import') return json(await adminImport(env, b));
          if (u.pathname === '/admin/who') return json(await adminWho(env, b));
          if (u.pathname === '/admin/emo') return json(await adminEmo(env, b));
          if (u.pathname === '/admin/has') {
            const ids = (Array.isArray(b.ids) ? b.ids : []).slice(0, 20000).map(Number).filter(x => x > 0);
            const rs = ids.length ? (await env.DB.prepare("SELECT id FROM l WHERE id IN (SELECT value FROM json_each(?1)) AND lk=1 AND kind='s'").bind(JSON.stringify(ids)).all()).results || [] : [];
            return json({ ids: rs.map(x => x.id) });
          }
          if (u.pathname === '/admin/purge') { const g = String(b.g || ''); if (g.length < 2) return json({ err: 'g' }, 400); const r = await env.DB.prepare("DELETE FROM l WHERE g=?1 AND kind='s' AND lk=1").bind(g).run(); return json({ deleted: (r.meta && r.meta.changes) || 0 }); }
          if (u.pathname === '/admin/rename') {
            const f = String(b.from || ''), t = String(b.to || ''); if (f.length < 2 || t.length < 2 || f === t) return json({ err: 'bad' }, 400);
            const [a, d] = await env.DB.batch([
              env.DB.prepare("UPDATE l SET g=?2 WHERE g=?1 AND kind='s' AND lk=1 AND NOT EXISTS (SELECT 1 FROM l x INDEXED BY l_hk WHERE x.g=?2 AND x.hk=l.hk AND x.kind='s' AND x.lk=1)").bind(f, t),
              env.DB.prepare("DELETE FROM l WHERE g=?1 AND kind='s' AND lk=1").bind(f)]);
            return json({ moved: (a.meta && a.meta.changes) || 0, dropped: (d.meta && d.meta.changes) || 0 });
          }
        }
      }
      if (u.pathname === '/') return json({ ok: true, name: 'hongsub-kho' });
      return json({ err: 'not found' }, 404);
    } catch (e) { return json({ err: String(e && e.message || e) }, 500); }
  },
  async scheduled(ev, env, ctx) {
    ctx.waitUntil((async () => {
      await sync(env, 45000);
      /* 21/12/2026: the index of the new search, a few thousand lines a minute until every locked line is in */
      try { await fzBuild(env, 20000); } catch (e) { if (globalThis.HS_DEBUG) console.log('fzBuild', String(e)); }
      /* 28/12/2026: tl's sentence key and its index (tl.js), once */
      try { await tlMigrate(env); } catch (e) { if (globalThis.HS_DEBUG) console.log('tlMigrate', String(e)); }
      if (new Date().getUTCMinutes() === 7) {
        await env.DB.prepare('DELETE FROM u WHERE d < ?1').bind(new Date(Date.now() - 2 * 86400e3 + 7 * 3600e3).toISOString().slice(0, 10)).run();
        await env.DB.prepare('DELETE FROM us WHERE d < ?1').bind(new Date(Date.now() - 86400e3 + 7 * 3600e3).toISOString().slice(0, 10)).run().catch(() => {});
        /* the cleaning's bin keeps 14 days (as on the website) */
        if (await isMaster(env)) await env.DB.prepare("DELETE FROM lb WHERE bt='trash' AND bdt < ?1").bind(nowT(Date.now() - 14 * 86400e3)).run().catch(() => {});
      }
    })());
  },
};
