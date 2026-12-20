# Read-only on the stores: takes Dynasty Warriors: Origins dialogue lines (lines.json of voice run 50597081787),
# picks an early 18-line stretch with both male and female speakers, downloads its clips from the shared voice
# store and joins them into one mp3. Changes nothing in the store or the app.
import json, hashlib, re, unicodedata, urllib.request, urllib.parse, subprocess, os, time
def norm(t): return re.sub(r'\s+', ' ', unicodedata.normalize('NFC', t or '')).strip()
def lhash(t): return hashlib.sha256(norm(t).encode('utf-8')).hexdigest()[:16]
def sex(x):
    g = (x.get('gd') or '').strip().lower()
    return 'M' if g in ('male', 'nam', 'm') else 'F' if g in ('female', 'nu', 'nữ', 'f') else 'U'
lines = json.load(open('lines.json', encoding='utf-8'))
print('lines', len(lines))
L = 18
def score(s):
    w = lines[s:s + L]; f = sum(sex(x) == 'F' for x in w); m = sum(sex(x) == 'M' for x in w)
    return (min(f, 5) + min(m, 5) + min(len({x['who'] for x in w}), 4), -s)
best = max(range(0, min(4000, len(lines) - L)), key=score)
print('best stretch', best, best + L, score(best))
os.makedirs('out', exist_ok=True); os.makedirs('clips', exist_ok=True)
g = urllib.parse.quote('dynasty warriors origins'); files = []; txt = []
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=24000:cl=mono', '-t', '0.45', '-b:a', '40k', 'clips/gap.mp3'], check=True)
for i in range(best, best + L):
    x = lines[i]; u = 'https://hongsub-voice.nvhnhi96.workers.dev/a/' + g + '/' + lhash(x['vi'])
    try:
        b = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'HongSub-look/1.0'}), timeout=30).read()
    except Exception as e: print(i, 'no clip', e); continue
    p = 'clips/%05d.mp3' % i; open(p, 'wb').write(b); files += [p, 'clips/gap.mp3']
    txt.append('%s (%s): %s' % (x['who'], 'nam' if sex(x) == 'M' else 'nữ' if sex(x) == 'F' else '?', x['vi']))
    print(i, len(b), x['who'], sex(x), x['vi'][:80]); time.sleep(0.2)
open('clips/list.txt', 'w').write(''.join("file '%s'\n" % os.path.basename(f) for f in files))
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', 'clips/list.txt', '-ac', '1', '-ar', '24000', '-b:a', '64k', 'out/dynasty-warriors-nghe-thu.mp3'], check=True)
open('out/dynasty-warriors-nghe-thu.txt', 'w', encoding='utf-8').write('\n'.join(txt) + '\n')
print(open('out/dynasty-warriors-nghe-thu.txt', encoding='utf-8').read())
