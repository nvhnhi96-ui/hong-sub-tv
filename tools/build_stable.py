#!/usr/bin/env python3
"""12/12/2026 step 0 + 1 (shop: "làm đi", "cứ theo thứ tự làm"): the 1.0.393 TV page goes INTO the app package.

Until now every start of the TV app fetched a page from the internet and wrote it over the app (twice on LG: the
newest app page, then the 1.0.393 page), and the same day GitHub gave the TVs a wrong page (07:38) and a build stamp
made every fetch of 1.0.393 "fail" (11:01). The two TV apps that run for hours (Dịch Phụ Đề Game, Console Translator)
carry their page in the package. So now:

  stable.html  the 1.0.393 page (LG: webos/rollback-1.0.393-lg.html, Samsung: tizen/test-1.0.393.html) with a small
               watch script: it records each run (for the safety net in the loader), sends the same "still running"
               notes as before, and, after 90 s of play, fetches a newer copy in the background (only if the shop changed
               the page), kept on the TV for the NEXT start, never swapped in while playing.
  stable.txt   "<id> <version>": id = a fingerprint of the page, so a TV only downloads a page that really changed.

The loader opens it for the TVs listed in webos/stable-tvs.txt (the shop's TV first), see webos/loader.html.

usage: build_stable.py lg|samsung <version> <out-dir>
"""
import hashlib, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = {'lg': ROOT / 'webos' / 'rollback-1.0.393-lg.html', 'samsung': ROOT / 'tizen' / 'test-1.0.393.html'}
LABEL = {'lg': 'LG', 'samsung': 'Samsung'}

# ES5 only: the oldest TVs run Chrome 38. Placeholders: %ID% %VER% %PLAT% %LABEL%
WATCH = r"""<script>
/* Hóng Sub, bản 1.0.393 cài sẵn trong app (12/12/2026). Kept on purpose small: one 30 s timer, and on LG one 10 s
   "still in use" call while the game picture shows. */
(function(){
var S=window.HS_STABLE||{}, ls=null, t0=Date.now(), id=S.id, ver=S.ver, plat=S.plat;
try{ ls=window.localStorage; }catch(e){ return; }
function g(k){ try{ return JSON.parse(ls.getItem(k)); }catch(e){ return null; } }
function s(k,v){ try{ ls.setItem(k,JSON.stringify(v)); }catch(e){} }
function vn(v){ var p=String(v||'').split('.'); return (+p[0]||0)*1e8+(+p[1]||0)*1e4+(+p[2]||0); }
/* a short diary of its own (the page's diary hs.tlog is rewritten by the page) */
function note(m){ var a=g('hs.st.log'); if(!(a instanceof Array)) a=[]; var d=new Date(), p=function(x){ return ('0'+x).slice(-2); };
  a.push(p(d.getHours())+':'+p(d.getMinutes())+':'+p(d.getSeconds())+' '+m); if(a.length>20) a=a.slice(-20); s('hs.st.log',a); }
/* 1. the run, for the safety net in the loader: a page that closes within a minute twice is set aside */
var run={v:id,ver:ver,t0:t0,at:t0,end:0,from:S.from||'gói cài'}; s('hs.st.run',run);
note('mở bản 1.0.393 '+(S.from==='tải về'?'đã tải về ':'cài sẵn ')+'('+id+', '+ver+')');
setInterval(function(){ run.at=Date.now(); s('hs.st.run',run); },30000);
var bye=function(){ run.at=Date.now(); run.end=1; s('hs.st.run',run); };
window.addEventListener('pagehide',bye); window.addEventListener('beforeunload',bye);
/* 2. the same notes as before to the shop (relay "alive" at 3, 10, 30, 60 s; one report at 3 min, at most 3 a day) */
function tl(){ var a=g('hs.tlog'); return a instanceof Array?a:[]; }
function code(){ return (window.hsTv&&hsTv.P&&hsTv.P.code)||''; }
function pic(){ var v=document.getElementById('tvin'); return (document.documentElement.className==='see'||(v&&!v.paused&&v.readyState>2))?'có':'chưa'; }
function post(u,o){ try{ var x=new XMLHttpRequest(); x.open('POST',u,true); x.setRequestHeader('Content-Type','text/plain'); x.send(JSON.stringify(o)); }catch(e){} }
function head(){ return 'bản 1.0.393 '+(S.from==='tải về'?'đã tải về':'cài sẵn')+' '+id+', chạy '+Math.round((Date.now()-t0)/1000)+' giây, hình: '+pic(); }
function d(){ var c=code(); if(!/^[A-Z0-9]{4,10}$/.test(c)) return; var st=g('hs.st.log')||[];
  post('https://hongsub-relay.nvhnhi96.workers.dev/push',{room:c+'T',kind:'alive',vi:'tv 1.0.393',en:('tl '+head()+' | '+st.slice(-4).join(' | ')+' | '+tl().slice(-10).join(' | ')).slice(0,1490)}); }
function b(){ try{ var day=new Date().toDateString(), k=g('hs.stn'); if(!k||k.d!==day) k={d:day,n:0}; if(k.n>=3) return; k.n++; s('hs.stn',k); }catch(e){}
  var c=code();
  post('https://honggame.store/wp-json/hgs-sub/v1/report',{kind:'tv-out',ver:('App TV %LABEL% 1.0.393 cài sẵn').slice(0,60),head:('Theo dõi: '+head()+', ẩn: '+(document.hidden?'có':'không')+' | mã TV '+c).slice(0,200),
    text:'Hóng Sub - báo lỗi\nTheo dõi bản 1.0.393 cài sẵn trên TV %LABEL%\nTV: '+navigator.userAgent+'\nMã TV: '+c+'\n'+head()+'\n\nBản cài sẵn:\n'+(g('hs.st.log')||[]).join('\n')+'\n\nNhật ký:\n'+tl().join('\n')}); }
[3000,10000,30000,60000].forEach(function(ms){ setTimeout(d,ms); }); setTimeout(b,180000);
/* 2b. LG only (shop 12/12 12:21: "nếu hữu dụng cũng nên làm luôn"): while the game picture shows, the TV is told every
   10 s that someone is using it, as Console Translator does (LG closes an app over the HDMI picture after ~120 s with no
   remote, some 2017 TVs after ~15 s). One small call to the TV; nothing when the picture is not up, so an idle TV still
   sleeps. The first answer goes into this diary (works / refused). */
if(plat==='lg'&&window.PalmServiceBridge){ var ab=[], aOk=0;
  setInterval(function(){ if(document.hidden||pic()!=='có') return;
    try{ var br=new PalmServiceBridge(); ab.push(br); if(ab.length>6) ab.splice(0,ab.length-6);
      br.onservicecallback=function(m){ if(aOk) return; var j=null; try{ j=JSON.parse(m); }catch(e){} aOk=1;
        note(j&&j.returnValue===false?'TV LG không nhận lệnh "vẫn đang dùng": '+(j.errorText||j.errorCode||''):'TV LG nhận lệnh "vẫn đang dùng"'); };
      br.call('luna://com.webos.surfacemanager.screenSaver/restartUserActivityTimer','{}'); }catch(e){ if(!aOk){ aOk=1; note('lệnh "vẫn đang dùng" lỗi: '+((e&&e.message)||'')); } } },10000); }
/* 3. a newer copy, fetched once in the background after 90 s of play and kept for the next start (never swapped in
   now). Only when the shop changed the page (a different fingerprint), never one already set aside, never older than
   the one in the package. Two places (GitHub, then jsDelivr), as for the other files. The TV lists are refreshed too. */
var BASE=['https://raw.githubusercontent.com/nvhnhi96-ui/hong-sub-tv/','https://cdn.jsdelivr.net/gh/nvhnhi96-ui/hong-sub-tv@'];
function get(path,ms,ok,cb){ var k=0, one=function(){ var x=new XMLHttpRequest(), fin=false;
    var t=setTimeout(function(){ if(fin) return; fin=true; try{ x.abort(); }catch(e){} next(); },ms);
    x.onreadystatechange=function(){ if(x.readyState!==4||fin) return; fin=true; clearTimeout(t); var h=x.status===200?String(x.responseText||''):''; if(ok(h)) cb(h); else next(); };
    try{ x.open('GET',BASE[k]+path+(k===0?'?t='+Date.now():''),true); x.send(); }catch(e){ if(!fin){ fin=true; clearTimeout(t); next(); } } };
  var next=function(){ if(++k<BASE.length) one(); else cb(null); }; one(); }
setTimeout(function(){
  get('main/webos/stable-tvs.txt',8000,function(h){ return h.length<20000&&!/</.test(h); },function(h){ if(h!==null) try{ ls.setItem('hs.sttvs',h); }catch(e){} });
  get('tv-live/%PLAT%/stable.txt',8000,function(h){ return /^[0-9a-f]{10} \d+\.\d+\.\d+\s*$/.test(h); },function(h){
    if(h===null) return; var p=h.replace(/\s+$/,'').split(' '), nid=p[0], nver=p[1], pkg=g('hs.st.pkg')||{};
    if(nid===id||nid===ls.getItem('hs.st.id')||nid===ls.getItem('hs.st.bad')) return;
    if(vn(nver)<=vn(pkg.ver||ver)) return;
    note('có bản 1.0.393 mới hơn ('+nid+', '+nver+'), tải ngầm');
    get('tv-live/%PLAT%/stable.html',30000,function(x){ return x.indexOf("HS_STABLE={id:'"+nid+"'")>0&&x.lastIndexOf('</html>')>x.length-200; },function(x){
      if(x===null){ note('tải bản mới lỗi, lần sau thử lại'); return; }
      try{ ls.setItem('hs.st.html',x); ls.setItem('hs.st.id',nid); ls.setItem('hs.st.ver',nver); note('đã tải bản mới, lần mở app sau sẽ dùng'); }
      catch(e){ note('không lưu được bản mới trên TV ('+((e&&e.name)||'lỗi')+')'); } }); });
},90000);
})();
</script>
"""


def build(plat, ver, out):
    src = SRC[plat].read_text(encoding='utf-8')
    if "var VERSION='1.0.393'" not in src:
        sys.exit('build_stable: %s is not the 1.0.393 page' % SRC[plat])
    watch = WATCH.replace('%PLAT%', plat).replace('%LABEL%', LABEL[plat])
    pid = hashlib.sha1((src + watch).encode('utf-8')).hexdigest()[:10]
    tag = "<script>window.HS_STABLE={id:'%s',ver:'%s',plat:'%s'};</script>\n" % (pid, ver, plat)
    if src.count('<head>') != 1 or src.count('</body>') != 1:
        sys.exit('build_stable: <head> / </body> not found once in %s' % SRC[plat])
    page = src.replace('<head>', '<head>\n' + tag, 1)
    cut = page.rindex('</body>')
    page = page[:cut] + watch + page[cut:]
    out = pathlib.Path(out)
    out.mkdir(parents=True, exist_ok=True)
    (out / 'stable.html').write_text(page, encoding='utf-8')
    (out / 'stable.txt').write_text('%s %s\n' % (pid, ver), encoding='utf-8')
    return pid


if __name__ == '__main__':
    if len(sys.argv) != 4 or sys.argv[1] not in SRC:
        sys.exit(__doc__)
    print(build(sys.argv[1], sys.argv[2], sys.argv[3]))
