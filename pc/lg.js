'use strict';
/* Installs the Hóng Sub app on an LG TV (webOS) the way LG's own tool (ares-install) does, so nobody has to use a
   command line: the TV's Developer Mode app hands out an SSH key (Key Server, port 9991) locked with the passphrase
   shown on the TV; with it we copy the .ipk over SSH (port 9922, user "prisoner") and ask the TV to install it. */
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const dgram = require('dgram');
const os = require('os');
/* this computer's addresses on the home network, best first: the one in the TV's network, then real Wi-Fi / Ethernet
   cards; the virtual ones (Hyper-V / WSL "vEthernet", VirtualBox, VMware, Docker, VPNs) last: their 172.x.x.1
   address is not where a TV can reach this computer */
const VIRT = /vEthernet|WSL|Hyper-V|Default Switch|VirtualBox|vboxnet|VMware|VMnet|Docker|br-|veth|virbr|ZeroTier|Tailscale|Radmin|Hamachi|WireGuard|OpenVPN|TAP|TUN|utun|Npcap|Loopback|Bluetooth|bridge1\d\d/i;
function homeIps(tvIp) {
  const list = [];
  Object.entries(os.networkInterfaces()).forEach(([name, l]) => (l || []).forEach((a) => { if (a.family === 'IPv4' && !a.internal && !/^169\.254\./.test(a.address)) list.push({ name, ip: a.address }); }));
  const pre = String(tvIp || '').split('.').slice(0, 3).join('.') + '.';
  const score = (x) => (tvIp && x.ip.startsWith(pre) ? 0 : 10) + (VIRT.test(x.name) ? 5 : 0) + (/^(192\.168|10\.)/.test(x.ip) ? 0 : /^172\.(1[6-9]|2\d|3[01])/.test(x.ip) ? 1 : 3);
  return list.sort((a, b) => score(a) - score(b)).map((x) => x.ip);
}
/* the address this computer really uses to reach the TV: the system picks it from its routes (no packet is sent).
   With Wi-Fi and a network cable both on, only this one is accepted by a TV that checks "Host PC IP" */
function routeIp(tvIp) {
  return new Promise((resolve) => {
    if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(String(tvIp || ''))) { resolve(''); return; }
    let s, done = false;
    const end = (v) => { if (done) return; done = true; try { s.close(); } catch (e) { /* ignore */ } resolve(v || ''); };
    try {
      s = dgram.createSocket('udp4');
      s.on('error', () => end(''));
      s.connect(26101, String(tvIp), (err) => { if (err) { end(''); return; } try { end(s.address().address); } catch (e) { end(''); } });
      setTimeout(() => end(''), 1500);
    } catch (e) { end(''); }
  });
}
/* "192.168.001.005 " as some TVs keep it -> "192.168.1.5" */
function normIp(x) {
  const p = String(x || '').trim().split('.');
  return p.length === 4 && p.every((o) => /^\d{1,3}$/.test(o)) ? p.map((o) => String(parseInt(o, 10))).join('.') : String(x || '').trim();
}
let ssh2 = null;
const sshLib = () => (ssh2 = ssh2 || require('./vendor/ssh2.js'));   /* loaded only when a TV LG is used */

const APP_ID = 'store.honggame.hongsubtv';
const IPK_URL = 'https://github.com/nvhnhi96-ui/hong-sub-tv/releases/latest/download/hong-sub-lg.ipk';
/* a test build carries the TV apps of the same build (.github/workflows/build.yml) */
const THU = (f) => { try { return fs.readFileSync(path.join(__dirname, 'assets', 'thu', f)); } catch (e) { return null; } };
const TEMP = '/media/developer/temp';
const LUNA = '/usr/bin/luna-send-pub';

function setup({ ipcMain, app, net, getWin, log }) {
  const cfgFile = path.join(app.getPath('userData'), 'lg-tv.json');
  const cfg = () => { try { return JSON.parse(fs.readFileSync(cfgFile, 'utf8')); } catch (e) { return {}; } };
  const saveCfg = (c) => { try { fs.writeFileSync(cfgFile, JSON.stringify(c)); } catch (e) { /* ignore */ } };
  const progress = (t) => { const w = getWin(); if (w && !w.isDestroyed()) w.webContents.send('lg-progress', t); if (log) log('lg: ' + t); };

  /* LG TVs answer an SSDP search on the home network */
  function find() {
    return new Promise((resolve) => {
      const found = new Map();
      let sock;
      try { sock = dgram.createSocket({ type: 'udp4', reuseAddr: true }); } catch (e) { resolve([]); return; }
      const done = () => { try { sock.close(); } catch (e) { /* ignore */ } resolve([...found.values()]); };
      sock.on('message', (msg, rinfo) => {
        const s = msg.toString();
        if (!/webos|lge|lg electronics|lg smart/i.test(s)) return;
        if (!found.has(rinfo.address)) found.set(rinfo.address, { ip: rinfo.address, name: 'TV LG ' + rinfo.address });
        const loc = /^location:\s*(\S+)/im.exec(s);
        if (loc && !found.get(rinfo.address).loc) {
          found.get(rinfo.address).loc = loc[1];
          http.get(loc[1], { timeout: 1500 }, (res) => {
            let x = ''; res.on('data', d => { x += d; }); res.on('end', () => { const m = /<friendlyName>([^<]+)</i.exec(x); if (m && found.get(rinfo.address)) found.get(rinfo.address).name = m[1].trim(); });
          }).on('error', () => {});
        }
      });
      sock.on('error', done);
      sock.bind(0, () => {
        const q = (st) => Buffer.from('M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: 2\r\nST: ' + st + '\r\n\r\n');
        ['urn:lge-com:service:webos-second-screen:1', 'urn:dial-multiscreen-org:service:dial:1', 'ssdp:all'].forEach((st, i) => setTimeout(() => { try { sock.send(q(st), 1900, '239.255.255.250'); } catch (e) { /* ignore */ } }, i * 300));
      });
      setTimeout(done, 3200);
    });
  }

  function getKey(ip) {
    return new Promise((resolve, reject) => {
      const req = http.get({ host: ip, port: 9991, path: '/webos_rsa', timeout: 6000 }, (res) => {
        if (res.statusCode !== 200) { res.resume(); reject(new Error('key')); return; }
        let x = ''; res.on('data', d => { x += d; }); res.on('end', () => resolve(x));
      });
      req.on('timeout', () => req.destroy(new Error('key')));
      req.on('error', () => reject(new Error('key')));
    });
  }

  function connect(ip, key, pass) {
    return new Promise((resolve, reject) => {
      const c = new (sshLib().Client)();
      c.on('ready', () => resolve(c));
      c.on('error', (e) => reject(e));
      try {
        c.connect({
          host: ip, port: 9922, username: 'prisoner', privateKey: key, passphrase: pass, readyTimeout: 20000,
          algorithms: { kex: ['ecdh-sha2-nistp256', 'ecdh-sha2-nistp384', 'ecdh-sha2-nistp521', 'diffie-hellman-group-exchange-sha256', 'diffie-hellman-group14-sha256', 'diffie-hellman-group14-sha1', 'diffie-hellman-group1-sha1'] }
        });
      } catch (e) { reject(e); }
    });
  }

  function run(c, cmd, input, onLine, ms) {
    return new Promise((resolve, reject) => {
      c.exec(cmd, (err, st) => {
        if (err) { reject(err); return; }
        let out = '', buf = '', ended = false;
        const fin = (fn) => { if (ended) return; ended = true; clearTimeout(t); try { st.close(); } catch (e) { /* ignore */ } fn(); };
        const t = setTimeout(() => fin(() => reject(new Error('timeout'))), ms || 30000);
        st.on('data', (d) => {
          out += d; buf += d; let i;
          while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (line && onLine) { const r = onLine(line); if (r) { fin(() => (r instanceof Error ? reject(r) : resolve(out))); return; } } }
        });
        st.stderr.on('data', (d) => { out += d; });
        st.on('close', () => fin(() => resolve(out)));
        if (input) st.end(input); else if (onLine) { /* luna-send -i keeps reading stdin */ } else st.end();
      });
    });
  }

  /* ---------- straight over the home network: the TV app asks this computer for the next line (long poll) ----------
     Much steadier than going through honggame.store, which stays as the backup. */
  const LAN_PORT = 8767;
  let lanPort = 0;
  const boxes = new Map();            // code -> { seq, msg, waiters: [] }
  const seen = new Map();             // code -> time the TV last said it is open
  /* code -> when this computer last said it sends to that TV (a line pushed, or the app asking whether the TV is there,
     every 3-4 s). 22/12/2026: a TV answered by a Hóng Sub that does not send to it (this computer, while a phone
     translated) took the home network as working, left the Cloudflare relay, and got the lines only the old slow way */
  const mine = new Map(); const MINE_MS = 90000;
  const vers = new Map();             // code -> build of the TV app
  const addrs = new Map();            // code -> the TV's own address on the home network (20/12/2026: for the remote, pc/tvkey.js)
  const casts = new Set(); let castLast = null, castSeen = 0, lastCode = '';
  function castWrite(res, buf) {
    if (res.writableLength > 1500000) return;   /* this TV is behind: skip frames instead of piling them up */
    try { res.write('--hsframe\r\nContent-Type: image/jpeg\r\nContent-Length: ' + buf.length + '\r\n\r\n'); res.write(buf); res.write('\r\n'); } catch (e) { casts.delete(res); }
  }
  function castFrame(buf) { castLast = buf; casts.forEach((r) => castWrite(r, buf)); }
  /* how many TVs watch now (or asked for a frame in the last few seconds) */
  const castWatch = () => casts.size + (Date.now() - castSeen < 4000 ? 1 : 0);
  const box = (code) => { if (!boxes.has(code)) boxes.set(code, { seq: 0, msg: null, items: [], waiters: [] }); return boxes.get(code); };
  function reply(res, code, obj) {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(obj));
  }
  /* everything after what the TV already has: a subtitle and an area translation sent together both arrive */
  /* you: the TV's own address on the home network, so the TV app can show it */
  function answer(res, b, since) { const you = String((res.socket && res.socket.remoteAddress) || '').replace(/^::ffff:/, ''); reply(res, 200, Object.assign({}, b.msg && b.msg.b !== 'm' ? b.msg : {}, { seq: b.seq, you, items: since >= 0 ? b.items.filter((m) => m.seq > since) : [] })); }
  let mau = null; try { mau = require('./mau').setup({ ipcMain, getWin }); } catch (e) { if (log) log('mau: ' + e.message); }
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'), code = String(u.searchParams.get('code') || '').toUpperCase();
    if (req.method === 'OPTIONS') { reply(res, 204, {}); return; }
    if (u.pathname === '/tv' || u.pathname === '/tv.apk') {   /* a test build: its Android TV app, for Downloader on the TV */
      const b = THU('tv.apk'); if (!b) { reply(res, 404, { ok: false }); return; }
      if (u.pathname === '/tv') { res.writeHead(302, { Location: '/tv.apk', 'Cache-Control': 'no-store' }); res.end(); return; }
      res.writeHead(200, { 'Content-Type': 'application/vnd.android.package-archive', 'Content-Disposition': 'attachment; filename="hong-sub-tv-thu-' + String(app && app.getVersion ? app.getVersion() : '').replace(/[^\d.]/g, '') + '.apk"', 'Content-Length': b.length, 'Cache-Control': 'no-store' }); res.end(b); return;
    }
    if (u.pathname === '/ping') { reply(res, 200, { app: 'hongsub-pc', ok: true }); return; }
    if (mau && mau.serve(req, res, u)) return;   /* a photograph of the TV from a phone (pc/mau.js) */
    /* ---- "chiếu từ máy tính": a TV that cannot have the Hóng Sub app opens this computer's address in its own web
       browser and gets the PS5 picture from here (JPEG frames) with the Vietnamese subtitles on top. A temporary way:
       the picture comes over Wi-Fi, a little behind and at most 1280x720 ---- */
    if (u.pathname === '/cast' || u.pathname === '/cast/') {
      const c = String(u.searchParams.get('code') || '').toUpperCase();
      if (!/^[A-Z0-9]{4,8}$/.test(c) && lastCode) { res.writeHead(302, { Location: '/cast?code=' + lastCode, 'Cache-Control': 'no-store' }); res.end(); return; }
      let h = '';
      try { h = fs.readFileSync(path.join(__dirname, 'app', 'tv.html'), 'utf8'); } catch (e) { reply(res, 404, { ok: false }); return; }
      try { h = h.replace("var VERSION='1.0.0';", "var VERSION='" + (app && app.getVersion ? app.getVersion() : '1.0.0') + "';"); } catch (e) { /* ignore */ }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(h); return;
    }
    if (u.pathname === '/cast.mjpg') {   /* one long answer, a new JPEG whenever the game picture changes */
      res.writeHead(200, { 'Content-Type': 'multipart/x-mixed-replace; boundary=hsframe', 'Cache-Control': 'no-store', Pragma: 'no-cache', Connection: 'close', 'Access-Control-Allow-Origin': '*' });
      casts.add(res); castSeen = Date.now();
      if (castLast) castWrite(res, castLast);
      req.on('close', () => casts.delete(res));
      return;
    }
    if (u.pathname === '/cast.jpg') {   /* the newest frame: for a TV browser that does not play the stream above */
      castSeen = Date.now();
      if (!castLast) { reply(res, 204, {}); return; }
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': castLast.length, 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
      res.end(castLast); return;
    }
    if (u.pathname === '/voice') {   /* a line read by the voice of this computer, for the TV to play */
      const c = clips.get(String(u.searchParams.get('id') || ''));
      if (!c) { reply(res, 404, { ok: false }); return; }
      res.writeHead(200, { 'Content-Type': c.mime, 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'max-age=600', 'Content-Length': c.buf.length });
      res.end(c.buf); return;
    }
    if (!/^[A-Z0-9]{4,8}$/.test(code)) { reply(res, 400, { ok: false }); return; }
    const ver = String(u.searchParams.get('ver') || '').slice(0, 20); if (ver) vers.set(code, ver); if (/^lite-noi/.test(ver)) noiMark(u.searchParams.get('bye') === '1');   /* which build of the TV app is running */
    { const a = String((req.socket && req.socket.remoteAddress) || '').replace(/^::ffff:/, ''); if (/^\d{1,3}(\.\d{1,3}){3}$/.test(a) && a !== '127.0.0.1') addrs.set(code, a); }
    if ((u.pathname === '/alive' || u.pathname === '/sub') && !(Date.now() - (mine.get(code) || 0) < MINE_MS)) { seen.set(code, Date.now()); reply(res, 404, { ok: false, mine: false }); return; }   /* not this computer's TV: the TV keeps its Cloudflare way */
    if (u.pathname === '/alive') { seen.set(code, Date.now()); reply(res, 200, { ok: true }); return; }
    if (u.pathname === '/tts') { ttsServe(res, u.searchParams.get('q')); return; }
    if (u.pathname === '/sub') {
      seen.set(code, Date.now());
      const b = box(code), since = parseInt(u.searchParams.get('since') || '-1', 10);
      if (since < 0 || b.seq !== since) { answer(res, b, since); return; }
      const w = { res, since, t: setTimeout(() => { b.waiters = b.waiters.filter(x => x !== w); answer(res, b, since); }, 15000) };
      b.waiters.push(w);
      req.on('close', () => { clearTimeout(w.t); b.waiters = b.waiters.filter(x => x !== w); });
      return;
    }
    reply(res, 404, { ok: false });
  });
  /* the Vietnamese voice for the TV, as plain bytes: the TV plays it through Web Audio,
     because an <audio> element on webOS takes the sound away from the game on HDMI */
  const ttsCache = new Map();
  /* voice clips made on this computer (same voice as on the computer), kept for a few minutes */
  const clips = new Map(); let clipSeq = 0;
  function clipPut(buf, mime) {
    const id = (++clipSeq).toString(36) + Math.random().toString(36).slice(2, 7);
    clips.set(id, { buf, mime: mime || 'audio/wav', at: Date.now() });
    for (const [k, v] of clips) { if (clips.size <= 40 && Date.now() - v.at < 10 * 60 * 1000) break; clips.delete(k); }
    return id;
  }
  function ttsGoogle(q) {
    return new Promise((resolve) => {
      const url = 'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=vi&q=' + encodeURIComponent(q);
      const rq = https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, timeout: 8000 }, (r) => {
        if (r.statusCode !== 200) { r.resume(); resolve(null); return; }
        const parts = []; r.on('data', (d) => parts.push(d)); r.on('end', () => resolve(Buffer.concat(parts))); r.on('error', () => resolve(null));
      });
      rq.on('timeout', () => { rq.destroy(); resolve(null); }); rq.on('error', () => resolve(null));
    });
  }
  async function ttsServe(res, q) {
    q = String(q || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    if (!q) { reply(res, 400, { ok: false }); return; }
    let buf = ttsCache.get(q);
    if (!buf) { buf = await ttsGoogle(q); if (buf && buf.length > 200) { ttsCache.set(q, buf); if (ttsCache.size > 60) ttsCache.delete(ttsCache.keys().next().value); } }
    if (!buf || buf.length <= 200) { reply(res, 502, { ok: false }); return; }
    res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'max-age=3600', 'Content-Length': buf.length });
    res.end(buf);
  }
  server.on('error', (e) => { if (log) log('lg lan: ' + e.message); if (e.code === 'EADDRINUSE' && lanPort === LAN_PORT) { lanPort = LAN_PORT + 1; server.listen(lanPort, '0.0.0.0'); } });
  lanPort = LAN_PORT; try { server.listen(lanPort, '0.0.0.0'); } catch (e) { /* ignore */ }
  function push(code, msg) {
    code = String(code || '').toUpperCase(); if (!/^[A-Z0-9]{4,8}$/.test(code)) return false;
    lastCode = code; mine.set(code, Date.now());
    const b = box(code); b.seq++; b.msg = Object.assign({}, msg, { seq: b.seq });
    /* 26/12/2026: the patch over the erased letters: only the newest waits, it never pushes a box of the menu out of the list.
       27/12/2026: the strokes travel once a line, then only their colours: colours take the place of older colours, never
       of the strokes the TV has not fetched yet (a TV 0.13 s behind lost the patch of one line in three, at 0.2 s of all) */
    if (msg && msg.b === 'm') b.items = b.items.filter((m) => m.b !== 'm' || (typeof msg.c === 'string' && typeof m.im === 'string' && m.k === msg.k));
    b.items.push(b.msg); if (b.items.length > 48) b.items.shift();   /* a menu of thirty boxes sent at once: none lost before the TV asks */
    const ws = b.waiters; b.waiters = [];
    ws.forEach((w) => { clearTimeout(w.t); try { answer(w.res, b, w.since); } catch (e) { /* ignore */ } });
    return true;
  }
  /* this computer's address on the same network as the TV */
  function myAddr(tvIp) {
    const ip = homeIps(tvIp)[0] || '';
    return ip && lanPort ? ip + ':' + lanPort : '';
  }

  const launchCmd = (code) => { const pc = myAddr(cfg().ip); return LUNA + " -n 1 'luna://com.webos.applicationManager/launch' '" + JSON.stringify({ id: APP_ID, params: code ? Object.assign({ code }, pc ? { pc } : {}) : {} }) + "'"; };

  /* ---------- 25/12/2026: floating letters on the TV's own HDMI picture (shop: "chạy song song 2 cách, cách nào dùng dc thì dùng") ----------
     A second small package (webos-noi, made by tools/build_noi.py) whose window is an overlay: the TV shows the PS5 on
     its own HDMI input and only the letters lie on top. The window kind is not one LG documents, so the app in use stays
     installed and takes over by itself: the overlay did not report within 14 s, or died early, twice. Never both at
     once: they listen to the same TV code and every line would show twice. */
  /* 25/12/2026 (shop: first on the shop's own TV, to customers once it holds): the usual way until a person picks
     "Tự chọn" or "Chữ nổi". For everyone: change NOI_DEF to 'auto' */
  const NOI_DEF = 'cu';
  const NOI_ID = 'store.honggame.hongsubtv.noi';
  const NOI_FILE = path.join(__dirname, 'assets', 'hong-sub-noi.ipk');
  const noiBuf = () => { try { return fs.readFileSync(NOI_FILE); } catch (e) { return null; } };
  const noiVer = (b) => require('crypto').createHash('sha1').update(b).digest('hex').slice(0, 10);
  const noiRun = { t0: 0, at: 0, bye: 0 };
  const noiSave = (o) => { const k = cfg(); k.noi = Object.assign({}, k.noi, o); saveCfg(k); return k.noi; };
  function noiMark(bye) { const t = Date.now(); if (bye) { noiRun.bye = t; return; } noiRun.at = t; if (noiRun.t0 && t - noiRun.t0 > 300000 && (cfg().noi || {}).fail) noiSave({ fail: 0 }); }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const send = (c, uri, o) => run(c, LUNA + " -n 1 'luna://" + uri + "' '" + JSON.stringify(o) + "'", null, null, 12000);
  const closeApp = (c, id) => send(c, 'com.webos.applicationManager/dev/closeByAppId', { id }).catch(() => '');
  async function front(c) { const s = await send(c, 'com.webos.applicationManager/getForegroundAppInfo', {}).catch(() => ''); const m = /"appId"\s*:\s*"([^"]*)"/.exec(s); return m ? m[1] : ''; }
  async function put(c, buf, id, name) {
    await run(c, '/bin/mkdir -p ' + TEMP, null, null, 15000);
    await run(c, '/bin/cat > "' + TEMP + '/' + name + '"', buf, null, 60000);
    let state = '';
    await run(c, LUNA + " -i 'luna://com.webos.appInstallService/dev/install' '" + JSON.stringify({ id, ipkUrl: TEMP + '/' + name, subscribe: true }) + "'", null, (line) => {
      let j = null; try { j = JSON.parse(line); } catch (e) { return null; }
      const s = j && j.details && j.details.state ? String(j.details.state) : ''; if (s) state = s;
      if (/FAILED/i.test(s) || j.returnValue === false) return new Error((j.details && j.details.reason) || j.errorText || s || 'install');
      if (/installed|^SUCCESS/i.test(s)) return true;
      return null;
    }, 120000);
    await run(c, '/bin/rm -f "' + TEMP + '/' + name + '"', null, null, 10000).catch(() => {});
    return state;
  }
  /* the floating-letters package is on the TV and is the one that came with this Hóng Sub (put there if not) */
  async function noiReady(c) {
    const b = noiBuf(); if (!b) return false; const v = noiVer(b), n = cfg().noi || {};
    if (n.ver === v) return true;
    if (n.tried === v && Date.now() - (n.triedAt || 0) < 3600000) return false;
    noiSave({ tried: v, triedAt: Date.now() });
    try { progress('Đang cài phần chữ nổi lên TV...'); await put(c, b, NOI_ID, 'hong-sub-noi.ipk'); noiSave({ ver: v, fail: 0, bad: false }); return true; }
    catch (e) { progress('Chưa cài được phần chữ nổi (' + String(e && e.message || e).slice(0, 80) + '), dùng cách cũ'); return false; }
  }
  async function noiStart(c, code, hdmi, fg) {
    const n = cfg().noi || {};
    const now = Date.now(), quiet = noiRun.at ? now - noiRun.at : -1;
    if (noiRun.t0 && !noiRun.bye && quiet >= 0 && quiet < 25000) {   /* it is up: only brought back, not closed and opened */
      const pc0 = myAddr(cfg().ip); await send(c, 'com.webos.applicationManager/launch', { id: NOI_ID, params: Object.assign({ code }, pc0 ? { pc: pc0 } : {}) }); return true;
    }
    if (noiRun.t0 && !noiRun.bye && quiet > 30000 && noiRun.at - noiRun.t0 < 90000) {   /* seen by THIS run of Hóng Sub: it came up, then went silent within 90 s without the remote */
      const f = (n.fail || 0) + 1; noiSave({ fail: f, bad: f >= 2 }); noiRun.t0 = 0; if (f >= 2 && n.pick !== 'noi') return false; }
    await closeApp(c, NOI_ID); await closeApp(c, APP_ID);
    if (hdmi && !new RegExp('hdmi' + hdmi + '$', 'i').test(fg)) { await send(c, 'com.webos.applicationManager/launch', { id: 'com.webos.app.hdmi' + hdmi }).catch(() => ''); await sleep(1800); }
    const t0 = Date.now(), pc = myAddr(cfg().ip); noiRun.t0 = t0; noiRun.at = 0; noiRun.bye = 0; mine.set(code, t0);
    await send(c, 'com.webos.applicationManager/launch', { id: NOI_ID, params: Object.assign({ code }, pc ? { pc } : {}) });
    while (Date.now() - t0 < 14000) { if (noiRun.at > t0) { noiSave({ way: 'noi' }); return true; } await sleep(300); }
    await closeApp(c, NOI_ID); noiRun.t0 = 0;
    const f = (cfg().noi.fail || 0) + 1; noiSave({ fail: f, bad: f >= 2 });
    if (log) log('lg: chữ nổi không báo về sau 14 giây (lần ' + f + '), dùng cách cũ');
    return false;
  }

  /* saved: update the app with the key kept from the first install (no passphrase, no Key Server needed) */
  async function install(ip, pass, code, saved) {
    if (saved) { const k = cfg(); ip = k.ip; pass = k.pass; if (!k.key) return { ok: false, err: 'no-tv' }; }
    ip = String(ip || '').trim(); pass = String(pass || '').trim().toUpperCase();
    if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return { ok: false, err: 'Nhập địa chỉ IP của TV LG (ví dụ 192.168.1.20).' };
    let c = null;
    try {
      progress('Đang lấy khóa từ TV...');
      let key;
      if (saved) key = cfg().key;
      else try { key = await getKey(ip); } catch (e) { return { ok: false, err: 'Không lấy được khóa từ TV. Trên TV mở app Developer Mode, kiểm tra Dev Mode Status đang bật và bật Key Server, rồi thử lại.' }; }
      progress('Đang kết nối với TV...');
      try { c = await connect(ip, key, pass); } catch (e) {
        const m = String(e && e.message || e);
        if (/passphrase|decrypt|bad decrypt|parse/i.test(m)) return { ok: false, err: 'Sai mã Passphrase. Gõ đúng 6 chữ đang hiện trong app Developer Mode trên TV.' };
        return { ok: false, err: 'Không kết nối được TV (' + m.slice(0, 80) + '). Kiểm tra TV và máy tính cùng mạng, Dev Mode Status đang bật.' };
      }
      progress('Đang tải app Hóng Sub cho TV LG...');
      let ipk = THU('lg.ipk');
      if (!ipk) {
        const r = await net.fetch(IPK_URL);
        if (!r.ok) return { ok: false, err: 'Không tải được app (HTTP ' + r.status + '). Kiểm tra mạng của máy tính.' };
        ipk = Buffer.from(await r.arrayBuffer());
      } else if (log) log('lg: cài app TV LG của bản thử này');
      progress('Đang chép app lên TV...');
      await run(c, '/bin/mkdir -p ' + TEMP, null, null, 15000);
      await run(c, '/bin/cat > "' + TEMP + '/hong-sub-lg.ipk"', ipk, null, 60000);
      progress('TV đang cài app...');
      let state = '';
      await run(c, LUNA + " -i 'luna://com.webos.appInstallService/dev/install' '" + JSON.stringify({ id: APP_ID, ipkUrl: TEMP + '/hong-sub-lg.ipk', subscribe: true }) + "'", null, (line) => {
        let j = null; try { j = JSON.parse(line); } catch (e) { return null; }
        const s = j && j.details && j.details.state ? String(j.details.state) : '';
        if (s) state = s;
        if (/FAILED/i.test(s) || j.returnValue === false) return new Error((j.details && j.details.reason) || j.errorText || s || 'install');
        if (/installed|^SUCCESS/i.test(s)) return true;
        return null;
      }, 120000).catch((e) => { throw new Error('Cài trên TV lỗi: ' + e.message); });
      await run(c, '/bin/rm -f "' + TEMP + '/hong-sub-lg.ipk"', null, null, 10000).catch(() => {});
      progress('Đang mở Hóng Sub trên TV...');
      await run(c, launchCmd(code), null, null, 15000).catch(() => {});
      const old = cfg();
      saveCfg({ ip, key, pass, name: old.ip === ip ? old.name : '', at: Date.now(), auto: old.auto !== false, state, noi: old.ip === ip ? Object.assign({}, old.noi, saved ? {} : { ver: '', triedAt: 0 }) : {} });
      return { ok: true };
    } catch (e) {
      return { ok: false, err: String(e && e.message || e).slice(0, 200) };
    } finally { if (c) try { c.end(); } catch (e) { /* ignore */ } }
  }

  let launching = null;
  function launch(code, opt) {   /* one at a time: the app opening and the page ask for it within seconds of each other */
    if (launching) return launching;
    launching = launch1(String(code || '').toUpperCase(), opt || {}); const end = () => { launching = null; }; launching.then(end, end); return launching;
  }
  async function launch1(code, opt) {
    const k = cfg(); if (!k.ip || !k.key) return { ok: false, err: 'no-tv' };
    let c = null, noiFail = false;
    try {
      c = await connect(k.ip, k.key, k.pass);
      const n = k.noi || {}, pick = n.pick || NOI_DEF, hdmi = opt.hdmi >= 1 && opt.hdmi <= 4 ? +opt.hdmi : 0, has = !!noiBuf();
      const fg = (has && pick !== 'cu') || opt.how === 'auto' ? await front(c) : '';
      if (opt.how === 'auto' && fg && !/hdmi|externalinput|inputcommon|hongsubtv|\.home$|launcher/i.test(fg)) return { ok: false, skip: true, err: 'TV đang mở app khác' };
      if (has && /^[A-Z0-9]{4,8}$/.test(code) && pick !== 'cu' && (pick === 'noi' || !n.bad)) {
        const ready = await noiReady(c); if (ready && await noiStart(c, code, hdmi, fg)) return { ok: true, way: 'noi' };
        noiFail = true;
      }
      if (n.ver || noiFail) await closeApp(c, NOI_ID);
      noiRun.t0 = 0; await run(c, launchCmd(code), null, null, 15000); if (has) noiSave({ way: 'cu' });
      return { ok: true, way: 'cu', noiFail };
    }
    catch (e) { return { ok: false, err: String(e && e.message || e).slice(0, 160) }; }
    finally { if (c) try { c.end(); } catch (e) { /* ignore */ } }
  }

  ipcMain.handle('lg-push', (e, code, msg) => push(code, msg));
  ipcMain.handle('lg-ver', (e, code) => vers.get(String(code || '').toUpperCase()) || '');
  ipcMain.handle('lg-update', (e, code) => install('', '', code, true));
  ipcMain.handle('lg-seen', (e, code) => { const c = String(code || '').toUpperCase(); if (/^[A-Z0-9]{4,8}$/.test(c) && c !== 'XXXX') mine.set(c, Date.now()); return seen.get(c) || 0; });
  /* 19/12/2026: the codes of the TV apps that asked in the last 30 s (Hóng Sub takes the TV's code when its own has no TV) */
  ipcMain.handle('lg-codes', () => { const t = Date.now(), out = []; for (const [c, at] of seen) if (t - at < 30000) out.push(c); return out; });
  ipcMain.handle('lg-addr', () => myAddr(cfg().ip));
  ipcMain.handle('lg-tvaddr', (e, code) => addrs.get(String(code || '').toUpperCase()) || '');
  ipcMain.handle('cast-watch', () => castWatch());
  ipcMain.on('cast-frame', (e, ab) => { try { castFrame(Buffer.from(ab)); } catch (x) { /* ignore */ } });
  ipcMain.handle('cast-code', (e, code) => { code = String(code || '').toUpperCase(); if (/^[A-Z0-9]{4,8}$/.test(code)) lastCode = code; return true; });
  ipcMain.handle('lg-find', () => find());
  ipcMain.handle('lg-state', () => { const k = cfg(); return { ip: k.ip || '', installed: !!k.key, auto: k.auto !== false, at: k.at || 0 }; });
  ipcMain.handle('lg-install', (e, ip, pass, code) => install(ip, pass, code));
  ipcMain.handle('lg-launch', (e, code, opt) => launch(code, opt));
  ipcMain.handle('lg-noi-seen', (e, code, bye) => { noiMark(!!bye); return true; });
  ipcMain.handle('lg-way', (e, w) => { if (w === 'auto' || w === 'noi' || w === 'cu') noiSave({ pick: w, bad: false, fail: 0 }); const n = cfg().noi || {}; return { has: !!noiBuf(), pick: n.pick || NOI_DEF, bad: !!n.bad, way: n.way || '' }; });
  ipcMain.handle('lg-auto', (e, on) => { const k = cfg(); k.auto = !!on; saveCfg(k); return true; });
  return { find, install, launch, cfg, push, myAddr, clipPut, noiMark };
}
/* self test: the key the TV hands out is a passphrase-locked RSA key; make sure this build can open one */
function selfTest() {
  const crypto = require('crypto');
  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs1', format: 'pem', cipher: 'aes-128-cbc', passphrase: 'ABC123' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
  const ok = sshLib().utils.parseKey(privateKey, 'ABC123'), bad = sshLib().utils.parseKey(privateKey, 'WRONG1');
  return { encrypted: /ENCRYPTED/.test(privateKey), opens: !(ok instanceof Error) && !!ok && ok.type === 'ssh-rsa', wrongRejected: bad instanceof Error };
}
module.exports = { setup, APP_ID, selfTest, homeIps, routeIp, normIp, thuFile: THU };
