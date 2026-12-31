/* 30/12/2026 (shop: "có cách nào chỉnh cho các tivi khác cùng dùng được", "làm cả 3 cách"): the colours that make a patch vanish on a TV, kept by the
   TV's model. A customer who picked them once (nine pieces or a photograph) spares the next one with the same model. What is kept: the model and ten
   numbers, the day. No device, no address (the address only counts how many one connection sent today, in the table u like the other calls).
     GET  /tvc?n=SONY BRAVIA BF1          -> { n: how many, m: 'h' (HDR) | 't', p: [9 numbers] }   (n 0: nobody yet)
     POST /tvc  { n, m, p, e }            -> { ok: true }
   p: how much of each colour (red, green, blue) is told to the TV at three depths of the picture (0.04, 0.163, 1 of white). The answer is the
   median of the newest 15 of the way (HDR or not) most of them have: one wrong pick, or a hundred from one house, changes nothing. */
const T1 = 'CREATE TABLE IF NOT EXISTS tvc (id INTEGER PRIMARY KEY, n TEXT NOT NULL, m TEXT NOT NULL, p TEXT NOT NULL, d TEXT NOT NULL)', T2 = 'CREATE INDEX IF NOT EXISTS tvc_n ON tvc (n, id)';
const KEEP = 40, NEW = 15, DAY_IP = 12, DAY_SAME = 2;
let made = false;
async function ready(env) { if (made) return; await env.DB.batch([env.DB.prepare(T1), env.DB.prepare(T2)]); made = true; }
export const tvName = (v) => { const n = String(v || '').toUpperCase().replace(/[^A-Z0-9 .()\/-]+/g, ' ').replace(/\s+/g, ' ').trim(); return n.length >= 4 && n.length <= 40 && /[0-9]/.test(n) ? n : ''; };
const nums = (p) => Array.isArray(p) && p.length === 9 && p.every((v) => typeof v === 'number' && v >= 0.3 && v <= 3.3) ? p.map((v) => Math.round(v * 1000) / 1000) : null;
const med = (a) => { const s = a.slice().sort((x, y) => x - y), k = s.length >> 1; return s.length & 1 ? s[k] : (s[k - 1] + s[k]) / 2; };
export function tvcSum(rows) {
  const ok = rows.map((r) => { let p = null; try { p = nums(JSON.parse(r.p)); } catch (e) { p = null; } return p && { m: r.m, p }; }).filter(Boolean).slice(0, NEW);
  if (!ok.length) return { n: 0 };
  const h = ok.filter((r) => r.m === 'h').length, m = h * 2 >= ok.length ? 'h' : 't', a = ok.filter((r) => r.m === m);
  return { n: a.length, m, p: a[0].p.map((v, i) => Math.round(med(a.map((r) => r.p[i])) * 1000) / 1000) };
}
export async function tvcGet(env, u) {
  const n = tvName(u.searchParams.get('n')); if (!n) return { n: 0 };
  await ready(env);
  return tvcSum((await env.DB.prepare('SELECT m, p FROM tvc WHERE n = ?1 ORDER BY id DESC LIMIT ?2').bind(n, NEW * 2).all()).results || []);
}
/* day: the day in Vietnam; ip: the caller's address */
export async function tvcPut(env, b, day, ip) {
  const n = tvName(b && b.n), m = b && (b.m === 'h' || b.m === 't') ? b.m : '', p = nums(b && b.p); if (!n || !m || !p) return [400, { ok: false, code: 'bad' }];
  await ready(env);
  const k1 = day + '|tvc|' + ip, k2 = k1 + '|' + n, up = (k) => env.DB.prepare('INSERT INTO u (d, n) VALUES (?1, 1) ON CONFLICT(d) DO UPDATE SET n = n + 1 RETURNING n').bind(k);
  const a = await up(k1).first('n'), s = await up(k2).first('n'); if (a > DAY_IP) return [429, { ok: false, code: 'many' }];
  if (s > DAY_SAME) return [200, { ok: true, kept: 0 }];   /* the same house for the same TV again today: enough of it */
  await env.DB.prepare('INSERT INTO tvc (n, m, p, d) VALUES (?1, ?2, ?3, ?4)').bind(n, m, JSON.stringify(p), day).run();
  await env.DB.prepare('DELETE FROM tvc WHERE n = ?1 AND id NOT IN (SELECT id FROM tvc WHERE n = ?1 ORDER BY id DESC LIMIT ?2)').bind(n, KEEP).run();
  return [200, { ok: true }];
}
