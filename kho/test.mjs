// node kho/test.mjs : the worker on Node's own SQLite in place of D1, WordPress faked
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import W, { upserts, sync, trKey, _setJwks, GOI_LIVE, GOI_FMT } from './src/index.js';
const assert = (c, m) => { if (!c) { console.error('FAIL', m); process.exit(1); } else console.log('ok  ', m); };

const db = new DatabaseSync(':memory:');
// the worker makes its tables itself
class St { constructor(sql) { this.sql = sql; this.p = []; } bind(...a) { this.p = a; return this; }
  _run() { const s = db.prepare(this.sql); const ro = /^\s*(SELECT|WITH)/i.test(this.sql) || /\bRETURNING\b/i.test(this.sql); if (ro) return { results: s.all(...this.p), meta: {} }; const r = s.run(...this.p); return { results: [], meta: { changes: Number(r.changes) } }; }
  async all() { return this._run(); } async run() { return this._run(); }
  async first(c) { const r = this._run().results[0]; return r == null ? null : c ? r[c] : r; } }
const DB = { prepare: s => new St(s), batch: async a => a.map(s => s._run()), exec: async q => { db.exec(q); } };
const waits = [];
const env = { DB, KEY: 'k'.repeat(30), WP: 'https://wp.test/tm/cf/', CNT_MS: 0 };
const ctx = { waitUntil: p => waits.push(p) };

// a store of 200 GTA lines + labels, as WordPress gives it
const W1 = ['Hey', 'Listen', 'Look', 'Come on', 'Wait', 'Okay', 'Damn', 'Alright'], W2 = ['we need', 'you have', 'they want', 'I gotta', 'she tried', 'nobody can'], W3 = ['to find the car', 'to get the money', 'to leave Vice City', 'to call Cal back', 'to hit the bank', 'to lose the cops'];
const line = i => i === 5 ? 'Line number 5 of the story, we go to the beach now.' : `${W1[i % 8]}, ${W2[i % 6]} ${W3[(i >> 3) % 6]} before ${i} o'clock tonight.`;
const rows = [];
for (let i = 1; i <= 200; i++) rows.push([i, 'grand theft auto vi', 's', line(i), `Câu số ${i}, giờ đi biển.`, 'Jason', 'male', 1, i % 7 === 0 ? 1 : 0]);
rows.push([201, 'grand theft auto vi', 'z', 'Fast Travel', 'Dịch chuyển nhanh', '', '', 1, 0]);
rows.push([202, 'zz nhan chung', 'z', 'Continue', 'Tiếp tục', '', '', 0, 0]);
rows.push([203, 'grand theft auto vi', 's', "Hey, you ready to go? Let's move before the cops show up.", 'Này, sẵn sàng chưa? Đi trước khi cớm tới.', 'Lucia', 'female', 1, 1]);
rows.push([204, 'other game', 's', 'Line number 5 of the story, we go to the beach now.', 'Khác', '', '', 0, 0]);
rows.push([205, 'other game', 's', 'Go now, Jay.', 'Đi ngay, Jay.', '', '', 0, 0]);
rows.push([206, 'other game', 's', 'The storm is coming over the old harbour tonight, stay inside.', 'Bão đang tới cảng cũ tối nay, ở trong nhà đi.', '', '', 1, 0]);
rows.push([207, 'other game', 'z', 'Map Legend', 'Chú giải bản đồ', '', '', 1, 0]);
rows.push([208, 'game three', 's', 'We need to get out of here right now.', 'Phải ra khỏi đây ngay.', '', '', 0, 0]);
rows.push([209, 'other game', 's', 'We need to get out of here right now.', 'Ra khỏi đây ngay thôi.', '', '', 0, 0]);
let chgs = [];
let FREE_LIST = ['Grand Theft Auto VI', 'other game', 'game three', 'Wrong Game'];
globalThis.fetch = async (url, o) => {
  // 16/12/2026: the free games' list and the VIP devices are asked too (15/12/2026); the list has no key
  if (String(url).includes('/vip/khofree')) return new Response(JSON.stringify({ ok: true, games: FREE_LIST }), { status: 200 });
  assert(o.headers['x-hgs-key'] === env.KEY, 'WordPress asked with the key');
  if (String(url).includes('/vip/kdev')) return new Response(JSON.stringify({ ok: true, d: [['vipdev01', 0]] }), { status: 200 });
  const u = new URL(url), p = u.pathname.split('/').pop(), after = +u.searchParams.get('after');
  const body = p === 'head' ? { db: true, maxid: 209, maxchg: 0 }
    : p === 'rows' ? (() => { const r = rows.filter(x => x[0] > after).slice(0, 150); return { rows: r, last: r.length ? r[r.length - 1][0] : after, more: rows.filter(x => x[0] > after).length > 150 }; })()
    : { up: chgs.filter(c => c.c > after && c.row).map(c => c.row), del: chgs.filter(c => c.c > after && !c.row).map(c => c.id), last: Math.max(after, ...chgs.map(c => c.c)), more: false };
  return new Response(JSON.stringify(body), { status: 200 });
};
console.log(await sync(env, 5000));
assert(db.prepare('SELECT COUNT(*) n FROM l').get().n === 209, 'whole store copied');
chgs = [{ c: 1, row: [3, 'grand theft auto vi', 's', line(3), 'SỬA', 'Jason', 'male', 1, 1] }, { c: 2, id: 4 }];
console.log(await sync(env, 5000));
assert(db.prepare('SELECT vi FROM l WHERE id=3').get().vi === 'SỬA', 'a changed line follows');
assert(!db.prepare('SELECT id FROM l WHERE id=4').get(), 'a deleted line goes');

const call = async (path, b, ip = '1.2.3.4') => (await W.fetch(new Request('https://x' + path, { method: 'POST', body: JSON.stringify(b), headers: { 'cf-connecting-ip': ip, 'content-type': 'text/plain' } }), env, ctx)).json();
let r = await call('/q', { g: 'Grand Theft Auto VI', dev: 'd1', t: ['Jason: ' + line(10)] });
assert(r.r.some(x => x[0] === 10), 'exact line found under "NAME:"');
assert(r.r.filter(x => x[0] > 10 && x[0] <= 50).length === 40, 'and the 40 lines after it');
assert(r.win && r.win.length === 1 && r.win[0][0].length === 40 && r.win[0][0][0] === 11 && r.win[0][0][39] === 50 && r.win[0][1] === 0, 'the run of next lines is told, in order');
let r2 = await call('/q', { g: 'grand theft auto vi', dev: 'd1', k: [trKey(line(50))], wn: 250 });
assert(r2.win[0][0][0] === 51 && r2.win[0][0].length === 151 && r2.win[0][1] === 1 && r2.win[0][0][150] === 203, 'more lines when asked (wn), and the end of the game\'s store is told');
r2 = await call('/q', { g: 'grand theft auto vi', dev: 'd1', k: [trKey(line(50))], wn: 9999 });
assert(r2.win[0][0].length <= 250, 'never more than 250 next lines');
const t1 = await W.fetch(new Request('https://x/q', { method: 'POST', body: JSON.stringify({ g: 'Grand Theft Auto VI', dev: 'd1', t: ['Jason: ' + line(10)] }), headers: { 'cf-connecting-ip': '1.2.3.4' } }), env, ctx);
assert((t1.headers.get('Server-Timing') || '').startsWith('mem'), 'the same question again is answered from memory');
const t1b = await t1.json(); assert(t1b.r.length === r.r.length && t1b.win.length === 1, 'with the same answer');
assert(!r.r.some(x => x[2].includes('Khác')), 'never another game\'s line');
r = await call('/q', { g: 'grand theft auto vi', dev: 'd1', t: [line(150).replace('before', 'befure')] });
assert(r.r.some(x => x[0] === 150), 'a misread letter still finds the line');
r = await call('/q', { g: 'grand theft auto vi', dev: 'd1', t: ['Lucia: ' + line(150).replace('before', 'befure') + '\nDrive somewhere nobody has gone before now'] });
assert(r.r.some(x => x[0] === 150), 'a misread subtitle with another line under it (the objective): the subtitle line is still found');
r = await call('/q', { g: 'grand theft auto vi', dev: 'd1', t: ["Hey, you ready to go?\nLet's move before the cops show up."], w: 0 });
assert(r.r.length === 1 && r.r[0][0] === 203 && r.r[0][7] === 1, 'two screen lines = one stored line, locked, no window when w:0');
r = await call('/q', { g: 'grand theft auto vi', dev: 'd1', t: ['Fast Travel', 'Continue'], w: 0 });
assert(r.r.some(x => x[0] === 201) && r.r.some(x => x[0] === 202), 'labels of the game and the shared labels');
r = await call('/q', { g: 'grand theft auto vi', dev: 'd1', k: [trKey(line(20))] });
assert(r.r.some(x => x[0] === 20) && r.r.some(x => x[0] === 50), 'asked by key (where the player stopped): line + window');
const sh = db.prepare('SELECT sh FROM l WHERE id=120').get().sh;
r = await call('/q', { g: 'grand theft auto vi', dev: 'd1', hs: [sh] });
assert(r.r.length === 1 && r.r[0][0] === 120, 'next line by the game\'s own order (fingerprint)');
r = await call('/which', { t: [line(77), line(78)] });
assert(r.games[0].g === 'grand theft auto vi' && r.games[0].hits === 2 && r.games[0][2] === undefined, 'which game, counts only');
await Promise.all(waits);
const used = db.prepare("SELECT n FROM u WHERE d LIKE '%|d|d1'").get().n;
assert(used > 60, 'lines given to the device are counted: ' + used);
db.prepare("UPDATE u SET n=25000 WHERE d LIKE '%|d|d1'").run();
r = await call('/q', { g: 'grand theft auto vi', dev: 'd1', t: [line(100)] });
assert(r.cap === 1 && r.r.length === 1, 'over the day\'s lines: the line itself only, no window');
db.prepare("UPDATE u SET n=45000 WHERE d LIKE '%|d|d1'").run();
r = await call('/q', { g: 'grand theft auto vi', dev: 'd1', t: [line(100)] });
assert(r.cap === 2 && r.r.length === 0, 'far over: nothing');
r = await call('/q', { g: 'grand theft auto vi', dev: 'd2', t: [line(100)] }, '1.2.3.4');
assert(r.r.length > 1, 'another device on the same network still gets lines');
// 9/12/2026: the whole store, not only the chosen game's
r = await call('/q', { g: 'Grand Theft Auto VI', dev: 'd3', t: [line(5)] }, '9.9.9.1');
assert(r.r.some(x => x[0] === 5) && !r.r.some(x => x[0] === 204), 'the chosen game\'s own line wins over another game\'s');
r = await call('/q', { g: 'Grand Theft Auto VI', dev: 'd3', t: ['The storm is coming over the old harbour tonight, stay inside.'] }, '9.9.9.1');
assert(r.r[0][0] === 206 && r.r[0][3].startsWith('Bão') && r.r[0][8] === 'other game', 'a sentence only another game has is found there, with its game');
r = await call('/q', { g: 'Wrong Game', dev: 'd3', t: ['Jason: ' + line(31)] }, '9.9.9.1');
assert(r.r.some(x => x[0] === 31), 'wrong game chosen: the line is still found in the whole store');
assert(r.win.length === 1 && r.win[0][0][0] === 32 && r.win[0][0].length === 40, 'and the next lines come from the game it is in');
r = await call('/q', { g: 'Grand Theft Auto VI', dev: 'd3', t: ['Go now, Jay.'] }, '9.9.9.1');
assert(r.r.length === 0, 'a short sentence of another game is not taken');
r = await call('/q', { g: 'Grand Theft Auto VI', dev: 'd3', t: ['Map Legend'], w: 0 }, '9.9.9.1');
assert(r.r.length === 0, 'another game\'s label is not taken');
r = await call('/q', { g: 'Wrong Game', dev: 'd3', t: ['Hey, you ready to go? Let\'s move before the cops show up.'], w: 0 }, '9.9.9.1');
assert(r.r.length === 1 && r.r[0][0] === 203, 'the shop\'s own line is found from any game');
assert(r.r.find(x => x[0] === 203)[8] === 'grand theft auto vi', 'another game\'s line says its game');
r = await call('/q', { g: '', dev: 'd4', t: ['Jason: ' + line(31), 'Hey, you ready to go? Let\'s move before the cops show up.'] }, '9.9.9.2');
assert(r.r.some(x => x[0] === 31 && x[8] === 'grand theft auto vi') && r.r.some(x => x[0] === 203), 'no game chosen: lines found in the whole store, with their game');
assert(r.r.filter(x => x[0] > 31 && x[0] <= 71).every(x => x[8] === 'grand theft auto vi') && r.win.length >= 1, 'and the next lines of that game, with their game');
r = await call('/q', { g: '', dev: 'd5', t: ['We need to get out of here right now.'] }, '9.9.9.3');
assert(r.r.length === 1 && r.r[0][8] === '*', 'a line several games have says * (no game)');
r = await call('/q', { g: 'Grand Theft Auto VI', dev: 'd4', t: [line(31)] }, '9.9.9.2');
assert(r.r.every(x => x.length === 8), 'the chosen game\'s own lines carry no game');
db.prepare("INSERT INTO l(id,g,kind,en,vi,who,gd,std,lk) VALUES(901,'grand theft auto vi','z','Pause Menu','Menu tạm dừng','','',1,1)").run();
db.prepare("INSERT INTO l(id,g,kind,en,vi,who,gd,std,lk) VALUES(902,'grand theft auto vi','s','Pause the game now please.','x','','',1,1)").run();
r = await call('/labels', { g: 'Grand Theft Auto VI', dev: 'd6' }, '9.9.9.4');
assert(r.r.length === 1 && r.r[0][0] === 901 && r.r[0][1] === 'z', 'labels: only the game\'s locked menu labels (no story line, no unlocked label)');
r = await call('/labels', { g: 'other game', dev: 'd6' }, '9.9.9.4');
assert(r.r.length === 0, 'labels: another game has none locked');
const res = await W.fetch(new Request('https://x/admin/stat'), env, ctx); assert(res.status === 403, 'admin needs the key');

/* 16/12/2026 (audit): who gets a VIP game's lines */
import { createHmac } from 'node:crypto';
const b64u = b => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const sign = (key, s) => b64u(createHmac('sha256', key).update(s).digest()).slice(0, 32);
const setFree = a => { db.prepare("INSERT INTO meta(k,v) VALUES('free',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").run(JSON.stringify(a)); };
const ask = async (b, h = {}) => (await W.fetch(new Request('https://x/q', { method: 'POST', body: JSON.stringify({ g: 'Grand Theft Auto VI', t: [line(60)], w: 0, ...b }), headers: { 'cf-connecting-ip': '7.7.7.' + Math.floor(Math.random() * 200), ...h } }), env, ctx)).json();
const opened = r => r.r.some(x => x[0] === 60) && !r.lock;
const waitFree = () => new Promise(r => setTimeout(r, 61000));
setFree(['other game']);
await waitFree();   // the worker reads the free list again after a minute
let q = await ask({ dev: 'plainuser1' });
assert(q.lock === 1 && !q.r.length, 'a VIP game without VIP: locked');
q = await ask({ dev: 'plainuser2' }, { origin: 'http://127.0.0.1:8080' });
assert(q.lock === 1, 'fake iPhone (Origin http://127.0.0.1 only): locked');
env.IOSKEY = 'i'.repeat(32);
const e = Math.floor(Date.now() / 1000) + 86400;
q = await ask({ dev: 'iphone0001', kt: 'i.' + e + '.' + sign(env.IOSKEY, 'ios|' + e) }, { origin: 'http://127.0.0.1:8080' });
assert(opened(q), 'iPhone app with its ticket: whole library');
q = await ask({ dev: 'iphone0002', kt: 'i.' + e + '.' + sign('wrong key 0000000000000000000000', 'ios|' + e) }, { origin: 'http://127.0.0.1:8080' });
assert(q.lock === 1, 'iPhone ticket signed with another key: locked');
const old = Math.floor(Date.now() / 1000) - 10;
q = await ask({ dev: 'iphone0003', kt: 'i.' + old + '.' + sign(env.IOSKEY, 'ios|' + old) }, { origin: 'http://127.0.0.1:8080' });
assert(q.lock === 1, 'iPhone ticket out of date: locked');
q = await ask({ dev: 'iphone0004', kt: 'i.' + e + '.' + sign(env.IOSKEY, 'ios|' + e) });
assert(q.lock === 1, 'iPhone ticket from a page that is not the iPhone app: locked');
env.IOS_OLD = '1';
q = await ask({ dev: 'iphone0005' }, { origin: 'http://127.0.0.1:8080' });
assert(opened(q), 'IOS_OLD=1 (older iPhone builds, for some days): Origin is enough');
delete env.IOS_OLD;
const ke = Math.floor(Date.now() / 1000) + 3600;
q = await ask({ dev: 'vipdevice1', kt: ke + '.' + sign(env.KEY, 'kt|vipdevice1|' + ke) });
assert(opened(q), 'VIP ticket: whole library');
/* 20/12/2026 ("làm đề xuất"): a VIP machine has no daily cap; every machine counts each line once a day */
const today0 = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
db.prepare("INSERT INTO u(d,n) VALUES(?,?) ON CONFLICT(d) DO UPDATE SET n=excluded.n").run(today0 + '|d|vipdevice1', 45000);
q = await ask({ dev: 'vipdevice1', kt: ke + '.' + sign(env.KEY, 'kt|vipdevice1|' + ke), w: 1 });
assert(opened(q) && !q.cap && q.win.length === 1, 'VIP machine far over the cap: still its line and the lines ahead');
const cnt = d => (db.prepare('SELECT n FROM u WHERE d=?').get(today0 + '|d|' + d) || { n: 0 }).n;
const askD = async (dev, i) => (await W.fetch(new Request('https://x/q', { method: 'POST', body: JSON.stringify({ g: 'Grand Theft Auto VI', dev, kt: ke + '.' + sign(env.KEY, 'kt|' + dev + '|' + ke), t: [line(i)] }), headers: { 'cf-connecting-ip': '7.7.7.' + (i % 200) } }), env, ctx)).json();
for (const i of [30, 31, 32, 33, 34]) await askD('countonce1', i);
await Promise.all(waits);
const c5 = cnt('countonce1'), seenN = db.prepare('SELECT COUNT(*) n FROM us WHERE d=?').get(today0 + '|d|countonce1').n;
assert(seenN === 0, 'no row per line written any more (21/12/2026)');
assert(c5 > 0 && c5 < 60, 'five lines in a row with their lines ahead: each line counted once (' + c5 + ', before ~205)');
await askD('countonce1', 31); await Promise.all(waits);
assert(cnt('countonce1') === c5, 'the same lines again: not counted again');
q = await ask({ dev: 'other game player', g: 'other game', t: ['The storm is coming over the old harbour tonight, stay inside.'] });
assert(q.r.some(x => x[0] === 206), 'a free game: open to everyone');
setFree([]);
await waitFree();
q = await ask({ dev: 'plainuser3', g: 'other game', t: ['The storm is coming over the old harbour tonight, stay inside.'] });
assert(q.lock === 1, 'the shop saved no free game: no game is free (before: every game opened)');
q = await ask({ dev: 'plainuser3', t: ['Continue'], g: 'zz nhan chung' });
assert(!q.lock, 'the shared labels stay open');
// the kho lồng tiếng job (GitHub Actions, branch kho-long-tieng) reads a game's locked lines (16/12/2026)
{
  const { generateKeyPairSync, createSign } = await import('node:crypto');
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  _setJwks([{ ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' }]);
  const B = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const tok = (c = {}) => { const h = B({ alg: 'RS256', kid: 'k1' }), p = B({ iss: 'https://token.actions.githubusercontent.com', aud: 'hongsub-kho', repository: 'nvhnhi96-ui/hong-sub-tv', ref: 'refs/heads/kho-long-tieng', exp: Date.now() / 1000 + 300, ...c }); return h + '.' + p + '.' + createSign('RSA-SHA256').update(h + '.' + p).sign(privateKey, 'base64url'); };
  const gl = async (t, q = 'game=Grand Theft Auto VI&n=3') => { const r = await W.fetch(new Request('https://x/gh/lines?' + q, { headers: t ? { Authorization: 'Bearer ' + t } : {} }), env, ctx); return [r.status, r.status === 200 ? await r.json() : null]; };
  let [st, b] = await gl(tok());
  assert(st === 200 && b.r.length === 3 && b.more === 1 && b.r.every(x => x.length === 5), 'kho lồng tiếng job: first page of locked lines');
  const all = []; let after = 0;
  for (;;) { [st, b] = await gl(tok(), 'game=Grand Theft Auto VI&n=7&after=' + after); all.push(...b.r); after = b.last; if (!b.more) break; }
  const want = db.prepare("SELECT COUNT(*) n FROM l WHERE g='grand theft auto vi' AND kind='s' AND lk=1").get().n;
  assert(all.length === want && want > 20 && all.every((x, i) => !i || x[0] > all[i - 1][0]), 'kho lồng tiếng job: every locked subtitle line once, in order (' + all.length + ')');
  assert((await gl(null))[0] === 403, 'no token: refused');
  assert((await gl(tok({ ref: 'refs/heads/main' })))[0] === 403, 'another branch: refused');
  assert((await gl(tok({ repository: 'someone/else' })))[0] === 403, 'another repository: refused');
  assert((await gl(tok({ aud: 'hongsub-voice' })))[0] === 403, 'token made for the voice store: refused');
  assert((await gl(tok({ exp: Date.now() / 1000 - 5 })))[0] === 403, 'old token: refused');
  const bad = tok().split('.'); bad[1] = B({ iss: 'https://token.actions.githubusercontent.com', aud: 'hongsub-kho', repository: 'nvhnhi96-ui/hong-sub-tv', ref: 'refs/heads/kho-long-tieng', exp: Date.now() / 1000 + 300, x: 1 });
  assert((await gl(bad.join('.')))[0] === 403, 'changed token (signature no longer fits): refused');
  // 21/12/2026: the ready files' job (main branch) reads every game's locked lines; /gk gives a game's key to an open machine
  const gg = async (path, t) => { const r = await W.fetch(new Request('https://x' + path, { headers: t ? { Authorization: 'Bearer ' + t } : {} }), env, ctx); return [r.status, r.status === 200 ? await r.json() : null]; };
  const tm = tok({ ref: 'refs/heads/main' });
  db.exec("CREATE TABLE IF NOT EXISTS gm (g TEXT PRIMARY KEY, gn TEXT, n INTEGER NOT NULL DEFAULT 0, ns INTEGER NOT NULL DEFAULT 0, s3 INTEGER NOT NULL DEFAULT 0, q3 INTEGER NOT NULL DEFAULT 0, hide INTEGER NOT NULL DEFAULT 0)");
  db.exec("INSERT OR REPLACE INTO gm(g,gn,n,ns,s3,q3) SELECT g,'',COUNT(*),0,0,SUM(lk) FROM l GROUP BY g");   // as master.js keeps it
  let [s1, g1] = await gg('/gh/goi-games', tm);
  const gta = s1 === 200 && g1.games.find(x => x.g === 'grand theft auto vi');
  assert(gta && /^[0-9a-f]{32}$/.test(gta.k) && /^[0-9a-f]{32}$/.test(gta.s) && gta.s !== gta.k && gta.v === '0' + GOI_FMT, 'ready files: the games with locked lines, each with its key');
  assert((await gg('/gh/goi-games', tok()))[0] === 403 && (await gg('/gh/goi-games', null))[0] === 403, 'ready files: only the main branch job');
  const allR = []; let aft = 0;
  for (;;) { const [, d] = await gg('/gh/goi-rows?game=Grand Theft Auto VI&n=50&after=' + aft, tm); allR.push(...d.r); aft = d.last; if (!d.more) break; }
  const wantR = db.prepare("SELECT COUNT(*) n FROM l WHERE g='grand theft auto vi' AND lk=1").get().n;
  assert(allR.length === wantR && allR.every(x => x.length === 7), 'ready files: every locked line of the game (' + allR.length + ')');
  const gk = async (b) => { const r = await W.fetch(new Request('https://x/gk', { method: 'POST', body: JSON.stringify(b) }), env, ctx); return r.json(); };
  let k1 = await gk({ g: 'zz nhan chung', dev: 'plainuser3' });
  const shared = g1.games.find(x => x.g === 'zz nhan chung');
  assert(!shared ? k1.none === 1 : k1.k === shared.k, 'ready files: the shared labels\' key for anyone');
  k1 = await gk({ g: 'grand theft auto vi', dev: 'plainuser3' });
  assert(k1.lock === 1 && !k1.k, 'ready files: a VIP game\'s key not given to a plain machine');
  k1 = await gk({ g: 'grand theft auto vi', dev: 'vipdev01' });
  assert(k1.k === gta.k && k1.p === (await import('./src/index.js')).h53('grand theft auto vi').toString(36) + '/0' + GOI_LIVE + '/' && !JSON.stringify(k1).includes(gta.s), 'ready files: the key and the files\' place for a VIP machine');
  const adm0 = await W.fetch(new Request('https://x/admin/wp/tm/who', { method: 'POST', headers: { 'x-hgs-key': env.KEY }, body: JSON.stringify({ game: 'Grand Theft Auto VI', rows: [] }) }), env, ctx);
  await Promise.all(waits.splice(0));
  k1 = await gk({ g: 'grand theft auto vi', dev: 'vipdev01' });
  assert(k1.v !== '0' + GOI_LIVE && k1.v.endsWith(GOI_LIVE) && k1.p.endsWith('/' + k1.v + '/'), 'ready files: a game the shop changed gets a new version (its old files are no longer used)');
}
// 17/12/2026: the lines players saw, with the speaker written on screen (who says what, how far each got)
{
  const post = async (b, ip = '1.2.3.4') => { const r = await W.fetch(new Request('https://x/see', { method: 'POST', body: JSON.stringify(b), headers: { 'cf-connecting-ip': ip } }), env, ctx); return r.json(); };
  const adm = async (p) => { const r = await W.fetch(new Request('https://x/admin/' + p, { headers: { 'x-hgs-key': env.KEY } }), env, ctx); return [r.status, r.status === 200 ? await r.json() : null]; };
  const flush = async () => { while (waits.length) await waits.shift(); };
  let r = await post({ g: 'Grand Theft Auto VI', dev: 'playerA', l: [['LUCIA', 'Anh kia rồi'], ['', 'Jason: Seriously, you look great.'], ['', "Hey, you ready to go? Let's move before the cops show up."], ['Lucia', 'Line number 5 of the story, we go to the beach now.']] });
  await flush();
  assert(r.ok === 1 && r.n === 4, 'see: four lines taken');
  r = await post({ g: 'Grand Theft Auto VI', dev: 'playerA', l: [['lucia', 'Line number 5 of the story, we go to the beach now.'], ['Cal', 'Look, I gotta call Cal back.']] }); await flush();
  r = await post({ g: 'Grand Theft Auto VI', dev: 'playerB', l: [['LUCIA', 'Line number 5 of the story, we go to the beach now.']] }); await flush();
  const sp = db.prepare("SELECT * FROM sp WHERE g='grand theft auto vi' ORDER BY who, k").all();
  assert(sp.length === 4, 'see: one row per line and speaker, nameless line not kept as a speaker line (' + sp.length + ')');
  const l5 = sp.find(x => x.k === trKey('Line number 5 of the story, we go to the beach now.'));
  assert(l5 && l5.who === 'Lucia' && l5.n === 3 && l5.dv === 2, 'see: LUCIA / lucia / Lucia are one name; seen 3 times by 2 players');
  assert(sp.some(x => x.who === 'Jason' && x.en === 'Seriously, you look great.'), 'see: "Jason: ..." written in the line gives the speaker, the name is cut off the line');
  const sd = db.prepare("SELECT * FROM sd WHERE g='grand theft auto vi' ORDER BY n DESC").all();
  assert(sd.length === 2 && sd[0].n === 5 && sd[1].n === 1, 'see: lines seen per player, a line seen again not counted twice');
  assert(!db.prepare('SELECT d FROM sd').all().some(x => /player/.test(x.d)), 'see: the device code itself is not kept');
  assert((await post({ g: '', dev: 'x', l: [['A', 'B c d']] })).ok === 0, 'see: no game, nothing kept');
  let [st, b] = await adm('see?g=Grand Theft Auto VI');
  assert(st === 200 && b.who[0].who === 'Lucia' && b.who[0].lines === 2 && b.players.length === 2 && b.store > 100, 'admin/see: speakers and players');
  const all = []; let aw = '', ak = '';
  for (;;) { [st, b] = await adm('see-rows?g=Grand Theft Auto VI&n=1&aw=' + encodeURIComponent(aw) + '&ak=' + encodeURIComponent(ak)); all.push(...b.r); aw = b.aw; ak = b.ak; if (!b.more) break; }
  assert(all.length === 4, 'admin/see-rows: every line once, page by page');
  assert(all.find(x => x[1].startsWith('Line number 5'))[6] === 5, 'admin/see-rows: the line of the store found (id 5)');
  [st, b] = await adm('see-rows?g=Grand Theft Auto VI&who=LUCIA');
  assert(b.r.length === 2 && b.r.every(x => x[0] === 'Lucia'), 'admin/see-rows: one speaker');
  assert((await W.fetch(new Request('https://x/admin/see?g=x'), env, ctx)).status === 403, 'admin/see: no key, refused');
}
// 21/12/2026: the new search (fuzzy.js): a few letters read wrong, a piece of the line, a name or menu words stuck to it
{
  const { fzBuild, fzForget } = await import('./src/fuzzy.js');
  const G = 'grand theft auto vi', L203 = "Hey, you ready to go? Let's move before the cops show up.";
  const built = await fzBuild(env, 10000);
  assert(built.lines >= 30, 'fz: the index is built from the locked lines (' + built.lines + ')');
  const q = async (t, dev = 'vipdev01') => call('/q', { g: G, dev, t: [t], w: 0 }, '7.7.7.' + (Math.random() * 200 | 0));
  const hit = (r, how) => (r.fm || []).some(m => m[2] === 203 && (!how || m[3].startsWith(how))) && r.r.some(x => x[0] === 203);
  let r = await q("Hey, you raedy to go? Let's mvoe before the cops show up.");
  assert(hit(r, 'w'), 'fz: letters read wrong, the line is found (' + JSON.stringify(r.fm) + ')');
  r = await q("you ready to go? Let's move before the");
  assert(hit(r, 'f'), 'fz: a piece of the line, found (' + JSON.stringify(r.fm) + ')');
  r = await q("SELL BISON (+S Hey, you ready to go? Let's move before the cops show up. REPS 418");
  assert(hit(r, 'i'), 'fz: the line with menu words around it, found (' + JSON.stringify(r.fm) + ')');
  r = await q('Totally different words that no line of this game has at all.');
  assert(!(r.fm || []).length, 'fz: a text no line is near, nothing found');
  r = await q(L203);
  assert(!(r.fm || []).length && r.r.some(x => x[0] === 203), 'fz: the exact line, found the old way (no fm)');
  r = await call('/q', { g: G, dev: 'vipdev01', t: ['First line read badly\n' + "Hey, you raedy to go? Let's mvoe before the cops show up."], w: 0 });
  assert((r.fm || []).some(m => m[0] === 0 && m[1] === 1 && m[2] === 203), 'fz: each line of a text of several lines, with its place');
  // meta noai: the app is told, and what the AI translated there is not stored
  assert(!(await q(L203 + ' ')).na, 'noai: not set, not told');
  db.prepare("INSERT OR REPLACE INTO meta(k,v) VALUES('noai', ?)").run(JSON.stringify({ [G]: 's' }));
  fzForget();
  r = await q('Some other text for the na flag ' + Date.now());
  assert(r.na === 's', 'noai: the app is told (na s)');
  { const pj = async (p, b) => (await W.fetch(new Request('https://x' + p, { method: 'POST', body: JSON.stringify(b) }), env, ctx)).json();
    const kn = await pj('/gk', { g: G, dev: 'vipdev01' }), ln = await pj('/labels', { g: G, dev: 'vipdev01' }), lo = await pj('/labels', { g: 'other game', dev: 'vipdev01' });
    assert((kn.none || kn.na === 's') && ln.na === 's' && !lo.na, 'noai: told with the menu labels and the ready files\' key too (' + JSON.stringify([kn.na, kn.none, ln.na, lo.na]) + ')'); }
  const n0 = db.prepare('SELECT COUNT(*) n FROM l WHERE g=?').get(G).n;
  const add = async items => (await W.fetch(new Request('https://x/add', { method: 'POST', body: JSON.stringify({ game: 'Grand Theft Auto VI', dev: 'fzdev003', items }), headers: { 'cf-connecting-ip': '8.8.4.4' } }), env, ctx)).json();
  let a = await add([{ en: 'Genna be comfortable read wrong by the reader.', vi: 'Sẽ thoải mái', kind: 's', q: 2 }, { en: 'Some Label', vi: 'Nhãn', kind: 'z', q: 2 }]);
  assert(a.full === 1 && db.prepare('SELECT COUNT(*) n FROM l WHERE g=?').get(G).n === n0, 'noai: the AI line is not stored, the label (z not set) goes on (' + JSON.stringify(a) + ')');
  a = await add([{ en: L203, vi: 'Một bản khác cho câu của shop', kind: 's', q: 2 }]);
  assert(!a.full && db.prepare('SELECT COUNT(*) n FROM prop WHERE g=? AND vi_new=?').get(G, 'Một bản khác cho câu của shop').n === 1, 'noai: a new Vietnamese for the shop\'s own line is still a proposal');
  db.prepare("DELETE FROM meta WHERE k='noai'").run(); fzForget();
}
// 19/12/2026: the shop's locked lines kept only here (WordPress no longer has them)
{
  const call = async (p, b) => { const r = await W.fetch(new Request('https://x/admin/' + p, b === undefined ? { headers: { 'x-hgs-key': env.KEY } } : { method: 'POST', body: JSON.stringify(b), headers: { 'x-hgs-key': env.KEY } }), env, ctx); return [r.status, await r.json()]; };
  const G = 'grand theft auto vi';
  let [st, b] = await call('lk', { items: [{ g: G, kind: 's', en: "Hey, you ready to go? Let's move before the cops show up." }, { g: G, kind: 's', en: 'Nothing like this' }, { g: 'other game', kind: 's', en: "Hey, you ready to go? Let's move before the cops show up." }] });
  assert(st === 200 && b.r.length === 1 && b.r[0][0] === 0 && b.r[0][1].startsWith('Này'), 'admin/lk: only the locked line of that game');
  // an open line (id 1, lk 0) of the same sentence: the import locks it here, as a new line, and the open copy goes
  [st, b] = await call('import', { g: G, items: [{ en: line(1), vi: 'Bản khóa 1', who: 'Jason', gd: 'nam', emo: 'Nói to' }, { en: "Hey, you ready to go? Let's move before the cops show up!", vi: 'Này, đi thôi!' }, { en: 'A brand new line of the file.', vi: 'Một câu mới.' }] });
  assert(st === 200 && b.set === 1 && b.added === 2 && b.dropped === 1, 'admin/import: 1 locked line changed, 2 added, the open copy dropped (' + JSON.stringify(b) + ')');
  const l1 = db.prepare("SELECT * FROM l WHERE g=? AND en=?").all(G, line(1));
  assert(l1.length === 1 && l1[0].lk === 1 && l1[0].id >= 20e9 && l1[0].vi === 'Bản khóa 1' && l1[0].emo === 'Nói to', 'admin/import: the line is now locked, with its own id and expression');
  assert(db.prepare('SELECT vi FROM l WHERE id=203').get().vi === 'Này, đi thôi!', 'admin/import: the locked line keeps its id, gets the new text');
  [st, b] = await call('who', { g: G, items: [{ en: 'A brand new line of the file.', who: 'Lucia', gd: 'nu', emo: 'Hỏi' }, { en: line(2), who: 'X' }] });
  assert(b.set === 1 && db.prepare("SELECT who,emo FROM l WHERE en='A brand new line of the file.'").get().who === 'Lucia', 'admin/who: only locked lines');
  [st, b] = await call('emo', { r: [[203, 'Hét']] });
  assert(b.set === 1 && db.prepare('SELECT emo FROM l WHERE id=203').get().emo === 'Hét', 'admin/emo by id');
  [st, b] = await call('rows?g=' + encodeURIComponent(G) + '&lk=1&n=2');
  assert(b.r.length === 2 && b.more === 1 && b.r.every(x => x[7] === 1), 'admin/rows: locked lines, page by page');
  [st, b] = await call('gcount');
  assert(b.r.find(x => x.g === G).s >= 30, 'admin/gcount');
  [st, b] = await call('has', { ids: [203, 1, 2, 7] });
  assert(b.ids.sort().join() === '203,7', 'admin/has: locked lines only (' + b.ids + ')');
  [st, b] = await call('rename', { from: G, to: 'other game' });
  assert(b.moved > 0 && db.prepare("SELECT COUNT(*) n FROM l WHERE g=? AND kind='s' AND lk=1").get(G).n === 0, 'admin/rename: locked lines move');
  [st, b] = await call('purge', { g: 'other game' });
  assert(b.deleted > 0 && db.prepare("SELECT COUNT(*) n FROM l WHERE g='other game' AND kind='s' AND lk=1").get().n === 0 && db.prepare("SELECT COUNT(*) n FROM l WHERE g='other game'").get().n > 0, 'admin/purge: locked lines only');
  assert((await W.fetch(new Request('https://x/admin/reset', { method: 'POST', headers: { 'x-hgs-key': env.KEY } }), env, ctx)).status === 410, 'admin/reset is gone');
  assert((await W.fetch(new Request('https://x/admin/lk', { method: 'POST', body: '{}' }), env, ctx)).status === 403, 'admin/lk: no key, refused');
}

/* 23/12/2026 (shop: "LÀM 5, 1"): the calls per route and kind of caller, counted for 2 days (index.js, RT) */
if (Date.now() < Date.parse('2026-12-26T00:00:00+07:00')) {
  const { uaClass } = await import('./src/index.js');
  const WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) H\u00c3\u00b3ngSub/1.0.765 Chrome/130.0.0.0 Electron/33.2.0 Safari/537.36';   // "HóngSub" as the header's bytes read it
  const kinds = [
    [WIN, 'win'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) HongSub/1.0.763 Chrome/130.0.0.0 Electron/33.2.0 Safari/537.36', 'mac'],
    ['Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36', 'android-app'],
    ['Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36', 'android-web'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148', 'ios-app'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', 'ios-web'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)', 'ios-app'],
    ['Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.5) AppleWebKit/537.36 (KHTML, like Gecko) 85.0.4183.93/6.5 TV Safari/537.36', 'tv-samsung'],
    ['Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/108.0.5359.211 Safari/537.36 WebAppManager', 'tv-lg'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36', 'web'],
    ['Dalvik/2.1.0 (Linux; U; Android 14; SM-S918B Build/UP1A.231005.007)', 'android-native'], ['okhttp/4.12.0', 'android-native'], ['HongSub/1244 CFNetwork/1568.200.51 Darwin/24.1.0', 'ios-native'],
    ['WordPress/6.7; https://honggame.store', 'server'], ['', 'none'],
  ];
  assert(kinds.every(([ua, k]) => uaClass(ua) === k), 'route count: the kind of caller is told from its browser part (' + kinds.filter(([ua, k]) => uaClass(ua) !== k).map(x => x[1] + '=' + uaClass(x[0])).join() + ')');
  const day = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  const got = n => (db.prepare('SELECT n FROM u WHERE d=?').get(day + '|r|' + n) || { n: 0 }).n;
  const home = () => W.fetch(new Request('https://x/'), env, ctx);
  env.RT_MS = 0;
  await home(); await home(); await Promise.all(waits);   // what the tests above left waiting is written
  const a0 = got('c|q|win'), v0 = got('v|win|1.0.765'), d0 = got('x|q.d1'), t0 = got('x|q.texts'), o0 = got('c|options|web'), n0 = got('c|other|none');
  const ask = () => W.fetch(new Request('https://x/q', { method: 'POST', body: JSON.stringify({ g: 'game three', dev: 'vipdev01', t: ['We need to get out of here right now.', 'A line nobody has in any store at all, friend.'], w: 0 }), headers: { 'cf-connecting-ip': '9.9.9.9', 'user-agent': WIN } }), env, ctx);
  const r1 = await (await ask()).json();
  assert(Array.isArray(r1.r), 'route count: /q still answers');
  await ask();   // the same question again: from memory
  await W.fetch(new Request('https://x/q', { method: 'OPTIONS', headers: { 'user-agent': kinds.find(x => x[1] === 'web')[0] } }), env, ctx);
  await W.fetch(new Request('https://x/nothing-here'), env, ctx);
  await home(); await Promise.all(waits);
  assert(got('c|q|win') === a0 + 2 && got('v|win|1.0.765') === v0 + 2, 'route count: 2 calls of /q from the Windows app 1.0.765 (' + [got('c|q|win') - a0, got('v|win|1.0.765') - v0] + ')');
  assert(got('x|q.d1') === d0 + 1 && got('x|q.texts') === t0 + 2 && got('x|q.mem') >= 1, 'route count: the second /q came from memory, the first read D1 with 2 texts (' + [got('x|q.d1') - d0, got('x|q.texts') - t0, got('x|q.mem')] + ')');
  assert(got('c|options|web') === o0 + 1 && got('c|other|none') === n0 + 1, 'route count: a preflight and an unknown path are counted');
  const rd = await W.fetch(new Request('https://x/admin/wp/kho/idcount', { method: 'POST', headers: { 'x-hgs-key': env.KEY }, body: JSON.stringify({ routestat: day }) }), env, ctx), ro = await rd.json();
  assert(rd.status === 200 && ro.day === day && ro.rows.some(x => x[0] === 'c|q|win' && x[1] === a0 + 2) && ro.rows.every(x => !String(x[0]).includes(day)), 'route count: read with kho/idcount {routestat}');
  const us = await (await W.fetch(new Request('https://x/admin/wp/kho/idcount', { method: 'POST', headers: { 'x-hgs-key': env.KEY }, body: JSON.stringify({ usestat: day }) }), env, ctx)).json();
  assert(us.top.every(x => x[0] !== 'r') && us.all.every(x => x.k !== 'r'), 'route count: the machines\' daily counts (usestat) do not show the route rows');
  assert((await (await W.fetch(new Request('https://x/admin/wp/kho/idcount', { method: 'POST', headers: { 'x-hgs-key': env.KEY }, body: JSON.stringify({ routestat: 'x' }) }), env, ctx)).json()).err === 'day', 'route count: a bad day is refused');
  /* a failing write keeps the counts for the next try, and never fails the call */
  const batch = DB.batch; let broke = 0; DB.batch = async a => { if (a.some(s => /\|r\|/.test(String(s.p[0])))) { broke++; throw new Error('D1 down'); } return batch(a); };
  const b0 = got('c|home|none');
  const h1 = await home(); await home(); await Promise.all(waits.map(p => Promise.resolve(p).catch(() => {})));
  DB.batch = batch;
  await home(); await Promise.all(waits.map(p => Promise.resolve(p).catch(() => {})));
  assert(h1.status === 200 && broke >= 1 && got('c|home|none') >= b0 + 2, 'route count: a failed write is tried again, the call is answered (' + [broke, got('c|home|none') - b0] + ')');
  delete env.RT_MS;
}
console.log('all passed');
