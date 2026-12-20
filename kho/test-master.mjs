// node kho/test-master.mjs : the store living on Cloudflare (19/12/2026), on Node's own SQLite in place of D1
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import W, { sync, trKey, hk } from './src/index.js';
import { md5, net, clean } from './src/master.js';
const assert = (c, m) => { if (!c) { console.error('FAIL', m); process.exit(1); } else console.log('ok  ', m); };

const db = new DatabaseSync(':memory:');
class St { constructor(sql) { this.sql = sql; this.p = []; } bind(...a) { this.p = a; return this; }
  _run() { const s = db.prepare(this.sql); const ro = /^\s*(SELECT|WITH|PRAGMA)/i.test(this.sql) || /\bRETURNING\b/i.test(this.sql); if (ro) return { results: s.all(...this.p), meta: {} }; const r = s.run(...this.p); return { results: [], meta: { changes: Number(r.changes) } }; }
  async all() { return this._run(); } async run() { return this._run(); } async raw() { return this._run().results.map(r => Object.values(r)); }
  async first(c) { const r = this._run().results[0]; return r == null ? null : c ? r[c] : r; } }
const DB = { prepare: s => new St(s), batch: async a => { db.exec('BEGIN'); try { const r = a.map(s => s._run()); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } }, exec: async q => { db.exec(q); } };
const env = { DB, KEY: 'k'.repeat(30), WP: 'https://wp.test/tm/cf/' };
const ctx = { waitUntil: () => {} };

/* helpers */
for (const s of ['', 'a', 'Xin chào', 'The quick brown fox jumps over the lazy dog', 'x'.repeat(200), 'Câu số 5, giờ đi biển.'])
  assert(md5(s) === createHash('md5').update(s).digest('hex'), 'md5 as PHP: ' + JSON.stringify(s.slice(0, 20)));
assert(net('1.2.3.4') === '1.2.3.0/24' && net('::ffff:9.8.7.6') === '9.8.7.0/24' && net('2001:db8:00a0::1') === '2001:db8:a0::/48' && net('2001:0db8:0000:0042:0000:8a2e:0370:7334') === '2001:db8:0::/48' && net('x') === '', 'network of an address');
assert(clean('  <b>Hi</b>\t  there  ', 120) === 'Hi there' && clean('abcdef', 3) === 'abc', 'clean as hgs_tm_clean');

/* the website's store, every column: [id,g,kind,en,vi,who,gd,std,lk, q,n,t,dv,ok,gn,emo] */
const T = '2026-12-01 10:00:00';
const rows = [
  [1, 'grand theft auto vi', 's', 'We need to find the car before the cops do.', 'Phải tìm xe trước cớm.', 'Jason', 'male', 1, 1, 3, 5, T, '', 1, 'Grand Theft Auto VI', 'giận'],
  [2, 'grand theft auto vi', 's', 'Machine translated line here, friend.', 'Câu máy dịch.', '', '', 0, 0, 1, 2, T, '', 1, 'Grand Theft Auto VI', ''],
  [3, 'grand theft auto vi', 's', 'An open line that players share here.', 'Câu mở.', '', '', 1, 0, 2, 9, T, '', 1, 'Grand Theft Auto VI', ''],
  [4, 'grand theft auto vi', 'z', 'Fast Travel', 'Dịch chuyển nhanh', '', '', 1, 0, 2, 4, T, '', 1, 'Grand Theft Auto VI', ''],
  [5, 'grand theft auto vi', 'z', 'Give Up', 'Bỏ cuộc', '', '', 0, 0, 2, 1, T, md5(trKey('Bỏ cuộc')).slice(0, 6) + ':aaaaaaaa', 0, 'Grand Theft Auto VI', ''],
  [6, 'pragmata', 's', 'The moon base is silent tonight, too silent.', 'Căn cứ mặt trăng im lặng.', '', '', 1, 1, 3, 1, T, '', 1, 'Pragmata', ''],
  [7, 'game a', 'z', 'Continue', 'Tiếp tục', '', '', 0, 0, 2, 2, T, '', 1, 'Game A', ''],
  [8, 'game b', 'z', 'Continue', 'Tiếp tục', '', '', 0, 0, 2, 2, T, '', 1, 'Game B', ''],
];
for (let i = 0; i < 40; i++) rows.push([100 + i, 'ai only game', 's', `Player line number ${i} of the AI game.`, `Câu ${i}`, '', '', 0, 0, 2, 1, T, '', 1, 'AI Only Game', '']);
let chgs = [];
globalThis.fetch = async (url, o) => {
  if (String(url).includes('/vip/khofree')) return new Response(JSON.stringify({ ok: true, games: [] }));
  if (String(url).includes('/vip/kdev')) return new Response(JSON.stringify({ ok: true, d: [['vipdevice01', 0]] }));
  const u = new URL(url), p = u.pathname.split('/').pop(), after = +u.searchParams.get('after');
  assert(u.searchParams.get('ex') === '1' || p === 'head', 'website asked for every column');
  if (u.searchParams.get('sel') === 'q1') assert(p === 'rows', 'targeted copy asks rows with sel=q1');
  const body = p === 'head' ? { db: true, maxid: 139, maxchg: 0 }
    : p === 'rows' ? (() => { const r = rows.filter(x => x[0] > after).slice(0, 20); return { rows: r, last: r.length ? r[r.length - 1][0] : after, more: rows.filter(x => x[0] > after).length > 20 }; })()
    : { up: chgs.filter(c => c.c > after && c.row).map(c => c.row), del: chgs.filter(c => c.c > after && !c.row).map(c => c.id), last: Math.max(after, ...chgs.map(c => c.c), 0), more: false };
  return new Response(JSON.stringify(body));
};
await sync(env, 20000);
assert(db.prepare('SELECT COUNT(*) n FROM l').get().n === 47, 'whole store copied, the waiting label kept apart');
assert(db.prepare('SELECT COUNT(*) n FROM lp').get().n === 1, 'the label waiting for a 2nd machine is in lp');
assert(db.prepare('SELECT q,n,emo FROM l WHERE id=1').get().emo === 'giận' && db.prepare('SELECT q FROM l WHERE id=2').get().q === 1, 'every column copied (q, n, emo)');
chgs = [{ c: 1, row: [3, 'grand theft auto vi', 's', 'An open line that players share here.', 'Câu mở (sửa).', '', '', 1, 0, 2, 9, T, '', 1, 'Grand Theft Auto VI', ''] }];

const adm = async (r, b) => { const res = await W.fetch(new Request('https://x/admin/wp/' + r, { method: 'POST', body: JSON.stringify(b || {}), headers: { 'x-hgs-key': env.KEY } }), env, ctx); return [res.status, await res.json()]; };
let [st, o] = await adm('kho/recopy', {}); await sync(env, 20000);
assert(db.prepare("SELECT v FROM meta WHERE k='phase'").get().v === 'chg' && db.prepare('SELECT vi FROM l WHERE id=3').get().vi === 'Câu mở (sửa).', 'targeted copy again, then the change log');
[st, o] = await adm('kho/gm', {}); assert(o.done === 5 && !o.more, 'game counts made one game at a time');
[st, o] = await adm('kho/master', { hide: ['ai only game'] });
assert(st === 200 && o.ok, 'the store moves here: ' + JSON.stringify(o));
assert(db.prepare('SELECT vi FROM l WHERE id=3').get().vi === 'Câu mở (sửa).', 'the website\'s last change copied before the move');
assert(db.prepare("SELECT v FROM meta WHERE k='master'").get().v === '1', 'master set');
const gm = g => db.prepare('SELECT * FROM gm WHERE g=?').get(g);
assert(gm('grand theft auto vi').n === 4 && gm('grand theft auto vi').ns === 3 && gm('grand theft auto vi').s3 === 1 && gm('grand theft auto vi').gn === 'Grand Theft Auto VI', 'game counts made');
chgs = [{ c: 2, row: [3, 'grand theft auto vi', 's', 'An open line that players share here.', 'WEBSITE AFTER THE MOVE', '', '', 1, 0, 2, 9, T, '', 1, 'Grand Theft Auto VI', ''] }];
await sync(env, 5000);
assert(db.prepare('SELECT vi FROM l WHERE id=3').get().vi === 'Câu mở (sửa).', 'after the move nothing is copied from the website');
const reset = await W.fetch(new Request('https://x/admin/reset', { method: 'POST', headers: { 'x-hgs-key': env.KEY } }), env, ctx);
assert((reset.status === 403 || reset.status === 410) && db.prepare('SELECT COUNT(*) n FROM l').get().n === 47, 'the store can no longer be wiped by /admin/reset');

/* a player's new lines */
const add = async (b, ip = '1.1.1.1') => { const r = await W.fetch(new Request('https://x/add', { method: 'POST', body: JSON.stringify(b), headers: { 'cf-connecting-ip': ip } }), env, ctx); return [r.status, await r.json()]; };
const G = 'Grand Theft Auto VI';
[st, o] = await add({ game: G, dev: 'dev-one-1', items: [{ en: 'A brand new line from a player.', vi: 'Câu mới.', q: 2, std: 1, who: 'Lucia', gd: 'female' }] });
const nw = db.prepare("SELECT * FROM l WHERE en='A brand new line from a player.'").get();
assert(st === 200 && o.saved === 1 && nw && nw.id > 100000000 && nw.q === 2 && nw.n === 1 && nw.std === 1 && nw.who === 'Lucia' && nw.hk === hk('s', trKey(nw.en)) && nw.a1 != null && nw.sh, 'new line stored here, numbered after 100,000,000, with its keys');
assert(gm('grand theft auto vi').n === 5 && gm('grand theft auto vi').ns === 4, 'the game\'s count follows');
[st, o] = await add({ game: G, dev: 'dev-one-1', items: [{ en: 'Another new line, second one.', vi: 'Câu mới 2.', q: 1 }] });
assert(db.prepare("SELECT id FROM l WHERE en='Another new line, second one.'").get().id === nw.id + 1, 'the next new line gets the next number');
const q = await (await W.fetch(new Request('https://x/q', { method: 'POST', body: JSON.stringify({ g: G, dev: 'vipdevice01', t: ['A brand new line from a player.'], w: 0 }), headers: { 'cf-connecting-ip': '5.5.5.5' } }), env, ctx)).json();
assert(q.r.some(x => x[3] === 'Câu mới.'), 'the app reads the new line at once (no minute wait)');
await add({ game: G, dev: 'dev-two-2', items: [{ en: 'Machine translated line here, friend!', vi: 'Câu AI dịch lại.', q: 2 }] });
let r2 = db.prepare('SELECT * FROM l WHERE id=2').get();
assert(r2.vi === 'Câu AI dịch lại.' && r2.q === 2 && r2.n === 3, 'a machine translation (q1) is replaced by the AI\'s (q2)');
assert(db.prepare("SELECT why FROM hist WHERE en LIKE 'Machine translated%'").get().why === 'q1q2', 'and the old one is kept (hist q1q2)');
await add({ game: G, dev: 'dev-two-2', items: [{ en: 'We need to find the car before the cops do.', vi: 'Một bản khác.', q: 2, fx: 1 }] });
assert(db.prepare('SELECT vi FROM l WHERE id=1').get().vi === 'Phải tìm xe trước cớm.' && db.prepare('SELECT vi_new FROM prop').get().vi_new === 'Một bản khác.', 'a locked line is never changed: a proposal for the shop');
for (const [i, ip] of [[1, '10.0.1.5'], [2, '10.0.1.9'], [3, '10.0.2.5']]) await add({ game: G, dev: 'voter-00' + i, items: [{ en: 'An open line that players share here.', vi: 'Bản sửa của 3 máy.', q: 2, fx: 1 }] }, ip);
assert(db.prepare('SELECT vi FROM l WHERE id=3').get().vi === 'Câu mở (sửa).', '3 devices but only 2 networks: not changed yet');
await add({ game: G, dev: 'voter-004', items: [{ en: 'An open line that players share here.', vi: 'Bản sửa của 3 máy.', q: 2, fx: 1 }] }, '10.0.3.5');
assert(db.prepare('SELECT vi FROM l WHERE id=3').get().vi === 'Bản sửa của 3 máy.' && db.prepare("SELECT COUNT(*) n FROM hist WHERE why='votes'").get().n === 1, '3 networks: changed, old one kept');
await add({ game: G, dev: 'vipdevice01', items: [{ en: 'An open line that players share here.', vi: 'Bản của máy VIP.', q: 2, fx: 1 }] }, '8.8.8.8');
assert(db.prepare('SELECT vi FROM l WHERE id=3').get().vi === 'Bản của máy VIP.' && db.prepare("SELECT COUNT(*) n FROM hist WHERE why='vip'").get().n === 1, 'a VIP device changes it at once');
/* screen labels */
await add({ game: G, dev: 'bbbbbbbb', items: [{ en: 'Give Up', vi: 'Bỏ cuộc', kind: 'z', q: 2 }] });
assert(db.prepare("SELECT COUNT(*) n FROM lp").get().n === 0 && db.prepare("SELECT n FROM l WHERE en='Give Up'").get().n === 2, 'a label a second machine agrees on is shared (out of lp, into the store)');
await add({ game: 'Game C', dev: 'cccccccc', items: [{ en: 'Continue', vi: 'Tiếp tục', kind: 'z', q: 2 }] });
assert(db.prepare("SELECT COUNT(*) n FROM lp WHERE g='game c'").get().n === 1, 'one machine only: the label waits');
await add({ game: 'Game C', dev: 'dddddddd', items: [{ en: 'Continue', vi: 'Tiếp tục', kind: 'z', q: 2 }] });
assert(db.prepare("SELECT vi FROM l WHERE g='zz nhan chung' AND en='Continue'").get().vi === 'Tiếp tục', 'the same label in 3 games: into the shared labels');
/* 20/12/2026 ("làm 1"): a VIP machine's label in a game with a full Việt hóa is shared at once; a plain machine's waits */
db.prepare("INSERT INTO gm(g,gn,s3) VALUES('full game','Full Game',1500) ON CONFLICT(g) DO UPDATE SET s3=1500").run();
await add({ game: 'Full Game', dev: 'vipdevice01', items: [{ en: 'Burnout Scooters', vi: 'Xe máy Burnout', kind: 'z', q: 2 }] });
assert(db.prepare("SELECT COUNT(*) n FROM l WHERE g='full game' AND en='Burnout Scooters'").get().n === 1 && db.prepare("SELECT COUNT(*) n FROM lp WHERE g='full game'").get().n === 0, 'VIP label, full Việt hóa game: shared at once');
await add({ game: 'Full Game', dev: 'eeeeeeee', items: [{ en: 'Ocean Beach Pier', vi: 'Cầu tàu Ocean Beach', kind: 'z', q: 2 }] });
assert(db.prepare("SELECT COUNT(*) n FROM lp WHERE g='full game'").get().n === 1, 'plain machine label, same game: waits for a second machine');
await add({ game: 'Game C', dev: 'vipdevice01', items: [{ en: 'Garage Door', vi: 'Cửa gara', kind: 'z', q: 2 }] });
assert(db.prepare("SELECT COUNT(*) n FROM lp WHERE g='game c' AND en='Garage Door'").get().n === 1, 'VIP label, game without a full Việt hóa: waits as before');
/* why lines went to the AI (mstat): the app's reason, and whether the store had the line (also with a name in front) */
await add({ game: G, dev: 'dev-one-1', items: [{ en: 'Jason: We need to find the car before the cops do.', vi: 'X.', q: 2, why: 'late' }, { en: 'A line nobody has stored before, really.', vi: 'Y.', q: 2 }] });
const ms = Object.fromEntries(db.prepare('SELECT why, n FROM mstat WHERE g=?').all('grand theft auto vi').map(r => [r.why, r.n]));
assert(ms['late:co'] === 1 && ms['none:khong'] >= 1, 'miss diary: late:co for a stored line, none:khong for a new one ' + JSON.stringify(ms));
/* a long sentence the shop locked in another game */
[st, o] = await add({ game: G, dev: 'dev-one-1', items: [{ en: 'The moon base is silent tonight, too silent.', vi: 'Sai game.', q: 2 }] });
assert(o.other === 1 && !db.prepare("SELECT id FROM l WHERE g='grand theft auto vi' AND en LIKE 'The moon base%'").get(), 'another game\'s locked sentence is not stored under this game');
/* older apps, through the website's minute batch */
[st, o] = await adm('tm/add-many', { list: [{ ip: '4.4.4.4', p: { game: G, dev: 'old-app-1', items: [{ en: 'From an older app version.', vi: 'Từ app cũ.', q: 2 }] } }] });
assert(o.filed === 1 && db.prepare("SELECT id FROM l WHERE en='From an older app version.'").get(), 'older apps\' lines passed on by the website are stored here');

/* the shop's tools */
[st, o] = await adm('tm/import2', { game: 'Pragmata', items: [{ en: 'The moon base is silent tonight, too silent.', vi: 'Bản mở mới.', lk: 0 }, { en: 'A locked line from the shop file.', vi: 'Câu khóa.', lk: 1 }, { en: 'An open line from the shop file.', vi: 'Câu mở.', lk: 0 }] });
assert(o.saved === 3 && o.locked === 1 && db.prepare('SELECT vi FROM l WHERE id=6').get().vi === 'Căn cứ mặt trăng im lặng.', 'import2: an open line never writes over a locked one');
assert(gm('pragmata').n === 3 && gm('pragmata').s3 === 2, 'import2: counts follow');
[st, o] = await adm('tm/import', { game: 'Pragmata', items: [{ en: 'An open line from the shop file.', vi: 'Giờ khóa.' }] });
assert(db.prepare("SELECT q,lk,vi FROM l WHERE en='An open line from the shop file.'").get().lk === 1 && gm('pragmata').s3 === 3, 'import: locks');
[st, o] = await adm('tm/who2', { game: 'Pragmata', items: [{ en: 'An open line from the shop file!', who: 'Hugh', gd: 'nam', emo: 'bình tĩnh' }, { en: 'Not in the store at all.', who: 'X' }] });
assert(o.set === 1 && o.missing === 1 && db.prepare("SELECT who,gd,emo FROM l WHERE en='An open line from the shop file.'").get().emo === 'bình tĩnh', 'who2: speaker, gender, expression');
[st, o] = await adm('tm/count2', { game: 'Pragmata' });
assert(o.n === 3 && o.locked === 3 && o.name === 'Pragmata', 'count2');
[st, o] = await adm('tm/games', {});
assert(o.some(x => x.g === 'grand theft auto vi' && x.s === 1) && !o.some(x => x.g === 'ai only game'), 'game list: games with shop lines');
[st, o] = await adm('tm/aigames', {});
assert(o.length === 0, 'AI game hidden by the website\'s hide list');
await adm('tm/hide', { g: 'ai only game', on: 0 });
[st, o] = await adm('tm/aigames', {});
assert(o.length === 1 && o[0].n === 40, 'unhidden: in the AI games list');
const { gunzipSync } = await import('node:zlib');
const gl = gunzipSync(Buffer.from(await (await W.fetch(new Request('https://x/wp/aigames'), env, ctx)).arrayBuffer())).toString();
assert(gl.includes('ai only game'), 'the app\'s game list comes from here');
[st, o] = await adm('tm/admin-rows', { game: G, n: 3 });
assert(o.rows.length === 3 && o.rows[0][0] === 1 && o.more, 'admin-rows');
[st, o] = await adm('tm/admin-stat', { game: G });
assert(o.kind_q.length >= 2, 'admin-stat');
[st, o] = await adm('tm/rename', { from: 'ai only game', name: 'Pragmata' });
assert(o.moved === 40 && o.left === 0 && gm('pragmata').n === 43, 'rename: lines moved to the right name');
[st, o] = await adm('tm/purge', { game: 'Pragmata' });
assert(o.deleted === 40 && gm('pragmata').n === 3, 'purge: open lines away (backed up)');
[st, o] = await adm('tm/restore', { game: 'Pragmata' });
assert(o.restored === 40 && gm('pragmata').n === 43, 'restore');
[st, o] = await adm('tm/admin-backup', { game: 'Pragmata' });
const bt = o.table; assert(o.backed_up === 43 && /^bak_\d{8}_\d{6}$/.test(bt), 'admin-backup');
[st, o] = await adm('tm/admin-delete', { game: 'Pragmata', bak: 'wp_hgs_tm_' + bt });
assert(o.deleted === 43 && o.left === 0 && gm('pragmata').n === 0, 'admin-delete (the website\'s table name still works)');
await adm('tm/admin-dropbak', { bak: bt });
assert(db.prepare('SELECT COUNT(*) n FROM lb WHERE bt=?').get(bt).n === 0, 'admin-dropbak');
await adm('tm/import2', { game: 'Clean Me', items: [{ en: 'Find the oil rig now.', vi: 'Câu khóa.', lk: 1 }, { en: 'Find the 0il rig now.', vi: 'x', lk: 0 }, { en: 'This line was never translated at all', vi: 'This line was never translated at all', lk: 0 }] });
[st, o] = await adm('tm/clean', { g: 'clean me', really: 1 });
assert(o.deleted === 2 && o.cu === 1 && o.rac === 1, 'clean: OCR copy and junk into the bin');
[st, o] = await adm('tm/clean-undo', { g: 'clean me' });
assert(o.restored === 2 && gm('clean me').n === 3, 'clean-undo');
[st, o] = await adm('tm/lines', { game: G, purge: 1, items: [{ lid: 'a1', ord: 1, en: 'Hi', vi: 'Chào', who: 'Lucia', gd: 'nu', emo: 'vui' }, { lid: 'a2', ord: 2, en: 'Bye', who: 'Jason', gs: 1 }] });
[st, o] = await adm('tm/lines-count', { game: G });
assert(o.n === 2 && o.who === 2 && o.who_doan === 1, 'per-line script store');
[st, o] = await adm('kho/carry', { prop: [[G.toLowerCase(), 'Fast Travel', 'Dịch chuyển nhanh', 'Đi nhanh', 3, T]], hist: [[G.toLowerCase(), 'Fast Travel', 'A', 'B', 'abc', '1.2.3.0/24', 'vip', T]] });
assert(o.prop === 1 && o.hist === 1 && db.prepare("SELECT kind FROM prop WHERE en='Fast Travel'").get().kind === 'z', 'website\'s proposals and history carried over');
[st, o] = await adm('kho/prop', {});
const pid = o.rows.find(x => x.en === 'Fast Travel').id;
await adm('kho/prop-act', { id: pid, act: 'ok', vi: 'Đi nhanh' });
assert(db.prepare("SELECT vi FROM l WHERE en='Fast Travel'").get().vi === 'Đi nhanh', 'proposal approved');
[st, o] = await adm('kho/hist', {});
const hid = o.rows.find(x => x.why === 'vip' && x.en.startsWith('An open line')).id;
[st, o] = await adm('kho/hist-restore', { id: hid });
assert(o.ok && db.prepare('SELECT vi FROM l WHERE id=3').get().vi === 'Bản sửa của 3 máy.', 'replaced line put back');
[st, o] = await adm('kho/state', {});
assert(o.meta.master === '1' && o.rows > 10 && /^100000014$/.test(o.meta.nid), 'state');
const no = await W.fetch(new Request('https://x/admin/wp/tm/import', { method: 'POST', body: '{}' }), env, ctx);
assert(no.status === 403, 'the shop tools need the key');
[st, o] = await adm('tm/d1/import', { game: 'D1 Game', items: [{ en: 'Locked with a speaker here.', vi: 'Khóa có người nói.', who: 'Jason', gd: 'nam', emo: 'vui' }] });
assert(o.added === 1 && db.prepare("SELECT who,emo,lk FROM l WHERE en='Locked with a speaker here.'").get().emo === 'vui', 'd1/import: locked with speaker and expression');
[st, o] = await adm('tm/d1/purge', { game: 'D1 Game' });
assert(o.deleted === 1 && gm('d1 game').n === 0, 'd1/purge');
console.log('all ok');
