"""31/12/2026: the game's sound through one player for the whole game (AudioWorklet): a tone sent as the console sends its packets (10 ms each, unevenly)
must come out whole.   python3 tieng.py <page.html> [chromium|webkit]"""
import asyncio, http.server, os, sys, threading
from playwright.async_api import async_playwright
PAGE = sys.argv[1]; ENG = sys.argv[2] if len(sys.argv) > 2 else 'webkit'; good, bad = [0], []
def ok(c, t): print(('  đúng ' if c else '  HỎNG ') + t, flush=True); good.__setitem__(0, good[0] + 1) if c else bad.append(t)
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(s): b = open(PAGE, 'rb').read(); s.send_response(200); s.send_header('Content-Type', 'text/html; charset=utf-8'); s.end_headers(); s.wfile.write(b)
    def log_message(s, *a): pass
JS = """async (ring)=>{ window.HS_AV={ring:ring?1:0}; var T=hsPsT, P=T.PS, W=ms=>new Promise(r=>setTimeout(r,ms)); P.actx=new AudioContext({sampleRate:48000}); await P.actx.resume();
  P.aOut=0; P.anext=0; P.lastAh={channels:2,rate:48000,frame_size:480}; P.vtap=P.actx.createGain();
  var u=URL.createObjectURL(new Blob(['registerProcessor("rec",class extends AudioWorkletProcessor{process(i){ if(i[0].length) this.port.postMessage([i[0][0].slice(),(i[0][1]||i[0][0]).slice()]); return true; }})'],{type:'text/javascript'})); await P.actx.audioWorklet.addModule(u);
  var rec=new AudioWorkletNode(P.actx,'rec'), L=[], R=[]; rec.port.onmessage=e=>{ L.push(e.data[0]); R.push(e.data[1]); }; P.vtap.connect(rec); rec.connect(P.actx.destination);
  var ph=0, f=440*2*Math.PI/48000, sent=0; function pk(){ var a=new Float32Array(960); for(var i=0;i<480;i++){ a[i]=.5*Math.sin(ph); a[480+i]=.25*Math.sin(ph); ph+=f; } sent++; T.pcm(a,2,480,48000); }
  pk(); await W(700); L.length=R.length=0; ph=0; sent=0; var t0=performance.now();
  while(performance.now()-t0<6000){ while(sent*10<performance.now()-t0+20) pk(); await W(sent%7===0?23:9); } await W(400);
  var j=(A)=>{ var n=0; A.forEach(x=>n+=x.length); var o=new Float32Array(n), k=0; A.forEach(x=>{ o.set(x,k); k+=x.length; }); return o; }, l=j(L), r=j(R), a=0, b=l.length-1; while(a<l.length&&Math.abs(l[a])<1e-4) a++; while(b>0&&Math.abs(l[b])<1e-4) b--;
  var jump=0, gap=0, z=0, pk2=0, bal=0; for(var i=a+1;i<b;i++){ var d=Math.abs(l[i]-l[i-1]); if(d>.06) jump++; if(Math.abs(l[i])<1e-5) z++; else { if(z>40) gap++; z=0; } pk2=Math.max(pk2,Math.abs(l[i])); bal=Math.max(bal,Math.abs(r[i]-l[i]/2)); }
  var g=T.ring(); return {giay:(b-a)/48000,gui:sent/100,nhay:jump,ho:gap,to:pk2,lech:bal,ring:!!(g&&g.node),lead:Math.round(1000*Math.max(P.lmA||0,P.lmB||0))}; }"""
async def main():
    sv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); threading.Thread(target=sv.serve_forever, daemon=True).start()
    async with async_playwright() as p:
        b = await getattr(p, ENG).launch(**({'args': ['--autoplay-policy=no-user-gesture-required']} if ENG == 'chromium' else {})); cx = await b.new_context(); await cx.route(lambda u: '127.0.0.1' not in u, lambda r: r.abort()); 
        for ring in (1, 0):
            pg = await cx.new_page(); await pg.add_init_script("window.HSIOS={port:1,token:'t',ver:'1'}; window.webkit=window.webkit||{}; Object.defineProperty(window.webkit,'messageHandlers',{configurable:true,value:{hs:{postMessage:function(){}}}});")
            await pg.goto('http://127.0.0.1:%d/' % sv.server_port); await pg.wait_for_timeout(1500)
            try: x = await asyncio.wait_for(pg.evaluate(JS, ring), 30)
            except Exception as e: ok(False, 'không chạy được: ' + str(e)[:200]); continue
            print('một bộ phát' if ring else 'cách cũ', x)
            if ring: ok(x['ring'], 'mở được bộ phát dùng suốt'); ok(abs(x['giay'] - x['gui']) < .15, 'phát đủ thời lượng'); ok(x['nhay'] == 0 and x['ho'] == 0, 'liền mạch, không lách tách'); ok(.45 < x['to'] < .55 and x['lech'] < .02, 'đúng độ to, đúng trái phải'); ok(20 < x['lead'] < 120, 'trễ nhỏ: đệm %d ms' % x['lead'])
            await pg.close()
        await b.close()
    print('tieng: %d đúng, %d hỏng' % (good[0], len(bad))); return 1 if bad else 0
sys.exit(asyncio.run(main()))
