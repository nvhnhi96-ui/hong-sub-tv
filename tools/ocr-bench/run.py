"""Read images with the app's own reader (HsOcr from pc/web.html) in Chromium, one model per page.
usage: run.py <workdir> <model> <out.json> @listfile   (workdir holds bench.html, hsocr.js, ortd/, m/<model>/, the images)"""
import sys, json, time, os, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright

ROOT = sys.argv[1]
model, out = sys.argv[2], sys.argv[3]
imgs = sys.argv[4:]
if imgs and imgs[0].startswith('@'): imgs = [l.strip() for l in open(imgs[0][1:]) if l.strip()]

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=ROOT))
port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()

res = {'model': model, 'items': {}}
if os.path.exists(out):
    try: res = json.load(open(out))
    except Exception: pass
with sync_playwright() as p:
    b = p.chromium.launch(args=['--js-flags=--max-old-space-size=4096'])
    pg = b.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(f'http://127.0.0.1:{port}/bench.html')
    t = time.time()
    res['init_ms'] = pg.evaluate(f"initM('{model}')")
    pg.evaluate("u=>readOne(u)", imgs[0])  # warm-up
    n = 0
    for im in imgs:
        key = os.path.basename(im).rsplit('.', 1)[0]
        if key in res['items']: continue
        try:
            r = pg.evaluate("u=>readOne(u)", im)
        except Exception as e:
            r = {'text': '', 'err': str(e)[:200], 'ms': None}
        res['items'][key] = r; n += 1
        if n % 50 == 0:
            json.dump(res, open(out, 'w'), ensure_ascii=False)
            print(model, n, '/', len(imgs), flush=True)
    res['errors'] = errs[:10]
    b.close()
json.dump(res, open(out, 'w'), ensure_ascii=False)
print(model, 'done', len(res['items']), 'init', res['init_ms'], 'ms', 'page errors', len(errs))
