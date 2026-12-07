"""CI check on macOS: the iPhone page in real WebKit, served by the Remote Play core the way the iPhone app does it,
gets a test H.264 picture through the core's WebSocket and decodes it (WebCodecs).
   python3 webkit_test.py <hsrp-test binary> <web root> <sample.h264>"""
import asyncio, subprocess, sys, time
from playwright.async_api import async_playwright
BIN, ROOT, SAMPLE = sys.argv[1], sys.argv[2], sys.argv[3]
async def main():
    core = subprocess.Popen([BIN, '47124', 'tok', ROOT], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    print('core port', core.stdout.readline().decode().strip())
    ok = False
    try:
        async with async_playwright() as p:
            b = await p.webkit.launch()
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=3)
            pg = await ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
            await pg.add_init_script("window.HSIOS={port:47124,token:'tok',ver:'test'}; window.webkit=window.webkit||{}; window.webkit.messageHandlers={hs:{postMessage:function(m){ if(m.cmd==='psnLogin') setTimeout(function(){ hsNat(m.id,{ok:true,account:'AQIDBAUGBwg=',onlineId:'ci'}); },50); }}};")
            await pg.goto('http://127.0.0.1:47124/index.html'); await pg.wait_for_timeout(3000)
            print('VideoDecoder', await pg.evaluate("typeof VideoDecoder"), 'class', await pg.evaluate("document.documentElement.className"))
            print('core', await pg.evaluate("hsPsApi.dps.ping()"))
            await pg.evaluate("hsPsApi.login()"); await pg.wait_for_timeout(300)
            print('login', await pg.evaluate("document.getElementById('hsPsAcc').innerText.replace(/\\n/g,' ')"))
            await pg.evaluate("hsPsApi.PS.host={id:'X',name:'CI'}; hsPsApi.view(); (hsPsApi.dps.raw.send||hsPsApi.dps.raw)('feed %s 30'); 0" % SAMPLE)
            await pg.wait_for_timeout(4000)
            r = await pg.evaluate("(function(PS){return {packets:PS.pk,frames:PS.frames,codec:PS.codec,w:PS.cvs&&PS.cvs.width}})(hsPsApi.PS)")
            print('picture', r, 'errors', errs)
            await pg.screenshot(path='webkit-ios.png')
            ok = r['packets'] > 0
            print('DECODED' if r['frames'] > 0 else 'NOT DECODED')
            # 7/12/2026: the shared store is kept packed (bytes in blocks) and its copy on the machine as files. Checked here
            # in WebKit, the iPhone's engine: the lines come back word for word (also odd letters), a near match is found,
            # and a second start reads the files from the machine instead of downloading them again
            import json, gzip
            PER = 2000
            def line(i): return ['s', 'Line number %d is here, friend.' % i, 'Câu số %d ở đây, bạn ơi.' % i, '', '', 1, 1 if i % 7 == 0 else 0]
            LONG = 'This is a much longer line that a player could meet in the game, with enough letters for a near match number %d.'
            lines = [line(i) for i in range(1, 3 * PER - 49)] + [['s', LONG % i, 'Câu dài số %d, đủ chữ để khớp gần đúng.' % i, 'Jason', 'm', 0, 0] for i in range(48)] + [['s', 'Ωmega \U0001F600 strange line here', '\ufeffKý tự lạ \U0001F525 ở đây', '', '', 0, 1]]
            parts = [gzip.compress(json.dumps(lines[k:k + PER], ensure_ascii=False).encode()) for k in range(0, len(lines), PER)]
            calls = []
            async def api(route):
                u = route.request.url; H = {'access-control-allow-origin': '*'}
                if '/tm/file' in u:
                    calls.append('file')
                    return await route.fulfill(status=200, content_type='application/json', headers=H, body=json.dumps({'parts': [{'u': 'https://honggame.store/wp-content/uploads/hgs-tm/x-%d.json.gz' % i, 'n': PER, 'last': (i + 1) * PER} for i in range(len(parts))], 'last': len(lines), 'total': len(lines), 'at': time.time()}))
                if '/tm/pack' in u:
                    calls.append('pack')
                    return await route.fulfill(status=200, content_type='application/json', headers=H, body=json.dumps({'lines': [], 'last': len(lines), 'more': False, 'total': len(lines)}))
                if '/hgs-tm/' in u:
                    i = int(u.split('x-')[1].split('.')[0]); calls.append('part%d' % i)
                    return await route.fulfill(status=200, content_type='application/gzip', headers=H, body=parts[i])
                await route.fulfill(status=200, content_type='application/json', headers=H, body='{}')
            pg2 = await ctx.new_page(); errs2 = []
            pg2.on('pageerror', lambda e: errs2.append(str(e)[:200]))
            await pg2.route('**/honggame.store/**', api)
            store_ok = True
            try:
                for rnd in ('first start', 'second start'):
                    calls.clear()
                    await pg2.goto('http://127.0.0.1:47124/index.html?hstest'); await pg2.wait_for_timeout(2500)
                    got = await pg2.evaluate("""async()=>{ var T=window.__hsT; await T.tmLoad('WebKit Store Test'); await new Promise(function(r){ setTimeout(r,1200); });
                        return {n:T.tm().n, a:T.tmFind('Line number 4321 is here, friend.'), odd:T.tmFind('Ωmega \\u{1F600} strange line here'),
                          near:T.tmFind('This is a much longer line that a player could meet in the game, with enough letters for a near natch number 17.'),
                          miss:T.tmFind('nothing like this is in the store zzz qqq'), k0:T.tmK(0), i9:T.tmI(T.tmK(9))}; }""")
                    want = {'n': len(lines), 'a': 'Câu số 4321 ở đây, bạn ơi.', 'odd': '\ufeffKý tự lạ \U0001F525 ở đây', 'near': 'Câu dài số 17, đủ chữ để khớp gần đúng.', 'miss': None, 'k0': 'linenumber1ishere' + 'friend', 'i9': 9}
                    net = [c for c in calls if c.startswith('part')]
                    good = got == want and (len(net) == len(parts) if rnd == 'first start' else len(net) == 0)
                    store_ok = store_ok and good
                    print('store', rnd, 'OK' if good else 'DIFFERENT', '' if good else {'got': got, 'want': want}, 'files downloaded:', len(net), 'errors', errs2)
            except Exception as e:
                store_ok = False; print('store check failed:', str(e)[:300])
            print('STORE OK' if store_ok else 'STORE NOT OK')
            ok = ok and store_ok
            await b.close()
    finally:
        core.kill()
    sys.exit(0 if ok else 1)
asyncio.run(main())
