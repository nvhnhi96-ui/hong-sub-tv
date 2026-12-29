#!/usr/bin/env python3
"""bản 1: a button or an icon beside a label must not become letters or digits, and no real letter or digit may go. 21 drawn
sheets (ios/test/vision: 784 labels with an icon, 161 lines with real numbers and dialogue) with what Apple's own reader gave
for them (apple.json.gz, from .github/workflows/vision.yml). Run: python3 ios/test/icons.py [chromium] ios/web/index.html"""
import asyncio, base64, functools, gzip, http.server, json, pathlib, re, sys, threading
from playwright.async_api import async_playwright
BR = 'chromium' if 'chromium' in sys.argv else 'webkit'
PAGE = pathlib.Path([a for a in sys.argv[1:] if a.endswith('.html')][0]).resolve()
HERE = pathlib.Path(__file__).resolve().parent; D = HERE / 'vision'; WORDS = HERE.parent.parent / 'presets' / 'words-en.txt'


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=str(PAGE.parent)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
INIT = """window.HSIOS={port:%d,token:'x',ver:'1.0.2 (1)',ocr:1,kk:'i.1.x',run:{n:1,again:0,webKills:0,closed:-1,mem:900,memWarns:0}};
localStorage.setItem('hs_gate','{"srv":"no","ai":0}');
window.webkit={messageHandlers:{hs:{postMessage:function(m){ if(m.cmd==='ocr'){ setTimeout(function(){ window.hsOcrNat(m.id,window.__V); },1); return; } setTimeout(function(){ window.hsNat&&hsNat(m.id,{ok:true}); },10); }}}};"""
JS = """async ([d,L])=>{ window.__V={ok:true,lines:L,ms:1}; const i=new Image(); i.src=d; await i.decode(); const c=document.createElement('canvas'); c.width=1280; c.height=720;
 c.getContext('2d').drawImage(i,0,0); const r=await __natItems(c,1280,720,false,false); return r.items.map(q=>[q.text,q.x,q.x+q.w,q.y+q.h/2]); }"""


async def main():
    ans = json.loads((D / 'answers.json').read_text()); rec = json.load(gzip.open(D / 'apple.json.gz', 'rt')); n = {'icon': [0, 0, 0], 'text': [0, 0, 0]}; bad = []
    async with async_playwright() as p:
        b = await getattr(p, BR).launch(); cx = await b.new_context(); pg = await cx.new_page()

        async def rt(r):
            u = r.request.url
            if u.startswith(('http://127.0.0.1', 'data:', 'blob:')): await r.continue_()
            elif 'words-en' in u: await r.fulfill(body=WORDS.read_text(encoding='utf-8'), headers={'Access-Control-Allow-Origin': '*'})
            else: await r.abort()
        await cx.route('**/*', rt); await pg.add_init_script(INIT % srv.server_port)
        await pg.goto('http://127.0.0.1:%d/%s?hstest' % (srv.server_port, PAGE.name)); await pg.wait_for_timeout(2500)
        await pg.evaluate("[window.hsFitT,window.__hsT].forEach(o=>{ if(o&&o.dict) o.dict(); if(o&&o.dictLoad) o.dictLoad(); })"); await pg.wait_for_timeout(2000)
        if await pg.evaluate("hsEnW('select')") != 1: print('icons: chưa có từ điển'); return 1
        for f, A in ans.items():
            got = await pg.evaluate(JS, ['data:image/jpeg;base64,' + base64.b64encode((D / f).read_bytes()).decode(), rec[f]])
            for t, x0, x1, y, side, k, z, ie in A:
                C = [q for q in got if abs(q[3] - y) < 14 and q[1] < x1 and q[2] > x0]; C = [q for q in C if len(C) == 1 or not re.fullmatch('[LR][123]?', q[0])]
                g = ' '.join(q[0] for q in sorted(C, key=lambda q: q[1])); ok = g.replace(' ', '') == t.replace(' ', ''); N = n['icon' if side else 'text']; N[0] += 1; N[1] += ok
                if side and C and (min(q[1] for q in C) < ie - 1.5 if side == 'l' else max(q[2] for q in C) > ie + 1.5): N[2] += 1
                if not ok: bad.append('%s "%s" -> "%s"' % (f, t, g))
        await b.close()
    i, t = n['icon'], n['text']; print('icons: %d/%d nhãn có nút đúng, %d khung trùm nút; %d/%d số và lời thoại đúng' % (i[1], i[0], i[2], t[1], t[0])); fail = i[1] < i[0] * 0.97 or i[2] > 18 or t[1] < t[0] - 2
    if fail: print('\n'.join(bad[:40]))
    print('icons: %s' % ('FAIL' if fail else 'OK')); return 1 if fail else 0
sys.exit(asyncio.run(main()))
