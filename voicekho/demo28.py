# 28/12/2026, read-only preview for the shop owner: the 3 rows of the per-line table (tl) that the app would pick for
# "Okay. I'm done.", voiced the way the named run voices them (same voices, same expression effects). Nothing is written
# to the voice store or the kho. The spec holds only hashes; the clips leave this job only encrypted (nghe27.pub.pem).
import os, sys, json, subprocess
D = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D); sys.path.insert(0, os.path.join(D, '..', 'voices'))
import build27 as B, soundfile as sf
spec = json.load(open(os.path.join(D, 'demo28spec.json'))); K = B.kho(); V = B.Voices(); os.makedirs('/tmp/o', exist_ok=True)
for s in spec:
    if s['h'] not in K: print('MISSING', s['n']); continue
    w = V.say(K[s['h']], s['v'], 1)
    if B.FX.get(s['e']): w = B.ff(w, B.FX[s['e']]())
    sf.write('/tmp/o/%s.wav' % s['n'], w, B.SR)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', '/tmp/o/%s.wav' % s['n'], '-ac', '1', '-b:a', '96k', '/tmp/o/%s.mp3' % s['n']], check=True)
    os.remove('/tmp/o/%s.wav' % s['n']); print('CLIP', s['n'], 'sec %.2f' % (len(w) / B.SR))
subprocess.run(['tar', 'czf', '/tmp/demo28.tgz', '-C', '/tmp/o', '.'], check=True)
B.encrypt(['/tmp/demo28.tgz'], 'enc', 'demo28')
