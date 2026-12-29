#!/usr/bin/env python3
"""bản 1: a line translated while playing is kept on the iPhone (also with "Không gửi", also after the app is closed) and goes
to the shared library only with "Đồng ý gửi", only when an AI made it. Run: python3 ios/test/kept.py [chromium] ios/web/index.html"""
import asyncio, functools, http.server, json, pathlib, sys, threading
from playwright.async_api import async_playwright
BR = 'chromium' if 'chromium' in sys.argv else 'webkit'
PAGE = pathlib.Path([a for a in sys.argv[1:] if a.endswith('.html')][0]).resolve()


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=str(PAGE.parent)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
INIT = """window.HSIOS={port:%d,token:'x',ver:'1.0.2 (1)',ocr:1,kk:'i.1.x',run:{n:1,again:0,webKills:0,closed:-1,mem:900,memWarns:0}};
window.__tr=0; window.webkit={messageHandlers:{hs:{postMessage:function(m){ var r={ok:true};
 if(m.cmd.indexOf('trans:')===0){ var a=JSON.parse(m.cmd.slice(6)); if(a.op==='text') __tr+=a.t.length; r=a.op==='text'?{ok:true,t:a.t.map(function(x){return 'Chúng ta phải đi khỏi nơi này trước khi trời sáng.';})}:{ok:true,st:'installed'}; }
 setTimeout(function(){ window.hsNat&&hsNat(m.id,r); },10); }}}};
if(!localStorage.getItem('t0')){ localStorage.setItem('t0','1'); localStorage.setItem('hs_gate','{"srv":"%s","ai":0}'); }"""
TT = """async ([g,s])=>{ const w=ms=>new Promise(r=>setTimeout(r,ms)); hsN.pick(g); await w(900); const n=window.__tr; await Promise.race([hsFitT.tt(s),w(6000)]); await w(300); return window.__tr-n; }"""


async def run(b, consent):
    bad, sent, errs = 0, [], []
    cx = await b.new_context(viewport={'width': 390, 'height': 844}); pg = await cx.new_page()
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))

    async def rt(r):
        u = r.request.url
        if u.startswith(('http://127.0.0.1', 'data:', 'blob:')): await r.continue_(); return
        if 'hongsub-kho' in u and r.request.method == 'POST' and '/wp/' not in u: sent.append((u.rsplit('/', 1)[1], r.request.post_data or ''))
        if "hongsub-kho" in u: await r.fulfill(json=[] if "/wp/" in u else {"r": [], "win": [], "games": []}, headers={"Access-Control-Allow-Origin": "*"})
        else: await r.abort()
    await cx.route('**/*', rt); await pg.add_init_script(INIT % (srv.server_port, consent))
    url = 'http://127.0.0.1:%d/%s?hstest' % (srv.server_port, PAGE.name)
    await pg.goto(url); await pg.wait_for_timeout(2500)
    S = 'We have to leave this place before the sun comes up again.'
    n1 = await pg.evaluate(TT, ['Một game lạ', S])
    ai = [('The old bridge will not hold all of us much longer.', 'Cây cầu cũ không chịu nổi tất cả chúng ta lâu nữa đâu.'), ('Bring the lantern and follow me to the river.', 'Mang đèn lồng theo tôi ra bờ sông.'), ('Nobody leaves the village until the storm is over.', 'Không ai rời làng cho tới khi bão tan.')]
    await pg.evaluate("L=>L.forEach(x=>hsKept.add('s',x[0],x[1],'','','gemini'))", ai)
    c = await pg.evaluate("hsKept.count()"); await pg.wait_for_timeout(9500)
    adds = [json.loads(d) for k, d in sent if k == 'add']; en = [i['en'] for a in adds for i in a['items']]
    await pg.reload(); await pg.wait_for_timeout(2500); n2 = await pg.evaluate(TT, ['Một game lạ', S]); c2 = await pg.evaluate("hsKept.count()")
    await pg.evaluate("hsKept.clear()"); c3 = await pg.evaluate("hsKept.count()")
    want = sorted(x[0] for x in ai) if consent == 'yes' else []
    ok = n1 == 1 and n2 == 0 and c['n'] == 4 and c2['n'] == 4 and c3['n'] == 0 and sorted(set(en)) == want and (consent == 'yes' or not sent) and not errs
    print('%s %s: iPhone dịch %d lần, mở lại app %d lần; câu lưu %s, %s, xóa %s; gửi kho chung %s %s' % ('OK  ' if ok else 'HỎNG', consent, n1, n2, c['n'], c2['n'], c3['n'], len(set(en)), errs[:2] or ''))
    if not ok: print('   ', [(k, d[:160]) for k, d in sent][:8]); print('   ', await pg.evaluate("hsApi.logs().slice(-12).map(x=>typeof x==='string'?x:JSON.stringify(x)).join(' # ').slice(0,1500)"))
    await cx.close(); return 0 if ok else 1


async def main():
    async with async_playwright() as p:
        b = await getattr(p, BR).launch(); bad = await run(b, 'yes') + await run(b, 'no'); await b.close()
    print('kept: %s' % ('OK' if not bad else 'FAIL')); return bad
sys.exit(1 if asyncio.run(main()) else 0)
