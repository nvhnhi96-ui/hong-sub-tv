'use strict';
// PlayStation side of Hóng Sub for Windows: PSN login, finding and waking the console on the
// local network, pairing (via hongsub-rp regist) and the Remote Play stream (via hongsub-rp stream).
// The console protocol itself lives in hongsub-rp, built on chiaki-ng (AGPL-3.0).
const { BrowserWindow, ipcMain, net, shell, clipboard, MessageChannelMain } = require('electron');
const dgram = require('dgram');
const os = require('os');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const http = require('http');
const netMod = require('net');
const { monitorEventLoopDelay } = require('perf_hooks');

const CLIENT_ID = 'ba495a24-818c-472b-b12d-ff231c1b5745';
const CLIENT_SECRET = 'mvaiZkRsAsI1IBkY';
const SCOPE = 'psn:clientapp referenceDataService:countryConfig.read pushNotification:webSocket.desktop.connect sessionManager:remotePlaySession.system.update';
const REDIRECT = 'https://remoteplay.dl.playstation.net/remoteplay/redirect';
const TOKEN_URL = 'https://auth.api.sonyentertainmentnetwork.com/2.0/oauth/token';
function loginUrl() {
  const duid = '0000000700410080' + crypto.randomBytes(16).toString('hex');
  return 'https://auth.api.sonyentertainmentnetwork.com/2.0/oauth/authorize?service_entity=urn:service-entity:psn&response_type=code&client_id=' + CLIENT_ID +
    '&redirect_uri=' + REDIRECT + '&scope=' + encodeURIComponent(SCOPE) + '&request_locale=en_US&ui=pr&service_logo=ps&layout_type=popup&smcid=remoteplay&prompt=always&PlatformPrivacyWs1=minimal&duid=' + duid + '&';
}
const basic = 'Basic ' + Buffer.from(CLIENT_ID + ':' + CLIENT_SECRET).toString('base64');

function setup(opts) {
  const { userData, helperPath, getWin, log } = opts;
  const file = path.join(userData, 'hongsub-playstation.json');
  let cfg = {};
  try { cfg = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { cfg = {}; }
  cfg.hosts = cfg.hosts || {};
  const saveCfg = () => { try { fs.writeFileSync(file, JSON.stringify(cfg, null, 1)); } catch (e) { /* ignore */ } };
  const send = (ch, data) => { const w = getWin(); if (w && !w.isDestroyed()) w.webContents.send(ch, data); };

  /* ---------- PSN login (only to read the account id needed for pairing) ---------- */
  async function exchange(code) {
    const body = 'grant_type=authorization_code&code=' + encodeURIComponent(code) + '&scope=' + encodeURIComponent(SCOPE) + '&redirect_uri=' + encodeURIComponent(REDIRECT) + '&';
    const r = await net.fetch(TOKEN_URL, { method: 'POST', headers: { Authorization: basic, 'Content-Type': 'application/x-www-form-urlencoded' }, body });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) throw new Error((j && (j.error_description || j.error)) || ('HTTP ' + r.status));
    const r2 = await net.fetch(TOKEN_URL + '/' + j.access_token, { headers: { Authorization: basic } });
    const j2 = await r2.json().catch(() => ({}));
    if (!r2.ok || !j2.user_id) throw new Error('Không đọc được tài khoản PSN');
    const buf = Buffer.alloc(8); buf.writeBigUInt64LE(BigInt(j2.user_id));
    cfg.account = buf.toString('base64');
    cfg.onlineId = j2.online_id || '';
    /* kept (12/2026) for playing away from home: PSN connects the two networks, it needs a fresh sign-in token */
    if (j.refresh_token) cfg.psn = { refresh: j.refresh_token, token: j.access_token, exp: Date.now() + (+j.expires_in || 3600) * 1000 };
    saveCfg();
    return { ok: true, onlineId: cfg.onlineId };
  }
  async function psnToken() {
    const t = cfg.psn;
    if (!t || !t.refresh) return null;
    if (t.token && t.exp - Date.now() > 120000) return t.token;
    const body = 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(t.refresh) + '&scope=' + encodeURIComponent(SCOPE) + '&redirect_uri=' + encodeURIComponent(REDIRECT) + '&';
    const r = await net.fetch(TOKEN_URL, { method: 'POST', headers: { Authorization: basic, 'Content-Type': 'application/x-www-form-urlencoded' }, body });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) { if (log) log('psn: refresh failed ' + r.status + ' ' + (j.error || '')); if (r.status === 400 || r.status === 401) { delete cfg.psn; saveCfg(); } return null; }
    cfg.psn = { refresh: j.refresh_token || t.refresh, token: j.access_token, exp: Date.now() + (+j.expires_in || 3600) * 1000 };
    saveCfg();
    return j.access_token;
  }
  function psnEnv(token) { return Object.assign({}, process.env, { HSRP_PSN_TOKEN: token, HSRP_PSN_ACCOUNT: cfg.account || '' }); }
  /* the consoles on this PSN account, from Sony (works from any network) */
  async function remoteList() {
    if (!fs.existsSync(helperPath())) return { ok: false, err: 'missing' };
    const tok = await psnToken().catch(() => null);
    if (!tok) return { ok: false, err: 'login' };
    return new Promise((resolve) => {
      const p = spawn(helperPath(), ['psn-list'], { windowsHide: true, env: psnEnv(tok) });
      let o = '', e = '';
      p.stdout.on('data', (d) => { o += d; }); p.stderr.on('data', (d) => { e = (e + d).slice(-400); });
      const t = setTimeout(() => { try { p.kill(); } catch (x) { /* ignore */ } }, 30000);
      p.on('error', (x) => { clearTimeout(t); resolve({ ok: false, err: String(x) }); });
      p.on('exit', () => {
        clearTimeout(t);
        let j = null; try { j = JSON.parse(o.trim().split(/\r?\n/).pop()); } catch (x) { /* ignore */ }
        if (log) log('psn: list ' + (j && j.list ? j.list.length + ' máy' : 'lỗi') + (e ? ' ' + e.trim() : ''));
        if (j && j.list) { cfg.remote = j.list; saveCfg(); }
        resolve(j && j.ok ? j : { ok: false, err: e.trim() || 'list' });
      });
    });
  }
  /* the address Sony sends the browser to after signing in: .../remoteplay/redirect?code=... */
  function codeFrom(url) {
    url = String(url || '').trim();
    if (!/remoteplay\/redirect/i.test(url)) return null;
    const m = url.match(/[?&#]code=([^&#\s]+)/);
    return m ? decodeURIComponent(m[1]) : null;
  }
  /* Sign in with the computer's own browser (Chrome, Edge...). Sony often refuses sign-in inside an app window
     (robot check, passkeys). After signing in the browser shows an empty page; the person copies its address
     and Hóng Sub notices it on the clipboard. */
  let watch = null;
  function loginBrowser() {
    if (watch) { clearInterval(watch.t); watch.done({ ok: false, err: 'again' }); watch = null; }
    return new Promise((resolve) => {
      let before = ''; try { before = clipboard.readText(); } catch (e) { /* ignore */ }
      shell.openExternal(loginUrl());
      let n = 0;
      const w = { done: resolve, t: null };
      w.t = setInterval(() => {
        n++;
        let txt = ''; try { txt = clipboard.readText(); } catch (e) { /* ignore */ }
        const code = txt && txt !== before ? codeFrom(txt) : null;
        if (code) {
          clearInterval(w.t); watch = null;
          try { clipboard.writeText(''); } catch (e) { /* ignore */ }
          exchange(code).then(resolve, (err) => resolve({ ok: false, err: String(err.message || err) }));
        } else if (n > 1200) { clearInterval(w.t); watch = null; resolve({ ok: false, err: 'timeout' }); }
      }, 500);
      watch = w;
    });
  }
  /* Sign in inside a real Edge / Chrome window (its own small profile): Sony's robot check trusts a real browser,
     and Hóng Sub reads the address of that window, so the sign-in finishes by itself with nothing to copy. */
  function findBrowser() {
    const roots = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean);
    const list = [];
    roots.forEach((r) => list.push(path.join(r, 'Microsoft', 'Edge', 'Application', 'msedge.exe')));
    roots.forEach((r) => list.push(path.join(r, 'Google', 'Chrome', 'Application', 'chrome.exe')));
    return list.find((f) => { try { return fs.existsSync(f); } catch (e) { return false; } }) || '';
  }
  function freePort() {
    return new Promise((res) => { const sv = netMod.createServer(); sv.on('error', () => res(0)); sv.listen(0, '127.0.0.1', () => { const p = sv.address().port; sv.close(() => res(p)); }); });
  }
  function tabs(port) {
    return new Promise((res) => {
      const rq = http.get({ host: '127.0.0.1', port, path: '/json/list', timeout: 1500 }, (r) => { let d = ''; r.on('data', (c) => { d += c; }); r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { res(null); } }); });
      rq.on('error', () => res(null)); rq.on('timeout', () => { rq.destroy(); res(null); });
    });
  }
  let real = null;
  async function loginReal() {
    const exe = findBrowser(); if (!exe) return { ok: false, err: 'nobrowser' };
    const port = await freePort(); if (!port) return { ok: false, err: 'nobrowser' };
    if (real) real.stop({ ok: false, err: 'again' });
    const prof = path.join(userData, 'psn-browser');
    return new Promise((resolve) => {
      let done = false, seen = false, n = 0;
      const t0 = Date.now();
      const p = spawn(exe, ['--user-data-dir=' + prof, '--remote-debugging-port=' + port, '--no-first-run', '--no-default-browser-check',
        '--disable-features=Translate', '--window-size=540,800', '--app=' + loginUrl()], { stdio: 'ignore', windowsHide: false });
      const kill = () => { try { p.kill(); } catch (e) { /* ignore */ } };
      const stop = (res) => { if (done) return; done = true; clearInterval(t); real = null; kill(); resolve(res); };
      const t = setInterval(async () => {
        n++;
        const list = await tabs(port);
        if (done) return;
        if (list) {
          seen = true;
          for (const tb of list) {
            const code = codeFrom(tb && tb.url);
            if (code) {
              done = true; clearInterval(t); real = null; kill();
              exchange(code).then(resolve, (err) => resolve({ ok: false, err: String(err.message || err) }));
              return;
            }
          }
        } else if (!seen && Date.now() - t0 > 20000) stop({ ok: false, err: 'nobrowser' });
        if (n > 1800) stop({ ok: false, err: 'timeout' });
      }, 500);
      p.on('error', () => stop({ ok: false, err: 'nobrowser' }));
      p.on('exit', () => setTimeout(() => { if (!done) stop({ ok: false, err: seen ? 'closed' : 'nobrowser' }); }, 1500));
      real = { stop };
    });
  }
  async function login() {
    const r = await loginReal();
    if (r && r.err === 'nobrowser') return loginApp();
    return r;
  }
  /* Only when there is no Edge or Chrome: sign in in a window of Hóng Sub itself (Sony sometimes refuses it) */
  function loginApp() {
    return new Promise((resolve) => {
      const parent = getWin();
      const w = new BrowserWindow({ width: 520, height: 760, parent, modal: false, title: 'Đăng nhập PlayStation Network', autoHideMenuBar: true,
        webPreferences: { partition: 'persist:psn', contextIsolation: true, nodeIntegration: false } });
      w.setMenu(null);
      w.on('page-title-updated', (e) => e.preventDefault());
      let done = false, probe = null;
      const finish = (res) => { if (done) return; done = true; clearInterval(probe); try { w.close(); } catch (e) { /* ignore */ } resolve(res); };
      const check = (e, url) => {
        const code = codeFrom(url);
        if (!code) return;
        if (e && e.preventDefault) e.preventDefault();
        exchange(code).then(finish, (err) => finish({ ok: false, err: String(err.message || err) }));
      };
      w.webContents.on('will-redirect', check);
      w.webContents.on('will-navigate', check);
      w.webContents.on('did-navigate', (e, url) => check(null, url));
      w.on('closed', () => finish({ ok: false, err: 'closed' }));
      w.webContents.on('did-fail-load', (e, code, desc, url) => { if (!codeFrom(url)) log && log('psn login page failed: ' + code + ' ' + desc); });
      /* Sony's "Can't connect to the server": its robot check refused this window, so say so instead of leaving it there */
      probe = setInterval(() => {
        if (done || w.isDestroyed()) return;
        w.webContents.executeJavaScript('document.body?document.body.innerText.slice(0,4000):""', true).then((txt) => {
          if (/can.t connect to the server|không thể kết nối với máy chủ/i.test(String(txt || ''))) finish({ ok: false, err: 'blocked' });
          else if (/timed out|hết thời gian chờ|quá thời gian/i.test(String(txt || ''))) finish({ ok: false, err: 'slow' });
        }).catch(() => {});
      }, 1500);
      const ua = w.webContents.getUserAgent().replace(/ Electron\/\S+/, '').replace(/ HongSub\/\S+/, '').replace(/ hong-sub-pc\/\S+/, '');
      /* look like the Chrome the address claims to be (brand hints included) */
      try {
        const ver = (/Chrome\/(\d+)/.exec(ua) || [])[1] || '130';
        w.webContents.debugger.attach('1.3');
        w.webContents.debugger.sendCommand('Network.setUserAgentOverride', { userAgent: ua, userAgentMetadata: {
          brands: [{ brand: 'Google Chrome', version: ver }, { brand: 'Chromium', version: ver }, { brand: 'Not_A Brand', version: '24' }],
          fullVersion: ver + '.0.0.0', platform: 'Windows', platformVersion: '10.0.0', architecture: 'x86', model: '', mobile: false } }).catch(() => {});
      } catch (e) { /* ignore */ }
      w.loadURL(loginUrl(), { userAgent: ua });
    });
  }

  /* ---------- finding and waking the console (plain UDP, same packets as chiaki-ng) ---------- */
  function broadcasts() {
    const out = new Set(['255.255.255.255']);
    for (const list of Object.values(os.networkInterfaces())) {
      for (const a of list || []) {
        if (a.family !== 'IPv4' || a.internal || !a.netmask) continue;
        const ip = a.address.split('.').map(Number), m = a.netmask.split('.').map(Number);
        out.add(ip.map((v, i) => (v & m[i]) | (~m[i] & 255)).join('.'));
      }
    }
    return [...out];
  }
  function parseReply(msg, rinfo) {
    const text = msg.toString('utf8').replace(/\0+$/, '');
    const lines = text.split(/\r?\n/);
    const m = /^HTTP\/1\.1\s+(\d+)/.exec(lines[0] || '');
    if (!m) return null;
    const h = { addr: rinfo.address, state: m[1] === '200' ? 'ready' : m[1] === '620' ? 'standby' : 'unknown' };
    for (const l of lines.slice(1)) { const i = l.indexOf(':'); if (i > 0) h[l.slice(0, i).trim()] = l.slice(i + 1).trim(); }
    return { id: h['host-id'] || h.addr, name: h['host-name'] || h.addr, ps5: /PS5/i.test(h['host-type'] || ''), state: h.state, addr: h.addr, app: h['running-app-name'] || '', fw: h['system-version'] || '' };
  }
  function discover(extraIp) {
    return new Promise((resolve) => {
      const found = {};
      const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      sock.on('error', () => {});
      sock.on('message', (msg, rinfo) => { const h = parseReply(msg, rinfo); if (h) found[h.id] = h; });
      sock.bind(0, () => {
        try { sock.setBroadcast(true); } catch (e) { /* ignore */ }
        const pk5 = Buffer.from('SRCH * HTTP/1.1\ndevice-discovery-protocol-version:00030010\n\0');
        const pk4 = Buffer.from('SRCH * HTTP/1.1\ndevice-discovery-protocol-version:00020020\n\0');
        const targets = broadcasts(); if (extraIp) targets.push(extraIp);
        for (let k = 0; k < 2; k++) setTimeout(() => {
          for (const t of targets) { sock.send(pk5, 9302, t, () => {}); sock.send(pk4, 987, t, () => {}); }
        }, k * 500);
        setTimeout(() => {
          try { sock.close(); } catch (e) { /* ignore */ }
          const list = Object.values(found).map(h => {
            const reg = cfg.hosts[h.id];
            if (reg && reg.addr !== h.addr) { reg.addr = h.addr; saveCfg(); }
            return Object.assign(h, { registered: !!reg });
          });
          // registered consoles that did not answer (off, or on another network)
          for (const reg of Object.values(cfg.hosts)) if (!found[reg.id]) list.push({ id: reg.id, name: reg.name, ps5: reg.ps5, addr: reg.addr, state: 'offline', registered: true });
          resolve(list);
        }, 1600);
      });
    });
  }
  function wake(id) {
    const h = cfg.hosts[id];
    if (!h) return Promise.resolve({ ok: false, err: 'not registered' });
    const key = Buffer.from(h.regist_key, 'base64').toString('latin1').replace(/\0.*$/, '');
    let cred;
    try { cred = BigInt('0x' + key).toString(10); } catch (e) { return Promise.resolve({ ok: false, err: 'bad key' }); }
    const ver = h.ps5 ? '00030010' : '00020020';
    const pk = Buffer.from('WAKEUP * HTTP/1.1\nclient-type:vr\nauth-type:R\nmodel:w\napp-type:r\nuser-credential:' + cred + '\ndevice-discovery-protocol-version:' + ver + '\n\0');
    return new Promise((resolve) => {
      const sock = dgram.createSocket('udp4');
      sock.on('error', () => {});
      sock.bind(0, () => {
        try { sock.setBroadcast(true); } catch (e) { /* ignore */ }
        sock.send(pk, h.ps5 ? 9302 : 987, h.addr, (err) => { try { sock.close(); } catch (e) { /* ignore */ } resolve({ ok: !err, err: err ? String(err) : '' }); });
      });
    });
  }

  /* ---------- pairing ---------- */
  function regist(host, pin) {
    return new Promise((resolve) => {
      if (!cfg.account) return resolve({ ok: false, err: 'login' });
      if (!fs.existsSync(helperPath())) return resolve({ ok: false, err: 'missing' });
      const p = spawn(helperPath(), ['regist', host.addr, host.ps5 ? '1' : '0', cfg.account, String(pin).replace(/\D/g, '')], { windowsHide: true });
      let out = '', err = '';
      p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { err += d; });
      p.on('error', (e) => resolve({ ok: false, err: String(e) }));
      p.on('exit', () => {
        const line = out.split(/\r?\n/).filter(l => l.startsWith('{')).pop();
        let j = null; try { j = JSON.parse(line); } catch (e) { /* ignore */ }
        if (j && j.ok) {
          cfg.hosts[host.id] = { id: host.id, name: j.nickname || host.name, ps5: !!host.ps5, addr: host.addr, regist_key: j.regist_key, morning: j.morning, mac: j.mac };
          saveCfg();
          resolve({ ok: true, name: cfg.hosts[host.id].name });
        } else resolve({ ok: false, err: (j && j.err) || 'failed', log: err.slice(-800) });
      });
    });
  }

  /* ---------- stream ---------- */
  let sp = null, vp = null, buf = Buffer.alloc(0);
  function stop(sleep) {
    if (!sp) return;
    try { sp.stdin.write(sleep ? 's\n' : 'q\n'); } catch (e) { /* ignore */ }
    const p = sp; setTimeout(() => { try { p.kill(); } catch (e) { /* ignore */ } }, 3000);
  }
  async function connect(id, o) {
    let h = cfg.hosts[id], env = null;
    if (o && o.remote) {   /* away from home: through PSN, the console id from remoteList */
      const d = (cfg.remote || []).find((x) => x.duid === o.remote);
      if (!d) return { ok: false, err: 'not registered' };
      const tok = await psnToken().catch(() => null);
      if (!tok) return { ok: false, err: 'login' };
      h = { addr: 'psn:' + d.duid, ps5: d.ps5, regist_key: '-', morning: '-', name: d.name };
      env = psnEnv(tok);
    }
    if (!h) return { ok: false, err: 'not registered' };
    if (!fs.existsSync(helperPath())) return { ok: false, err: 'missing' };
    if (sp) { const old = sp; sp = null; try { old.stdin.write('q\n'); } catch (e) { /* ignore */ } setTimeout(() => { try { old.kill(); } catch (e) { /* ignore */ } }, 3000); }
    const res = String((o && o.res) || (h.ps5 ? 1080 : 720)), fps = String((o && o.fps) || 60);
    const br = String((o && o.br) || ''), codec = (o && o.codec === 'h265' && h.ps5) ? 'h265' : '';
    const p = spawn(helperPath(), ['stream', h.addr, h.ps5 ? '1' : '0', h.regist_key, h.morning, res, fps].concat(br || codec ? [br || '0'] : []).concat(codec ? [codec] : []), env ? { windowsHide: true, env } : { windowsHide: true });
    sp = p; buf = Buffer.alloc(0);
    let errTail = '';
    if (log) log('rp: stream ' + h.addr + ' ps5=' + (h.ps5 ? 1 : 0) + ' ' + res + 'p' + fps + (br ? ' ' + br + 'kbps' : '') + (codec ? ' ' + codec : ''));
    p.stdout.on('data', (d) => {
      if (sp !== p) return; // an older session that is closing: ignore what it still sends
      buf = buf.length ? Buffer.concat([buf, d]) : d;
      while (buf.length >= 5) {
        const len = buf.readUInt32LE(1);
        if (buf.length < 5 + len) break;
        const type = buf[0], payload = buf.subarray(5, 5 + len);
        buf = buf.subarray(5 + len);
        if (type === 1) { if (vp) { try { vp.postMessage(new Uint8Array(payload)); } catch (e) { vp = null; send('ps-v', payload); } } else send('ps-v', payload); }
        else if (type === 2) send('ps-ah', JSON.parse(payload.toString('utf8')));
        else if (type === 3) send('ps-a', payload);
        else if (type === 9) {
          let ev = null; try { ev = JSON.parse(payload.toString('utf8')); } catch (e) { /* ignore */ }
          if (!ev) continue;
          if (ev.ev === 'log') { if (ev.level <= 4) { if (log) log('rp: ' + ev.msg); send('ps-ev', ev); } continue; }
          send('ps-ev', ev);
          // the console ended the session: let the helper exit so the app gets 'closed' instead of waiting forever
          if (ev.ev === 'quit') setTimeout(() => { if (sp === p) { try { p.stdin.write('q\n'); } catch (e) { /* ignore */ } } }, 300);
        }
      }
      if (buf.length > 0 && buf.length < 4096) buf = Buffer.from(buf); // detach from big chunk
    });
    p.stderr.on('data', (d) => { errTail = (errTail + d).slice(-900); });
    p.on('error', (e) => { if (sp === p) send('ps-ev', { ev: 'quit', reason: -1, text: String(e), str: '' }); });
    p.on('exit', (code) => {
      if (log) log('rp: exit ' + code + (errTail ? ' ' + errTail.trim() : ''));
      if (sp !== p) return;
      sp = null;
      send('ps-ev', { ev: 'closed', code, err: errTail.trim().slice(-700) });
    });
    return { ok: true, name: h.name };
  }

  /* ---------- Windows firewall: a "Block" answer to the first-run prompt stops the picture from reaching the app ---------- */
  function psRun(file) {
    return new Promise((resolve) => {
      const pr = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file], { windowsHide: true });
      let o = ''; pr.stdout.on('data', d => { o += d; }); pr.stderr.on('data', d => { o += d; });
      pr.on('error', (e) => resolve('error ' + e)); pr.on('exit', () => resolve(o.trim()));
      setTimeout(() => { try { pr.kill(); } catch (e) { /* ignore */ } }, 120000);
    });
  }
  const q1 = (s) => "'" + String(s).replace(/'/g, "''") + "'";
  const fwPrograms = () => [process.execPath, helperPath()];
  async function fwCheck() {
    if (process.platform !== 'win32') return { ok: true, allow: true, block: false };
    const f = path.join(os.tmpdir(), 'hongsub-fw-check.ps1');
    fs.writeFileSync(f, '\ufeff' + fwPrograms().map(x => '$r=@(Get-NetFirewallApplicationFilter -Program ' + q1(x) + ' -ErrorAction SilentlyContinue | Get-NetFirewallRule -ErrorAction SilentlyContinue | Where-Object { $_.Enabled -eq "True" -and $_.Direction -eq "Inbound" } | ForEach-Object { [string]$_.Action }); "R:" + ($r -join ",")').join('\r\n'), 'utf8');
    const out = await psRun(f);
    const lines = out.split(/\r?\n/).filter(l => l.startsWith('R:')).map(l => l.slice(2));
    if (lines.length < 2) return { ok: false, err: out.slice(0, 200) };
    return { ok: true, block: lines.some(l => /Block/i.test(l)), allow: lines.every(l => /Allow/i.test(l)), app: lines[0], rp: lines[1] };
  }
  async function fwFix() {
    if (process.platform !== 'win32') return { ok: true };
    const inner = path.join(os.tmpdir(), 'hongsub-fw-fix.ps1'), outer = path.join(os.tmpdir(), 'hongsub-fw-run.ps1');
    fs.writeFileSync(inner, '\ufeff$ErrorActionPreference="SilentlyContinue"\r\n' + fwPrograms().map(x =>
      'Get-NetFirewallApplicationFilter -Program ' + q1(x) + ' | Get-NetFirewallRule | Remove-NetFirewallRule\r\n' +
      'New-NetFirewallRule -DisplayName "Hong Sub" -Direction Inbound -Action Allow -Program ' + q1(x) + ' -Profile Any | Out-Null').join('\r\n'), 'utf8');
    fs.writeFileSync(outer, '\ufefftry { Start-Process powershell.exe -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList (\'-NoProfile -ExecutionPolicy Bypass -File "{0}"\' -f ' + q1(inner) + ') -ErrorAction Stop; "OK" } catch { "CANCELED " + $_.Exception.Message }', 'utf8');
    const out = await psRun(outer);
    if (/^OK/m.test(out)) { const c = await fwCheck(); return { ok: !c.ok || !c.block, check: c }; }
    return { ok: false, err: /CANCELED/.test(out) ? 'canceled' : out.slice(0, 200) };
  }
  ipcMain.handle('ps-fw-check', () => fwCheck().catch(e => ({ ok: false, err: String(e) })));
  ipcMain.handle('ps-fw-fix', () => fwFix().catch(e => ({ ok: false, err: String(e) })));

  ipcMain.handle('ps-remote-list', () => remoteList().catch(e => ({ ok: false, err: String(e) })));
  ipcMain.handle('ps-state', () => ({ helper: fs.existsSync(helperPath()), loggedIn: !!cfg.account, remoteOk: !!(cfg.psn && cfg.psn.refresh), remote: cfg.remote || [], onlineId: cfg.onlineId || '', hosts: Object.values(cfg.hosts).map(h => ({ id: h.id, name: h.name, ps5: h.ps5, addr: h.addr })) }));
  ipcMain.handle('ps-login', () => login());
  ipcMain.handle('ps-login-browser', () => loginBrowser());
  ipcMain.handle('ps-login-cancel', () => { if (watch) { clearInterval(watch.t); watch.done({ ok: false, err: 'closed' }); watch = null; } if (real) real.stop({ ok: false, err: 'closed' }); return true; });
  ipcMain.handle('ps-login-url', (e, url) => { const c = codeFrom(url); return c ? exchange(c).catch(err => ({ ok: false, err: String(err.message || err) })) : { ok: false, err: 'url' }; });
  ipcMain.handle('ps-logout', () => { delete cfg.account; delete cfg.onlineId; delete cfg.psn; delete cfg.remote; saveCfg(); return true; });
  ipcMain.handle('ps-discover', (e, ip) => discover(ip));
  ipcMain.handle('ps-regist', (e, host, pin) => regist(host, pin));
  ipcMain.handle('ps-forget', (e, id) => { delete cfg.hosts[id]; saveCfg(); return true; });
  ipcMain.handle('ps-wake', (e, id) => wake(id));
  ipcMain.handle('ps-connect', (e, id, o) => connect(id, o));
  /* how long the app itself (not the page) kept the picture waiting, since the last question: one figure in the error report */
  let lag = null;
  ipcMain.handle('ps-lag', () => { if (!lag) { lag = monitorEventLoopDelay({ resolution: 10 }); lag.enable(); return 0; } const m = lag.max / 1e6; lag.reset(); return Math.max(0, Math.round(m - 10)); });
  /* 29/12/2026: the picture straight to the page's picture worker, past the page's own thread (see VW in web.html). It
     begins when the worker says "on" and ends when the page asks for the old way, closes or is opened again */
  ipcMain.on('ps-vport', (e, tok) => {
    const w = getWin(); if (!w || w.isDestroyed() || e.sender !== w.webContents) return;
    if (vp) { const o = vp; vp = null; try { o.close(); } catch (x) { /* ignore */ } }
    if (!tok) return;
    const ch = new MessageChannelMain(), p = ch.port1;
    p.on('message', (m) => { if (m.data === 'on') vp = p; else if (m.data === 'i' && sp) { try { sp.stdin.write('i\n'); } catch (x) { /* ignore */ } } });
    p.on('close', () => { if (vp === p) vp = null; });
    p.start(); w.webContents.postMessage('ps-vport', String(tok), [ch.port2]);
  });
  ipcMain.on('ps-input', (e, line) => { if (sp) { try { sp.stdin.write(line + '\n'); } catch (x) { /* ignore */ } } });
  ipcMain.on('ps-stop', (e, sleep) => stop(!!sleep));

  return { stop: () => stop(false), discover, cfg: () => cfg };
}

module.exports = { setup };
