"""Score each reader against the known text. Usage: score.py <truth.json> <res dir> [models...]
khop-kho: same letters and digits as the real line (case, spaces and signs ignored), the way the shared store matches;
dung-tu: every word right; loi-ky-tu: character edits per 100 characters; ms: one reading."""
import json, re, statistics as st, os, sys

T = {t['id']: t for t in json.load(open(sys.argv[1]))}
RD = sys.argv[2]
MODELS = sys.argv[3:] or sorted(f[:-5] for f in os.listdir(RD) if f.endswith('.json'))


def ex(s):
    s = (s or '').replace('’', "'").replace('‘', "'").replace('“', '"').replace('”', '"').replace('…', '...')
    return re.sub(r'\s+', ' ', s).strip()


def loose(s): return re.sub(r'[^a-z0-9]', '', ex(s).lower())


def lev(a, b):
    if a == b: return 0
    if not a or not b: return len(a or b)
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1): cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


def score(R, filt, field):
    n = lo = wd = ed = tot = 0; ms = []
    for k, r in R['items'].items():
        t = T.get(k)
        if not t or not filt(t): continue
        n += 1
        g = r.get(field) if r.get(field) is not None else r.get('text', '')
        got, want = ex(g.replace('\n', ' ')), ex(t['text'])
        lo += loose(got) == loose(want)
        wd += re.findall(r'[a-z0-9]+', got.lower()) == re.findall(r'[a-z0-9]+', want.lower())
        ed += lev(got, want); tot += len(want)
        if r.get('ms') is not None: ms.append(r['ms'])
    ms.sort()
    return dict(n=n, kho=lo / n, words=wd / n, cer=ed / max(1, tot), ms50=st.median(ms) if ms else None,
                ms90=ms[int(len(ms) * 0.9)] if ms else None) if n else None


SLICES = [('Tat ca', lambda t: True), ('Phu de', lambda t: t['set'] == 'sub'), ('Chu man hinh', lambda t: t['set'] == 'screen'),
          ('720p', lambda t: t['res'] == 720), ('1080p', lambda t: t['res'] == 1080), ('Chu nho', lambda t: t['px'] <= 26),
          ('Chu trang khong vien', lambda t: t['style'] == 'plain')]
RES = {m: json.load(open(os.path.join(RD, m + '.json'))) for m in MODELS}
common = set.intersection(*[set(R['items']) for R in RES.values()])
T = {k: v for k, v in T.items() if k in common}
print('pictures read by every reader:', len(T))
out = {}
for m in MODELS:
    R = RES[m]
    out[m] = {nm: score(R, f, 'app') for nm, f in SLICES}
    out[m]['_init_ms'] = R.get('init_ms'); out[m]['_raw'] = score(R, lambda t: True, 'text')
for nm, _ in SLICES:
    print('==', nm)
    for m in MODELS:
        s = out[m][nm]
        if s: print(f"  {m:8s} n={s['n']:3d} khop-kho={s['kho']*100:5.1f}%  dung-tu={s['words']*100:5.1f}%  loi-ky-tu={s['cer']*100:5.2f}%  ms50={s['ms50']} ms90={s['ms90']}")
json.dump(out, open(os.path.join(RD, 'summary.json'), 'w'), indent=1)
