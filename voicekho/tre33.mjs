// 31/12/2026: read only. How long the kho server takes to answer one line (/q), the way app 1.0.845 asked (no tl)
// and the way 1.0.846+ asks (tl:1 with the place). App 1.0.846 waited for this answer (at most 0.9 s) before it showed
// a line that it already had. Prints timings only, never a line's words.
const KHO = 'https://hongsub-kho.nvhnhi96.workers.dev/q', G = 'grand theft auto vi';
const post = async (b) => { const t0 = performance.now(); const r = await fetch(KHO, { method: 'POST', body: JSON.stringify(b) }); const j = r.ok ? await r.json() : null; return [performance.now() - t0, j]; };
const st = (a) => { const s = [...a].sort((x, y) => x - y), q = (p) => Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))]); return { n: s.length, med: q(0.5), p90: q(0.9), max: Math.round(s[s.length - 1]), over900: s.filter((x) => x >= 900).length }; };
const [, j0] = await post({ g: G, dev: 'ci-tre33-seed', t: ["Okay. I'm done."], w: 1, tl: 1 });
const rows = []; for (const w of (j0 && j0.tw) || []) for (const r of w[1] || []) if (r[1] && rows.length < 120) rows.push(r);
// no single place for the seed line: the store's own next lines (l, in the store's order) instead
if (rows.length < 20) for (const l of (j0 && j0.r) || []) if (l[1] === 's' && l[2] && rows.length < 120) rows.push([0, l[2]]);
console.log('TRE33 seed rows', rows.length, 'tl in answer', !!(j0 && j0.tl));
const A = [], B = [], Bwin = [];
for (let pass = 0; pass < 2; pass++) {
  for (let i = 1; i < Math.min(rows.length, 61); i += 2) {
    const en = rows[i][1], prev = rows[i - 1][0] || undefined;
    const a = await post({ g: G, dev: 'ci-tre33-a' + pass, t: [en], k: [], hs: [], w: 1 });
    const b = await post({ g: G, dev: 'ci-tre33-b' + pass, t: [en], k: [], hs: [], w: 1, tl: 1, po: prev ? [prev] : undefined });
    A.push(a[0]); B.push(b[0]); if (b[1] && b[1].tw && b[1].tw.length) Bwin.push(1);
  }
}
console.log('TRE33 no-tl (1.0.845)', JSON.stringify(st(A)));
console.log('TRE33 tl (1.0.846+)  ', JSON.stringify(st(B)), 'answers with next rows', Bwin.length);
