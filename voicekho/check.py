# Read-only check (24/12/2026): GTA VI kho after the new Việt hóa. Takes a random sample of lines, finds those with no
# clip in the shared voice store, and splits them into spoken lines vs menus, names and signs (by the English text).
# Writes nothing to the kho or the voice store.
import json, os, random, re, sys, time, urllib.request, urllib.parse
sys.path.insert(0, os.path.dirname(__file__))
import build
game = sys.argv[1] if len(sys.argv) > 1 else 'grand theft auto vi'
N = int(sys.argv[2]) if len(sys.argv) > 2 else 12000
lines = build.kho_lines(game); n = len(lines)
print("kho lines:", n, flush=True)
PRON = re.compile(r"\b(i|i'm|i'll|i've|you|you're|we|we're|me|my|your|our|us|he|she|they|it's|don't|can't|gonna|yeah|hey|man|what|why|how|let's)\b", re.I)
def spoken(x):
    en = x['en'].strip(); w = en.split()
    if len(w) < 3: return False
    if en.isupper(): return False
    caps = sum(1 for t in w if t[:1].isupper()) / len(w)
    if caps > 0.6 and not re.search(r'[.?!,…]$', en): return False      # Title Case names, menu labels
    return bool(PRON.search(en)) or bool(re.search(r'[.?!…]["\']?$', en))
print('kho spoken (all lines, by English text):', sum(1 for x in lines if spoken(x)))
random.seed(24); S = random.sample(range(n), min(N, n))
g = urllib.parse.quote(game); hit = 0; miss = []; err = 0
for k, i in enumerate(S):
    u = 'https://hongsub-voice.nvhnhi96.workers.dev/a/' + g + '/' + build.lhash(lines[i]['vi'])
    try: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'HongSub-check/1.0'}), timeout=10).read(64); hit += 1
    except urllib.error.HTTPError as e:
        if e.code == 404:
            miss.append(i); print('  %s|' % ('S' if spoken(lines[i]) else 'O'), lines[i]['en'][:90], '|', lines[i]['vi'][:90])
        else: err += 1
    except Exception: err += 1
    if k % 500 == 499: print(' checked', k + 1, 'hit', hit, 'miss', len(miss), 'err', err)
    time.sleep(0.01)
t = hit + len(miss); sp = [i for i in miss if spoken(lines[i])]
allsp = sum(1 for x in lines if spoken(x))
print('SAMPLE', json.dumps({'checked': len(S), 'hit': hit, 'miss': len(miss), 'err': err, 'miss_spoken': len(sp),
      'est_missing': round(n * len(miss) / max(t, 1)), 'est_missing_spoken': round(n * len(sp) / max(t, 1)), 'kho_spoken_all': allsp}))
print('SPOKEN MISSES:'); [print('  S|', lines[i]['en'][:90], '|', lines[i]['vi'][:90]) for i in sp[:80]]
print('OTHER MISSES:'); [print('  O|', lines[i]['en'][:90], '|', lines[i]['vi'][:90]) for i in [j for j in miss if j not in set(sp)][:40]]
