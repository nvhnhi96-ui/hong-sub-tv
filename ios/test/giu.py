"""31/12/2026 (shop: "iPhone chơi lâu có thể bị tắt ngang", "làm"): the page is ended in the middle of a game (or renews itself) and the next
one goes on with the same console: real core, real page; the picture is the sample film.
   python3 giu.py <hsrp-test binary> <web root> <sample.h264> [chromium|webkit]"""
import asyncio, subprocess, sys, time
from playwright.async_api import async_playwright
BIN, ROOT, SAMPLE = sys.argv[1:4]; ENG = sys.argv[4] if len(sys.argv) > 4 else 'webkit'
good, bad = [0], []
def ok(c, t):
    if c: good[0] += 1
    else: bad.append(t); print('  HỎNG', t, flush=True)
INIT = """window.HSIOS={port:%d,token:'tok',ver:'1.0.1 (1)',ocr:1,fresh:1,run:{n:1,again:%d,webKills:0,closed:-1,mem:2000,memWarns:0}}; window.__m=[];
 window.webkit=window.webkit||{}; Object.defineProperty(window.webkit,'messageHandlers',{configurable:true,value:{hs:{postMessage:function(m){ if(m.cmd==='ocr'){ setTimeout(function(){ window.hsOcrNat&&hsOcrNat(m.id,{ok:true,lines:[],ms:5}); },20); return; } __m.push(m.cmd); }}}});
 (function(){ var L='hongsub.v1.'; localStorage.setItem(L+'regionSet','true'); localStorage.setItem(L+'n1','{"v":1}');
   localStorage.setItem(L+'psm',JSON.stringify({account:'AAAAAAAAAAA=',onlineId:'ThuNghiem',hosts:{X:{id:'X',name:'PS5 thu',ps5:true,addr:'127.0.0.9',regist_key:'AAAAAAAAAAAAAAAAAAAAAA==',morning:'AAAAAAAAAAAAAAAAAAAAAA==',mac:'000000000000'}}})); })();"""
# a browser without H.264 (the test Chromium) gets a decoder that draws: what comes from the core is still the real thing
MOCK = """if(%s){ window.__keys=0; window.VideoDecoder=function(o){ var s=this; s.state='unconfigured'; s.decodeQueueSize=0; var c=new OffscreenCanvas(640,360), x=c.getContext('2d'), n=0, seen=false;
  s.configure=function(){ s.state='configured'; }; s.close=function(){ s.state='closed'; }; s.decode=function(ch){ if(ch.type==='key') seen=true, __keys++; if(!seen){ o.error(new Error('no key')); return; } x.fillStyle='hsl('+(n++%%360)+',50%%,40%%)'; x.fillRect(0,0,640,360); o.output(new VideoFrame(c,{timestamp:ch.timestamp})); }; }; window.VideoDecoder.isConfigSupported=function(c){ return Promise.resolve({supported:true,config:c}); }; }"""
ST = "(function(){ var P=hsPsApi.PS, S=hsApi.S; return {k:P.frames,host:P.host&&P.host.name,run:!!S.running,stream:!!S.stream,full:document.documentElement.classList.contains('hs-pfs'),msg:__m.slice(),log:hsApi.logs().join('\\n')}; })()"
async def main():
    core = subprocess.Popen([BIN, '0', 'tok', ROOT], stdout=subprocess.PIPE, stderr=open('core-giu.log', 'w')); port = int(core.stdout.readline())
    async with async_playwright() as p:
        b = await getattr(p, ENG).launch(); cx = await b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, device_scale_factor=2); errs = []
        await cx.route(lambda u: '127.0.0.1' not in u, lambda r: r.abort())
        async def page(again=0):
            pg = await cx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)[:300]) if 'ResizeObserver' not in str(e) else None)
            await pg.add_init_script(INIT % (port, again)); await pg.add_init_script(MOCK % ('true' if ENG == 'chromium' else 'false')); t = time.time(); await pg.goto('http://127.0.0.1:%d/index.html' % port); return pg, t
        async def play(pg, run=True):
            await pg.evaluate("hsPsApi.PS.last=hsPsApi.PS.host={id:'X',name:'PS5 thu',addr:'127.0.0.9',ps5:true,state:'ready'}; hsPsApi.view(); hsPsApi.dps.raw.send('hold 30000\\nfeed %s 30 100000 1'); 0" % SAMPLE)
            for i in range(40):
                await pg.wait_for_timeout(200)
                if (await pg.evaluate(ST))['k'] > 5: break
            if run: await pg.evaluate("hsApi.start()")
            await pg.wait_for_timeout(3600)
        async def wait(pg, t, n=60):
            for i in range(n * 5):
                try: s = await pg.evaluate(ST)
                except Exception: s = {'k': 0}
                if s['k'] > 0 and s.get('stream'): return s, time.time() - t
                await pg.wait_for_timeout(200)
            return s, -1
        print('1. iOS tắt trang giữa chừng'); a, t = await page(); await a.wait_for_timeout(2500); await play(a); s = await a.evaluate(ST); ok(s['k'] > 20 and s['run'], 'trang đầu: chưa chạy %s' % {k: s[k] for k in ('k', 'run')})
        await a.evaluate("window.dispatchEvent=function(){ return true }"); await a.close(run_before_unload=False); c, t = await page(1); s, d = await wait(c, t); print('   có hình lại sau %.1f giây' % d); ok(0 < d < 9, 'trang mới: không có hình lại')
        await c.wait_for_timeout(1500); s = await c.evaluate(ST); ok(s['host'] == 'PS5 thu' and 'nhận tiếp máy' in s['log'], 'trang mới: không nhận tiếp máy đang giữ'); ok(s['run'], 'trang mới: không tự dịch tiếp'); k = s['k']; await c.wait_for_timeout(1500); ok((await c.evaluate(ST))['k'] > k + 20, 'trang mới: hình đứng')
        ok('PS: kết nối' not in s['log'], 'trang mới: lại nối từ đầu')
        x = await c.evaluate("[!!(hsPsApi.PS.adec&&hsPsApi.PS.adec.wasm),hsPsApi.PS.aOut,hsPsApi.PS.aErr||0]"); ok(x[0] and x[1] > 50 and not x[2], 'tiếng game: phải do bộ giải của app làm (bộ giải của iPhone làm trang phình mãi) %s' % x)
        print('2. tự mở trang mới'); why = await c.evaluate("hsFreshT.why()"); ok(why == 'chưa tới giờ', 'mới mở mà đã đòi mở lại: ' + why)
        await c.evaluate("hsApi.S.t0=Date.now()-46*60000; hsFreshT.b.at=0; 0"); await c.wait_for_timeout(300)
        for set_, back, want in (("hsFreshT.b.touch=Date.now()", "hsFreshT.b.touch=0", 'đang dùng điện thoại'), ("hsFreshT.b.pad=Date.now()", "hsFreshT.b.pad=0", 'đang bấm tay cầm qua điện thoại'), ("hsApi.S.hist.unshift({en:'New line',vi:'x'})", "0", 'đang có thoại')):
            r = await c.evaluate("(function(){ hsFreshT.b.touch=0; hsFreshT.b.pad=0; %s; var w=hsFreshT.why(); %s; return w; })()" % (set_, back)); ok(r == want, 'phải chờ vì "%s", lại là "%s"' % (want, r))
        ok('fresh' not in (await c.evaluate(ST))['msg'], 'mở lại khi đang bận')
        for i in range(12):
            await c.wait_for_timeout(1000)
            if 'fresh' in (await c.evaluate("__m")): break
        ok('fresh' in await c.evaluate("__m"), 'lúc yên không tự mở lại: ' + await c.evaluate("hsFreshT.why()")); await c.wait_for_timeout(200); await c.close()
        e, t = await page(); s, d = await wait(e, t); print('   có hình lại sau %.1f giây' % d); await e.wait_for_timeout(1500); s = await e.evaluate(ST); ok(0 < d < 9 and s['run'], 'sau khi tự mở lại: %s' % s['run']); ok('freshOk' in s['msg'], 'không báo cho app biết đã xong'); ok('TẮT NGANG' not in s['log'], 'tự mở lại mà tính là bị tắt ngang'); ok('đã mở. Đang tìm' not in s['log'], 'báo lên TV thừa')
        print('3. bấm Dừng rồi mở lại'); await e.evaluate("document.getElementById('hsPsEnd').click()"); await e.wait_for_timeout(700); ok(await e.evaluate("hsFreshT.back()") is None, 'đã dừng mà còn nhớ'); await e.close(); f, t = await page(); await f.wait_for_timeout(4000); s = await f.evaluate(ST); ok(not s['run'] and 'nhận tiếp' not in s['log'], 'đã dừng mà mở app lại tự chơi tiếp')
        print('4. lõi không còn giữ (app bị tắt hẳn)'); await play(f); await f.evaluate("hsPsApi.dps.raw.send('hold 0')"); await f.wait_for_timeout(200); await f.close(); g, t = await page(1); await g.wait_for_timeout(6000); s = await g.evaluate(ST); ok('nhận tiếp máy' not in s['log'] and 'tìm máy' in s['log'], 'không đi đường nối lại thường'); await g.close()
        ok(not errs, 'lỗi mã %s' % errs[:3]); await b.close()
    core.kill(); print('giu: %d đúng, %d hỏng' % (good[0], len(bad))); return 1 if bad else 0
sys.exit(asyncio.run(main()))
