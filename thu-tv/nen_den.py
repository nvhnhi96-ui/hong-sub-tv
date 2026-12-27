#!/usr/bin/env python3
"""27/12/2026, the shop: "đang chọn xóa chữ nhưng vẫn bị hiện dải nền". A line stands over its patch, then a mission text comes; a line whose
patch never comes. With the build before and this one, each with the very messages its own Hóng Sub sent. python3 nen_den.py <truoc|moi> <apk>"""
import functools, http.server, json, os, subprocess, sys, threading, time, urllib.request
B, APK = sys.argv[1:3]; D = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(os.getcwd(), 'out'); os.makedirs(OUT, exist_ok=True); P = 'store.honggame.hongsubtv'
def adb(*a, t=240, raw=False):
    r = subprocess.run(['adb', *a], capture_output=True, timeout=t); return r.stdout if raw else (r.stdout + r.stderr).decode('utf-8', 'replace').strip()
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(s, *a): pass
threading.Thread(target=http.server.ThreadingHTTPServer(('0.0.0.0', 9001), functools.partial(Q, directory=D)).serve_forever, daemon=True).start()
def post(o):
    j = json.loads(urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8765/sub', json.dumps({k: v for k, v in o.items() if v is not None}).encode(), {'Content-Type': 'application/json'}), timeout=8).read()); LOG.extend(x for x in str(j.get('tl', '')).split(' | ') if x and x not in LOG); return j
def shot(n): open(f'{OUT}/nen_{B}_{n}.png', 'wb').write(adb('exec-out', 'screencap', '-p', raw=True))
def nen(n): adb('shell', 'am', 'start', '-n', 'store.thu.nen/.A', '--es', 'u', f'http://10.0.2.2:9001/{n}.jpg'); time.sleep(2.0)
LOG = []; J = json.load(open(D + '/nen_den.json'))[B]; sid = 500; n = 0
adb('shell', 'am', 'force-stop', P); adb('uninstall', P); print(adb('install', '-r', '-g', APK)); adb('shell', 'appops', 'set', P, 'SYSTEM_ALERT_WINDOW', 'allow'); adb('shell', 'am', 'start', '-n', P + '/.MainActivity'); time.sleep(5); adb('forward', 'tcp:8765', 'tcp:8765'); nen('nen_h9'); time.sleep(10)
def cau(k):
    global sid, n; sid += 1; n += 1; post(dict(J[k]['sub'], sid=sid, mid='q%d' % sid)); e = dict(J[k]['er'], n=n, sid=sid); e.pop('ah', None); post(e)
def nv(i): post(dict(J['zone'], mid='z%d' % i, vi='Tiếp tục tua-bin', x=.03, y=.05, w=.2, h=.04))
for i, k in enumerate(('h9', 'h10')):
    nen('nen_' + k); cau(k); time.sleep(1.0); shot(k + '_1_truoc_nhiem_vu'); nv(i); time.sleep(.8); shot(k + '_2_sau_nhiem_vu'); post({'kind': 'clr', 'vi': '', 'sid': sid, 'snd': J[k]['sub'].get('snd')}); time.sleep(.4)
time.sleep(3.2); nen('nen_h10'); sid += 1; post(dict(J['h10']['sub'], sid=sid, mid='q%d' % sid)); time.sleep(2.4); shot('h10_3_khong_mieng')
print(json.dumps(LOG, ensure_ascii=False, indent=1)); json.dump(LOG, open(f'{OUT}/nen_{B}.json', 'w'), ensure_ascii=False)
adb('forward', '--remove', 'tcp:8765')
