// node kho/test-tvc.mjs : the patch colours by TV model (src/tvc.js), through the worker, on Node's own SQLite in place of D1
import { DatabaseSync } from 'node:sqlite';
import W from './src/index.js';
import { tvName } from './src/tvc.js';
const assert = (c, m) => { if (!c) { console.error('FAIL', m); process.exit(1); } else console.log('ok  ', m); };
const db = new DatabaseSync(':memory:');
class St { constructor(sql) { this.sql = sql; this.p = []; } bind(...a) { this.p = a; return this; }
  _run() { let q = this.sql, p = this.p; const s = db.prepare(q); const ro = /^\s*(SELECT|WITH)/i.test(q) || /\bRETURNING\b/i.test(q); return ro ? { results: s.all(...p), meta: {} } : (s.run(...p), { results: [], meta: {} }); }
  async all() { return this._run(); } async run() { return this._run(); }
  async first(c) { const r = this._run().results[0]; return r == null ? null : c ? r[c] : r; } }
const env = { DB: { prepare: (s) => new St(s), batch: async (a) => a.map((s) => s._run()), exec: async (q) => { db.exec(q); } }, KEY: 'k'.repeat(30) };
const ctx = { waitUntil: () => {} };
const get = async (n) => (await W.fetch(new Request('https://x/tvc?n=' + encodeURIComponent(n)), env, ctx)).json();
const put = async (b, ip) => { const r = await W.fetch(new Request('https://x/tvc', { method: 'POST', body: typeof b === 'string' ? b : JSON.stringify(b), headers: { 'cf-connecting-ip': ip } }), env, ctx); return [r.status, await r.json()]; };
const P = (v) => Array(9).fill(v);
assert(tvName(' sony  bravia bf1 ') === 'SONY BRAVIA BF1' && tvName('TV') === '' && tvName('TV phòng khách') === '', 'only a model (letters and a number) is a name');
assert((await get('Sony BRAVIA BF1')).n === 0, 'a TV nobody measured: n 0');
assert((await put({ n: 'Sony BRAVIA BF1', m: 'h', p: P(1.2) }, '1.1.1.1'))[0] === 200, 'a pick is taken');
let r = await get('sony bravia bf1'); assert(r.n === 1 && r.m === 'h' && r.p.length === 9 && r.p[0] === 1.2, 'the next customer gets it');
for (const b of ['x', { n: 'Sony BRAVIA BF1', m: 'x', p: P(1) }, { n: 'Sony BRAVIA BF1', m: 'h', p: P(9) }, { n: 'Sony BRAVIA BF1', m: 'h', p: [1] }, { n: 'a', m: 'h', p: P(1) }, 'null']) assert((await put(b, '9.9.9.9'))[0] === 400, 'refused: ' + JSON.stringify(b).slice(0, 50));
for (let i = 0; i < 6; i++) await put({ n: 'Sony BRAVIA BF1', m: 'h', p: P(1.3) }, '2.2.2.' + i);
for (let i = 0; i < 30; i++) await put({ n: 'Sony BRAVIA BF1', m: 't', p: P(3) }, '6.6.6.6');
r = await get('Sony BRAVIA BF1'); assert(r.m === 'h' && r.p[4] === 1.3, 'thirty wrong ones from one house change nothing: ' + JSON.stringify(r));
let last = 0; for (let i = 0; i < 20; i++) last = (await put({ n: 'TCL MODEL ' + i, m: 'h', p: P(1) }, '7.7.7.7'))[0]; assert(last === 429, 'one connection: at most 12 a day');
for (let i = 0; i < 60; i++) await put({ n: 'LG OLED55C3', m: 't', p: P(1 + (i % 3) / 100) }, '3.3.' + i + '.1');
assert(db.prepare("SELECT COUNT(*) n FROM tvc WHERE n='LG OLED55C3'").get().n === 40, 'at most 40 kept a model');
const cols = db.prepare('PRAGMA table_info(tvc)').all().map((c) => c.name).join(); assert(cols === 'id,n,m,p,d', 'nothing about the person is kept: ' + cols);
console.log('all ok');
