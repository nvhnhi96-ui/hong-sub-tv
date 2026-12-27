#!/usr/bin/env python3
"""27/12/2026 12:17, the shop: "vẫn còn mảnh này" (a dark line round every patch of a menu on a BRAVIA with HDR on). The pictures of a menu as the build before and
this one send them, put up by the TV app; taken over black and over grey, so the very colours and clearness it hands to the TV are known. Then what the
TV makes of them (gia_tv.py). python3 mep.py <apk>"""
import base64, functools, http.server, io, json, os, subprocess, sys, threading, time, urllib.request
import cv2, numpy as np
from PIL import Image
D = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D); import gia_tv
OUT = os.path.join(os.getcwd(), 'out'); os.makedirs(OUT, exist_ok=True); P = 'store.honggame.hongsubtv'
def adb(*a, t=240, raw=False):
    r = subprocess.run(['adb', *a], capture_output=True, timeout=t); return r.stdout if raw else (r.stdout + r.stderr).decode('utf-8', 'replace').strip()
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(s, *a): pass
threading.Thread(target=http.server.ThreadingHTTPServer(('0.0.0.0', 9002), functools.partial(Q, directory=D)).serve_forever, daemon=True).start()
def post(o): return json.loads(urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8765/sub', json.dumps(o).encode(), {'Content-Type': 'application/json'}), timeout=8).read())
def shot(): return np.array(Image.open(io.BytesIO(adb('exec-out', 'screencap', '-p', raw=True))).convert('RGB')).astype(np.float32)
def nen(n): adb('shell', 'am', 'start', '-n', 'store.thu.nen/.A', '--es', 'u', f'http://10.0.2.2:9002/{n}.jpg'); time.sleep(2.5)
adb('shell', 'am', 'force-stop', P); adb('uninstall', P); print(adb('install', '-r', '-g', sys.argv[1])); adb('shell', 'appops', 'set', P, 'SYSTEM_ALERT_WINDOW', 'allow'); adb('shell', 'am', 'start', '-n', P + '/.MainActivity'); time.sleep(5); adb('forward', 'tcp:8765', 'tcp:8765'); nen('den'); time.sleep(12)
J = json.load(open(D + '/mep.json')); print('er', post({'kind': 'ping', 'vi': ''}).get('er')); R = {}; nen('den'); den0 = shot(); nen('xam'); xam0 = shot()
def khop(Z):   # what it should hand over
    p = np.zeros((1080, 1920, 3), np.float32); a = np.zeros((1080, 1920), np.float32)
    for z in Z:
        im = np.array(Image.open(io.BytesIO(base64.b64decode(z['zimg'].split(',')[1]))).convert('RGBA')).astype(np.float32); al = im[..., 3] / 255; q = gia_tv.plain(im[..., :3], al, z.get('np', 0)); h, w = al.shape; x, y = round(z['zix'] * 1920), round(z['ziy'] * 1080); X0, Y0, X1, Y1 = max(0, x), max(0, y), min(1920, x + w), min(1080, y + h)
        q = q[Y0 - y:Y1 - y, X0 - x:X1 - x]; al = al[Y0 - y:Y1 - y, X0 - x:X1 - x]; p[Y0:Y1, X0:X1] = q + (1 - al[..., None]) * p[Y0:Y1, X0:X1]; a[Y0:Y1, X0:X1] = al + (1 - al) * a[Y0:Y1, X0:X1]
    return np.minimum(p, 255), a
for k, Z in J.items():
    t0 = time.time(); [post(dict(z, mid=k + z['zid'], snd='x')) for z in Z]; ms = (time.time() - t0) * 1000 / len(Z); nen('den'); A = shot(); nen('xam'); G = shot()
    p, al = khop(Z); a = np.clip(1 - (G - A).mean(2) / np.maximum(1, xam0 - den0).mean(2), 0, 1); full = A.max(2) > 174; a[full] = al[full]   # a bright colour over grey is cut at 255: its clearness cannot be measured there, taken as sent
    on = cv2.dilate((al > 0).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    d = np.abs(A - p).max(2)[on]; e = np.abs(a - al)[on]; R[k] = {'gui_ms': round(ms), 'mau_lech_giua': float(np.median(d)), 'mau_lech_99': float(np.percentile(d, 99)), 'trong_lech_99': round(float(np.percentile(e, 99)), 3)}
    wy, wx = np.where((np.abs(A - p).max(2) > 40) & on); R[k]['cho_lech'] = [int(len(wy)), [[int(wx[i]), int(wy[i]), A[wy[i], wx[i]].astype(int).tolist(), p[wy[i], wx[i]].astype(int).tolist(), round(float(al[wy[i], wx[i]]), 2)] for i in np.linspace(0, len(wy) - 1, 8).astype(int)] if len(wy) else []]
    np.savez_compressed(f'{OUT}/mep_{k}.npz', p=A.astype(np.uint8), a=(a * 255).astype(np.uint8))
    g = np.array(Image.open(f"{D}/{'sens' if k.startswith('sens') else 'gta_settings'}.jpg").convert('RGB').resize((1920, 1080))).astype(np.float32); tv = gia_tv.tv(A, a, g); c = tv[500:1100, 200:1267] if k.startswith('sens') else tv[60:660, 300:1367]
    Image.fromarray(c.astype(np.uint8)).save(f'{OUT}/mep_{k}.png'); post({'kind': 'zone', 'zclr': 1, 'vi': ''}); time.sleep(.6)
# the patch of a subtitle line, its strokes and colours told the three ways, over black (the colours as handed over) and over its scene as the TV shows it
T = json.load(open(D + '/tin.json'))['cau']; m = next(q for q in T if q['name'] == 'canh_toi') if any(q['name'] == 'canh_toi' for q in T) else T[0]; sid = 900
for n in (0, 1, 2):
    sid += 1; post(dict(m['sub'][1], sid=sid, mid='mm%d' % sid)); e = dict(m['er'][1], n=2000 + n * 10, sid=sid, np=n); e.pop('ah', None); e['k'] = 7000 + n; post(e); time.sleep(.6); nen('den'); A = shot(); post(e | {'n': 2001 + n * 10}); nen('xam'); G = shot(); a = np.clip(1 - (G - A).mean(2) / np.maximum(1, xam0 - den0).mean(2), 0, 1); a[A.max(2) > 174] = 1
    g = np.array(Image.open(f"{D}/{m['name']}.jpg").convert('RGB').resize((1920, 1080))).astype(np.float32); y, x = np.where(a > .1); R['thoai_np%d' % n] = [int(len(y)), [int(v) for v in (x.min(), y.min(), x.max(), y.max())] if len(y) else None, float(A.max())]
    if len(y): Y = max(0, int(y.min()) - 40); X = max(0, (int(x.min()) + int(x.max())) // 2 - 420); Image.fromarray(gia_tv.tv(A, a, g)[Y * 2:Y * 2 + 720, X * 2:X * 2 + 1280].astype(np.uint8)).save(f'{OUT}/mep_thoai_np{n}.png')
    post({'kind': 'clr', 'vi': '', 'sid': sid}); time.sleep(.5)
print('MEP', json.dumps(R)); json.dump(R, open(f'{OUT}/mep.json', 'w')); print(adb('logcat', '-d', '-s', 'AndroidRuntime:E')[-1500:]); adb('forward', '--remove', 'tcp:8765')
