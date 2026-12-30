// node kho/test-compat.mjs : the server before the tl change (OLD=<dir of the old kho>) and after it, on the same data:
// every request an older app sends (no tl, no sp/po/pk: Windows/Mac/Android/web page, iPhone page, /which, /labels,
// /pack, /gk) gets the same answer from both. 28/12/2026, before the kho tl change went live.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
const OLD = process.env.OLD; if (!OLD) { console.log('skip: OLD not set'); process.exit(0); }
const assert = (c, m) => { if (!c) { console.error('FAIL', m); process.exit(1); } else console.log('ok  ', m); };
globalThis.fetch = async () => new Response(JSON.stringify({ ok: true, d: [], games: [] }));
async function mk(dir, tl) {
  const db = new DatabaseSync(':memory:');
  class St { constructor(sql) { this.sql = sql; this.p = []; } bind(...a) { this.p = a; return this; }
    _run() { const s = db.prepare(this.sql); const ro = /^\s*(SELECT|WITH)/i.test(this.sql) || /\bRETURNING\b/i.test(this.sql); if (ro) return { results: s.all(...this.p), meta: {} }; const r = s.run(...this.p); return { results: [], meta: { changes: Number(r.changes) } }; }
    async all() { return this._run(); } async run() { return this._run(); }
    async first(c) { const r = this._run().results[0]; return r == null ? null : c ? r[c] : r; } }
  const DB = { prepare: s => new St(s), batch: async a => a.map(s => s._run()), exec: async q => { db.exec(q); } };
  const env = { DB, KEY: 'k'.repeat(30), WP: 'https://wp.test/tm/cf/', CNT_MS: 0, IOS_OLD: '1' }, ctx = { waitUntil: () => {} };
  const M = await import(dir + '/src/index.js?' + Math.random()), MS = await import(dir + '/src/master.js?' + Math.random());
  db.exec(eval(readFileSync(dir + '/src/index.js', 'utf8').match(/const SCHEMA = ("[^\n]*");/)[1]));
  await MS.ensureM(env);
  db.exec("INSERT OR REPLACE INTO meta(k,v) VALUES('free','[\"grand theft auto vi\",\"skyrim\"]')");
  db.exec("CREATE TABLE IF NOT EXISTS tl (g TEXT NOT NULL, gn TEXT, lid TEXT NOT NULL, v INTEGER NOT NULL DEFAULT 0, sc TEXT, ord INTEGER, en TEXT, vi TEXT, who TEXT, gd TEXT, emo TEXT, gs INTEGER, t TEXT, PRIMARY KEY (g, lid, v)) WITHOUT ROWID; CREATE INDEX IF NOT EXISTS tl_ord ON tl(g, ord);");
  const G = 'grand theft auto vi', S = [];
  const add = (en, vi, who) => S.push([S.length + 1, en, vi, who]);
  for (let i = 0; i < 40; i++) add(`Filler line ${i}, nothing here.`, `Câu đệm ${i}.`, 'Người lạ');
  add('Grab the bag.', 'Lấy túi.', 'Lucia Caminos'); add("Okay. I'm done.", 'Rồi, anh thôi.', 'Jason Duval');
  add('Another round?', 'Thêm ván nữa?', 'Jason Duval'); add("Okay. I'm done.", 'Rồi, em thôi.', 'Lucia Caminos');
  add("Okay! I'm done!", 'Rồi, tao thôi!', 'Người đi đường nam 0482');
  const ins = db.prepare('INSERT INTO tl(g,gn,lid,v,ord,en,vi,who,gd,emo,gs) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
  S.forEach(([o, en, vi, who]) => ins.run(G, 'Grand Theft Auto VI', 'L' + o, 0, o, en, vi, who, '', '', 0));
  const seen = new Set(), L = []; S.forEach(([o, en, vi, who]) => { const k = en.toLowerCase().replace(/[^a-z0-9]+/g, ''); if (!seen.has(k)) { seen.add(k); L.push([L.length + 1, G, 's', en, vi, who, '', 1, 1]); } });
  ['Fus Ro Dah!', 'I used to be an adventurer like you.', 'Then I took an arrow in the knee.'].forEach((en, i) => L.push([L.length + 1, 'skyrim', 's', en, 'Câu Skyrim ' + i, i ? 'Lính gác' : '', '', 1, 1]));
  await DB.batch(M.upserts(env, L));
  if (tl) { const T = await import(dir + '/src/tl.js?' + Math.random()); for (let i = 0; i < 9; i++) { const m = await T.tlMigrate(env, 20); if (m.done) break; } }
  return async (path, body, hd = {}) => {
    const init = body ? { method: 'POST', body: JSON.stringify(body) } : {};
    const r = await M.default.fetch(new Request('https://x' + path, { ...init, headers: { 'cf-connecting-ip': '10.0.0.7', 'user-agent': 'Mozilla/5.0 (Windows NT 10.0) Chrome/120 Safari/537', ...hd } }), env, ctx);
    return r.status + ' ' + (await r.text());
  };
}
const oldC = await mk(OLD, false), newC = await mk(new URL('.', import.meta.url).pathname.replace(/\/$/, ''), true);
const iph = { origin: 'http://127.0.0.1:8080', 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148' };
const and = { 'user-agent': 'Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120 Mobile Safari/537.36' };
const cases = [
  ['/q, Windows app, one line', '/q', { g: 'Grand Theft Auto VI', dev: 'd1', t: ["Okay. I'm done."] }],
  ['/q, several lines, one unknown', '/q', { g: 'Grand Theft Auto VI', dev: 'd1', t: ["Okay. I'm done.", 'Grab the bag.', 'Nobody says this.'] }],
  ['/q, the name on screen', '/q', { g: 'Grand Theft Auto VI', dev: 'd1', t: ["Jason: Okay. I'm done."] }],
  ['/q, another game', '/q', { g: 'Skyrim', dev: 'd1', t: ['Fus Ro Dah!', 'Then I took an arrow in the knee.'] }],
  ['/q, no game', '/q', { dev: 'd1', t: ['Fus Ro Dah!'] }],
  ['/q, iPhone page', '/q', { g: 'Grand Theft Auto VI', dev: 'i1', t: ["Okay. I'm done.", "Okay! I'm done!"] }, iph],
  ['/q, Android', '/q', { g: 'Skyrim', dev: 'a1', t: ['I used to be an adventurer like you.'] }, and],
  ['/which', '/which', { dev: 'd1', t: ["Okay. I'm done.", 'Fus Ro Dah!'] }],
  ['/labels', '/labels', { g: 'Grand Theft Auto VI', dev: 'd1' }],
  ['/pack GTA VI', '/pack?g=Grand%20Theft%20Auto%20VI', null],
  ['/pack Skyrim, iPhone', '/pack?g=Skyrim', null, iph],
  ['/gk', '/gk', { g: 'Grand Theft Auto VI', dev: 'd1' }],
  ['/ home', '/', null],
];
for (const [name, p, b, h] of cases) {
  const a = await oldC(p, b, h), n = await newC(p, b, h);
  if (a !== n) { console.error('old:', a.slice(0, 600)); console.error('new:', n.slice(0, 600)); }
  assert(a === n, name + ': the same answer (' + a.slice(0, 3) + ', ' + a.length + ' bytes)');
}
