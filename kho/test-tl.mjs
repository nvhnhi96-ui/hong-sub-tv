// node kho/test-tl.mjs : the tl lookup (src/tl.js, 28/12/2026) on Node's own SQLite in place of D1
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import W, { upserts, _setJwks } from './src/index.js';
import { tlMigrate, tlPick, tlKeys } from './src/tl.js';
import { ensureM, ADMIN } from './src/master.js';
const assert = (c, m) => { if (!c) { console.error('FAIL', m); process.exit(1); } else console.log('ok  ', m); };
const db = new DatabaseSync(':memory:');
class St { constructor(sql) { this.sql = sql; this.p = []; } bind(...a) { this.p = a; return this; }
  _run() { const s = db.prepare(this.sql); const ro = /^\s*(SELECT|WITH)/i.test(this.sql) || /\bRETURNING\b/i.test(this.sql); if (ro) return { results: s.all(...this.p), meta: {} }; const r = s.run(...this.p); return { results: [], meta: { changes: Number(r.changes) } }; }
  async all() { return this._run(); } async run() { return this._run(); }
  async first(c) { const r = this._run().results[0]; return r == null ? null : c ? r[c] : r; } }
const DB = { prepare: s => new St(s), batch: async a => a.map(s => s._run()), exec: async q => { db.exec(q); } };
const env = { DB, KEY: 'k'.repeat(30), WP: 'https://wp.test/tm/cf/', CNT_MS: 0 }, ctx = { waitUntil: () => {} };
globalThis.fetch = async () => new Response(JSON.stringify({ ok: true, d: [], games: [] }));
db.exec(eval(readFileSync(new URL('./src/index.js', import.meta.url), 'utf8').match(/const SCHEMA = ("[^\n]*");/)[1]));
await ensureM(env);
db.exec("INSERT OR REPLACE INTO meta(k,v) VALUES('free','[\"grand theft auto vi\"]')");
db.exec("CREATE TABLE IF NOT EXISTS tl (g TEXT NOT NULL, gn TEXT, lid TEXT NOT NULL, v INTEGER NOT NULL DEFAULT 0, sc TEXT, ord INTEGER, en TEXT, vi TEXT, who TEXT, gd TEXT, emo TEXT, gs INTEGER, t TEXT, PRIMARY KEY (g, lid, v)) WITHOUT ROWID; CREATE INDEX IF NOT EXISTS tl_ord ON tl(g, ord);");
const G = 'grand theft auto vi';
// a script: three scenes and passers-by, "Okay. I'm done." said three ways (as GTA VI's tl: ord 1699, 1771, 272145)
const S = [];
const add = (en, vi, who) => S.push([S.length + 1, en, vi, who]);
for (let i = 0; i < 30; i++) add(`Filler line number ${i} of the first part, nothing here.`, `Câu đệm ${i}.`, 'Người lạ');
add('Grab the bag and get in the car.', 'Lấy túi rồi lên xe.', 'Lucia Caminos'); add("Okay. I'm done.", 'Rồi, anh thôi.', 'Jason Duval'); add('Drive.', 'Chạy đi.', 'Lucia Caminos');
for (let i = 30; i < 60; i++) add(`Filler line number ${i} of the first part, nothing here.`, `Câu đệm ${i}.`, 'Người lạ');
add('You want another round?', 'Anh muốn thêm ván nữa không?', 'Jason Duval'); add("Okay. I'm done.", 'Rồi, em thôi.', 'Lucia Caminos');
for (let i = 60; i < 90; i++) add(`Filler line number ${i} of the first part, nothing here.`, `Câu đệm ${i}.`, 'Người lạ');
add('Hey! Watch where you are going, idiot!', 'Ê! Nhìn đường coi, đồ ngốc!', 'Người đi đường nam 0482'); add("Okay! I'm done!", 'Rồi, tao thôi!', 'Người đi đường nam 0482');
for (let i = 90; i < 200; i++) add(`Filler line number ${i} of the first part, nothing here.`, `Câu đệm ${i}.`, 'Người lạ');
const ins = db.prepare('INSERT INTO tl(g,gn,lid,v,ord,en,vi,who,gd,emo,gs) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
S.forEach(([o, en, vi, who]) => ins.run(G, 'Grand Theft Auto VI', 'L' + o, 0, o, en, vi, who, '', '', 0));
// l: one line per sentence, as now (the first met)
const seen = new Set(), L = []; S.forEach(([o, en, vi, who]) => { const k = en.toLowerCase().replace(/[^a-z0-9]+/g, ''); if (!seen.has(k)) { seen.add(k); L.push([L.length + 1, G, 's', en, vi, who, '', 1, 1]); } });
await DB.batch(upserts(env, L));
const call = async b => (await W.fetch(new Request('https://x/q', { method: 'POST', body: JSON.stringify({ g: 'Grand Theft Auto VI', dev: 'd' + Math.random(), ...b }), headers: { 'cf-connecting-ip': '10.0.0.' + Math.floor(Math.random() * 250) } }), env, ctx)).json();

let r = await call({ t: ["Okay. I'm done."], tl: 1, sp: ['Jason'], po: [32] });
assert(!r.tl, 'before the cron added tl\'s key and index: no tl answer, the rest as before');
assert(r.r.some(x => x[3] === 'Rồi, anh thôi.'), 'and l\'s line is still there');
for (let i = 0; i < 5; i++) { const m = await tlMigrate(env, 100); if (m.done) break; }
assert(db.prepare("SELECT v FROM meta WHERE k='tlhk'").get().v === 'done' && db.prepare("SELECT COUNT(*) n FROM tl WHERE hk IS NULL").get().n === 0, 'the cron fills tl.hk and makes the index, then stops');
assert(db.prepare("SELECT name FROM sqlite_master WHERE name='tl_hk'").get(), 'index tl_hk is there');
r = await call({ t: ["Okay. I'm done."], sp: ['Jason'], po: [31] });
assert(!r.tl, 'an app that does not ask for tl gets the answer as before');
r = await call({ t: ["Okay. I'm done."], tl: 1, sp: ['Jason'], po: [31] });
assert(r.tl[0][3] === 'Rồi, anh thôi.' && r.tl[0][2] === 32 && r.tl[0][4] === 'Jason Duval', 'Jason to Lucia (line before: the bag): "Rồi, anh thôi."');
assert(r.tw && r.tw[0][0] === 32 && r.tw[0][1][0][0] === 33 && r.tw[0][1][0][2] === 'Chạy đi.', 'with the next rows of tl, in order');
r = await call({ t: ["Okay. I'm done."], tl: 1, sp: ['Lucia'], po: [64] });
assert(r.tl[0][3] === 'Rồi, em thôi.' && r.tl[0][2] === 65, 'Lucia to Jason: "Rồi, em thôi."');
r = await call({ t: ["Okay! I'm done!"], tl: 1, po: [96] });
assert(r.tl[0][3] === 'Rồi, tao thôi!' && r.tl[0][2] === 97, 'a passer-by, no name: "Rồi, tao thôi!"');
r = await call({ t: ["Jason: Okay. I'm done."], tl: 1, po: [31] });
assert(r.tl[0][3] === 'Rồi, anh thôi.', 'the name shown on screen ("Jason: ...") is used when the app sends none');
r = await call({ t: ["Okay. I'm done."], tl: 1, po: [150] });
assert(r.tl[0][2] === 0 && r.tl[0][8].join() === '32,65,97' && !r.tw, 'the line before does not fit: not sure, l\'s line, the places told');
r = await call({ t: ["Okay. I'm done."], tl: 1 });
assert(r.tl[0][2] === 0 && r.r.some(x => x[3] === 'Rồi, anh thôi.'), 'no name, no line before: l\'s line');
r = await call({ t: ['Drive.'], tl: 1, po: r.tl[0][8] });
assert(r.tl[0][2] === 33 && r.tl[0][3] === 'Chạy đi.', 'the next line tells the place');
r = await call({ t: ['Grab the bag and get in the car.'], tl: 1 });
assert(r.tl[0][2] === 31 && r.tl[0][7] === 1 && r.tw[0][1][0][2] === 'Rồi, anh thôi.', 'a line said one way: its row, and the scene\'s next rows (the app finds "Okay. I\'m done." there)');
r = await call({ t: ['This line is in no table at all, really nowhere.'], tl: 1 });
assert(!r.tl.length, 'a line not in tl: no tl answer');
assert(tlPick([{ ord: 5, vi: 'A', who: 'Jason' }, { ord: 9, vi: 'B', who: 'Lucia' }], 'Lucia', []).r.ord === 9, 'only the name: the speaker\'s own row when the speaker says it one way');
assert(tlKeys("Okay. I'm donne.").join() === 'okayimdonne', 'a text is not looked for sentence by sentence in tl');
r = await call({ t: ["Okay. I'm done."], tl: 1, pk: ['Hey! Watch where you are going, idiot!', 'Filler line number 89 of the first part, nothing here.'] });
assert(r.tl[0][2] === 97 && r.tl[0][3] === 'Rồi, tao thôi!' && r.tl[0][7] === 4, 'no place, but the line read just before (pk): the row just after it');
r = await call({ t: ["Okay. I'm done."], tl: 1, pk: ['Filler line number 5 of the first part, nothing here.'] });
assert(r.tl[0][2] === 0, 'a line read before that is not just before any of its rows: still not sure');
const [st] = await ADMIN['tm/lines'](env, { game: 'Grand Theft Auto VI', items: [{ lid: 'NEW1', v: 0, ord: 500, en: 'A brand new line for the script.', vi: 'Một câu mới.', who: 'Jason Duval' }] });
r = await call({ t: ['A brand new line for the script.'], tl: 1 });
assert(st === 200 && r.tl[0][2] === 500 && r.tl[0][3] === 'Một câu mới.', 'a line the shop adds to tl later has its key and is found');
// the voice job (branch kho-long-tieng) reads the script by ord, so the wordings only in tl get a voice too
{
  const { generateKeyPairSync, createSign } = await import('node:crypto');
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  _setJwks([{ ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' }]);
  const B = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const tok = (c = {}) => { const h = B({ alg: 'RS256', kid: 'k1' }), p = B({ iss: 'https://token.actions.githubusercontent.com', aud: 'hongsub-kho', repository: 'nvhnhi96-ui/hong-sub-tv', ref: 'refs/heads/kho-long-tieng', exp: Date.now() / 1000 + 300, ...c }); return h + '.' + p + '.' + createSign('RSA-SHA256').update(h + '.' + p).sign(privateKey, 'base64url'); };
  const gl = async (q, t = tok()) => { const r = await W.fetch(new Request('https://x/gh/lines?' + q, { headers: { Authorization: 'Bearer ' + t } }), env, ctx); return [r.status, r.status === 200 ? await r.json() : null]; };
  const all = []; let after = 0, b;
  for (;;) { [, b] = await gl('game=Grand Theft Auto VI&tl=1&n=37&after=' + after); all.push(...b.r); after = b.last; if (!b.more) break; }
  const want = db.prepare('SELECT COUNT(*) n FROM tl WHERE g=?').get(G).n;
  assert(all.length === want && all.every((x, i) => x.length === 5 && (!i || x[0] > all[i - 1][0])), 'voice job: every row of tl once, in order (' + all.length + ')');
  assert(['Rồi, anh thôi.', 'Rồi, em thôi.', 'Rồi, tao thôi!'].every(v => all.some(x => x[2] === v)), 'voice job: the three wordings of "Okay. I\'m done." are all there');
  assert((await gl('game=Grand Theft Auto VI&tl=1', tok({ ref: 'refs/heads/other' })))[0] === 403, 'voice job: another branch refused');
}
console.log('all ok');
