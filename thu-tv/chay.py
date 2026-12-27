#!/usr/bin/env python3
"""The TV app on a made-up Android TV (emulator), driven with the very messages Hóng Sub sends. Only on the test branch.
python3 chay.py <label> <apk> <new 0|1>   ->  out/<label>_*.png, out/<label>.json"""
import base64, functools, http.client, http.server, json, os, random, re, struct, subprocess, sys, threading, time, urllib.request, zlib
L, APK, NEW = sys.argv[1], sys.argv[2], sys.argv[3] == '1'
D = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(os.getcwd(), 'out'); os.makedirs(OUT, exist_ok=True)
P = 'store.honggame.hongsubtv'; R = {'ban': L}
def adb(*a, t=60, raw=False):
    r = subprocess.run(['adb', *a], capture_output=True, timeout=t); return r.stdout if raw else (r.stdout + r.stderr).decode('utf-8', 'replace').strip()
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(s, *a): pass
threading.Thread(target=http.server.ThreadingHTTPServer(('0.0.0.0', 9000), functools.partial(Q, directory=D)).serve_forever, daemon=True).start()
LOG = []   # the TV's own diary, as it comes back with every answer
def post(o, t=8):
    o = {k: v for k, v in o.items() if v is not None}; t0 = time.time()
    q = urllib.request.Request('http://127.0.0.1:8765/sub', json.dumps(o).encode(), {'Content-Type': 'application/json'})
    j = json.loads(urllib.request.urlopen(q, timeout=t).read()); [LOG.append(x) for x in str(j.get('tl', '')).split(' | ') if x[2:3] == ':' and x not in LOG]; j['_ms'] = round((time.time() - t0) * 1000, 1); return j
KC = None
def keep(o):   # as the computer sends the colours: one connection kept open
    global KC; o = {k: v for k, v in o.items() if v is not None}; b = json.dumps(o).encode(); t0 = time.time()
    for k in (0, 1):
        try:
            if KC is None: KC = http.client.HTTPConnection('127.0.0.1', 8765, timeout=6)
            KC.request('POST', '/sub', b, {'Content-Type': 'application/json', 'X-HS-Keep': '1'}); j = json.loads(KC.getresponse().read()); break
        except Exception:
            KC = None
            if k: raise
    j['_ms'] = round((time.time() - t0) * 1000, 1); return j
def pss():
    t = adb('shell', 'dumpsys', 'meminfo', P); g = lambda k: int((re.search(k + r':?\s+(\d+)', t) or [0, 0])[1]); return {'tong': round(g('TOTAL PSS') / 1024, 1) or round(g('TOTAL') / 1024, 1), 'java': round(g('Java Heap') / 1024, 1), 'native': round(g('Native Heap') / 1024, 1), 'do_hoa': round(g('Graphics') / 1024, 1)}
def shot(n): open(f'{OUT}/{L}_{n}.png', 'wb').write(adb('exec-out', 'screencap', '-p', raw=True))
def nen(n): adb('shell', 'am', 'start', '-n', 'store.thu.nen/.A', '--es', 'u', f'http://10.0.2.2:9000/{n}.jpg'); time.sleep(2.0)
adb('shell', 'am', 'force-stop', P); print(adb('uninstall', P)); print(adb('install', '-r', '-g', APK, t=240))
print(adb('shell', 'appops', 'set', P, 'SYSTEM_ALERT_WINDOW', 'allow')); adb('logcat', '-c')
print(adb('shell', 'am', 'start', '-n', P + '/.MainActivity')); time.sleep(5); adb('forward', 'tcp:8765', 'tcp:8765'); nen('mot_dong'); time.sleep(12); shot('mo')
R['ping'] = json.loads(urllib.request.urlopen('http://127.0.0.1:8765/ping', timeout=10).read()); print(R['ping'])
R['luong'] = len(adb('shell', f'ls /proc/$(pidof {P})/task').split()); R['mem_mo'] = pss(); print('mem', R['mem_mo'], 'luong', R['luong'])
def hong(t, v, b):   # what the TV said when something goes wrong here
    import traceback; traceback.print_exception(t, v, b); print('LOI TV ----'); print(adb('shell', 'pidof', P)); print(adb('logcat', '-d', '-b', 'crash')[-6000:]); print('\n'.join(l for l in adb('logcat', '-d').split('\n') if 'hongsub' in l or 'DEBUG' in l or 'lowmemory' in l or 'AndroidRuntime' in l)[-9000:])
sys.excepthook = hong
J = json.load(open(D + '/tin.json')); T = J['cau']; Z = J['o']; sid = 100; n = 0; M = {}
def sub(m, **k):
    global sid; sid += 1; o = dict(m); o.update(sid=sid, mid='m%d%d' % (sid, int(time.time()))); o.update(k); return post(o)
def er(m, **k):
    global n; n += 1; o = dict(m); o.pop('ah', None); o.update(n=n, sid=sid); o.update(k); return keep(o)
def va(m):   # the strokes, then the newest colours
    a = er(m['er'][1]); return er(m['mau'][1]) if m.get('mau') else a
for m in T:
    nen(m['name']); shot(m['name'] + '_goc'); a = sub(m['sub'][1]); b = va(m) if NEW else None; time.sleep(0.9); shot(m['name']); M[m['name']] = [a['_ms'], b and b['_ms'], b and b.get('ers'), a.get('tl', '')[:200]]; post({'kind': 'clr', 'vi': '', 'sid': sid}); time.sleep(.3)
R['cau'] = M; R['mem_sau_cau'] = pss()
# a line whose patch never comes: it stands without one, no band (27/12/2026)
if NEW: m = T[-1]; nen(m['name']); sub(m['sub'][1]); time.sleep(3.6); shot('khong_mieng'); va(m); time.sleep(.6); shot('co_mieng_lai')
if NEW:   # the strokes of a line that is still on its way; its colours alone after the app forgot the strokes; the game took the line away
    post({'kind': 'clr', 'vi': '', 'sid': sid}); time.sleep(.5); m = T[2]; nen(m['name']); er(m['er'][1], ah=1); time.sleep(.5); shot('truoc_cau'); sub(m['sub'][1]); time.sleep(.6); shot('truoc_cau_co_cau'); post({'kind': 'clr', 'vi': '', 'sid': sid}); time.sleep(.5); shot('sau_cau')
    er(m['er'][1], ah=1); time.sleep(5); shot('het_han'); c = dict(m['er'][1]); c.pop('im'); c['c'] = m['er'][1]['im'].split(':')[2]; c['k'] = 987654; R['hoi_lai_net'] = sub(m['sub'][1]) and er(c).get('ern'); er({'kind': 'er', 'vi': '', 'snd': c['snd'], 'off': 1}); time.sleep(2.2); shot('khong_net_nao')
if NEW:   # "Dải nền che chữ gốc" as Hóng Sub lays it out: the newest line in its black band, the ones before it dim above it; then a line over a patch again
    m = next(q for q in T if q['name'] == 'thoai_don'); o = json.loads(json.dumps(m['sub'][1])); [o.pop(k, None) for k in ('cer', 'cew')]; ly = o['lay']; nw = [p for p in ly['r'] if p[6]] or ly['r'][-2:]; fz = nw[-1][3]
    x0 = min(p[0] for p in nw); x1 = max(p[0] + p[2] for p in nw); y0 = min(p[1] for p in nw) - fz * 1.05; y1 = max(p[1] for p in nw) + fz * .3; ly.update(o=.09, g=.12, bd=[round(x0 - fz * 6.4, 1), round(y0 - fz * .78, 1), round(x1 - x0 + fz * 12.8, 1), round(y1 - y0 + fz * 1.56, 1), fz])
    post({'kind': 'clr', 'vi': '', 'sid': sid}); time.sleep(.5); nen(m['name']); R['dai_nen'] = [post({'kind': 'ping', 'vi': ''}).get('er'), sub(o)['_ms']]; time.sleep(1.2); shot('dai_nen_theo_app'); sub(m['sub'][1]); va(m); time.sleep(1); shot('sau_dai_nen')
# how long a line takes to be on the screen, alone and with five patches a second
def appear(k):
    s = sub(T[k % len(T)]['sub'][1]); t0 = time.time() - s['_ms'] / 1000
    while time.time() - t0 < 4:
        j = post({'kind': 'hb', 'hb': 3, 'vi': ''})
        if 've sid %d ' % sid in j.get('tl', ''): return round((time.time() - t0) * 1000)
        time.sleep(.01)
    return None
md = lambda l: sorted(x for x in l if x is not None)[len(l) // 2] if any(x is not None for x in l) else None
A = [];
for k in range(16): A.append(appear(k)); time.sleep(.5)
R['hien_cau_ms'] = {'giua': md(A), 'lau_nhat': max(x or 0 for x in A)}
if NEW:
    stop = []; E = []
    def flow():
        k = 0
        while not stop:
            t0 = time.time()
            try:
                m = T[k // 30 % len(T)]; o = dict(m['er'][1])
                if k % 30: o.pop('im'); g = m['er'][1]['im'].split(':')[2]; o['c'] = base64.b64encode(bytes(max(0, min(255, x + (k % 7 - 3) * 6)) for x in base64.b64decode(g))).decode()   # the strokes once, then the colours of a moving scene
                E.append(er(o)['_ms'])
            except Exception as e: E.append(None)
            k += 1; time.sleep(max(0, .1 - (time.time() - t0)))
    th = threading.Thread(target=flow); th.start(); B = []
    for k in range(24): B.append(appear(k)); time.sleep(.7)
    stop.append(1); th.join(); j = er(T[0]['er'][1]); R['hien_cau_co_mieng_ms'] = {'giua': md(B), 'lau_nhat': max(x or 0 for x in B)}; R['mieng'] = {'gui': len(E), 'tra_loi_giua': md(E), 'lau_nhat': max(x or 0 for x in E), 'ers': j.get('ers')}
R['mem_sau_mieng'] = pss(); post({'kind': 'clr', 'vi': '', 'sid': sid + 1})
# the screen texts without boxes, as sent: menu, messages, a mission over scenery; hidden while the list rolls
if NEW:
    for a in Z:
        nen(a); R['mem_truoc_' + a] = pss(); t0 = time.time(); [post(dict(z, mid='z%s%d' % (a, i), snd='x')) for i, z in enumerate(Z[a])]; R['gui_' + a + '_ms'] = round((time.time() - t0) * 1000); time.sleep(1); shot(a); R['mem_' + a] = pss()
        if a == 'gta_settings': post({'kind': 'zone', 'zhid': 1, 'vi': ''}); time.sleep(.4); shot('menu_dang_cuon'); post({'kind': 'zone', 'zhid': 0, 'vi': ''}); time.sleep(.4); shot('menu_dung_lai')
        post({'kind': 'hb', 'hb': 3, 'vi': '', 'fsn': 0}); time.sleep(1.2); R['mem_roi_' + a] = pss()
# the screen text: 5 menus of 60 boxes each as pictures, new names every time as a run of menus leaves them, then the menu is closed
def png(w, h, c):
    r = b''.join(b'\0' + bytes(c) * w for _ in range(h)); k = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d)); return 'data:image/png;base64,' + base64.b64encode(b'\x89PNG\r\n\x1a\n' + k(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)) + k(b'IDAT', zlib.compress(r)) + k(b'IEND', b'')).decode()
z = [png(620, 64, (40 + i * 30, 90, 160, 230)) for i in range(5)]
for a in range(5):
    for i in range(60): post({'kind': 'zone', 'zid': 'z%d_%d' % (a, i), 'vi': 'x', 'x': .05 + (i % 3) * .31, 'y': .02 + (i // 3) * .048, 'w': .29, 'h': .04, 'zimg': z[a], 'zix': .05 + (i % 3) * .31, 'ziy': .02 + (i // 3) * .048, 'ziw': .29, 'zih': .04})
    if a == 0: time.sleep(1); R['mem_1_menu'] = pss()
time.sleep(1.5); R['mem_5_menu'] = pss(); shot('menu'); R['o_con'] = post({'kind': 'hb', 'hb': 3, 'vi': ''}).get('tl', '')[:420]
post({'kind': 'zone', 'zclr': 1, 'vi': ''}); time.sleep(1); adb('shell', 'am', 'send-trim-memory', P, 'RUNNING_LOW'); time.sleep(6); R['mem_dong_menu'] = pss()
# reading aloud: the voice opens at the first word of it
post({'kind': 'ctl', 'vi': '', 'speak': True, 'rd': True}); sub(T[0]['sub'][1], speak=True, rd=True); time.sleep(6); R['luong_cuoi'] = len(adb('shell', f'ls /proc/$(pidof {P})/task').split())
# started afresh again and again, a line with its patch at once each time: does it ever fall over?
R['chet'] = 0
if NEW:
    for k in range(8):
        adb('shell', 'am', 'force-stop', P); time.sleep(1); adb('shell', 'am', 'start', '-n', P + '/.MainActivity')
        for i in range(60):
            try: urllib.request.urlopen('http://127.0.0.1:8765/ping', timeout=3).read(); break
            except Exception: time.sleep(.5)
        nen(T[k % len(T)]['name'])
        try:
            for i in range(4): m = T[(k + i) % len(T)]; sub(m['sub'][1]); va(m); time.sleep(.9); (shot('lai') if i == 1 else None); post({'kind': 'clr', 'vi': '', 'sid': sid}); time.sleep(.2)
        except Exception as e:
            R['chet'] += 1; print('CHET lan', k, 'cau', i, e, 'pid', adb('shell', 'pidof', P)); print(adb('logcat', '-d', '-b', 'crash')[-3000:]); print('\n'.join(l for l in adb('logcat', '-d').split('\n') if 'hongsub' in l or 'lowmemory' in l or 'am_kill' in l)[-5000:])
    print('KHOI DONG LAI 8 lan, chet', R['chet'])
post({'kind': 'hb', 'hb': 3, 'vi': ''}); R['nhat_ky'] = LOG; R['loi'] = [l for l in adb('logcat', '-d', '-s', 'AndroidRuntime:E', 'System.err:W').split('\n') if P in l or 'Exception' in l][:20]; R['song'] = bool(adb('shell', 'pidof', P))
json.dump(R, open(f'{OUT}/{L}.json', 'w'), ensure_ascii=False, indent=1); print(json.dumps(R, ensure_ascii=False, indent=1))
