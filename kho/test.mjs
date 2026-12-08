// node kho/test.mjs : the worker on Node's own SQLite in place of D1, WordPress faked
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import W, { upserts, sync, trKey } from './src/index.js';
const assert = (c, m) => { if (!c) { console.error('FAIL', m); process.exit(1); } else console.log('ok  ', m); };

const db = new DatabaseSync(':memory:');
// the worker makes its tables itself
class St { constructor(sql) { this.sql = sql; this.p = []; } bind(...a) { this.p = a; return this; }
  _run() { const s = db.prepare(this.sql); const ro = /^\s*(SELECT|WITH)/i.test(this.sql); if (ro) return { results: s.all(...this.p), meta: {} }; const r = s.run(...this.p); return { results: [], meta: { changes: Number(r.changes) } }; }
  async all() { return this._run(); } async run() { return this._run(); } }
const DB = { prepare: s => new St(s), batch: async a => a.map(s => s._run()), exec: async q => { db.exec(q); } };
const waits = [];
const env = { DB, KEY: 'k'.repeat(30), WP: 'https://wp.test/tm/cf/' };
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
let chgs = [];
globalThis.fetch = async (url, o) => {
  assert(o.headers['x-hgs-key'] === env.KEY, 'WordPress asked with the key');
  const u = new URL(url), p = u.pathname.split('/').pop(), after = +u.searchParams.get('after');
  const body = p === 'head' ? { db: true, maxid: 204, maxchg: 0 }
    : p === 'rows' ? (() => { const r = rows.filter(x => x[0] > after).slice(0, 150); return { rows: r, last: r.length ? r[r.length - 1][0] : after, more: rows.filter(x => x[0] > after).length > 150 }; })()
    : { up: chgs.filter(c => c.c > after && c.row).map(c => c.row), del: chgs.filter(c => c.c > after && !c.row).map(c => c.id), last: Math.max(after, ...chgs.map(c => c.c)), more: false };
  return new Response(JSON.stringify(body), { status: 200 });
};
console.log(await sync(env, 5000));
assert(db.prepare('SELECT COUNT(*) n FROM l').get().n === 204, 'whole store copied');
chgs = [{ c: 1, row: [3, 'grand theft auto vi', 's', line(3), 'SỬA', 'Jason', 'male', 1, 1] }, { c: 2, id: 4 }];
console.log(await sync(env, 5000));
assert(db.prepare('SELECT vi FROM l WHERE id=3').get().vi === 'SỬA', 'a changed line follows');
assert(!db.prepare('SELECT id FROM l WHERE id=4').get(), 'a deleted line goes');

const call = async (path, b, ip = '1.2.3.4') => (await W.fetch(new Request('https://x' + path, { method: 'POST', body: JSON.stringify(b), headers: { 'cf-connecting-ip': ip, 'content-type': 'text/plain' } }), env, ctx)).json();
let r = await call('/q', { g: 'Grand Theft Auto VI', dev: 'd1', t: ['Jason: ' + line(10)] });
assert(r.r.some(x => x[0] === 10), 'exact line found under "NAME:"');
assert(r.r.filter(x => x[0] > 10 && x[0] <= 40).length === 30, 'and the 30 lines after it');
assert(!r.r.some(x => x[2].includes('Khác')), 'never another game\'s line');
r = await call('/q', { g: 'grand theft auto vi', dev: 'd1', t: [line(150).replace('before', 'befure')] });
assert(r.r.some(x => x[0] === 150), 'a misread letter still finds the line');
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
const res = await W.fetch(new Request('https://x/admin/stat'), env, ctx); assert(res.status === 403, 'admin needs the key');
console.log('all passed');
