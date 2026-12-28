// node kho/tl-bench.mjs <x.json>: the tl lookup (src/tl.js) on a whole game's script, on Node's own SQLite in place of D1.
// x.json: [[ord, {lid, en, vi, who, gd, emo, gs}], ...] (the game's lines in order). Not part of the tests (big data).
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import W, { upserts, trKey, hk } from './src/index.js';
import { tlMigrate, vnorm, first } from './src/tl.js';
import { ensureM } from './src/master.js';
import { fzBuild } from './src/fuzzy.js';

const X = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const G = 'grand theft auto vi';
const db = new DatabaseSync(':memory:');
let READ = 0;
class St { constructor(sql) { this.sql = sql; this.p = []; } bind(...a) { this.p = a; return this; }
  _run() { const s = db.prepare(this.sql); const ro = /^\s*(SELECT|WITH)/i.test(this.sql) || /\bRETURNING\b/i.test(this.sql); if (ro) { const r = s.all(...this.p); return { results: r, meta: {} }; } const r = s.run(...this.p); return { results: [], meta: { changes: Number(r.changes) } }; }
  async all() { return this._run(); } async run() { return this._run(); }
  async first(c) { const r = this._run().results[0]; return r == null ? null : c ? r[c] : r; } }
const DB = { prepare: s => new St(s), batch: async a => a.map(s => s._run()), exec: async q => { db.exec(q); } };
const env = { DB, KEY: 'k'.repeat(30), WP: 'https://wp.test/tm/cf/', CNT_MS: 0 };
const ctx = { waitUntil: () => {} };
globalThis.fetch = async url => String(url).includes('/vip/khofree') ? new Response(JSON.stringify({ ok: true, games: ['Grand Theft Auto VI'] })) : new Response(JSON.stringify({ ok: true, d: [] }));

/* the store: l as now (one line per English sentence: the first one met), tl as the live store has it (no hk yet) */
db.exec(eval(readFileSync(new URL('./src/index.js', import.meta.url), 'utf8').match(/const SCHEMA = ("[^\n]*");/)[1]));
await ensureM(env);
db.exec("INSERT OR REPLACE INTO meta(k,v) VALUES('free','[\"grand theft auto vi\"]')");
db.exec("CREATE TABLE IF NOT EXISTS tl (g TEXT NOT NULL, gn TEXT, lid TEXT NOT NULL, v INTEGER NOT NULL DEFAULT 0, sc TEXT, ord INTEGER, en TEXT, vi TEXT, who TEXT, gd TEXT, emo TEXT, gs INTEGER, t TEXT, PRIMARY KEY (g, lid, v)) WITHOUT ROWID; CREATE INDEX IF NOT EXISTS tl_ord ON tl(g, ord); CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);");
const ins = db.prepare('INSERT INTO tl(g,gn,lid,v,ord,en,vi,who,gd,emo,gs) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
db.exec('BEGIN'); const seen = new Set(); let id = 0; const lrows = [];
for (const [ord, r] of X) {
  ins.run(G, 'Grand Theft Auto VI', r.lid + '#' + ord, 0, ord, r.en, r.vi, r.who || '', r.gd || '', r.emo || '', r.gs || 0);
  const k = trKey(r.en); if (k.length >= 2 && !seen.has(k)) { seen.add(k); lrows.push([++id, G, 's', r.en, r.vi, r.who || '', r.gd === 'nam' ? 'male' : r.gd ? 'female' : '', 1, 1]); }
}
db.exec('COMMIT');
for (let i = 0; i < lrows.length; i += 5000) await DB.batch(upserts(env, lrows.slice(i, i + 5000)));
console.log('tl rows', X.length, '| l rows', lrows.length);
for (let i = 0; i < 40; i++) await fzBuild(env, 20000);

const TL = X.map(([ord, r]) => ({ ord, ...r, k: trKey(r.en), v: vnorm(r.vi), f: first(r.who) }));
const BYK = new Map(); TL.forEach(r => { let a = BYK.get(r.k); if (!a) BYK.set(r.k, a = new Set()); a.add(r.v); });
const amb = r => BYK.get(r.k).size > 1;
let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const sample = Array.from({ length: 300 }, () => TL[Math.floor(rnd() * TL.length)]);

/* 1. before the index: the same question with only tl_ord (the game's rows, one by one) */
const qNo = db.prepare('SELECT ord,vi,who FROM tl WHERE g=? AND trim(lower(en))=?');
let t = performance.now(); for (const r of sample.slice(0, 30)) qNo.all(G, r.en.toLowerCase().trim()); const before = (performance.now() - t) / 30;
console.log('before: plan', db.prepare("EXPLAIN QUERY PLAN SELECT ord FROM tl WHERE g=? AND trim(lower(en))=?").all(G, 'x').map(x => x.detail).join('; '), '| rows read each', X.length, '| ms each', before.toFixed(1));

/* 2. the cron adds hk and the index (20,000 rows a minute on the live store) */
t = performance.now(); let runs = 0; for (;;) { runs++; const m = await tlMigrate(env); if (m.done) break; }
console.log('migration: runs (minutes on the live store)', runs, '| s here', ((performance.now() - t) / 1000).toFixed(1));
const qIx = db.prepare('SELECT hk,ord,vi,who,gd,emo,gs FROM tl INDEXED BY tl_hk WHERE g=?1 AND hk IN (SELECT value FROM json_each(?2)) ORDER BY hk,ord LIMIT 600');
let rr = 0; t = performance.now(); for (const r of sample) rr += qIx.all(G, JSON.stringify([hk('s', r.k)])).length; const after = (performance.now() - t) / sample.length;
console.log('after: plan', db.prepare("EXPLAIN QUERY PLAN SELECT ord FROM tl INDEXED BY tl_hk WHERE g=?1 AND hk IN (SELECT value FROM json_each(?2))").all(G, '[1]').map(x => x.detail).join('; '), '| rows read each (avg)', (rr / sample.length).toFixed(1), '| ms each', after.toFixed(2));

/* 3. the whole question (/q) as the new app asks it */
const call = async b => { const t0 = performance.now(); const r = await (await W.fetch(new Request('https://x/q', { method: 'POST', body: JSON.stringify({ g: 'Grand Theft Auto VI', dev: 'b' + Math.random(), tl: 1, ...b }), headers: { 'cf-connecting-ip': '10.0.' + Math.floor(rnd() * 250) + '.' + Math.floor(rnd() * 250) } }), env, ctx)).json(); r.ms = performance.now() - t0; return r; };
const show = (name, r, want) => { const x = (r.tl || [])[0]; const got = x && x[2] ? x[3] : '(bảng l) ' + ((r.r || [])[0] || [])[3]; console.log((x && x[2] && vnorm(x[3]) === vnorm(want)) || (!want && x && !x[2]) ? 'ok  ' : 'FAIL', name, '->', got, x && x[2] ? '(ord ' + x[2] + ', ' + x[4] + ')' : '', '| places', JSON.stringify(x ? x[8] : [])); };
const prev = o => TL[o - 2];
if (process.env.DBG) { const d = await call({ t: ["Okay. I'm donne."], sp: ['Jason'], po: [1698] }); console.log(JSON.stringify({ fm: d.fm, tl: d.tl, r: d.r.slice(0, 3) })); process.exit(0); }
let r = await call({ t: ["Okay. I'm done."], sp: ['Jason'], po: [prev(1699).ord] }); show('Jason, câu trước ord 1698', r, 'Rồi, anh thôi.');
console.log('     next lines sent', (r.tw || []).map(w => w[1].length).join(','), '| ms', r.ms.toFixed(1));
r = await call({ t: ["Okay. I'm done."], sp: ['Lucia'], po: [prev(1771).ord] }); show('Lucia, câu trước ord 1770', r, 'Rồi, em thôi.');
r = await call({ t: ["Okay! I'm done!"], po: [prev(272145).ord] }); show('người đi đường, không tên, câu trước ord 272144', r, TL[272144].vi);
r = await call({ t: ["Okay. I'm done."], po: [prev(1699).ord] }); show('không tên, câu trước ord 1698', r, 'Rồi, anh thôi.');
r = await call({ t: ["Okay. I'm done."], sp: ['Jason'] }); show('chỉ có tên Jason, không câu trước', r, null);
r = await call({ t: ["Okay. I'm done."], sp: ['Jason'], po: [123456] }); show('câu trước không khớp (ord 123456)', r, null);
{ const L = TL.find(r => r.en.length > 45 && amb(r) && /^[A-Z][a-z]+ [a-z]+ [a-z]+ /.test(r.en)); const w = L.en.split(' '); w.splice(2, 1);
  r = await call({ t: [w.join(' ')], po: [L.ord - 1] }); show('đọc thiếu chữ: "' + w.join(' ') + '" (ord ' + L.ord + ')', r, L.vi);
  console.log('     found the new way', JSON.stringify(r.fm || [])); }
r = await call({ t: ['This sentence is not in the game at all, I promise you.'] }); console.log(!(r.tl || []).length ? 'ok  ' : 'FAIL', 'câu không có trong bảng từng câu thoại -> no tl answer, l as before', JSON.stringify(r.r.slice(0, 1)));
r = await call({ t: ["Okay. I'm done."] }); show('không tên, không câu trước', r, null);

/* 4. a player reading: runs of 3-15 lines from random places, 30% of lines not read, the app as pc/web.html does it
   (lines found in the next rows it already has are not asked) */
async function play(useName, runs) {
  seed = 11; let ok = 0, n = 0, asked = 0, ms = 0, rows = 0; const cat = {};
  for (let t2 = 0; t2 < runs; t2++) {
    let i = Math.floor(rnd() * TL.length), places = null, win = null;
    for (let s = 0, S = 3 + Math.floor(rnd() * 13); s < S && i < TL.length; s++, i++) {
      if (rnd() < 0.3) continue;
      const L = TL[i]; let pick = null, how = 'win'; const placesBefore = places;
      if (win) { const j = win.findIndex(w => trKey(w[1]) === L.k); if (j >= 0) { pick = win[j]; win = win.slice(j + 1); places = [pick[0]]; } }
      if (!pick) {
        const named = !/^(Người|Nhân vật|Cảnh sát|Khách|Đám đông|Nhân viên)/i.test(L.who);
        const res = await call({ t: [L.en], sp: useName && named ? [L.who] : [], po: places || [] }); asked++; ms += res.ms;
        const x = (res.tl || [])[0];
        how = x && x[2] ? 'tl' + x[7] : 'l';
        if (x && x[2]) { pick = [x[2], L.en, x[3]]; places = x[8].length ? x[8] : [x[2]]; const w = (res.tw || []).find(w => w[0] === x[2]); win = w ? w[1] : null; }
        else { places = x && x[8].length ? x[8] : places; win = null; const l = (res.r || []).find(y => trKey(y[2]) === L.k); pick = l ? [0, l[2], l[3]] : null; }
      }
      if (amb(L)) { n++; const good = pick && vnorm(pick[2]) === L.v; if (good) ok++; const c = how + (good ? '+' : '-') + (how === 'l' ? (s === 0 || !placesBefore ? '0' : placesBefore.length > 0 ? 'p' : 'n') : ''); cat[c] = (cat[c] || 0) + 1; }
    }
  }
  return { cat, lines_said_many_ways: n, right: ok, pct: (100 * ok / n).toFixed(1), questions: asked, ms_each: (ms / asked).toFixed(1) };
}
console.log('reading, with names:', JSON.stringify(await play(true, 1500)));
console.log('reading, no names:', JSON.stringify(await play(false, 1500)));
