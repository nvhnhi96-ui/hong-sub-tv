// node pc/test-mau.js : the page a phone opens to photograph the TV (pc/mau.js)
const http = require('http'), assert = require('assert'); const H = {}; let sent = null, answer = { ok: true, msg: 'Xong' };
const m = require('./mau').setup({ ipcMain: { handle: (k, f) => { H[k] = f; } }, getWin: () => ({ isDestroyed: () => false, webContents: { send: (c, id, b) => { sent = [c, b.length]; setTimeout(() => H['mau-say'](null, id, answer), 20); } } }) });
const s = http.createServer((q, r) => { if (!m.serve(q, r, new URL(q.url, 'http://x'))) { r.writeHead(404); r.end(); } }).listen(0, '127.0.0.1', async () => {
  const B = 'http://127.0.0.1:' + s.address().port, go = async (p, o) => { const r = await fetch(B + p, o); return [r.status, await r.text()]; }, jpg = Buffer.alloc(5000); jpg[0] = 0xff; jpg[1] = 0xd8;
  assert.equal((await go('/mau?k='))[0], 410, 'closed until the app opens it');
  const k = H['mau-open'](), pg = await go('/mau?k=' + k); assert.equal(pg[0], 200); assert(pg[1].includes("K='" + k + "'") && pg[1].includes('capture="environment"'), 'the page with its code'); assert.equal(H['mau-open'](), k, 'the same code while it is open');
  assert.equal((await go('/mau/up?k=nope', { method: 'POST', body: jpg }))[0], 410, 'a wrong code'); assert.equal((await go('/mau/up?k=' + k))[0], 405);
  let r = await go('/mau/up?k=' + k, { method: 'POST', body: jpg }); assert.equal(r[0], 200); assert.deepEqual(JSON.parse(r[1]), { ok: true, msg: 'Xong' }); assert.deepEqual(sent, ['mau-pic', 5000]);
  assert.equal((await go('/mau/up?k=' + k, { method: 'POST', body: 'x'.repeat(5000) }))[0], 400, 'not a picture');
  H['mau-close'](); assert.equal((await go('/mau?k=' + k))[0], 410, 'closed again'); assert.equal((await go('/other'))[0], 404); console.log('mau: all ok'); process.exit(0); });
