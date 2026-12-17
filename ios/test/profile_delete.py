"""The "Xóa hồ sơ game thủ" button, walked the way a person uses it, in a real browser engine (17/12/2026).

The shop owner asked for an in-app button to delete the player profile before the iPhone app goes back to Apple
(App Store guideline 5.1.1(v)). This opens a built page with a stand-in for the shop's profile server and checks:
  1. the profile loads; Sửa hồ sơ has the link "Xóa hồ sơ game thủ"; it opens a box that asks again;
  2. "Giữ hồ sơ" closes the box and nothing is sent;
  3. when the server cannot delete, the box says so and the profile stays;
  4. "Xóa hồ sơ" sends /me/del {dev, sure: 1}; then the pages Hồ sơ and Bạn bè show only "Bạn đã xóa hồ sơ game thủ",
     the xu chip is gone, and what the app remembered of the profile is cleared;
  5. from then on the app sends NOTHING to the profile server or the chat server (a call would make a new profile):
     not when screens are opened, not after the page is loaded again;
  6. "Tạo hồ sơ mới" says so when the server refuses, and brings a new profile when it answers.

   python3 ios/test/profile_delete.py ios/web/index.html                              iPhone (WebKit; the default)
   python3 ios/test/profile_delete.py --kind android phone/src/main/assets/app.html   Android (Chromium, phone size)
   python3 ios/test/profile_delete.py --kind desktop pc/app/index.html                Windows/Mac app (Chromium)
   python3 ios/test/profile_delete.py --kind web /tmp/webpage.txt                     web page (tools/build_webpage.py)
Options: --browser webkit|chromium (or HS_SMOKE_BROWSER), --shots DIR (pictures of the main steps).
Nothing leaves the computer: the profile server is answered here, every other request to the outside is aborted,
WebSockets are closed. Without Playwright or its browser this FAILS (exit 1)."""
import argparse, asyncio, functools, http.server, json, os, pathlib, re, sys, tempfile, threading

KINDS = {
    'iphone': ('webkit', (390, 844), False, None),
    'android': ('chromium', (412, 915), True,
                'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'),
    'desktop': ('chromium', (1280, 800), False, None),
    'web': ('chromium', (1366, 900), False, None),       # the WordPress block of honggame.store/hong-sub, put in a small HTML document
}
WRAPPER = ('<!DOCTYPE html>\n<html lang="vi">\n<head>\n<meta charset="utf-8">\n'
           '<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>Hóng Sub (profile_delete)</title>\n'
           '</head>\n<body class="page-template-page-blank">\n%s\n</body>\n</html>\n')
ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
ap.add_argument('page', nargs='?', default='ios/web/index.html')
ap.add_argument('--kind', choices=sorted(KINDS), default='iphone')
ap.add_argument('--browser', choices=('webkit', 'chromium', 'firefox'))
ap.add_argument('--shots')
OPT = ap.parse_args()
KIND = OPT.kind
BROWSER = OPT.browser or os.environ.get('HS_SMOKE_BROWSER') or KINDS[KIND][0]
VIEW, MOBILE, UA = KINDS[KIND][1], KINDS[KIND][2], KINDS[KIND][3]
PAGE = pathlib.Path(OPT.page).resolve()

try:
    from playwright.async_api import async_playwright
except ImportError:
    print('profile_delete: playwright is not installed: NOT CHECKED, and that is a failure'); sys.exit(1)
if not PAGE.is_file():
    print('profile_delete: no page at %s (build it first)' % PAGE); sys.exit(1)

BAD = ("Can't find variable", 'is not defined', 'ReferenceError', 'TypeError', 'is not a function', 'undefined is not',
       'SyntaxError', 'null is not an object', 'Cannot read properties of', 'Cannot set properties of')
API = '/wp-json/hgs-sub/v1/me'
CHAT = 'wss://chat.test.invalid/ws'      # where the stand-in profile server sends the app for chat


def profile(name, xu, coupon=False):
    """A profile the way honggame.store answers /me (shape taken from the snippets' own output).
    coupon: with one unused discount coupon, as the site sends it to every platform but the iPhone."""
    cp = {'cp': {'opts': [{'id': 'c20', 'vnd': 20000, 'xu': 500, 'min': 200000}],
                 'mine': [{'code': 'HSTEST20', 'vnd': 20000, 'until': 4102444800000, 'used': 0}]}} if coupon else {}
    return {**cp, 'ok': True, 'name': name, 'av': 'pad', 'title': 'tanbinh', 'xu': xu, 'xuAll': xu, 'lv': 1, 'lvFrom': 0, 'lvTo': 25,
            'streak': 1, 'streakMax': 1, 'ck': 1, 'nck': 1, 'ckXu': 10, 'ck7': 50, 'ckBase': 10, 'hours': 0, 'games': 0, 'top': [],
            'bad': 0, 'since': 1796622083000, 'avs': ['pad'], 'log': [], 'rules': [], 'shop': [], 'pid': 'ab12cd34ef',
            'titles': [{'id': 'tanbinh', 'name': 'Tân binh', 'r': 1, 'how': 'Có hồ sơ Hóng Sub', 'own': 1, 'have': 0, 'need': 0}]}


# small steps run inside the page
VIS = r"""(sel)=>{ var e=document.querySelector(sel); if(!e) return false; var r=e.getBoundingClientRect(), s=getComputedStyle(e);
  return !e.hidden&&s.display!=='none'&&s.visibility!=='hidden'&&r.width>0&&r.height>0; }"""
STATE = r"""()=>{ var A=window.hsApi; return {off:document.documentElement.classList.contains('hs-meoff'), meOff:A.load('meOff',0), cache:A.load('meCache',null),
  fr:A.load('meFrState',null), name:(document.getElementById('meName')||{}).textContent||'', logs:(A.logs?A.logs():[]).slice(-200)}; }"""


async def main():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a, **k):
            pass
    tmp, root, name = None, PAGE.parent, PAGE.name
    if KIND == 'web':
        tmp = tempfile.TemporaryDirectory()
        root, name = pathlib.Path(tmp.name), 'index.html'
        (root / name).write_text(WRAPPER % PAGE.read_text(encoding='utf-8'), encoding='utf-8')
    handler = functools.partial(Quiet, directory=str(root))
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = 'http://127.0.0.1:%d/' % srv.server_address[1]
    url = base + name + '?hstest'
    print('profile_delete: %s page %s in %s, %dx%d' % (KIND, PAGE, BROWSER, VIEW[0], VIEW[1]))
    fails, notes = [], []

    def check(ok, what):
        notes.append(('ok   ' if ok else 'FAIL ') + what)
        if not ok:
            fails.append(what)

    async with async_playwright() as p:
        try:
            b = await getattr(p, BROWSER).launch()
        except Exception as e:
            print('profile_delete: %s could not be started: NOT CHECKED, and that is a failure: %s' % (BROWSER, str(e)[:300])); return 1
        opt = {'viewport': {'width': VIEW[0], 'height': VIEW[1]}, 'service_workers': 'block'}
        if UA:
            opt['user_agent'] = UA
        if MOBILE and BROWSER != 'firefox':
            opt.update(is_mobile=True, has_touch=True, device_scale_factor=2)
        ctx = await b.new_context(**opt)
        pg = await ctx.new_page()
        errs, calls, socks = [], [], []
        srvr = {'del': 'ok', 'new': 'ok', 'gone': False}     # how the stand-in server answers
        pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
        pg.on('console', lambda m: errs.append('console: ' + m.text[:300]) if m.type == 'error' and any(w in m.text for w in BAD + ('Uncaught',)) else None)

        async def route(r):
            u = r.request.url
            if u.startswith(base) or u.startswith('data:') or u.startswith('blob:'):
                await r.continue_(); return
            m = re.match(r'^https://honggame\.store' + re.escape(API) + r'(/[a-z0-9/-]*)?(?:\?.*)?$', u)
            if not m:
                await r.abort(); return
            if r.request.method == 'OPTIONS':
                await r.fulfill(status=204, headers={'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'POST'}); return
            path = m.group(1) or ''
            try:
                body = json.loads(r.request.post_data or '{}')
            except Exception:
                body = {}
            calls.append((path, body))
            st, out = 503, {'code': 'me_busy', 'message': 'Máy chủ thử đang bận.'}
            if path == '':
                if srvr['gone'] and srvr['new'] != 'ok':
                    st, out = 429, {'code': 'me_busy', 'message': 'Mạng này tạo nhiều hồ sơ quá, thử lại ngày mai.'}
                elif srvr['gone']:
                    st, out = 200, profile('Game thủ mới', 0); srvr['gone'] = False
                else:
                    st, out = 200, profile('Người Thử Xóa', 1234, coupon=True)
            elif path == '/del':
                if body.get('sure') != 1:
                    st, out = 400, {'code': 'me_bad', 'message': 'Chưa xác nhận xóa hồ sơ.'}
                elif srvr['del'] != 'ok':
                    st, out = 503, {'code': 'me_busy', 'message': 'Máy chủ chat chưa trả lời nên chưa xóa được, thử lại sau nhé. Hồ sơ vẫn còn nguyên.'}
                else:
                    st, out = 200, {'ok': True, 'gone': 1}; srvr['gone'] = True
            elif path == '/chat':     # a pass for the chat server, as honggame.store signs it (the server here is a stand-in too)
                st, out = 200, {'ok': True, 'pid': 'ab12cd34ef', 'ws': CHAT, 't': 'x.y', 'max': 500}
            await r.fulfill(status=st, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'},
                            body=json.dumps(out, ensure_ascii=False))
        await pg.route('**/*', route)
        if not hasattr(pg, 'route_web_socket'):
            print('profile_delete: this Playwright cannot hold back WebSockets (1.48 or newer is needed): NOT CHECKED, a failure')
            await b.close(); return 1

        async def no_socket(ws):      # only sockets to the chat server count (the iPhone app also talks to its own native side)
            if ws.url.startswith(CHAT):
                socks.append(ws.url[:90])
            await ws.close()
        await pg.route_web_socket(re.compile(r'.*'), no_socket)

        async def vis(sel):
            return await pg.evaluate(VIS, sel)

        async def shot(name):
            if OPT.shots:
                try:
                    os.makedirs(OPT.shots, exist_ok=True); await pg.screenshot(path=os.path.join(OPT.shots, '%s-%s.png' % (KIND, name)))
                except Exception as e:
                    print('profile_delete: no picture: ' + str(e)[:120])

        async def go(p_):
            await pg.evaluate("(p)=>{ window.hsGo(p); }", p_); await pg.wait_for_timeout(500)

        try:
            await pg.goto(url); await pg.wait_for_timeout(1000)
            if KIND == 'iphone':
                await pg.evaluate("()=>document.documentElement.classList.add('hs-ios')")
            # 1. the profile loads, the edit box has the delete link
            await pg.wait_for_function("()=>document.getElementById('meName')&&document.getElementById('meName').textContent==='Người Thử Xóa'", timeout=15000)
            dev = await pg.evaluate("()=>window.hsApi.me.dev()")
            check(any(c[0] == '' and c[1].get('dev') == dev for c in calls), 'the app asked the server for the profile of this device')
            await pg.wait_for_timeout(4500)
            check(len(socks) >= 1, 'with a profile the app connects to the chat server (so the silence below means something)')
            await go('hoso')
            check(await vis('#meHero') and not await vis('#p-hoso .me-gone'), 'profile page shows the profile, no "deleted" card')
            await pg.click('#meEditBtn'); await pg.wait_for_timeout(300)
            check(await vis('#meDlg') and await vis('#meDlgDel'), 'Sửa hồ sơ has the link "Xóa hồ sơ game thủ"')
            await pg.evaluate("()=>document.getElementById('meDlgDel').scrollIntoView({block:'center'})"); await shot('1-edit-box')
            await pg.click('#meDlgDel'); await pg.wait_for_timeout(300)
            check(await vis('#meDelDlg') and not await vis('#meDlg'), 'the link opens a box that asks again')
            txt = await pg.evaluate("()=>document.getElementById('meDelDlg').textContent")
            check('Xóa hồ sơ game thủ?' in txt and 'không lấy lại được' in txt and 'tin nhắn' in txt, 'the box says what is deleted and that it cannot be undone')
            if KIND == 'iphone':     # the iPhone app has no coupons, and its page must not even carry the words
                check(not await vis('#meDelCp') and 'giảm giá' not in txt and 'giảm giá' not in await pg.content(), 'iPhone: nothing about discount coupons, in the box or anywhere in the page')
            else:
                check(await vis('#meDelCp') and 'HSTEST20' in txt, 'an unused discount coupon is named, so the customer can copy it first')
            await shot('2-ask-again')
            # 2. keep the profile
            await pg.click('#meDelNo'); await pg.wait_for_timeout(300)
            check(not await vis('#meDelDlg') and not any(c[0] == '/del' for c in calls), '"Giữ hồ sơ" closes the box, nothing sent')
            # 3. the server cannot delete
            srvr['del'] = 'fail'
            await pg.click('#meEditBtn'); await pg.wait_for_timeout(200); await pg.click('#meDlgDel'); await pg.wait_for_timeout(200)
            await pg.click('#meDelOk'); await pg.wait_for_timeout(1200)
            st = await pg.evaluate(STATE)
            check(await vis('#meDelDlg') and await vis('#meDelErr') and not st['off'] and not st['meOff'] and st['cache'], 'server could not delete: the box says so, the profile stays')
            check('Hồ sơ vẫn còn nguyên' in await pg.evaluate("()=>document.getElementById('meDelErr').textContent"), "the server's own words are shown")
            # 4. delete
            srvr['del'] = 'ok'; n0 = len(calls)
            await pg.click('#meDelOk'); await pg.wait_for_timeout(1500)
            sent = [c for c in calls[n0:] if c[0] == '/del']
            check(len(sent) == 1 and sent[0][1].get('sure') == 1 and sent[0][1].get('dev') == dev, 'one /me/del {dev, sure: 1} sent')
            st = await pg.evaluate(STATE)
            check(st['off'] and st['meOff'] == 1, 'the app is in the "profile deleted" state')
            check(st['cache'] is None and st['fr'] is None, 'what the app remembered of the profile is cleared')
            check(not await vis('#meDelDlg') and not await vis('#meDlg'), 'the boxes are closed')
            check(await vis('#p-hoso .me-gone') and not await vis('#meHero') and not await vis('#meTabs'), 'profile page shows only "Bạn đã xóa hồ sơ game thủ"')
            check(not await vis('#dkMeChip'), 'the xu chip is gone')
            check(await pg.evaluate("()=>window.hsApi.me.dev()") == dev, 'the device code itself is kept (the app needs it to run)')
            await shot('3-deleted')
            await go('ban')
            check(await vis('#p-ban .me-gone') and not await vis('#meFrCard'), 'the friends page shows the same card, no friends list')
            # 5. silence: nothing to the profile server or the chat server
            n1, s1 = len(calls), len(socks)
            for p_ in ('hoso', 'choi', 'ban', 'hoso'):
                await go(p_)
            await pg.evaluate("()=>{ document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('pagehide')); }")
            await pg.wait_for_timeout(5500)
            check(len(calls) == n1 and len(socks) == s1, 'deleted: opening screens sends nothing to the profile or chat server (%d calls, %d sockets)' % (len(calls) - n1, len(socks) - s1))
            await pg.reload(); await pg.wait_for_timeout(7000)
            if KIND == 'iphone':
                await pg.evaluate("()=>document.documentElement.classList.add('hs-ios')")
            st = await pg.evaluate(STATE)
            check(st['off'] and len(calls) == n1 and len(socks) == s1, 'deleted: still so after the page is loaded again, and still nothing sent (%d calls, %d sockets)' % (len(calls) - n1, len(socks) - s1))
            await go('hoso')
            check(await vis('#p-hoso .me-gone') and not await vis('#meHero'), 'the "deleted" card is there after loading again')
            # 6. a new profile
            srvr['new'] = 'busy'
            await pg.click('#p-hoso [data-me-new]'); await pg.wait_for_timeout(1200)
            st = await pg.evaluate(STATE)
            check(st['off'] and st['meOff'] == 1 and await vis('#p-hoso .me-gone .me-err'), 'server refuses a new profile: the card says so, still deleted')
            srvr['new'] = 'ok'
            await pg.click('#p-hoso [data-me-new]'); await pg.wait_for_timeout(1800)
            st = await pg.evaluate(STATE)
            check(not st['off'] and not st['meOff'] and st['name'] == 'Game thủ mới', '"Tạo hồ sơ mới" brings a new, empty profile')
            check(await vis('#meHero') and not await vis('#p-hoso .me-gone'), 'the profile page is back')
            await shot('4-new-profile')
            bad = [x for x in errs + (st.get('logs') or []) if any(w in str(x) for w in BAD)]
            check(not bad, 'no script errors on the way' + (': ' + ' | '.join(str(x) for x in bad[:4]) if bad else ''))
            gone_unhandled = [x for x in errs if 'Bạn đã xóa hồ sơ' in x]
            check(not gone_unhandled, 'no unhandled "profile deleted" rejection' + (': ' + gone_unhandled[0] if gone_unhandled else ''))
        except Exception as e:
            check(False, 'the walk stopped: ' + str(e)[:400])
            await shot('stopped')
        await b.close()
    srv.shutdown()
    if tmp:
        tmp.cleanup()
    for n in notes:
        print('  ' + n)
    if fails:
        print('profile_delete: FAILED (%d)' % len(fails)); return 1
    print('profile_delete: ok'); return 0


if __name__ == '__main__':
    sys.exit(asyncio.run(main()))
