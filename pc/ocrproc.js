'use strict';
/* 25/12/2026 (shop: "vấn đề bộ đọc nên tham khảo cách bên họ thấy hay hơn", "làm"): Hóng Sub's text reader run straight on
   the computer (onnxruntime, MIT) instead of inside the page. The models and the arithmetic are the page's own; only the
   place they run changes. One such process reads the subtitles, a second one the rest of the screen (see ocrnat.js).
   The page talks to it over a MessagePort: {id,c:'det',d:rgba,w,h} -> {id,p}; {id,c:'rec',k,d:rgba,w,h} -> {id,T,idx,val}. */
const fs = require('fs'), os = require('os'), path = require('path');
const A = JSON.parse(process.argv[process.argv.length - 1]);
const up = process.parentPort;
let ort = null; const S = {};
if (A.low) { try { os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch (e) { /* ignore */ } }
const opt = { executionProviders: ['cpu'], graphOptimizationLevel: 'all', intraOpNumThreads: A.threads, interOpNumThreads: 1, enableCpuMemArena: false,
  extra: { session: { intra_op: { allow_spinning: '0' } } } };   /* no busy waiting: the game picture needs the processor too */
const M = [0.485, 0.456, 0.406], SD = [0.229, 0.224, 0.225];
async function run(m) {
  if (m.c === 'load') { S[m.k] = await ort.InferenceSession.create(new Uint8Array(m.buf), opt); return {}; }
  if (m.c === 'ping') return {};
  const d = m.d, W = m.w, H = m.h, n = W * H, t = new Float32Array(3 * n);
  if (m.c === 'det') {
    for (let i = 0; i < n; i++) { t[i] = (d[i * 4 + 2] / 255 - M[0]) / SD[0]; t[n + i] = (d[i * 4 + 1] / 255 - M[1]) / SD[1]; t[2 * n + i] = (d[i * 4] / 255 - M[2]) / SD[2]; }
    const s = S.det, o = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', t, [1, 3, H, W]) });
    return { p: new Float32Array(o[s.outputNames[0]].data) };
  }
  if (m.c === 'rec') {
    for (let i = 0; i < n; i++) { t[i] = d[i * 4 + 2] / 127.5 - 1; t[n + i] = d[i * 4 + 1] / 127.5 - 1; t[2 * n + i] = d[i * 4] / 127.5 - 1; }
    const s = S[m.k]; if (!s) throw new Error('no model ' + m.k);
    const o = (await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', t, [1, 3, H, W]) }))[s.outputNames[0]];
    const T = o.dims[1], C = o.dims[2], p = o.data, idx = new Int32Array(T), val = new Float32Array(T);
    for (let j = 0; j < T; j++) { let b = 0, bv = -1; const at = j * C; for (let c = 0; c < C; c++) { const v = p[at + c]; if (v > bv) { bv = v; b = c; } } idx[j] = b; val[j] = bv; }
    return { T, idx, val };
  }
  throw new Error('cmd');
}
let chain = Promise.resolve(), port = null;
function onMsg(p, m) { chain = chain.then(async () => { let r; const t0 = performance.now(); try { r = await run(m); r.ms = performance.now() - t0; } catch (e) { r = { err: String((e && e.message) || e) }; } r.id = m.id; if (port === p) { try { p.postMessage(r); } catch (e) { /* the page is gone */ } } }); }
up.on('message', (e) => {
  if (e.data && e.data.c === 'port' && e.ports[0]) { if (port) { try { port.close(); } catch (x) { /* ignore */ } } const p = port = e.ports[0]; p.on('message', (q) => onMsg(p, q.data)); p.start(); }
});
(async () => {
  try {
    ort = require(path.join(A.ort, 'onnxruntime-node'));
    S.det = await ort.InferenceSession.create(new Uint8Array(fs.readFileSync(path.join(A.models, 'det.onnx'))), opt);
    S.rec = await ort.InferenceSession.create(new Uint8Array(fs.readFileSync(path.join(A.models, 'rec.onnx'))), opt);
    up.postMessage({ ready: true });
  } catch (e) { up.postMessage({ err: String((e && e.message) || e).slice(0, 300) }); setTimeout(() => process.exit(1), 200); }
})();
