/* 30/12/2026 (shop: "có cách nào chỉnh cho các tivi khác cùng dùng được", "làm cả 3 cách"): the TV photographed with a phone. The page in the app
   shows a QR code; a phone on the same Wi-Fi opens this computer's own little page (/mau), takes a picture of the TV and sends it here. The app's page
   (tvPho in web.html) works out the colours from it and answers what the phone shows. The picture stays in the home network and in memory: it is handed
   to the page and forgotten. Only while the app shows the code, only with the code in it, at most 14 MB. */
const crypto = require('crypto');
const PAGE = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Chụp hình TV cho Hóng Sub</title><style>
*{box-sizing:border-box}body{margin:0;background:#101216;color:#eef0f4;font:17px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}main{max-width:520px;margin:0 auto;padding:22px 18px 40px}h1{font-size:22px;margin:0 0 6px}p{margin:8px 0;color:#c4c9d4}ol{margin:14px 0;padding-left:22px}li{margin:8px 0}
.b{display:block;width:100%;border:0;border-radius:12px;background:#ffc400;color:#111;font:700 19px/1.2 inherit;font-family:inherit;padding:18px;margin-top:16px;text-align:center}.b.k{background:#23262e;color:#eef0f4;font-size:16px;padding:14px;margin-top:10px}input{position:absolute;opacity:0;width:1px;height:1px}
#m{margin-top:18px;padding:14px;border-radius:12px;background:#1b1e25;display:none}#m.ok{background:#12391f;color:#c9f5d6}#m.no{background:#3d1f16;color:#ffd9cc}
.v{display:grid;grid-template-columns:repeat(3,1fr);gap:9px;background:linear-gradient(120deg,#7b3f9c,#56307f);border-radius:12px;padding:26px 30px;position:relative;margin:14px 0}.v i{height:20px;border-radius:5px;background:rgba(20,5,40,var(--a))}.v b{position:absolute;width:17px;height:17px;background:#111;outline:3px solid #fff;box-shadow:inset 0 0 0 3px #111,inset 0 0 0 5px #fff}</style></head><body><main>
<h1>Chụp hình TV</h1><p>TV phải đang hiện 9 ô màu và 4 dấu vuông.</p>
<div class="v"><b style="left:7px;top:7px"></b><b style="right:7px;top:7px"></b><b style="left:7px;bottom:7px"></b><b style="right:7px;bottom:7px"></b><i style="--a:.45"></i><i style="--a:.1"></i><i style="--a:.3"></i><i style="--a:.02"></i><i style="--a:.55"></i><i style="--a:.2"></i><i style="--a:.35"></i><i style="--a:0"></i><i style="--a:.5"></i></div>
<ol><li>Đứng gần, chụp thẳng màn hình.</li><li>Thấy trọn <b>cả 4 dấu vuông</b>.</li><li>Tắt đèn flash, tránh bóng đèn chiếu lên TV.</li></ol>
<label class="b" for="f">Chụp hình TV</label><input id="f" type="file" accept="image/*" capture="environment"><label class="b k" for="g">Chọn hình đã chụp</label><input id="g" type="file" accept="image/*"><div id="m"></div></main><script>
var K='%K%',M=document.getElementById('m');function say(c,t){M.className=c;M.style.display='block';M.textContent=t;M.scrollIntoView({block:'nearest'})}
function go(e){var f=e.target.files&&e.target.files[0];e.target.value='';if(!f)return;say('','Đang gửi hình sang máy tính...');var u=URL.createObjectURL(f),i=new Image();i.onload=function(){var s=Math.min(1,3000/Math.max(i.naturalWidth,i.naturalHeight)),c=document.createElement('canvas');c.width=Math.round(i.naturalWidth*s);c.height=Math.round(i.naturalHeight*s);c.getContext('2d').drawImage(i,0,0,c.width,c.height);URL.revokeObjectURL(u);c.toBlob(function(b){if(!b){say('no','Máy không đọc được hình này. Chụp lại giúp nhé.');return}say('','Đang tính màu...');fetch('/mau/up?k='+K,{method:'POST',headers:{'Content-Type':'image/jpeg'},body:b}).then(function(r){return r.json()}).then(function(j){say(j.ok?'ok':'no',j.msg||'Chưa xong, chụp lại giúp nhé.')}).catch(function(){say('no','Chưa gửi được. Điện thoại phải dùng chung Wi-Fi với máy tính, và Hóng Sub trên máy tính đang mở phần Chụp hình TV.')})},'image/jpeg',.93)};i.onerror=function(){say('no','Máy không đọc được hình này. Chụp lại giúp nhé.')};i.src=u}
document.getElementById('f').onchange=go;document.getElementById('g').onchange=go;</script></body></html>`;
const GONE = '<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="background:#101216;color:#eef0f4;font:18px/1.5 system-ui;padding:24px">Mã này đã hết hạn. Trên máy tính mở lại phần <b>Chụp hình TV</b> rồi quét mã mới.</body></html>';
const MAX = 14e6;
function setup({ ipcMain, getWin }) {
  let key = '', till = 0, n = 0; const wait = new Map();
  const live = (k) => !!key && k === key && Date.now() < till;
  const answer = (id, o) => { const w = wait.get(id); if (!w) return; wait.delete(id); clearTimeout(w.t); try { w.res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); w.res.end(JSON.stringify(o)); } catch (e) { /* the phone has gone */ } };
  if (ipcMain) {
    ipcMain.handle('mau-open', () => { if (!live(key)) key = crypto.randomBytes(5).toString('hex'); till = Date.now() + 15 * 60000; return key; });
    ipcMain.handle('mau-close', () => { key = ''; till = 0; return true; });
    ipcMain.handle('mau-say', (e, id, o) => { answer(+id, { ok: !!(o && o.ok), msg: String((o && o.msg) || '').slice(0, 400) }); return true; });
  }
  /* true: the call was one of these and is answered here */
  function serve(req, res, u) {
    if (u.pathname !== '/mau' && u.pathname !== '/mau/up') return false;
    const ok = live(String(u.searchParams.get('k') || ''));
    if (u.pathname === '/mau') { res.writeHead(ok ? 200 : 410, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' }); res.end(ok ? PAGE.replace('%K%', key) : GONE); return true; }
    const no = (c, msg) => { try { res.writeHead(c, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'close' }); res.end(JSON.stringify({ ok: false, msg })); } catch (e) { /* gone */ } };
    if (req.method !== 'POST') { no(405, 'POST'); return true; }
    if (!ok) { no(410, 'Mã đã hết hạn. Trên máy tính mở lại phần Chụp hình TV rồi quét mã mới.'); req.resume(); return true; }
    if (+req.headers['content-length'] > MAX) { no(413, 'Hình quá lớn.'); req.destroy(); return true; }
    const parts = []; let size = 0, dead = false;
    req.on('data', (d) => { if (dead) return; size += d.length; if (size > MAX) { dead = true; no(413, 'Hình quá lớn.'); req.destroy(); return; } parts.push(d); });
    req.on('end', () => {
      if (dead) return; const b = Buffer.concat(parts), w = getWin && getWin(); if (b.length < 2000 || b[0] !== 0xff || b[1] !== 0xd8) { no(400, 'Máy không đọc được hình này. Chụp lại giúp nhé.'); return; }
      if (!w || w.isDestroyed()) { no(503, 'Hóng Sub trên máy tính chưa sẵn sàng.'); return; }
      const id = ++n; wait.set(id, { res, t: setTimeout(() => answer(id, { ok: false, msg: 'Máy tính chưa trả lời. Thử chụp lại giúp nhé.' }), 30000) });
      try { w.webContents.send('mau-pic', id, b); } catch (e) { answer(id, { ok: false, msg: 'Hóng Sub trên máy tính chưa sẵn sàng.' }); }
    });
    req.on('error', () => { dead = true; });
    return true;
  }
  return { serve };
}
module.exports = { setup };
