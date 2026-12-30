"""31/12/2026: do the clips sound like the voice their label says? Read only. For clips whose voice is known from the
27/12 writing records (named27: plain clips; vai27: role clips), N per voice: the clip as the store serves it now, its
pitch (median F0 of voiced frames, librosa pyin). Men's voices sit low, women's high: a clip on the wrong side is a clip
in another voice than its label. Public: hashes, voice names, numbers (no text, no audio)."""
import os, sys, json, gzip, random, subprocess, tempfile, time
from collections import Counter, defaultdict
D = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D)
import doan30
MALE = {'giahuy', 'huuduc', 'tiendat', 'quangminh', 'huuduc_tram', 'tiendat_tre'}

def f0(b):
    import numpy as np, soundfile as sf, librosa
    with tempfile.TemporaryDirectory() as td:
        open(td + '/a.mp3', 'wb').write(b)
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', td + '/a.mp3', '-ac', '1', '-ar', '16000', td + '/a.wav'], check=True)
        w, sr = sf.read(td + '/a.wav')
    f, vf, _ = librosa.pyin(w.astype('float32'), fmin=60, fmax=420, sr=sr, frame_length=1024)
    f = f[vf] if vf is not None else f
    f = f[~np.isnan(f)]
    return float(np.median(f)) if len(f) >= 5 else None

def main():
    N = int(os.environ.get('PER', '20'))
    by = defaultdict(list)
    for l in gzip.open(os.path.join(D, 'named27.tsv.gz'), 'rt'):
        p = l.rstrip('\n').split('\t'); by[('plain', p[1])].append(p[0])
    for l in gzip.open(os.path.join(D, 'vai27.tsv.gz'), 'rt'):
        p = l.rstrip('\n').split('\t')
        if len(p) >= 4 and len(p[3]) == 16: by[('role', p[1])].append(p[3])
    random.seed(31); res = defaultdict(list); st = Counter(); t0 = time.time()
    for (kind, v), hs in sorted(by.items()):
        for h in random.sample(hs, min(N, len(hs))):
            b = doan30.fetch(h)
            if b is None: st[kind + ' no clip'] += 1; continue
            if not b: st[kind + ' fetch failed'] += 1; continue
            try: x = f0(b)
            except Exception: x = None
            if x is None: st[kind + ' no pitch'] += 1; continue
            res[(kind, v)].append((x, h))
        print('  ', kind, v, len(res[(kind, v)]), round(time.time() - t0), 's')
    # the line between men and women: the middle of the gap between the two groups' medians
    import statistics as S
    mm = S.median([x for (k, v), xs in res.items() if v in MALE for x, h in xs])
    ff = S.median([x for (k, v), xs in res.items() if v not in MALE for x, h in xs])
    cut = (mm + ff) / 2
    print('F0 median men %.0f Hz, women %.0f Hz, line %.0f Hz' % (mm, ff, cut))
    out = {}
    for (kind, v), xs in sorted(res.items()):
        xs.sort(); m = v in MALE
        wrong = [h for x, h in xs if (x > cut) == m]
        st[kind + ' clips'] += len(xs); st[kind + ' clips on the other side'] += len(wrong)
        out[kind + ' ' + v] = {'n': len(xs), 'p10': round(xs[len(xs) // 10][0]), 'p50': round(xs[len(xs) // 2][0]), 'p90': round(xs[9 * len(xs) // 10][0]), 'other side': wrong}
        print('CHK', kind, v, json.dumps(out[kind + ' ' + v]))
    print('CHECK31', json.dumps(st))
    os.makedirs('out31', exist_ok=True); json.dump({'cut': cut, 'st': st, 'by': out}, open('out31/check31.json', 'w'), indent=1)

if __name__ == '__main__': main()
