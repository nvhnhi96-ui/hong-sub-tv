# 28/12/2026: the clips the app would play for "Okay. I'm done." (3 rows of tl) and the clip it plays now, fetched from
# the voice store by their hashes only (voicekho/fetch28spec.json: no text). They leave this job only encrypted with
# voicekho/nghe27.pub.pem (for the shop's preview page).
import json, os, hashlib, subprocess, secrets, urllib.request, urllib.parse
D = os.path.dirname(os.path.abspath(__file__)); spec = json.load(open(os.path.join(D, 'fetch28spec.json')))
H = 'https://hongsub-voice.nvhnhi96.workers.dev'; g = spec['game']; gq = urllib.parse.quote(g)
def get(u):
    try:
        with urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'hongsub-check'}), timeout=30) as r: return r.status, r.read()
    except urllib.error.HTTPError as e: return e.code, b''
st, b = get(H + '/g?game=' + gq); info = json.loads(b or b'{}'); print('store', st, {k: info.get(k) for k in ('n', 'at')})
at = info.get('at'); roles = {}
if at:
    st, b = get(H + '/a/' + gq + '/' + hashlib.sha256(('#vai|' + str(at)).encode()).hexdigest()[:16])
    try: roles = json.loads(b).get('r', {})
    except Exception: roles = {}
    print('role list', st, len(roles), 'lines')
for h in spec['roleRows']: print('roles of', h, roles.get(h))
os.makedirs('/tmp/c', exist_ok=True); got = {}
for c in spec['clips']:
    st, b = get(H + '/a/' + gq + '/' + c['h']); ok = st == 200 and len(b) > 200
    print(('HAS ' if ok else 'none'), c['h'], c['n'], st, len(b))
    if ok: open('/tmp/c/' + c['h'], 'wb').write(b); got[c['h']] = {'n': c['n'], 'size': len(b)}
json.dump({'got': got, 'roles': {h: roles.get(h) for h in spec['roleRows']}}, open('/tmp/c/index.json', 'w'))
os.makedirs('enc', exist_ok=True); k = secrets.token_hex(32)
subprocess.run(['tar', 'czf', '/tmp/clips28.tgz', '-C', '/tmp/c', '.'], check=True)
subprocess.run(['openssl', 'enc', '-aes-256-cbc', '-pbkdf2', '-salt', '-pass', 'pass:' + k, '-in', '/tmp/clips28.tgz', '-out', 'enc/clips28.tgz.enc'], check=True)
subprocess.run(['openssl', 'pkeyutl', '-encrypt', '-pubin', '-inkey', os.path.join(D, 'nghe27.pub.pem'), '-out', 'enc/key28.enc'], input=k.encode(), check=True)
