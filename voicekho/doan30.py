"""GTA VI, 30/12/2026. Owner (27/12): the 374,438 guessed lines read with ONE voice; (30/12) "1 nhân vật đọc nhiều
giọng, nhân vật nữ có cả giọng đọc nam ... không nhớ 1 nhân vật thì 1 giọng" and "câu đoán ... quy tắc tôi đã báo".
The named run of 27/12 only voiced the guessed lines that had no clip: about 348k guessed lines still play the clips of
the 16-20/12 run, whose voice an AI picked line by line (J/L/M/F/U) and whose men/women voices changed every window.

  plan              dump l + tl, decide the voice of every clip the apps can play (hashes only), counts
  sample N          classify N clips now in the store by voice (speaker embedding vs references), counts (read only)
  voice P N         re-voice part P of N of the plan: old clip saved (encrypted), skipped when it is already that
                    voice, else made again (build27.make: ZeroTTS + checked by a recogniser) and put. DRY=1: nothing put

Rule (one character, one voice):
  named line (Lưu ý empty)            the voice of its role in the casting table (tlord27.bin.gz byte, as 27/12)
  guessed, speaker Jason Duval        giahuy  (Jason's voice in the named lines)
  guessed, speaker Lucia Caminos      baotrang
  other guessed                       GUESS_M (one voice); GUESS_F for women when set (owner to choose)
A clip (one wording) said by several lines: a named line's wording keeps the named run's voice (not touched here);
otherwise the voice most of its lines need. Public repository: only hashes, voice names and counts leave the job.
"""
import os, re, sys, json, gzip, time, random, io, tarfile, subprocess, tempfile, signal, urllib.request, urllib.parse
from collections import Counter, defaultdict
D = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, D)
import build
GAME = 'grand theft auto vi'
GUESS_M = os.environ.get('GUESS_M', 'quangminh')
GUESS_F = os.environ.get('GUESS_F', '')          # '' = women of the guessed lines also GUESS_M (owner's 27/12 rule)
MALE = {'giahuy', 'huuduc', 'tiendat', 'quangminh', 'huuduc_tram', 'tiendat_tre'}
OUT = 'out30'

def lines(tl):
    after, out = 0, []
    while True:
        u = build.KHO_CF + '/gh/lines?%sn=10000&after=%d&game=%s' % ('tl=1&' if tl else '', after, urllib.parse.quote(GAME))
        for k in range(8):
            try:
                b = json.load(urllib.request.urlopen(urllib.request.Request(u, headers={'Authorization': 'Bearer ' + build.token('hongsub-kho'), **build.UA}), timeout=120)); break
            except Exception as e:
                if k == 7: raise
                print('  retry', str(e)[:100]); time.sleep(5 + 10 * k)
        out += b['r']; after = b['last']
        if not b['more']: return out

def ekey(en): return re.sub(r'[^0-9a-z]+', '', (en or '').lower())

def plan():
    f = gzip.open(os.path.join(D, 'tlord27.bin.gz'), 'rb'); hd = json.loads(f.readline()); m = f.read()
    vo = lambda o: hd['v'][m[2 * (o - 1)]]
    eo = lambda o: hd['e'][m[2 * (o - 1) + 1]]
    L = lines(False); T = lines(True)
    print('dump l rows', len(L), 'tl rows', len(T))
    lv, lk = {}, {}
    for _id, en, vi, who, gd in L:
        vi = build.norm(vi)
        if len(vi) < 2: continue
        lv.setdefault(build.norm(en), vi); lk.setdefault(ekey(en), vi)
    st = Counter(); rows = []   # (ord, kind, gender, target, effect, h_l, h_tl)
    for o, en, vi, who, gd in T:
        if not (1 <= o <= hd['n']): st['ord out of table'] += 1; continue
        v = vo(o); w = (who or '').strip(); g = 'f' if (gd or '').lower().startswith('n\u1eef') or (gd or '').lower() in ('nu', 'female') else 'm'
        if v != 'quangminh': kind, t = 'named', v
        elif w == 'Jason Duval': kind, t = 'guess_jason', 'giahuy'
        elif w == 'Lucia Caminos': kind, t = 'guess_lucia', 'baotrang'
        else: kind, t = 'guess_other', (GUESS_F if (GUESS_F and g == 'f') else GUESS_M)
        wl = lv.get(build.norm(en)) or lk.get(ekey(en))
        hl = build.lhash(wl) if wl else ''
        ht = build.lhash(vi) if len(build.norm(vi)) >= 2 else ''
        st['rows ' + kind] += 1; st['rows ' + kind + ' ' + g] += 1
        if not hl: st['rows no l wording (old app shows nothing) ' + kind] += 1
        rows.append((o, kind, g, t, eo(o), hl, ht))
    # every clip hash: the lines that play it (old app: l wording; new app: the row's own wording)
    by = defaultdict(list)
    for r in rows:
        for h in {r[5], r[6]}:
            if h: by[h].append(r)
    spec = []; col = Counter()
    for h, rs in by.items():
        named = [r for r in rs if r[1] == 'named']
        if named:
            vs = Counter(r[3] for r in named)
            if len(vs) > 1:
                top = vs.most_common(1)[0][0]
                col['named wording shared by named voices: clips'] += 1
                col['named lines on another named voice (needs app role key)'] += sum(1 for r in named if r[3] != top)
                col['  of them other gender'] += sum(1 for r in named if (r[3] in MALE) != (top in MALE))
            gs = [r for r in rs if r[1] != 'named']
            if gs:
                top = vs.most_common(1)[0][0]
                col['guessed lines sharing a named clip'] += len(gs)
                col['  of them a different voice'] += sum(1 for r in gs if r[3] != top)
                col['  of them other gender'] += sum(1 for r in gs if (r[3] in MALE) != (top in MALE))
            continue
        vs = Counter(r[3] for r in rs); t, n = vs.most_common(1)[0]
        if len(vs) > 1:
            col['guessed clips with lines of 2+ voices'] += 1
            col['guessed lines on another voice (minority)'] += len(rs) - n
            col['  of them other gender'] += sum(1 for r in rs if (r[3] in MALE) != (t in MALE))
        e = Counter(r[4] for r in rs if r[3] == t).most_common(1)[0][0]
        spec.append((h, t, e, len(rs)))
    print('PLAN', json.dumps(st, ensure_ascii=False))
    print('COLL', json.dumps(col, ensure_ascii=False))
    sv = Counter(s[1] for s in spec)
    print('SPEC clips to own by the guessed rule', len(spec), json.dumps(sv), 'lines', sum(s[3] for s in spec))
    os.makedirs(OUT, exist_ok=True)
    random.seed(30); random.shuffle(spec)
    with gzip.open(OUT + '/doan30.tsv.gz', 'wt') as f:
        for s in spec: f.write('%s\t%s\t%s\t%d\n' % s)
    # for the sample: per hash, the kind and target voice and gender of most of its lines (named too)
    with gzip.open(OUT + '/hinfo.tsv.gz', 'wt') as f:
        for h, rs in by.items():
            k = Counter(r[1] for r in rs).most_common(1)[0][0]
            vs = Counter(r[3] for r in rs if r[1] == k).most_common(1)[0][0]
            gg = Counter(r[2] for r in rs).most_common(1)[0][0]
            f.write('%s\t%s\t%s\t%s\t%d\n' % (h, k, vs, gg, len(rs)))
    json.dump(dict(st), open(OUT + '/plan.json', 'w'))

# ------------------------------------------------------------------ who speaks in a clip
class Who:
    def __init__(self, V):
        from resemblyzer import VoiceEncoder
        import numpy as np
        self.np = np; self.enc = VoiceEncoder('cpu'); self.ref = {}
        S = ['Hôm nay trời đẹp, mình đi dạo một vòng quanh thành phố.', 'Mày làm cái quái gì vậy, đứng yên đó cho tao!',
             'Được rồi, tụi mình đi thôi, trễ lắm rồi đó.', 'Tôi không biết anh đang nói gì, để tôi yên.']
        for v in ['giahuy', 'baotrang', 'quangminh', 'huuduc', 'tiendat', 'maichi', 'kimoanh', 'hamy', 'huuduc_tram', 'tiendat_tre', 'maichi_tram']:
            es = [self.emb(V.raw(s, v, 3 + i), 24000) for i, s in enumerate(S)]
            c = np.mean(es, 0); self.ref[v] = c / np.linalg.norm(c)
    def emb(self, w, sr):
        import librosa
        w = librosa.resample(w, orig_sr=sr, target_sr=16000) if sr != 16000 else w
        if len(w) < 16000 * 0.4: w = self.np.pad(w, (0, int(16000 * 0.4) - len(w)))
        e = self.enc.embed_utterance(w.astype(self.np.float32)); return e / self.np.linalg.norm(e)
    def of(self, w, sr):
        e = self.emb(w, sr); s = sorted(((float(e @ c), v) for v, c in self.ref.items()), reverse=True)
        return s[0][1], s[0][0], s[0][0] - s[1][0]

def fetch(h):
    for k in range(4):
        try:
            return urllib.request.urlopen(urllib.request.Request(build.STORE + '/a/' + urllib.parse.quote(GAME) + '/' + h + '?v=' + str(int(time.time())), headers=build.UA), timeout=60).read()
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
        except Exception: pass
        time.sleep(2 + 3 * k)
    return b''

def wav(b):
    import soundfile as sf
    with tempfile.TemporaryDirectory() as td:
        open(td + '/a.mp3', 'wb').write(b)
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', td + '/a.mp3', '-ar', '16000', '-ac', '1', td + '/a.wav'], check=True)
        return sf.read(td + '/a.wav', dtype='float32')[0].reshape(-1)

def voices():
    import build27
    signal.signal(signal.SIGALRM, lambda *a: (_ for _ in ()).throw(TimeoutError('piece over 90 s')))
    return build27, build27.Voices()

def sample(N):
    """read only: what voice the clips have now, against what the rule wants, for N random lines (weighted by lines)"""
    b27, V = voices(); W = Who(V)
    info = [l.rstrip('\n').split('\t') for l in gzip.open(os.environ.get('HINFO', OUT + '/hinfo.tsv.gz'), 'rt')]
    named27 = {l.split('\t')[0]: l.split('\t')[1] for l in gzip.open(os.path.join(D, 'named27.tsv.gz'), 'rt')}
    random.seed(7 + int(os.environ.get('SAMPLE_SEED', '0'))); pick = random.choices(info, weights=[int(x[4]) for x in info], k=N)
    st = Counter(); acc = Counter(); t0 = time.time(); sims = []
    for i, (h, kind, tv, g, n) in enumerate(pick):
        b = fetch(h)
        if b is None: st[kind + ' no clip'] += 1; continue
        if not b: st[kind + ' fetch failed'] += 1; continue
        try: v, s, mg = W.of(wav(b), 16000)
        except Exception: st[kind + ' unreadable'] += 1; continue
        st[kind + ' clip'] += 1; sims.append(s)
        if s < 0.62: st[kind + ' unlike any voice'] += 1
        if v == tv: st[kind + ' already the rule voice'] += 1
        if (v in MALE) != (g == 'm'): st[kind + ' voice gender differs from the line'] += 1
        if (v in MALE) != (tv in MALE): st[kind + ' voice gender differs from the rule voice'] += 1
        if h in named27:
            acc['known clips'] += 1; acc['classified right'] += named27[h] == v; acc['gender right'] += (named27[h] in MALE) == (v in MALE)
        st[kind + ' now ' + v] += 1
        if i % 300 == 0: print('  at', i, round(time.time() - t0), 's')
    sims.sort()
    print('SAMPLE', json.dumps(st, ensure_ascii=False))
    print('ACC', json.dumps(acc), 'sim p10 %.2f p50 %.2f' % (sims[len(sims) // 10], sims[len(sims) // 2]) if sims else '')

def voice(P, N):
    import soundfile as sf, numpy as np
    DRY = os.environ.get('DRY') == '1'
    spec = [l.rstrip('\n').split('\t') for l in gzip.open(os.environ.get('SPEC30', OUT + '/doan30.tsv.gz'), 'rt')]
    mine = [x for i, x in enumerate(spec) if i % N == P]
    # 30/12: the voice check (resemblyzer against 11 reference voices) got only 6% of the known named clips right, so it is
    # not used to skip; the only skip is a clip made in quangminh by guess27 (27/12) that the rule still gives quangminh
    g27 = {l.split('\t')[0] for l in gzip.open(os.path.join(D, 'guess27.tsv.gz'), 'rt')}
    before = len(mine); mine = [x for x in mine if not (x[0] in g27 and x[1] == 'quangminh')]
    if DRY: mine = mine[:int(os.environ.get('DRY_N', '150'))]
    b27, V = voices(); W = Who(V) if os.environ.get('WHO_SKIP') == '1' else None
    K = None
    st = Counter(); t0 = time.time(); bk = io.BytesIO(); tf = tarfile.open(fileobj=bk, mode='w'); sample, lines = [], []
    print('VOICE30 part', P, 'of', N, 'clips', len(mine), 'skipped (guess27 already quangminh)', before - len(mine), 'dry' if DRY else 'LIVE')
    need = []
    for h, t, e, n in mine:                      # 1) old clip: keep a copy, skip when it is already the right voice
        b = fetch(h)
        if b:
            ti = tarfile.TarInfo(h + '.mp3'); ti.size = len(b); tf.addfile(ti, io.BytesIO(b)); st['old saved'] += 1
            if W is None: need.append((h, t, e, n)); continue
            try:
                v, s, mg = W.of(wav(b), 16000)
                if v == t and s >= 0.70 and mg >= 0.04: st['already right'] += 1; st['lines already right'] += int(n); continue
                st['old ' + ('same gender' if (v in MALE) == (t in MALE) else 'other gender')] += 1
            except Exception: st['old unreadable'] += 1
        elif b is None: st['no clip before'] += 1
        else: st['old fetch failed'] += 1
        need.append((h, t, e, n))
    tf.close()
    print('  checked old clips', json.dumps(st), round(time.time() - t0), 's')
    open('/tmp/cu.tar', 'wb').write(bk.getvalue())
    if need: K = textof({h for h, *_ in need})
    for i, (h, t, e, n) in enumerate(need):
        if h not in K: st['text not found'] += 1; continue
        try: w, info = b27.make(V, K[h], t, e)
        except Exception as ex: print('  failed', h, str(ex)[:100]); st['failed'] += 1; continue
        if w is None: st[str(info)] += 1; continue
        st['voiced'] += 1; st['lines voiced'] += int(n); st['redo'] += info['redo']
        if info['wa'] > b27.BAD: st['still heard wrong'] += 1
        if DRY:
            if len(lines) < 40:
                sample += [w, np.zeros(int(b27.SR * 0.7), np.float32)]
                lines.append('%d. [%s, %s] %s' % (len(lines) + 1, t, e, K[h]))
            continue
        with tempfile.TemporaryDirectory() as td:
            sf.write(td + '/a.wav', w, b27.SR, subtype='PCM_16')
            subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', td + '/a.wav', '-ac', '1', '-ar', '24000', '-b:a', '40k', td + '/a.mp3'], check=True)
            b27.build.post('/put?game=' + urllib.parse.quote(GAME) + '&h=' + h, open(td + '/a.mp3', 'rb').read(), 'audio/mpeg', {'x-who': t})
        st['put'] += 1
        if i % 100 == 0: print('  at', i, '/', len(need), json.dumps(st), round(time.time() - t0), 's')
    print('DONE30', json.dumps(st), round(time.time() - t0), 's')
    files = ['/tmp/cu.tar']
    if DRY and sample:
        sf.write('/tmp/n.wav', np.concatenate(sample), b27.SR)
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', '/tmp/n.wav', '-ac', '1', '-b:a', '96k', '/tmp/n.mp3'], check=True)
        open('/tmp/n.txt', 'w').write('\n'.join(lines) + '\n'); files += ['/tmp/n.mp3', '/tmp/n.txt']
    b27.encrypt(files, 'enc', 'key')

def backup(P, N):
    """30/12 (coordinator: save the old clips first, the real voices untouched): only the old clips of part P of the plan
    (the same clips voice P N would replace), encrypted; nothing is voiced or put. list.tsv in the tar: hash, bytes or - """
    import build27 as b27
    spec = [l.rstrip('\n').split('\t') for l in gzip.open(os.environ.get('SPEC30', OUT + '/doan30.tsv.gz'), 'rt')]
    mine = [x for i, x in enumerate(spec) if i % N == P]
    g27 = {l.split('\t')[0] for l in gzip.open(os.path.join(D, 'guess27.tsv.gz'), 'rt')}
    mine = [x for x in mine if not (x[0] in g27 and x[1] == 'quangminh')]
    st = Counter(); t0 = time.time(); bk = io.BytesIO(); tf = tarfile.open(fileobj=bk, mode='w'); lst = []
    for i, x in enumerate(mine):
        h = x[0]; b = fetch(h)
        if b:
            ti = tarfile.TarInfo(h + '.mp3'); ti.size = len(b); tf.addfile(ti, io.BytesIO(b)); st['old saved'] += 1; lst.append('%s\t%d' % (h, len(b)))
        elif b is None: st['no clip before'] += 1; lst.append(h + '\t-')
        else: st['old fetch failed'] += 1; lst.append(h + '\tfail')
        if i % 500 == 0: print('  at', i, '/', len(mine), json.dumps(st), round(time.time() - t0), 's')
    lb = ('\n'.join(lst) + '\n').encode(); ti = tarfile.TarInfo('list.tsv'); ti.size = len(lb); tf.addfile(ti, io.BytesIO(lb)); tf.close()
    open('/tmp/cu.tar', 'wb').write(bk.getvalue())
    print('BACKUP30', P, 'clips', len(mine), json.dumps(st), 'bytes', len(bk.getvalue()), round(time.time() - t0), 's')
    if st['old fetch failed']: raise SystemExit('fetch failed for %d clips' % st['old fetch failed'])
    b27.encrypt(['/tmp/cu.tar'], 'enc', 'key')

def textof(hs):
    out = {}
    for tl in (False, True):
        for r in lines(tl):
            vi = build.norm(r[2]); h = build.lhash(vi)
            if h in hs and h not in out: out[h] = vi
    return out

if __name__ == '__main__':
    a = sys.argv[1:]
    if a[0] == 'plan': plan()
    elif a[0] == 'sample': sample(int(a[1]))
    elif a[0] == 'voice': voice(int(a[1]), int(a[2]))
    elif a[0] == 'backup': backup(int(a[1]), int(a[2]))
