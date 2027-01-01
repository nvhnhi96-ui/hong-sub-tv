'use strict';
// Bridge between the Hóng Sub page and the Windows app (main.js). Exposed as window.hsDesktop.
const { contextBridge, ipcRenderer } = require('electron');

const selftest = process.argv.includes('--hs-selftest');
let audio = null, seq = 0;
/* the text reader outside the page (ocrnat.js): its line goes straight to the page */
/* the PS5's picture outside the page's own thread (ps.js, ps-vport): the line goes to the page, and from there to its worker */
ipcRenderer.on('ps-vport', (e, tok) => { window.postMessage({ hsVidPort: tok }, '*', e.ports); });
ipcRenderer.on('ocr-nat-port', (e, m) => { window.postMessage({ hsOcrPort: m.i, tok: m.tok }, '*', e.ports); });

/* ---------- a voice played while it is still being made (25/12/2026) ----------
   The AI voice sends a sentence in small pieces of plain sound. They are joined with no gap and played at the speed of
   the line, the pitch kept: short overlapping windows, each taken where it continues the one before best (WSOLA).
   The speed may change at any moment (catching up). When the voice is made slower than it is read, a little is kept in
   hand first; if it still runs dry the reading waits, then goes on. */
class Flow {
  constructor(sr) {
    this.sr = sr; this.hop = Math.round(sr * 0.02); this.tol = Math.round(sr * 0.012); this.n = 0; this.buf = new Float32Array(sr * 8);
    this.pos = 0; this.prev = -1; this.tail = new Float32Array(this.hop); this.ended = false; this.done = false;
    this.w = new Float32Array(this.hop); for (let i = 0; i < this.hop; i++) this.w[i] = 0.5 - 0.5 * Math.cos(Math.PI * (i + 0.5) / this.hop);
  }
  push(a) { if (this.n + a.length > this.buf.length) { const b = new Float32Array(Math.max(this.buf.length * 2, this.n + a.length)); b.set(this.buf.subarray(0, this.n)); this.buf = b; } this.buf.set(a, this.n); this.n += a.length; }
  left() { return Math.max(0, this.n - this.pos) / this.sr; }
  score(a, b, st) { let x = 0, e = 1e-6; const B = this.buf; for (let i = 0; i < this.hop; i += st) { const v = B[b + i]; x += B[a + i] * v; e += v * v; } return x / Math.sqrt(e); }
  /* the next 20 ms at this speed, or null (nothing to play yet, or all played) */
  next(rate) {
    const h = this.hop, need = Math.round(this.pos) + 2 * h + this.tol;
    if (need > this.n && !this.ended) return null;
    let at = Math.round(this.pos);
    if (at >= this.n) { if (this.done) return null; this.done = true; const o = this.tail; this.tail = new Float32Array(h); return o; }
    const on = this.prev + h;   /* where the last window naturally goes on */
    if (this.prev >= 0) {
      if (Math.abs(rate - 1) < 0.01) at = on;
      else if (on + h < this.n) {
        const lo = Math.max(0, at - this.tol), hi = Math.min(this.n - 2 * h, at + this.tol); let best = at, bs = -Infinity;
        for (let c = lo; c <= hi; c += 6) { const s = this.score(on, c, 4); if (s > bs) { bs = s; best = c; } }
        const mid = best; for (let c = Math.max(lo, mid - 5); c <= Math.min(hi, mid + 5); c++) { const s = this.score(on, c, 2); if (s > bs) { bs = s; best = c; } }
        at = best;
      }
    }
    const o = new Float32Array(h), B = this.buf, n = this.n, w = this.w;
    for (let i = 0; i < h; i++) { const v = at + i < n ? B[at + i] : 0; o[i] = this.prev < 0 ? v : this.tail[i] + v * w[i]; const u = at + h + i < n ? B[at + h + i] : 0; this.tail[i] = u * w[h - 1 - i]; }
    this.prev = at; this.pos = (Math.abs(rate - 1) < 0.01 ? at : this.pos) + h * rate;
    if (this.pos < 0) this.pos = 0;
    return o;
  }
}
/* how fast this computer makes the voice (seconds of sound per second) and how long a letter takes: learnt line by line */
const pace = { speed: 1.2, chr: 0.052, dry: 0, n: 0 };
let actx = null, flowOff = false;
class FlowPlay {
  constructor(sr, chars, rateOf, onStart, onEnd, onStuck) {
    this.f = new Flow(sr); this.sr = sr; this.chars = chars; this.rateOf = rateOf; this.onStart = onStart; this.onEnd = onEnd; this.onStuck = onStuck;
    this.t0 = 0; this.got = 0; this.on = false; this.at = 0; this.src = []; this.dead = false; this.tm = null; this.wait = 0; this.stall = 0; this.lastT = -1;
  }
  push(a) { if (!this.t0) this.t0 = Date.now(); else { const w = (Date.now() - this.t0) / 1000; if (w > 0.4) this.sp = (this.got + a.length / this.sr - (this.first || 0)) / w; } if (!this.got) this.first = a.length / this.sr; this.got += a.length / this.sr; this.f.push(a); }
  end() { this.f.ended = true; if (this.got > 0.8 && this.chars > 12) pace.chr = pace.chr * 0.7 + 0.3 * this.got / this.chars; if (this.sp && this.got > 1.5) pace.speed = pace.speed * 0.7 + 0.3 * Math.min(6, this.sp); }
  total() { return this.f.ended ? this.got : Math.max(this.got, this.chars * pace.chr); }
  /* seconds of sound to have before starting, so the voice does not run dry before its end */
  hold(rate) { const rest = Math.max(0, this.total() - this.got), sp = this.sp ? (this.sp + pace.speed) / 2 : pace.speed; return Math.max(0.24, Math.min(this.total(), rest * Math.max(0, rate / Math.max(0.3, sp) - 1) * 1.15 + 0.2 * rate)); }
  ready() { return this.f.ended || this.f.left() >= this.hold(this.rateOf()) + this.wait; }
  /* called when it is this line's turn; asked again with each new piece until enough is there */
  play() {
    if (this.on || this.dead || !this.ready()) return;
    try { if (!actx || actx.state === 'closed') actx = new AudioContext({ sampleRate: this.sr }); if (actx.state === 'suspended') actx.resume(); } catch (e) { this.dead = true; this.onStuck(); return; }
    this.on = true; this.at = 0; this.onStart(); this.step(); this.tm = setInterval(() => this.step(), 40);
  }
  step() {
    if (this.dead) return;
    const now = actx.currentTime;
    if (now === this.lastT) { this.stall += 40; if (this.stall > 2500) { this.stop(); this.onStuck(); return; } } else { this.stall = 0; this.lastT = now; }   /* no sound device answers: the usual player takes over */
    if (this.at < now && !this.f.done) { if (this.at && !this.ready()) { return; } this.at = now + 0.03; }
    while (this.at < now + 0.22 && !this.f.done) {
      let r = this.rateOf(); if (!this.f.ended && this.f.left() < 0.8) r = Math.min(r, Math.max(1, (this.sp || pace.speed) * 0.95));   /* little in hand: not faster than it is being made */
      const o = this.f.next(r);
      if (!o) { if (!this.f.done) { if (!this.f.ended && this.at <= now + 0.05 && !this.wait) { pace.dry++; this.wait = 0.25; } } break; }
      const b = actx.createBuffer(1, o.length, this.sr); b.copyToChannel(o, 0); const s = actx.createBufferSource(); s.buffer = b; s.connect(actx.destination); s.start(this.at);
      this.src.push(s); if (this.src.length > 40) this.src.shift(); this.at += o.length / this.sr; this.wait = 0;
    }
    if (this.f.done && now >= this.at) { this.stop(); pace.n++; this.onEnd(); }
  }
  stop() { this.dead = true; clearInterval(this.tm); this.src.forEach((s) => { try { s.stop(); } catch (e) { /* ignore */ } }); this.src = []; }
}
/* Every line is read in full, in order (11/2026, the owner's choice: "đọc đủ"): a line being read is never cut and a
   waiting line is never left out. The voice keeps up in other ways:
   - the voice of a line is made BEFORE its Vietnamese shows when the page can tell which line comes next (voiceWarm),
     and every voice made is kept on this computer (main.js, voice-cache): such a line starts with no wait;
   - a line not expected: its first clause is made first and starts while the rest is made;
   - the speed of a line comes from the real length of its sound and the time the character talks (fit);
   - when lines come faster than they can be read, the line being read speeds up and the waiting ones are read
     faster the more of them wait (up to 1.8x). */
const lines = []; let cur = null;
/* 25/11/2026, the owner: "không cần tăng tốc giọng khi đọc không kịp câu, đọc đầy đủ không bỏ câu". The voice keeps
   the speed set in the app, whatever waits behind it: no line is sped up to catch up, none is left out. */
const STUCK_MS = 9000, BACKLOG_MAX = 500;
/* a line that made no sound for STUCK_MS (its voice was never made): it goes and the next line is read; before, one
   such line kept the reading silent for the rest of the session */
setInterval(() => { if (cur && !cur.playing && !cur.startAt && Date.now() - Math.max(cur.at, cur.curAt || 0) > STUCK_MS) { said(cur, false, 'giọng không trả lời, bỏ qua câu'); cutCur(); startNext(); } }, 1500);
function lineDrop(L) { if (L) L.dropped = true; if (L && L.flow) L.flow.stop(); if (L && L.ai && L.id) ipcRenderer.send('aiv-drop', L.id); }
function stopAll() {
  seq++; if (audio) { try { audio.pause(); } catch (e) { /* ignore */ } audio = null; }
  lineDrop(cur); lines.forEach(lineDrop);   /* only our own lines: a voice clip being made for the TV goes on */
  cur = null; lines.length = 0;
}
/* start making the voice of a line now (it plays later) */
/* what happened to the last line read aloud (for the problem report) */
let lastSpeak = null;
const waits = [];   /* ms from a line being asked to its first sound (the last 30 lines) */
function said(L, ok, err) { lastSpeak = { at: new Date().toTimeString().slice(0, 8), voice: (L.ai ? 'ai:' : '') + (L.voice || 'mặc định'), ok: !!ok, err: err || '' }; }
/* the chosen voice made nothing: the line is read again with this computer's own Vietnamese voice, never silent */
function fallback(L, why) {
  if (L.fell) { said(L, false, why); L.ended = true; if (cur === L) playPart(); return; }
  L.fell = true; L.ai = false; L.voice = '';
  ipcRenderer.invoke('speak', L.text, '', L.rate).then((res) => {
    if (res && res.wav) { L.parts.push({ wav: res.wav, mime: res.mime, rateApply: !!res.rateApply, bk: res.bk || 1, last: true }); said(L, true, why + ', đọc bằng giọng máy'); } else said(L, false, why + ', giọng máy cũng không đọc được');
    L.ended = true; if (cur === L) playPart(); else takeOver(L);
  }).catch((e) => { said(L, false, why + ': ' + (e && e.message)); L.ended = true; if (cur === L) playPart(); });
}
function splitLine(t) {
  const a = String(t || '').replace(/\s+/g, ' ').trim().split(/(?<=[.!?…])\s+/).filter(Boolean), out = [];
  a.forEach((x) => { if (out.length && out[out.length - 1].length < 24) out[out.length - 1] += ' ' + x; else out.push(x); });
  let r = out.length > 3 ? [out[0], out.slice(1).join(' ')] : out;
  /* a long first sentence: its first clause (to the first comma) is a piece of its own, its sound is ready sooner */
  const f = r[0] || '';
  if (f.length > 70) { const m = /^(.{8,60}?[,;:])\s+(.{12,})$/.exec(f); if (m) r = [m[1], m[2]].concat(r.slice(1)); }
  return r;
}
function prepare(L) {
  L.id = ++seq; L.parts = []; L.ended = false; L.at = Date.now();
  if (L.pre) { L.parts.push({ wav: L.pre.b64, mime: L.pre.mime, rateApply: true, bk: L.pre.bk || 1, last: true, frac: 1 }); L.ended = true; return; }   /* a clip made already (also sent to the TV) */
  if (L.ai) {
    const ask = () => {
      if (L.dropped) return;
      ipcRenderer.send('aiv-speak', { id: L.id, text: L.text, voice: L.voice, stream: !flowOff && L.pitch === 1 && typeof AudioContext !== 'undefined' });
      /* the AI voice says nothing within 6 s (stopped, busy, starting): this computer's voice reads the line */
      setTimeout(() => { if (!L.got && !L.fell && !L.dropped) { ipcRenderer.send('aiv-drop', L.id); fallback(L, 'giọng AI không trả lời'); } }, 6000);
    };
    /* made ahead of time, or kept from before: it plays now */
    (L.text.length <= 600 ? ipcRenderer.invoke('voice-get', L.text, 'ai:' + L.voice) : Promise.resolve(null)).then((r) => {
      if (L.dropped) return;
      if (!(r && r.wav)) { ask(); return; }
      L.got = true; L.kept = true; said(L, true); L.parts.push({ wav: r.wav, mime: r.mime, last: true, frac: 1 }); L.ended = true;
      if (cur === L) playPart(); else takeOver(L);
    }, ask);
    return;
  }
  /* a line of several sentences: the first sentence's voice is made first and starts while the rest is made, so the
     reading begins sooner after the Vietnamese shows */
  const pieces = splitLine(L.text);
  if (pieces.length > 1) {
    const got = new Array(pieces.length), all = pieces.reduce((n, x) => n + x.length, 0) || 1; let next = 0;
    const flush = () => {
      if (L.dropped) return;
      while (next < pieces.length && got[next] !== undefined) { const r = got[next]; if (r && r.wav) { if (!L.parts.length && !L.startAt) said(L, true); L.parts.push({ wav: r.wav, mime: r.mime, rateApply: !!r.rateApply, bk: r.bk || 1, last: next === pieces.length - 1, frac: pieces[next].length / all }); } next++; }
      if (next >= pieces.length) {
        if (!L.parts.length && !L.startAt) { if (L.voice) { fallback(L, 'giọng ' + L.voice + ' không đọc được'); return; } said(L, false, 'không đọc được'); }
        L.ended = true;
      }
      if (cur === L) playPart(); else if (L.parts.length) takeOver(L);
    };
    pieces.forEach((t, i) => { ipcRenderer.invoke('speak', t, L.voice, L.rate).then((r) => { got[i] = r || null; flush(); }).catch(() => { got[i] = null; flush(); }); });
    return;
  }
  ipcRenderer.invoke('speak', L.text, L.voice, L.rate).then((res) => {
    if (res && res.wav) { L.parts.push({ wav: res.wav, mime: res.mime, rateApply: !!res.rateApply, bk: res.bk || 1, last: true, frac: 1 }); said(L, true); }
    else if (L.voice) { fallback(L, 'giọng ' + L.voice + ' không đọc được'); return; }
    else said(L, !!(res && res.ok !== false), res && res.err ? String(res.err) : '');
    L.ended = true; if (cur === L) playPart(); else if (L.parts.length) takeOver(L);
  }).catch((e) => { if (L.voice) { fallback(L, 'giọng lỗi: ' + (e && e.message)); return; } said(L, false, e && e.message); L.ended = true; if (cur === L) playPart(); });
}
function finish(L) { if (cur === L) { cur = null; audio = null; startNext(); } }
/* a waiting line has its voice: it is read as soon as nothing else is (never over or instead of the line being read) */
function takeOver(L) { if (!cur) startNext(); }
/* Catching up (25/11/2026, the owner: "giữ nguyên tốc độ đã cài, chỉ khi trễ quá 5 giây thì tạm đọc nhanh hơn một
   chút cho tới khi bắt kịp, rồi trở lại tốc độ cũ; vẫn đọc đủ mọi câu"). Late: how long the oldest waiting line has
   waited, or how long the line being read waited before it started. Over 5 s: 1.2x, up to 1.5x at 20 s late; back
   to the speed set once no line has waited 2 s. Never over 3x in all. No line is cut or left out. */
let catchOn = false;
function lateMs(c) { const now = Date.now(); return Math.max(lines.length ? now - lines[0].at : 0, c && c.startAt && c.at ? c.startAt - c.at : 0); }
function speedOf(c) {
  const lag = lateMs(c);
  if (lag > 5000) { if (!catchOn) lastNote = 'đọc trễ ' + Math.round(lag / 1000) + ' giây: tạm đọc nhanh hơn cho kịp'; catchOn = true; }
  else if (lag < 2000) catchOn = false;
  if (!catchOn) return 1;
  const b = 1.2 + 0.3 * Math.min(1, Math.max(0, lag - 5000) / 15000);
  return Math.max(1, Math.min(b, 3 / Math.max(0.1, (c && c.rate) || 1)));
}
let lastNote = '';
/* the speed a line starts at: faster the more lines wait behind it */
function backlogBoost() { return lines.length ? Math.min(1.6, 1.15 + 0.12 * lines.length) : 1; }
function cutCur() { const c = cur; if (!c) return; if (audio) { try { audio.pause(); } catch (e) { /* ignore */ } } audio = null; lineDrop(c); cur = null; }
function playPart() {
  const c = cur;
  if (!c || c.playing) return;
  if (c.flow) { c.flow.play(); return; }
  const p = c.parts.shift();
  if (!p) { if (c.ended) finish(c); return; }
  c.playing = true; if (!c.startAt) { c.startAt = Date.now(); waits.push(c.startAt - c.at); if (waits.length > 30) waits.shift(); }
  audio = new Audio('data:' + (p.mime || 'audio/wav') + ';base64,' + p.wav);
  c.applyRate = !!(c.ai || p.rateApply);
  const sp = speedOf(c);
  audio.preservesPitch = c.pitch === 1;
  c.bk = p.bk || 1;   /* Hóng Sub's voice is made at the speed set already: only the rest is played faster */
  if (c.applyRate) audio.playbackRate = c.rate / c.bk * c.pitch * sp;
  else if (c.pitch !== 1 || sp !== 1) audio.playbackRate = c.pitch * sp;
  const a = audio;
  /* the speed from the real length of the sound: the whole line must fit in the time the character talks (before: from
     a count of syllables, often too fast or too slow) */
  if (c.fit && !c.fitted && p.frac && c.applyRate) a.addEventListener('loadedmetadata', () => {
    if (cur !== c || audio !== a || c.fitted || !isFinite(a.duration) || a.duration <= 0) return;
    c.fitted = true;
    const total = a.duration / p.frac, left = Math.max(c.fit.floor || 1300, c.fit.due - Date.now()) / 1000;
    c.rate = Math.max(c.fit.base || 1, Math.min(2, total / left) * (c.bk || 1));
    a.playbackRate = c.rate / (c.bk || 1) * c.pitch * speedOf(c);
  });
  const done = () => { if (cur !== c || audio !== a) return; c.playing = false; audio = null; if (p.last) finish(c); else playPart(); };
  a.onended = done; a.onerror = done; a.play().catch(done);
}
function startNext() {
  if (cur) return;
  while (lines.length) {
    const L = lines.shift();
    if (L.dropped) continue;
    L.curAt = Date.now(); L.boost = Math.max(L.boost || 1, backlogBoost());
    cur = L; L.playing = false; playPart(); return;
  }
}
/* a new line arrived while one is being read: read the current one a little faster so the voice keeps up */
function hurry() {
  if (!cur) return;
  cur.hurry = Math.min(1.6, (cur.hurry || 1) * 1.25);
  if (audio) { const sp = speedOf(cur); audio.playbackRate = cur.applyRate ? cur.rate / (cur.bk || 1) * cur.pitch * sp : cur.pitch * sp; }
}
function enqueue(L, queue) {
  if (!queue) stopAll();
  else {
    while (lines.length >= BACKLOG_MAX) lineDrop(lines.shift());
    if (cur) hurry();                                    /* the line being read goes faster: the next one is waiting */
    lines.forEach((x) => { x.boost = Math.max(x.boost || 1, 1.15 + 0.12 * lines.length); });
  }
  prepare(L); lines.push(L); startNext();
}
ipcRenderer.on('aiv-audio', (e, m) => {
  const L = (cur && cur.id === m.id) ? cur : lines.find(x => x.id === m.id);
  if (!L || L.fell) return;   /* already read by this computer's voice */
  if (m.type === 'error') { if (!L.got) { fallback(L, 'giọng AI lỗi'); return; } L.ended = true; if (L.flow) L.flow.end(); if (cur === L && !L.playing) playPart(); return; }   /* the AI voice failed before saying anything: this computer's voice reads it */
  if (m.type !== 'audio') return;
  if (!L.got) said(L, true); L.got = true;
  if (m.pcm !== undefined) {
    if (!L.flow) L.flow = new FlowPlay(m.sr || 48000, L.text.length, () => {
      /* the speed of the line: the time the character still talks against the length of the sound (guessed from the
         letters while it is being made), then the catching up, as for the other voices */
      if (L.fit && !L.fitted) { const left = Math.max(L.fit.floor || 1300, L.fit.due - Date.now()) / 1000; return Math.max(L.fit.base || 1, Math.min(2, L.flow.total() / left)) * speedOf(L); }
      return Math.min(3, L.rate * speedOf(L));
    }, () => {
      if (L.fit) { const left = Math.max(L.fit.floor || 1300, L.fit.due - Date.now()) / 1000; L.rate = Math.max(L.fit.base || 1, Math.min(2, L.flow.total() / left)); L.fitted = true; }
      L.playing = true; if (!L.startAt) { L.startAt = Date.now(); waits.push(L.startAt - L.at); if (waits.length > 30) waits.shift(); }
    }, () => { if (cur === L) finish(L); }, () => { flowOff = true; const F = L.flow; L.flow = null; L.playing = false; if (F && F.f.pos > F.sr * 0.5) { if (cur === L) finish(L); } else { L.startAt = 0; fallback(L, 'không phát được tiếng theo từng đoạn'); } });
    if (m.pcm) { const b = atob(m.pcm), a = new Float32Array(b.length >> 1); for (let i = 0; i < a.length; i++) { const v = b.charCodeAt(i * 2) | (b.charCodeAt(i * 2 + 1) << 8); a[i] = (v > 32767 ? v - 65536 : v) / 32768; } L.flow.push(a); }
    if (m.last) { L.flow.end(); L.ended = true; }
    if (cur === L) playPart(); else takeOver(L);
    return;
  }
  L.parts.push({ wav: m.wav, last: !!m.last }); if (m.last) L.ended = true;
  if (cur === L) playPart(); else takeOver(L);
});

/* TV Samsung without Tizen Studio (Windows and Mac): the same lines and events as the phone apps' core (see tzraw.js) */
const tzRaw = (() => {
      const H = [], wait = [];
      ipcRenderer.on('tzr-ev', (e, j) => {
        for (let k = 0; k < wait.length; k++) if (wait[k].ev === j.ev && (!wait[k].id || wait[k].id === j.id)) { wait.splice(k, 1)[0].f(j); return; }
        H.slice().forEach((f) => { try { f(j); } catch (x) { /* ignore */ } });
      });
      return {
        call: (cmd) => ipcRenderer.invoke('tzr-call', String(cmd)),
        send: (line) => { ipcRenderer.send('tzr-send', String(line)); return Promise.resolve(true); },
        ask: (line, ev, ms, id) => new Promise((res) => {
          const x = { ev, id, f: (j) => { clearTimeout(t); res(j); } };
          const t = setTimeout(() => { const i = wait.indexOf(x); if (i >= 0) wait.splice(i, 1); res({ ev, ok: false, err: 'timeout' }); }, ms || 5000);
          wait.push(x); ipcRenderer.send('tzr-send', String(line));
        }),
        on: (f) => { H.push(f); return () => { const i = H.indexOf(f); if (i >= 0) H.splice(i, 1); }; }
      };
    })();
const api = {
  selftest,
  sources: () => ipcRenderer.invoke('sources'),
  windows: () => ipcRenderer.invoke('windows'),
  rpInfo: () => ipcRenderer.invoke('rp-info'),
  rpLaunch: (opengl) => ipcRenderer.invoke('rp-launch', opengl),
  onRpExit: (cb) => ipcRenderer.on('rp-exit', () => cb()),
  use: (id) => ipcRenderer.invoke('use', id),
  sub: (p) => ipcRenderer.send('sub', p),
  subPlace: (r) => ipcRenderer.send('sub-place', r),
  overlay: (cmd) => ipcRenderer.send('overlay', cmd),
  onOverlay: (cb) => ipcRenderer.on('overlay-state', (e, s) => cb(s)),
  onHotkey: (cb) => ipcRenderer.on('hotkey', (e, k) => cb(k)),
  onSub: (cb) => ipcRenderer.on('sub', (e, p) => cb(p)),
  zones: (list) => ipcRenderer.send('zones', list),
  fullOverlay: (data) => ipcRenderer.send('full-overlay', data),
  updateInstall: () => ipcRenderer.invoke('update-install'),
  lastRun: () => ipcRenderer.invoke('last-run'),
  onUpdate: (cb) => ipcRenderer.on('update-available', (e, u) => cb(u)),
  onUpdateProgress: (cb) => ipcRenderer.on('update-progress', (e, p) => cb(p)),
  onBye: (cb) => ipcRenderer.on('bye', () => cb()),
  byeDone: () => ipcRenderer.send('bye-done'),
  tv: {
    find: () => ipcRenderer.invoke('tv-find'),
    ping: (ip) => ipcRenderer.invoke('tv-ping', ip),
    send: (ip, msg) => ipcRenderer.invoke('tv-send', ip, msg),
    relay: (msg) => ipcRenderer.invoke('tv-relay', msg),
    say: (ip, msg) => ipcRenderer.invoke('tv-say', ip, msg),
    audio: (ip, bytes) => ipcRenderer.send('tv-audio', ip, bytes)
  },
  onFull: (cb) => ipcRenderer.on('full', (e, d) => cb(d)),
  onZone: (cb) => ipcRenderer.on('zone', (e, d) => cb(d)),
  zoneSize: (id, w, h) => ipcRenderer.send('zone-size', id, w, h),
  zonesReset: () => ipcRenderer.invoke('zones-reset'),
  zonesPanel: (on) => ipcRenderer.invoke('zones-panel', on),
  voices: (fresh) => ipcRenderer.invoke('voices', !!fresh),   /* fresh: ask Windows again (a voice added while the app is open) */
  /* queue=true for subtitles (wait for the line being read), false for samples and tests (cut in right away) */
  speakState: () => (lastSpeak ? Object.assign({}, lastSpeak, { doiKip: catchOn, ghiChu: lastNote, cho: waits.length ? Math.round(waits.slice().sort((x, y) => x - y)[waits.length >> 1]) : null, choMax: waits.length ? Math.max.apply(null, waits) : null, dangCho: lines.length, tungDoan: { choCuoi: waits.slice(-6), cau: pace.n, hut: pace.dry, tocDo: Math.round(pace.speed * 100) / 100, tat: flowOff } }) : lastSpeak),
  /* fit: {due: when the character stops talking (ms), floor: the least time to give the line (ms), base: the speed set in the app} */
  speak: async (text, voice, rate, pitch, queue, fit) => {
    if (!text) { stopAll(); return; }
    const v = String(voice || '');
    enqueue({ text, ai: v.startsWith('ai:'), voice: v.startsWith('ai:') ? v.slice(3) : v, rate: rate || 1, pitch: pitch || 1, boost: 1, fit: fit && fit.due ? fit : null }, queue);
  },
  /* make the voice of a line expected next, now (it is kept; speak() and voiceClip() then answer at once) */
  voiceBase: (rate) => ipcRenderer.send('voice-base', rate),   /* the reading speed set: Hóng Sub's voice is made at it */
  voiceWarm: (text, voice, clip) => {
    const v = String(voice || ''); text = String(text || '').trim(); if (!text) return Promise.resolve(false);
    if (clip || v.startsWith('ai:')) return ipcRenderer.invoke('voice-warm', 'C', text, v);
    return Promise.all(splitLine(text).map((t) => ipcRenderer.invoke('voice-warm', 'S', t, v)));
  },
  voiceSettings: () => ipcRenderer.send('voice-settings'),
  az: {
    set: (key, region) => ipcRenderer.invoke('az-set', key, region),
    state: () => ipcRenderer.invoke('az-state'),
    test: () => ipcRenderer.invoke('az-test')
  },
  netInfo: (tvIp) => ipcRenderer.invoke('net-info', tvIp || ''),
  voiceClip: (text, voice) => ipcRenderer.invoke('voice-clip', text, voice),
  /* a clip that is already made (the shared voice store), for the LG / Samsung TV to fetch from this computer: its number */
  voicePut: (b64, mime) => ipcRenderer.invoke('voice-put', b64, mime),
  /* play a clip made by voiceClip here too (same queue as the subtitles read aloud) */
  playClip: (clip, rate, pitch, queue, fit) => {
    if (!clip || !clip.b64) return;
    enqueue({ text: '', ai: false, pre: { b64: clip.b64, mime: clip.mime, bk: clip.bk || 1 }, rate: rate || 1, pitch: pitch || 1, boost: 1, fit: fit && fit.due ? fit : null }, queue);
  },
  llm: {
    state: () => ipcRenderer.invoke('llm-state'),
    install: () => ipcRenderer.invoke('llm-install'),
    on: (v) => ipcRenderer.invoke('llm-on', v),
    remove: () => ipcRenderer.invoke('llm-remove'),
    chat: (body) => ipcRenderer.invoke('llm-chat', body),
    onState: (cb) => ipcRenderer.on('llm-state', (e, s) => cb(s))
  },
  aiv: {
    state: () => ipcRenderer.invoke('aiv-state'),
    install: () => ipcRenderer.invoke('aiv-install'),
    start: () => ipcRenderer.invoke('aiv-start'),
    fast: (on) => ipcRenderer.invoke('aiv-fast', on),
    remove: () => ipcRenderer.invoke('aiv-remove'),
    clone: (o) => ipcRenderer.invoke('aiv-clone', o),
    unclone: (name) => ipcRenderer.invoke('aiv-unclone', name),
    onState: (cb) => ipcRenderer.on('aiv-state', (e, s) => cb(s))
  },
  ocrNat: (tok) => ipcRenderer.invoke('ocr-nat', String(tok || '')),
  ocrNatSay: (ok, why) => ipcRenderer.send('ocr-nat-say', !!ok, String(why || '')),
  onOcrNatGone: (cb) => ipcRenderer.on('ocr-nat-gone', (e, i) => cb(i)),
  update: () => ipcRenderer.invoke('update'),
  updateNotes: (from, to) => ipcRenderer.invoke('update-notes', from, to),
  version: () => ipcRenderer.invoke('app-version'),
  getJson: (u) => ipcRenderer.invoke('get-json', u),
  netReq: (u, o) => ipcRenderer.invoke('net-req', u, o),
  hotkeys: () => ipcRenderer.invoke('hotkeys-get'),
  setHotkeys: (k) => ipcRenderer.invoke('hotkeys-set', k),
  pauseHotkeys: (on) => ipcRenderer.invoke('hotkeys-pause', on),
  sonyRp: () => ipcRenderer.invoke('sony-rp'),
  openSonyRp: () => ipcRenderer.invoke('sony-rp-open'),
  openUrl: (u) => ipcRenderer.invoke('open-url', u),
  overlayReset: () => ipcRenderer.invoke('overlay-reset'),
  overlaySize: (pct, h, hgt) => ipcRenderer.invoke('overlay-size', pct, h, hgt),
  /* 20/12/2026: press a key on TV LG / Samsung over the home network (pc/tvkey.js) */
  tvKey: (a) => ipcRenderer.invoke('tv-key', a),
  onTvKeyAsk: (cb) => ipcRenderer.on('tv-key-ask', (e, k) => cb(k)),
  samsung: {
    state: () => ipcRenderer.invoke('tz-state'),
    find: () => ipcRenderer.invoke('tz-find'),
    info: (ip) => ipcRenderer.invoke('tz-info', ip),
    install: (ip, profile, code) => ipcRenderer.invoke('tz-install', ip, profile, code),
    launch: () => ipcRenderer.invoke('tz-launch'),
    onProgress: (cb) => ipcRenderer.on('tz-progress', (e, t) => cb(t))
  },
  /* 30/12/2026: a photograph of the TV from a phone on the same Wi-Fi (pc/mau.js) */
  mau: {
    open: () => ipcRenderer.invoke('mau-open'),
    close: () => ipcRenderer.invoke('mau-close'),
    say: (id, o) => ipcRenderer.invoke('mau-say', id, o),
    onPic: (cb) => ipcRenderer.on('mau-pic', (e, id, b) => cb(id, b))
  },
  lg: {
    find: () => ipcRenderer.invoke('lg-find'),
    state: () => ipcRenderer.invoke('lg-state'),
    tvAddr: (code) => ipcRenderer.invoke('lg-tvaddr', code),
    install: (ip, pass, code) => ipcRenderer.invoke('lg-install', ip, pass, code),
    launch: (code, opt) => ipcRenderer.invoke('lg-launch', code, opt),
    noiSeen: (code, bye) => ipcRenderer.invoke('lg-noi-seen', code, bye),
    way: (w) => ipcRenderer.invoke('lg-way', w),
    auto: (on) => ipcRenderer.invoke('lg-auto', on),
    push: (code, msg) => ipcRenderer.invoke('lg-push', code, msg),
    seen: (code) => ipcRenderer.invoke('lg-seen', code),
    codes: () => ipcRenderer.invoke('lg-codes'),
    ver: (code) => ipcRenderer.invoke('lg-ver', code),
    update: (code) => ipcRenderer.invoke('lg-update', code),
    addr: () => ipcRenderer.invoke('lg-addr'),
    castWatch: () => ipcRenderer.invoke('cast-watch'),
    castFrame: (ab) => ipcRenderer.send('cast-frame', ab),
    castCode: (code) => ipcRenderer.invoke('cast-code', code),
    onProgress: (cb) => ipcRenderer.on('lg-progress', (e, t) => cb(t))
  },
  ps: {
    raw: tzRaw,
    state: () => ipcRenderer.invoke('ps-state'),
    login: () => ipcRenderer.invoke('ps-login'),
    loginUrl: (u) => ipcRenderer.invoke('ps-login-url', u),
    loginBrowser: () => ipcRenderer.invoke('ps-login-browser'),
    loginCancel: () => ipcRenderer.invoke('ps-login-cancel'),
    logout: () => ipcRenderer.invoke('ps-logout'),
    discover: (ip) => ipcRenderer.invoke('ps-discover', ip),
    regist: (host, pin) => ipcRenderer.invoke('ps-regist', host, pin),
    forget: (id) => ipcRenderer.invoke('ps-forget', id),
    wake: (id) => ipcRenderer.invoke('ps-wake', id),
    connect: (id, o) => ipcRenderer.invoke('ps-connect', id, o),
    remoteList: () => ipcRenderer.invoke('ps-remote-list'),
    fwCheck: () => ipcRenderer.invoke('ps-fw-check'),
    fwFix: () => ipcRenderer.invoke('ps-fw-fix'),
    input: (line) => ipcRenderer.send('ps-input', line),
    stop: (sleep) => ipcRenderer.send('ps-stop', sleep),
    lag: () => ipcRenderer.invoke('ps-lag'),
    videoPort: (tok) => ipcRenderer.send('ps-vport', String(tok || '')),
    onVideo: (cb) => ipcRenderer.on('ps-v', (e, d) => cb(d)),
    onAudioHeader: (cb) => ipcRenderer.on('ps-ah', (e, d) => cb(d)),
    onAudio: (cb) => ipcRenderer.on('ps-a', (e, d) => cb(d)),
    onEvent: (cb) => ipcRenderer.on('ps-ev', (e, d) => cb(d))
  }
};
/* Mac: the PS5 is played in Sony's PS Remote Play app (Hóng Sub reads its window); the built-in player and the
   downloadable AI voices are Windows only. The Mac asks once for the screen-recording permission. */
api.platform = process.platform;
api.tzraw = tzRaw;   /* kept on the Mac too, where the PS5 part is left out */
if (process.platform === 'darwin') {
  delete api.ps; delete api.aiv;
  api.mac = {
    screen: () => ipcRenderer.invoke('mac-screen'),
    openScreen: () => ipcRenderer.send('mac-screen-open'),
    check: () => ipcRenderer.invoke('mac-capture-check'),
    fix: () => ipcRenderer.invoke('mac-screen-fix'),
    relaunch: () => ipcRenderer.send('mac-relaunch'),
    openVoices: () => ipcRenderer.send('voice-settings')
  };
}
contextBridge.exposeInMainWorld('hsDesktop', api);
