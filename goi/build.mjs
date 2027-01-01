// 21/12/2026 (shop: "làm đi", the Cloudflare costs): the shared store's locked lines as ready files on hongsub-goi
// (Workers static assets: no charge per request). Run by .github/workflows/goi.yml; reads the store through
// hongsub-kho /gh/goi-games and /gh/goi-rows with the job's GitHub OIDC token (no password kept anywhere).
//
// Per game g (version v: the store's gv|g when the files were made), under out/<gid>/<v>/ (gid = h53(g) in base 36):
//   i.json      {nb, nc, n}: how many buckets and chunks, how many lines (nothing secret)
//   b/<i>.bin   the lines' keys: 31 bytes each, sorted: 7 bytes hk (the store's hk(kind, trKey(en))), then 24 bytes
//               locked with SHA-256(K_g|kind|key): chunk (4), place in it (1), the chunk's own key (16), "HS1" (3).
//               Without the English line itself (and the game's key K_g, which /gk gives only to a machine the game is
//               open to) an entry tells nothing.
//   c/<i>.bin   128 lines each (the subtitles in their order, then the other screen texts): deflate-raw of
//               {"r":[[id,kind,en,vi,who,gd,std]...],"nx":[next chunk, its key]}, locked with the chunk's key.
// The same line kept several times (the shop never merges them) is looked up as the server does: the game's first one.
//
// 25/12/2026 (shop: "làm", after the check of the ready files: asked for every 3 hours, GitHub ran it 3 times a day, 5 to
// 9 hours apart, and a game the shop had just changed went to the server all that time). Each run read the whole
// store again, 4.18 million lines, to find the one game that had changed. Now:
//   - "plan" (asked twice an hour): the games' list alone (names, versions, counts), set against the word the site
//     carries for the list its files were made from (st.txt). The same word: nothing to do, the run ends there.
//   - a list that changed: the last run's files come back from the job's cache; a game whose version and count of
//     locked lines are the ones its files were made from keeps its files, only the others are read from the store.
//   - once a day everything is read and made again (FULL), in case a line changed without its game's version moving.
//
// 02/01/2027 (shop: "Tải sẵn ở nền toàn bộ file câu đang khoá của game vừa nhận ra. File giữ lại trên máy, khi kho cập nhật
// chỉ tải lại phần thay đổi" ... "nay phát kèm chìa của khối chữ màn hình"): the app keeps a game's files on the machine, still
// locked. For that:
//   - a line corrected must not change every file. A chunk's key is made from its own lines only (before: also from the next
//     chunk's key, so one line changed every chunk before it), and the chunks are cut at places the lines themselves give,
//     so a line added or taken away moves one chunk, not all after it. A corrected line: its chunk, the one before it, m.json.
//   - x/<i>.bin   the same list as b/ in few larger files, that stays the same when a line's Vietnamese is corrected:
//                 7 bytes hk, then 24 bytes locked with SHA-256(K_g|x|kind|key): chunk (4), place (1), the chunk's lasting
//                 key (16), "HS2". The lasting key is made from a secret only this job is told (S_g, /gh/goi-games).
//   - z/<i>.bin   the words of the screen (menus, labels, button hints; isMenu below), [[kind,en,vi]...]: 16 bytes, then
//                 deflate-raw locked with SHA-256(K_g|zf|those 16 bytes): a machine the game is open to reads these whole.
//                 What people say stays locked line by line.
//   - m.json      how many of each, and for each file the first 6 bytes of its SHA-256 (ch, xh, zh), and each chunk's key
//                 locked with its lasting key and those 6 bytes (ck); base64. The app keeps the files whose word it has and
//                 fetches only the others.
// b/, c/ and i.json are read by the apps from before as they always were.
import { deflateRawSync, constants as Z } from 'node:zlib';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync, rmSync, existsSync, readFileSync, readdirSync, appendFileSync } from 'node:fs';
import { trKey, hk, h53 } from '../kho/src/index.js';
import { vnorm, first } from '../kho/src/tl.js';

const KHO = process.env.KHO || 'https://hongsub-kho.nvhnhi96.workers.dev';
const SITE = process.env.SITE || 'https://hongsub-goi.nvhnhi96.workers.dev/';
const OUT = process.env.OUT || new URL('./out/', import.meta.url).pathname;
const STATE = process.env.STATE || new URL('./state.json', import.meta.url).pathname;   // what each game's files were made from (no key in it)
export const FULL_EVERY = 24 * 3600e3;
export const CH = 128, PER_B = 400, PER_X = 4096;

const sha = b => createHash('sha256').update(b).digest();
export function stream(key, n) {   // SHA-256(key || block number, 4 bytes big-endian), as many blocks as needed
  const out = Buffer.alloc(n); let j = 0;
  for (let o = 0; o < n; o += 32, j++) { const c = Buffer.alloc(4); c.writeUInt32BE(j); sha(Buffer.concat([key, c])).copy(out, o, 0, Math.min(32, n - o)); }
  return out;
}
const xor = (a, b) => { const o = Buffer.alloc(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] ^ b[i]; return o; };
export const lineKey = (K, kind, ck) => sha(Buffer.from(K + '|' + kind + '|' + ck, 'utf8'));
export const gidOf = g => h53(g).toString(36);

/* 28/12/2026 (shop: "Cho app lấy lời dịch từ bảng từng câu thoại ... File dựng sẵn cho app cũng phải có phần này"): a game
   with a script (table tl, one row per dialogue line in the game's order) also has, under t/:
     t/c/<i>.bin  128 rows of the script each, in its order: deflate-raw of {"r":[[ord,en,vi,who,gd,emo]...],"nx":[next, its key]},
                  locked with the chunk's key (as c/).
     t/k/<j>.bin  128 sentences each: deflate-raw of {"r":[[vis, places]...],"ck":{chunk: its key}}: vis the sentence's
                  Vietnamese lines (one when the game says it one way), places [[ord, chunk, place, speaker, vi]...] every
                  row it is said in (speaker: tl.js first(), the first word of the name; vi: its place in vis).
   and in the buckets (b/) one entry per sentence, kind 't': where its sentence is in t/k. The app picks the row as the
   server does (kho/src/tl.js): the place near the line before, the speaker's own line, the row just after a line read
   just before; still not sure, l's line. */
export const TCH = 128;
function lock(K, tag, c, obj) {
  const plain = deflateRawSync(Buffer.from(JSON.stringify(obj), 'utf8'), { level: 9 });
  const ck = sha(Buffer.concat([Buffer.from(K + '|' + tag + '|' + c + '|', 'utf8'), sha(plain)])).subarray(0, 16);
  return [ck, xor(plain, stream(ck, plain.length))];
}
export function buildTl(K, tl, files, ent) {
  const T = tl.slice().sort((a, b) => a[0] - b[0]), nt = Math.ceil(T.length / TCH), keyOf = new Array(nt);
  for (let c = nt - 1; c >= 0; c--) {
    const r = T.slice(c * TCH, (c + 1) * TCH), nx = c + 1 < nt ? [c + 1, keyOf[c + 1].toString('hex')] : 0;
    const [ck, buf] = lock(K, 't', c, { r, nx }); keyOf[c] = ck; files['t/c/' + c + '.bin'] = buf;
  }
  const by = new Map();
  T.forEach((r, i) => { const k = trKey(r[1]); if (k.length < 2) return; let e = by.get(k); if (!e) by.set(k, e = { vis: [], pl: [] });
    const v = vnorm(r[2]); let vi = e.vis.indexOf(v); if (vi < 0) { vi = e.vis.length; e.vis.push(v); }
    e.pl.push([r[0], Math.floor(i / TCH), i % TCH, first(r[3]), vi]); });
  const ks = [...by.keys()], nk = Math.ceil(ks.length / TCH);
  for (let j = 0; j < nk; j++) {
    const part = ks.slice(j * TCH, (j + 1) * TCH), cks = {};
    const r = part.map(k => { const e = by.get(k); e.pl.forEach(p => { cks[p[1]] = keyOf[p[1]].toString('hex'); }); return [e.vis, e.pl]; });
    const [kk, buf] = lock(K, 'k', j, { r, ck: cks }); files['t/k/' + j + '.bin'] = buf;
    part.forEach((k, p) => { const h = hk('t', k); if (ent.has(h)) return;
      const pl = Buffer.alloc(24); pl.writeUInt32BE(j, 0); pl[4] = p; kk.copy(pl, 5); pl.write('HS1', 21, 'latin1');
      ent.set(h, xor(pl, lineKey(K, 't', k))); });
  }
  return { nt, nk, tn: T.length };
}

/* the words of the screen (true), or a line somebody says: labels and hints are all kept as 's' in many games' files, so
   the row itself tells: no speaker, not in the game's script, and written as a label (a capital or a number first, 8 words
   at most, no full stop) or as an instruction about the buttons */
const BTN = /^(?:press|hold(?! on\b)|tap|rotate|swipe|toggle)\b.*\bto\s+[a-z]/i, ICON = /[\uE000-\uF8FF]|\[[A-Z0-9 +]{1,12}\]|\b[LR][123]\b/;
export function isMenu(r, said) {
  if (r[1] !== 's') return true;
  const en = String(r[2]).trim(), w = en.split(/\s+/).length; if (r[4] || /^[A-Z][A-Za-z0-9' .\-]{1,24}:\s/.test(en)) return false;
  if (said && said.has(trKey(en))) return false;
  if (w <= 20 && (ICON.test(en) || (BTN.test(en) && !/[?!]$/.test(en)))) return true;
  return w <= 8 && /^["'([#+\d]*[A-Z\d]/.test(en) && !/[.!?…,;:"”’'\-–—]$/.test(en) && !/\b(?:I|I'm|you|you're|me|my|we|don't|can't|it's|he|she)\b/.test(en);
}
/* rows cut into pieces of lo to hi, at a row whose own words say so: the cuts come back to the same places after a change */
export function cut(L, lo, hi, every) {
  const out = []; let a = 0;
  for (let i = 1; i <= L.length; i++) { const n = i - a; if (i === L.length || n === hi || (n >= lo && h53(String(L[i][2])) % every === 0)) { out.push(L.slice(a, i)); a = i; } }
  return out;
}
const few = n => { if (n <= 8) return Math.max(1, n); const p = 2 ** Math.floor(Math.log2(n)), t = p / 8; return Math.ceil(n / t) * t; };   // the number of x/ files moves in steps
const fh = b => sha(b).subarray(0, 6);
export const xKey = (K, kind, ck) => sha(Buffer.from(K + '|x|' + kind + '|' + ck, 'utf8'));
export const openT = (kc, h6) => sha(Buffer.concat([kc, h6])).subarray(0, 16);

/* one game's rows ([id,kind,en,vi,who,gd,std], in id order) -> its files, as { path: Buffer }; tl: the game's script
   ([ord,en,vi,who,gd,emo]), when it has one; S: the game's secret (only this job knows it) */
export function buildGame(K, rows, tl, S) {
  if (!S) throw new Error('no secret for the lasting keys');
  const s = rows.filter(r => r[1] === 's'), o = rows.filter(r => r[1] !== 's');
  const P = cut(s, 104, 144, 8), chunks = P.map(r => ({ r, seq: 1 })).concat(cut(o, 104, 144, 8).map(r => ({ r, seq: 0 })));
  // each subtitle chunk carries the next one's key; a chunk's key comes from its own lines: the same lines give the same key
  const nS = P.length, files = {}, keyOf = chunks.map(ch => { const t = JSON.stringify(ch.r); ch.t = t; return sha(Buffer.concat([Buffer.from(K + '|c|', 'utf8'), sha(Buffer.from(t, 'utf8'))])).subarray(0, 16); });
  for (let c = 0; c < chunks.length; c++) {
    const ch = chunks[c], nx = ch.seq && c + 1 < nS ? [c + 1, keyOf[c + 1].toString('hex')] : 0;
    // the lines and the next key are packed apart, so a new next key changes only the file's last bytes
    const plain = Buffer.concat([deflateRawSync(Buffer.from('{"r":' + ch.t, 'utf8'), { level: 9, finishFlush: Z.Z_SYNC_FLUSH }), deflateRawSync(Buffer.from(',"nx":' + JSON.stringify(nx) + '}', 'utf8'), { level: 9 })]);
    files['c/' + c + '.bin'] = xor(plain, stream(keyOf[c], plain.length));
  }
  // entries: the first row of each (kind, key)
  const ent = new Map(), xe = new Map(), kc = chunks.map((_, c) => sha(Buffer.from(S + '|kc|' + c, 'utf8')).subarray(0, 16));
  chunks.forEach((ch, c) => ch.r.forEach((r, p) => {
    const k = trKey(r[2]); if (k.length < 2) return; const h = hk(r[1], k); if (ent.has(h)) return;
    const px = Buffer.alloc(24); px.writeUInt32BE(c, 0); px[4] = p; kc[c].copy(px, 5); px.write('HS2', 21, 'latin1'); xe.set(h, xor(px, xKey(K, r[1], k)));
    const pl = Buffer.alloc(24); pl.writeUInt32BE(c, 0); pl[4] = p; keyOf[c].copy(pl, 5); pl.write('HS1', 21, 'latin1');
    ent.set(h, xor(pl, lineKey(K, r[1], k)));
  }));
  const T = tl && tl.length ? buildTl(K, tl, files, ent) : null;
  const hs = [...ent.keys()].sort((a, b) => a - b), nb = Math.max(1, Math.ceil(hs.length / PER_B));
  const B = Array.from({ length: nb }, () => []);
  hs.forEach(h => B[h % nb].push(h));
  B.forEach((L, i) => {
    const buf = Buffer.alloc(L.length * 31);
    L.forEach((h, j) => { let x = h; for (let q = 6; q >= 0; q--) { buf[j * 31 + q] = x % 256; x = Math.floor(x / 256); } ent.get(h).copy(buf, j * 31 + 7); });
    files['b/' + i + '.bin'] = buf;
  });
  // the files a machine keeps: x/ (the lasting list), z/ (the words of the screen), m.json (what each file is)
  const hx = [...xe.keys()].sort((a, b) => a - b), nx = few(Math.ceil(hx.length / PER_X)), X = Array.from({ length: nx }, () => []), xf = [], zf = [];
  hx.forEach(h => X[h % nx].push(h));
  X.forEach((L, i) => { const b = Buffer.alloc(L.length * 31); L.forEach((h, j) => { let x = h; for (let q = 6; q >= 0; q--) { b[j * 31 + q] = x % 256; x = Math.floor(x / 256); } xe.get(h).copy(b, j * 31 + 7); }); files['x/' + i + '.bin'] = b; xf.push(fh(b)); });
  const said = tl && tl.length ? new Set(tl.map(r => trKey(r[1]))) : null, seen = new Set(), menu = [];
  for (const r of o.concat(s)) { if (!isMenu(r, said)) continue; const k = trKey(r[2]); if (k.length < 2 || k.length > 200 || seen.has(k)) continue; seen.add(k); menu.push([0, r[1], r[2], r[3]]); }
  cut(menu, 700, 1100, 200).forEach((L, i) => {
    const t = Buffer.from(JSON.stringify(L.map(r => r.slice(1))), 'utf8'), no = sha(Buffer.concat([Buffer.from(S + '|z|', 'utf8'), t])).subarray(0, 16), pz = deflateRawSync(t, { level: 9 });
    const b = Buffer.concat([no, xor(pz, stream(sha(Buffer.concat([Buffer.from(K + '|zf|', 'utf8'), no])).subarray(0, 16), pz.length))]); files['z/' + i + '.bin'] = b; zf.push(fh(b)); });
  const cf = chunks.map((_, c) => fh(files['c/' + c + '.bin'])), b64 = L => Buffer.concat(L).toString('base64');
  files['m.json'] = Buffer.from(JSON.stringify({ f: 2, nc: chunks.length, ns: nS, nx, nz: zf.length, zn: menu.length, ch: b64(cf), ck: b64(chunks.map((_, c) => xor(keyOf[c], openT(kc[c], cf[c])))), xh: b64(xf), zh: b64(zf) }));
  files['i.json'] = Buffer.from(JSON.stringify({ nb, nc: chunks.length, n: rows.length, ...(T || {}), nx, nz: zf.length }));
  return files;
}

/* the list the files are made from as one word (names, versions, counts; never the games' keys) */
export const finger = games => createHash('sha256').update(JSON.stringify(games.map(x => [String(x.g), String(x.v), +x.n || 0].concat(x.tl ? [1] : [])).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))).digest('hex').slice(0, 32);

/* every game's files under out. state: what the files already there were made from ({ games: { g: { gid, v, q, n, f, b } } },
   q = the store's count of the game's locked lines then, n = lines in the files, f = files, b = bytes). A game with the
   same version and count, and all its files still there, is left as it is; any other is read (rowsOf) and made again.
   Files of a game's earlier version and of a game no longer in the store are removed. */
export async function make({ games, rowsOf, tlOf, out, state, full, onGame, onFiles }) {
  const st = !full && state && state.games ? state.games : {}, next = {}, keep = new Set();
  const sum = { games: 0, rows: 0, files: 0, bytes: 0, made: [], kept: 0, gone: [] };
  mkdirSync(out, { recursive: true });
  for (const G of games) {
    const gid = gidOf(G.g), v = String(G.v), dir = out + gid + '/' + v + '/', p = st[G.g];
    let same = false;
    if (p && p.gid === gid && String(p.v) === v && +p.q === (+G.n || 0) && !!p.t === !!G.tl) {
      try { const i = JSON.parse(readFileSync(dir + 'i.json', 'utf8')); same = i.n === p.n && readdirSync(dir + 'b').length === i.nb && readdirSync(dir + 'c').length === i.nc && (!i.nt || (readdirSync(dir + 't/c').length === i.nt && readdirSync(dir + 't/k').length === i.nk)) && readdirSync(dir + 'x').length === i.nx && (!i.nz || readdirSync(dir + 'z').length === i.nz) && existsSync(dir + 'm.json') && i.nb + i.nc + (i.nt || 0) + (i.nk || 0) + i.nx + i.nz + 2 === p.f; } catch (e) {}
    }
    if (same) {
      for (const o of readdirSync(out + gid)) if (o !== v) rmSync(out + gid + '/' + o, { recursive: true, force: true });
      next[G.g] = p; keep.add(gid); sum.kept++; sum.games++; sum.rows += p.n; sum.files += p.f; sum.bytes += p.b || 0; continue;
    }
    rmSync(out + gid, { recursive: true, force: true });
    const rows = await rowsOf(G);
    if (!rows.length) continue;
    const tl = G.tl && tlOf ? await tlOf(G) : null;
    const files = buildGame(G.k, rows, tl, G.s); let b = 0; if (onFiles) onFiles(G, files, rows);
    for (const [q, buf] of Object.entries(files)) { mkdirSync(dir + q.replace(/[^/]*$/, ''), { recursive: true }); writeFileSync(dir + q, buf); b += buf.length; }
    const f = Object.keys(files).length;
    next[G.g] = { gid, v, q: +G.n || 0, n: rows.length, f, b, ...(tl && tl.length ? { t: tl.length } : {}) }; keep.add(gid);
    sum.games++; sum.rows += rows.length; sum.files += f; sum.bytes += b; sum.made.push(G.g);
    if (onGame) await onGame(G, rows, f);
  }
  for (const d of readdirSync(out, { withFileTypes: true })) if (d.isDirectory() && !keep.has(d.name)) { rmSync(out + d.name, { recursive: true, force: true }); sum.gone.push(d.name); }
  return { state: { games: next }, sum };
}

/* the files' line for a text against the server's answer (/q, as a player's app asks), for 150 lines of a game */
const CK = { n: 0, same: 0, diff: [] };
async function check(g, rows) {
  const first = new Map(); for (const r of rows) { const h = hk(r[1], trKey(r[2])); if (!first.has(h)) first.set(h, r); }
  const s = rows.filter(r => r[1] === 's' && trKey(r[2]).length >= 6); if (s.length < 150) return 0;
  let n = 0;
  for (let i = 0; i < 150; i++) {
    const r = s[Math.floor((i + 0.5) * s.length / 150)];
    const d = await (await fetch(KHO + '/q', { method: 'POST', body: JSON.stringify({ g, t: [r[2]], w: 0, dev: 'goi-check' }) })).json();
    if (d.lock || d.cap) return n ? 1 : 0;
    const k = trKey(r[2]), sv = (d.r || []).find(l => l[1] === 's' && trKey(l[2]) === k), st = first.get(hk('s', k));
    n++; CK.n++;
    if (sv && st && sv[3] === st[3]) CK.same++; else if (CK.diff.length < 20) CK.diff.push([g, r[2].slice(0, 60), sv ? sv[3].slice(0, 40) : '(none)', st ? st[3].slice(0, 40) : '(none)']);
  }
  console.log('check ' + g + ': ' + n + ' lines asked'); return 1;
}
async function oidc() {
  const u = process.env.ACTIONS_ID_TOKEN_REQUEST_URL, t = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!u || !t) throw new Error('no GitHub OIDC (id-token: write)');
  const r = await fetch(u + '&audience=hongsub-kho', { headers: { Authorization: 'Bearer ' + t } });
  return (await r.json()).value;
}
async function get(path, tok) {
  for (let i = 0; ; i++) {
    try { const r = await fetch(KHO + path, { headers: { Authorization: 'Bearer ' + tok } }); if (r.ok) return await r.json(); throw new Error(path + ' ' + r.status); }
    catch (e) { if (i >= 4) throw e; await new Promise(ok => setTimeout(ok, 2000 * (i + 1))); }
  }
}

if (import.meta.url === 'file://' + process.argv[1]) {
  let tok = await oidc(), tokAt = Date.now();
  const tk = async () => { if (Date.now() - tokAt > 240e3) { tok = await oidc(); tokAt = Date.now(); } return tok; };
  const { games } = await get('/gh/goi-games', await tk());
  const fp = finger(games);
  if (process.argv[2] === 'plan') {
    let live = ''; try { const r = await fetch(SITE + 'st.txt'); if (r.ok) live = (await r.text()).trim(); } catch (e) {}
    const [lf, lt] = live.split(/\s+/), age = lt ? Date.now() - Date.parse(lt) : NaN;
    const force = process.env.FORCE === 'full' || process.env.FORCE === 'inc' ? process.env.FORCE : '';   // a run started by hand
    const mode = force || (!lf || !(age < FULL_EVERY) ? 'full' : lf !== fp ? 'inc' : 'none');
    console.log('plan: ' + games.length + ' games in the store; the site\'s files: ' + (lf ? (lf === fp ? 'made from this same list' : 'made from an earlier list') + ', everything last made again ' + (age / 3600e3).toFixed(1) + ' h ago' : 'no mark yet') + ' -> ' + (mode === 'none' ? 'nothing to do' : mode === 'inc' ? 'only the games that changed' : 'everything again') + (force ? ' (asked by hand)' : ''));
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, 'mode=' + mode + '\n');
    process.exit(0);
  }
  const full = !!process.env.FULL;
  let state = null; if (!full) { try { state = JSON.parse(readFileSync(STATE, 'utf8')); } catch (e) {} }
  if (full || !state) rmSync(OUT, { recursive: true, force: true });
  const ST = [];
  let checked = 0; const maxCheck = full || !state ? 6 : 2;   // 150 lines of a game asked from the server: of the games made again only
  const { state: ns, sum } = await make({ games, out: OUT, state, full,
    rowsOf: async G => { const rows = []; let after = 0;
      for (;;) { const d = await get('/gh/goi-rows?game=' + encodeURIComponent(G.g) + '&after=' + after + '&n=20000', await tk()); rows.push(...d.r); after = d.last; if (!d.more) break; }
      return rows; },
    tlOf: async G => { const rows = []; let after = -1;
      for (;;) { const d = await get('/gh/goi-rows?tl=1&game=' + encodeURIComponent(G.g) + '&after=' + after + '&n=20000', await tk()); rows.push(...d.r); after = d.last; if (!d.more) break; }
      return rows; },
    onFiles: (G, files) => { const m = JSON.parse(files['m.json']), kb = q => Math.round(Object.entries(files).reduce((a, [p, b]) => a + (p.startsWith(q) ? b.length : 0), 0) / 1024); ST.push([G.g, kb('c/') + kb('x/') + kb('z/') + kb('m.json'), m.zn, kb('z/'), m.nc + m.nx + m.nz]); },
    onGame: async (G, rows, f) => {
      if (process.env.CHECK && checked < maxCheck && rows.length > 500) checked += await check(G.g, rows);
      console.log(G.g + ': ' + rows.length + ' lines, ' + f + ' files'); } });
  ns.fullAt = sum.kept === 0 || !state || !state.fullAt ? new Date().toISOString() : state.fullAt;
  writeFileSync(STATE, JSON.stringify(ns));
  writeFileSync(OUT + 'ok.txt', 'hongsub-goi ' + new Date().toISOString() + ' ' + sum.games + ' games ' + sum.rows + ' lines\n');
  writeFileSync(OUT + 'st.txt', fp + ' ' + ns.fullAt + '\n');
  if (CK.n) { console.log('CHECK: ' + CK.same + '/' + CK.n + ' lines the same as the server'); CK.diff.forEach(x => console.log('  diff ' + JSON.stringify(x))); writeFileSync(OUT + 'check.txt', CK.same + '/' + CK.n + '\n'); }
  console.log('made again: ' + sum.made.length + ' games; left as they were: ' + sum.kept + ' games; removed: ' + sum.gone.length);
  ST.sort((a, b) => b[1] - a[1]); console.log('on a machine (the largest): ' + ST.slice(0, 12).map(x => x[0] + ' ' + (x[1] / 1024).toFixed(1) + ' MB in ' + x[4] + ' files, screen words ' + x[2] + ' (' + x[3] + ' KB)').join('; '));
  if (sum.files > 92000) console.log('::warning::' + sum.files + ' files: Cloudflare takes 100,000 at most');
  console.log('total: ' + sum.games + ' games, ' + sum.rows + ' lines, ' + sum.files + ' files, ' + (sum.bytes / 1048576).toFixed(1) + ' MB');
}
