"""Demo of the kho lồng tiếng for the owner: one GTA VI scene, Lucia and Jason in their ElevenLabs voices, the thugs
in the free VieNeu voice from the store, then the same thug lines in ElevenLabs to compare. Writes voicekho/demo/."""
import json, os, subprocess, hashlib, re, unicodedata, urllib.request, urllib.parse
here = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(here, 'demo'); os.makedirs(out, exist_ok=True)
cfg = json.load(open(os.path.join(here, 'demo.json'), encoding='utf-8'))
STORE = 'https://hongsub-voice.nvhnhi96.workers.dev/a/' + urllib.parse.quote('grand theft auto vi') + '/'
def h(t): return hashlib.sha256(re.sub(r'\s+', ' ', unicodedata.normalize('NFC', t)).strip().encode()).hexdigest()[:16]
def get(u, f):
    try:
        open(f, 'wb').write(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'HongSub-demo'}), timeout=60).read()); return True
    except Exception as e:
        print('miss', f, str(e)[:80]); return False
tmp = '/tmp/demo'; os.makedirs(tmp, exist_ok=True)
seq = []
def wav(src, name):
    d = os.path.join(tmp, name + '.wav'); subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', src, '-ac', '1', '-ar', '44100', d], check=True); return d
gap = os.path.join(tmp, 'gap.wav'); subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-t', '0.6', gap], check=True)
long_gap = os.path.join(tmp, 'gap2.wav'); subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-t', '1.5', long_gap], check=True)
if get(cfg['eleven']['lucia'], tmp + '/lucia.mp3'): seq += [wav(tmp + '/lucia.mp3', 'lucia'), gap]
n = 0
for i, t in enumerate(cfg['npc']):
    if get(STORE + h(t), tmp + '/npc%d.mp3' % i): seq += [wav(tmp + '/npc%d.mp3' % i, 'npc%d' % i), gap]; n += 1
print('VieNeu lines from the store:', n)
if get(cfg['eleven']['jason'], tmp + '/jason.mp3'): seq += [wav(tmp + '/jason.mp3', 'jason'), long_gap]
if get(cfg['eleven']['thug'], tmp + '/thug.mp3'): seq += [wav(tmp + '/thug.mp3', 'thug')]
lst = os.path.join(tmp, 'list.txt'); open(lst, 'w').write(''.join("file '%s'\n" % f for f in seq))
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-ac', '1', '-b:a', '96k', os.path.join(out, 'Demo long tieng GTA6.mp3')], check=True)
print('written')
