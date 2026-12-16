/* Hóng Sub VIP on Cloudflare (hongsub-vip), 16/12/2026. Shop owner: "ok chuyển đi mấy cái bạn đề xuất".
   A VIP member's lines used to be translated by honggame.store (wp/hong-sub-vip.php: /vip/ask and the light file
   hgs-vip.php): every line started the shop's website. Here the same work runs on Cloudflare:
     POST /ask   {code, dev, prompt, shape, img?, mode?, stream?}   same answer as hgs-vip.php: JSON, or (stream:1) events
                 "data: {d: piece}" while the AI writes and a last one with the whole answer and final:1.
                 An answer with code 'vip_light' sends the app back to honggame.store (the app does that by itself
                 when this server cannot be reached too).
   The VIP codes stay in WordPress (admin page, orders, SePay, Google Play, trial). This worker
     - copies the code list (and the Claude key) every 2 minutes  (GET  wp-json/hgs-sub/v1/vip/cf/sync)
     - asks WordPress about a code it does not know, or one not yet tied to a device; WordPress ties it, as before
                                                                   (POST wp-json/hgs-sub/v1/vip/cf/code)
     - hands the lines translated, summed per code and day, back every minute, so the admin page shows them
                                                                   (POST wp-json/hgs-sub/v1/vip/cf/use)
   Secret KEY: the WordPress option hgs_vcf_key (Hóng Sub VIP > VIP – Cloudflare).

   "Lách được việc trừ câu" (lỗi số 3): WordPress did not count a line whose question contained one of the phrases of the
   shared-library questions (EXEMPT): the app writes the question, so anyone could add such a phrase and translate
   without limit. The phrase still decides whether a line is taken off the customer's line pack (as before: those
   questions are the app's own checks), but every call now also counts its AI cost, measured here from the AI's own
   answer (tokens), against a hidden daily and monthly cap per code. That cost cannot be faked from the app. */

const API = 'https://api.anthropic.com/v1/messages';
const MODEL = 'claude-haiku-5-5';
const PER_MIN = 40;                                  // lines a minute for one code (HGS_VIP_PER_MIN)
const SOFT_DAY = 1500, SOFT_MONTH = 30000;           // hidden caps of the monthly plans, in lines (HGS_VIP_SOFT_*)
const TRIAL_TIER = 'VIP dùng thử', TRIAL_DAY = 400;
/* the hidden cost cap (USD, at the prices the admin page uses: 0.10 / 0.50 per million tokens in / out, 0.01 cached).
   A normal line costs about 0.0001: 0.6 a day is several times what a real player uses. */
const COST = { plan: [0.6, 8], trial: [0.1, 0.1], pack: [1.0, 15] };
/* 16/12/2026 (audit; shop: "ok sửa đi"): as wp/hong-sub-vip.php, a hard cap on every call of a code a day (HGS_VIP_PER_DAY),
   and the questions the phrase makes free are free only up to FREE_DAY a day per code (never more than the code's own
   daily allowance); after that they count like any line */
const PER_DAY_ALL = 6000, FREE_DAY = 1500;
const EXEMPT = /Existing Vietnamese:\s*<<<|Each already has a Vietnamese translation written by other players|kept in a shared store, each with the Vietnamese translation|You tell who says a subtitle line/;
const SEP = '\n\n----------\n';
const SYNC_MS = 2 * 60e3;
const TG = 't.me/honggamesub';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, x-hgs-key', 'Access-Control-Max-Age': '86400' };
const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS } });
class VipErr extends Error { constructor(code, msg, st) { super(msg); this.code = code; this.st = st; } }
const E = (code, msg, st) => new VipErr(code, msg, st);
const errBody = e => ({ code: e.code, message: e.message, data: { status: e.st } });
const vn = ms => new Date((ms == null ? Date.now() : ms) + 7 * 3600e3);   // Vietnam's clock (no summer time)
const vnDay = ms => vn(ms).toISOString().slice(0, 10);
const vnDate = s => { const d = vn(s * 1000).toISOString(); return d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4); };
const num = n => String(Math.max(0, n | 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
export const usd = (tin, tout, tcr) => tin / 1e6 * 0.10 + tout / 1e6 * 0.50 + tcr / 1e6 * 0.01;

const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS v_code (id INTEGER PRIMARY KEY, code TEXT NOT NULL, dev TEXT, days INTEGER, act INTEGER, exp INTEGER, off INTEGER, tier TEXT, lim INTEGER, hint INTEGER, quota INTEGER, at INTEGER)',
  'CREATE UNIQUE INDEX IF NOT EXISTS v_code_code ON v_code(code)',
  "CREATE TABLE IF NOT EXISTS v_use (id INTEGER PRIMARY KEY, day TEXT NOT NULL DEFAULT '', nd INTEGER NOT NULL DEFAULT 0, nday INTEGER NOT NULL DEFAULT 0, mon TEXT NOT NULL DEFAULT '', nmon INTEGER NOT NULL DEFAULT 0, nq INTEGER NOT NULL DEFAULT 0, cday TEXT NOT NULL DEFAULT '', cu REAL NOT NULL DEFAULT 0, cmon TEXT NOT NULL DEFAULT '', cum REAL NOT NULL DEFAULT 0, mm INTEGER NOT NULL DEFAULT 0, nmin INTEGER NOT NULL DEFAULT 0)",
  'CREATE TABLE IF NOT EXISTS v_log (s INTEGER PRIMARY KEY AUTOINCREMENT, id INTEGER, day TEXT, cnt INTEGER, cq INTEGER, tin INTEGER, tout INTEGER, tcr INTEGER, img INTEGER, t INTEGER, dg TEXT)',
  'CREATE TABLE IF NOT EXISTS v_meta (k TEXT PRIMARY KEY, v TEXT)',
  'CREATE TABLE IF NOT EXISTS v_pf (k TEXT PRIMARY KEY, pf TEXT, prev TEXT)',
  'CREATE TABLE IF NOT EXISTS v_bad (ip TEXT NOT NULL, h INTEGER NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (ip, h))',
];
async function ensure(env) { if (ensure.done) return; await env.DB.batch(SCHEMA.map(s => env.DB.prepare(s))); ensure.done = true; }
const setMeta = (env, k, v) => env.DB.prepare('INSERT INTO v_meta(k,v) VALUES(?1,?2) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind(k, String(v));
let META = null, META_AT = 0;
async function meta(env) {
  if (META && Date.now() - META_AT < 30000) return META;
  const r = await env.DB.prepare('SELECT k,v FROM v_meta').all(); const m = {}; (r.results || []).forEach(x => { m[x.k] = x.v; });
  META = m; META_AT = Date.now(); return m;
}

/* ---------- WordPress ---------- */
const WPB = env => env.WP || 'https://honggame.store/wp-json/hgs-sub/v1/vip/cf/';
async function wp(env, path, body) {
  const r = await fetch(WPB(env) + path + '?_=' + Date.now(), {
    method: body ? 'POST' : 'GET', cf: { cacheTtl: 0 },
    headers: { 'x-hgs-key': env.KEY || '', 'User-Agent': 'hongsub-vip', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j) throw new Error('WordPress ' + path + ': HTTP ' + r.status);
  return j;
}
/* a row from WordPress [id, code, dev, days, act, exp, off, tier, lim, hint, quota, nq, day, nday, nd, mon, nmon] */
const CODE_UP = "INSERT INTO v_code(id,code,dev,days,act,exp,off,tier,lim,hint,quota,at) SELECT value->>0,value->>1,value->>2,value->>3,value->>4,value->>5,value->>6,value->>7,value->>8,value->>9,value->>10,?2 FROM json_each(?1) WHERE true ON CONFLICT(id) DO UPDATE SET code=excluded.code,dev=excluded.dev,days=excluded.days,act=excluded.act,exp=excluded.exp,off=excluded.off,tier=excluded.tier,lim=excluded.lim,hint=excluded.hint,quota=excluded.quota,at=excluded.at";
/* the counts WordPress has (lines translated by older apps straight on honggame.store, and the counts already handed
   back): the larger of the two, the same day or month */
const USE_UP = "INSERT INTO v_use(id,nq,day,nday,nd,mon,nmon) SELECT value->>0,value->>11,value->>12,value->>13,value->>14,value->>15,value->>16 FROM json_each(?1) WHERE true ON CONFLICT(id) DO UPDATE SET nd=CASE WHEN v_use.day=excluded.day THEN max(v_use.nd,excluded.nd) WHEN v_use.day<excluded.day THEN excluded.nd ELSE v_use.nd END, nday=CASE WHEN v_use.day=excluded.day THEN max(v_use.nday,excluded.nday) WHEN v_use.day<excluded.day THEN excluded.nday ELSE v_use.nday END, day=max(v_use.day,excluded.day), nmon=CASE WHEN v_use.mon=excluded.mon THEN max(v_use.nmon,excluded.nmon) WHEN v_use.mon<excluded.mon THEN excluded.nmon ELSE v_use.nmon END, mon=max(v_use.mon,excluded.mon), nq=max(v_use.nq,excluded.nq)";
function rowStmts(env, rows, at) {
  const st = [];
  for (let i = 0; i < rows.length; i += 1500) {
    const part = JSON.stringify(rows.slice(i, i + 1500));
    st.push(env.DB.prepare(CODE_UP).bind(part, at), env.DB.prepare(USE_UP).bind(part));
  }
  return st;
}
/* the code list from WordPress: every 2 minutes (cron), and at once when the Claude key is not known yet */
export async function pull(env) {
  await ensure(env);
  const j = await wp(env, 'sync');
  if (!j.ok || !Array.isArray(j.rows)) throw new Error('WordPress sync: ' + JSON.stringify(j).slice(0, 160));
  const at = Date.now(), rows = j.rows.filter(r => Array.isArray(r) && r.length >= 17);
  const st = rowStmts(env, rows, at);
  st.push(env.DB.prepare('DELETE FROM v_code WHERE at < ?1').bind(at));   // codes deleted in WordPress (or long expired)
  st.push(setMeta(env, 'ck', j.ck || ''), setMeta(env, 'model', j.model || ''), setMeta(env, 'pulled', at));
  await env.DB.batch(st); META = null;
  return rows.length;
}
/* the lines translated, summed per code and day, to WordPress; then the log rows handed over are deleted */
export async function push(env) {
  await ensure(env);
  let sent = 0;
  for (let round = 0; round < 6; round++) {
    const rows = (await env.DB.prepare('SELECT * FROM v_log ORDER BY s LIMIT 4000').all()).results || [];
    if (!rows.length) break;
    const sum = new Map(), diag = [];
    for (const r of rows) {
      const k = r.id + '|' + r.day; let o = sum.get(k);
      if (!o) sum.set(k, o = [r.id, r.day, r.day.slice(0, 7), 0, 0, 0, 0, 0, 0, 0, 0]);
      o[3] += r.cnt; o[4] += 1; o[5] += r.cq; o[6] += r.tin; o[7] += r.tout; o[8] += r.tcr; o[9] += r.img; o[10] = Math.max(o[10], Math.floor(r.t / 1000));
      if (r.dg) { try { diag.push(JSON.parse(r.dg)); } catch (e) {} }
    }
    const m = await meta(env);
    const j = await wp(env, 'use', { items: [...sum.values()], diag: diag.slice(-80), err: m.errNew || '' });
    if (!j.ok) break;
    const last = rows[rows.length - 1].s;
    await env.DB.batch([env.DB.prepare('DELETE FROM v_log WHERE s <= ?1').bind(last)].concat(m.errNew ? [setMeta(env, 'errNew', '')] : []));
    META = null; sent += rows.length;
    if (rows.length < 4000) break;
  }
  return sent;
}

/* ---------- the code ---------- */
async function auth(env, b, ip) {
  const code = String(b.code || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20);
  const dev = String(b.dev || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 40);
  if (dev.length < 8) throw E('vip_bad', 'Thiếu mã máy.', 400);
  const h = Math.floor(Date.now() / 3600e3);
  const [bad, found] = await env.DB.batch([
    env.DB.prepare('SELECT n FROM v_bad WHERE ip=?1 AND h=?2').bind(ip, h),
    env.DB.prepare('SELECT * FROM v_code WHERE code=?1').bind(code),
  ]);
  if (((bad.results || [])[0] || {}).n > 30) throw E('vip_limit', 'Nhập sai mã quá nhiều lần. Thử lại sau 1 giờ.', 429);
  let row = (found.results || [])[0] || null;
  /* a code not copied yet (just bought), or not tied to a device yet: WordPress checks it and ties it to this device */
  if (code && (!row || !row.dev)) {
    let j = null;
    try { j = await wp(env, 'code', { code, dev }); } catch (e) { if (!row) throw E('vip_light', 'Dùng máy chủ đầy đủ.', 503); }
    if (j && j.ok && Array.isArray(j.row)) { await env.DB.batch(rowStmts(env, [j.row], Date.now())); row = (await env.DB.prepare('SELECT * FROM v_code WHERE id=?1').bind(j.row[0]).first()) || row; }
    else if (j && !j.ok && !row) {
      if (j.code === 'vip_bad') await env.DB.prepare('INSERT INTO v_bad(ip,h,n) VALUES(?1,?2,1) ON CONFLICT(ip,h) DO UPDATE SET n=n+1').bind(ip, h).run();
      throw E(j.code || 'vip_bad', j.message || 'Mã VIP không đúng.', j.status || 403);
    }
  }
  if (row && !row.dev) throw E('vip_light', 'Dùng máy chủ đầy đủ.', 503);   // WordPress could not tie it now: the app asks honggame.store
  if (!row) {
    await env.DB.prepare('INSERT INTO v_bad(ip,h,n) VALUES(?1,?2,1) ON CONFLICT(ip,h) DO UPDATE SET n=n+1').bind(ip, h).run();
    throw E('vip_bad', 'Mã VIP không đúng. Kiểm tra lại từng ký tự, hoặc nhắn nhóm Telegram Hóng Sub (' + TG + ').', 403);
  }
  if (row.off) throw E('vip_off', 'Mã VIP này đã bị khóa. Nhắn nhóm Telegram Hóng Sub (' + TG + ').', 403);
  if (row.dev !== dev) throw E('vip_device', 'Mã VIP này đang dùng trên máy khác. Muốn đổi máy, nhắn nhóm Telegram Hóng Sub (' + TG + ').', 403);
  row.until = row.exp && !row.quota ? row.exp : 0;
  if (row.until && row.until * 1000 < Date.now()) throw E('vip_expired', 'Mã VIP đã hết hạn ngày ' + vnDate(row.until) + '. Gia hạn tại Hóng Game Store, hoặc nhắn nhóm Telegram Hóng Sub (' + TG + ').', 403);
  return row;
}
function soft(row) {
  if (row.quota > 0 || row.lim > 0) return [0, 0];
  if (row.tier === TRIAL_TIER) return [TRIAL_DAY, TRIAL_DAY];
  return [SOFT_DAY, SOFT_MONTH];
}
const costCap = row => row.tier === TRIAL_TIER ? COST.trial : (row.quota > 0 || row.lim > 0) ? COST.pack : COST.plan;

/* ---------- the AI ---------- */
/* Anthropic does not serve some places a Cloudflare machine may be in: then the call goes through a Durable Object
   kept in western North America (where the AI's own servers are, so the line takes no longer) */
let VIA_DO = 0;
export class Ai {
  constructor(state, env) { this.env = env; }
  async fetch(req) {
    const h = {}; for (const k of ['x-api-key', 'anthropic-version', 'content-type']) h[k] = req.headers.get(k) || '';
    return fetch(API, { method: 'POST', headers: h, body: await req.text() });
  }
}
async function aiCall(env, key, body) {
  const init = () => ({ method: 'POST', headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (Date.now() > VIA_DO || !env.AI) {
    const r = await fetch(API, init());
    if (r.status !== 403 || !env.AI) return r;
    const t = await r.clone().text();
    if (!/forbidden|not allowed|region|country|territor/i.test(t)) return r;
    VIA_DO = Date.now() + 30 * 60e3;
  }
  return env.AI.get(env.AI.idFromName('ai-' + (Math.random() * 6 | 0)), { locationHint: 'wnam' }).fetch('https://ai/', init());
}
async function sha(s) { return [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join(''); }

function aiError(st, text) {
  let em = 'HTTP ' + st; try { const j = JSON.parse(text); if (j && j.error && j.error.message) em = String(j.error.message); } catch (e) {}
  return { em, e: /credit/i.test(em) ? E('vip_credit', 'Máy chủ VIP tạm hết lượt, shop đang xử lý.', 503)
    : (st === 429 || st === 529 || st >= 500) ? E('vip_busy', 'AI đang bận, thử lại sau giây lát.', 503)
    : E('vip_busy', 'Máy chủ VIP lỗi, shop đang xử lý.', 502) };
}
function dataOf(txt) { const a = txt.indexOf('{'), b = txt.lastIndexOf('}'); if (a < 0 || b <= a) return null; try { const d = JSON.parse(txt.slice(a, b + 1)); return d && typeof d === 'object' ? d : null; } catch (e) { return null; } }

async function ask(req, env, ctx) {
  const t0 = Date.now();
  const ip = req.headers.get('CF-Connecting-IP') || '';
  const raw = await req.text();
  if (raw.length > 3000000) throw E('vip_input', 'Ảnh gửi lên quá lớn.', 400);
  let b; try { b = JSON.parse(raw); } catch (e) { b = null; }
  if (!b || typeof b !== 'object') throw E('vip_input', 'Câu gửi lên không hợp lệ.', 400);
  await ensure(env);
  let m = await meta(env);
  if (!m.ck) { try { await pull(env); m = await meta(env); } catch (e) {} }
  if (!m.ck) throw E('vip_light', 'Dùng máy chủ đầy đủ.', 503);
  const row = await auth(env, b, ip);

  const today = vnDay(), mon = today.slice(0, 7), minute = Math.floor(Date.now() / 60e3);
  const u = await env.DB.prepare('INSERT INTO v_use(id,mm,nmin) VALUES(?1,?2,1) ON CONFLICT(id) DO UPDATE SET nmin=CASE WHEN mm=?2 THEN nmin+1 ELSE 1 END, mm=?2 RETURNING *').bind(row.id, minute).first();
  if (u.nmin > PER_MIN) throw E('vip_limit', 'Dịch quá nhanh, chờ vài giây.', 429);
  const nday = u.day === today ? u.nday : 0, nd = u.day === today ? u.nd : 0, nmon = u.mon === mon ? u.nmon : 0;
  if (row.lim > 0 && nday >= row.lim) throw E('vip_limit', 'Gói ' + (row.tier || 'VIP') + ' dịch tối đa ' + num(row.lim) + ' câu mỗi ngày, hôm nay đã dùng hết. Mai dùng tiếp, hoặc nâng cấp gói VIP để dịch nhiều hơn.', 429);
  const mode = String(b.mode || '');
  if (mode === 'hint' && !row.hint) return json({ ok: true, data: { hint: 'Gợi ý nhiệm vụ (trợ lý chơi game) không có trong gói VIP của mã này. Mua gói VIP mới trong mục Gói VIP để dùng.' }, until: row.until, lite: 1 });
  let prompt = String(b.prompt || '').trim();
  let shape = String(b.shape || '').trim();
  const img = String(b.img || '');
  if (!prompt || prompt.length > 40000) throw E('vip_input', 'Câu gửi lên không hợp lệ.', 400);
  if (shape.length > 2000) shape = '';
  const [sd, sm] = soft(row);
  if (nday >= PER_DAY_ALL) throw E('vip_limit', row.lim > 0 ? 'Gói ' + (row.tier || 'VIP') + ' dịch tối đa ' + num(Math.min(row.lim, PER_DAY_ALL)) + ' câu mỗi ngày, hôm nay đã dùng hết. Mai dùng tiếp, hoặc nâng cấp gói VIP để dịch nhiều hơn.' : 'Máy chủ VIP đang cao điểm, bản dịch có thể chậm hơn một chút.', 429);
  let cnt = EXEMPT.test(prompt) ? 0 : 1;   // the app's shared-library checks and "who says it": not taken off a line pack
  if (!cnt && nday - nd >= (sd > 0 ? Math.min(FREE_DAY, sd) : FREE_DAY)) cnt = 1;   // 16/12/2026: past the free cap
  const peak = () => E('vip_limit', 'Máy chủ VIP đang cao điểm, bản dịch có thể chậm hơn một chút.', 429);
  if (cnt && sd > 0 && (nd >= sd || nmon >= sm)) throw peak();
  if (row.quota > 0 && u.nq >= row.quota) throw E('vip_limit', 'Gói VIP đã dùng hết ' + num(row.quota) + ' câu. Mua thêm gói câu trong mục Gói VIP, số câu được cộng dồn.', 429);
  /* lỗi số 3: the AI cost of every call, whatever the question says */
  const [cd, cm] = costCap(row), cu = u.cday === today ? u.cu : 0, cum = u.cmon === mon ? u.cum : 0;
  if (cu >= cd || cum >= cm) throw peak();

  /* the fixed instructions before the separator are cached by the AI (a tenth of the price on later lines); without the
     separator the server finds the part repeated between questions of the same kind itself */
  const content = [];
  let sepKind = 0; const plen = prompt.length;
  const at = prompt.indexOf(SEP);
  if (at > 0) { content.push({ type: 'text', text: prompt.slice(0, at), cache_control: { type: 'ephemeral' } }); prompt = prompt.slice(at + SEP.length); sepKind = 1; }
  else {
    const k = 'pf' + (await sha(prompt.slice(0, 80))).slice(0, 12);
    const p = await env.DB.prepare('SELECT pf, prev FROM v_pf WHERE k=?1').bind(k).first();
    if (p && p.pf && prompt.length > p.pf.length && prompt.startsWith(p.pf)) {
      content.push({ type: 'text', text: p.pf, cache_control: { type: 'ephemeral' } }); prompt = prompt.slice(p.pf.length); sepKind = 2;
    } else {
      const prev = (p && p.prev) || '', n = Math.min(prev.length, prompt.length); let i = 0;
      while (i < n && prev.charCodeAt(i) === prompt.charCodeAt(i)) i++;
      const cut = i > 0 ? prompt.lastIndexOf('\n', i - 1) : -1;
      ctx.waitUntil(env.DB.prepare('INSERT INTO v_pf(k,pf,prev) VALUES(?1,?2,?3) ON CONFLICT(k) DO UPDATE SET pf=excluded.pf, prev=excluded.prev').bind(k, cut >= 2400 ? prompt.slice(0, cut + 1) : '', prompt).run().catch(() => {}));
    }
  }
  if (img) {
    if (img.length > 2800000 || !/^[A-Za-z0-9+/=]+$/.test(img)) throw E('vip_input', 'Ảnh gửi lên quá lớn.', 400);
    content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: img } });
  }
  content.push({ type: 'text', text: prompt + (shape ? '\n\nReply with JSON only, exactly this shape: ' + shape : '\n\nReply with JSON only.') });
  const body = {
    model: m.model || MODEL, max_tokens: 1024,
    system: mode === 'hint'
      ? 'You are a friendly video game guide for Vietnamese players. Look at the screenshot, work out the current quest, objective or puzzle, and help the player get past it. Follow the instructions in the message and reply with one JSON object only, no other words.'
      : 'You translate video game text into natural Vietnamese for players. Follow the instructions in the message and reply with one JSON object only, no other words.',
    messages: [{ role: 'user', content }],
  };
  if (mode !== 'hint') { body.thinking = { type: 'disabled' }; body.output_config = { effort: 'low' }; }   // subtitles: no "thinking"
  const stream = !!b.stream && !img && !mode;
  if (stream) body.stream = true;

  let r = await aiCall(env, m.ck, body);
  if (r.status === 400) {
    const t = await r.clone().text();
    if (/thinking|effort|output_config/i.test(t)) { delete body.thinking; delete body.output_config; r = await aiCall(env, m.ck, body); }
  }
  if (r.status !== 200) {
    const t = await r.text(), x = aiError(r.status, t);
    ctx.waitUntil(setMeta(env, 'errNew', new Date().toISOString().slice(0, 16).replace('T', ' ') + ' ' + r.status + ': ' + x.em.slice(0, 300)).run().catch(() => {}));
    throw x.e;
  }

  /* count the line: the day's and month's lines and AI cost of the code, and a log row handed to WordPress */
  const cq = row.quota > 0 ? cnt : 0;
  const count = (tin, tout, tcr) => {
    const cost = usd(tin, tout, tcr), dg = JSON.stringify([vn().toISOString().slice(5, 19).replace('T', ' '), row.id, sepKind, plen, img ? 1 : 0, tin, 0, tcr, tout, 'cf']);
    return env.DB.batch([
      env.DB.prepare('UPDATE v_use SET nd=CASE WHEN day=?2 THEN nd+?3 ELSE ?3 END, nday=CASE WHEN day=?2 THEN nday+1 ELSE 1 END, day=?2, nmon=CASE WHEN mon=?4 THEN nmon+?3 ELSE ?3 END, mon=?4, nq=nq+?5, cu=CASE WHEN cday=?2 THEN cu+?6 ELSE ?6 END, cday=?2, cum=CASE WHEN cmon=?4 THEN cum+?6 ELSE ?6 END, cmon=?4 WHERE id=?1').bind(row.id, today, cnt, mon, cq, cost),
      env.DB.prepare('INSERT INTO v_log(id,day,cnt,cq,tin,tout,tcr,img,t,dg) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)').bind(row.id, today, cnt, cq, tin, tout, tcr, img ? 1 : 0, Date.now(), dg),
    ]);
  };
  const tokens = us => [(us.input_tokens | 0) + Math.round((us.cache_creation_input_tokens | 0) * 1.25), us.output_tokens | 0, us.cache_read_input_tokens | 0];
  const left = () => row.quota > 0 ? Math.max(0, row.quota - u.nq - cq) : null;

  if (!stream) {
    const j = await r.json().catch(() => ({}));
    const txt = (Array.isArray(j.content) ? j.content : []).filter(c => c && c.type === 'text').map(c => c.text).join('');
    await count(...tokens(j.usage || {}));
    return json({ ok: true, data: dataOf(txt), until: row.until, left: left(), ms: Date.now() - t0, lite: 1, cf: 1 });
  }

  /* streamed: each piece of the answer as it is written, then the whole answer (final:1) */
  const { readable, writable } = new TransformStream();
  const w = writable.getWriter(), enc = new TextEncoder();
  const send = o => w.write(enc.encode('data: ' + JSON.stringify(o) + '\n\n'));
  ctx.waitUntil((async () => {
    let txt = '', us = {}, buf = '', bad = '';
    try {
      const rd = r.body.getReader(), dec = new TextDecoder();
      for (;;) {
        const x = await rd.read(); if (x.done) break;
        buf += dec.decode(x.value, { stream: true }); let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const ln = buf.slice(0, i).replace(/\r$/, ''); buf = buf.slice(i + 1);
          if (!ln.startsWith('data:')) continue;
          let e; try { e = JSON.parse(ln.slice(5).trim()); } catch (er) { continue; }
          if (e.type === 'message_start' && e.message && e.message.usage) us = { ...us, ...e.message.usage };
          else if (e.type === 'message_delta' && e.usage) us = { ...us, ...e.usage };
          else if (e.type === 'content_block_delta' && e.delta && e.delta.type === 'text_delta' && e.delta.text) { txt += e.delta.text; await send({ d: e.delta.text }); }
          else if (e.type === 'error') bad = (e.error && e.error.message) || 'error';
        }
      }
    } catch (e) { bad = bad || String(e && e.message || e); }
    try {
      if (bad && !txt) await send({ ...errBody(E('vip_busy', 'AI đang bận, thử lại sau giây lát.', 503)), final: 1 });
      else { await count(...tokens(us)); await send({ ok: true, data: dataOf(txt), until: row.until, left: left(), ms: Date.now() - t0, lite: 1, cf: 1, final: 1 }); }
    } catch (e) { try { await send({ ...errBody(E('vip_busy', 'Máy chủ VIP lỗi, thử lại sau.', 502)), final: 1 }); } catch (e2) {} }
    try { await w.close(); } catch (e) {}
  })());
  return new Response(readable, { status: 200, headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no', ...CORS } });
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), path = url.pathname.replace(/\/+$/, '');
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    try {
      if (path === '/ask' && req.method === 'POST') return await ask(req, env, ctx);
      if (path === '' || path === '/') return json({ ok: true, app: 'hongsub-vip' });
      /* shop only: state, and the copy / hand-over run by hand */
      if (path.startsWith('/admin/')) {
        if (!env.KEY || req.headers.get('x-hgs-key') !== env.KEY) return json({ ok: false }, 403);
        await ensure(env);
        if (path === '/admin/pull') return json({ ok: true, codes: await pull(env) });
        if (path === '/admin/push') return json({ ok: true, sent: await push(env) });
        if (path === '/admin/stat') {
          const [c, l, top] = await env.DB.batch([env.DB.prepare('SELECT COUNT(*) n FROM v_code'), env.DB.prepare('SELECT COUNT(*) n FROM v_log'), env.DB.prepare('SELECT id,day,nd,nday,nq,round(cu,4) cu,round(cum,4) cum FROM v_use ORDER BY cu DESC LIMIT 10')]);
          const mm = await meta(env);
          return json({ ok: true, codes: c.results[0].n, waiting: l.results[0].n, top: top.results, pulled: +mm.pulled || 0, key: !!mm.ck, model: mm.model || '', via: VIA_DO > Date.now() ? 'do' : 'direct' });
        }
      }
      return json({ ok: false, error: 'not found' }, 404);
    } catch (e) {
      if (e instanceof VipErr) return json(errBody(e), e.st);
      return json(errBody(E('vip_light', 'Dùng máy chủ đầy đủ.', 503)), 503);   // anything unexpected: the app goes to honggame.store
    }
  },
  async scheduled(ev, env, ctx) {
    ctx.waitUntil((async () => {
      await ensure(env);
      try { await push(env); } catch (e) { console.log('push', String(e)); }
      const m = await meta(env);
      if (!(+m.pulled > Date.now() - SYNC_MS + 5000)) { try { await pull(env); } catch (e) { console.log('pull', String(e)); } }
      if (new Date().getUTCMinutes() === 11) await env.DB.prepare('DELETE FROM v_bad WHERE h < ?1').bind(Math.floor(Date.now() / 3600e3) - 3).run();
    })());
  },
};
