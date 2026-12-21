/* Hóng Sub: kho dịch chung — tìm câu kiểu mới (21/12/2026).
   Shop owner: "làm cái phương án dứt điểm này": GTA VI's store had the line, but the words read on screen were not
   exactly the store's words, so the line went to the AI. Measured on the 721 lines GTA VI players sent to the AI on
   21/12 (all of them checked against the 455,749 lines the shop locked): 46% were the shop's own line, read
   - with a letter or two wrong ("genna be comfortable", "We deliver witt Hotbox"),
   - in part only (the line still coming up, or covered: "aly notice her", "Goddamn rubb"),
   - with a speaker name stuck in front without its colon ("Lucia Hey there.", "Jasom Lost ya."),
   - or with menu words around it ("How can I help? SELL BISON", "Listen. C'mere. REPS 418").
   The store's old near match (3 words at the start, middle, end: anchors) misses most of these.

   Here each locked line of a game is cut into pairs of neighbouring words (fz: one row per pair and line; fzn: how many
   lines have that pair). A text read on screen is cut the same way; the lines that share its rarest pairs are scored
   letter by letter, and one is taken only when it is clearly the best:
     whole    the read text and the line are the same but for a few letters (84 of 100 or more; 90 under 14 letters);
     fragment the read text is a piece of the line (the line still coming up): 90 of 100, 14 letters or more;
     inside   the line is inside the read text, with other words around it (90 of 100, a line of 3 words or more and
              at least 30% of the text, or 5 words or more).
   On the 721 lines this found the right line for 46% of them, with about 1 wrong in 20 when checked by eye; a second
   line almost as near makes it give up. The whole store is never sent: only the line found.

   Which games: meta 'fzgames' (JSON list of gameOf names; by default GTA VI). The index is built in the background by
   the minute cron (fzBuild), a few thousand lines a run, and follows new locked lines by their number (meta fzlast|g).
   meta 'noai' (JSON {game: 's' | 'z' | 'sz'}): a game with a whole Việt hóa, where a text read on screen that the store
   does not know is not sent to the AI at once by the app (s: subtitles, z: other screen text): it is read again for a
   moment first, and goes to the AI only when it stays on screen still not found (shop: "chờ rồi mới gọi AI"). The lookup
   tells the app (na); lines the AI translated there are not stored for that game (master.js addLines). */
import { h53 } from './index.js';

export const FZ_SCHEMA = [
  'CREATE TABLE IF NOT EXISTS fz (g TEXT NOT NULL, s INTEGER NOT NULL, id INTEGER NOT NULL, PRIMARY KEY (g, s, id)) WITHOUT ROWID',
  'CREATE TABLE IF NOT EXISTS fzn (g TEXT NOT NULL, s INTEGER NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (g, s)) WITHOUT ROWID',
];
const FZ_DEFAULT = ['grand theft auto vi'];
const CAP_N = 4000;          // a pair of words more lines have than this says nothing of which line it is
const RARE = 8;              // the rarest pairs of a text asked
const CANDS = 25;            // lines scored for one text
const MAX_TARGETS = 8;       // texts (or lines of a text) searched in one question
export const FZ_MS = 150;    // the search never makes an answer later than this

let ensured = false;
export async function ensureFz(env) { if (ensured) return; await env.DB.batch(FZ_SCHEMA.map(s => env.DB.prepare(s))); ensured = true; }

/* ---------- the shop's settings, read at most once a minute ---------- */
let CONF = null, CONF_AT = 0;
async function conf(env) {
  if (CONF && Date.now() - CONF_AT < 60000) return CONF;
  CONF_AT = Date.now();
  const c = { games: new Set(FZ_DEFAULT), noai: {}, who: {} };
  try {
    const r = (await env.DB.prepare("SELECT k, v FROM meta WHERE k IN ('fzgames','noai') OR k LIKE 'fzwho|%'").all()).results || [];
    for (const x of r) {
      try {
        if (x.k === 'fzgames') { const a = JSON.parse(x.v); if (Array.isArray(a)) c.games = new Set(a.map(String)); }
        else if (x.k === 'noai') { const o = JSON.parse(x.v); if (o && typeof o === 'object') c.noai = o; }
        else c.who[x.k.slice(6)] = new Set(Object.keys(JSON.parse(x.v) || {}));
      } catch (e) {}
    }
  } catch (e) {}
  CONF = c; return c;
}
export function fzForget() { CONF = null; CONF_AT = 0; }
/* the kinds of text the app must not send to the AI in this game ('' when none) */
export async function naOf(env, g) { if (!g) return ''; const c = await conf(env); const v = c.noai[g]; return typeof v === 'string' ? v.replace(/[^sz]/g, '') : ''; }

/* ---------- words ---------- */
const CJK = /[\u2E80-\u9FFF\uAC00-\uD7AF\u3000-\u303F\uFF00-\uFFEF□■●•◆▲▼►◄]/g;
export function fnorm(s) {
  return String(s || '').replace(/~[^~]{0,40}~/g, ' ').replace(CJK, ' ').toLowerCase().replace(/[’‘`´]/g, "'")
    .replace(/[^\p{L}\p{N}']+/gu, ' ').replace(/(^|\s)'+|'+(?=\s|$)/g, '$1').replace(/\s+/g, ' ').trim();
}
export function shingles(t) {
  const w = t.split(' ').filter(Boolean), out = new Set();
  for (let i = 0; i + 1 < w.length; i++) out.add(h53('f|' + w[i] + ' ' + w[i + 1]));
  if (w.length <= 2) for (const x of w) if (x.length >= 2) out.add(h53('f1|' + x));
  return [...out];
}

/* ---------- how near two texts are (0-100), as rapidfuzz's ratio and partial_ratio ---------- */
function lcs(a, b) {
  if (a.length > b.length) { const t = a; a = b; b = t; }
  const n = a.length, m = b.length; if (!n) return 0;
  let prev = new Uint16Array(n + 1), cur = new Uint16Array(n + 1);
  for (let j = 1; j <= m; j++) {
    const cb = b.charCodeAt(j - 1);
    for (let i = 1; i <= n; i++) cur[i] = a.charCodeAt(i - 1) === cb ? prev[i - 1] + 1 : (cur[i - 1] > prev[i] ? cur[i - 1] : prev[i]);
    const t = prev; prev = cur; cur = t;
  }
  return prev[n];
}
export function ratio(a, b) { const t = a.length + b.length; return t ? 200 * lcs(a, b) / t : 100; }
export function partial(a, b) {
  let s = a, l = b; if (s.length > l.length) { s = b; l = a; }
  const m = s.length; if (!m) return 0; if (l.length === m) return ratio(s, l);
  const tri = new Map();
  for (let j = 0; j + 3 <= m; j++) { const k = s.substr(j, 3); const p = tri.get(k); if (p) p.push(j); else tri.set(k, [j]); }
  const starts = new Map(), top = l.length - m;
  for (let i = 0; i + 3 <= l.length; i++) {
    const p = tri.get(l.substr(i, 3)); if (!p) continue;
    for (const j of p) { const st = Math.min(top, Math.max(0, i - j)); starts.set(st, (starts.get(st) || 0) + 1); }
  }
  starts.set(0, starts.get(0) || 0); starts.set(top, starts.get(top) || 0);
  let best = 0;
  for (const [st] of [...starts].sort((x, y) => y[1] - x[1]).slice(0, 40)) { const r = ratio(s, l.substr(st, m)); if (r > best) best = r; if (best === 100) break; }
  return best;
}
function lev1(a, b) {   // at most one letter apart?
  if (a === b) return true; if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, d = 0;
  while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++d > 1) return false; if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; } }
  return d + (a.length - i) + (b.length - j) <= 1;
}

/* the read text without a speaker name in front ("lucia hey there", "jasom lost ya"): the game's speakers, also with
   one letter read wrong; null when it does not start with one */
function noName(q, names) {
  if (!names || !names.size) return null;
  const w = q.split(' ');
  for (const k of [2, 1]) {
    if (w.length <= k) continue;
    const head = w.slice(0, k).join(' ');
    if (names.has(head)) return w.slice(k).join(' ');
    if (head.length >= 4) for (const n of names) if (Math.abs(n.length - head.length) <= 1 && lev1(head, n)) return w.slice(k).join(' ');
  }
  return null;
}

/* the best line for one read text, or null (see the rules at the top) */
export function pick(q, cands) {
  if (q.length < 4 || !cands.length) return null;
  const S = cands.map(c => ({ c, w: ratio(q, c.t), p: Math.min(q.length, c.t.length) >= 12 ? partial(q, c.t) : 0 }));
  const bw = S.reduce((a, b) => (b.w > a.w ? b : a));
  const w2 = Math.max(0, ...S.filter(x => x.c.t !== bw.c.t).map(x => x.w));
  if (q.length >= 8 && bw.w >= (q.length < 14 ? 90 : 84) && bw.w - w2 >= 3) return { c: bw.c, how: 'w', sc: Math.round(bw.w) };   // a short text needs to be nearer
  const bp = S.reduce((a, b) => (b.p > a.p || (b.p === a.p && Math.abs(b.c.t.length - q.length) < Math.abs(a.c.t.length - q.length)) ? b : a));
  const p2 = Math.max(0, ...S.filter(x => x.c.t !== bp.c.t && !bp.c.t.includes(x.c.t) && !x.c.t.includes(bp.c.t)).map(x => x.p));
  const ct = bp.c.t;
  if (bp.p >= 90 && bp.p - p2 >= 5) {
    if (q.length < ct.length && q.length >= 14 && ct.length <= 4 * q.length) return { c: bp.c, how: 'f', sc: Math.round(bp.p) };
    if (q.length >= ct.length && ct.length >= 12 && ct.split(' ').length >= 3 && (ct.length >= 0.3 * q.length || ct.split(' ').length >= 5)) return { c: bp.c, how: 'i', sc: Math.round(bp.p) };   // a short line inside a long text is often only a few common words of it
  }
  return null;
}

/* the texts the store did not find (targets: [{ti, li, text}]): the shop's locked line for each, when one is clearly it.
   Two questions to D1 in all: the lines sharing each text's rarest pairs of words, then those lines. */
export async function fuzzy(env, g, targets) {
  const c = await conf(env); if (!g || !c.games.has(g) || !targets.length) return [];
  const names = c.who[g];
  const T = [];
  for (const t of targets.slice(0, MAX_TARGETS)) {
    const q = fnorm(String(t.text).replace(/^\s*[A-Z][A-Za-z0-9'’ .\-]{1,24}:\s+/, ''));
    if (q.length < 4) continue;
    const q2 = noName(q, names);
    const sh = new Set(shingles(q)); if (q2 && q2.length >= 4) shingles(q2).forEach(x => sh.add(x));
    if (sh.size) T.push({ ...t, q, q2: q2 && q2.length >= 4 ? q2 : null, sh: [...sh] });
  }
  if (!T.length) return [];
  const st = T.map(t => env.DB.prepare(`SELECT f.id id, COUNT(*) c FROM fz f WHERE f.g=?1 AND f.s IN (SELECT n.s FROM fzn n WHERE n.g=?1 AND n.s IN (SELECT value FROM json_each(?2)) AND n.n<=?3 ORDER BY n.n LIMIT ${RARE}) GROUP BY f.id ORDER BY c DESC LIMIT ${CANDS}`).bind(g, JSON.stringify(t.sh), CAP_N));
  const r1 = await env.DB.batch(st);
  const ids = new Set(); r1.forEach(r => (r.results || []).forEach(x => ids.add(x.id)));
  if (!ids.size) return [];
  const rows = (await env.DB.prepare('SELECT id,kind,en,vi,who,gd,std,lk FROM l WHERE id IN (SELECT value FROM json_each(?1)) AND lk=1 AND g=?2').bind(JSON.stringify([...ids]), g).all()).results || [];
  const byId = new Map(rows.map(r => [r.id, { r, t: fnorm(r.en) }]));
  const out = [];
  T.forEach((t, i) => {
    const cands = (r1[i].results || []).map(x => byId.get(x.id)).filter(Boolean);
    let best = pick(t.q, cands);
    if (!best && t.q2) { best = pick(t.q2, cands); if (best) best.how += 'n'; }   // after the speaker's name taken off
    if (best) out.push({ ti: t.ti, li: t.li, row: best.c.r, how: best.how, sc: best.sc });
  });
  return out;
}

/* ---------- the index, built in the background (minute cron) ---------- */
export async function fzBuild(env, ms = 20000) {
  const t0 = Date.now(); await ensureFz(env);
  const c = await conf(env); let done = 0;
  for (const g of c.games) {
    const lk = 'fzlast|' + g, wk = 'fzwho|' + g;
    let last = +(await env.DB.prepare('SELECT v FROM meta WHERE k=?1').bind(lk).first('v')) || 0;
    let who = {}; try { who = JSON.parse((await env.DB.prepare('SELECT v FROM meta WHERE k=?1').bind(wk).first('v')) || '{}') || {}; } catch (e) {}
    while (Date.now() - t0 < ms) {
      const rs = (await env.DB.prepare('SELECT id,en,who FROM l WHERE g=?1 AND lk=1 AND id>?2 ORDER BY id LIMIT 2000').bind(g, last).all()).results || [];
      if (!rs.length) break;
      const post = [], df = new Map();
      for (const r of rs) {
        for (const s of shingles(fnorm(r.en))) { post.push([s, r.id]); df.set(s, (df.get(s) || 0) + 1); }
        const w = fnorm(r.who); if (w && w.length >= 2 && w.length <= 24) who[w] = (who[w] || 0) + 1;
      }
      const st = [];
      for (let i = 0; i < post.length; i += 5000) st.push(env.DB.prepare('INSERT OR IGNORE INTO fz(g,s,id) SELECT ?1, value->>0, value->>1 FROM json_each(?2)').bind(g, JSON.stringify(post.slice(i, i + 5000))));
      const D = [...df];
      for (let i = 0; i < D.length; i += 5000) st.push(env.DB.prepare('INSERT INTO fzn(g,s,n) SELECT ?1, value->>0, value->>1 FROM json_each(?2) WHERE true ON CONFLICT(g,s) DO UPDATE SET n=n+excluded.n').bind(g, JSON.stringify(D.slice(i, i + 5000))));
      last = rs[rs.length - 1].id;
      /* the speakers kept: those with 3 lines or more, at most 3,000 */
      const keep = Object.fromEntries(Object.entries(who).sort((a, b) => b[1] - a[1]).slice(0, 3000));
      who = keep;
      st.push(env.DB.prepare('INSERT INTO meta(k,v) VALUES(?1,?2) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind(lk, String(last)));
      st.push(env.DB.prepare('INSERT INTO meta(k,v) VALUES(?1,?2) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind(wk, JSON.stringify(Object.fromEntries(Object.entries(keep).filter(([, n]) => n >= 3)))));
      await env.DB.batch(st);
      done += rs.length;
      if (rs.length < 2000) break;
    }
    /* the speakers' names written on screen ("Lucia: ..."), as players' machines reported them (sp, see in index.js),
       once an hour: a name read without its colon is taken off before the search */
    const ak = 'fzwhoat|' + g, at = +(await env.DB.prepare('SELECT v FROM meta WHERE k=?1').bind(ak).first('v')) || 0;
    if (Date.now() - at > 3600e3 && Date.now() - t0 < ms) {
      try {
        const sp = (await env.DB.prepare('SELECT who, SUM(n) n FROM sp WHERE g=?1 GROUP BY who ORDER BY n DESC LIMIT 3000').bind(g).all()).results || [];
        for (const x of sp) { const w = fnorm(x.who); if (w && w.length >= 2 && w.length <= 24) who[w] = Math.max(who[w] || 0, +x.n || 0); }
        const keep = Object.fromEntries(Object.entries(who).filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]).slice(0, 3000));
        await env.DB.batch([env.DB.prepare('INSERT INTO meta(k,v) VALUES(?1,?2) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind(wk, JSON.stringify(keep)),
          env.DB.prepare('INSERT INTO meta(k,v) VALUES(?1,?2) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind(ak, String(Date.now()))]);
        fzForget();
      } catch (e) {}
    }
    if (Date.now() - t0 >= ms) break;
  }
  if (done) fzForget();
  return { lines: done, ms: Date.now() - t0 };
}
/* where the index is: lines indexed and lines still to do, per game */
export async function fzState(env) {
  await ensureFz(env); const c = await conf(env), o = {};
  for (const g of c.games) {
    const last = +(await env.DB.prepare('SELECT v FROM meta WHERE k=?1').bind('fzlast|' + g).first('v')) || 0;
    const [a, b] = await env.DB.batch([
      env.DB.prepare('SELECT COUNT(*) n FROM l WHERE g=?1 AND lk=1 AND id<=?2').bind(g, last),
      env.DB.prepare('SELECT COUNT(*) n FROM l WHERE g=?1 AND lk=1 AND id>?2').bind(g, last)]);
    o[g] = { done: a.results[0].n, left: b.results[0].n, last, speakers: c.who[g] ? c.who[g].size : 0, noai: c.noai[g] || '' };
  }
  return o;
}
