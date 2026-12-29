"""Check of an app page before it goes out: open it in a real browser engine and translate a few lines the way a
game does, then open each main screen, with no network to the outside. Stops the build on any script error.

16/12/2026: build 1196-1200 went to customers with gdConfirm cut out of the page by ios/store_page.py; from the third
line found in the shared store, every such line failed with "Can't find variable: gdConfirm" and nothing said so at
build time. This walks that path (lines of the store, more than three, a new line, the lines waiting to be shared,
speaker lines) with the page's test hooks (window.hsFitT), then opens every screen of the menu (window.hsGo: the play
screen, Thư viện Việt hóa, Gói VIP where the page has it, Hồ sơ game thủ, Bạn bè, the settings pages, Hỗ trợ).

The four pages (made by `python3 pc/sync_web.py && python3 phone/build_app.py && python3 ios/store_page.py` and
`python3 tools/build_webpage.py /tmp/webpage.txt`), as .github/workflows/test.yml checks them:
   python3 ios/test/page_smoke.py ios/web/index.html                                   iPhone (WebKit; the default)
   python3 ios/test/page_smoke.py --kind android phone/src/main/assets/app.html        Android (Chromium, phone size)
   python3 ios/test/page_smoke.py --kind desktop pc/app/index.html                     Windows/Mac app (Chromium)
   python3 ios/test/page_smoke.py --kind web /tmp/webpage.txt                          web page: the WordPress block,
                                                                                       put in a small HTML document
Options: --browser webkit|chromium|firefox (or HS_SMOKE_BROWSER), --viewport 390x844, --ua "...", --mobile,
         --wrap (put the file in an HTML document, as --kind web does), --shot file.png (a picture at the end).
Nothing leaves the computer: every request that is not to the small local server is aborted (the shared store's
server, the translators, fonts), WebSockets are closed and service workers blocked; the page must live with that.
The native apps' bridges (window.HSPhone on Android, window.HSIOS on iPhone) are not there: the page runs as it does
when they are missing. Without Playwright or its browser this FAILS (exit 1): it runs in CI only, and a check that did
not run is no check."""
import argparse, asyncio, functools, http.server, os, pathlib, re, sys, tempfile, threading

KINDS = {
    #          browser     viewport      mobile  user agent
    'iphone': ('webkit', (390, 844), False, None),
    'android': ('chromium', (412, 915), True,
                'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'),
    'desktop': ('chromium', (1280, 800), False, None),
    'web': ('chromium', (1366, 900), False, None),
}
ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
ap.add_argument('page', nargs='?', default='ios/web/index.html')
ap.add_argument('--kind', choices=sorted(KINDS), default='iphone')
ap.add_argument('--browser', choices=('webkit', 'chromium', 'firefox'))
ap.add_argument('--viewport')
ap.add_argument('--ua')
ap.add_argument('--mobile', action='store_true')
ap.add_argument('--wrap', action='store_true')
ap.add_argument('--shot')
OPT = ap.parse_args()
KIND = OPT.kind
BROWSER = OPT.browser or os.environ.get('HS_SMOKE_BROWSER') or KINDS[KIND][0]
VIEW = tuple(int(x) for x in OPT.viewport.lower().split('x')) if OPT.viewport else KINDS[KIND][1]
MOBILE = OPT.mobile or KINDS[KIND][2]
UA = OPT.ua or KINDS[KIND][3]
WRAP = OPT.wrap or KIND == 'web'
PAGE = pathlib.Path(OPT.page).resolve()

try:
    from playwright.async_api import async_playwright
except ImportError:
    print('page_smoke: playwright is not installed: NOT CHECKED, and that is a failure'); sys.exit(1)
if not PAGE.is_file():
    print('page_smoke: no page at %s (build it first)' % PAGE); sys.exit(1)

BAD = ("Can't find variable", 'is not defined', 'ReferenceError', 'TypeError', 'is not a function', 'undefined is not',
       'SyntaxError', 'null is not an object', 'Cannot read properties of', 'Cannot set properties of')
# what an aborted request says: the outside is cut off on purpose, the page has to live with it (fail closed)
NET = ('Failed to fetch', 'Load failed', 'NetworkError', 'net::ERR_', 'The network connection was lost',
       'The Internet connection appears to be offline', 'A server with the specified hostname could not be found',
       'Could not connect to the server', 'WebSocket')

STEPS = r"""async(kind)=>{
  var T=window.hsFitT, out=[]; if(!T) return 'NO HOOKS';
  if(kind==='iphone') document.documentElement.classList.add('hs-ios');
  T.setg('Smoke Test Game');
  var L=['Get back in the car right now, please.','Where do you think you are going now?','I hear what you are saying, friend.',
         'This line is in the store, it is the fourth one.','And a fifth line, just to be sure of it.'];
  L.forEach(function(e,i){ T.tput(e,'Câu thử số '+(i+1)+'.',1,1); });
  for(var i=0;i<L.length;i++){ try{ await T.tt(L[i]); }catch(e){ out.push('tt '+i+': '+e); } try{ T.see(L[i],true); }catch(e){ out.push('see '+i+': '+e); } }
  try{ await T.tt('A line that no store has, it goes to the translator.'); }catch(e){ out.push('new: '+e); }
  T.tmadd('One more line to be shared with the others here.','Thêm một câu để góp.');
  try{ await T.flush(); }catch(e){ out.push('flush: '+e); }
  try{ T.spk("Lucia: Where are you going tonight?\nJason: Nowhere special, just out."); T.gone&&T.gone(); }catch(e){ out.push('spk: '+e); }
  await new Promise(function(r){ setTimeout(r,1500); });
  return out.concat(T.logs()).join('\n');
}"""

# every screen of the menu, the way a person opens it (a click on its button, which calls hsGo), then back to play
SCREENS = r"""async(want)=>{
  var go=window.hsGo, out=[], ps=[], seen={};
  if(typeof go!=='function') return {err:'NO hsGo'};
  var wait=function(ms){ return new Promise(function(r){ setTimeout(r,ms); }); };
  document.querySelectorAll('.dk-nav button[data-p]').forEach(function(b){ if(!seen[b.dataset.p]){ seen[b.dataset.p]=1; ps.push(b.dataset.p); } });
  var missing=want.filter(function(p){ return !seen[p]||!document.getElementById('p-'+p); });
  for(var i=0;i<ps.length;i++){
    var p=ps[i], b=document.querySelector('.dk-nav button[data-p="'+p+'"]'), sec=document.getElementById('p-'+(p==='nhanvat'?'giong':p));
    try{ b.click(); }catch(e){ out.push('click '+p+': '+e); }
    await wait(800);
    if(sec&&!sec.classList.contains('on')){
      try{ go(p); }catch(e){ out.push('hsGo '+p+': '+e); }
      await wait(400);
      if(!sec.classList.contains('on')) out.push('screen '+p+' did not open');
    }
  }
  /* 20/12/2026: 1.0.740 went out with the TV kinds map (TVK) overwritten by another variable of the same name: a tap
     on Android TV / TV LG / TV Samsung did nothing, on every platform, and no script error said so. Each kind is
     tapped here and must end up the one chosen */
  var tk=document.getElementById('hsTvType');
  if(tk){
    try{ go('ketnoi'); }catch(e){}
    await wait(300);
    var kinds=[].map.call(tk.querySelectorAll('[data-k]'),function(b){ return b.getAttribute('data-k'); });
    for(var j=0;j<kinds.length;j++){
      var kb=tk.querySelector('[data-k="'+kinds[j]+'"]');
      try{ kb.click(); }catch(e){ out.push('TV kind '+kinds[j]+': '+e); }
      await wait(150);
      if(kb.getAttribute('aria-checked')!=='true') out.push('TV kind '+kinds[j]+': a tap does not choose it (Kết nối TV)');
    }
  }
  try{ go('choi'); }catch(e){ out.push('hsGo choi: '+e); }
  await wait(500);
  var logs=[]; try{ logs=(window.hsApi&&window.hsApi.logs)?window.hsApi.logs().slice():[]; }catch(e){}   /* the whole diary (hsFitT.logs() gives its last 12 lines only) */
  return {screens:ps, missing:missing, out:out, logs:logs};
}"""

WRAPPER = ('<!DOCTYPE html>\n<html lang="vi">\n<head>\n<meta charset="utf-8">\n'
           '<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>Hóng Sub (page_smoke)</title>\n'
           '</head>\n<body class="page-template-page-blank">\n%s\n</body>\n</html>\n')


# the page's own short rejections when a server cannot be reached: cfFirst's "cf" / "cf 503", the iPhone's no-VIP "cool"
NET_MSG = re.compile(r'^(?:Uncaught )?(?:\(in promise\) )?(?:Unhandled Promise Rejection: )?(?:Error: )?(?:cf(?: \d+)?|cool|AbortError.*)$')


def is_net(x):
    return any(w in x for w in NET) or bool(NET_MSG.match(x.strip()))


async def main():
    tmp = None
    root, name = PAGE.parent, PAGE.name
    if WRAP:     # the WordPress block as the site serves it: inside a page of the theme (here a bare one)
        tmp = tempfile.TemporaryDirectory()
        root, name = pathlib.Path(tmp.name), 'index.html'
        (root / name).write_text(WRAPPER % PAGE.read_text(encoding='utf-8'), encoding='utf-8')
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(root))
    handler.log_message = lambda *a, **k: None
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = 'http://127.0.0.1:%d/' % srv.server_address[1]
    url = base + name + '?hstest'
    print('page_smoke: %s page %s in %s, %dx%d%s' % (KIND, PAGE, BROWSER, VIEW[0], VIEW[1], ' (mobile)' if MOBILE else ''))
    async with async_playwright() as p:
        try:
            b = await getattr(p, BROWSER).launch()
        except Exception as e:
            print('page_smoke: %s could not be started: NOT CHECKED, and that is a failure: %s' % (BROWSER, str(e)[:300])); return 1
        ctx_opt = {'viewport': {'width': VIEW[0], 'height': VIEW[1]}, 'service_workers': 'block'}
        if UA:
            ctx_opt['user_agent'] = UA
        if MOBILE and BROWSER != 'firefox':
            ctx_opt.update(is_mobile=True, has_touch=True, device_scale_factor=2)
        ctx = await b.new_context(**ctx_opt)
        pg = await ctx.new_page()
        errs, blocked = [], []
        pg.on('pageerror', lambda e: errs.append(str(e)[:300]))

        async def only_local(r):
            u = r.request.url
            if u.startswith(base) or u.startswith('data:') or u.startswith('blob:'):
                await r.continue_()
            else:
                blocked.append(u[:100]); await r.abort()
        await pg.route('**/*', only_local)
        if not hasattr(pg, 'route_web_socket'):
            print('page_smoke: this Playwright cannot hold back WebSockets (1.48 or newer is needed): NOT CHECKED, a failure')
            await b.close(); return 1

        async def no_socket(ws):
            blocked.append('websocket ' + ws.url[:90]); await ws.close()
        await pg.route_web_socket(re.compile(r'.*'), no_socket)
        await pg.goto(url); await pg.wait_for_timeout(3000)
        try:
            log = await asyncio.wait_for(pg.evaluate(STEPS, KIND), 180)
        except Exception as e:
            log = 'ReferenceError or other script error in the check (or it took over 3 minutes): ' + str(e)[:300]
        n_steps = len(errs)
        want = ['choi', 'ketnoi', 'game', 'phude'] if KIND == 'iphone' else ['choi', 'game', 'hoso', 'ban', 'vip']   # bản 1 on the App Store: no profile, no friends
        try:
            scr = await asyncio.wait_for(pg.evaluate(SCREENS, want), 120)
        except Exception as e:
            scr = {'err': 'script error while opening the screens (or it took over 2 minutes): ' + str(e)[:300]}
        if OPT.shot:
            try:
                await pg.screenshot(path=OPT.shot)
            except Exception as e:
                print('page_smoke: no picture: ' + str(e)[:120])
        await b.close()
    srv.shutdown()
    if tmp:
        tmp.cleanup()

    lines = (log or '').split('\n')
    net = [x for x in errs if is_net(x)]
    bad = [x for x in errs[:n_steps] + lines if any(w in x for w in BAD) and not is_net(x)]
    screen_errs = [x for x in errs[n_steps:] if not is_net(x)]
    print('page_smoke: %d script errors (%d only about the blocked network), %d log lines, %d requests to the outside blocked'
          % (len(errs), len(net), len(lines), len(blocked)))
    for x in net[:5]:
        print('  (blocked network, not counted) ' + x)
    fail = []
    if log == 'NO HOOKS':
        fail.append('the page has no test hooks (window.hsFitT): the check cannot run on it')
    for x in bad[:20]:
        fail.append('translating lines: ' + x)
    if not isinstance(scr, dict):
        fail.append('opening the screens gave no answer')
    elif scr.get('err') == 'NO hsGo':
        fail.append('the page has no window.hsGo (pc/desk.js): its screens cannot be opened')
    elif scr.get('err'):
        fail.append(scr['err'])
    else:
        print('page_smoke: screens opened: ' + ', '.join(scr.get('screens') or []))
        for s in scr.get('missing') or []:
            fail.append('screen %s is missing (no menu button data-p="%s" or no section #p-%s)' % (s, s, s))
        for x in scr.get('out') or []:
            fail.append('screens: ' + x)
        for x in screen_errs[:20]:
            fail.append('script error while opening the screens: ' + x)
        # 17/12/2026: a screen that catches its own error writes it in the page's diary and shows nothing (the library
        # page with `tier` cut out of it: "lỗi trang thư viện: tier is not defined", an empty library, no script error).
        # The diary is read again after the screens were opened
        seen = set(lines)
        for x in [y for y in (scr.get('logs') or []) if isinstance(y, str) and y not in seen and any(w in y for w in BAD) and not is_net(y)][:20]:
            fail.append('the page wrote an error in its diary while the screens were opened: ' + x)
    for x in fail:
        print('  FAIL ' + x)
    if fail:
        print('page_smoke: the %s page has script errors: NOT good to ship' % KIND); return 1
    print('page_smoke: OK'); return 0

sys.exit(asyncio.run(main()))
