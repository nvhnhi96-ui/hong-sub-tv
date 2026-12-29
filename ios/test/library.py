#!/usr/bin/env python3
"""bản 1: the library is only the games of ios/kho1.json. With any other game chosen (or none) no line of the store may
be asked for by game or shown, whatever the server answers. Run: python3 ios/test/library.py [--browser chromium] ios/web/index.html"""
import json
import asyncio, functools, http.server, sys, threading, pathlib
from playwright.async_api import async_playwright
BR = 'chromium' if 'chromium' in sys.argv else 'webkit'
PAGE = pathlib.Path([a for a in sys.argv[1:] if a.endswith('.html')][0]).resolve()


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=str(PAGE.parent)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
INIT = """window.HSIOS={port:%d,token:'x',ver:'1.0.2 (1)',ocr:1,kk:'i.1.x',run:{n:1,again:0,webKills:0,closed:-1,mem:900,memWarns:0}};
window.__cmds=[]; window.webkit={messageHandlers:{hs:{postMessage:function(m){ __cmds.push(String(m.cmd)); var r={ok:true};
 if(m.cmd.indexOf('trans:')===0){ var a=JSON.parse(m.cmd.slice(6)); r=a.op==='text'?{ok:true,t:a.t.map(function(x){return 'dịch '+x;})}:{ok:true,st:'installed'}; }
 setTimeout(function(){ window.hsNat&&hsNat(m.id,r); },10); }}}};
if(!localStorage.getItem('t0')){ localStorage.setItem('t0','1'); %s }"""

OK = json.loads((pathlib.Path(__file__).resolve().parent.parent / 'kho1.json').read_text(encoding='utf-8'))['games']


async def main():
    bad = 0
    async with async_playwright() as p:
        br = await getattr(p, BR).launch(); cx = await br.new_context(viewport={'width': 390, 'height': 844}); pg = await cx.new_page(); q, errs = [], []
        pg.on('pageerror', lambda e: errs.append(str(e)[:200]))

        async def rt(r):
            u = r.request.url
            if u.startswith(('http://127.0.0.1', 'data:', 'blob:')): await r.continue_(); return
            if 'hongsub-kho' not in u: await r.abort(); return
            b = r.request.post_data or ''; h = {'Access-Control-Allow-Origin': '*'}
            if u.endswith('/q') and b:
                d = json.loads(b); q.append(d.get('g', '')); t = (d.get('t') or [''])[0]
                rows = [[1, 's', t, 'CAU CUA GAME KHAC', '', '', 1, 1, 'grand theft auto vi']] if t and d.get('g') != 'the blood of dawnwalker' else [[2, 's', t, 'CAU TRONG KHO', '', '', 1, 1]]
                await r.fulfill(json={'r': rows if t else [], 'win': []}, headers=h)
            else: await r.fulfill(json=[] if '/wp/' in u else {}, headers=h)
        await cx.route('**/*', rt)
        await pg.add_init_script(INIT % (srv.server_port, """localStorage.setItem('hs_gate','{\\"srv\\":\\"yes\\",\\"ai\\":0}');"""))
        await pg.goto('http://127.0.0.1:%d/%s?hstest' % (srv.server_port, PAGE.name)); await pg.wait_for_timeout(2500)
        L = await pg.evaluate("hsN.games().map(x=>x.n)")
        if sorted(L) != sorted(OK): bad += 1; print('HỎNG danh sách', L)
        for i, (g, want) in enumerate((('Grand Theft Auto VI', 0), ('Red Dead Redemption 2', 0), ('Một game lạ', 0), ('', 0), ('The Blood of Dawnwalker', 1))):
            q.clear()
            r = await pg.evaluate("""async g=>{ const w=ms=>new Promise(r=>setTimeout(r,ms)); const e=document.getElementById('hsGame');
              if(g) hsN.pick(g); else { e.value=''; e.dispatchEvent(new Event('change')); } await w(700);
              const o=await Promise.race([hsFitT.tt('We have to leave this place before the sun comes up '+(g||'none')+'.'),w(6000)]); return JSON.stringify(o||null)+'|'+document.getElementById('hsVi').textContent+'|'+hsApi.logs().slice(-6).map(x=>typeof x==='string'?x:JSON.stringify(x)).join(' # '); }""", g)
            hit = 'CAU TRONG KHO' in (r or ''); foreign = 'GAME KHAC' in (r or ''); asked = [x for x in q if x]
            ok = not foreign and hit == bool(want) and (bool(want) or not asked)
            if not ok: bad += 1
            print('%s %r: hỏi kho %s, kết quả %s' % ('OK  ' if ok else 'HỎNG', g, sorted(set(q)), (r or '')[:120]))
        if errs: bad += 1; print('HỎNG lỗi trang', errs[:3])
        await br.close()
    print('library: %s' % ('OK' if not bad else 'FAIL')); return bad
sys.exit(1 if asyncio.run(main()) else 0)
