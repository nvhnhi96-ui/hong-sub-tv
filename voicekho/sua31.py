"""31/12/2026 (anh: "tiếng hành sửa đi, khi nào xong báo tôi để tôi xem có nên cập nhật app hay k"): the one-time fix of
the GTA VI voices, by the plan of sim31 (one voice per character; guessed lines one voice, Jason / Lucia free talk in their
own voice), with two changes found on 30/12: the "tiendat_tre" voice (heard as a woman) becomes "tiendat", and every new
clip is checked by a speech gender model (made again, up to 2 more takes, when it is heard as the other gender).
No app change: the clips keep the keys the apps ask today (plain wording hash, 'w:' first name role clips listed in the
roles list); 'n:' full-name clips are made too, for a later app, and listed (the apps of today ignore them).

  plan                 the jobs, stage A (named characters: role clips, plain clips of wordings with named lines) and
                       stage B (wordings of guessed lines only, and the old 'l' wordings), counts. Hashes and voice
                       names only.
  backup S P N         the clips part P of N of stage S would replace, encrypted (cu.tar.enc), nothing put
  live S P N           voice them, check, put
  list                 the merged roles list at the store's current time (no /meta)
  nghe G N K           read only: N lines of group G (J L N j l g) as the app of today picks the clip (the name on screen,
                       the right row; 846 = 'w:' first name + roles list, else the plain clip), the clip as the store
                       serves it now, heard by the gender model; K of them into a listening file (encrypted)
Public: counts, hashes, voice names. Text stays in the job or encrypted."""
import os, sys, json, gzip, time, io, tarfile, subprocess, tempfile, random, urllib.parse
from collections import Counter, defaultdict
D = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D)
import build, doan30, sim31
GAME = doan30.GAME; OUT = 'out31s'; SEP = '\u241f'
MALE = sim31.MALE
fixv = lambda v: 'tiendat' if v == 'tiendat_tre' else v

# --------------------------------------------------------------------------------------------------------------- plan
def plan():
    R, lmap = sim31.load()
    for r in R.values(): r['want'] = fixv(r['want'])
    P, jobs, pst = sim31.make_plan(R)
    named27 = {}
    for l in gzip.open(os.path.join(D, 'named27.tsv.gz'), 'rt'):
        p = l.rstrip('\n').split('\t'); named27[p[0]] = p[1]
    g27 = {l.split('\t')[0] for l in gzip.open(os.path.join(D, 'guess27.tsv.gz'), 'rt')}
    oldv, oldrow = {}, {}
    for l in gzip.open(os.path.join(D, 'vai27.tsv.gz'), 'rt'):
        p = l.rstrip('\n').split('\t')
        if len(p) >= 4 and len(p[3]) == 16: oldv[p[3]] = p[1]; oldrow[p[3]] = p
    byh = defaultdict(list)
    for r in R.values(): byh[r['h']].append(r)
    hasnamed = {h for h, rs in byh.items() if any(x['grp'] in 'JLN' for x in rs)}
    st = Counter(pst); A, B = [], []; seen = set(); dropped = set()
    for k, h, v, e, n, base, key in jobs:
        v = fixv(v)
        if h in seen: continue
        seen.add(h)
        if k == 'plain':
            pv = fixv(P['plain'][h])
            if named27.get(h) == v: st['skip plain: 27/12 clip already this voice'] += 1; continue
            if h in g27 and v == 'quangminh': st['skip plain: 27/12 guessed clip already quangminh'] += 1; continue
            if h in hasnamed:
                A.append(('plain', h, v, e, n, base, '')); st['A plain (named wordings)'] += 1
                st['  of them tiendat_tre -> tiendat'] += named27.get(h) == 'tiendat_tre'
            else: B.append(('plain', h, v, e, n, base, '')); st['B plain (guessed-only wordings)'] += 1; st['B rows'] += int(n)
        else:
            pv = fixv(P['plain'].get(base, ''))
            if v == pv:
                st['drop ' + k + ': same voice as the plain clip now'] += 1
                if h not in oldv: dropped.add((base, h[:8]))
                continue
            if k == 'role' and oldv.get(h) == v: st['skip role: 27/12 role clip already this voice'] += 1; continue
            A.append((k, h, v, e, n, base, key)); st['A ' + k] += 1; st['A ' + k + ' rows'] += int(n)
            st['A ' + k + ' other gender than plain'] += (v in MALE) != (pv in MALE)
    for hr, p in oldrow.items():                           # 27/12 role clips in tiendat_tre, not re-planned above
        if p[1] == 'tiendat_tre' and hr not in seen:
            A.append(('role', hr, 'tiendat', p[2], 1, p[0], 'old')); seen.add(hr); st['A role 27/12 tiendat_tre redo'] += 1
    tlh = set(byh)
    byk = defaultdict(list)
    for r in R.values(): byk[r['k']].append(r)
    for k, (vi, h, lw) in lmap.items():                    # the old 'l' wording, played when no row of tl is found
        if h in tlh or h in seen: continue
        rs = byk.get(k)
        if not rs: continue
        nx = [x for x in rs if x['grp'] in 'JLN']
        v = Counter(x['want'] for x in (nx or rs)).most_common(1)[0][0]
        e = Counter(x['emo'] for x in rs if x['want'] == v).most_common(1)[0][0]
        if named27.get(h) == v or (h in g27 and v == 'quangminh'): st['skip l wording: already this voice'] += 1; continue
        (A if nx else B).append(('plain', h, v, e, len(rs), h, 'l')); seen.add(h); st[('A' if nx else 'B') + ' l wordings'] += 1
    # stage A: role clips first, then the plain clips; spread every kind over the parts
    random.seed(31); random.shuffle(A); random.shuffle(B)
    st['A clips'] = len(A); st['B clips'] = len(B)
    st['A voices'] = dict(Counter(j[2] for j in A)); st['B voices'] = dict(Counter(j[2] for j in B))
    print('PLAN31S', json.dumps(st))
    os.makedirs(OUT, exist_ok=True)
    for nm, J in (('A', A), ('B', B)):
        with gzip.open(OUT + '/sua31%s.tsv.gz' % nm, 'wt') as f:
            for j in J: f.write('\t'.join(map(str, j)) + '\n')
    with gzip.open(OUT + '/vai31idx.json.gz', 'wt') as f:      # the fixed app's list holds the 846 one ('w:', 'e:') too
        idx = {h: sorted(x for x in s if (h, x) not in dropped) for h, s in P['idx2'].items()}
        json.dump({'r': {h: s for h, s in idx.items() if s}}, f)
    json.dump(st, open(OUT + '/plan.json', 'w'), indent=1)

def part(S, P, N):
    J = [l.rstrip('\n').split('\t') for l in gzip.open(OUT + '/sua31%s.tsv.gz' % S, 'rt')]
    return [j for i, j in enumerate(J) if i % N == P]

def skip_done(S, P, N, mine):
    # jobs a trial run already voiced (env DONE = the trial's {stage, parts, only, limit}) are not done again
    d = json.loads(os.environ.get('DONE') or 'null')
    if d and d.get('stage') == S and int(d.get('parts', 0)) == N and P in d.get('only', []):
        print('skip %d jobs done in the trial' % int(d['limit'])); return mine[int(d['limit']):]
    return mine

# ------------------------------------------------------------------------------------------------------------- backup
def backup(S, P, N):
    import build27 as b27
    mine = part(S, P, N)
    mine = skip_done(S, P, N, mine)
    if int(os.environ.get('LIMIT') or 0): mine = mine[:int(os.environ['LIMIT'])]
    st = Counter(); t0 = time.time(); bk = io.BytesIO(); tf = tarfile.open(fileobj=bk, mode='w'); lst = []
    for i, j in enumerate(mine):
        h = j[1]; b = doan30.fetch(h)
        if b:
            ti = tarfile.TarInfo(h + '.mp3'); ti.size = len(b); tf.addfile(ti, io.BytesIO(b)); st['old saved'] += 1; lst.append('%s\t%d' % (h, len(b)))
        elif b is None: st['no clip before'] += 1; lst.append(h + '\t-')
        else: st['old fetch failed'] += 1; lst.append(h + '\tfail')
    lb = ('\n'.join(lst) + '\n').encode(); ti = tarfile.TarInfo('list.tsv'); ti.size = len(lb); tf.addfile(ti, io.BytesIO(lb)); tf.close()
    open('/tmp/cu.tar', 'wb').write(bk.getvalue())
    print('BACKUP31', S, P, 'clips', len(mine), json.dumps(st), 'bytes', len(bk.getvalue()), round(time.time() - t0), 's')
    if st['old fetch failed']: raise SystemExit('fetch failed for %d clips' % st['old fetch failed'])
    b27.encrypt(['/tmp/cu.tar'], 'enc', 'key')

# ------------------------------------------------------------------------------------------------------- gender model
class Gender:
    M = 'alefiury/wav2vec2-large-xlsr-53-gender-recognition-librispeech'
    def __init__(self):
        import torch
        from transformers import AutoFeatureExtractor, AutoModelForAudioClassification
        torch.set_num_threads(2)
        self.torch = torch; self.fe = AutoFeatureExtractor.from_pretrained(self.M)
        self.mod = AutoModelForAudioClassification.from_pretrained(self.M).eval()
        lab = {int(k): v.lower() for k, v in self.mod.config.id2label.items()}; self.fi = [k for k, v in lab.items() if v.startswith('f')][0]
    def pf(self, w, sr):
        """probability the speaker is a woman, None when too short"""
        import librosa, numpy as np
        w = np.asarray(w, dtype=np.float32).reshape(-1)
        if sr != 16000: w = librosa.resample(w, orig_sr=sr, target_sr=16000)
        if len(w) < 16000 * 0.4: return None
        x = self.fe(w, sampling_rate=16000, return_tensors='pt')
        with self.torch.no_grad(): return float(self.torch.softmax(self.mod(**x).logits, -1)[0, self.fi])

def gwrong(pf, v):
    """heard as the other gender, surely (the model itself errs on ~10% of right clips: only a sure answer counts)"""
    return pf is not None and ((pf > 0.85) if v in MALE else (pf < 0.15))

# --------------------------------------------------------------------------------------------------------------- live
def live(S, P, N):
    import soundfile as sf, numpy as np
    mine = part(S, P, N)
    mine = skip_done(S, P, N, mine)
    if int(os.environ.get('LIMIT') or 0): mine = mine[:int(os.environ['LIMIT'])]
    b27, V = doan30.voices(); G = Gender()
    K = doan30.textof({j[5] for j in mine})
    st = Counter(); t0 = time.time()
    print('LIVE31', S, P, 'of', N, 'clips', len(mine))
    for i, (k, h, v, e, n, base, key) in enumerate(mine):
        if base not in K: st['text not found'] += 1; continue
        best = None
        for t in range(3):
            try: w, info = b27.make(V, K[base], v, e, 100 * t)
            except Exception as ex: print('  failed', h, str(ex)[:100]); st['make failed'] += 1; w = None; info = 'failed'
            if w is None: st[str(info)] += 1 if t == 0 else 0; break
            pf = G.pf(w, b27.SR)
            sc = (gwrong(pf, v), info['wa'] > b27.BAD, abs((pf if pf is not None else 0.5) - (0.0 if v in MALE else 1.0)))
            if best is None or sc < best[0]: best = (sc, w, info, pf)
            if not sc[0]: break
            st['gender retake'] += 1
        if best is None: continue
        sc, w, info, pf = best
        st['voiced'] += 1; st['rows'] += int(n); st['asr retake'] += info.get('redo', 0)
        if info['wa'] > b27.BAD: st['still heard wrong words'] += 1
        if sc[0]: st['still heard other gender'] += 1
        if pf is None: st['too short for the gender check'] += 1
        with tempfile.TemporaryDirectory() as td:
            sf.write(td + '/a.wav', w, b27.SR, subtype='PCM_16')
            subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', td + '/a.wav', '-ac', '1', '-ar', '24000', '-b:a', '40k', td + '/a.mp3'], check=True)
            build.post('/put?game=' + urllib.parse.quote(GAME) + '&h=' + h, open(td + '/a.mp3', 'rb').read(), 'audio/mpeg', {'x-who': v})
        st['put'] += 1; st['put ' + k] += 1
        if i % 100 == 0: print('  at', i, '/', len(mine), json.dumps(st), round(time.time() - t0), 's')
    print('DONE31', S, P, json.dumps(st), round(time.time() - t0), 's')
    os.makedirs('st', exist_ok=True); json.dump(st, open('st/%s%d.json' % (S, P), 'w'))

def lai(S, P, N):
    """clips of this part already in the store: heard as the other gender (sure) -> up to 6 more takes, keep only a better one"""
    import soundfile as sf, numpy as np
    mine = part(S, P, N)
    if int(os.environ.get('LIMIT') or 0): mine = mine[:int(os.environ['LIMIT'])]
    b27, V = doan30.voices(); G = Gender(); st = Counter(); t0 = time.time(); bad = []
    print('LAI31', S, P, 'of', N, 'clips', len(mine))
    for i, j in enumerate(mine):
        b = doan30.fetch(j[1])
        if not b: st['no clip' if b is None else 'fetch failed'] += 1; continue
        pf = G.pf(doan30.wav(b), 16000); st['checked'] += 1; st['checked ' + j[2]] += 1
        if gwrong(pf, j[2]): bad.append((j, pf)); st['heard other gender'] += 1; st['heard other gender ' + j[2]] += 1
        if i % 200 == 0: print('  checked', i, json.dumps(st), round(time.time() - t0), 's')
    K = doan30.textof({j[5] for j, _ in bad})
    for j, pf0 in bad:
        k, h, v, e, n, base, key = j
        if base not in K: st['text not found'] += 1; continue
        target = 0.0 if v in MALE else 1.0; best = None
        for t in range(3, 9):
            try: w, info = b27.make(V, K[base], v, e, 100 * t)
            except Exception as ex: print('  failed', h, str(ex)[:100]); w = None
            if w is None: break
            pf = G.pf(w, b27.SR)
            if pf is None: continue
            sc = (gwrong(pf, v), info['wa'] > b27.BAD, abs(pf - target))
            if best is None or sc < best[0]: best = (sc, w, pf)
            if not sc[0] and not sc[1]: break
        if best is None or best[0][0] or best[0][1] or abs(best[2] - target) >= abs(pf0 - target): st['still other gender (kept)'] += 1; continue
        with tempfile.TemporaryDirectory() as td:
            sf.write(td + '/a.wav', best[1], b27.SR, subtype='PCM_16')
            subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', td + '/a.wav', '-ac', '1', '-ar', '24000', '-b:a', '40k', td + '/a.mp3'], check=True)
            build.post('/put?game=' + urllib.parse.quote(GAME) + '&h=' + h, open(td + '/a.mp3', 'rb').read(), 'audio/mpeg', {'x-who': v})
        st['fixed'] += 1; st['fixed ' + v] += 1
    print('LAIDONE31', S, P, json.dumps(st), round(time.time() - t0), 's')
    os.makedirs('st', exist_ok=True); json.dump(st, open('st/lai_%s%d.json' % (S, P), 'w'))

def put_list():
    at = json.loads(build.get(build.STORE + '/g?game=' + urllib.parse.quote(GAME) + '&t=%d' % time.time())).get('at') or 0
    if not at: raise SystemExit('no store time')
    h = build.lhash('#vai|%d' % at)
    build.post('/put?game=' + urllib.parse.quote(GAME) + '&h=' + h, gzip.open(OUT + '/vai31idx.json.gz').read(), 'application/json')
    print('  roles list put at', h, 'for', at, 'wordings', len(json.load(gzip.open(OUT + '/vai31idx.json.gz'))['r']))

# --------------------------------------------------------------------------------------------------------------- nghe
def nghe(grp, N, Kn):
    """read only, the store as it is now. grp: J L N, or xj xl xg (guessed: Jason, Lucia, other)"""
    grp = {'xj': 'j', 'xl': 'l', 'xg': 'g'}.get(grp, grp)
    import numpy as np, soundfile as sf
    R, lmap = sim31.load()
    for r in R.values(): r['want'] = fixv(r['want'])
    at = json.loads(build.get(build.STORE + '/g?game=' + urllib.parse.quote(GAME) + '&t=%d' % time.time())).get('at') or 0
    rb = doan30.fetch(build.lhash('#vai|%d' % at)) if at else None
    roles = json.loads(rb)['r'] if rb else {}
    print('store at', at, 'roles list wordings', len(roles))
    if os.environ.get('NGHE_LIST') == 'plan':          # the list to be put (not yet in the store)
        roles = json.load(gzip.open(OUT + '/vai31idx.json.gz'))['r']; print('  using the planned roles list', len(roles))
    rows = [r for r in R.values() if r['grp'] == grp]
    tr = json.loads(os.environ.get('TRIAL') or 'null')
    if tr:                                              # only lines whose clip the trial made
        th = set()
        for p in tr['only']: th |= {j[1] for j in part(tr['stage'], p, tr['parts'])[:tr['limit']]}
        def clipof(r):
            idx = roles.get(r['h']) or []
            for c in ((['w:' + r['rk']] if grp in 'JLN' and r['rk'] else []) + (['e:' + r['k']] if r['k'] else [])):
                hr = build.lhash(r['vi'] + SEP + c)
                if hr[:8] in idx: return hr
            return r['h']
        rows = [r for r in rows if clipof(r) in th]; print('  lines on trial clips', len(rows))
    random.seed(3100 + ord(grp)); pick = random.sample(rows, min(N, len(rows)))
    G = Gender(); st = Counter(); per = defaultdict(Counter); sample, lines = [], []; pv = defaultdict(lambda: [0, 0]); nb = 0
    for i, r in enumerate(pick):
        vi, h = r['vi'], r['h']; who = r['who'] if grp in 'JLN' else ''      # 846: the name on screen for named lines
        idx = roles.get(h) or []; key = None
        cands = (['w:' + r['rk']] if who and r['rk'] else []) + (['e:' + r['k']] if r['k'] else [])
        for c in cands:
            hr = build.lhash(vi + SEP + c)
            if hr[:8] in idx: key = (hr, c); break
        b = doan30.fetch(key[0]) if key else None
        kind = 'role' if b else 'plain'
        if not b: b = doan30.fetch(h)
        if b is None: st['no clip (device voice)'] += 1; continue
        if not b: st['fetch failed'] += 1; continue
        w = doan30.wav(b); pf = G.pf(w, 16000)
        st['clips'] += 1; st[kind] += 1
        if pf is None: st['too short'] += 1; continue
        st['checked'] += 1
        heard = 'f' if pf >= 0.5 else 'm'; want = sim31.gen(r['want'])
        if heard != want: st['other gender'] += 1
        if gwrong(pf, r['want']): st['other gender, sure'] += 1
        if grp in 'JLN': per[r['who']][heard] += 1
        pv[r['want']][0] += 1; pv[r['want']][1] += gwrong(pf, r['want'])
        bad = gwrong(pf, r['want'])
        if (bad and nb < Kn // 2) or (not bad and len(lines) - nb < Kn - Kn // 2):
            nb += bad
            sample += [w, np.zeros(int(16000 * 0.6), np.float32)]
            lines.append('%d. [%s, nên là %s, nghe như %s %.2f, %s] %s' % (len(lines) + 1, r['who'] or 'câu đoán', r['want'], 'nữ' if heard == 'f' else 'nam', pf, kind, vi))
        if i % 200 == 0: print('  at', i, json.dumps(st))
    print('NGHE31', grp, json.dumps(st))
    print('NGHE31V', grp, json.dumps({v: c for v, c in sorted(pv.items(), key=lambda x: -x[1][0])}))
    if sample:
        sf.write('/tmp/n.wav', np.concatenate(sample), 16000)
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', '/tmp/n.wav', '-ac', '1', '-b:a', '64k', '/tmp/n.mp3'], check=True)
        open('/tmp/n.txt', 'w').write('\n'.join(lines) + '\n')
        import build27 as b27; b27.encrypt(['/tmp/n.mp3', '/tmp/n.txt'], 'enc', 'key')
    os.makedirs('st', exist_ok=True); json.dump(st, open('st/nghe_%s.json' % grp, 'w'))

if __name__ == '__main__':
    a = sys.argv[1:]
    if a[0] == 'plan': plan()
    elif a[0] == 'backup': backup(a[1], int(a[2]), int(a[3]))
    elif a[0] == 'live': live(a[1], int(a[2]), int(a[3]))
    elif a[0] == 'list': put_list()
    elif a[0] == 'lai': lai(a[1], int(a[2]), int(a[3]))
    elif a[0] == 'nghe': nghe(a[1], int(a[2]), int(a[3]))
