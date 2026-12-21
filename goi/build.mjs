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
import { deflateRawSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { trKey, hk, h53 } from '../kho/src/index.js';

const KHO = process.env.KHO || 'https://hongsub-kho.nvhnhi96.workers.dev';
const OUT = process.env.OUT || new URL('./out/', import.meta.url).pathname;
export const CH = 128, PER_B = 400;

const sha = b => createHash('sha256').update(b).digest();
export function stream(key, n) {   // SHA-256(key || block number, 4 bytes big-endian), as many blocks as needed
  const out = Buffer.alloc(n); let j = 0;
  for (let o = 0; o < n; o += 32, j++) { const c = Buffer.alloc(4); c.writeUInt32BE(j); sha(Buffer.concat([key, c])).copy(out, o, 0, Math.min(32, n - o)); }
  return out;
}
const xor = (a, b) => { const o = Buffer.alloc(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] ^ b[i]; return o; };
export const lineKey = (K, kind, ck) => sha(Buffer.from(K + '|' + kind + '|' + ck, 'utf8'));
export const gidOf = g => h53(g).toString(36);

/* one game's rows ([id,kind,en,vi,who,gd,std], in id order) -> its files, as { path: Buffer } */
export function buildGame(K, rows) {
  const s = rows.filter(r => r[1] === 's'), o = rows.filter(r => r[1] !== 's');
  const chunks = []; for (let i = 0; i < s.length; i += CH) chunks.push({ r: s.slice(i, i + CH), seq: 1 });
  for (let i = 0; i < o.length; i += CH) chunks.push({ r: o.slice(i, i + CH), seq: 0 });
  // keys from the last chunk back (each subtitle chunk carries the next one's key); the same lines give the same bytes
  const nS = Math.ceil(s.length / CH), files = {}, keyOf = new Array(chunks.length);
  for (let c = chunks.length - 1; c >= 0; c--) {
    const ch = chunks[c], nx = ch.seq && c + 1 < nS ? [c + 1, keyOf[c + 1].toString('hex')] : 0;
    const plain = deflateRawSync(Buffer.from(JSON.stringify({ r: ch.r, nx }), 'utf8'), { level: 9 });
    const ck = sha(Buffer.concat([Buffer.from(K + '|c|' + c + '|', 'utf8'), sha(plain)])).subarray(0, 16);
    keyOf[c] = ck; files['c/' + c + '.bin'] = xor(plain, stream(ck, plain.length));
  }
  // entries: the first row of each (kind, key)
  const ent = new Map();
  chunks.forEach((ch, c) => ch.r.forEach((r, p) => {
    const k = trKey(r[2]); if (k.length < 2) return; const h = hk(r[1], k); if (ent.has(h)) return;
    const pl = Buffer.alloc(24); pl.writeUInt32BE(c, 0); pl[4] = p; keyOf[c].copy(pl, 5); pl.write('HS1', 21, 'latin1');
    ent.set(h, xor(pl, lineKey(K, r[1], k)));
  }));
  const hs = [...ent.keys()].sort((a, b) => a - b), nb = Math.max(1, Math.ceil(hs.length / PER_B));
  const B = Array.from({ length: nb }, () => []);
  hs.forEach(h => B[h % nb].push(h));
  B.forEach((L, i) => {
    const buf = Buffer.alloc(L.length * 31);
    L.forEach((h, j) => { let x = h; for (let q = 6; q >= 0; q--) { buf[j * 31 + q] = x % 256; x = Math.floor(x / 256); } ent.get(h).copy(buf, j * 31 + 7); });
    files['b/' + i + '.bin'] = buf;
  });
  files['i.json'] = Buffer.from(JSON.stringify({ nb, nc: chunks.length, n: rows.length }));
  return files;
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
  rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
  const index = {}; let nFiles = 0, bytes = 0, nRows = 0, checked = 0;
  for (const G of games) {
    const rows = []; let after = 0;
    for (;;) { const d = await get('/gh/goi-rows?game=' + encodeURIComponent(G.g) + '&after=' + after + '&n=20000', await tk()); rows.push(...d.r); after = d.last; if (!d.more) break; }
    if (!rows.length) continue;
    const dir = OUT + gidOf(G.g) + '/' + G.v + '/', files = buildGame(G.k, rows);
    for (const [p, b] of Object.entries(files)) { mkdirSync(dir + p.replace(/[^/]*$/, ''), { recursive: true }); writeFileSync(dir + p, b); nFiles++; bytes += b.length; }
    index[G.g] = [gidOf(G.g), G.v, rows.length]; nRows += rows.length;
    if (process.env.CHECK && checked < 6 && rows.length > 500) checked += await check(G.g, rows);
    console.log(G.g + ': ' + rows.length + ' lines, ' + Object.keys(files).length + ' files');
  }
  writeFileSync(OUT + 'ok.txt', 'hongsub-goi ' + new Date().toISOString() + ' ' + Object.keys(index).length + ' games ' + nRows + ' lines\n');
  if (CK.n) { console.log('CHECK: ' + CK.same + '/' + CK.n + ' lines the same as the server'); CK.diff.forEach(x => console.log('  diff ' + JSON.stringify(x))); writeFileSync(OUT + 'check.txt', CK.same + '/' + CK.n + '\n'); }
  console.log('total: ' + Object.keys(index).length + ' games, ' + nRows + ' lines, ' + nFiles + ' files, ' + (bytes / 1048576).toFixed(1) + ' MB');
}
