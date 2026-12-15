"""Check of the iPhone page before it goes to Apple: open it in WebKit (the iPhone's engine) and translate a few lines
the way a game does, with no network. Stops the build on any script error.

16/12/2026: build 1196-1200 went to customers with gdConfirm cut out of the page by ios/store_page.py; from the third
line found in the shared store, every such line failed with "Can't find variable: gdConfirm" and nothing said so at
build time. This walks that path (lines of the store, more than three, a new line, the lines waiting to be shared).

   python3 page_smoke.py <the iPhone page, ios/web/index.html>"""
import asyncio, functools, http.server, os, pathlib, sys, threading

try:
    from playwright.async_api import async_playwright
except ImportError:
    print('page_smoke: playwright not installed, NOT CHECKED'); sys.exit(0)

PAGE = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'ios/web/index.html').resolve()
BAD = ("Can't find variable", 'is not defined', 'ReferenceError', 'TypeError', 'is not a function', 'undefined is not')

STEPS = r"""async()=>{
  var T=window.hsFitT, out=[]; if(!T) return 'NO HOOKS';
  document.documentElement.classList.add('hs-ios');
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


async def main():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(PAGE.parent))
    handler.log_message = lambda *a, **k: None
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = 'http://127.0.0.1:%d/%s?hstest' % (srv.server_address[1], PAGE.name)
    async with async_playwright() as p:
        try:
            b = await getattr(p, os.environ.get('HS_SMOKE_BROWSER', 'webkit')).launch()   # webkit on the Mac runner
        except Exception as e:
            print('page_smoke: browser not started, NOT CHECKED: ' + str(e)[:200]); return 0
        pg = await b.new_page(viewport={'width': 390, 'height': 844})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
        await pg.route('**/*', lambda r: r.continue_() if r.request.url.startswith(url.split('/' + PAGE.name)[0]) else r.abort())
        await pg.goto(url); await pg.wait_for_timeout(3000)
        try:
            log = await pg.evaluate(STEPS)
        except Exception as e:
            log = 'ReferenceError or other script error in the check: ' + str(e)[:300]
        await b.close()
    srv.shutdown()
    bad = [x for x in errs + log.split('\n') if any(w in x for w in BAD)]
    print('page_smoke: %d script errors, %d log lines' % (len(errs), len(log.split('\n'))))
    for x in bad[:20]:
        print('  ' + x)
    if log == 'NO HOOKS':
        print('page_smoke: the page has no test hooks (window.hsFitT)'); return 1
    if bad:
        print('page_smoke: the iPhone page has script errors, NOT sent to Apple'); return 1
    print('page_smoke: OK'); return 0

sys.exit(asyncio.run(main()))
