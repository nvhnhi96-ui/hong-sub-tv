/* Hóng Sub: a remote control over the home network for TV LG and TV Samsung (20/12/2026).
   Shop: "khách báo k có giọng đọc" on TV Samsung / LG, then "làm cách 1": a TV's web engine keeps the sound of the
   Hóng Sub TV app locked until someone presses a key on the remote (the app was opened by Hóng Sub, nobody touched the
   remote). When the TV says so in its diary, this computer presses the RED key for the customer, the way the TV makers'
   own phone remotes do; the TV app takes that key silently (webos/rollback-1.0.393-lg.html, tizen/test-1.0.393.html)
   and the press unlocks the sound.
   - TV LG: webOS "SSAP" (wss://TV:3001, older TVs ws://TV:3000). The first time the TV asks "allow?" once; it then
     gives a client key, kept by the page and sent back next time (no more question). A key press goes through the
     TV's pointer input socket: "type:button\nname:RED\n\n".
   - TV Samsung: the remote control channel (wss://TV:8002, older TVs ws://TV:8001). The first time the TV asks to
     allow "Hong Sub"; it then gives a token, kept by the page.
   The TVs sign their own certificates: only for an address on the home network is that accepted.
   tvKey({kind:'lg'|'samsung', ip, token, key}) -> {ok, token, asked, err}. */
const net = require('net');
const tls = require('tls');
const crypto = require('crypto');

const isHome = (ip) => (process.env.HS_TVKEY_TEST === '1' && ip === '127.0.0.1') || (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)\d{1,3}\.\d{1,3}(\.\d{1,3})?$/.test(String(ip)) && /^\d{1,3}(\.\d{1,3}){3}$/.test(String(ip)));

/* a small WebSocket client (text frames), enough for these two TVs */
function wsOpen(url, ms) {
  return new Promise((resolve, reject) => {
    let u; try { u = new URL(url); } catch (e) { reject(new Error('url')); return; }
    if (!isHome(u.hostname)) { reject(new Error('not-home')); return; }
    const secure = u.protocol === 'wss:', port = +u.port || (secure ? 443 : 80);
    const sock = secure ? tls.connect({ host: u.hostname, port, rejectUnauthorized: false, servername: undefined }) : net.connect({ host: u.hostname, port });
    const key = crypto.randomBytes(16).toString('base64');
    let buf = Buffer.alloc(0), open = false, closed = false, frag = null;
    const subs = [], ends = [];
    const t = setTimeout(() => { if (!open) { try { sock.destroy(); } catch (e) { /* ignore */ } reject(new Error('timeout')); } }, ms || 6000);
    const me = {
      send(text) {
        const p = Buffer.from(String(text), 'utf8'), m = crypto.randomBytes(4);
        const head = p.length < 126 ? Buffer.from([0x81, 0x80 | p.length]) : p.length < 65536 ? Buffer.from([0x81, 0xfe, p.length >> 8, p.length & 255]) : null;
        if (!head) return;
        const body = Buffer.alloc(p.length); for (let i = 0; i < p.length; i++) body[i] = p[i] ^ m[i & 3];
        try { sock.write(Buffer.concat([head, m, body])); } catch (e) { /* ignore */ }
      },
      on(f) { subs.push(f); },
      onEnd(f) { ends.push(f); },
      close() { if (closed) return; closed = true; try { sock.write(Buffer.from([0x88, 0x80, 0, 0, 0, 0])); } catch (e) { /* ignore */ } try { sock.end(); } catch (e) { /* ignore */ } setTimeout(() => { try { sock.destroy(); } catch (e) { /* ignore */ } }, 300); },
    };
    const fire = (s) => subs.forEach((f) => { try { f(s); } catch (e) { /* ignore */ } });
    const frames = () => {
      for (;;) {
        if (buf.length < 2) return;
        const fin = buf[0] & 0x80, op = buf[0] & 15, masked = buf[1] & 0x80; let len = buf[1] & 127, off = 2;
        if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
        else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
        const mk = masked ? buf.slice(off, off + 4) : null; if (masked) off += 4;
        if (buf.length < off + len) return;
        let p = buf.slice(off, off + len); buf = buf.slice(off + len);
        if (mk) { p = Buffer.from(p); for (let i = 0; i < p.length; i++) p[i] ^= mk[i & 3]; }
        if (op === 8) { me.close(); return; }
        if (op === 9) { try { sock.write(Buffer.concat([Buffer.from([0x8a, 0x80 | Math.min(125, p.length)]), Buffer.alloc(4), p.slice(0, 125)])); } catch (e) { /* ignore */ } continue; }
        if (op === 1 || op === 2) frag = p; else if (op === 0 && frag) frag = Buffer.concat([frag, p]); else continue;
        if (fin && frag) { const s = frag.toString('utf8'); frag = null; fire(s); }
      }
    };
    sock.on(secure ? 'secureConnect' : 'connect', () => {
      sock.write('GET ' + (u.pathname || '/') + (u.search || '') + ' HTTP/1.1\r\nHost: ' + u.host + '\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ' + key + '\r\nSec-WebSocket-Version: 13\r\n\r\n');
    });
    sock.on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      if (!open) {
        const i = buf.indexOf('\r\n\r\n'); if (i < 0) return;
        const head = buf.slice(0, i).toString('latin1'); buf = buf.slice(i + 4);
        if (!/^HTTP\/1\.\d 101/.test(head)) { clearTimeout(t); try { sock.destroy(); } catch (e) { /* ignore */ } reject(new Error('http ' + (head.split(' ')[1] || '?'))); return; }
        open = true; clearTimeout(t); resolve(me);
      }
      frames();
    });
    const end = (e) => { clearTimeout(t); if (!open) reject(e || new Error('closed')); closed = true; ends.forEach((f) => { try { f(); } catch (x) { /* ignore */ } }); };
    sock.on('error', (e) => end(new Error(e && e.code === 'ECONNREFUSED' ? 'refused' : (e && e.code) || 'socket')));
    sock.on('close', () => end());
  });
}
/* the next message that f accepts (f returns a value), or an error after ms */
function waitFor(ws, f, ms) {
  return new Promise((resolve, reject) => {
    let done = false;
    const t = setTimeout(() => { if (!done) { done = true; reject(new Error('timeout')); } }, ms);
    ws.on((s) => { if (done) return; let j = s; try { j = JSON.parse(s); } catch (e) { /* text */ } let r; try { r = f(j); } catch (e) { r = e; } if (r === undefined || r === null) return; done = true; clearTimeout(t); if (r instanceof Error) reject(r); else resolve(r); });
    ws.onEnd(() => { if (!done) { done = true; clearTimeout(t); reject(new Error('closed')); } });
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function first(urls, ms) {
  let last = null;
  for (const u of urls) { try { return { ws: await wsOpen(u, ms), url: u }; } catch (e) { last = e; } }
  throw last || new Error('noconnect');
}

/* ---- TV LG ---- */
const LG_MANIFEST = {
  manifestVersion: 1, appVersion: '1.0',
  permissions: ['ssap://com.webos.service.networkinput/getPointerInputSocket', 'CONTROL_INPUT_JOYSTICK', 'CONTROL_MOUSE_AND_KEYBOARD', 'READ_RUNNING_APPS'],
  signatures: [{ signatureVersion: 1, signature: 'hongsub' }],
};
const LG_BUTTONS = new Set(['RED', 'GREEN', 'YELLOW', 'BLUE', 'ENTER', 'LEFT', 'RIGHT', 'UP', 'DOWN', 'BACK']);
async function lgPress(ip, token, key, onAsk) {
  const { ws, url } = await first(['wss://' + ip + ':3001/', 'ws://' + ip + ':3000/'], 5000);
  let asked = false;
  try {
    const payload = { forcePairing: false, pairingType: 'PROMPT', manifest: LG_MANIFEST };
    if (token) payload['client-key'] = token;
    ws.send(JSON.stringify({ type: 'register', id: 'hsreg', payload }));
    const got = await waitFor(ws, (j) => {
      if (!j || j.id !== 'hsreg') return null;
      if (j.type === 'registered') return { key: (j.payload && j.payload['client-key']) || token || '' };
      if (j.type === 'error') return new Error(/denied|cancel|reject/i.test(String(j.error)) ? 'denied' : 'lg ' + String(j.error || '').slice(0, 60));
      if (j.type === 'response' && j.payload && j.payload.pairingType === 'PROMPT') { asked = true; if (onAsk) onAsk(); }
      return null;
    }, 65000).catch((e) => { throw new Error(e.message === 'timeout' ? (asked ? 'no-answer' : 'timeout') : e.message); });
    ws.send(JSON.stringify({ type: 'request', id: 'hssock', uri: 'ssap://com.webos.service.networkinput/getPointerInputSocket' }));
    const path = await waitFor(ws, (j) => {
      if (!j || j.id !== 'hssock') return null;
      if (j.type === 'error' || (j.payload && j.payload.returnValue === false)) return new Error('lg-input ' + String(j.error || (j.payload && j.payload.errorText) || '').slice(0, 60));
      return (j.payload && j.payload.socketPath) || new Error('lg-input');
    }, 8000);
    /* the input socket the TV names, on the address used here (some TVs name another host) */
    let p; try { p = new URL(path); } catch (e) { throw new Error('lg-input'); }
    const sec = url.startsWith('wss:') || p.protocol === 'wss:';
    const inp = await wsOpen((sec ? 'wss://' : 'ws://') + ip + ':' + (p.port || (sec ? 3001 : 3000)) + p.pathname + p.search, 5000);
    inp.send('type:button\nname:' + (LG_BUTTONS.has(key) ? key : 'RED') + '\n\n');
    await sleep(400);
    inp.close();
    return { ok: true, token: got.key, asked };
  } finally { ws.close(); }
}

/* ---- TV Samsung ---- */
const SS_NAME = Buffer.from('Hong Sub').toString('base64');
const SS_KEYS = new Set(['KEY_RED', 'KEY_GREEN', 'KEY_YELLOW', 'KEY_BLUE', 'KEY_ENTER', 'KEY_LEFT', 'KEY_RIGHT', 'KEY_UP', 'KEY_DOWN', 'KEY_RETURN']);
async function ssPress(ip, token, key, onAsk) {
  const path = '/api/v2/channels/samsung.remote.control?name=' + encodeURIComponent(SS_NAME) + (token ? '&token=' + encodeURIComponent(token) : '');
  const { ws } = await first(['wss://' + ip + ':8002' + path, 'ws://' + ip + ':8001' + path], 5000);
  let asked = false;
  /* without a token the TV shows its question at once and answers when the customer chose */
  const ask = token ? null : setTimeout(() => { asked = true; if (onAsk) onAsk(); }, 1500);
  try {
    const got = await waitFor(ws, (j) => {
      if (!j || !j.event) return null;
      if (j.event === 'ms.channel.connect') return { token: (j.data && j.data.token) || token || '' };
      if (j.event === 'ms.channel.unauthorized') return new Error('denied');
      if (j.event === 'ms.channel.timeOut') return new Error('no-answer');
      return null;
    }, 65000);
    const k = 'KEY_' + String(key || 'RED').replace(/^KEY_/, '');
    ws.send(JSON.stringify({ method: 'ms.remote.control', params: { Cmd: 'Click', DataOfCmd: SS_KEYS.has(k) ? k : 'KEY_RED', Option: 'false', TypeOfRemote: 'SendRemoteKey' } }));
    await sleep(400);
    return { ok: true, token: got.token, asked };
  } finally { if (ask) clearTimeout(ask); ws.close(); }
}

async function tvKey(a, onAsk) {
  a = a || {};
  const ip = String(a.ip || '').trim();
  if (!isHome(ip)) return { ok: false, err: 'no-ip' };
  try {
    if (a.kind === 'lg') return await lgPress(ip, String(a.token || ''), String(a.key || 'RED'), onAsk);
    if (a.kind === 'samsung') return await ssPress(ip, String(a.token || ''), String(a.key || 'RED'), onAsk);
    return { ok: false, err: 'kind' };
  } catch (e) { return { ok: false, err: String((e && e.message) || e).slice(0, 120) }; }
}

function setup({ ipcMain, getWin }) {
  ipcMain.handle('tv-key', (e, a) => tvKey(a, () => { const w = getWin && getWin(); if (w && !w.isDestroyed()) w.webContents.send('tv-key-ask', a && a.kind); }));
}
module.exports = { setup, tvKey, wsOpen, isHome };
