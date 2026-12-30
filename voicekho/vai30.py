"""30/12/2026 (anh: "1 nhân vật đọc nhiều giọng ... 2 nhân vật chính cũng có giọng khác"): every named GTA VI line in its
character's voice through the 1.0.846 app, which plays the role clip (wording + '\u241f' + 'w:' + first word of the name)
when the roles list names it, else the plain clip of the wording.
  plan: from tl and the casting table (tlord27), per wording of named lines: the plain clip's voice (named27, else the
        majority), and a role clip for every name whose voice differs from it. Writes the jobs and the merged roles list.
  dry P N: for part P of N, which clips are missing (fetch), then voices a sample; nothing is put (encrypted sample).
  live P N: puts the missing clips. The roles list is put only by 'list', after the parts.
Public: counts, hashes and voice names; text stays in the job or encrypted."""
import os, sys, json, gzip, time, io, tarfile, subprocess, tempfile, urllib.parse
from collections import Counter, defaultdict
D = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D)
import build, doan30
from diag30 import rname
GAME = doan30.GAME; OUT = 'out30v'
MALE = {'giahuy', 'huuduc', 'tiendat', 'quangminh', 'huuduc_tram', 'tiendat_tre'}

def plan():
    f = gzip.open(os.path.join(D, 'tlord27.bin.gz'), 'rb'); hd = json.loads(f.readline()); m = f.read()
    vo = lambda o: hd['v'][m[2 * (o - 1)]]; eo = lambda o: hd['e'][m[2 * (o - 1) + 1]]
    named27 = {}
    for l in gzip.open(os.path.join(D, 'named27.tsv.gz'), 'rt'):
        p = l.rstrip('\n').split('\t'); named27[p[0]] = p[1]
    old = json.load(gzip.open(os.path.join(D, 'vai27idx.json.gz')))['r']
    T = doan30.lines(True); st = Counter()
    by = defaultdict(list)          # wording hash -> [(role key, voice, effect)]
    for o, en, vi, w, gd in T:
        if not (1 <= o <= hd['n']): continue
        vi = build.norm(vi)
        if len(vi) < 2: continue
        v = vo(o)
        if v == 'quangminh': continue
        rk = rname(w); by[build.lhash(vi)].append((rk, v, eo(o), vi)); st['named rows'] += 1
    jobs = []; idx = {}
    for h, rs in by.items():
        vs = Counter(r[1] for r in rs); top = named27.get(h) or vs.most_common(1)[0][0]
        e = Counter(r[2] for r in rs if r[1] == top).most_common(1)
        jobs.append(('plain', h, top, e[0][0] if e else rs[0][2], len(rs), h)); st['wordings'] += 1
        roles = defaultdict(list)
        for r in rs: roles[r[0]].append(r)
        for rk, rr in roles.items():
            rv = Counter(r[1] for r in rr)
            if len(rv) > 1: st['names with 2+ voices on one wording (rows)'] += sum(rv.values()) - rv.most_common(1)[0][1]
            v = rv.most_common(1)[0][0]
            if v == top: continue
            if not rk: st['rows on another voice with no name'] += len(rr); continue
            hr = build.lhash(rr[0][3] + '\u241f' + 'w:' + rk)
            e = Counter(r[2] for r in rr if r[1] == v).most_common(1)[0][0]
            jobs.append(('role', hr, v, e, len(rr), h)); idx.setdefault(h, []).append(hr[:8])
            st['role clips'] += 1; st['rows needing a role clip'] += len(rr)
            st['  of them other gender'] += len(rr) if (v in MALE) != (top in MALE) else 0
    for h, ps in old.items():                         # keep the 27/12 entries (e: keys too)
        idx[h] = sorted(set(idx.get(h, [])) | set(ps))
    st['roles list wordings'] = len(idx); st['plain wordings not in named27'] = sum(1 for j in jobs if j[0] == 'plain' and j[1] not in named27)
    print('PLANV', json.dumps(st))
    os.makedirs(OUT, exist_ok=True)
    with gzip.open(OUT + '/vai30.tsv.gz', 'wt') as fo:
        for j in jobs: fo.write('\t'.join(map(str, j)) + '\n')
    with gzip.open(OUT + '/vai30idx.json.gz', 'wt') as fo: json.dump({'r': idx}, fo)

def work(P, N, dry):
    import soundfile as sf, numpy as np, build27 as b27
    jobs = [l.rstrip('\n').split('\t') for l in gzip.open(OUT + '/vai30.tsv.gz', 'rt')]
    named27 = {l.split('\t')[0] for l in gzip.open(os.path.join(D, 'named27.tsv.gz'), 'rt')}
    mine = [j for i, j in enumerate(jobs) if i % N == P]
    # a plain clip voiced 27/12 (named27) is there; check the rest, and every role clip
    st = Counter(); need = []; t0 = time.time()
    for k, h, v, e, n, base in mine:
        if k == 'plain' and h in named27: st['plain there (27/12)'] += 1; continue
        b = doan30.fetch(h)
        if b: st[k + ' there'] += 1; continue
        if b is None: st[k + ' missing'] += 1; st[k + ' missing rows'] += int(n); need.append((k, h, v, e, n, base))
        else: st['fetch failed'] += 1
    print('  checked', json.dumps(st), round(time.time() - t0), 's')
    if dry: need = need[:int(os.environ.get('DRY_N', '40'))]
    K = doan30.textof({x[5] for x in need}) if need else {}
    b27v, V = doan30.voices(); sample, lines = [], []
    for i, (k, h, v, e, n, base) in enumerate(need):
        if base not in K: st['text not found'] += 1; continue
        try: w, info = b27.make(V, K[base], v, e)
        except Exception as ex: print('  failed', h, str(ex)[:100]); st['failed'] += 1; continue
        if w is None: st[str(info)] += 1; continue
        st['voiced'] += 1; st['still heard wrong'] += info['wa'] > b27.BAD
        if dry:
            sample += [w, np.zeros(int(b27.SR * 0.7), np.float32)]; lines.append('%d. [%s, %s, %s] %s' % (len(lines) + 1, k, v, e, K[base]))
            continue
        with tempfile.TemporaryDirectory() as td:
            sf.write(td + '/a.wav', w, b27.SR, subtype='PCM_16')
            subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', td + '/a.wav', '-ac', '1', '-ar', '24000', '-b:a', '40k', td + '/a.mp3'], check=True)
            build.post('/put?game=' + urllib.parse.quote(GAME) + '&h=' + h, open(td + '/a.mp3', 'rb').read(), 'audio/mpeg', {'x-who': v})
        st['put'] += 1
        if i % 100 == 0: print('  at', i, '/', len(need), json.dumps(st), round(time.time() - t0), 's')
    print('VAI30', P, 'dry' if dry else 'LIVE', json.dumps(st), round(time.time() - t0), 's')
    if dry and sample:
        sf.write('/tmp/n.wav', np.concatenate(sample), b27.SR)
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', '/tmp/n.wav', '-ac', '1', '-b:a', '96k', '/tmp/n.mp3'], check=True)
        open('/tmp/n.txt', 'w').write('\n'.join(lines) + '\n'); b27.encrypt(['/tmp/n.mp3', '/tmp/n.txt'], 'enc', 'key')

def put_list():
    """live only: the merged roles list under '#vai|' + the store's current time (/g at); no /meta, so 'at' stays"""
    at = json.loads(build.get(build.STORE + '/g?game=' + urllib.parse.quote(GAME) + '&t=%d' % time.time())).get('at') or 0
    if not at: raise SystemExit('no store time')
    h = build.lhash('#vai|%d' % at)
    build.post('/put?game=' + urllib.parse.quote(GAME) + '&h=' + h, gzip.open(OUT + '/vai30idx.json.gz').read(), 'application/json')
    print('  roles list put at', h, 'for', at)

if __name__ == '__main__':
    a = sys.argv[1:]
    if a[0] == 'plan': plan()
    elif a[0] in ('dry', 'live'): work(int(a[1]), int(a[2]), a[0] == 'dry')
    elif a[0] == 'list': put_list()
