/* node vip/test.mjs : the VIP worker on Node's own SQLite in place of D1, WordPress and the AI faked (no network).
   VIP_SRC=/path/old/index.js node vip/test.mjs   tests another copy (to see the old code fail).
   Checks the daily caps of 16/12/2026: the free phrase (EXEMPT) is free only up to min(FREE_DAY, the code's soft cap)
   calls a day, and no code makes more than PER_DAY_ALL calls a day. Exits 1 when any check fails. */
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
process.removeAllListeners('warning');
const src = process.env.VIP_SRC || new URL('./src/index.js', import.meta.url).pathname;
const { default: W } = await import(pathToFileURL(src).href);
console.log('testing', src);

let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + m); };

/* ---------- D1 on node:sqlite ---------- */
const db = new DatabaseSync(':memory:');
const plain = r => (r ? { ...r } : r);
class St {
  constructor(sql) { this.sql = sql; this.p = []; }
  bind(...a) { this.p = a; return this; }
  _run() {
    const s = db.prepare(this.sql);
    if (/^\s*(SELECT|WITH)/i.test(this.sql) || /\bRETURNING\b/i.test(this.sql)) return { results: s.all(...this.p).map(plain), meta: {} };
    const r = s.run(...this.p); return { results: [], meta: { changes: Number(r.changes) } };
  }
  async all() { return this._run(); }
  async run() { return this._run(); }
  async first(c) { const r = this._run().results[0]; return r == null ? null : c ? r[c] : r; }
}
const DB = { prepare: s => new St(s), batch: async a => a.map(s => s._run()), exec: async q => { db.exec(q); } };
const waits = [];
const ctx = { waitUntil: p => waits.push(Promise.resolve(p).catch(() => {})) };
const env = { DB, KEY: 'k'.repeat(30), WP: 'https://wp.test/vip/cf/' };   // no env.AI: the AI is asked straight

/* ---------- the codes WordPress has ---------- */
const vnDay = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const today = vnDay(), mon = today.slice(0, 7), later = Math.floor(Date.now() / 1000) + 30 * 86400;
// [id, code, dev, days, act, exp, off, tier, lim, hint, quota, nq, day, nday, nd, mon, nmon]
const CODES = {
  plan:  [1, 'HGS-PLAN', 'devplan0001', 30, 1, later, 0, 'VIP tháng', 0, 1, 0, 0, '', 0, 0, '', 0],
  trial: [2, 'HGS-TRIAL', 'devtrial001', 3, 1, later, 0, 'VIP dùng thử', 0, 0, 0, 0, '', 0, 0, '', 0],
  pack:  [3, 'HGS-PACK', 'devpack0001', 0, 1, 0, 0, 'Gói câu', 0, 0, 100000, 0, '', 0, 0, '', 0],
  lim:   [4, 'HGS-LIM', 'devlim00001', 30, 1, later, 0, 'VIP Pro', 10000, 1, 0, 0, '', 0, 0, '', 0],
};

/* ---------- fetch: WordPress and the AI, faked ---------- */
let aiCalls = 0, wpCode = 0, used = [];
const AI_TEXT = '{"vi":"Xin chào"}';
globalThis.fetch = async (url, o = {}) => {
  const u = String(url);
  if (u.startsWith('https://api.anthropic.com/v1/messages')) {
    aiCalls++;
    if (o.headers['x-api-key'] !== 'sk-test-key') throw new Error('AI asked with the wrong key');
    const body = JSON.parse(o.body);
    if (!Array.isArray(body.messages) || !body.model) throw new Error('bad AI body');
    return new Response(JSON.stringify({ id: 'msg_t', type: 'message', role: 'assistant', model: body.model, content: [{ type: 'text', text: AI_TEXT }], stop_reason: 'end_turn',
      usage: { input_tokens: 1000, output_tokens: 50, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  if (u.startsWith(env.WP)) {
    if (o.headers['x-hgs-key'] !== env.KEY) throw new Error('WordPress asked without the key');
    const p = new URL(u).pathname.split('/').pop();
    if (p === 'sync') return new Response(JSON.stringify({ ok: true, rows: Object.values(CODES), ck: 'sk-test-key', model: 'claude-haiku-5-5' }), { status: 200 });
    if (p === 'code') { wpCode++; return new Response(JSON.stringify({ ok: false, code: 'vip_bad', message: 'Mã VIP không đúng.', status: 403 }), { status: 200 }); }
    if (p === 'use') { used.push(JSON.parse(o.body)); return new Response(JSON.stringify({ ok: true }), { status: 200 }); }
  }
  throw new Error('network call not allowed in the test: ' + u);
};

/* ---------- helpers ---------- */
const FREE = 'Existing Vietnamese: <<<Xin chào>>>\nCheck the lines above.';   // a question with the free phrase
let n = 0;
const LINE = () => 'Translate this subtitle line into Vietnamese: "Hello there number ' + (++n) + '"';
async function ask(k, prompt) {
  const c = CODES[k];
  const res = await W.fetch(new Request('https://vip.test/ask', { method: 'POST', body: JSON.stringify({ code: c[1], dev: c[2], prompt, shape: '{"vi":"..."}' }), headers: { 'CF-Connecting-IP': '203.0.113.7' } }), env, ctx);
  return { st: res.status, b: await res.json() };
}
const use = k => plain(db.prepare('SELECT * FROM v_use WHERE id=?').get(CODES[k][0]));
// the day's counters set straight in the database (instead of thousands of calls); the minute counter cleared
const setUse = (k, { nd = 0, nday = 0, nmon = nd, nq = 0 }) => db.prepare('UPDATE v_use SET day=?, nd=?, nday=?, mon=?, nmon=?, nq=?, mm=0, nmin=0 WHERE id=?').run(today, nd, nday, mon, nmon, nq, CODES[k][0]);
const lastLog = k => plain(db.prepare('SELECT * FROM v_log WHERE id=? ORDER BY s DESC LIMIT 1').get(CODES[k][0]));
const PEAK = /Máy chủ VIP đang cao điểm/;
const good = r => r.st === 200 && r.b.ok === true && r.b.data && r.b.data.vi === 'Xin chào';
const limited = (r, re) => r.st === 429 && r.b.code === 'vip_limit' && (!re || re.test(r.b.message || ''));
const show = r => r.st + ' ' + (r.b.code || (r.b.ok ? 'ok' : '')) + (r.b.message ? ' "' + r.b.message.slice(0, 60) + '"' : '');

/* ---------- 1. a normal line, monthly plan ---------- */
let r = await ask('plan', LINE());
ok(good(r) && r.b.cf === 1, 'monthly plan: a normal line is translated (' + show(r) + ')');
let u = use('plan');
ok(u && u.nd === 1 && u.nday === 1 && u.nmon === 1 && u.day === today, 'and counted: nd 1, nday 1, nmon 1 (nd ' + (u && u.nd) + ', nday ' + (u && u.nday) + ')');
ok(lastLog('plan') && lastLog('plan').cnt === 1 && lastLog('plan').tin === 1000 && lastLog('plan').tout === 50, 'the log row has cnt 1 and the AI\'s tokens');
ok(u && u.cu > 0 && Math.abs(u.cu - (1000 / 1e6 * 0.10 + 50 / 1e6 * 0.50)) < 1e-9, 'its AI cost is counted from the answer\'s usage (' + (u && u.cu) + ')');
ok(wpCode === 0, 'a known code tied to its device: WordPress not asked about it');

/* ---------- 2. the free phrase, monthly plan (soft cap 1500 -> free cap 1500) ---------- */
r = await ask('plan', FREE);
u = use('plan');
ok(good(r) && u.nd === 1 && u.nday === 2 && lastLog('plan').cnt === 0, 'plan: the free phrase is not counted (nd stays 1, nday 2) (' + show(r) + ', nd ' + u.nd + ')');
setUse('plan', { nd: 0, nday: 1499 });
r = await ask('plan', FREE); u = use('plan');
ok(good(r) && u.nd === 0 && u.nday === 1500, 'plan: free call no. 1500 of the day (nday - nd = 1499) is still free (nd ' + u.nd + ')');
setUse('plan', { nd: 0, nday: 1500 });
r = await ask('plan', FREE); u = use('plan');
ok(good(r) && u.nd === 1 && lastLog('plan').cnt === 1, 'plan: past the free cap (nday - nd = 1500) the phrase counts like a line (nd 0 -> ' + u.nd + ')');
setUse('plan', { nd: 1500, nday: 2000 });
r = await ask('plan', FREE);
ok(good(r), 'plan: at the soft cap (nd 1500) with free calls left (500), the phrase still passes (' + show(r) + ')');
setUse('plan', { nd: 1500, nday: 2000 });
r = await ask('plan', LINE());
ok(limited(r, PEAK), 'plan: at the soft cap a normal line gets the peak message (' + show(r) + ')');
setUse('plan', { nd: 1500, nday: 3000 });
const ai0 = aiCalls;
r = await ask('plan', FREE);
ok(limited(r, PEAK), 'plan: soft cap reached (nd 1500) and free calls used up (1500): the phrase gets the peak message (' + show(r) + ')');
ok(aiCalls === ai0, 'and the AI is not asked');

/* ---------- 3. trial code: soft 400 -> free cap 400 ---------- */
setUse('trial', { nd: 0, nday: 399 });
r = await ask('trial', FREE); u = use('trial');
ok(good(r) && u.nd === 0, 'trial: free call no. 400 (nday - nd = 399) is free (nd ' + u.nd + ', ' + show(r) + ')');
setUse('trial', { nd: 0, nday: 400 });
r = await ask('trial', FREE); u = use('trial');
ok(good(r) && u.nd === 1, 'trial: past 400 free calls the phrase counts (nd 0 -> ' + u.nd + ', ' + show(r) + ')');
setUse('trial', { nd: 400, nday: 800 });
r = await ask('trial', FREE);
ok(limited(r, PEAK), 'trial: 400 lines and 400 free calls used: the phrase gets the peak message (' + show(r) + ')');
setUse('trial', { nd: 400, nday: 500 });
r = await ask('trial', FREE);
ok(good(r), 'trial: 400 lines but only 100 free calls used: the phrase still passes (' + show(r) + ')');

/* ---------- 4. line pack (quota > 0): free cap 1500, then nq goes up ---------- */
setUse('pack', { nd: 10, nday: 10, nq: 10 });
r = await ask('pack', LINE()); u = use('pack');
ok(good(r) && u.nq === 11 && r.b.left === 100000 - 11, 'pack: a normal line takes one off the pack (nq 10 -> ' + u.nq + ', left ' + r.b.left + ')');
setUse('pack', { nd: 0, nday: 1499, nq: 10 });
r = await ask('pack', FREE); u = use('pack');
ok(good(r) && u.nq === 10 && lastLog('pack').cq === 0, 'pack: the free phrase under the cap (nday - nd = 1499) is free (nq stays ' + u.nq + ')');
setUse('pack', { nd: 0, nday: 1500, nq: 10 });
r = await ask('pack', FREE); u = use('pack');
ok(good(r) && u.nq === 11 && lastLog('pack').cq === 1 && r.b.left === 100000 - 11, 'pack: past the free cap (nday - nd = 1500) the phrase takes a line (nq 10 -> ' + u.nq + ')');
setUse('pack', { nd: 5999, nday: 5999, nq: 10 });
r = await ask('pack', LINE());
ok(good(r), 'pack: call no. 6000 of the day (nday 5999) still passes (' + show(r) + ')');

/* ---------- 5. 6000 calls a day: every code stops, phrase or not ---------- */
for (const [k, re] of [['plan', PEAK], ['trial', PEAK], ['pack', null], ['lim', /6\.000 câu mỗi ngày/]]) {
  for (const [what, p] of [['a normal line', LINE], ['the free phrase', () => FREE]]) {
    setUse(k, { nd: 0, nday: 6000, nmon: 0, nq: 0 });
    const a = aiCalls;
    r = await ask(k, p());
    ok(limited(r, re) && aiCalls === a, k + ': nday 6000, ' + what + ': vip_limit 429, AI not asked (' + show(r) + ')');
  }
}

/* ---------- 6. the counts go back to WordPress ---------- */
await Promise.all(waits);
const logged = db.prepare('SELECT COALESCE(SUM(cnt),0) c, COUNT(*) n FROM v_log').get();
const pr = await W.fetch(new Request('https://vip.test/admin/push', { method: 'POST', headers: { 'x-hgs-key': env.KEY } }), env, ctx);
const pj = await pr.json();
const items = used.flatMap(x => x.items || []);
ok(pj.ok && pj.sent === logged.n && items.reduce((s, x) => s + x[3], 0) === logged.c && items.reduce((s, x) => s + x[4], 0) === logged.n,
  'admin/push hands every call and counted line to WordPress (' + logged.n + ' calls, ' + logged.c + ' counted)');
ok(db.prepare('SELECT COUNT(*) n FROM v_log').get().n === 0, 'and the log rows handed over are deleted');

console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
