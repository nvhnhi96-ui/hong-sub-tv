"""Hóng Sub: fill the kho lồng tiếng chung (shared voice store) for one game. Runs in GitHub Actions (voicekho.yml).

  1. download the game's kho dịch chung (the same compressed files the apps download) and keep the shop's own lines
     (locked, kind 's' = subtitles), in story order, each Vietnamese line once;
  2. ask the voice store who says each line (J Jason, L Lucia, M/F another man/woman, U unknown), 60 lines at a time
     with the lines around them;
  3. every line is voiced now with a free VieNeu voice and uploaded (owner 09/12/2026: all free voices):
     Jason Đức Trí, Lucia Trúc Ly (the scene demo of 08/12), other men / women a few voices taking turns.

  python build.py "<game key>" <start> <count> <part> <parts>
  part/parts: this job does every parts-th window starting at part (several jobs share a game).
  python build.py --dump "<game key>" <file>   download the game's lines once; the jobs then read them from KHO_FILE.

16/12/2026 (owner: "ZeroTTS, chạy 1 ngày"): voice the store again with ZeroTTS (HS_ENGINE=zt, MIT, 8 voices; the owner
heard Jason = Gia Huy, Lucia = Bảo Trang in the demo of 16/12). The lines come from the kho worker (/gh/lines, GitHub token
of this branch only) since honggame.store closed the download on 9/12. TAG=hint: who says a line comes from the store's own
speaker hint and gender (no paid AI). BLOCK=1: each job takes one stretch of the story, so the story is voiced from its start."""
import signal
import sys, os, json, gzip, io, time, hashlib, subprocess, unicodedata, re, urllib.request, urllib.parse, tempfile

STORE = 'https://hongsub-voice.nvhnhi96.workers.dev'
KHO = 'https://honggame.store/wp-json/hgs-sub/v1/tm/file?game='
KHO_CF = 'https://hongsub-kho.nvhnhi96.workers.dev'
ENGINE = os.environ.get('HS_ENGINE', 'vieneu')
ZT = {'J': ['giahuy'], 'L': ['baotrang'], 'M': ['huuduc', 'tiendat', 'quangminh'], 'F': ['kimoanh', 'maichi', 'hamy'], 'U': ['quangminh']}
UA = {'User-Agent': 'HongSub-voicekho/1.0'}
ELEVEN = {}                                # main characters on ElevenLabs: off, all free (09/12/2026)
MAIN = {'J': 'Đức Trí', 'L': 'Trúc Ly'}    # free VieNeu voices of Jason and Lucia (scene demo 08/12/2026)

def norm(t): return re.sub(r'\s+', ' ', unicodedata.normalize('NFC', t or '')).strip()
def lhash(t): return hashlib.sha256(norm(t).encode('utf-8')).hexdigest()[:16]

_tok = {}
def token(aud='hongsub-voice'):
    if aud not in _tok or time.time() - _tok[aud][1] > 240:
        u = os.environ['ACTIONS_ID_TOKEN_REQUEST_URL'] + '&audience=' + aud
        r = urllib.request.Request(u, headers={'Authorization': 'bearer ' + os.environ['ACTIONS_ID_TOKEN_REQUEST_TOKEN']})
        _tok[aud] = (json.load(urllib.request.urlopen(r, timeout=30))['value'], time.time())
    return _tok[aud][0]

def post(path, data, ctype='application/json', extra=None, tries=4):
    body = data if isinstance(data, (bytes, bytearray)) else json.dumps(data, ensure_ascii=False).encode('utf-8')
    for k in range(tries):
        try:
            h = {'Authorization': 'Bearer ' + token(), 'Content-Type': ctype, **UA, **(extra or {})}
            return json.load(urllib.request.urlopen(urllib.request.Request(STORE + path, data=body, headers=h, method='POST'), timeout=120))
        except Exception as e:
            if k == tries - 1: raise
            print('  retry', path.split('?')[0], str(e)[:120]); time.sleep(3 + 5 * k)

def get(u, timeout=120, tries=6):
    for k in range(tries):
        try: return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=timeout).read()
        except Exception as e:
            if k == tries - 1: raise
            print('  retry download', str(e)[:100]); time.sleep(5 + 10 * k)

def kho_lines(game):
    if os.environ.get('KHO_FILE'):
        return json.load(open(os.environ['KHO_FILE'], encoding='utf-8'))
    if os.environ.get('KHO_GH'):    # the kho worker, GitHub token of branch kho-long-tieng (16/12/2026)
        seen, out, after = set(), [], 0
        raw = {'rows': 0, 'who': 0, 'gd': 0, 'who_no_gd': 0}
        while True:
            u = KHO_CF + '/gh/lines?n=10000&after=%d&game=%s' % (after, urllib.parse.quote(game))
            for k in range(6):
                try:
                    b = json.load(urllib.request.urlopen(urllib.request.Request(u, headers={'Authorization': 'Bearer ' + token('hongsub-kho'), **UA}), timeout=120)); break
                except Exception as e:
                    if k == 5: raise
                    print('  retry lines', str(e)[:100]); time.sleep(5 + 10 * k)
            for _id, en, vi, who, gd in b['r']:
                raw['rows'] += 1; raw['who'] += bool(who); raw['gd'] += bool(gd); raw['who_no_gd'] += bool(who) and not gd
                vi = norm(vi)
                if len(vi) < 2 or vi in seen: continue
                seen.add(vi); out.append({'en': norm(en), 'vi': vi, 'who': who or '', 'gd': gd or ''})
            after = b['last']
            if not b['more']: break
        print('kho rows before merging same Vietnamese:', json.dumps(raw))
        if os.environ.get('KHO_TL'):   # 28/12/2026: also each dialogue line's own wording (table tl), the ones l has not
            after, nt, tlx = 0, 0, {}
            while True:
                u = KHO_CF + '/gh/lines?tl=1&n=10000&after=%d&game=%s' % (after, urllib.parse.quote(game))
                for k in range(6):
                    try:
                        b = json.load(urllib.request.urlopen(urllib.request.Request(u, headers={'Authorization': 'Bearer ' + token('hongsub-kho'), **UA}), timeout=120)); break
                    except Exception as e:
                        if k == 5: raise
                        print('  retry tl', str(e)[:100]); time.sleep(5 + 10 * k)
                for _o, en, vi, who, gd in b['r']:
                    vi = norm(vi)
                    if len(vi) < 2: continue
                    if vi in tlx: tlx[vi]['o'].append(_o); continue      # every line (ord) that says this wording
                    if vi in seen: continue
                    seen.add(vi); tlx[vi] = {'en': norm(en), 'vi': vi, 'who': who or '', 'gd': gd or '', 'tl': 1, 'o': [_o]}; out.append(tlx[vi]); nt += 1
                after = b['last']
                if not b['more']: break
            print('tl wordings l does not have:', nt)
        return out
    m = json.loads(get(KHO + urllib.parse.quote(game)))
    rows = []
    for p in m.get('parts', []):
        raw = get(p['u'], 300)
        try: raw = gzip.decompress(raw)
        except OSError: pass
        rows += json.loads(raw.decode('utf-8'))
    seen, out = set(), []
    for r in rows:   # [kind, en, vi, who, gd, std, locked]
        if r[0] != 's' or not r[6]: continue
        vi = norm(r[2])
        if len(vi) < 2 or vi in seen: continue
        seen.add(vi); out.append({'en': norm(r[1]), 'vi': vi, 'who': r[3] or '', 'gd': r[4] or ''})
    return out

def hint(x):
    w = (x.get('who') or '').lower()
    if re.search(r'\bjason\b', w): return 'J'
    if re.search(r'\blucia\b', w): return 'L'
    g = (x.get('gd') or '').strip().lower()      # the kho writes nam / nu / nam/nu (19/12/2026); older files male / female
    if g in ('male', 'nam', 'm'): return 'M'
    if g in ('female', 'nu', 'nữ', 'f'): return 'F'
    return 'U'

class ZTVoice:
    """ZeroTTS (zeroweight-ai/ZeroTTS, MIT) with the same calls build.py makes of VieNeu."""
    def __init__(self):
        from zerotts import ZeroTTS
        self.t = ZeroTTS.from_pretrained('zeroweight-ai/ZeroTTS', intra_op_num_threads=int(os.environ.get('ZT_THREADS', '4')))
        self.sample_rate = self.t.sample_rate
    def list_preset_voices(self):
        out = []
        for n in self.t.list_voices():
            v = self.t.load_voice(n); out.append((v.display_name, n))
        return out
    def get_preset_voice(self, n):
        v = self.t.load_voice(n); return {'gender': 'female' if 'nữ' in (v.gender or '') else 'male', 'region': '', 'description': ' '.join(v.tags)}
    def infer(self, text, voice=None):
        import numpy as np
        return np.asarray(self.t.synthesize(text, voice=voice), dtype=np.float32).reshape(-1)

def voice_of(x, L, cast, pool):
    """A named speaker (the kho's who) keeps one voice in the whole game; others take the window's voice (20/12/2026)."""
    w = (x.get('who') or '').strip().lower()
    if w and L in ('M', 'F') and pool.get(L):
        return pool[L][int(hashlib.sha256(w.encode('utf-8')).hexdigest()[:8], 16) % len(pool[L])]
    return cast[L]

class Slow(Exception): pass
def _alarm(*a): raise Slow('took over 90 s')
def hard_cut(p, n=160):
    """A piece with no comma near the middle can stay hundreds of characters long; cut it at spaces."""
    out = []
    while len(p) > n:
        c = p.rfind(' ', 0, n)
        if c < 40: c = n
        out.append(p[:c].strip()); p = p[c:].strip()
    if p: out.append(p)
    return out

def main():
    signal.signal(signal.SIGALRM, _alarm)
    if sys.argv[1] == '--dump':
        lines = kho_lines(sys.argv[2])
        if os.environ.get('WHO_ONLY') == '1':         # run.json "who_only": dialogue only, lines with a speaker (20/12/2026)
            lines = [x for x in lines if x['who']]; print('dialogue only (with a speaker):', len(lines))
        if len(lines) < 100: raise SystemExit('the store gave only %d lines (store closed?)' % len(lines))
        json.dump(lines, open(sys.argv[3], 'w', encoding='utf-8'), ensure_ascii=False)
        st = {'who': sum(1 for x in lines if x['who']), 'jason': sum(1 for x in lines if hint(x) == 'J'), 'lucia': sum(1 for x in lines if hint(x) == 'L'),
              'male': sum(1 for x in lines if hint(x) == 'M'), 'female': sum(1 for x in lines if hint(x) == 'F'), 'unknown': sum(1 for x in lines if hint(x) == 'U')}
        print('kho:', len(lines), 'lines saved', json.dumps(st))
        from collections import Counter
        print('gd values:', json.dumps(Counter(x['gd'] for x in lines).most_common(12), ensure_ascii=False))
        print('speakers:', len({x['who'] for x in lines if x['who']}), 'with M/F:', json.dumps(Counter(hint(x) for x in lines if x['who']), ensure_ascii=False))
        print('sample who:', json.dumps(sorted({x['who'] for x in lines[:3000] if x['who']})[:60], ensure_ascii=False)); return
    global SUB
    SUB = tuple(int(v) for v in os.environ['SUB'].split('/')) if os.environ.get('SUB') else None
    game, start, count, part, parts = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5])
    lines = kho_lines(game)
    print('kho:', len(lines), 'lines of the shop for', game)
    work = lines[start:start + count] if count > 0 else lines[start:]

    import numpy as np, soundfile as sf
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'voices'))
    from hs_voice import split_text
    if ENGINE == 'zt':
        tts = ZTVoice()
    else:
        from vieneu import Vieneu
        tts = Vieneu(backend='onnx', precision=os.environ.get('HS_VOICE_PREC', 'fp32'))
    sr = getattr(tts, 'sample_rate', 48000)
    pv = []
    for label, vid in tts.list_preset_voices():
        meta = tts.get_preset_voice(vid) if hasattr(tts, 'get_preset_voice') else {}
        pv.append((vid, meta.get('gender', ''), meta.get('region', ''), meta.get('description', '')))
    print('VieNeu voices:', [(v[0], v[1], v[2]) for v in pv])
    names = [v[0] for v in pv]
    # other characters: a few voices taking turns by stretch of story (60 lines), so a conversation keeps its voices
    # and the city does not sound like one man; the narrator-like voice for lines nobody can tell
    pool = {'M': [n for n in ('Thiện Minh', 'Hải Đăng', 'Quang Sơn', 'Thái Sơn', 'Minh Triết') if n in names] or [v[0] for v in pv if v[1] == 'male'],
            'F': [n for n in ('Mai Anh', 'Thùy Dung', 'Ngọc Huyền') if n in names] or [v[0] for v in pv if v[1] == 'female'],
            'U': [n for n in ('Minh Đức',) if n in names] or [v[0] for v in pv if v[1] == 'male']}
    for k, v in MAIN.items():
        pool[k] = [v] if v in names else pool['M' if k == 'J' else 'F']
    if ENGINE == 'zt':
        pool = {k: [n for n in v if n in names] or [names[0]] for k, v in ZT.items()}
    print('pool:', pool)

    W = 60
    nwin = (len(work) + W - 1) // W
    BLOCK = os.environ.get('BLOCK') == '1'
    SKIPW = set(json.load(open(os.environ['SKIPW_FILE'])).get('skipw', [])) if os.environ.get('SKIPW_FILE') else set()
    if SKIPW: print('skipping', len(SKIPW), 'windows done earlier')
    TAG = os.environ.get('TAG', 'ai')
    stats = {'J': 0, 'L': 0, 'M': 0, 'F': 0, 'U': 0, 'voiced': 0, 'secs': 0.0}
    t0 = time.time()
    for wi, w0 in enumerate(range(0, len(work), W)):
        if BLOCK:
            if wi * parts // nwin != part: continue
        elif wi % parts != part: continue
        if SUB and ((wi if BLOCK else wi // parts) % SUB[1]) != SUB[0]: continue   # a re-run split into smaller jobs (SUB="i/k")
        if wi in SKIPW: continue                                 # done by an earlier run that was stopped (17/12/2026)
        win = work[w0:w0 + W]
        ctx0 = max(0, start + w0 - 8)            # a few lines before, so the first lines of the window have context
        before = lines[ctx0:start + w0]
        send = [{'i': i, 'en': x['en'], 'who': x['who']} for i, x in enumerate(before + win)]
        if TAG == 'hint': lab = {str(i): hint(x) for i, x in enumerate(before + win)}
        else:
            try: lab = post('/tag', {'lines': send}).get('labels', {})
            except Exception as e: print('  tag failed:', e); lab = {}
        prem = []
        cast = {k: v[(start // W + w0 // W) % len(v)] for k, v in pool.items()}
        for j, x in enumerate(win):
            L = lab.get(str(len(before) + j), 'U')
            if L == 'U' and hint(x) in ('M', 'F'): L = hint(x)
            stats[L] += 1
            if L in ELEVEN:
                prem.append({'h': lhash(x['vi']), 't': x['vi'], 'v': ELEVEN[L][0], 'w': ELEVEN[L][1]}); continue
            if len(x['vi']) > 1500: print('  line too long, skipped:', len(x['vi']), 'chars'); continue
            parts_ = [q for p in split_text(x['vi']) for q in hard_cut(p)]; audio = []
            for p in parts_:
                try:
                    signal.alarm(90)                 # one piece that never ends must not take the machine down (20/12/2026)
                    audio.append(np.asarray(tts.infer(p, voice=voice_of(x, L, cast, pool)), dtype=np.float32)); audio.append(np.zeros(int(sr * 0.12), dtype=np.float32))
                except Exception as e: print('  voice failed:', str(e)[:120], '| line', w0 + j, len(x['vi']), 'chars'); audio = []; break
                finally: signal.alarm(0)
            if not audio: continue
            wav = np.concatenate(audio[:-1])
            with tempfile.TemporaryDirectory() as td:
                wp, mp = os.path.join(td, 'a.wav'), os.path.join(td, 'a.mp3')
                sf.write(wp, wav, sr, subtype='PCM_16')
                subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', wp, '-ac', '1', '-ar', '24000', '-b:a', '40k', mp], check=True)
                post('/put?game=' + urllib.parse.quote(game) + '&h=' + lhash(x['vi']), open(mp, 'rb').read(), 'audio/mpeg', {'x-who': L})
            stats['voiced'] += 1; stats['secs'] += len(wav) / sr
        if prem: post('/prem?game=' + urllib.parse.quote(game), prem)
        print('window', w0, 'done', json.dumps(stats), round(time.time() - t0), 's')
    post('/meta?game=' + urllib.parse.quote(game), {'n': len(lines)})
    print('DONE', json.dumps(stats))

if __name__ == '__main__':
    main()
