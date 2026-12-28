# 28/12/2026, read-only preview for the shop owner: the 3 rows of the per-line table (tl) that the app would pick for
# "Okay. I'm done.", voiced the way the named run voices them (same voices, same expression effects). Nothing is written
# to the voice store or the kho. These wordings are only in tl, which the kho does not give to GitHub yet, so the text
# comes in encrypted: this job makes a key pair that lives only in this job, posts the public half on branch
# kiem-tra-giong (voicekho/nghe28/job.pub.pem), and waits for voicekho/nghe28/text.enc (AES key wrapped with that public
# key). The clips leave this job only encrypted with nghe27.pub.pem.
import os, sys, json, subprocess, time, tempfile
D = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D); sys.path.insert(0, os.path.join(D, '..', 'voices'))
import build27 as B, soundfile as sf
def sh(*a, **k): return subprocess.run(a, check=True, **k)
T = tempfile.mkdtemp(); sh('openssl', 'genpkey', '-algorithm', 'RSA', '-pkeyopt', 'rsa_keygen_bits:3072', '-out', T + '/p.pem')
sh('openssl', 'pkey', '-in', T + '/p.pem', '-pubout', '-out', T + '/pub.pem')
G = ['git', '-C', T + '/r']
sh('git', 'clone', '-q', '--depth', '1', '-b', 'kiem-tra-giong', 'https://x-access-token:%s@github.com/%s.git' % (os.environ['GH_TOKEN'], os.environ['GITHUB_REPOSITORY']), T + '/r')
sh(*G, 'config', 'user.name', 'github-actions[bot]'); sh(*G, 'config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com')
os.makedirs(T + '/r/voicekho/nghe28', exist_ok=True); sh('cp', T + '/pub.pem', T + '/r/voicekho/nghe28/job.pub.pem')
sh(*G, 'add', '-A'); sh(*G, 'commit', '-qm', 'Khóa tạm của job giọng mẫu 28/12'); sh(*G, 'push', '-q', 'origin', 'kiem-tra-giong')
V = B.Voices(); print('READY, waiting for text')
for i in range(80):
    sh(*G, 'pull', '-q', '--rebase', 'origin', 'kiem-tra-giong')
    f = T + '/r/voicekho/nghe28/text.enc'
    if os.path.exists(f) and os.path.exists(T + '/r/voicekho/nghe28/text.key.enc'): break
    time.sleep(15)
else: sys.exit('no text came')
k = subprocess.run(['openssl', 'pkeyutl', '-decrypt', '-inkey', T + '/p.pem', '-in', T + '/r/voicekho/nghe28/text.key.enc'], check=True, capture_output=True).stdout.decode().strip()
spec = json.loads(subprocess.run(['openssl', 'enc', '-d', '-aes-256-cbc', '-pbkdf2', '-pass', 'pass:' + k, '-in', f], check=True, capture_output=True).stdout)
os.makedirs('/tmp/o', exist_ok=True)
for s in spec:
    w = V.say(s['vi'], s['v'], 1)
    if B.FX.get(s['e']): w = B.ff(w, B.FX[s['e']]())
    sf.write('/tmp/o/%s.wav' % s['n'], w, B.SR)
    sh('ffmpeg', '-loglevel', 'error', '-y', '-i', '/tmp/o/%s.wav' % s['n'], '-ac', '1', '-b:a', '96k', '/tmp/o/%s.mp3' % s['n'])
    os.remove('/tmp/o/%s.wav' % s['n']); print('CLIP', s['n'], 'sec %.2f' % (len(w) / B.SR))
sh('tar', 'czf', '/tmp/demo28.tgz', '-C', '/tmp/o', '.'); B.encrypt(['/tmp/demo28.tgz'], 'enc', 'demo28')
