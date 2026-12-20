// HS_TVKEY_TEST=1 node pc/test-tvkey.js <cert.pem> <key.pem> : the home-network remote (pc/tvkey.js) against a fake
// TV LG (wss 3001 with its own certificate, pointer input socket) and a fake TV Samsung (wss 8002, token), on 127.0.0.1.
process.env.HS_TVKEY_TEST = '1';
const fs = require('fs'), https = require('https'), http = require('http'), crypto = require('crypto');
const { tvKey, isHome } = require('./tvkey');
const ok = (c, m) => { if (!c) { console.error('FAIL', m); process.exit(1); } console.log('ok  ', m); };
const cert = fs.readFileSync(process.argv[2]), key = fs.readFileSync(process.argv[3]);

/* a tiny WebSocket server side */
function wsServe(server, onConn) {
  server.on('upgrade', (req, sock) => {
    const acc = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + acc + '\r\n\r\n');
    let buf = Buffer.alloc(0); const subs = [];
    const c = { url: req.url, send: (t) => { const p = Buffer.from(t); sock.write(Buffer.concat([p.length < 126 ? Buffer.from([0x81, p.length]) : Buffer.from([0x81, 126, p.length >> 8, p.length & 255]), p])); }, on: (f) => subs.push(f), close: () => sock.end() };
    sock.on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      for (;;) {
        if (buf.length < 2) return; const op = buf[0] & 15; let len = buf[1] & 127, off = 2;
        if (len === 126) { len = buf.readUInt16BE(2); off = 4; }
        const m = buf.slice(off, off + 4); off += 4; if (buf.length < off + len) return;
        const p = Buffer.from(buf.slice(off, off + len)); buf = buf.slice(off + len);
        for (let i = 0; i < p.length; i++) p[i] ^= m[i & 3];
        if (op === 8) { sock.end(); return; }
        if (op === 1) subs.forEach((f) => f(p.toString()));
      }
    });
    sock.on('error', () => {});
    onConn(c);
  });
}
const pressed = [];
let lgAsk = 0, lgKnown = 'lg-key-123';
const lgSrv = https.createServer({ cert, key });
wsServe(lgSrv, (c) => {
  if (c.url.startsWith('/resources/')) { c.on((t) => pressed.push('lg:' + t)); return; }
  c.on((t) => {
    const j = JSON.parse(t);
    if (j.type === 'register') {
      ok(j.payload.manifest && j.payload.manifest.permissions.includes('ssap://com.webos.service.networkinput/getPointerInputSocket'), 'LG: asks for the pointer input socket');
      if (j.payload['client-key'] === lgKnown) { c.send(JSON.stringify({ type: 'registered', id: j.id, payload: { 'client-key': lgKnown } })); return; }
      lgAsk++; c.send(JSON.stringify({ type: 'response', id: j.id, payload: { pairingType: 'PROMPT', returnValue: true } }));
      setTimeout(() => c.send(JSON.stringify({ type: 'registered', id: j.id, payload: { 'client-key': lgKnown } })), 300);
    }
    if (j.type === 'request' && j.uri === 'ssap://com.webos.service.networkinput/getPointerInputSocket')
      c.send(JSON.stringify({ type: 'response', id: j.id, payload: { returnValue: true, socketPath: 'wss://10.9.9.9:3001/resources/abc123/netinput.pointer.sock' } }));
  });
});
let ssAsk = 0;
const ssSrv = https.createServer({ cert, key });
wsServe(ssSrv, (c) => {
  const tok = new URL('http://x' + c.url).searchParams.get('token');
  ok(/^\/api\/v2\/channels\/samsung\.remote\.control\?name=/.test(c.url), 'Samsung: the remote control channel');
  if (tok === 'ss-tok-9') c.send(JSON.stringify({ event: 'ms.channel.connect', data: { clients: [] } }));
  else { ssAsk++; setTimeout(() => c.send(JSON.stringify({ event: 'ms.channel.connect', data: { token: 'ss-tok-9', clients: [] } })), 1800); }
  c.on((t) => pressed.push('ss:' + JSON.parse(t).params.DataOfCmd));
});
let ssDeny = false;
(async () => {
  ok(isHome('192.168.1.3') && isHome('10.0.0.8') && isHome('172.20.10.4') && !isHome('8.8.8.8') && !isHome('honggame.store'), 'only home addresses');
  const r0 = await tvKey({ kind: 'lg', ip: '8.8.8.8' });
  ok(!r0.ok && r0.err === 'no-ip', 'never to an address outside the home');
  await new Promise((r) => lgSrv.listen(3001, '127.0.0.1', r));
  await new Promise((r) => ssSrv.listen(8002, '127.0.0.1', r));
  let asks = 0;
  const a = await tvKey({ kind: 'lg', ip: '127.0.0.1' }, () => asks++);
  ok(a.ok && a.token === lgKnown && a.asked && asks === 1 && lgAsk === 1, 'LG first time: the TV asks once, its key comes back');
  await new Promise((r) => setTimeout(r, 200));
  ok(pressed.includes('lg:type:button\nname:RED\n\n'), 'LG: RED pressed on the pointer socket (TV\'s own certificate accepted)');
  const b = await tvKey({ kind: 'lg', ip: '127.0.0.1', token: a.token }, () => asks++);
  ok(b.ok && !b.asked && asks === 1 && lgAsk === 1, 'LG next time: no question');
  const c = await tvKey({ kind: 'samsung', ip: '127.0.0.1' }, () => asks++);
  ok(c.ok && c.token === 'ss-tok-9' && c.asked && ssAsk === 1, 'Samsung first time: the TV asks once, its token comes back');
  const d = await tvKey({ kind: 'samsung', ip: '127.0.0.1', token: c.token });
  ok(d.ok && !d.asked && ssAsk === 1, 'Samsung next time: no question');
  await new Promise((r) => setTimeout(r, 200));
  ok(pressed.filter((x) => x === 'ss:KEY_RED').length === 2, 'Samsung: KEY_RED pressed');
  lgSrv.close(); const e = await tvKey({ kind: 'lg', ip: '127.0.0.1', token: lgKnown });
  ok(!e.ok && /refused|socket|closed|timeout/.test(e.err), 'LG off: a plain error (' + e.err + ')');
  console.log('all ok'); process.exit(0);
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
