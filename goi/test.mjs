// node --no-warnings goi/test.mjs: the ready files (build.mjs) read by the app's own code (pc/web.html, GOI-BEGIN..END)
// give the same lines as the server's rule (the game's first locked line of each key), and the app's forms and hashes
// are the server's.
import { readFileSync, mkdtempSync, rmSync, existsSync, statSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import vm from 'node:vm';
import { buildGame, gidOf, make, finger } from './build.mjs';
import { forms, trKey, norm, h53, hk } from '../kho/src/index.js';

const page = readFileSync(new URL('../pc/web.html', import.meta.url), 'utf8');
if (page.indexOf('/* GOI-BEGIN') < 0) { console.log('the app has no ready-files code yet: nothing to test'); process.exit(0); }
const code = page.slice(page.indexOf('/* GOI-BEGIN'), page.indexOf('/* GOI-END */'));
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL ' + m); } };

// a store: two games and the shared labels, with lines kept twice (never merged) and screen texts
const rnd = (() => { let x = 7; return () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648; })();
const W = 'the a you we they going to need find get out of here now what is that where did go car money boss job house night dog gun police run stop wait come back tell me something about her him mission phone call later'.split(' ');
const sent = () => { const n = 3 + Math.floor(rnd() * 9); let s = ''; for (let i = 0; i < n; i++) s += (i ? ' ' : '') + W[Math.floor(rnd() * W.length)]; return s[0].toUpperCase() + s.slice(1) + (rnd() < 0.5 ? '.' : '?'); };
const mk = (n, base, zs) => { const r = []; let id = base; for (let i = 0; i < n; i++) { const kind = i % zs === 0 ? 'z' : 's'; const en = kind === 'z' ? W[i % W.length].toUpperCase() + ' ' + (i % 7) : (rnd() < 0.08 && r.length ? r[Math.floor(rnd() * r.length)][2] : sent()); r.push([id++, kind, en, 'VI ' + id + ' ' + en.toLowerCase(), rnd() < 0.3 ? 'Lucia' : '', rnd() < 0.3 ? 'f' : '', rnd() < 0.1 ? 1 : 0]); } return r; };
const lev = (a, b, mx) => { const D = [[...Array(b.length + 1).keys()]]; for (let i = 1; i <= a.length; i++) { D[i] = [i]; for (let j = 1; j <= b.length; j++) D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); } const d = D[a.length][b.length]; return d <= mx ? d : -1; };
const store = { 'gta vi': mk(3000, 1000, 11), 'zz nhan chung': mk(300, 900000, 2) };
const K = { 'gta vi': 'k1a2b3c4d5e6f708192a3b4c5d6e7f80', 'zz nhan chung': 'ffeeddccbbaa99887766554433221100' };
const SS = g => 'secret of ' + g;
const site = {};
for (const g of Object.keys(store)) { const f = buildGame(K[g], store[g], null, SS(g)); for (const [p, b] of Object.entries(f)) site['https://hongsub-goi.nvhnhi96.workers.dev/' + gidOf(g) + '/7/' + p] = b; }

// the app's surroundings
const local = new Map(), logs = [];
const S = { tm: { g: 'gta vi', n: 0 }, ka: { gotG: {}, hitAt: {}, hitL: {} } };
const ctx = {
  S, KHO: 'https://hongsub-kho.nvhnhi96.workers.dev/', console, TextEncoder, TextDecoder, Blob, Response, DecompressionStream, Uint8Array, Promise, Math, JSON, Object, String, parseInt, setTimeout, RegExp, Error,
  vipDev: () => 'dtest', khoKt: () => '', log: m => logs.push(m), FSK: { clear() {} }, khoHit: () => {}, later: (f, ms) => setTimeout(f, Math.min(ms, 2)), clearTimeout, PH: null, IOS: null, navigator: {}, atob, Int32Array, Map, tmFind: () => null,
  dictHas: w => W.includes(w), fsLev: lev,   // khoHit: the app's 'real lines seen' count (17778d11)
  trKey: t => norm(t).replace(/ /g, ''),
  tmPutLocal: (kind, en, vi, who, gd, std, lk) => { const k = kind + '|' + trKey(en); if (!local.has(k)) { local.set(k, vi); S.tm.n++; } },
  fetch: async (u, o) => {
    if (u.endsWith('/gk')) { const g = JSON.parse(o.body).g; return { ok: true, json: async () => ({ k: K[g], v: '7', p: gidOf(g) + '/7/' }) }; }
    const b = site[u]; if (!b) return { ok: false, status: 404 };
    return { ok: true, json: async () => JSON.parse(b.toString()), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) };
  },
};
vm.createContext(ctx); vm.runInContext(code + ';this.goi={goiLook,goiForms,goiH53,goiSha,goiOk,goiKey,goiFind,goiChunk,GS};', ctx);
const G = ctx.goi;
ok(G.goiOk(), 'goiOk');

// hashes and forms are the server's
const { createHash } = await import('node:crypto');
for (const s of ['', 'abc', 'Lucia: where are you?', 'tiếng Việt đây', 'x'.repeat(200)]) {
  ok(G.goiH53(s) === h53(s), 'h53 ' + s);
  ok(Buffer.from(G.goiSha(new TextEncoder().encode(s))).toString('hex') === createHash('sha256').update(s).digest('hex'), 'sha ' + s.length);
}
const tx = ['Lucia: You need to go now. Where is the car?', 'MISSION 3\nGet out of here', 'Money 1,200', 'Jason: Wait.\nLucia: Come back! Tell me something.', 'Plain line here'];
for (const t of tx) { const a = forms(t), b = G.goiForms(t); ok(JSON.stringify(a.main) === JSON.stringify(b.main) && JSON.stringify(a.more) === JSON.stringify(b.more), 'forms ' + t); }

// every line of the game found, with the server's row (the game's first of that key; the shared label only where the game has none)
const first = new Map(); for (const g of ['gta vi', 'zz nhan chung']) for (const r of store[g]) { const k = r[1] + '|' + trKey(r[2]); if (!first.has(k) || (first.get(k).g !== 'gta vi' && g === 'gta vi')) first.set(k, { g, vi: r[3] }); }
let found = 0, n = 0;
for (const r of store['gta vi'].filter((_, i) => i % 3 === 0)) {
  n++; const hit = await G.goiLook(S.tm, 'gta vi', [r[2]], []);
  const k = r[1] + '|' + trKey(r[2]), P = await G.goiKey('gta vi'), at = await G.goiFind(P, r[1], trKey(r[2])), d = at && await G.goiChunk(P, at.c, at.key), row = d && d.r[at.pos];
  if (hit && row && row[3] === first.get(k).vi) found++; else ok(false, 'line ' + r[0] + ' ' + r[2] + ' hit=' + hit + ' got=' + (row && row[3]) + ' want=' + first.get(k).vi);
}
ok(found === n, 'found ' + found + '/' + n);
// a shared label
const lab = store['zz nhan chung'].find(r => !store['gta vi'].some(x => trKey(x[2]) === trKey(r[2]) && x[1] === r[1]));
ok(await G.goiLook(S.tm, 'gta vi', [lab[2]], []), 'shared label');
// the lines after a line come with it (its chunk and the next one)
const s0 = store['gta vi'].filter(r => r[1] === 's'); local.clear(); G.GS.put = {}; G.GS.dp = {};
await G.goiLook(S.tm, 'gta vi', [s0[5][2]], []); await new Promise(r => setTimeout(r, 300));
ok(s0.slice(6, 200).every(r => local.has('s|' + trKey(r[2]))), 'next lines');
// a line not in the store: the server is asked
ok((await G.goiLook(S.tm, 'gta vi', ['This sentence is nowhere in the store at all'], [])) === false, 'miss');
// two sentences, both in the store, read as one text
ok(await G.goiLook(S.tm, 'gta vi', [s0[10][2] + ' ' + s0[20][2]], []), 'two sentences');
// a game this machine may not have (no key): the server
ctx.fetch = (f => async (u, o) => u.endsWith('/gk') ? { ok: true, json: async () => ({ lock: 1 }) } : f(u, o))(ctx.fetch);
ctx.goi.GS.key = {}; ok((await G.goiLook(S.tm, 'other game', [s0[3][2]], [])) === false, 'locked');
if (fails) console.log('app log: ' + JSON.stringify(logs.slice(0, 3)));

// 02/01/2027: a game's files kept on the machine (goiWarm): fetched once, locked there, only the changed ones again; the
// story's next files opened ahead; the words of the screen read whole
if (/function goiWarm\(g\)\{ if\(!g\|\|!goiOk\(\)\) return;/.test(code)) {
  const g = 'big game', Kg = '0123456789abcdef0123456789abcdef', KS = K['zz nhan chung'], rows = [];
  for (let i = 0; i < 6000; i++) { const z = i % 5 === 0; rows.push([i + 1, 's', z ? 'Unlock Zarbo ' + 'ABCDEFGHJK'[i % 10] + (i * 7919 % 99991) + ' Plans' : 'So ' + sent().toLowerCase() + ' ' + i + '.', z ? 'Mở bản vẽ ' + i : 'Câu ' + i + '.', '', '', 0]); }
  rows.push([6001, 's', 'Chromium Overdrive', 'Tăng tốc crôm', '', '', 0], [6002, 's', 'Press L2 to aim the crossbow', 'Nhấn L2 để ngắm nỏ', '', '', 0], [6003, 'z', 'Blargon Settings', 'Cài đặt Blargon', '', '', 0]);
  const B = 'https://hongsub-goi.nvhnhi96.workers.dev/', net = {}; let asked = [], ver = '1-2', disk = new Map(), gm = new Map();
  const put = (gg, k, v, rr) => { const f = buildGame(k, rr, null, SS(gg)); for (const [p, b] of Object.entries(f)) net[B + gidOf(gg) + '/' + v + '/' + p] = b; return f; };
  const f1 = put(g, Kg, '1-2', rows); put('zz nhan chung', KS, '1-2', store['zz nhan chung']);
  const mkApp = () => { const loc = new Map(), lg = []; const S2 = { tm: { g, n: 0 }, ka: { gotG: {}, hitAt: {}, hitL: { [g]: [1, 2] }, na: {} } };
    const c = { ...ctx, S: S2, log: m => lg.push(m), tmPutLocal: (kind, en, vi) => { const k = kind + '|' + ctx.trKey(en); if (!loc.has(k)) S2.tm.n++; loc.set(k, vi); },
      fetch: async (u, o) => { if (u.endsWith('/gk')) { const q = JSON.parse(o.body).g, v = q === g ? ver : '1-2'; return { ok: true, json: async () => ({ k: q === g ? Kg : KS, v, p: gidOf(q) + '/' + v + '/' }) }; }
        asked.push(u); const b = net[u]; if (!b) return { ok: false, status: 404 }; return { ok: true, json: async () => JSON.parse(b.toString()), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; } };
    vm.createContext(c); vm.runInContext(code + ';this.goi={goiLook,goiWarm,goiKey,goiFind,goiAhead,goiMan,goiLight,mzGet,mzNear,GS};', c);
    c.goi.GS.st = { keys: async i => [...disk.keys()].filter(k => k.startsWith(i + '|')), get: async k => disk.get(k), put: async L => { L.forEach(x => disk.set(x[0], x[1])); return true; }, del: async L => { L.forEach(k => disk.delete(k)); return true; }, games: async () => [...gm.values()], game: async (i, v) => { v ? gm.set(i, v) : gm.delete(i); return true; } };
    return { c, S: S2, loc, lg, G: c.goi }; };
  const wait = async (f, ms = 30000) => { const t = Date.now(); while (!f() && Date.now() - t < ms) await new Promise(r => setTimeout(r, 10)); return f(); };
  const run = async A => { A.G.goiWarm(g); await wait(() => A.S.tm.mz && A.G.GS.P[B + gidOf(g) + '/' + ver + '/'].sy === 2); A.G.goiWarm(g); return wait(() => A.G.GS.P[B + gidOf(g) + '/' + ver + '/'].sy === 3); };
  const A = mkApp(); ok(await run(A), 'kept: every file fetched (' + A.lg.slice(-1) + ')');
  const mine = [...disk.keys()].filter(k => k.startsWith(gidOf(g) + '|')), m1 = JSON.parse(f1['m.json']);
  ok(mine.length === m1.nc + m1.nx + m1.nz, 'kept: ' + mine.length + ' files on the machine');
  ok(![...disk.values()].some(b => { const t = Buffer.from(b).toString('latin1'); return t.includes('Zarbo') || t.includes('Chromium'); }) && !JSON.stringify([...gm]).includes(Kg), 'kept: nothing to read on the machine, no key');
  // the words of the screen, whole and a letter wrong; what is said is not there
  ok(A.G.mzGet('chromiumoverdrive') === 'Tăng tốc crôm' && A.G.mzGet(ctx.trKey('Blargon Settings')) === 'Cài đặt Blargon' && A.G.mzGet(ctx.trKey('Press L2 to aim the crossbow')) === 'Nhấn L2 để ngắm nỏ', 'screen words: there');
  ok((A.G.mzNear('Chromlum Overdrive') || {}).vi === 'Tăng tốc crôm' && !A.G.mzNear('Money Car House') && !A.G.mzNear('Something Different'), 'screen words: a letter wrong');
  ok(!A.G.mzGet(ctx.trKey(rows[1][2])), 'screen words: a line somebody says stays locked');
  // another start: nothing fetched but the two small lists; a line, the next lines far ahead, and no trip
  asked = []; const A2 = mkApp(); ok(await run(A2), 'again: ready'); ok(asked.every(u => /\/(i|m)\.json$/.test(u)), 'again: nothing fetched twice (' + asked.filter(u => !/json$/.test(u)).length + ')');
  asked = []; const say = rows.filter(r => !/Zarbo/.test(r[2])); ok(await A2.G.goiLook(A2.S.tm, g, [say[30][2]], []), 'again: a line from the machine');
  await wait(() => A2.loc.has('s|' + ctx.trKey(say[500][2]))); ok(say.slice(31, 500).every(r => A2.loc.has('s|' + ctx.trKey(r[2]))) && asked.length === 0, 'story: the next 470 lines open, no trip (' + asked.length + ')');
  ok(A2.G.GS.win[ctx.trKey(say[60][2])] === 1, 'story: the nearest lines known');
  // one line corrected, one added, one taken away: few files again, and the new words
  const r2 = rows.map(r => r.slice()); r2[2501][3] = 'Câu đã sửa.'; r2.splice(4000, 1); r2.push([7000, 's', 'And a line nobody had before this day.', 'Câu mới.', '', '', 0]); ver = '2-2'; const f2 = put(g, Kg, '2-2', r2);
  asked = []; const A3 = mkApp(); ok(await run(A3), 'changed: ready'); const again = asked.filter(u => !/json$/.test(u) && u.includes(gidOf(g))), m2 = JSON.parse(f2['m.json']);
  ok(again.length <= 14 && again.length >= 3, 'changed: ' + again.length + ' of ' + (m2.nc + m2.nx + m2.nz) + ' files again');
  ok([...disk.keys()].filter(k => k.startsWith(gidOf(g) + '|')).length === m2.nc + m2.nx + m2.nz, 'changed: the old files are gone');
  await A3.G.goiLook(A3.S.tm, g, [rows[2501][2]], []); ok(A3.loc.get('s|' + ctx.trKey(rows[2501][2])) === 'Câu đã sửa.', 'changed: the corrected words');
  const all = []; for (const r of r2.filter((_, i) => i % 37 === 0)) { const P = await A3.G.goiKey(g), at = await A3.G.goiFind(P, r[1], ctx.trKey(r[2])); if (!at) all.push(r[2]); } ok(!all.length, 'changed: every line found from the kept list (' + all.slice(0, 2) + ')');
  // a phone and a large game: no list, no whole game; the words of the screen and the lines ahead, which stay
  await new Promise(r => setTimeout(r, 2500));   // the app before still opens its next lines
  { disk = new Map(); gm = new Map(); asked = []; const Ph = mkApp(); Ph.c.PH = {}; const P = await Ph.G.goiKey(g); await Ph.G.goiMan(P); const nc = P.m.nc; P.m.nc = 701; ok(Ph.G.goiLight(P), 'phone: a large game is taken lightly'); P.m.nc = nc; ok(!Ph.G.goiLight(P), 'phone: a small game whole');
    Ph.c.goiLight = () => true; vm.runInContext('goiLight=function(){ return true; };', Ph.c); ok(await run(Ph), 'phone: ready'); const mb = asked.filter(u => u.includes(gidOf(g)));
    ok(mb.every(u => /\/z\/|\.json$/.test(u)) && Ph.S.tm.mz.v.length > 1000, 'phone: only the words of the screen fetched (' + mb.map(u => u.split('/').slice(-2).join('/')) + ' ' + Ph.S.tm.mz.v.length + ')');
    asked = []; ok(await Ph.G.goiLook(Ph.S.tm, g, [say[1000][2]], []), 'phone: a line on demand'); await wait(() => Ph.loc.has('s|' + ctx.trKey(say[1450][2]))); ok(say.slice(1001, 1450).every(r => Ph.loc.has('s|' + ctx.trKey(r[2]))), 'phone: the next 450 lines open'); const nf = asked.filter(u => /\/c\//.test(u) && u.includes(gidOf(g))).length; ok(nf >= 5 && nf <= 8, 'phone: ' + nf + ' files for them');
    await new Promise(r => setTimeout(r, 1700)); asked = []; const Ph2 = mkApp(); vm.runInContext('goiLight=function(){ return true; };', Ph2.c); await Ph2.G.goiMan(await Ph2.G.goiKey(g)); await Ph2.G.goiLook(Ph2.S.tm, g, [say[1000][2]], []); await new Promise(r => setTimeout(r, 300)); ok(!asked.some(u => /\/c\//.test(u) && u.includes(gidOf(g))), 'phone: what was opened stays on the machine'); }
  // a file spoilt on the way is not kept; the older files (no m.json) still serve
  const bad = Object.keys(net).find(u => u.includes('/2-2/c/5.bin')), sv = net[bad]; net[bad] = Buffer.alloc(sv.length); disk = new Map(); const A4 = mkApp(); await run(A4); ok(![...disk.values()].some(b => Buffer.from(b).equals(net[bad])), 'a spoilt file is not kept'); net[bad] = sv;
}

// 25/12/2026: only the games that changed are read from the store and made again (make)
{
  const out = mkdtempSync(tmpdir() + '/goi-') + '/', st2 = { ...store, 'old game': mk(40, 5000, 5) }, K2 = { ...K, 'old game': '00112233445566778899aabbccddeeff' };
  let asked = []; const rowsOf = async G => { asked.push(G.g); return st2[G.g] || []; };
  const gm = (g, n, v) => ({ g, n, v, k: K2[g], s: SS(g) }), pathOf = (g, v) => out + gidOf(g) + '/' + v + '/';
  const A = [gm('gta vi', 3000, '7'), gm('zz nhan chung', 300, '7'), gm('old game', 40, '3'), gm('empty game', 0, '1')];
  const r1 = await make({ games: A, rowsOf, out, state: null, full: false });
  ok(asked.length === 4 && r1.sum.made.length === 3 && r1.sum.kept === 0 && r1.sum.rows === 3340, 'make: the first time every game is read');
  const f0 = buildGame(K2['gta vi'], st2['gta vi'], null, SS('gta vi'));
  ok(Object.keys(f0).every(p => readFileSync(pathOf('gta vi', '7') + p).equals(f0[p])) && r1.state.games['gta vi'].f === Object.keys(f0).length, 'make: the files on disk are the game\'s files');
  ok(!JSON.stringify(r1.state).includes(K2['gta vi']), 'make: no key in the state');
  // the same list again: nothing read, the files not touched
  asked = []; const t0 = statSync(pathOf('gta vi', '7') + 'i.json').mtimeMs;
  const r2 = await make({ games: A, rowsOf, out, state: r1.state, full: false });
  ok(asked.join() === 'empty game' && r2.sum.kept === 3 && r2.sum.made.length === 0 && r2.sum.rows === r1.sum.rows && r2.sum.files === r1.sum.files, 'make: games that did not change are not read again (' + asked.join() + ')');
  ok(statSync(pathOf('gta vi', '7') + 'i.json').mtimeMs === t0, 'make: their files are left as they are');
  // one game has a new version and a new line, one game is gone from the store
  st2['gta vi'] = store['gta vi'].concat([[99999, 's', 'A brand new line that was not there before.', 'VI moi', '', '', 0]]);
  const B = [gm('gta vi', 3001, '8'), gm('zz nhan chung', 300, '7')];
  ok(finger(A) === finger(A.slice().reverse()) && finger(A) !== finger(B) && finger(B) !== finger([gm('gta vi', 3002, '8'), B[1]]) && !finger(A).includes(K2['gta vi'].slice(0, 8)), 'finger');
  asked = []; const r3 = await make({ games: B, rowsOf, out, state: r2.state, full: false });
  ok(asked.join() === 'gta vi' && r3.sum.made.join() === 'gta vi' && r3.sum.kept === 1, 'make: only the changed game is read (' + asked.join() + ')');
  ok(!existsSync(pathOf('gta vi', '7')) && JSON.parse(readFileSync(pathOf('gta vi', '8') + 'i.json', 'utf8')).n === 3001, 'make: the new version\'s files replace the old one\'s');
  ok(!existsSync(out + gidOf('old game')) && r3.sum.gone.length === 1 && !r3.state.games['old game'], 'make: a game gone from the store has its files removed');
  // the same version but another count of locked lines: read again
  asked = []; const C = [gm('gta vi', 3002, '8'), B[1]], r4 = await make({ games: C, rowsOf, out, state: r3.state, full: false });
  ok(asked.join() === 'gta vi', 'make: a count that moved is read again');
  // a kept game with a file missing: made again
  rmSync(pathOf('zz nhan chung', '7') + 'c/0.bin'); asked = [];
  const r5 = await make({ games: C, rowsOf, out, state: r4.state, full: false });
  ok(asked.join() === 'zz nhan chung' && existsSync(pathOf('zz nhan chung', '7') + 'c/0.bin'), 'make: a game with a file missing is made again');
  // files there but nothing known about them (no state), and FULL: everything again
  asked = []; await make({ games: C, rowsOf, out, state: null, full: false }); ok(asked.length === 2, 'make: no state, everything again');
  asked = []; const r7 = await make({ games: C, rowsOf, out, state: r5.state, full: true }); ok(asked.length === 2 && r7.sum.kept === 0, 'make: FULL, everything again');
  ok(readdirSync(out).length === 2, 'make: nothing else left in the folder');
  rmSync(out, { recursive: true, force: true });
}
// 28/12/2026: the script (tl) in the files (t/): each sentence's places and Vietnamese lines, read with the app's own code
{
  const TLR = [[1, "Hey, it's me.", 'Này, anh đây.', 'Jason', 'nam', ''], [2, "Okay. I'm done.", 'Rồi, anh thôi.', 'Jason', 'nam', ''],
    [3, 'Yeah, go head.', 'Ừ, cứ làm đi.', 'Lucia', 'nu', ''], [4, "Okay. I'm done.", 'Rồi, em thôi.', 'Lucia', 'nu', 'mệt'],
    [5, 'Watch it, idiot!', 'Coi chừng, thằng ngu!', 'Người đi đường', 'nam', ''], [6, "Okay. I'm done.", 'Rồi, tao thôi.', 'Người đi đường', 'nam', '']];
  for (let i = 7; i <= 400; i++) TLR.push([i, 'Filler line ' + i + ' here.', 'Dòng ' + i + '.', i % 2 ? 'Jason' : '', '', '']);
  const f = buildGame(K['gta vi'], store['gta vi'], TLR, SS('gta vi')), ix = JSON.parse(f['i.json']);
  ok(ix.nt === 4 && ix.tn === 400 && ix.nk === Math.ceil(397 / 128), 'tl: the script\'s files (' + JSON.stringify(ix) + ')');
  ok(f['c/0.bin'].equals(buildGame(K['gta vi'], store['gta vi'], null, SS('gta vi'))['c/0.bin']), 'tl: the lines\' own files stay the same');
  for (const [p, b] of Object.entries(f)) site['https://hongsub-goi.nvhnhi96.workers.dev/' + gidOf('gta vi') + '/9/' + p] = b;
  const P = { k: K['gta vi'], base: 'https://hongsub-goi.nvhnhi96.workers.dev/' + gidOf('gta vi') + '/9/', nb: ix.nb, nc: ix.nc, nt: ix.nt };
  // an app that reads the script (goiChunk with a sub folder) reads it; an older app (no script code) still finds
  // every line of l in files that have a script (its bucket entries are only l's kinds)
  if (/function goiChunk\(P,c,key,sub\)/.test(code)) {
    const at = await G.goiFind(P, 't', trKey("Okay. I'm done.")), kd = at && await G.goiChunk(P, at.c, at.key, 't/k/'), e = kd && kd.r[at.pos];
    ok(e && JSON.stringify(e[0]) === JSON.stringify(['Rồi, anh thôi.', 'Rồi, em thôi.', 'Rồi, tao thôi.']) && e[1].map(x => x[0]).join() === '2,4,6' && e[1].map(x => x[3]).join() === 'jason,lucia,nguoi', 'tl: the sentence\'s places, speakers and ways (' + JSON.stringify(e) + ')');
    const pl = e && e[1][1], cd = pl && await G.goiChunk(P, pl[1], Buffer.from(kd.ck[pl[1]], 'hex'), 't/c/');
    ok(cd && JSON.stringify(cd.r[pl[2]]) === JSON.stringify(TLR[3]) && cd.nx && cd.nx[0] === 1, 'tl: Lucia\'s row, from its chunk');
    ok(!(await G.goiFind(P, 's', trKey('Filler line 9 here.'))) && !!(await G.goiFind(P, 't', trKey('Filler line 9 here.'))), 'tl: a sentence of the script only (not in l) is found as t only');
    ok(!(await G.goiFind({ ...P, k: 'wrong' }, 't', trKey("Okay. I'm done."))), 'tl: not without the game\'s key');
  } else {
    const sl = store['gta vi'].filter(r => r[1] === 's').slice(0, 300); let found = 0;
    for (const r of sl) { const x = await G.goiFind(P, 's', trKey(r[2])); if (x) found++; }
    ok(found === sl.length, 'tl: an older app finds l\'s lines in files with a script (' + found + ')');
  }
  // make(): a game that now has a script is made again; its files are counted
  const out = mkdtempSync(tmpdir() + '/goi-') + '/';
  const g1 = { g: 'gta vi', n: 3000, v: '9', k: K['gta vi'], s: SS('gta vi') }, rowsOf = async () => store['gta vi'];
  const r1 = await make({ games: [g1], rowsOf, out, state: null, full: false });
  let asked = 0; const r2 = await make({ games: [{ ...g1, tl: 1 }], rowsOf, tlOf: async () => { asked++; return TLR; }, out, state: r1.state, full: false });
  ok(asked === 1 && r2.sum.made.length === 1 && r2.state.games['gta vi'].t === 400 && r2.state.games['gta vi'].f === Object.keys(f).length, 'tl: make, the script added');
  asked = 0; const r3 = await make({ games: [{ ...g1, tl: 1 }], rowsOf, tlOf: async () => { asked++; return TLR; }, out, state: r2.state, full: false });
  ok(asked === 0 && r3.sum.kept === 1, 'tl: make, kept when nothing changed');
  ok(finger([g1]) !== finger([{ ...g1, tl: 1 }]), 'tl: finger');
  rmSync(out, { recursive: true, force: true });
}
console.log(fails ? fails + ' failed' : 'all ok (' + n + ' lines)');
process.exit(fails ? 1 : 0);
