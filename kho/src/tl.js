/* 28/12/2026 (shop: "Cho app lấy lời dịch từ bảng từng câu thoại (tl) ... Máy chủ kho tra bảng tl trước, không có mới lấy
   bảng l ... App gửi kèm tên người nói nếu game có hiện tên. Không có tên thì dựa vào các câu trước đó và thứ tự ord trong
   tl để chọn đúng đoạn thoại. Vẫn không chắc thì dùng lời trong bảng l ... Không ghi đè, không xóa bảng l. Lời hiện trên
   màn hình và giọng đọc phải lấy cùng một dòng").

   tl is the game's script, one row per dialogue line, in the game's order (ord). The main store (l) keeps one Vietnamese
   line per English sentence, so "Okay. I'm done." says the same thing for Jason to Lucia, Lucia to Jason and a passer-by.
   tl says it per line: ord 1699 Jason "Rồi, anh thôi.", ord 1771 Lucia "Rồi, em thôi.", ord 272145 a passer-by
   "Rồi, tao thôi!". Here a sentence's rows in tl are found by the same key as l (hk('s', trKey(en)), column hk, index
   tl_hk), and one row is chosen:
     1. every row of the sentence says the same Vietnamese: that one (most sentences);
     2. the app tells where the player is (po: the ord of the line before, or up to 12 places it may be): a row just after
        one of them (up to WIN_AFTER lines), the speaker's own row first when the app gives a name (sp);
     3. the app gives the speaker's name: the rows of that speaker, if they all say the same;
     4. none of these: no row; the app shows l's line, and keeps the rows' places (c, up to 12) to send as po with the
        next line, which then tells the scene.
   Tried on the 489,648 lines of GTA VI (each line read after 0-14 lines before it, 30% of lines missed by the reader):
   of the 93,592 lines whose English is said in more than one way, 95.4% get the right line with the speaker's name,
   95.2% without it (l's line alone: 59.7%). The app also gets the next lines of tl after the row chosen (tw), so the
   next lines are found on the phone with no question. */
import { trKey, hk } from './index.js';

export const TL_WIN = 60;        // tl rows sent after a row chosen (the scene goes on there)
export const WIN_AFTER = 60;     // a row up to this many lines after the place the app gives is the scene's
const CAP = 600;                 // tl rows read at most for one question ("Yeah!" alone has 1,208)

/* the live store's tl has no hk yet: added once by the cron (tlMigrate below) */
export const TL_HK_SQL = [
  'ALTER TABLE tl ADD COLUMN hk INTEGER',
  'CREATE INDEX IF NOT EXISTS tl_hk ON tl(g, hk, ord)',
];
export const vnorm = s => String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim();
/* a speaker's first name, as the voices key it (pc/web.html vkRoleName) */
export const first = w => String(w || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ')[0] || '';

/* C: a sentence's tl rows, sorted by ord ({ord, vi, who, ...}); sp: the speaker's name ('' if none); po: places (ords).
   -> {r: the row, how, at: where the player may be now (the row's ord, or several when the same words come in several
   places and nothing tells which)} or null */
export function tlPick(C, sp, po, part) {
  if (!C || !C.length) return null;
  const s = first(sp);
  let near = [];
  if (po && po.length) {
    for (const p of po) for (const c of C) { const d = c.ord - p; if (d > -3 && d <= WIN_AFTER) near.push([c, Math.abs(d)]); }
    if (s) { const m = near.filter(x => first(x[0].who) === s); if (m.length) near = m; }
    near.sort((a, b) => a[1] - b[1] || a[0].ord - b[0].ord);
  }
  if (near.length) { const r = near[0][0]; return { r, how: new Set(C.map(c => vnorm(c.vi))).size === 1 ? 1 : 2, at: [r.ord] }; }
  const all = (L, how) => ({ r: L[0], how, at: L.length <= 12 ? L.map(c => c.ord) : [] });
  if (part) return null;
  if (new Set(C.map(c => vnorm(c.vi))).size === 1) return all(C, 1);
  if (s) { const m = C.filter(c => first(c.who) === s); if (m.length && new Set(m.map(c => vnorm(c.vi))).size === 1) return all(m, 3); }
  return null;
}

/* the forms of a text looked for in tl: the whole text, without "NAME:", its screen lines joined, each screen line (a
   subtitle with the mission's objective under it). Not its sentences one by one: "Okay. I'm donne." is not "Okay." */
export function tlKeys(text) {
  const t = String(text || '').trim(), NAME = /^([A-Z][A-Za-z0-9' .\-]{1,24}):\s+([\s\S]{4,})$/, out = [t];
  const m = NAME.exec(t); if (m) out.push(m[2]);
  const L = t.split('\n').map(x => x.trim()).filter(Boolean);
  if (L.length >= 2) { out.push(L.join(' ')); if (m) out.push(L.join(' ').replace(NAME, '$2')); if (L.length <= 6) L.forEach(l => { out.push(l); const m2 = NAME.exec(l); if (m2) out.push(m2[2]); }); }
  return [...new Set(out.map(trKey).filter(k => k.length >= 2))];
}

/* the question for a set of sentence keys (one read of the index, at most CAP rows) */
export const tlRowsSql = 'SELECT hk,ord,vi,who,gd,emo,gs FROM tl INDEXED BY tl_hk WHERE g=?1 AND hk IN (SELECT value FROM json_each(?2)) ORDER BY hk,ord LIMIT ' + CAP;
/* the rows just after the places the app gives (a common sentence, "Yeah!", has more rows than CAP) */
export const tlNearSql = 'SELECT t.hk,t.ord,t.vi,t.who,t.gd,t.emo,t.gs FROM json_each(?3) p JOIN tl t INDEXED BY tl_hk ON t.g=?1 AND t.hk IN (SELECT value FROM json_each(?2)) AND t.ord > p.value - 3 AND t.ord <= p.value + ' + WIN_AFTER + ' LIMIT 200';
export const tlWinSql = 'SELECT ord,en,vi,who,gd,emo,gs FROM tl INDEXED BY tl_ord WHERE g=?1 AND ord>?2 ORDER BY ord LIMIT ?3';

/* one answer per text that has rows in tl. F: tlKeys(text) of each text; spOf(i): the name for text i; po: places.
   -> [{i, key, p: tlPick's answer or null, c: places}] */
export function tlChoose(F, rows, spOf, po, keys, nearRows) {
  const by = new Map(), seen = new Set();
  for (const r of (rows || []).concat(nearRows || [])) { if (seen.has(r.ord)) continue; seen.add(r.ord); let a = by.get(r.hk); if (!a) by.set(r.hk, a = []); a.push(r); }
  for (const a of by.values()) a.sort((x, y) => x.ord - y.ord);
  /* a sentence whose rows were not all read (more than CAP) is never "said one way" */
  const capped = (rows || []).length >= CAP ? new Set((rows || []).slice(-1).map(r => r.hk)) : new Set();
  const res = [];
  const one = (i, list) => {
    for (const k of list) {
      const C = by.get(hk('s', k)); if (!C) continue;
      const p = tlPick(C, spOf(i), po, capped.has(C[0].hk)), c = p ? p.at : C.length <= 12 ? C.map(x => x.ord) : [];
      res.push({ i, key: k, p, c, n: C.length }); return;
    }
  };
  F.forEach((f, i) => one(i, f));
  (keys || []).forEach((k, j) => one(-1 - j, [k]));
  return res;
}
/* the lines the player read just before (pk: their keys, the last first). A sentence still not sure is looked for just
   after one of them (up to PREV lines after): "Whoa, you good?" is said the same way in 10 places, "Okay! I'm done!"
   in 8 ways, but only one of them comes just after the other. One read of the index per candidate row. */
export const PREV = 8;
export const tlPrevSql = 'SELECT c.hk,c.ord,c.vi,c.who,c.gd,c.emo,c.gs,MIN(c.ord-p.ord) d FROM tl c INDEXED BY tl_hk JOIN tl p INDEXED BY tl_hk ON p.g=?1 AND p.hk IN (SELECT value FROM json_each(?3)) AND p.ord >= c.ord - ' + PREV + ' AND p.ord < c.ord WHERE c.g=?1 AND c.hk IN (SELECT value FROM json_each(?2)) GROUP BY c.ord ORDER BY d, c.ord LIMIT 200';
/* M: the rows of one sentence just after a line read before -> the same answer as tlChoose's, or null */
export function tlAfter(M, sp) {
  if (!M || !M.length) return null;
  const one = L => new Set(L.map(c => vnorm(c.vi))).size === 1, s = first(sp), at = L => L.length <= 12 ? L.map(c => c.ord) : [];
  const d0 = M[0].d, best = M.filter(c => c.d === d0);   // the nearest after the line before first
  if (one(best)) return { p: { r: best[0], how: 4, at: at(best) }, c: at(best) };
  if (s) { const m = best.filter(c => first(c.who) === s); if (m.length && one(m)) return { p: { r: m[0], how: 4, at: at(m) }, c: at(m) }; }
  return M.length <= 12 ? { p: null, c: M.map(c => c.ord) } : null;
}
/* one answer as the app takes it: [text index, key, ord, vi, who, gd, emo, how, [places]] (ord 0, vi '': not sure) */
export const tlOut = x => x.p ? [x.i, x.key, x.p.r.ord, x.p.r.vi, x.p.r.who || '', x.p.r.gd || '', x.p.r.emo || '', x.p.how, x.c] : [x.i, x.key, 0, '', '', '', '', 0, x.c];
export const twOut = r => [r.ord, r.en, r.vi, r.who || '', r.gd || '', r.emo || ''];

/* the live store, once (cron, after this code is deployed): column hk, filled 20,000 rows a minute (GTA VI: ~25 minutes),
   then the index. Until the index is there, /q answers as before (its tl question fails quietly). meta tlhk = done after. */
export async function tlMigrate(env, n = 20000) {
  const m = await env.DB.prepare("SELECT v FROM meta WHERE k='tlhk'").first('v').catch(() => null);
  if (m === 'done') return { done: 1 };
  const has = await env.DB.prepare('SELECT hk FROM tl LIMIT 0').all().then(() => true, () => false);
  if (!has) await env.DB.prepare(TL_HK_SQL[0]).run();
  const rows = (await env.DB.prepare('SELECT g,lid,v,en FROM tl WHERE hk IS NULL LIMIT ?1').bind(n).all()).results || [];
  const up = rows.map(r => [r.g, r.lid, r.v, hk('s', trKey(r.en))]);
  for (let i = 0; i < up.length; i += 500) await env.DB.prepare('UPDATE tl SET hk=j.value->>3 FROM json_each(?1) j WHERE tl.g=j.value->>0 AND tl.lid=j.value->>1 AND tl.v=j.value->>2').bind(JSON.stringify(up.slice(i, i + 500))).run();
  if (rows.length < n) {
    await env.DB.prepare(TL_HK_SQL[1]).run();
    await env.DB.prepare("INSERT INTO meta(k,v) VALUES('tlhk','done') ON CONFLICT(k) DO UPDATE SET v='done'").run();
    return { filled: rows.length, done: 1 };
  }
  return { filled: rows.length, done: 0 };
}
