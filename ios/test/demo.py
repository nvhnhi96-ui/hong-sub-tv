#!/usr/bin/env python3
"""bản 1: "Xem thử" reads and translates its scene for real when the iPhone has a translator, shows our sample lines (and says so)
when it has none, and keeps, asks for and sends nothing. Run: python3 ios/test/demo.py [chromium] ios/web/index.html"""
import asyncio, functools, http.server, pathlib, sys, threading
from playwright.async_api import async_playwright
BR = 'chromium' if 'chromium' in sys.argv else 'webkit'
PAGE = pathlib.Path([a for a in sys.argv[1:] if a.endswith('.html')][0]).resolve()


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=str(PAGE.parent)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
INIT = """window.HSIOS={port:%d,token:'x',ver:'1.0.2 (1)',ocr:1,kk:'i.1.x',run:{n:1,again:0,webKills:0,closed:-1,mem:900,memWarns:0}};
if(!localStorage.getItem('hs_gate')) localStorage.setItem('hs_gate','{"srv":"yes","ai":0}'); window.__ST='%s'; window.__tr=0; window.__ocr=0;
window.webkit={messageHandlers:{hs:{postMessage:function(m){
 if(m.cmd==='ocr'){ window.__ocr++; setTimeout(function(){ var d=window.hsApi&&hsApi.S.demo, t=d?d.line().en:'', n=t.length, w=n*0.0165, x=0.5-w/2;
   window.hsOcrNat(m.id,{ok:true,ms:1,lines:t?[{t:t,c:1,tl:[x,.3],tr:[x+w,.3],bl:[x,.62],br:[x+w,.62],w:t.split(' ').reduce(function(a,q){ var i=a.i; a.o.push([i,i+q.length,x+w*i/n,x+w*(i+q.length)/n]); a.i+=q.length+1; return a; },{i:0,o:[]}).o}]:[]}); },5); return; }
 var r={ok:true}; if(m.cmd.indexOf('trans:')===0){ var a=JSON.parse(m.cmd.slice(6)); if(a.op==='text'){ window.__tr++; r={ok:true,t:a.t.map(function(x){ var n=0,i; for(i=0;i<x.length;i++) n=(n*31+x.charCodeAt(i))%%997; return 'Đây là câu dịch thật số '+n+'.'; })}; } else r={ok:true,st:window.__ST}; }
 setTimeout(function(){ window.hsNat&&hsNat(m.id,r); },10); }}}};"""


async def one(p, st):
    b = await getattr(p, BR).launch(); cx = await b.new_context(viewport={'width': 390, 'height': 844}); pg = await cx.new_page(); er = []; out = []; pg.on('pageerror', lambda e: er.append(str(e)[:160]))

    async def rt(r):
        u = r.request.url
        if u.startswith(('http://127.0.0.1', 'data:', 'blob:')): return await r.continue_()
        out.append((r.request.method, u.split('?')[0], (r.request.post_data or '')[:400])); await r.abort()
    await cx.route('**/*', rt); await pg.add_init_script(INIT % (srv.server_port, st)); await pg.goto('http://127.0.0.1:%d/%s?hstest' % (srv.server_port, PAGE.name)); await pg.wait_for_timeout(2500)
    await pg.evaluate("[...document.querySelectorAll('[data-k=demo]')].find(e=>e.offsetParent).click()"); vi = set(); name = ''
    if st == 'supported':
        await pg.wait_for_timeout(700); await pg.evaluate("document.querySelector('#b1Goi [data-do=later]').click()")
    for i in range(24):
        await pg.wait_for_timeout(500); t, name = await pg.evaluate("[document.getElementById('nVi').textContent,document.getElementById('nGame').textContent]"); vi.add(t)
    real = [t for t in vi if t.startswith('Đây là câu dịch thật')]; kept = await pg.evaluate("hsKept.count()"); sent = [o for o in out if any(w in o[2] for w in ('get out of here', 'bridge', 'cursed', 'Grab the map', 'following'))]
    ok = not er and not sent and not kept['n'] and ((len(real) >= 2 and name == 'Xem thử') if st == 'installed' else (not real and len(vi) >= 3 and name == 'Xem thử (câu mẫu)'))
    print('%s %s: %r, dịch thật %d câu, đã hiện %d, giữ lại %d, gửi đi %d, lỗi %s' % ('OK  ' if ok else 'HỎNG', st, name, len(real), len(vi), kept['n'], len(sent), er))
    if not ok: print(vi, sent)
    await b.close(); return ok


async def main():
    async with async_playwright() as p: r = [await one(p, s) for s in ('installed', 'supported', 'old')]
    print('demo: %s' % ('OK' if all(r) else 'FAIL')); return 0 if all(r) else 1
sys.exit(asyncio.run(main()))
