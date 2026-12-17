# Read-only: prints the first lines of the story (part 0) and checks how the voice store answers for them.
import json, glob, hashlib, re, unicodedata, urllib.request, urllib.parse, time
def norm(t): return re.sub(r'\s+', ' ', unicodedata.normalize('NFC', t or '')).strip()
def lhash(t): return hashlib.sha256(norm(t).encode('utf-8')).hexdigest()[:16]
f = [p for p in glob.glob('**/*.json', recursive=True) if 'run.json' not in p and 'demo' not in p and '.github' not in p]
print('files', f)
lines = None
for p in f:
    try:
        d = json.load(open(p, encoding='utf-8'))
        if isinstance(d, list) and len(d) > 1000: lines = d; print('using', p, len(d)); break
    except Exception as e: print(p, e)
n = len(lines); nwin = (n + 59) // 60
print('nwin', nwin, 'part0 windows', sum(1 for w in range(nwin) if w * 200 // nwin == 0))
for i, x in enumerate(lines[:400]):
    print(i, '|', x.get('who', ''), '|', x['en'][:90], '|', x['vi'][:90])
g = urllib.parse.quote('grand theft auto vi')
for i in (0, 1, 2, 5, 50, 150, 300, 2000):
    u = 'https://hongsub-voice.nvhnhi96.workers.dev/a/' + g + '/' + lhash(lines[i]['vi'])
    for k in range(2):
        try:
            r = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'HongSub-look/1.0'}), timeout=30)
            b = r.read(); print(i, k, r.status, len(b), {h: r.headers.get(h) for h in ('cf-cache-status', 'age', 'cache-control', 'cf-ray')})
        except Exception as e: print(i, k, 'err', e)
        time.sleep(1)
