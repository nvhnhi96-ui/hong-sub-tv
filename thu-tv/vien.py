#!/usr/bin/env python3
"""29/12/2026: do the points right beside a patch keep their colour on the way through the app when they are told almost wholly clear (1 in 255)?
Over black the picture of the screen shows just what is handed over. python3 vien.py <apk>"""
import base64, functools, http.server, io, json, os, struct, subprocess, sys, threading, time, urllib.request, zlib
import numpy as np
from PIL import Image
D = os.path.dirname(os.path.abspath(__file__)); P = 'store.honggame.hongsubtv'
def adb(*a, t=240, raw=False):
    r = subprocess.run(['adb', *a], capture_output=True, timeout=t); return r.stdout if raw else (r.stdout + r.stderr).decode('utf-8', 'replace').strip()
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(s, *a): pass
threading.Thread(target=http.server.ThreadingHTTPServer(('0.0.0.0', 9002), functools.partial(Q, directory=D)).serve_forever, daemon=True).start()
def post(o): return json.loads(urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8765/sub', json.dumps(o).encode(), {'Content-Type': 'application/json'}), timeout=8).read())
def shot(): return np.array(Image.open(io.BytesIO(adb('exec-out', 'screencap', '-p', raw=True))).convert('RGB')).astype(int)
adb('shell', 'am', 'force-stop', P); adb('uninstall', P); print(adb('install', '-r', '-g', sys.argv[1])); adb('shell', 'appops', 'set', P, 'SYSTEM_ALERT_WINDOW', 'allow'); adb('shell', 'am', 'start', '-n', P + '/.MainActivity'); time.sleep(6); adb('forward', 'tcp:8765', 'tcp:8765')
adb('shell', 'am', 'start', '-n', 'store.thu.nen/.A', '--es', 'u', 'http://10.0.2.2:9002/den.jpg'); time.sleep(12)
def png(im):
    h, w = im.shape[:2]; r = b''.join(b'\0' + im[y].astype(np.uint8).tobytes() for y in range(h)); k = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    return 'data:image/png;base64,' + base64.b64encode(b'\x89PNG\r\n\x1a\n' + k(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)) + k(b'IDAT', zlib.compress(r)) + k(b'IEND', b'')).decode()
C = (100, 60, 170); G = (123, 74, 209); L = [('trong 0', 0), ('trong 1', 1), ('trong 2', 2), ('trong 5', 5), ('trong 13', 13), ('nua 128', 128)]; out = {}
for np_ in (1, 0):
    for n, (t, a) in enumerate(L):
        im = np.zeros((64, 200, 4), int); im[11:53, 11:189] = (*G, a); im[12:52, 12:188] = (*C, 255); x, y = 200 + (n % 3) * 300, 200 + (n // 3) * 120
        post({'kind': 'zone', 'zid': 'v%d' % n, 'mid': 'v%d_%d' % (np_, n), 'snd': 'x', 'vi': 'x', 'x': x / 1920, 'y': y / 1080, 'w': 200 / 1920, 'h': 64 / 1080, 'zimg': png(im), 'zix': x / 1920, 'ziy': y / 1080, 'ziw': 200 / 1920, 'zih': 64 / 1080, 'zmd': 1, 'np': np_})
    time.sleep(1.5); A = shot()
    for n, (t, a) in enumerate(L): x, y = 200 + (n % 3) * 300, 200 + (n // 3) * 120; out['np%d %s' % (np_, t)] = [A[y + 30, x + c].tolist() for c in (9, 10, 11, 12, 13)]
    post({'kind': 'zone', 'zclr': 1, 'vi': ''}); time.sleep(.6)
print('VIEN', json.dumps(out)); print(adb('logcat', '-d', '-s', 'AndroidRuntime:E')[-800:]); adb('forward', '--remove', 'tcp:8765')
