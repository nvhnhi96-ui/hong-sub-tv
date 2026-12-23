# Read-only check (23/12/2026): the GTA VI kho was replaced by another Việt hóa. Counts the kho's lines now, and takes a
# random sample of them to see how many still find a voice clip in the shared voice store (clips are keyed by the
# Vietnamese text, so a reworded line loses its clip). Writes nothing to the kho or the voice store.
import json, os, random, sys, time, urllib.request, urllib.parse
from collections import Counter
sys.path.insert(0, os.path.dirname(__file__))
import build
game = sys.argv[1] if len(sys.argv) > 1 else 'grand theft auto vi'
lines = build.kho_lines(game)
n = len(lines); who = [x for x in lines if x['who']]
print('kho lines (after merging same Vietnamese):', n, 'with speaker:', len(who))
print('gd values:', json.dumps(Counter(x['gd'] for x in lines).most_common(8), ensure_ascii=False))
print('speakers:', len({x['who'] for x in who}))
print('sample lines:'); [print('  ', x['who'], '|', x['en'][:70], '|', x['vi'][:70]) for x in lines[:5]]
random.seed(23); S = random.sample(range(n), min(3000, n))
g = urllib.parse.quote(game); hit = miss = err = 0; misses = []
for k, i in enumerate(S):
    u = 'https://hongsub-voice.nvhnhi96.workers.dev/a/' + g + '/' + build.lhash(lines[i]['vi']) if hasattr(build, 'lhash') else None
    if u is None:
        import hashlib, re, unicodedata
        t = re.sub(r'\s+', ' ', unicodedata.normalize('NFC', lines[i]['vi'])).strip()
        u = 'https://hongsub-voice.nvhnhi96.workers.dev/a/' + g + '/' + hashlib.sha256(t.encode('utf-8')).hexdigest()[:16]
    try:
        r = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'HongSub-check/1.0'}), timeout=30); r.read(64); hit += 1
    except urllib.error.HTTPError as e:
        if e.code == 404: miss += 1; misses.append(i)
        else: err += 1
    except Exception: err += 1
    if k % 500 == 499: print(' checked', k + 1, 'hit', hit, 'miss', miss, 'err', err)
    time.sleep(0.03)
t = hit + miss
print('SAMPLE', json.dumps({'checked': len(S), 'hit': hit, 'miss': miss, 'err': err, 'hit_pct': round(100 * hit / max(t, 1), 1),
      'est_missing_lines': round(n * miss / max(t, 1))}))
print('missing examples:'); [print('  ', lines[i]['en'][:70], '|', lines[i]['vi'][:70]) for i in misses[:8]]
