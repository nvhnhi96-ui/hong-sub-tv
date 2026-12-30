"""30/12/2026: read only. Fetch the clips that the voice server gives now for the hashes in nghe30.json (the same
request the app makes), pack them in a tar, encrypted (they read translations). Nothing is written to the store."""
import os, sys, json, io, tarfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import doan30, build27 as b27
hs = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'nghe30.json')))['h']
bk = io.BytesIO(); tf = tarfile.open(fileobj=bk, mode='w'); n = {'ok': 0, 'none': 0, 'fail': 0}
for i, h in enumerate(hs):
    b = doan30.fetch(h)
    k = 'ok' if b else ('none' if b is None else 'fail'); n[k] += 1
    if b:
        ti = tarfile.TarInfo('%03d_%s.mp3' % (i + 1, h)); ti.size = len(b); tf.addfile(ti, io.BytesIO(b))
tf.close(); open('/tmp/nghe.tar', 'wb').write(bk.getvalue())
print('NGHE30', json.dumps(n))
os.makedirs('enc', exist_ok=True); b27.encrypt(['/tmp/nghe.tar'], 'enc', 'key')
