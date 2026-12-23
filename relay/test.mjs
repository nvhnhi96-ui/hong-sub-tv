// Test the relay: node test.mjs [base]   (default http://127.0.0.1:8787, start it with: npx wrangler dev)
const base = process.argv[2] || 'http://127.0.0.1:8787';
const wsBase = base.replace(/^http/, 'ws');
const room = 'T' + Math.random().toString(36).slice(2, 7).toUpperCase();
let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function open(q) {
  return new Promise((res, rej) => {
    const ws = new WebSocket(wsBase + '/ws?' + q);
    ws.msgs = [];
    ws.onmessage = (e) => ws.msgs.push(e.data);
    ws.onopen = () => res(ws);
    ws.onerror = (e) => rej(new Error('ws error ' + (e.message || '')));
  });
}

const home = await (await fetch(base + '/')).json();
ok(home.ok, 'home answers');

const tv = await open('room=' + room);
const pc = await open('room=' + room + '&listen=0');
await sleep(300);
ok(JSON.parse(tv.msgs[0]).hello === 1, 'TV gets hello on connect');
ok(pc.msgs.some((m) => JSON.parse(m).listeners === 1), 'computer is told 1 TV is listening');

pc.send(JSON.stringify({ vi: 'Xin chào <b>bạn</b>', en: 'Hello', who: 'Arthur', kind: 'sub', mid: 'abc123', speak: true, extra: 'drop me' }));
await sleep(300);
const m1 = JSON.parse(tv.msgs[tv.msgs.length - 1]);
ok(m1.vi === 'Xin chào bạn' && m1.who === 'Arthur' && m1.speak === true && m1.mid === 'abc123', 'TV gets the line, tags removed');
ok(m1.extra === undefined && Array.isArray(m1.items) && m1.items.length === 1 && m1.seq > 0, 'unknown fields dropped, items + seq present');
ok(!pc.msgs.some((m) => JSON.parse(m).vi), 'sender does not get its own line back');

const r = await (await fetch(base + '/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ room: room.toLowerCase(), vi: 'Dòng 2', kind: 'zone', zid: 'z1', x: 1.5, y: 0.2, w: 0.3, h: 0.1, hold: 5 }) })).json();
ok(r.ok && r.tv === 1, 'HTTP push works and reaches 1 TV');
await sleep(300);
const m2 = JSON.parse(tv.msgs[tv.msgs.length - 1]);
ok(m2.vi === 'Dòng 2' && m2.kind === 'zone' && m2.x === 1 && m2.zid === 'z1' && m2.seq > m1.seq, 'zone line via HTTP reaches TV over WebSocket, seq goes up');

const p0 = await (await fetch(base + '/pull?room=' + room)).json();
ok(p0.seq === m2.seq && p0.items === undefined, 'pull without since: latest message');
const p1 = await (await fetch(base + '/pull?room=' + room + '&since=' + m1.seq)).json();
ok(p1.items && p1.items.length === 1 && p1.items[0].vi === 'Dòng 2', 'pull since: only newer lines');
const pe = await (await fetch(base + '/pull?room=ZZZZEMPTY')).json();
ok(pe.seq === 0, 'empty room: seq 0');

tv.send('ping');
await sleep(300);
ok(tv.msgs[tv.msgs.length - 1] === 'pong', 'ping answered with pong');

const bad = await fetch(base + '/push', { method: 'POST', body: JSON.stringify({ room: 'ab', vi: 'x' }) });
ok(bad.status === 400, 'bad room refused');

// rate limit: 120 per 10 s (40 until 7/12/2026)
ok(pc.msgs.some((m) => JSON.parse(m).rl === 120), 'sender is told the limit (rl)');
let last, at40;
for (let i = 0; i < 130; i++) { last = await fetch(base + '/push', { method: 'POST', body: JSON.stringify({ room, vi: 'spam ' + i }) }); if (i === 60) at40 = last.status; }
ok(at40 === 200, '60 pushes in a row still go through');
const pmany = await (await fetch(base + '/pull?room=' + room + '&since=0')).json();
ok(pmany.items && pmany.items.length === 40, 'pull since: the last 40 are kept');
ok(last.status === 429, 'too many pushes slowed down (429)');

tv.close();
await sleep(500);
ok(pc.msgs.some((m) => JSON.parse(m).listeners === 0), 'computer told when the TV leaves');
pc.close();

const pre = await fetch(base + '/push', { method: 'OPTIONS' });
ok(pre.status === 204 && pre.headers.get('access-control-allow-origin') === '*', 'CORS preflight');

/* 23/12/2026 (shop: "LÀM 5, 1"): the calls per route and kind of caller, counted for 2 days (src/index.js, ST).
   The counts go to the store's database (binding DB). To test here, make its table in the local copy once:
     npx wrangler d1 execute hongsub-kho --local --command "CREATE TABLE IF NOT EXISTS u (d TEXT PRIMARY KEY, n INTEGER NOT NULL DEFAULT 0)"
   and start the relay with: npx wrangler dev --var ST_MS:0   (the counts are then written at each call, and
   /stats, which does not exist at Cloudflare, reads them) */
if (Date.now() < Date.parse('2026-12-26T00:00:00+07:00')) {
  const day = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  const read = async () => { await fetch(base + '/'); await sleep(400); const r = await fetch(base + '/stats?day=' + day); if (r.status !== 200) return {}; const j = await r.json(); const m = {}; (j.rows || []).forEach((x) => { m[x[0]] = x[1]; }); m.ok = j.ok; return m; };
  const sum = (m, name) => Object.keys(m).filter((k) => k.split('|')[0] === name).reduce((a, k) => a + m[k], 0);
  const a = await read();
  if (a.flush === undefined) console.log('SKIP route count: start the relay with --var ST_MS:0 to test it');
  else {
    ok(a.ok === true && sum(a, 'ws.L.code') >= 1 && sum(a, 'ws.S.code') >= 1 && sum(a, 'push') >= 100 && sum(a, 'pull') >= 4 && sum(a, 'push-slow') >= 1 && sum(a, 'push-bad') >= 1 && sum(a, 'options') >= 1,
      'route count: the calls made above are there (' + ['ws.L.code', 'ws.S.code', 'push', 'pull', 'push-slow', 'push-bad', 'options'].map((k) => k + ' ' + sum(a, k)).join(', ') + ')');
    const code = 'K' + Math.random().toString(36).slice(2, 7).toUpperCase().replace(/[^A-Z0-9]/g, '7').padEnd(5, '7');
    const s1 = await open('room=' + code + 'T'), s2 = await open('room=' + code + 'T&listen=0'), s3 = await open('room=' + code);
    await fetch(base + '/push', { method: 'POST', headers: { 'User-Agent': 'HongSub/1.0.765' }, body: JSON.stringify({ room: code, vi: 'Đếm' }) });
    await fetch(base + '/push', { method: 'POST', headers: { 'User-Agent': 'WordPress/6.7; https://honggame.store' }, body: JSON.stringify({ room: code, vi: 'Đếm', via: 'wp' }) });
    await fetch(base + '/pull?room=' + code, { headers: { 'User-Agent': 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/108.0 Safari/537.36 WebAppManager' } });
    await fetch(base + '/pull?room=' + code, { headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 12; BRAVIA 4K VH2 Build/STT1; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36' } });
    await fetch(base + '/ws?room=' + code, { headers: { 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148' } });
    await fetch(base + '/no-such-path');
    await fetch(base + '/push', { method: 'POST', headers: { 'User-Agent': 'Dalvik/2.1.0 (Linux; U; Android 12; BRAVIA 4K VH2 Build/STT1.211129.001)' }, body: JSON.stringify({ room: code + 'T', kind: 'alive', vi: '' }) });
    await fetch(base + '/pull?room=' + code, { headers: { 'User-Agent': 'HongSub/1244 CFNetwork/1568.200.51 Darwin/24.1.0' } });
    const b = await read();
    const d = (k) => (b[k] || 0) - (a[k] || 0), ds = (name) => sum(b, name) - sum(a, name);
    ok(ds('ws.L.back') === 1 && ds('ws.S.back') === 1 && ds('ws.L.code') === 1 && ds('ws.S.code') === 0, 'route count: listening / sending, the TV code / its back room (' + [ds('ws.L.back'), ds('ws.S.back'), ds('ws.L.code'), ds('ws.S.code')] + ')');
    ok(d('push|pc-main') === 1 && d('push-wp|server') === 1 && d('pull|tv-lg') === 1 && d('pull|tv-android') === 1 && d('ws-bad|ios-app') === 1 && ds('other') === 1 && d('push|tv-android') === 1 && d('pull|ios-native') === 1, 'route count: the kind of caller (' + [d('push|pc-main'), d('push-wp|server'), d('pull|tv-lg'), d('pull|tv-android'), d('ws-bad|ios-app'), ds('other'), d('push|tv-android'), d('pull|ios-native')] + ')');
    ok(d('flush') >= 1 && Object.keys(b).every((k) => !k.includes(code)), 'route count: no TV code is kept');
    ok((await fetch(base + '/stats?day=today')).status === 400, 'route count: a bad day is refused');
    s3.send(JSON.stringify({ vi: 'x' })); await sleep(200);
    ok(!s1.msgs.some((m) => { try { return JSON.parse(m).vi === 'x'; } catch (e) { return false; } }), 'the TV code and its back room stay apart');
    s1.close(); s2.close(); s3.close();
  }
}

console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
process.exit(fails ? 1 : 0);
