/* Hóng Sub: kho dịch chung — Cloudflare is the store itself (19/12/2026).
   Shop owner: "đưa kho dịch chung lên cloudflare, từ nay kho dịch chung thêm mới đều đưa lên cloudflare", then chose
   "Chuyển hẳn": the store's own copy lives here (D1 hongsub-kho), every new line, every file the shop loads and every
   change of the admin pages is written here. honggame.store keeps its old table only as a backup and passes on to this
   worker whatever still reaches it (older apps, the admin tools): wp/kho-dich-chung-cloudflare.php.

   The rules are the ones WordPress used (wp/kho-dich-chung*.php), carried over as they were:
   - a line the shop locked (q 3) is never changed by a player: another Vietnamese becomes a proposal (prop) for the shop;
   - a line other players use (q 1, 2) changes only for a VIP device, for 3 devices on 3 networks within 7 days (vote), or
     when a machine translation (q 1) is redone by the AI (q 2); each change keeps the old one (hist) for the shop;
   - a short screen label is shared once 2 machines translated it the same way; until then it waits in lp, used by nobody;
     the same label in 3 games or more goes into the shared labels (zz nhan chung);
   - a long sentence the shop locked in another game is not stored again under this game (15/12/2026: GTA VI lines were
     stored under Pragmata by players who chose the wrong game).
   Every new row gets the next number of meta 'nid' (never reused; the first ones after 100,000,000, above every number
   WordPress gave), so the store's order (the next lines of a line) stays the order lines came in.
   gm: one row per game: its name and how many lines it has (for the game lists of the app), kept up to date by each write. */
import { trKey, gameOf, hk, dbRow } from './index.js';
import { naOf } from './fuzzy.js';
/* 28/12/2026: tl has the column hk once the cron added it (tl.js tlMigrate); asked again each minute until it is there */
let TLHK = false, TLHK_AT = 0;
const tlHasHk = async env => { if (!TLHK && Date.now() - TLHK_AT > 60e3) { TLHK_AT = Date.now(); TLHK = await env.DB.prepare('SELECT hk FROM tl LIMIT 0').all().then(() => true, () => false); } return TLHK; };

const SHARED = 'zz nhan chung';
export const nowT = (ms = Date.now()) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');

export const MSCHEMA = [
  /* 20/12/2026 (shop: "làm 1"): why lines went to the AI, per day and game: the app's reason (late: the store answered
     after the AI was asked, cap: the machine's daily lines, none) and whether the store already had the line exactly */
  "CREATE TABLE IF NOT EXISTS mstat (day TEXT NOT NULL, g TEXT NOT NULL, why TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, ex TEXT, PRIMARY KEY (day, g, why)) WITHOUT ROWID",
  "CREATE TABLE IF NOT EXISTS msamp (day TEXT NOT NULL, g TEXT NOT NULL, en TEXT NOT NULL, why TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 1, t TEXT, PRIMARY KEY (day, g, en)) WITHOUT ROWID",
  "CREATE TABLE IF NOT EXISTS gm (g TEXT PRIMARY KEY, gn TEXT, n INTEGER NOT NULL DEFAULT 0, ns INTEGER NOT NULL DEFAULT 0, s3 INTEGER NOT NULL DEFAULT 0, q3 INTEGER NOT NULL DEFAULT 0, hide INTEGER NOT NULL DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS lp (g TEXT NOT NULL, hk INTEGER NOT NULL, kind TEXT, en TEXT, vi TEXT, q INTEGER, std INTEGER, n INTEGER, t TEXT, dv TEXT, wid INTEGER, PRIMARY KEY (g, hk)) WITHOUT ROWID",
  "CREATE INDEX IF NOT EXISTS lp_wid ON lp(wid) WHERE wid IS NOT NULL",
  "CREATE TABLE IF NOT EXISTS prop (id INTEGER PRIMARY KEY, g TEXT NOT NULL, hk INTEGER NOT NULL, kind TEXT, h TEXT NOT NULL, en TEXT, vi_old TEXT, vi_new TEXT, n INTEGER NOT NULL DEFAULT 1, t TEXT, UNIQUE (g, hk, h))",
  "CREATE TABLE IF NOT EXISTS vote (g TEXT NOT NULL, hk INTEGER NOT NULL, h TEXT NOT NULL, dev TEXT NOT NULL, net TEXT, t TEXT, PRIMARY KEY (g, hk, h, dev)) WITHOUT ROWID",
  "CREATE TABLE IF NOT EXISTS hist (id INTEGER PRIMARY KEY, g TEXT, hk INTEGER, kind TEXT, en TEXT, vi_old TEXT, vi_new TEXT, who TEXT, net TEXT, why TEXT, t TEXT)",
  "CREATE INDEX IF NOT EXISTS hist_k ON hist(g, hk)",
  /* backups (bak_<date>_<time>, purge) and the bin of the cleaning (trash, 14 days) */
  "CREATE TABLE IF NOT EXISTS lb (bt TEXT NOT NULL, id INTEGER NOT NULL, g TEXT, kind TEXT, en TEXT, vi TEXT, who TEXT, gd TEXT, std INTEGER, q INTEGER, n INTEGER, t TEXT, dv TEXT, emo TEXT, why TEXT, bdt TEXT, PRIMARY KEY (bt, id)) WITHOUT ROWID",
  "CREATE INDEX IF NOT EXISTS lb_g ON lb(g, bt)",
  /* each line of a game's script, in the scene's order, with its speaker (wp/kho-dich-chung-tung-cau.php) */
  "CREATE TABLE IF NOT EXISTS tl (g TEXT NOT NULL, gn TEXT, lid TEXT NOT NULL, v INTEGER NOT NULL DEFAULT 0, sc TEXT, ord INTEGER, en TEXT, vi TEXT, who TEXT, gd TEXT, emo TEXT, gs INTEGER, t TEXT, PRIMARY KEY (g, lid, v)) WITHOUT ROWID",
  "CREATE INDEX IF NOT EXISTS tl_ord ON tl(g, ord)",
];
export const LCOLS = [['q', 'INTEGER'], ['n', 'INTEGER'], ['t', 'TEXT'], ['dv', 'TEXT'], ['emo', 'TEXT']];
export async function ensureM(env) {
  if (ensureM.done) return;
  const have = new Set(((await env.DB.prepare('PRAGMA table_info(l)').all()).results || []).map(c => c.name));
  const st = LCOLS.filter(([c]) => !have.has(c)).map(([c, t]) => env.DB.prepare(`ALTER TABLE l ADD COLUMN ${c} ${t}`));
  for (const s of MSCHEMA) st.push(env.DB.prepare(s));
  st.push(env.DB.prepare("INSERT OR IGNORE INTO meta(k,v) SELECT 'nid', MAX(IFNULL(MAX(id),0), 100000000) FROM l"));
  await env.DB.batch(st);
  ensureM.done = true;
}

/* ---------- small helpers, as WordPress had them ---------- */
/* hgs_tm_clean: no tags, trimmed, spaces and tabs as one space, at most max letters */
export function clean(s, max) {
  s = String(s == null ? '' : s).replace(/<(script|style)[^>]*?>[\s\S]*?<\/\1>/gi, '').replace(/<[^>]*>/g, '').trim().replace(/[ \t]+/g, ' ');
  const a = Array.from(s); return a.length > max ? a.slice(0, max).join('') : s;
}
/* md5, as PHP gives it (the votes and the labels' machines are kept as short md5s, as before) */
const MK = new Int32Array(64).map((_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0);
const MS = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
export function md5(str) {
  const b = new TextEncoder().encode(String(str)), n = b.length, w = new Int32Array((((n + 8) >> 6) + 1) * 16);
  for (let i = 0; i < n; i++) w[i >> 2] |= b[i] << ((i % 4) * 8);
  w[n >> 2] |= 0x80 << ((n % 4) * 8); w[w.length - 2] = n * 8;
  let a = 0x67452301, bb = 0xefcdab89 | 0, c = 0x98badcfe | 0, d = 0x10325476;
  for (let o = 0; o < w.length; o += 16) {
    let A = a, B = bb, C = c, D = d;
    for (let i = 0; i < 64; i++) {
      let f, g;
      if (i < 16) { f = (B & C) | (~B & D); g = i; } else if (i < 32) { f = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { f = B ^ C ^ D; g = (3 * i + 5) % 16; } else { f = C ^ (B | ~D); g = (7 * i) % 16; }
      const s = MS[(i >> 4) * 4 + (i % 4)], x = (A + f + MK[i] + w[o + g]) | 0;
      A = D; D = C; C = B; B = (B + ((x << s) | (x >>> (32 - s)))) | 0;
    }
    a = (a + A) | 0; bb = (bb + B) | 0; c = (c + C) | 0; d = (d + D) | 0;
  }
  return [a, bb, c, d].map(v => { let h = ''; for (let i = 0; i < 4; i++) h += ((v >>> (i * 8)) & 255).toString(16).padStart(2, '0'); return h; }).join('');
}
/* hgs_tm_net: the network of an address (IPv4 /24, IPv6 /48): devices of one home count once */
export function net(ip) {
  ip = String(ip || '').trim();
  const v4 = s => { const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s); return m && m.slice(1).every(x => +x <= 255) ? `${+m[1]}.${+m[2]}.${+m[3]}.0/24` : ''; };
  if (!ip.includes(':')) return v4(ip);
  const mp = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip); if (mp) return v4(mp[1]);
  if (!/^[0-9a-f:]+$/i.test(ip) || (ip.match(/::/g) || []).length > 1) return '';
  const [h, t] = ip.includes('::') ? ip.split('::') : [ip, null];
  const H = h ? h.split(':') : [], T = t ? t.split(':') : [];
  const all = t === null ? H : [...H, ...Array(Math.max(0, 8 - H.length - T.length)).fill('0'), ...T];
  if (all.length !== 8 || all.some(x => !/^[0-9a-f]{1,4}$/i.test(x))) return '';
  return all.slice(0, 3).map(x => x.toLowerCase().replace(/^0+/, '') || '0').join(':') + '::/48';
}
const qOf = r => r.q != null ? +r.q : (r.lk ? 3 : 2);
/* a short label of the screen ("Give Up", "Age NUM"): shared once 2 machines agree (hgs_tm_add) */
const isLabel = (en, q) => q === 2 && !en.includes('\n') && en.trim().split(/\s+/).length <= 6 && !/[.!?…]["”’)]*$/.test(en);

/* the 19 columns of a row of l: [id, g, kind, en, vi, who, gd, std, lk, hk, a1, a2, a3, sh, q, n, t, dv, emo] */
export function row19(id, g, kind, en, vi, who, gd, std, q, n, t, dv, emo) {
  return [...dbRow([id, g, kind, en, vi, who, gd, std, q >= 3 ? 1 : 0]), q, n, t, dv || '', emo || ''];
}
const C19 = 'id,g,kind,en,vi,who,gd,std,lk,hk,a1,a2,a3,sh,q,n,t,dv,emo';
const V19 = (from) => Array.from({ length: 19 }, (_, i) => i === 0 ? from : `value->>${i}`).join(',');
export const UPSERT19 = `INSERT INTO l(${C19}) SELECT ${V19('value->>0')} FROM json_each(?1) WHERE true ON CONFLICT(id) DO UPDATE SET ${C19.split(',').slice(1).map(c => `${c}=excluded.${c}`).join(',')}`;
/* new rows: numbered after meta 'nid' (raised first in the same batch by nidUp) */
const INS19 = `INSERT INTO l(${C19}) SELECT ${V19("(SELECT CAST(v AS INTEGER) FROM meta WHERE k='nid')-?2+1+key")} FROM json_each(?1) WHERE true`;
const nidUp = (env, n) => env.DB.prepare("UPDATE meta SET v=CAST(CAST(v AS INTEGER)+?1 AS INTEGER) WHERE k='nid'").bind(n);
/* rows into l: [stmts] (updates by id, then new rows); chunks under D1's statement size */
export function writeRows(env, upd, ins) {
  const st = [], chunk = (rows, mk) => { let cur = [], size = 0; for (const r of rows) { const s = JSON.stringify(r).length; if (cur.length && size + s > 600000) { st.push(...mk(cur)); cur = []; size = 0; } cur.push(r); size += s; } if (cur.length) st.push(...mk(cur)); };
  chunk(upd, c => [env.DB.prepare(UPSERT19).bind(JSON.stringify(c))]);
  chunk(ins, c => [nidUp(env, c.length), env.DB.prepare(INS19).bind(JSON.stringify(c), c.length)]);
  return st;
}
/* the game's counts: + what was added (n all, ns sentences, s3 locked sentences, q3 locked) */
export const gmAdd = (env, g, gn, d) => env.DB.prepare("INSERT INTO gm(g,gn,n,ns,s3,q3) VALUES(?1,?2,?3,?4,?5,?6) ON CONFLICT(g) DO UPDATE SET n=MAX(0,gm.n+excluded.n), ns=MAX(0,gm.ns+excluded.ns), s3=MAX(0,gm.s3+excluded.s3), q3=MAX(0,gm.q3+excluded.q3), gn=CASE WHEN IFNULL(gm.gn,'')='' THEN excluded.gn ELSE gm.gn END")
  .bind(g, gn || '', d.n || 0, d.ns || 0, d.s3 || 0, d.q3 || 0);
const cnt = () => ({ n: 0, ns: 0, s3: 0, q3: 0 });
function cntRow(c, kind, lk, sign = 1) { c.n += sign; if (kind === 's') c.ns += sign; if (lk) { c.q3 += sign; if (kind === 's') c.s3 += sign; } }
export const gmCount = (env, g) => env.DB.prepare("INSERT INTO gm(g,gn,n,ns,s3,q3) SELECT ?1, '', COUNT(*), IFNULL(SUM(kind='s'),0), IFNULL(SUM(kind='s' AND lk=1),0), IFNULL(SUM(lk=1),0) FROM l WHERE g=?1 ON CONFLICT(g) DO UPDATE SET n=excluded.n, ns=excluded.ns, s3=excluded.s3, q3=excluded.q3").bind(g);

/* ---------- a player's new lines (POST /add; was honggame.store /tm/add) ---------- */
async function vipDev(env, dv0, vdev) {
  const d = String(dv0 || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 40);
  if (d.length < 8) return false;
  const m = await vdev(env); if (!m || !Object.prototype.hasOwnProperty.call(m, d)) return false;
  const u = +m[d]; return u === 0 || u * 1000 > Date.now();
}
async function gate(env, X, g, h, vi, now) {
  if (await vipDev(env, X.dv0, X.vdev)) return 'vip';
  const nt = net(X.ip); if (!nt) return '';
  const vh = md5(trKey(vi)).slice(0, 12), since = nowT(Date.now() - 7 * 86400e3);
  const st = [env.DB.prepare('INSERT INTO vote(g,hk,h,dev,net,t) VALUES(?1,?2,?3,?4,?5,?6) ON CONFLICT(g,hk,h,dev) DO UPDATE SET net=excluded.net, t=excluded.t').bind(g, h, vh, X.dev, nt, now)];
  if (Math.random() < 0.005) st.push(env.DB.prepare('DELETE FROM vote WHERE t<?1').bind(since));
  st.push(env.DB.prepare('SELECT COUNT(DISTINCT net) c FROM vote WHERE g=?1 AND hk=?2 AND h=?3 AND t>?4').bind(g, h, vh, since));
  const r = await env.DB.batch(st);
  if ((r[r.length - 1].results[0] || {}).c < 3) return '';
  await env.DB.prepare('DELETE FROM vote WHERE g=?1 AND hk=?2').bind(g, h).run();
  return 'votes';
}
const propose = (env, g, h, kind, en, vold, vnew, now) => trKey(vnew) === trKey(vold) ? null
  : env.DB.prepare('INSERT INTO prop(g,hk,kind,h,en,vi_old,vi_new,n,t) VALUES(?1,?2,?3,?4,?5,?6,?7,1,?8) ON CONFLICT(g,hk,h) DO UPDATE SET n=n+1, vi_old=excluded.vi_old, t=excluded.t')
    .bind(g, h, kind, md5(trKey(vnew)).slice(0, 12), en, vold, vnew, now);
const histAdd = (env, g, h, kind, en, old, nw, who, why, now, nt) => env.DB.prepare('INSERT INTO hist(g,hk,kind,en,vi_old,vi_new,who,net,why,t) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)')
  .bind(g, h, kind, en, String(old || ''), String(nw || ''), String(who || '').slice(0, 40), nt, why, now);
const run = (env, st) => { st = st.filter(Boolean); return st.length ? env.DB.batch(st) : null; };

const NAMEM = /^([A-Z][A-Za-z0-9' .\-]{1,24}):\s+([\s\S]{4,})$/;
const MSP = { day: '', n: new Map() };
async function missStat(env, g, day, items, vip) {
  const A = items.filter(it => it && typeof it === 'object' && +it.q === 2 && it.kind !== 'z').map(it => {
    const en = clean(it.en, 500), body = en.replace(NAMEM, '$2');
    const ks = [trKey(en), trKey(body), ...en.split('\n').map(l => trKey(l.trim().replace(NAMEM, '$2')))].filter(k => k.length >= 2);
    return { en, dg: String(it.dg || '').replace(/[^A-Za-z0-9 ./+-]/g, '').slice(0, 90), why: String(it.why || 'none').replace(/[^a-z]/g, '').slice(0, 8) || 'none', hs: [...new Set(ks.flatMap(k => [hk('s', k), hk('z', k)]))] };
  });
  if (!A.length) return;
  const all = [...new Set(A.flatMap(a => a.hs))];
  const got = new Set(((await env.DB.prepare('SELECT hk FROM l INDEXED BY l_hk WHERE g=?1 AND hk IN (SELECT value FROM json_each(?2))').bind(g, JSON.stringify(all)).all()).results || []).map(r => Number(r.hk)));
  const C = new Map(); A.forEach(a => { const k = a.why + ':' + (a.hs.some(h => got.has(h)) ? 'co' : 'khong'); a.k = k; const o = C.get(k) || { n: 0, ex: a.en }; o.n++; C.set(k, o); });
  /* 22/12/2026 (shop: "tỷ lệ gọi AI quá cao" → "làm" the measuring step): the texts themselves, at most ~400 a game a day
     per isolate (each text once a day), so the reasons a line the store has still went to the AI can be counted */
  if (MSP.day !== day) { MSP.day = day; MSP.n = new Map(); }
  const ms = A.filter(a => (MSP.n.get(g) || 0) < 400 && MSP.n.set(g, (MSP.n.get(g) || 0) + 1));
  if (ms.length) await env.DB.batch(ms.map(a => env.DB.prepare('INSERT INTO msamp(day,g,en,why,n,t) VALUES(?1,?2,?3,?4,1,?5) ON CONFLICT(day,g,en) DO UPDATE SET n=n+1').bind(day, g, a.en.slice(0, 400), (vip ? 'vip|' : 'free|') + a.k + (a.dg ? '|' + a.dg : ''), nowT())));   /* vip|: a VIP machine (the shop pays its AI); free|: the player's own AI key */
  await env.DB.batch([...C].map(([k, o]) => env.DB.prepare('INSERT INTO mstat(day,g,why,n,ex) VALUES(?1,?2,?3,?4,?5) ON CONFLICT(day,g,why) DO UPDATE SET n=n+excluded.n, ex=excluded.ex').bind(day, g, k, o.n, o.ex.slice(0, 160))));
}
/* items: [{en, vi, kind, who, gd, q, fx, std}] of one game; X: {ip, dv0, vdev} */
export async function addLines(env, b, X) {
  await ensureM(env);
  const gn = clean(b.game, 120), g = gameOf(gn);
  const items = Array.isArray(b.items) ? b.items.slice(0, 25) : null;
  if (g.length < 2 || !items) return [400, { ok: false, code: 'bad' }];
  const ip = String(X.ip || ''), day = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  const rk = day + '|a|' + Math.floor(Date.now() / 600e3) + '|' + ip;
  const used = +(await env.DB.prepare('SELECT n FROM u WHERE d=?1').bind(rk).first('n')) || 0;
  if (used > 600) return [429, { ok: false, code: 'busy' }];
  X.dv0 = String(b.dev || ''); X.dev = md5(X.dv0 !== '' ? X.dv0 : ip).slice(0, 8);
  const now = nowT(), P = [];
  for (const it of items) {
    if (!it || typeof it !== 'object') continue;
    const en = clean(it.en, 500), vi = clean(it.vi, 800), nm = trKey(en);
    if (Array.from(nm).length < 2 || vi === '') continue;
    const kind = it.kind === 'z' ? 'z' : 's', q = +it.q === 2 ? 2 : 1;
    P.push({ en, vi, nm, kind, q, who: clean(it.who, 60), gd: it.gd === 'male' || it.gd === 'female' ? it.gd : '', fx: q === 2 && it.fx ? 1 : 0, std: q === 2 && it.std ? 1 : 0, h: hk(kind, nm), label: kind === 'z' && isLabel(en, q) });
  }
  if (!P.length) return [200, { ok: true, saved: 0 }];
  try { await missStat(env, g, day, items, await vipDev(env, X.dv0, X.vdev).catch(() => false)); } catch (e) {}
  const hs = JSON.stringify([...new Set(P.map(p => p.h))]);
  const xs = [...new Set(P.filter(p => p.kind === 's' && p.q <= 2 && Array.from(p.nm).length >= 20).map(p => p.h))];
  const q = [
    env.DB.prepare('SELECT id,kind,en,vi,who,gd,std,lk,q,n,hk FROM l INDEXED BY l_hk WHERE hk IN (SELECT value FROM json_each(?1)) AND g=?2').bind(hs, g),
    env.DB.prepare('SELECT hk,kind,en,vi,q,std,n,dv FROM lp WHERE g=?2 AND hk IN (SELECT value FROM json_each(?1))').bind(hs, g),
  ];
  if (xs.length) q.push(env.DB.prepare("SELECT DISTINCT hk FROM l WHERE hk IN (SELECT value FROM json_each(?1)) AND kind='s' AND lk=1 AND g<>?2").bind(JSON.stringify(xs), g));
  const R = await env.DB.batch(q);
  const L = new Map((R[0].results || []).filter(r => r.kind !== undefined).map(r => [Number(r.hk) + '|' + r.kind, r]));
  const LP = new Map((R[1].results || []).map(r => [Number(r.hk) + '|' + r.kind, r]));
  const X3 = new Set(xs.length ? (R[2].results || []).map(r => Number(r.hk)) : []);
  let ok = 0, drop = 0, nad = 0; const add = cnt();
  /* 21/12/2026 (shop: "làm cái phương án dứt điểm này"): a game with a whole Việt hóa (meta noai): what the AI translated
     there is a text read wrong in nearly every case ("genna be comfortable": 24,000 such lines had piled up in GTA VI).
     It is not stored; a new Vietnamese for one of the shop's own lines still becomes a proposal for the shop */
  const na = await naOf(env, g);
  for (const p of P) {
    const key = p.h + '|' + p.kind;
    if (na && na.includes(p.kind) && p.q <= 2) { const r0 = L.get(key); if (!(r0 && qOf(r0) >= 3)) { nad++; continue; } }
    /* a long sentence the shop locked in another game: not stored under this one */
    if (p.kind === 's' && p.q <= 2 && X3.has(p.h) && Array.from(p.nm).length >= 20) { drop++; continue; }
    const r = L.get(key);
    if (p.label) { await label(env, X, g, gn, p, key, L, LP, add, now); ok++; continue; }
    if (!r && LP.has(key)) { await env.DB.prepare('UPDATE lp SET n=n+1 WHERE g=?1 AND hk=?2').bind(g, p.h).run(); ok++; continue; }
    if (r && qOf(r) >= 3) {
      await run(env, [propose(env, g, p.h, p.kind, p.en, r.vi, p.vi, now), env.DB.prepare('UPDATE l SET n=IFNULL(n,1)+1 WHERE id=?1').bind(r.id)]);
      ok++; continue;
    }
    if (!r) {
      const res = await env.DB.batch([...writeRows(env, [], [row19(null, g, p.kind, p.en, p.vi, p.who, p.gd, p.std, p.q, 1, now, '', '')]),
        env.DB.prepare('SELECT id,kind,en,vi,who,gd,std,lk,q,n FROM l INDEXED BY l_hk WHERE g=?1 AND hk=?2 AND kind=?3').bind(g, p.h, p.kind)]);
      const nr = (res[res.length - 1].results || [])[0]; if (nr) L.set(key, nr);
      cntRow(add, p.kind, 0); ok++; continue;
    }
    const rq = qOf(r); let fx = p.fx, why = '';
    if (trKey(p.vi) !== trKey(r.vi) && (p.q > rq || (fx && rq <= 2))) { why = p.q > rq ? 'q1q2' : await gate(env, X, g, p.h, p.vi, now); if (!why) fx = 0; }
    const up = p.q > rq || (fx && rq <= 2), nr = { ...r, vi: up ? p.vi : r.vi, std: up ? p.std : r.std, who: p.q > rq ? p.who : r.who, gd: p.q > rq && p.gd ? p.gd : r.gd, q: Math.max(rq, p.q), n: (+r.n || 1) + 1 };
    await run(env, [env.DB.prepare('UPDATE l SET n=?2, vi=?3, std=?4, who=?5, gd=?6, q=?7, lk=?8 WHERE id=?1').bind(r.id, nr.n, nr.vi, nr.std ? 1 : 0, nr.who || '', nr.gd || '', nr.q, nr.q >= 3 ? 1 : 0),
      why ? histAdd(env, g, p.h, p.kind, p.en, r.vi, p.vi, X.dev, why, now, net(ip)) : null]);
    L.set(key, nr); ok++;
  }
  const st = [env.DB.prepare('INSERT INTO u(d,n) VALUES(?1,?2) ON CONFLICT(d) DO UPDATE SET n=n+excluded.n').bind(rk, Math.max(1, ok))];
  if (add.n) st.push(gmAdd(env, g, gn, add));
  if (drop) st.push(env.DB.prepare("INSERT INTO meta(k,v) VALUES('xdrop',?1) ON CONFLICT(k) DO UPDATE SET v=CAST(CAST(v AS INTEGER)+?1 AS INTEGER)").bind(drop));
  if (nad) st.push(env.DB.prepare("INSERT INTO meta(k,v) VALUES('nadrop',?1) ON CONFLICT(k) DO UPDATE SET v=CAST(CAST(v AS INTEGER)+?1 AS INTEGER)").bind(nad));
  await env.DB.batch(st);
  return [200, { ok: true, saved: ok, ...(drop ? { other: drop } : {}), ...(nad ? { full: nad } : {}) }];
}
const FULLVH = new Map();
async function fullVh(env, g) {
  const c = FULLVH.get(g); if (c && Date.now() - c.t < 600000) return c.v;
  let v = false; try { v = ((await env.DB.prepare('SELECT s3 FROM gm WHERE g=?1').bind(g).first('s3')) || 0) >= 1000; } catch (e) {}
  FULLVH.set(g, { v, t: Date.now() }); if (FULLVH.size > 2000) FULLVH.clear(); return v;
}
async function label(env, X, g, gn, p, key, L, LP, add, now) {
  const r = L.get(key), pd = LP.get(key), vh = md5(trKey(p.vi)).slice(0, 6);
  if (r && qOf(r) >= 3) { await run(env, [propose(env, g, p.h, 'z', p.en, r.vi, p.vi, now), env.DB.prepare('UPDATE l SET n=IFNULL(n,1)+1 WHERE id=?1').bind(r.id)]); return; }
  /* 20/12/2026 (shop: "làm 1"): in a game with a full Việt hóa (1,000 locked sentences or more), a label a VIP machine
     translated is shared at once: before, it waited for a second machine with the same words, and every machine that
     met it meanwhile paid the AI for it again (742 labels waiting on 20/12, 574 of GTA VI) */
  if (!r && await vipDev(env, X.dv0, X.vdev) && await fullVh(env, g)) {
    const st = [env.DB.prepare('DELETE FROM lp WHERE g=?1 AND hk=?2').bind(g, p.h), ...writeRows(env, [], [row19(null, g, 'z', p.en, p.vi, '', '', p.std, p.q, 1, now, '', '')])];
    await env.DB.batch(st); LP.delete(key); cntRow(add, 'z', 0);
    L.set(key, { id: 0, kind: 'z', en: p.en, vi: p.vi, q: p.q, n: 1, lk: 0 }); return;
  }
  if (!r && !pd) {
    const dv = vh + ':' + X.dev;
    await env.DB.prepare('INSERT INTO lp(g,hk,kind,en,vi,q,std,n,t,dv) VALUES(?1,?2,?3,?4,?5,?6,?7,1,?8,?9) ON CONFLICT(g,hk) DO NOTHING').bind(g, p.h, 'z', p.en, p.vi, p.q, p.std, now, dv).run();
    LP.set(key, { hk: p.h, kind: 'z', en: p.en, vi: p.vi, q: p.q, std: p.std, n: 1, dv }); return;
  }
  if (r) {
    const rq = qOf(r); let fx = p.fx, why = '';
    if (fx && rq <= 2 && trKey(p.vi) !== trKey(r.vi)) { why = rq < 2 ? 'q1' : await gate(env, X, g, p.h, p.vi, now); if (!why) fx = 0; else why = 'label-' + why; }
    const vi = fx && rq <= 2 ? p.vi : r.vi;
    await run(env, [env.DB.prepare('UPDATE l SET n=IFNULL(n,1)+1, vi=?2 WHERE id=?1').bind(r.id, vi), why ? histAdd(env, g, p.h, 'z', p.en, r.vi, p.vi, X.dev, why, now, net(X.ip)) : null]);
    L.set(key, { ...r, vi }); return;
  }
  /* waiting for a second machine: "vh:dev,dev;vh2:dev" */
  const votes = new Map();
  String(pd.dv || '').split(';').filter(Boolean).forEach(part => { const i = part.indexOf(':'); if (i > 0) votes.set(part.slice(0, i), part.slice(i + 1).split(',').filter(Boolean)); });
  for (const [h, ds] of votes) votes.set(h, ds.filter(d => d !== X.dev));
  votes.set(vh, [...(votes.get(vh) || []), X.dev]);
  for (const [h, ds] of votes) if (!ds.length) votes.delete(h);
  if (votes.get(vh).length >= 2) {
    const st = [env.DB.prepare('DELETE FROM lp WHERE g=?1 AND hk=?2').bind(g, p.h), ...writeRows(env, [], [row19(null, g, 'z', p.en, p.vi, '', '', p.std, p.q, 2, now, '', '')])];
    await env.DB.batch(st); LP.delete(key); cntRow(add, 'z', 0);
    L.set(key, { id: 0, kind: 'z', en: p.en, vi: p.vi, q: p.q, n: 2, lk: 0 });
    /* the same label in 3 games or more ("Continue", "Back"): into the shared labels */
    if (!g.startsWith('zz ')) {
      const [a, b] = await env.DB.batch([
        env.DB.prepare("SELECT COUNT(DISTINCT g) c FROM l WHERE hk=?1 AND kind='z' AND g NOT LIKE 'zz %'").bind(p.h),
        env.DB.prepare("SELECT vi FROM l WHERE hk=?1 AND kind='z' AND g NOT LIKE 'zz %' GROUP BY vi ORDER BY COUNT(*) DESC LIMIT 1").bind(p.h),
      ]);
      const ng = (a.results[0] || {}).c || 0, cv = (b.results[0] || {}).vi;
      if (ng >= 3 && cv && !(await env.DB.prepare("SELECT 1 x FROM l INDEXED BY l_hk WHERE hk=?1 AND g=?2 AND kind='z'").bind(p.h, SHARED).first('x'))) {
        await env.DB.batch([...writeRows(env, [], [row19(null, SHARED, 'z', p.en, cv, '', '', 0, 2, ng, now, '', '')]), gmAdd(env, SHARED, 'Nhan chung', { n: 1 })]);
      }
    }
    return;
  }
  const dv = [...votes].map(([h, ds]) => h + ':' + ds.slice(-6).join(',')).join(';').slice(0, 250);
  await env.DB.prepare('UPDATE lp SET n=n+1, dv=?3 WHERE g=?1 AND hk=?2').bind(g, p.h, dv).run();
  LP.set(key, { ...pd, dv, n: (+pd.n || 1) + 1 });
}

/* ---------- the game lists of the app (were honggame.store /tm/games, /tm/aigames) ---------- */
const badName = n => !n || n.includes(' / ') || /\((chung|các phần|cac phan)/iu.test(n) || /^(kiểu chung|kieu chung|nhan chung)/iu.test(n);
export async function gamesList(env, which) {
  await ensureM(env);
  const sql = which === 'aigames'
    ? "SELECT g, gn name, ns n, s3 s FROM gm WHERE q3=0 AND ns>=30 AND hide=0 AND g NOT LIKE 'zz %' ORDER BY ns DESC LIMIT 300"
    : "SELECT g, gn name, ns n, s3 s FROM gm WHERE q3>0 AND hide=0 AND g NOT LIKE 'zz %' ORDER BY ns DESC LIMIT 400";
  return ((await env.DB.prepare(sql).all()).results || []).filter(r => !badName(r.name)).map(r => ({ g: r.g, name: r.name, n: r.n, s: r.s }));
}

/* ---------- the shop's tools (were honggame.store /tm/...; passed on by the website with the key) ---------- */
const G = b => gameOf(clean(b.game, 120));
/* the shop's lines: import (all locked, q 3) or import2 (lk 1: locked, lk 0: open q 2, translated with the game's settings) */
async function load(env, b, mode) {
  const gn = clean(b.game, 120), g = gameOf(gn), items = Array.isArray(b.items) ? b.items.slice(0, 1000) : null;
  if (g.length < 2 || !items) return [400, { ok: false, err: 'bad request' }];
  const now = nowT(), P = new Map();
  for (const it of items) {
    if (!it || typeof it !== 'object') continue;
    const en = clean(it.en, 500), vi = clean(it.vi, 800), nm = trKey(en);
    if (Array.from(nm).length < 2 || vi === '') continue;
    const kind = mode === 'import' && it.kind === 'z' ? 'z' : 's', q = mode === 'import' ? 3 : it.lk ? 3 : 2;
    const k = hk(kind, nm) + '|' + kind, o = P.get(k);
    /* speaker, gender, expression when the file has them (tm/d1/import, 19/12/2026) */
    const ex = f => it[f] != null && it[f] !== '' ? clean(it[f], f === 'who' ? 60 : f === 'gd' ? 8 : 40) : null;
    P.set(k, { en, vi, kind, q, h: hk(kind, nm), n: o ? o.n + 1 : 1, q0: o ? Math.max(o.q0, q) : q, who: ex('who'), gd: ex('gd'), emo: ex('emo') });
  }
  const hs = JSON.stringify([...new Set([...P.values()].map(p => p.h))]);
  const [rl, rp] = await env.DB.batch([
    env.DB.prepare('SELECT id,kind,en,vi,who,gd,std,lk,q,n,t,dv,emo,hk FROM l INDEXED BY l_hk WHERE hk IN (SELECT value FROM json_each(?1)) AND g=?2').bind(hs, g),
    env.DB.prepare('SELECT hk,kind FROM lp WHERE g=?2 AND hk IN (SELECT value FROM json_each(?1))').bind(hs, g),
  ]);
  const L = new Map((rl.results || []).map(r => [Number(r.hk) + '|' + r.kind, r])), lpDel = (rp.results || []).filter(r => P.has(Number(r.hk) + '|' + r.kind)).map(r => Number(r.hk));
  const upd = [], ins = [], c = cnt(); let saved = 0, lk = 0;
  for (const [k, p] of P) {
    const r = L.get(k), q = p.q0;
    if (r) {
      const rq = qOf(r), nq = Math.max(rq, q), take = mode === 'import' || q >= rq;
      upd.push(row19(r.id, g, p.kind, take ? p.en : r.en, take ? p.vi : r.vi, p.who ?? r.who, p.gd ?? r.gd, 1, nq, (+r.n || 1) + p.n, r.t || now, '', p.emo ?? r.emo));
      if (rq < 3 && nq >= 3) { c.q3++; if (p.kind === 's') c.s3++; }
    } else { ins.push(row19(null, g, p.kind, p.en, p.vi, p.who || '', p.gd || '', 1, q, p.n, now, '', p.emo || '')); cntRow(c, p.kind, q >= 3); }
    saved += p.n; if (q >= 3) lk += p.n;
  }
  const st = writeRows(env, upd, ins);
  if (lpDel.length) st.push(env.DB.prepare('DELETE FROM lp WHERE g=?1 AND hk IN (SELECT value FROM json_each(?2))').bind(g, JSON.stringify(lpDel)));
  st.push(gmAdd(env, g, gn, c));
  await env.DB.batch(st);
  return [200, mode === 'import' ? { ok: true, saved } : { ok: true, game: g, saved, locked: lk, fail: 0, err: '' }];
}
/* who (speaker) / who2 (speaker, gender, expression) of lines already in the store; nothing else changes */
async function setWho(env, b, two) {
  const g = G(b), items = Array.isArray(b.items) ? b.items.slice(0, 1000) : null;
  if (g.length < 2 || !items) return [400, { ok: false, err: 'bad request' }];
  const W = new Map();
  for (const it of items) {
    if (!it || typeof it !== 'object') continue;
    const nm = trKey(clean(it.en, 500)); if (Array.from(nm).length < 2) continue;
    const who = clean(it.who, 60), gd = two && ['nam', 'nu', 'nam/nu'].includes(it.gd) ? it.gd : '', emo = two ? clean(it.emo, 40) : '';
    if (!two && who === '') continue;
    W.set(hk('s', nm), { who, gd, emo });
  }
  const rs = (await env.DB.prepare("SELECT id,hk,who,gd,emo FROM l INDEXED BY l_hk WHERE hk IN (SELECT value FROM json_each(?1)) AND g=?2 AND kind='s'").bind(JSON.stringify([...W.keys()]), g).all()).results || [];
  const have = new Set(), up = [];
  for (const r of rs) {
    const w = W.get(Number(r.hk)); if (!w) continue; have.add(Number(r.hk));
    const nw = { who: w.who || r.who || '', gd: w.gd || r.gd || '', emo: w.emo || r.emo || '' };
    if (!two) nw.who = w.who;
    if (nw.who !== (r.who || '') || nw.gd !== (r.gd || '') || nw.emo !== (r.emo || '')) up.push([r.id, nw.who, nw.gd, nw.emo]);
  }
  /* one statement per line, by id (an UPDATE ... FROM json_each made D1 go through the whole table: "D1 DB is overloaded") */
  for (let i = 0; i < up.length; i += 250) await env.DB.batch(up.slice(i, i + 250).map(x => env.DB.prepare('UPDATE l SET who=?2, gd=?3, emo=?4 WHERE id=?1').bind(...x)));
  const set = up.length, miss = [...W.keys()].filter(h => !have.has(h)).length;
  return [200, { ok: true, game: g, set, same: W.size - miss - set, missing: miss, err: '' }];
}
/* rows of l going away: what they were, for the counts (RETURNING) */
async function delRows(env, g, where, binds, lim = 20000) {
  const r = await env.DB.prepare(`DELETE FROM l WHERE id IN (SELECT id FROM l WHERE g=?1 ${where} ORDER BY id LIMIT ${lim}) RETURNING kind, lk`).bind(g, ...binds).all();
  const c = cnt(); (r.results || []).forEach(x => cntRow(c, x.kind, x.lk, -1));
  if (c.n) await gmAdd(env, g, '', c).run();
  return -c.n;
}
const BCOLS = 'id,g,kind,en,vi,who,gd,std,q,n,t,dv,emo';
/* copy a game's rows into the backup bt (in pages, within the time given) */
async function backup(env, g, bt, where, binds, why, ms = 20000) {
  const t0 = Date.now(), now = nowT(); let n = 0, after = 0, more = true;
  while (Date.now() - t0 < ms) {
    const r = await env.DB.prepare(`INSERT OR IGNORE INTO lb(bt,${BCOLS},why,bdt) SELECT ?1,${BCOLS},?2,?3 FROM l WHERE g=?4 AND id>?5 ${where} ORDER BY id LIMIT 20000 RETURNING id`).bind(bt, why, now, g, after, ...binds).all();
    const ids = (r.results || []).map(x => x.id); n += ids.length;
    if (ids.length < 20000) { more = false; break; }
    after = Math.max(...ids);
  }
  return { n, more };
}
const H = {
  'tm/import': (env, b) => load(env, b, 'import'),
  'tm/import2': (env, b) => load(env, b, 'import2'),
  /* the other way the shop loaded locked lines on 19/12/2026 (wp/kho-dich-chung-d1.php): the same, here */
  'tm/d1/import': async (env, b) => {
    const [st, o] = await load(env, { game: b.game, items: (Array.isArray(b.items) ? b.items : []).map(x => x && typeof x === 'object' ? { ...x, lk: 1 } : x) }, 'import2');
    return [st, { ok: o.ok, game: o.game, set: o.saved, added: o.saved, mysql_deleted: 0 }];
  },
  'tm/d1/who': (env, b) => setWho(env, b, true),
  'tm/d1/purge': async (env, b) => {
    const g = G(b); if (g.length < 2) return [400, { err: 'thieu ten game' }];
    let del = 0; for (let i = 0; i < 25; i++) { const d = await delRows(env, g, "AND kind='s' AND lk=1", []); del += d; if (d < 20000) break; }
    return [200, { ok: true, game: g, deleted: del }];
  },
  'tm/who': (env, b) => setWho(env, b, false),
  'tm/who2': (env, b) => setWho(env, b, true),
  'tm/count2': async (env, b) => {
    const g = G(b), r = await env.DB.prepare('SELECT COUNT(*) n, IFNULL(SUM(lk=1),0) lk, IFNULL(SUM(lk=0),0) mo FROM l WHERE g=?1').bind(g).first();
    return [200, { game: g, name: await env.DB.prepare('SELECT gn FROM gm WHERE g=?1').bind(g).first('gn'), n: r.n, locked: r.lk, open: r.mo }];
  },
  'tm/markall': async (env, b) => {
    const g = gameOf(b.game), std = String(b.std) === '0' ? 0 : 1; if (!g) return [400, { err: 'thieu ten game' }];
    const r = await env.DB.prepare("UPDATE l SET std=?2 WHERE id IN (SELECT id FROM l WHERE g=?1 AND kind='s' AND IFNULL(q, 2)<=2 AND lk=0 AND std<>?2 LIMIT 50000)").bind(g, std).run();
    return [200, { ok: true, game: g, std, updated: r.meta.changes || 0, more: (r.meta.changes || 0) === 50000 ? 1 : 0, now: await env.DB.prepare("SELECT COUNT(*) n FROM l WHERE g=?1 AND kind='s' AND std=1").bind(g).first('n') }];
  },
  'tm/games': async env => [200, await gamesList(env, 'games')],
  'tm/aigames': async env => [200, await gamesList(env, 'aigames')],
  'tm/games-all': async env => [200, ((await env.DB.prepare('SELECT g, gn, n, q3 shop FROM gm WHERE n>0 ORDER BY n DESC').all()).results || [])],
  'tm/hide': async (env, b) => {
    const g = String(b.g || ''); if (g.length > 1) await env.DB.prepare('INSERT INTO gm(g,gn,hide) VALUES(?1,\'\',?2) ON CONFLICT(g) DO UPDATE SET hide=excluded.hide').bind(g, b.on ? 1 : 0).run();
    return [200, { ok: true, hide: ((await env.DB.prepare('SELECT g FROM gm WHERE hide=1').all()).results || []).map(x => x.g) }];
  },
  /* a game's other name: same key (only the name shown), or its lines moved to the new key (lines the new key has stay) */
  'tm/rename': async (env, b) => {
    const from = String(b.from || ''), gn = clean(b.name, 120), to = gameOf(gn);
    if (from.length < 2 || to.length < 2) return [400, { err: 'bad request' }];
    const total = await env.DB.prepare('SELECT COUNT(*) n FROM l WHERE g=?1').bind(from).first('n');
    if (to === from) {
      if (b.dry) return [200, { ok: true, mode: 'name', to, rows: total }];
      await env.DB.prepare('INSERT INTO gm(g,gn) VALUES(?1,?2) ON CONFLICT(g) DO UPDATE SET gn=excluded.gn').bind(to, gn).run();
      return [200, { ok: true, mode: 'name', to, updated: total, left: 0 }];
    }
    if (b.dry) return [200, { ok: true, mode: 'move', to, rows: total, target_rows: await env.DB.prepare('SELECT COUNT(*) n FROM l WHERE g=?1').bind(to).first('n') }];
    const mv = await env.DB.prepare('UPDATE l SET g=?2 WHERE id IN (SELECT id FROM l WHERE g=?1 ORDER BY id LIMIT 5000) AND NOT EXISTS (SELECT 1 FROM l x INDEXED BY l_hk WHERE x.g=?2 AND x.hk=l.hk AND x.kind=l.kind)').bind(from, to).run();
    const moved = mv.meta.changes || 0;
    const kept = moved < 5000 ? await delRows(env, from, 'AND EXISTS (SELECT 1 FROM l x INDEXED BY l_hk WHERE x.g=?2 AND x.hk=l.hk AND x.kind=l.kind)', [to], 5000) : 0;
    await env.DB.batch([gmCount(env, from), gmCount(env, to), env.DB.prepare('UPDATE gm SET gn=?2 WHERE g=?1').bind(to, gn)]);
    return [200, { ok: true, mode: 'move', to, moved, kept_existing: kept, left: await env.DB.prepare('SELECT COUNT(*) n FROM l WHERE g=?1').bind(from).first('n') }];
  },
  'tm/admin-stat': async (env, b) => {
    const g = G(b);
    const [kq, lp, mo, wh, dv] = await env.DB.batch([
      env.DB.prepare('SELECT kind, IFNULL(q, CASE WHEN lk=1 THEN 3 ELSE 2 END) q, 1 ok, COUNT(*) c, SUM(IFNULL(n,1)) hits FROM l WHERE g=?1 GROUP BY 1, 2 ORDER BY c DESC').bind(g),
      env.DB.prepare('SELECT kind, q, 0 ok, COUNT(*) c, SUM(n) hits FROM lp WHERE g=?1 GROUP BY 1, 2').bind(g),
      env.DB.prepare('SELECT substr(t,1,10) d, SUM(lk=1) lk, SUM(lk=0) mo FROM l WHERE g=?1 GROUP BY d ORDER BY d').bind(g),
      env.DB.prepare('SELECT who, COUNT(*) c FROM l WHERE g=?1 AND lk=0 GROUP BY who ORDER BY c DESC LIMIT 30').bind(g),
      env.DB.prepare("SELECT COUNT(DISTINCT dv) c FROM l WHERE g=?1 AND lk=0").bind(g),
    ]);
    return [200, { game: g, kind_q: [...kq.results, ...lp.results], month: mo.results, who: wh.results, dev: dv.results[0].c }];
  },
  'tm/admin-rows': async (env, b) => {
    const g = G(b), after = Math.max(0, +b.after || 0), n = Math.min(20000, Math.max(1, +b.n || 10000));
    const rs = (await env.DB.prepare(`SELECT id,kind,en,vi,who,gd,IFNULL(q, CASE WHEN lk=1 THEN 3 ELSE 2 END) q,std,IFNULL(n,1) n,t,1 ok FROM l WHERE g=?1 AND id>?2${String(b.open) === '1' ? ' AND lk=0' : ''} ORDER BY id LIMIT ?3`).bind(g, after, n).raw()) || [];
    return [200, { rows: rs, last: rs.length ? rs[rs.length - 1][0] : after, more: rs.length === n }];
  },
  /* backup of a game's rows before deleting them (bak_<date>_<time>; ?table= and ?after to carry on) */
  'tm/admin-backup': async (env, b) => {
    const g = G(b); if (g.length < 2) return [400, { err: 'thieu ten game' }];
    const bt = /^bak_\d{8}_\d{6}$/.test(String(b.table || '')) ? String(b.table) : 'bak_' + nowT().replace(/[-:]/g, '').replace(' ', '_');
    const r = await backup(env, g, bt, '', [], '');
    return [200, { ok: true, table: bt, backed_up: await env.DB.prepare('SELECT COUNT(*) n FROM lb WHERE bt=?1 AND g=?2').bind(bt, g).first('n'), more: r.more ? 1 : 0, in_kho: await env.DB.prepare('SELECT COUNT(*) n FROM l WHERE g=?1').bind(g).first('n') }];
  },
  'tm/admin-delete': async (env, b) => {
    const g = G(b), bt = String(b.bak || '').replace(/^.*?(bak_\d{8}_\d{6})$/, '$1');
    if (g.length < 2 || !/^bak_\d{8}_\d{6}$/.test(bt)) return [400, { err: 'thieu ten game / bang sao luu' }];
    const have = await env.DB.prepare('SELECT COUNT(*) n FROM lb WHERE bt=?1 AND g=?2').bind(bt, g).first('n');
    if (have < 1) return [500, { err: 'bang sao luu khong co cau nao cua game nay, khong xoa' }];
    const del = await delRows(env, g, '', []);
    return [200, { ok: true, deleted: del, left: await env.DB.prepare('SELECT COUNT(*) n FROM l WHERE g=?1').bind(g).first('n'), in_backup: have }];
  },
  'tm/admin-dropbak': async (env, b) => {
    const bt = String(b.bak || '').replace(/^.*?(bak_\d{8}_\d{6})$/, '$1'); if (!/^bak_\d{8}_\d{6}$/.test(bt)) return [400, { err: 'ten bang khong hop le' }];
    const r = await env.DB.prepare('DELETE FROM lb WHERE bt=?1 AND id IN (SELECT id FROM lb WHERE bt=?1 LIMIT 50000)').bind(bt).run();
    const left = await env.DB.prepare('SELECT COUNT(*) n FROM lb WHERE bt=?1').bind(bt).first('n');
    return [200, { ok: true, dropped: bt, deleted: r.meta.changes || 0, exists: left > 0 }];
  },
  /* a game's open lines (or all with all=1) away, kept in the backup "purge" first; tm/restore puts them back */
  'tm/purge': async (env, b) => {
    const g = gameOf(b.game), all = String(b.all) === '1'; if (g.length < 2) return [400, { err: 'thieu ten game' }];
    const w = all ? '' : 'AND lk=0', bk = await backup(env, g, 'purge', w, [], '', 15000);
    const del = bk.more ? 0 : await delRows(env, g, w, [], 50000);
    return [200, { ok: true, game: g, backed_up: bk.n, deleted: del, more: bk.more || del === 50000 ? 1 : 0, left: await env.DB.prepare('SELECT COUNT(*) n FROM l WHERE g=?1').bind(g).first('n') }];
  },
  'tm/restore': async (env, b) => {
    const g = gameOf(b.game); if (g.length < 2) return [400, { err: 'thieu ten game' }];
    const inb = await env.DB.prepare("SELECT COUNT(*) n FROM lb WHERE bt='purge' AND g=?1").bind(g).first('n');
    if (!inb) return [404, { err: 'khong co ban sao luu' }];
    const rows = (await env.DB.prepare(`SELECT ${BCOLS} FROM lb WHERE bt='purge' AND g=?1 AND NOT EXISTS (SELECT 1 FROM l x WHERE x.id=lb.id) ORDER BY id LIMIT 20000`).bind(g).all()).results || [];
    const ex = new Set(((await env.DB.prepare('SELECT hk, kind FROM l INDEXED BY l_hk WHERE g=?1 AND hk IN (SELECT value FROM json_each(?2))').bind(g, JSON.stringify(rows.map(r => hk(r.kind, trKey(r.en))))).all()).results || []).map(r => Number(r.hk) + '|' + r.kind));
    const put = rows.filter(r => !ex.has(hk(r.kind, trKey(r.en)) + '|' + r.kind)).map(r => row19(r.id, g, r.kind, r.en, r.vi, r.who, r.gd, r.std, r.q, r.n, r.t, r.dv, r.emo));
    if (put.length) await env.DB.batch(writeRows(env, put, []));
    await gmCount(env, g).run();
    return [200, { ok: true, game: g, in_backup: inb, restored: put.length, more: rows.length === 20000 ? 1 : 0, now: await env.DB.prepare('SELECT COUNT(*) n FROM l WHERE g=?1').bind(g).first('n') }];
  },
  /* open lines (q<3) with these English lines away (never the shop's own) */
  'tm/purge-old': async (env, b) => {
    const g = gameOf(b.game), items = Array.isArray(b.items) ? b.items.slice(0, 3000) : null;
    if (g.length < 2 || !items) return [400, { err: 'bad request' }];
    const ks = items.filter(it => it && Array.from(trKey(it.en)).length >= 2).map(it => hk(it.kind === 'z' ? 'z' : 's', trKey(it.en)));
    const found = await env.DB.prepare('SELECT COUNT(*) n FROM l INDEXED BY l_hk WHERE g=?1 AND lk=0 AND hk IN (SELECT value FROM json_each(?2))').bind(g, JSON.stringify(ks)).first('n');
    const del = b.really ? await delRows(env, g, 'AND lk=0 AND hk IN (SELECT value FROM json_each(?2))', [JSON.stringify(ks)], 5000) : 0;
    return [200, { ok: true, sent: ks.length, found, deleted: del }];
  },
  /* open lines of this game that the shop locked in another game (read only) */
  'tm/cross-dry': async (env, b) => {
    const g = gameOf(b.game); if (g.length < 2) return [400, { err: 'thieu ten game' }];
    const after = Math.max(0, +b.after || 0), n = Math.min(3000, Math.max(1, +b.n || 1500));
    const rs = (await env.DB.prepare("SELECT id,en,vi,q,n,t,hk FROM l WHERE g=?1 AND kind='s' AND lk=0 AND id>?2 ORDER BY id LIMIT ?3").bind(g, after, n).all()).results || [];
    const long = rs.filter(r => Array.from(trKey(r.en)).length >= 20);
    const og = new Map(((await env.DB.prepare("SELECT hk, MIN(g) g FROM l WHERE hk IN (SELECT value FROM json_each(?1)) AND kind='s' AND lk=1 AND g<>?2 GROUP BY hk").bind(JSON.stringify(long.map(r => Number(r.hk))), g).all()).results || []).map(r => [Number(r.hk), r.g]));
    const hits = long.filter(r => og.has(Number(r.hk))).map(r => ({ id: r.id, en: r.en, vi: r.vi, other: og.get(Number(r.hk)), n: r.n, t: r.t }));
    return [200, { game: g, checked: rs.length, last: rs.length ? rs[rs.length - 1].id : after, more: rs.length === n, hits, blocked_since: +(await env.DB.prepare("SELECT v FROM meta WHERE k='xdrop'").first('v')) || 0 }];
  },
  'tm/clean': (env, b) => cleanGame(env, b),
  'tm/clean-undo': async (env, b) => {
    const g = String(b.g || '');
    const rows = (await env.DB.prepare(`SELECT ${BCOLS} FROM lb WHERE bt='trash' AND g=?1 ORDER BY id LIMIT 20000`).bind(g).all()).results || [];
    const ex = new Set(((await env.DB.prepare('SELECT id FROM l WHERE id IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(rows.map(r => r.id))).all()).results || []).map(r => r.id));
    const put = rows.filter(r => !ex.has(r.id)).map(r => row19(r.id, g, r.kind, r.en, r.vi, r.who, r.gd, r.std, r.q, r.n, r.t, r.dv, r.emo));
    if (put.length) await env.DB.batch(writeRows(env, put, []));
    await env.DB.batch([env.DB.prepare("DELETE FROM lb WHERE bt='trash' AND g=?1 AND id IN (SELECT value FROM json_each(?2))").bind(g, JSON.stringify(rows.map(r => r.id))), gmCount(env, g)]);
    return [200, { ok: true, restored: put.length, more: rows.length === 20000 ? 1 : 0 }];
  },
  /* each line of a game's script (tl) */
  'tm/lines': async (env, b) => {
    const gn = String(b.game || '').trim().slice(0, 120), g = gameOf(gn), items = Array.isArray(b.items) ? b.items.slice(0, 1000) : null;
    if (g.length < 2 || !items) return [400, { err: 'bad request' }];
    let del = 0; if (b.purge) { for (;;) { const r = await env.DB.prepare('DELETE FROM tl WHERE g=?1 AND rowid IN (SELECT rowid FROM tl WHERE g=?1 LIMIT 20000)').bind(g).run().catch(() => null); const c = r ? r.meta.changes || 0 : 0; del += c; if (c < 20000) break; } }
    const S = (v, n) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '').replace(/\0/g, '').trim().slice(0, n), now = nowT();
    const rows = items.filter(it => it && typeof it === 'object').map(it => [S(it.lid, 40).replace(/[^0-9A-Za-z_.:-]/g, ''), Math.max(0, +it.v || 0), S(it.sc, 120), Math.max(0, +it.ord || 0), S(it.en, 2000), S(it.vi, 2000), S(it.who, 60), ['nam', 'nu'].includes(S(it.gd, 10)) ? S(it.gd, 10) : '', S(it.emo, 40), Math.max(0, Math.min(3, +it.gs || 0))]).filter(r => r[0] && r[4]);
    /* 28/12/2026: with the sentence's key (hk, tl.js) once the store has that column */
    const H = await tlHasHk(env); if (H) rows.forEach(r => r.push(hk('s', trKey(r[4]))));
    for (let i = 0; i < rows.length; i += 300) await env.DB.prepare(H
      ? "INSERT INTO tl(g,gn,lid,v,sc,ord,en,vi,who,gd,emo,gs,t,hk) SELECT ?1,?2,value->>0,value->>1,value->>2,value->>3,value->>4,value->>5,value->>6,value->>7,value->>8,value->>9,?3,value->>10 FROM json_each(?4) WHERE true ON CONFLICT(g,lid,v) DO UPDATE SET gn=excluded.gn, sc=excluded.sc, ord=excluded.ord, en=excluded.en, vi=excluded.vi, who=excluded.who, gd=excluded.gd, emo=excluded.emo, gs=excluded.gs, t=excluded.t, hk=excluded.hk"
      : "INSERT INTO tl(g,gn,lid,v,sc,ord,en,vi,who,gd,emo,gs,t) SELECT ?1,?2,value->>0,value->>1,value->>2,value->>3,value->>4,value->>5,value->>6,value->>7,value->>8,value->>9,?3 FROM json_each(?4) WHERE true ON CONFLICT(g,lid,v) DO UPDATE SET gn=excluded.gn, sc=excluded.sc, ord=excluded.ord, en=excluded.en, vi=excluded.vi, who=excluded.who, gd=excluded.gd, emo=excluded.emo, gs=excluded.gs, t=excluded.t").bind(g, gn, now, JSON.stringify(rows.slice(i, i + 300))).run();
    return [200, { ok: true, game: g, saved: rows.length, fail: 0, deleted: del, err: '' }];
  },
  'tm/lines-count': async (env, b) => {
    const g = gameOf(b.game), r = await env.DB.prepare("SELECT COUNT(*) n, IFNULL(SUM(who<>''),0) who, IFNULL(SUM(gs&1),0) who_doan, IFNULL(SUM(gd<>''),0) gd, IFNULL(SUM(emo<>''),0) emo, IFNULL(SUM((gs&2)>0),0) emo_doan, MAX(gn) gn FROM tl WHERE g=?1").bind(g).first();
    return [200, { game: g, name: r.gn, n: r.n, who: r.who, who_doan: r.who_doan, gd: r.gd, emo: r.emo, emo_doan: r.emo_doan }];
  },
  'tm/lines-rows': async (env, b) => {
    const g = gameOf(b.game), after = b.after === undefined || b.after === null || b.after === '' ? -1 : +b.after, lim = Math.max(1, Math.min(2000, +b.limit || 500));
    const rows = (await env.DB.prepare('SELECT ord,lid,v,sc,who,gd,emo,gs,en,vi FROM tl WHERE g=?1 AND ord>?2 ORDER BY ord,v LIMIT ?3').bind(g, after, lim).all()).results || [];
    return [200, { rows, more: rows.length === lim ? 1 : 0 }];
  },
  /* the shop's pages: proposals for locked lines, and lines that were replaced */
  'kho/prop': async (env, b) => {
    const [r, n] = await env.DB.batch([env.DB.prepare('SELECT id,g,en,vi_old,vi_new,n,t FROM prop ORDER BY n DESC, id DESC LIMIT 200'), env.DB.prepare('SELECT COUNT(*) n FROM prop')]);
    return [200, { rows: r.results, all: n.results[0].n }];
  },
  'kho/prop-act': async (env, b) => {
    const p = await env.DB.prepare('SELECT * FROM prop WHERE id=?1').bind(+b.id || 0).first();
    if (!p) return [200, { ok: false, msg: 'Không tìm thấy đề xuất này.' }];
    if (b.act === 'ok') {
      const vi = b.vi != null ? clean(b.vi, 800) : p.vi_new;
      const st = [env.DB.prepare('DELETE FROM prop WHERE g=?1 AND hk=?2').bind(p.g, p.hk)];
      if (vi !== '') st.unshift(env.DB.prepare('UPDATE l INDEXED BY l_hk SET vi=?3, std=1 WHERE g=?1 AND hk=?2 AND kind=?4').bind(p.g, p.hk, vi, p.kind || 's'));
      await env.DB.batch(st); return [200, { ok: true, msg: 'Đã duyệt.' }];
    }
    await env.DB.prepare('DELETE FROM prop WHERE id=?1').bind(p.id).run();
    return [200, { ok: true, msg: 'Đã bỏ đề xuất.' }];
  },
  'kho/hist': async env => [200, { rows: ((await env.DB.prepare('SELECT id,g,en,vi_old,vi_new,who,net,why,t FROM hist ORDER BY id DESC LIMIT 200').all()).results || []) }],
  'kho/hist-restore': async (env, b) => {
    const h = await env.DB.prepare('SELECT * FROM hist WHERE id=?1').bind(+b.id || 0).first();
    if (!h) return [200, { ok: false, msg: 'Không tìm thấy lần thay này.' }];
    const cur = await env.DB.prepare('SELECT id,q,lk,vi FROM l INDEXED BY l_hk WHERE g=?1 AND hk=?2 AND kind=?3').bind(h.g, h.hk, h.kind || 's').first();
    if (!cur) return [200, { ok: false, msg: 'Câu này không còn trong kho.' }];
    if (qOf(cur) >= 3) return [200, { ok: false, msg: 'Câu này shop đã khóa, không khôi phục bản cũ.' }];
    if (cur.vi === h.vi_old) return [200, { ok: false, msg: 'Câu đang dùng đúng bản cũ rồi.' }];
    await env.DB.batch([env.DB.prepare('UPDATE l SET vi=?2 WHERE id=?1').bind(cur.id, h.vi_old), histAdd(env, h.g, h.hk, h.kind, h.en, cur.vi, h.vi_old, 'shop', 'restore', nowT(), '')]);
    return [200, { ok: true, msg: 'Đã khôi phục câu cũ.' }];
  },
  /* the games' counts made again, one game at a time (a whole-table GROUP BY is too heavy for D1): {after: last game done} */
  'kho/gm': async (env, b) => {
    const t0 = Date.now(); let after = String(b.after || ''), done = 0;
    const gs = ((await env.DB.prepare('SELECT DISTINCT g FROM l WHERE g>?1 ORDER BY g LIMIT 400').bind(after).all()).results || []).map(r => r.g);
    for (const g of gs) { if (Date.now() - t0 > 20000) break; await gmCount(env, g).run(); after = g; done++; }
    const more = done < gs.length || gs.length === 400;
    if (!more) await env.DB.prepare('UPDATE gm SET n=0, ns=0, s3=0, q3=0 WHERE n>0 AND NOT EXISTS (SELECT 1 FROM l WHERE l.g=gm.g)').run();
    return [200, { ok: true, done, after, more: more ? 1 : 0 }];
  },
  /* 20/12/2026: lines here per range of 100,000 numbers (l by id, and the labels waiting for a 2nd machine by the
     website's number), to compare with the website's old table before it is deleted. {from, to}: the ranges asked */
  'kho/idcount': async (env, b) => {
    /* 20/12/2026, the second check: per range the lengths of English / Vietnamese and the locked lines; a game's lines
       copied from the website (numbers under 100,000,000); some lines by number, every column */
    /* 20/12/2026 (shop: "kiểm tra vip hôm nay chơi những game nào mà dùng khá nhiều câu dịch"): the lines that came
       in since a time (stored here since the move: numbers from 100,000,000), per game, machine translation (q 1) or AI (q 2) */
    /* 20/12/2026 (shop: "đo lại tiếp"): how many lines each machine / network got from the kho today (the daily caps: a
       machine over 20,000 gets no lines ahead, over 40,000 nothing; a network over 150,000 / 300,000 the same). Masked:
       the kind and the last 4 characters only */
    if (b.misssamp != null) return [200, { rows: ((await env.DB.prepare('SELECT en, why, n, t FROM msamp WHERE day=?1 AND g=?2 ORDER BY t DESC LIMIT ?3').bind(String(b.misssamp).slice(0, 10), gameOf(String(b.g || '')), Math.min(5000, +b.n || 2000)).all()).results || []) }];
    if (b.missstat != null) return [200, { rows: ((await env.DB.prepare('SELECT g, why, n, ex FROM mstat WHERE day=?1 ORDER BY n DESC LIMIT 60').bind(String(b.missstat).slice(0, 10)).all()).results || []) }];
    /* 23/12/2026 (shop: "LÀM 5, 1"): the calls per route and kind of caller of a day (index.js, RT): [name, count] */
    if (b.routestat != null) { const day = String(b.routestat).slice(0, 10); if (!/^\d{4}-\d\d-\d\d$/.test(day)) return [400, { err: 'day' }];
      const rs = (await env.DB.prepare("SELECT d, n FROM u WHERE d >= ?1 AND d < ?2 ORDER BY n DESC LIMIT 600").bind(day + '|r|', day + '|r}').all()).results || [];
      return [200, { day, rows: rs.map(r => [String(r.d).slice(13), r.n]) }]; }
    if (b.usestat != null) { const day = String(b.usestat).slice(0, 10); const rs = (await env.DB.prepare("SELECT d, n FROM u WHERE d LIKE ?1 AND SUBSTR(d,12,1)<>'r' ORDER BY n DESC LIMIT 40").bind(day + '|%').all()).results || [];
      const all = (await env.DB.prepare("SELECT SUBSTR(d,12,1) k, COUNT(*) c, SUM(n>20000) o1, SUM(n>40000) o2, SUM(n>150000) i1, SUM(n>300000) i2, MAX(n) mx FROM u WHERE d LIKE ?1 AND SUBSTR(d,12,1)<>'r' GROUP BY k").bind(day + '|%').all()).results || [];
      return [200, { top: rs.map(r => [String(r.d).slice(11, 12), String(r.d).slice(-4), r.n]), all }]; }
    if (b.newstat != null) return [200, { rows: ((await env.DB.prepare("SELECT g, kind, IFNULL(q,2) q, COUNT(*) n FROM l WHERE id>=100000000 AND t>=?1 GROUP BY g, kind, q ORDER BY n DESC").bind(String(b.newstat)).all()).results || []), pend: ((await env.DB.prepare("SELECT g, COUNT(*) n FROM lp WHERE wid IS NULL AND t>=?1 GROUP BY g ORDER BY n DESC LIMIT 30").bind(String(b.newstat)).all()).results || []) }];
    if (b.sums != null) { const k = +b.sums || 0; const r = await env.DB.prepare('SELECT COUNT(*) n, SUM(length(en)) le, SUM(length(vi)) lv, SUM(lk) lk FROM l WHERE id>=?1 AND id<?2').bind(k * 100000, (k + 1) * 100000).first(); return [200, { b: k, n: r.n, le: r.le || 0, lv: r.lv || 0, lk: r.lk || 0 }]; }
    if (b.game != null) return [200, { g: String(b.game), n: await env.DB.prepare('SELECT COUNT(*) n FROM l WHERE g=?1 AND id<100000000').bind(String(b.game)).first('n') }];
    if (Array.isArray(b.ids)) return [200, { rows: ((await env.DB.prepare('SELECT id,g,kind,en,vi,who,gd,std,lk,t FROM l WHERE id IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(b.ids.slice(0, 3000).map(Number))).raw()) || []) }];
    if (b.pend != null) { const k = +b.pend || 0; return [200, { wids: ((await env.DB.prepare('SELECT wid, g, hk FROM lp WHERE wid>=?1 AND wid<?2').bind(k * 100000, (k + 1) * 100000).all()).results || []).map(r => [r.wid, r.g, Number(r.hk)]) }]; }
    const t0 = Date.now(), out = [], from = Math.max(0, +b.from || 0), to = Math.min(2000, +b.to || 0);
    for (let k = from; k <= to; k++) {
      if (Date.now() - t0 > 20000) break;
      const [l, p] = await env.DB.batch([env.DB.prepare('SELECT COUNT(*) n FROM l WHERE id>=?1 AND id<?2').bind(k * 100000, (k + 1) * 100000), env.DB.prepare('SELECT COUNT(*) n FROM lp WHERE wid>=?1 AND wid<?2').bind(k * 100000, (k + 1) * 100000)]);
      out.push([k, l.results[0].n, p.results[0].n]);
    }
    return [200, { rows: out, next: out.length ? out[out.length - 1][0] + 1 : from }];
  },
  /* copy the website's store again with every column (before the move; the lines only here stay) */
  'kho/recopy': async env => {
    if ((await env.DB.prepare("SELECT v FROM meta WHERE k='master'").first('v')) === '1') return [403, { err: 'kho da chuyen han, khong chep lai' }];
    await env.DB.batch([env.DB.prepare("DELETE FROM meta WHERE k IN ('rowid','pause')"), env.DB.prepare("INSERT INTO meta(k,v) VALUES('phase','full1') ON CONFLICT(k) DO UPDATE SET v='full1'")]);
    return [200, { ok: true }];
  },
  'kho/state': async env => {
    const m = {}; ((await env.DB.prepare("SELECT k,v FROM meta WHERE k IN ('master','nid','phase','chg','rowid','synced','err','pause','xdrop','masterAt')").all()).results || []).forEach(x => { m[x.k] = x.v; });
    const [n, lp, g, gm] = await env.DB.batch([env.DB.prepare('SELECT COUNT(*) n, MAX(id) mx FROM l'), env.DB.prepare('SELECT COUNT(*) n FROM lp'), env.DB.prepare('SELECT COUNT(*) n FROM gm WHERE n>0'), env.DB.prepare('SELECT g, gn, n, ns, s3, q3, hide FROM gm ORDER BY n DESC LIMIT 12')]);
    return [200, { meta: m, rows: n.results[0].n, maxid: n.results[0].mx, pending_labels: lp.results[0].n, games: g.results[0].n, top: gm.results, size: (n.meta || {}).size_after || null }];
  },
};
export const ADMIN = H;

/* ---------- cleaning a game's open lines (wp/kho-dich-chung-don-cau.php): rac, cu, gan; into the bin (trash, 14 days) ---------- */
const loose = s => s.replace(/0/g, 'o').replace(/[1i]/g, 'l');
async function cleanGame(env, b) {
  const g = String(b.g || ''), really = +b.really === 1, all = +b.all === 1;
  if (g.length < 1) return [400, { err: 'thieu g' }];
  const low = (await env.DB.prepare("SELECT id,en,vi,IFNULL(n,1) n FROM l WHERE g=?1 AND kind='s' AND lk=0").bind(g).all()).results || [];
  const out = { g, low: low.length, rac: 0, cu: 0, gan: 0, deleted: 0, ex: [] };
  if (!low.length) return [200, out];
  const lk = new Set(), pre = new Map(), suf = new Map(); let last = 0;
  for (;;) {
    const hi = (await env.DB.prepare("SELECT id,en FROM l WHERE g=?1 AND kind='s' AND lk=1 AND id>?2 ORDER BY id LIMIT 50000").bind(g, last).all()).results || [];
    for (const r of hi) {
      last = r.id; const nm = trKey(r.en), a = Array.from(nm); if (a.length < 4) continue;
      lk.add(loose(nm));
      if (a.length >= 20) { const p = a.slice(0, 12).join(''), s = a.slice(-12).join(''); (pre.get(p) || pre.set(p, []).get(p)).push(nm); (suf.get(s) || suf.set(s, []).get(s)).push(nm); }
    }
    if (hi.length < 50000) break;
  }
  const why = new Map(), best = new Map();
  for (const r of low) {
    const en = String(r.en || ''), vi = String(r.vi || ''), nm = trKey(en), nv = trKey(vi), a = Array.from(nm), L = a.length;
    const letters = (en.match(/\p{L}/gu) || []).length, len = Math.max(1, Array.from(en.replace(/\s+/gu, '')).length);
    const weird = (en.match(/[^\p{L}\p{N}\s.,!?'"\u2018\u2019\u201C\u201D\u2026:;\-()&/$%+#*]/gu) || []).length;
    const cut = /[,;:\u2013-]\s*$/u.test(en) || (/\p{Ll}\s*$/u.test(en) && en.trim().split(/\s+/u).length >= 5);
    let w = '';
    if (all || !letters || L <= 1 || nv === '') w = 'rac';
    else if (L >= 15 && nv === nm && (en.trim().match(/ /g) || []).length >= 2) w = 'rac';
    else if (len >= 6 && weird / len > 0.3) w = 'rac';
    else if (L >= 6 && lk.has(loose(nm))) w = 'cu';
    else if (L >= 12 && cut) { for (const c of [pre.get(a.slice(0, 12).join('')) || [], suf.get(a.slice(-12).join('')) || []]) { if (c.some(f => Array.from(f).length > L && f.includes(nm))) { w = 'cu'; break; } } }
    if (!w) {
      const lz = loose(nm);
      if (Array.from(lz).length >= 4) {
        const o = best.get(lz);
        if (o) { if (r.n > o[1]) { why.set(o[0], 'gan'); best.set(lz, [r.id, r.n]); } else w = 'gan'; } else best.set(lz, [r.id, r.n]);
      }
    }
    if (w) why.set(r.id, w);
  }
  const byId = new Map(low.map(r => [r.id, r]));
  for (const [id, w] of why) { out[w]++; if (out.ex.length < 40 && Math.random() < 0.3) out.ex.push([w, String(byId.get(id).en).slice(0, 70), String(byId.get(id).vi).slice(0, 50)]); }
  if (really && why.size) {
    const now = nowT();
    for (const w of ['rac', 'cu', 'gan']) {
      const ids = [...why].filter(([, x]) => x === w).map(([id]) => id);
      for (let i = 0; i < ids.length; i += 5000) {
        const c = JSON.stringify(ids.slice(i, i + 5000));
        await env.DB.prepare(`INSERT OR IGNORE INTO lb(bt,${BCOLS},why,bdt) SELECT 'trash',${BCOLS},?1,?2 FROM l WHERE id IN (SELECT value FROM json_each(?3)) AND lk=0`).bind(w, now, c).run();
        out.deleted += await delRows(env, g, 'AND lk=0 AND id IN (SELECT value FROM json_each(?2))', [c], 5000);
      }
    }
  }
  return [200, out];
}
