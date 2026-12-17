# Read-only on the stores: takes the opening of GTA VI (part 0, already voiced with ZeroTTS 16/12), finds the stretch
# where Jason and Lucia are named most, downloads its clips from the shared voice store and joins them into one mp3.
import json, hashlib, re, unicodedata, urllib.request, urllib.parse, subprocess, os, time
def norm(t): return re.sub(r'\s+', ' ', unicodedata.normalize('NFC', t or '')).strip()
def lhash(t): return hashlib.sha256(norm(t).encode('utf-8')).hexdigest()[:16]
lines = json.load(open('lines.json', encoding='utf-8'))
n = len(lines); nwin = (n + 59) // 60
end0 = 60 * sum(1 for w in range(nwin) if w * 200 // nwin == 0)
print('lines', n, 'part 0 = lines 0..', end0)
for i, x in enumerate(lines[:200]): print(i, '|', x['en'][:100], '|', x['vi'][:100])
L = 20
name = lambda x: 1 if re.search(r'\b(jason|lucia|jase|luce)\b', x['en'], re.I) else 0
best = max(range(0, min(end0, n) - L), key=lambda s: (sum(name(x) for x in lines[s:s + L]), -s))
print('best stretch', best, best + L)
os.makedirs('out', exist_ok=True); os.makedirs('clips', exist_ok=True)
g = urllib.parse.quote('grand theft auto vi'); files = []; txt = []
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=24000:cl=mono', '-t', '0.45', '-b:a', '40k', 'clips/gap.mp3'], check=True)
for i in range(best, best + L):
    x = lines[i]; u = 'https://hongsub-voice.nvhnhi96.workers.dev/a/' + g + '/' + lhash(x['vi'])
    try:
        b = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'HongSub-look/1.0'}), timeout=30).read()
    except Exception as e: print(i, 'no clip', e); continue
    p = 'clips/%04d.mp3' % i; open(p, 'wb').write(b); files += [p, 'clips/gap.mp3']; txt.append('%d | %s | %s' % (i, x['en'], x['vi']))
    print(i, len(b), x['vi'][:80]); time.sleep(0.2)
open('clips/list.txt', 'w').write(''.join("file '%s'\n" % os.path.basename(f) for f in files))
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', 'clips/list.txt', '-ac', '1', '-ar', '24000', '-b:a', '64k', 'out/doan-mo-dau.mp3'], check=True)
open('out/doan-mo-dau.txt', 'w', encoding='utf-8').write('\n'.join(txt) + '\n')
print(open('out/doan-mo-dau.txt', encoding='utf-8').read())
