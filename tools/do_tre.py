"""Do tre chu dich (31/12/2026): thoi gian tu luc app nhan cau tieng Anh (hsFitT.tt) toi luc chu tieng Viet hien tren trang.
Cau co san trong may (tput), may chu kho gia tra loi sau KHO_MS, may chu giong gia: /g co kho giong, /a tra 404 sau VO_MS.
Chi in thoi gian, khong co ban dich that."""
import argparse, asyncio, functools, http.server, json, pathlib, re, statistics, sys, threading
from playwright.async_api import async_playwright
ap = argparse.ArgumentParser(); ap.add_argument('page'); ap.add_argument('--name'); ap.add_argument('--speak', type=int, default=0)
ap.add_argument('--kho-ms', type=int, default=500); ap.add_argument('--vo-ms', type=int, default=300); ap.add_argument('--n', type=int, default=30)
O = ap.parse_args(); PAGE = pathlib.Path(O.page).resolve()

RUN = r"""async(a)=>{
  var T=window.hsFitT; if(!T) return {err:'no hooks'};
  var sp=document.getElementById('hsSpeak'); if(sp){ sp.checked=!!a.speak; try{ sp.dispatchEvent(new Event('change',{bubbles:true})); }catch(e){} }
  var vk=document.getElementById('hsVoiceKho'); if(vk) vk.checked=true;
  T.setg('Timing Test Game');
  var w=function(ms){ return new Promise(function(r){ setTimeout(r,ms); }); };
  T.tput('A warm up line for the timing check.','Câu khởi động.',1,1);
  try{ await T.tt('A warm up line for the timing check.'); }catch(e){}
  await w(1500);
  var out=[];
  for(var i=1;i<=a.n;i++){
    var en='This is timing line number '+i+', are you ready now?', vi='Câu đo thời gian số '+i+' xong rồi.';
    T.tput(en,vi,1,1);
  }
  for(var i=1;i<=a.n;i++){
    var en='This is timing line number '+i+', are you ready now?', key='gian số '+i+' xong';
    var t0=0, got=0;
    var p=new Promise(function(res){ var ob=new MutationObserver(function(){ if(document.body.textContent.indexOf(key)>=0){ got=performance.now(); ob.disconnect(); res(); } }); ob.observe(document.body,{subtree:true,childList:true,characterData:true}); setTimeout(function(){ ob.disconnect(); res(); },5000); });
    t0=performance.now();
    var tp=T.tt(en);
    await p; try{ await tp; }catch(e){}
    out.push(got?Math.round((got-t0)*10)/10:-1);
    await w(900);
  }
  return {ms:out};
}"""

async def main():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(PAGE.parent)); h.log_message = lambda *a, **k: None
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), h); threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = 'http://127.0.0.1:%d/' % srv.server_address[1]
    st = {'q': 0, 'g': 0, 'a': 0}
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 1280, 'height': 800}, service_workers='block')
        pg = await ctx.new_page()
        async def route(r):
            u = r.request.url
            if u.startswith(base) or u.startswith('data:') or u.startswith('blob:'): return await r.continue_()
            if 'hongsub-kho' in u and u.rstrip('/').endswith('/q'):
                st['q'] += 1; await asyncio.sleep(O.kho_ms / 1000)
                return await r.fulfill(status=200, content_type='application/json', body=json.dumps({'r': [], 'tl': [], 'na': ''}))
            if 'hongsub-voice' in u and '/g?' in u:
                st['g'] += 1; return await r.fulfill(status=200, content_type='application/json', body=json.dumps({'n': 1000, 'at': 0, 'cv': '2'}))
            if 'hongsub-voice' in u and '/a/' in u:
                st['a'] += 1; await asyncio.sleep(O.vo_ms / 1000); return await r.fulfill(status=404, body='')
            return await r.abort()
        await pg.route('**/*', route)
        await pg.goto(base + PAGE.name + '?hstest'); await pg.wait_for_timeout(3000)
        res = await asyncio.wait_for(pg.evaluate(RUN, {'speak': O.speak, 'n': O.n}), 400)
        await b.close()
    srv.shutdown()
    ms = [x for x in res.get('ms', []) if x >= 0]; miss = len([x for x in res.get('ms', []) if x < 0])
    if not ms: print('%s speak=%d: NO LINE SHOWN %s' % (O.name, O.speak, res)); return 1
    ms.sort(); q = lambda f: ms[min(len(ms) - 1, int(f * len(ms)))]
    print('RESULT %-6s speak=%d n=%d shown, %d not shown in 5 s | median %.1f ms p90 %.1f max %.1f | kho asks %d, voice clips asked %d'
          % (O.name, O.speak, len(ms), miss, statistics.median(ms), q(0.9), ms[-1], st['q'], st['a']))
    return 0
sys.exit(asyncio.run(main()))
