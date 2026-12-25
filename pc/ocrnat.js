'use strict';
/* Starts the readers of ocrproc.js and hands the page a direct line to each. Whatever goes wrong here, the page goes on
   with the reader inside it (onnxruntime-web), as before 25/12/2026. */
const fs = require('fs'), os = require('os'), path = require('path');
function setup(o) {
  const { ipcMain, utilityProcess, MessageChannelMain, getWin, root, res, cfg, saveCfg, ver, log } = o;
  const P = [null, null]; let err = '', stopping = false;
  const cores = os.cpus().length, two = process.env.HS_OCR_TWO === '1' || (cores >= 4 && os.totalmem() > 5.5e9);
  const say = (t) => { if (log) log('ocr native: ' + t); };
  const threads = (i) => (i ? (cores >= 8 ? 2 : 1) : (cores >= 4 ? 2 : 1));   /* measured on Windows: 3 or 4 are no faster and cost half as much processor again */
  const bad = () => { const b = cfg().ortBad; return !!(b && b.v === ver() && b.n >= 3); };   /* it failed three times in this version: not tried again until the next one */
  const noteBad = () => { const c = cfg(), b = c.ortBad && c.ortBad.v === ver() ? c.ortBad : { v: ver(), n: 0 }; b.n++; c.ortBad = b; saveCfg(); };
  function one(i) {
    if (P[i]) return P[i].ok;
    const x = P[i] = {}; const t0 = Date.now();
    x.ok = new Promise((done) => {
      const fin = (v, why) => { clearTimeout(t); if (!v) { err = why || err; say('reader ' + i + ' failed: ' + why); if (P[i] === x) P[i] = null; try { x.p.kill(); } catch (e) { /* ignore */ } } else say('reader ' + i + ' ready in ' + (Date.now() - t0) + 'ms, threads ' + threads(i)); done(v); };
      const t = setTimeout(() => fin(false, 'timeout'), 20000);
      try {
        x.p = utilityProcess.fork(path.join(root, 'ocrproc.js'), [JSON.stringify({ ort: res('ort'), models: path.join(root, 'app', 'ocr'), threads: threads(i), low: i === 1 })], { serviceName: 'Hong Sub doc chu ' + (i + 1), stdio: 'ignore' });
        x.p.on('message', (m) => { if (m && m.ready) fin(true); else if (m && m.err) fin(false, m.err); });
        x.p.on('exit', (code) => { if (P[i] === x) P[i] = null; fin(false, 'exit ' + code); if (!stopping && x.used) { noteBad(); const w = getWin(); if (w && !w.isDestroyed()) w.webContents.send('ocr-nat-gone', i); } });
      } catch (e) { fin(false, String((e && e.message) || e)); }
    });
    return x.ok;
  }
  let ask = 0;
  ipcMain.handle('ocr-nat', async (e, tok) => {
    const my = ++ask;
    const w = getWin(); if (!w || w.isDestroyed() || e.sender !== w.webContents) return { ok: false, err: 'window' };
    if (!fs.existsSync(path.join(res('ort'), 'onnxruntime-node'))) return { ok: false, err: 'none' };
    if (bad()) return { ok: false, err: 'off' };
    if (!(await one(0))) { noteBad(); return { ok: false, err }; }
    const b = two ? await one(1) : false, n = b ? 2 : 1;
    if (my !== ask) return { ok: false, err: 'none' };   /* the page was opened again meanwhile: the new one has asked too, the line goes to it alone */
    for (let i = 0; i < n; i++) { if (!P[i]) return { ok: false, err: 'gone' }; const ch = new MessageChannelMain(); P[i].used = true; P[i].p.postMessage({ c: 'port' }, [ch.port1]); w.webContents.postMessage('ocr-nat-port', { i, tok }, [ch.port2]); }
    return { ok: true, n, threads: threads(0) };
  });
  /* the page checked it by reading a line of its own: good for this version / not good */
  ipcMain.on('ocr-nat-say', (e, ok, why) => { say(ok ? 'in use' : 'dropped by the page: ' + why); if (ok) { if (cfg().ortBad) { delete cfg().ortBad; saveCfg(); } } else { noteBad(); stop(); } });
  function stop() { stopping = true; P.forEach((x, i) => { P[i] = null; if (x) { try { x.p.kill(); } catch (e) { /* ignore */ } } }); setTimeout(() => { stopping = false; }, 500); }
  return { stop, pids: () => P.map((x) => x && x.p && x.p.pid) };
}
module.exports = { setup };
