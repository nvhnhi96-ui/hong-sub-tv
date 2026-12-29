"""GTA VI, named characters, owner's rules of 27/12/2026 (chose "Bản cảm xúc" 14:35Z):
each named character has its own ZeroTTS voice (male/female by the Excel), reads the whole line (stage directions like
[cười] are not read: a laugh / sigh cue becomes a real laugh / sigh made by VieNeu v3 Turbo, Apache-2.0, in the
character's own voice), and the line's expression is applied (louder and harder when angry, breathy whisper, ...).
Every clip is checked by an independent recogniser (faster-whisper): a take that drops words is made again, and an
emotional take that is harder to understand than the plain one falls back to the plain one.

The repository is public: voicekho/named27.tsv.gz holds only line hashes + voice + expression; the text is read from
the kho by hash (GitHub token of this branch). Nothing with the translation leaves a job unencrypted.

  python build27.py check                 how many of the named lines the kho has now (read only)
  python build27.py backup P N            old clips of part P of N -> encrypted asset of the draft release REL_ID
  python build27.py voice P N             voice part P of N; DRY=1: nothing uploaded, a sample + numbers, encrypted
"""
import os, re, sys, json, gzip, time, random, tarfile, io, subprocess, tempfile, signal, urllib.request, urllib.parse
from collections import Counter
D = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, D); sys.path.insert(0, os.path.join(D, '..', 'voices'))
import build
GAME = 'grand theft auto vi'
PUB = os.path.join(D, 'nghe27.pub.pem')

def spec():
    if os.environ.get('SPEC', '').startswith('tlord'): return tl_spec()
    out = []
    for l in gzip.open(os.path.join(D, os.environ.get('SPEC', 'named27.tsv.gz')), 'rt'):
        h, v, e, n = l.rstrip('\n').split('\t')
        # vai27.tsv.gz (28/12/2026, "đọc đúng theo vai đã phân"): the 4th column lists the role keys' hashes the clip is put under
        out.append((h, v, e, n.split(',')) if re.match(r'^[0-9a-f]{16}', n) else (h, v, e, int(n)))
    return out

def post_meta(n):
    """the store's line count, then the list of lines with a clip per role (hashes only) under the hash of '#vai|' + the
    store's new time (/g 'at'): the apps find it there, so a new list is never an old cached one"""
    t = time.time() * 1000
    build.post('/meta?game=' + urllib.parse.quote(GAME), {'n': n})
    f = os.path.join(D, 'vai27idx.json.gz')
    if not os.path.exists(f) or not os.environ.get('SPEC', '').startswith('vai'): return   # only the roles run puts the list
    for k in range(24):                                      # /g is cached up to 5 minutes
        at = json.loads(build.get(build.STORE + '/g?game=' + urllib.parse.quote(GAME) + '&t=%d' % time.time())).get('at') or 0
        if at >= t - 60000: break
        time.sleep(30)
    else: print('  roles list: the store time did not change'); return
    h = build.lhash('#vai|%d' % at)
    build.post('/put?game=' + urllib.parse.quote(GAME) + '&h=' + h, gzip.open(f).read(), 'application/json')
    print('  roles list put at', h, 'for', at)

TLH = set()   # 28/12/2026: hashes of the wordings only tl has (KHO_TL=1); TL_ONLY=1 voices just those
TLO = {}      # and the lines (ord) that say each of them
_K = None
def kho():
    global _K
    if _K is not None: return _K
    K = {}
    for x in build.kho_lines(GAME):
        h = build.lhash(x['vi'])
        if h not in K:
            K[h] = x['vi']
            if x.get('tl'): TLH.add(h); TLO[h] = list(x.get('o') or [])
    _K = K
    return K

def tl_spec():
    """28/12/2026: the wordings only tl has, voiced by the role each line has in the owner's 27/12 table (same ord = STT):
    tlord27.bin.gz = per ord one byte voice, one byte expression (no text; named roles by the casting table, guessed
    lines one voice). A wording said by several lines gets the voice and expression most of them have.
    The wordings named27.tsv.gz already has were voiced by the named run."""
    f = gzip.open(os.path.join(D, os.environ['SPEC']), 'rb'); hd = json.loads(f.readline()); m = f.read()
    done = {l.split('\t', 1)[0] for l in gzip.open(os.path.join(D, 'named27.tsv.gz'), 'rt')}
    kho(); out = []
    for h in sorted(TLH):
        if h in done: continue
        c = Counter((hd['v'][m[2 * (o - 1)]], hd['e'][m[2 * (o - 1) + 1]]) for o in TLO.get(h, []) if 1 <= o <= hd['n'])
        if not c: continue
        (v, e), _ = c.most_common(1)[0]
        out.append((h, v, e, sum(c.values())))
    print('TL SPEC wordings', len(out), 'lines', sum(x[3] for x in out), 'skipped (named run did them)', len(TLH & done))
    return out

def pick(S, K):
    return [s for s in S if s[0] in K and (s[0] in TLH or os.environ.get('TL_ONLY') != '1')]

def encrypt(files, outdir, tag):
    os.makedirs(outdir, exist_ok=True); k = os.urandom(32).hex()
    for f in files:
        subprocess.run(['openssl', 'enc', '-aes-256-cbc', '-pbkdf2', '-salt', '-pass', 'pass:' + k, '-in', f,
                        '-out', os.path.join(outdir, os.path.basename(f) + '.enc')], check=True)
    subprocess.run(['openssl', 'pkeyutl', '-encrypt', '-pubin', '-inkey', PUB, '-out', os.path.join(outdir, tag + '.key.enc')], input=k.encode(), check=True)

def part_of(items, P, N): return [x for i, x in enumerate(items) if i * N // len(items) == P]

# ---------------------------------------------------------------- check (read only)
def check():
    S, K = spec(), kho()
    have = [s for s in S if s[0] in K]
    print('CHECK named unique', len(S), 'rows', sum(s[3] for s in S))
    print('CHECK in kho now unique', len(have), 'rows', sum(s[3] for s in have))
    print('CHECK not in kho unique', len(S) - len(have), 'rows', sum(s[3] for s in S) - sum(s[3] for s in have))
    print('CHECK kho lines total', len(K))

# ---------------------------------------------------------------- backup of the clips that will be replaced
def backup(P, N):
    S = spec(); nc = set(gzip.open(os.path.join(D, 'noclip27.txt.gz'), 'rt').read().split())
    hs = [s[0] for s in part_of(S, P, N) if s[0] not in nc]      # lines with no clip are not asked (a missing clip may cost)
    buf = io.BytesIO(); tf = tarfile.open(fileobj=buf, mode='w'); got = miss = 0; t0 = time.time()
    from concurrent.futures import ThreadPoolExecutor
    def one(h):
        for k in range(4):
            try:
                return h, urllib.request.urlopen(urllib.request.Request(build.STORE + '/a/' + urllib.parse.quote(GAME) + '/' + h, headers=build.UA), timeout=60).read()
            except urllib.error.HTTPError as e:
                if e.code == 404: return h, None
            except Exception: pass
            time.sleep(2 + 3 * k)
        return h, b''
    with ThreadPoolExecutor(8) as ex:
        for h, b in ex.map(one, hs):
            if b:
                ti = tarfile.TarInfo(h + '.mp3'); ti.size = len(b); tf.addfile(ti, io.BytesIO(b)); got += 1
            else: miss += 1
    tf.close(); open('/tmp/giong-cu-%02d.tar' % P, 'wb').write(buf.getvalue())
    print('BACKUP part', P, 'asked', len(hs), 'saved', got, 'missing', miss, 'MB %.1f' % (len(buf.getvalue()) / 1e6), 's', round(time.time() - t0))
    encrypt(['/tmp/giong-cu-%02d.tar' % P], 'enc', 'giong-cu-%02d' % P)

# ---------------------------------------------------------------- voicing
SR = None
def ff(w, filt):
    import soundfile as sf
    with tempfile.TemporaryDirectory() as td:
        a, b = td + '/a.wav', td + '/b.wav'; sf.write(a, w, SR)
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', a, '-af', filt, b], check=True)
        return sf.read(b, dtype='float32')[0].reshape(-1)
def pt(st, tempo):
    f = 2 ** (st / 12.0); return 'asetrate=%d,aresample=%d,atempo=%.4f' % (int(SR * f), SR, tempo / f)
WHISPER = "afftfilt=real='hypot(re,im)*cos((random(0)*2-1)*2*3.14)':imag='hypot(re,im)*sin((random(1)*2-1)*2*3.14)':win_size=512:overlap=0.75,highpass=f=300,volume=0.9"
LOUD = ',acompressor=threshold=-20dB:ratio=6:makeup=6,volume=1.6,alimiter=limit=0.95'
FX = {   # the "Bản cảm xúc" the owner chose (test of 27/12), per expression of the Excel
    'calm': None,
    'strong': lambda: pt(0.5, 1.06) + ',acompressor=threshold=-20dB:ratio=4:makeup=4,volume=1.25,alimiter=limit=0.95',
    'angry': lambda: pt(1.5, 1.12) + LOUD,
    'excited': lambda: pt(1.5, 1.08) + ',volume=1.25,alimiter=limit=0.95',
    'slow': lambda: pt(-1.0, 0.9) + ',volume=0.9',
    'sad': lambda: pt(-1.5, 0.85) + ',lowpass=f=5000,volume=0.75',
    'sigh': lambda: pt(-1.0, 0.9) + ',volume=0.85',
    'pain': lambda: pt(-0.5, 0.92) + ',vibrato=f=6:d=0.2,volume=0.9',
    'scared': lambda: pt(2.0, 1.15) + ',vibrato=f=7:d=0.25,volume=1.2',
    'worried': lambda: pt(1.0, 1.06) + ',vibrato=f=6:d=0.12',
    'laugh': lambda: pt(1.0, 1.05),
    'whisper': lambda: pt(0, 0.95) + ',' + WHISPER}
CUE_SOUND = [(re.compile(r'cười|khúc khích'), 'laugh'), (re.compile(r'thở dài|thở ra'), 'sigh')]
CUE_WHISPER = re.compile(r'thì thầm|lẩm bẩm|nói thầm|thầm thì')
def cue_kind(c):
    c = c.lower()
    for rx, k in CUE_SOUND:
        if rx.search(c): return k
    return None

class Voices:
    def __init__(self):
        global SR
        import numpy as np
        from zerotts import ZeroTTS
        self.np = np
        self.zt = ZeroTTS.from_pretrained('zeroweight-ai/ZeroTTS', intra_op_num_threads=4); SR = self.zt.sample_rate
        SEED = 'Hôm nay trời đẹp, mình đi dạo một vòng quanh thành phố rồi ghé quán cà phê quen, ngồi nói chuyện với mấy người bạn cũ cho tới chiều.'
        import soundfile as sf
        for name, (base, st) in {'huuduc_tram': ('huuduc', -3.0), 'tiendat_tre': ('tiendat', 2.0), 'maichi_tram': ('maichi', -2.0)}.items():
            w = ff(self.raw(SEED, base, 1), pt(st, 1.0)); p = '/tmp/%s.wav' % name; sf.write(p, w, SR)
            self.zt.clone_voice(p, name=name, tags=['tạo từ ' + base])
        self.vn = None; self.snd = {}
        from hs_voice import split_text
        self.split = split_text
    def raw(self, text, voice, seed):
        try: w = self.zt.synthesize(text, voice=voice, seed=seed)
        except TypeError: w = self.zt.synthesize(text, voice=voice)
        return self.np.asarray(w, dtype=self.np.float32).reshape(-1)
    def say(self, text, voice, seed):
        np = self.np; out = []
        for p in [q for p in self.split(text) for q in build.hard_cut(p)]:
            signal.alarm(90)
            try: out += [self.raw(p, voice, seed), np.zeros(int(SR * 0.1), np.float32)]
            finally: signal.alarm(0)
        return np.concatenate(out[:-1]) if out else np.zeros(0, np.float32)
    def sound(self, kind, voice):
        """a laugh or a sigh in the character's own voice (VieNeu v3 Turbo cue, reference = a ZeroTTS read); 3 takes kept"""
        key = (kind, voice)
        if key not in self.snd:
            np = self.np
            if self.vn is None:
                from vieneu import Vieneu
                self.vn = Vieneu(); self.vsr = getattr(self.vn, 'sample_rate', 48000)
            import soundfile as sf
            ref = '/tmp/ref_%s.wav' % voice
            if not os.path.exists(ref): sf.write(ref, self.raw('Hôm nay trời đẹp, mình đi dạo một vòng rồi ghé quán quen ngồi nói chuyện với bạn bè.', voice, 1), SR)
            takes = []
            for _ in range(3):
                w = np.asarray(self.vn.infer('[cười]' if kind == 'laugh' else '[thở dài]', ref_audio=ref), dtype=np.float32).reshape(-1)
                with tempfile.TemporaryDirectory() as td:
                    sf.write(td + '/a.wav', w, self.vsr)
                    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', td + '/a.wav', '-ar', str(SR), '-ac', '1', td + '/b.wav'], check=True)
                    takes.append(sf.read(td + '/b.wav', dtype='float32')[0].reshape(-1))
            self.snd[key] = takes
        return random.choice(self.snd[key])

ASR = None
def words(s):
    import unicodedata
    s = unicodedata.normalize('NFC', s.lower()); s = re.sub(r'[^\w\s]', ' ', s); return s.split()
def wer(ref, hyp):
    r, h = words(ref), words(hyp); d = list(range(len(h) + 1))
    for i in range(1, len(r) + 1):
        prev, d[0] = d[0], i
        for j in range(1, len(h) + 1):
            cur = d[j]; d[j] = min(d[j] + 1, d[j - 1] + 1, prev + (r[i - 1] != h[j - 1])); prev = cur
    return d[len(h)] / max(len(r), 1)
def heard(w):
    import soundfile as sf
    global ASR
    if ASR is None:
        from faster_whisper import WhisperModel
        ASR = WhisperModel(os.environ.get('ASR_MODEL', 'small'), device='cpu', compute_type='int8', cpu_threads=4)
    p = '/tmp/h.wav'; sf.write(p, w, SR)
    seg, _ = ASR.transcribe(p, language='vi', beam_size=1, vad_filter=False); return ' '.join(s.text for s in seg)

# 29/12/2026 (owner: "làm đi"): a language label the translation keeps ("Tiếng Ý:", "Ngôn ngữ lạ:") is not read aloud
_LAB = re.compile(r'(^|(?<=[\s\-.!?\u2026"\u201c]))(Ngôn ngữ (?:lạ|không rõ)|Tiếng lạ|Tiếng (\w+(?: \w+){0,2}))\s*:\s*')
def _lab(m):
    if m.group(3) is not None and not all(w[0].isupper() for w in m.group(3).split()): return m.group(0)
    return m.group(1)
def strip_labels(s): return _LAB.sub(_lab, s)

BAD, WORSE = 0.34, 0.15     # a take that drops a third of the words is made again; emotional take may be 15 points worse
def make(V, vi, voice, emo, s0=0):
    """-> (wav, info) or (None, reason); s0 moves the takes' seeds (a remake is not the same take again)"""
    np = V.np; toks = [t if t.startswith('[') else strip_labels(t) for t in re.split(r'(\[[^\]]*\])', vi)]
    toks = [t for t in toks if t.strip()]
    cues = [t[1:-1] for t in toks if t.startswith('[')]
    if any(CUE_WHISPER.search(c.lower()) for c in cues): emo = 'whisper'
    speech = ' '.join(t for t in toks if not t.startswith('[')).strip()
    speech = re.sub(r'\s+', ' ', speech)
    has_words = len(words(speech)) > 0
    snd = [cue_kind(c) for c in cues]
    if not has_words:
        k = next((s for s in snd if s), None)
        if not k: return None, 'cue only'
        return V.sound(k, voice), {'emo': 'sound', 'wa': 0, 'wb': 0, 'redo': 0, 'used': 'B'}
    # plain take, checked
    info = {'emo': emo, 'redo': 0}
    A = V.say(speech, voice, 1 + s0); ha = heard(A); wa = wer(speech, ha)
    if wa > BAD:
        A2 = V.say(speech, voice, 7 + s0); wa2 = wer(speech, heard(A2)); info['redo'] += 1
        if wa2 < wa: A, wa = A2, wa2
    info['wa'] = wa
    f = FX.get(emo)
    if f is None:
        B, wb = A, wa
    else:
        B = ff(A, f()); wb = wer(speech, heard(B)) if emo in ('whisper', 'sad', 'scared', 'pain', 'angry') else wa
        if wb > wa + WORSE:
            A3 = V.say(speech, voice, 13 + s0); B3 = ff(A3, f()); wb3 = wer(speech, heard(B3)); info['redo'] += 1
            if wb3 < wb: B, wb = B3, wb3
    info['wb'] = wb
    use_b = wb <= wa + WORSE
    body = B if use_b else A; info['used'] = 'B' if use_b else 'A'
    # laugh / sigh cues: the sound where the cue stands (before the words when it opens the line)
    out = []; first = True
    for t in toks:
        if t.startswith('['):
            k = cue_kind(t[1:-1])
            if k: out += [V.sound(k, voice), np.zeros(int(SR * 0.12), np.float32)]
        elif first:
            out.append(body); first = False
    if first: out.append(body)
    return np.concatenate(out), info

def voice(P, N):
    import numpy as np, soundfile as sf
    signal.signal(signal.SIGALRM, lambda *a: (_ for _ in ()).throw(TimeoutError('piece over 90 s')))
    DRY = os.environ.get('DRY') == '1'
    S, K = spec(), kho()
    mine = [s for s in part_of(pick(S, K), P, N)]
    if DRY:
        random.seed(5); mine = random.sample(mine, min(int(os.environ.get('DRY_N', '120')), len(mine)))
        # make sure the trial has every expression the run will meet
        have = {s[2] for s in mine}
        for s in S:
            if s[0] in K and s[2] not in have: mine.append(s); have.add(s[2])
    print('VOICE part', P, 'of', N, 'lines', len(mine), 'dry' if DRY else 'LIVE')
    V = Voices()
    st = Counter(); t0 = time.time(); per = []; sample = []; lines = []
    for i, (h, v, e, n) in enumerate(mine):
        puts = n if isinstance(n, list) else [h]
        t1 = time.time()
        try: w, info = make(V, K[h], v, e)
        except Exception as ex: print('  failed', h, str(ex)[:100]); st['failed'] += 1; continue
        if w is None: st[info] += 1; continue
        st['voiced'] += 1; st['used_' + info['used']] += 1; st['redo'] += info['redo']; st['emo_' + info['emo']] += 1
        st['audio_s'] += len(w) / SR; per.append((time.time() - t1, info['wa'], info['wb'], info['used'], e))
        if not DRY:
            with tempfile.TemporaryDirectory() as td:
                sf.write(td + '/a.wav', w, SR, subtype='PCM_16')
                subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', td + '/a.wav', '-ac', '1', '-ar', '24000', '-b:a', '40k', td + '/a.mp3'], check=True)
                for ph in puts: build.post('/put?game=' + urllib.parse.quote(GAME) + '&h=' + ph, open(td + '/a.mp3', 'rb').read(), 'audio/mpeg', {'x-who': v})
        elif len(sample) < 60 and (e != 'calm' or len(sample) < 12):
            sample += [w, np.zeros(int(SR * 0.8), np.float32)]
            lines.append('%d. [%s, %s, dùng %s, máy nghe sai %.0f%%] %s' % (len(lines) + 1, v, e, 'bản cảm xúc' if info['used'] == 'B' else 'bản thường', 100 * min(info['wa'], info['wb']), K[h]))
        if i % 200 == 0: print('  at', i, json.dumps(st), round(time.time() - t0), 's')
    secs = [p[0] for p in per]
    print('DONE', json.dumps(st), 'sec per line %.2f' % (sum(secs) / max(len(secs), 1)),
          'final misheard avg %.1f%%' % (100 * sum(min(p[1], p[2]) if p[3] == 'B' else p[1] for p in per) / max(len(per), 1)),
          'plain misheard avg %.1f%%' % (100 * sum(p[1] for p in per) / max(len(per), 1)))
    by = Counter(p[4] for p in per)
    for e in by: print('EMO', e, by[e], 'sec %.2f' % (sum(p[0] for p in per if p[4] == e) / by[e]), 'used B', sum(1 for p in per if p[4] == e and p[3] == 'B'))
    if not DRY: post_meta(len(K))
    else:
        sf.write('/tmp/n.wav', np.concatenate(sample), SR)
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', '/tmp/n.wav', '-ac', '1', '-b:a', '96k', '/tmp/n.mp3'], check=True)
        open('/tmp/n.txt', 'w').write('\n'.join(lines) + '\n')
        encrypt(['/tmp/n.mp3', '/tmp/n.txt'], 'enc', 'key')

def verify(P, N):
    """after a live part: read back every clip of the part from the voice store and check it by ear (recogniser)"""
    global SR
    import numpy as np, soundfile as sf
    SR = 24000
    S, K = spec(), kho()
    mine = part_of(pick(S, K), P, N)
    st = Counter(); ws = []
    for h, v, e, n in mine:
        try: b = urllib.request.urlopen(urllib.request.Request(build.STORE + '/a/' + urllib.parse.quote(GAME) + '/' + (n[0] if isinstance(n, list) else h) + '?v=' + str(int(time.time())), headers=build.UA), timeout=60).read()
        except Exception: st['no clip'] += 1; continue
        with tempfile.TemporaryDirectory() as td:
            open(td + '/a.mp3', 'wb').write(b)
            subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', td + '/a.mp3', '-ar', str(SR), '-ac', '1', td + '/a.wav'], check=True)
            w = sf.read(td + '/a.wav', dtype='float32')[0].reshape(-1)
        speech = re.sub(r'\s+', ' ', re.sub(r'\[[^\]]*\]', ' ', K[h])).strip()
        if not words(speech): st['cue only'] += 1; continue
        x = wer(speech, heard(w)); ws.append(x); st['checked'] += 1
        if x > BAD: st['over 34%'] += 1
        if x >= 0.99: st['nothing heard'] += 1
    print('VERIFY part', P, 'of', N, json.dumps(st), 'misheard avg %.1f%%' % (100 * sum(ws) / max(len(ws), 1)))

def diag(P, N):
    """read back a live part and write, encrypted, what the recogniser heard for each line (small and medium), with clip length"""
    global SR, ASR
    import numpy as np, soundfile as sf
    from faster_whisper import WhisperModel
    SR = 24000
    S, K = spec(), kho()
    mine = part_of(pick(S, K), P, N)
    out = []; clips = {}
    for h, v, e, n in mine:
        try: b = urllib.request.urlopen(urllib.request.Request(build.STORE + '/a/' + urllib.parse.quote(GAME) + '/' + (n[0] if isinstance(n, list) else h) + '?v=' + str(int(time.time())), headers=build.UA), timeout=60).read()
        except Exception as ex: out.append({'h': h, 'err': str(ex)[:80]}); continue
        with tempfile.TemporaryDirectory() as td:
            open(td + '/a.mp3', 'wb').write(b)
            subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', td + '/a.mp3', '-ar', str(SR), '-ac', '1', td + '/a.wav'], check=True)
            w = sf.read(td + '/a.wav', dtype='float32')[0].reshape(-1)
        clips[h] = w
        speech = re.sub(r'\s+', ' ', re.sub(r'\[[^\]]*\]', ' ', K[h])).strip()
        hs = heard(w)
        out.append({'h': h, 'v': v, 'e': e, 'text': K[h], 'sec': round(len(w) / SR, 2), 'words': len(words(speech)),
                    'peak': round(float(np.abs(w).max()), 3), 'rms': round(float(np.sqrt((w ** 2).mean())), 4),
                    'small': hs, 'wer_small': round(wer(speech, hs), 3)})
    ASR = WhisperModel('medium', device='cpu', compute_type='int8', cpu_threads=4)
    for o in out:
        if o.get('wer_small', 0) > BAD:
            speech = re.sub(r'\s+', ' ', re.sub(r'\[[^\]]*\]', ' ', o['text'])).strip()
            hm = heard(clips[o['h']]); o['medium'] = hm; o['wer_medium'] = round(wer(speech, hm), 3)
    bad = [o for o in out if o.get('wer_small', 0) > BAD]
    print('DIAG part', P, 'lines', len(out), 'over', len(bad), 'medium also over', sum(1 for o in bad if o['wer_medium'] > BAD),
          'medium avg on those %.1f%%' % (100 * sum(o['wer_medium'] for o in bad) / max(len(bad), 1)))
    with open('/tmp/diag.jsonl', 'w') as f:
        for o in out: f.write(json.dumps(o, ensure_ascii=False) + '\n')
    outs = ['/tmp/diag.jsonl']
    longb = [o['h'] for o in bad if o['words'] >= 4 and o['wer_medium'] > BAD][:25]
    shortb = [o['h'] for o in bad if o['words'] < 4][:15]
    for name, pk in (('bad_long', longb), ('bad_short', shortb)):
        if not pk: continue
        sf.write('/tmp/x.wav', np.concatenate([np.concatenate([clips[h], np.zeros(int(SR * 0.9), 'float32')]) for h in pk]), SR)
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', '/tmp/x.wav', '-b:a', '64k', '/tmp/' + name + '.mp3'], check=True)
        open('/tmp/' + name + '.txt', 'w').write(''.join(K[h] + '\n' for h in pk)); outs += ['/tmp/' + name + '.mp3', '/tmp/' + name + '.txt']
    encrypt(outs, 'enc', 'key')

def fix(P, N):
    """29/12/2026, owner "làm đi": voice again the lines of 4 words or more the recogniser hears wrong, and every line
    that read a language label aloud (the label is left out now; the kho text is not changed).
    Each clip is read back: lines with a label are always made again; any other line of 4+ words is heard by the
    small recogniser, and when that hears it wrong, by the medium one; when medium hears it wrong too, up to 3 new takes
    are made and the one medium hears best replaces the clip, only if it is heard better than the old one.
    FIX_DRY=1: nothing uploaded; an encrypted before/after sample. Prints counts only."""
    global SR
    import numpy as np, soundfile as sf
    from faster_whisper import WhisperModel
    signal.signal(signal.SIGALRM, lambda *a: (_ for _ in ()).throw(TimeoutError('piece over 90 s')))
    DRY = os.environ.get('FIX_DRY') == '1'
    S, K = spec(), kho()
    mine = part_of(pick(S, K), P, N)
    print('FIX part', P, 'of', N, 'lines', len(mine), 'dry' if DRY else 'LIVE')
    MED = None
    def med(w):
        nonlocal MED
        if MED is None: MED = WhisperModel('medium', device='cpu', compute_type='int8', cpu_threads=4)
        sf.write('/tmp/m.wav', w, SR); seg, _ = MED.transcribe('/tmp/m.wav', language='vi', beam_size=1, vad_filter=False)
        return ' '.join(x.text for x in seg)
    def get(k):
        b = urllib.request.urlopen(urllib.request.Request(build.STORE + '/a/' + urllib.parse.quote(GAME) + '/' + k + '?v=' + str(int(time.time())), headers=build.UA), timeout=60).read()
        with tempfile.TemporaryDirectory() as td:
            open(td + '/a.mp3', 'wb').write(b)
            subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', td + '/a.mp3', '-ar', str(SR), '-ac', '1', td + '/a.wav'], check=True)
            return sf.read(td + '/a.wav', dtype='float32')[0].reshape(-1)
    V = Voices()       # sets SR
    st = Counter(); t0 = time.time(); sample = []; lines = []
    for i, (h, v, e, n) in enumerate(mine):
        puts = n if isinstance(n, list) else [h]
        raw = re.sub(r'\s+', ' ', re.sub(r'\[[^\]]*\]', ' ', K[h])).strip()
        speech = re.sub(r'\s+', ' ', strip_labels(raw)).strip()
        lab = speech != raw
        if not words(speech): st['no words'] += 1; continue
        if not lab and len(words(speech)) < 4: st['short, left'] += 1; continue
        st['label' if lab else 'long checked'] += 1
        try: old = get(puts[0])
        except Exception: old = None; st['no clip'] += 1
        wo = 1.0
        if old is not None and not lab:
            if wer(speech, heard(old)) <= BAD: st['ok small'] += 1; continue
            wo = wer(speech, med(old))
            if wo <= BAD: st['ok medium'] += 1; continue
            st['suspect'] += 1
        best = None
        for k in range(3):
            try: w, info = make(V, K[h], v, e, s0=100 * (k + 1))
            except Exception as ex: print('  failed', h, str(ex)[:100]); st['failed'] += 1; continue
            if w is None: st[info] += 1; break
            x = wer(speech, med(w))
            if best is None or x < best[1]: best = (w, x)
            if x <= 0.1: break
        if best is None: continue
        if not lab and best[1] >= wo: st['kept old (new not better)'] += 1; continue
        st['replaced label' if lab else 'replaced'] += 1
        if best[1] > BAD: st['replaced, still heard wrong'] += 1
        if not DRY:
            with tempfile.TemporaryDirectory() as td:
                sf.write(td + '/a.wav', best[0], SR, subtype='PCM_16')
                subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', td + '/a.wav', '-ac', '1', '-ar', '24000', '-b:a', '40k', td + '/a.mp3'], check=True)
                for ph in puts: build.post('/put?game=' + urllib.parse.quote(GAME) + '&h=' + ph, open(td + '/a.mp3', 'rb').read(), 'audio/mpeg', {'x-who': v})
        if len(lines) < 30:
            gap = np.zeros(int(SR * 0.6), np.float32)
            sample += ([old, gap] if old is not None else []) + [best[0], np.zeros(int(SR * 1.2), np.float32)]
            lines.append('%d. [%s, %s, %s] cũ máy nghe sai %.0f%%, mới %.0f%%: %s' % (len(lines) + 1, v, e, 'có nhãn' if lab else 'nghi đọc sai', 100 * wo, 100 * best[1], K[h]))
        if i % 100 == 0: print('  at', i, json.dumps(st), round(time.time() - t0), 's')
    print('FIXDONE', json.dumps(st), round(time.time() - t0), 's')
    if sample and (DRY or P == 0):
        sf.write('/tmp/f.wav', np.concatenate(sample), SR)
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', '/tmp/f.wav', '-ac', '1', '-b:a', '64k', '/tmp/truoc_sau.mp3'], check=True)
        open('/tmp/truoc_sau.txt', 'w').write('Mỗi câu: bản cũ, rồi bản mới (bản không nhãn thì chỉ có bản mới nếu cũ bị thiếu)\n' + '\n'.join(lines) + '\n')
        encrypt(['/tmp/truoc_sau.mp3', '/tmp/truoc_sau.txt'], 'enc', 'key')

def dump():
    """every row the kho worker gives now (id, en, vi, who, gd), gzip, encrypted: for checking against the owner's Excel"""
    rows, after, pages = [], 0, 0
    while True:
        u = build.KHO_CF + '/gh/lines?n=10000&after=%d&game=%s' % (after, urllib.parse.quote(GAME))
        for k in range(6):
            try:
                b = json.load(urllib.request.urlopen(urllib.request.Request(u, headers={'Authorization': 'Bearer ' + build.token('hongsub-kho'), **build.UA}), timeout=120)); break
            except Exception as e:
                if k == 5: raise
                time.sleep(5 + 10 * k)
        rows += b['r']; pages += 1; after = b['last']
        if not b['more']: break
    meta = {k: v for k, v in b.items() if k not in ('r',)}
    print('DUMP rows', len(rows), 'pages', pages, 'last page meta', json.dumps(meta)[:300])
    with gzip.open('/tmp/kho.json.gz', 'wt', encoding='utf-8') as f: json.dump(rows, f, ensure_ascii=False)
    encrypt(['/tmp/kho.json.gz'], 'enc', 'key')

if __name__ == '__main__':
    a = sys.argv[1]
    if a == 'check': check()
    elif a == 'backup': backup(int(sys.argv[2]), int(sys.argv[3]))
    elif a == 'voice': voice(int(sys.argv[2]), int(sys.argv[3]))
    elif a == 'verify': verify(int(sys.argv[2]), int(sys.argv[3]))
    elif a == 'dump': dump()
    elif a == 'diag': diag(int(sys.argv[2]), int(sys.argv[3]))
    elif a == 'fix': fix(int(sys.argv[2]), int(sys.argv[3]))
