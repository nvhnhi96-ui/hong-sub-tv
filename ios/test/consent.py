#!/usr/bin/env python3
"""bản 1: "Không gửi" must stop everything. Opens the iPhone page as in the app, lets it work (lines read and translated,
the screens, an automatic report, the daily count, the TV by code) with every answer to the question, and lists what the
page tried to send. Run: python3 ios/test/consent.py [--browser webkit|chromium] ios/web/index.html"""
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
WORK = """async(g)=>{ const S=hsApi.S, w=ms=>new Promise(r=>setTimeout(r,ms)), $=i=>document.getElementById(i), out={};
 if($('hsGame')){ $('hsGame').value='007 First Light'; $('hsGame').dispatchEvent(new Event('change')); }
 $('hsTv').value='K7P2QX'; $('hsTv').dispatchEvent(new Event('change'));
 for(const s of ['choi','ketnoi','game','dich','phude','vung','giong','khac']){ hsGo(s); await w(150); }
 out.rep=hsRep.send('ps-connect','thử');
 const f=window.hsFitT; try{ if(f&&f.tmadd) f.tmadd('We need to get out of here right now.','Ta phải rời khỏi đây ngay.'); }catch(e){}
 try{ out.tr=await __hsT.gtxMany(['We need to get out of here right now.']); }catch(e){ out.tr=String(e); }
 for(const l of ['Where did you put the keys to the car?','He went that way, follow him quickly!','I told you to stay behind me at all times.']){ try{ out.n=(out.n||0)+1; hsApi.S.allowFree=true; await Promise.race([hsFitT.tt(l),w(4000)]); }catch(e){ out.err=String(e); } }
 await w(9500); out.old=localStorage.getItem('hongsub.v1.keys')||localStorage.getItem('hongsub.v1.groq')||''; return out; }"""


async def run(br, mode):
    init = {'chưa trả lời': '', 'Không gửi': "localStorage.setItem('hs_gate','{\"srv\":\"no\",\"ai\":0}');",
            # the last one: an iPhone that had a key and the AI switch on in an earlier test build (no AI in this release, 31/12/2026)
            'Đồng ý': "localStorage.setItem('hs_gate','{\"srv\":\"yes\"}');",
            'Đồng ý, còn mã cũ': "localStorage.setItem('hs_gate','{\"srv\":\"yes\",\"ai\":1}'); localStorage.setItem('hongsub.v1.keys','[\"AIzaSyTESTTESTTESTTESTTESTTESTTESTTEST1\"]'); localStorage.setItem('hongsub.v1.groq','[\"gsk_testtesttesttesttesttesttesttest\"]');"}[mode]
    cx = await br.new_context(viewport={'width': 390, 'height': 844}); pg = await cx.new_page(); sent, errs = [], []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))

    async def rt(r):
        u = r.request.url
        if u.startswith(('http://127.0.0.1', 'data:', 'blob:')):
            await r.continue_(); return
        sent.append((r.request.method, u.split('?')[0])); await r.abort()
    await cx.route('**/*', rt)

    async def ws(s):
        if '127.0.0.1' not in s.url: sent.append(('WS', s.url.split('?')[0]))
        await s.close()
    await cx.route_web_socket('**/*', ws)
    await pg.add_init_script(INIT % (srv.server_port, init))
    await pg.goto('http://127.0.0.1:%d/%s?hstest' % (srv.server_port, PAGE.name)); await pg.wait_for_timeout(2500)
    ask = await pg.evaluate("!!document.getElementById('b1Gui')")
    out = await pg.evaluate(WORK, mode)
    cmds = [c[:80] for c in await pg.evaluate("__cmds") if c.startswith('http:')]
    await cx.close(); return sent, errs, ask, out, cmds


async def main():
    bad = 0
    async with async_playwright() as p:
        br = await getattr(p, BR).launch()
        for mode in ('chưa trả lời', 'Không gửi', 'Đồng ý', 'Đồng ý, còn mã cũ'):
            sent, errs, ask, out, cmds = await run(br, mode)
            own = sorted({x for x in sent if 'nvhnhi96.workers.dev' in x[1] and not (x[0] == 'GET' and ('/wp/' in x[1] or 'hongsub-goi' in x[1])) or 'honggame.store' in x[1] and x[0] != 'GET'})
            ai = sorted({x for x in sent if 'generativelanguage' in x[1] or 'groq' in x[1]})
            pub = sorted({x for x in sent} - set(own) - set(ai))
            print('== %s: hỏi=%s, kết quả %s' % (mode, ask, out)); print('   máy chủ Hóng Sub:', own); print('   AI:', [a[1][:70] for a in ai]); print('   tải tệp chung:', pub); print('   qua app:', cmds, ' lỗi:', errs[:3])
            no = mode in ('chưa trả lời', 'Không gửi')
            if out.get('err') or out.get('n') != 3 or (no and own) or ai or out.get('old') or errs or ask != (mode == 'chưa trả lời') or any(x[0] != 'GET' for x in pub): bad += 1; print('   HỎNG')
            if not no and not own: bad += 1; print('   HỎNG: đã đồng ý mà không gửi gì (phép thử không chạm tới phần gửi)')
        await br.close()
    print('consent: %s' % ('OK' if not bad else 'FAIL')); return bad
sys.exit(1 if asyncio.run(main()) else 0)
