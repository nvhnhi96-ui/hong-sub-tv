#!/usr/bin/env python3
"""Hóng Sub for Samsung TVs (Tizen): built from the LG (webOS) app so both stay the same.
What differs on Samsung: the HDMI picture comes from tizen.tvwindow (shown behind a see-through page),
Back is key 10009, the app quits through tizen.application, and the TV's IP comes from webapis/systeminfo.
Usage: python3 tizen/build.py <version>   -> writes tizen/app/ (index.html, config.xml, icon.png, fonts/)"""
import pathlib, re, shutil, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / 'webos'
OUT = ROOT / 'tizen' / 'app'
ver = (sys.argv[1] if len(sys.argv) > 1 else '1.0.0').strip()
if not re.fullmatch(r'\d+\.\d+\.\d+', ver):
    sys.exit('version must look like 1.0.76')

t = (SRC / 'index.html').read_text(encoding='utf-8')

def rep(a, b, n=1):
    global t
    if t.count(a) != n:
        sys.exit('tizen build: expected %d of %r, found %d' % (n, a[:70], t.count(a)))
    t = t.replace(a, b)

# 10/12/2026 test for the shop's TV (83T5XL, Samsung The Frame 2022, Tizen 6.5): a Tizen 6 TV of a customer (MKAHTN)
# ran the 1.0.393 page for hours on 8/12 and stopped at every picture from the moment it took 1.0.564 the same evening.
# Until 13/12 the shop's TV opens tizen/test-1.0.393.html (that page exactly, not switching itself to newer) before
# anything of this page runs, the way the loader opens a page. A few lines added to it send its diary to the phone and
# "still running" notes to the shop's server. If it cannot be fetched, this page runs as usual.
T393 = r"""
function t393(){ try{
  if(typeof tizen==='undefined') return false;   /* 11/12: the rollback, every Samsung TV (see the note in webos/index.html) */
  var c=''; try{ c=JSON.parse(localStorage.getItem('hs.code')||'""'); }catch(e){}
  if(sessionStorage.getItem('hs.t393')) return false;
  var SV="var VERSION='"+"1.0.393'", done=false;
  var fin=function(h){ if(done) return; done=true;
    if(!h||h.indexOf(SV)<0){ try{ sessionStorage.setItem('hs.t393','fail'); }catch(e){} location.reload(); return; }
    try{ localStorage.setItem('hs.t393.html',h); }catch(e){}
    var inj='<script>(function(){var t0=Date.now();function tl(){try{return JSON.parse(localStorage.getItem("hs.tlog"))||[];}catch(e){return [];}}'
      +'function code(){return (window.hsTv&&hsTv.P&&hsTv.P.code)||"";}function pic(){return document.documentElement.className==="see"?"có":"chưa";}'
      +'function post(u,o){if(localStorage.getItem("hs.noRep")==="1")return;try{var x=new XMLHttpRequest();x.open("POST",u,true);x.setRequestHeader("Content-Type","text/plain");x.send(JSON.stringify(o));}catch(e){}}'
      +'function d(){var c=code();if(!/^[A-Z0-9]{4,10}$/.test(c))return;post("https://hongsub-relay.nvhnhi96.workers.dev/push",{room:c+"T",kind:"alive",vi:"tv 1.0.393",en:("tl bản quay về 1.0.393, chạy "+Math.round((Date.now()-t0)/1000)+" giây, hình: "+pic()+" | "+tl().slice(-12).join(" | ")).slice(0,1490)});}'
      +'function b(){try{var day=new Date().toDateString(),k=JSON.parse(localStorage.getItem("hs.t393n")||"null");if(!k||k.d!==day)k={d:day,n:0};if(k.n>=3)return;k.n++;localStorage.setItem("hs.t393n",JSON.stringify(k));}catch(e){}var c=code(),sec=Math.round((Date.now()-t0)/1000);post("https://hongsub-api.nvhnhi96.workers.dev/report",{kind:"tv-out",ver:"App TV Samsung 1.0.393 (bản quay về)",head:"Theo dõi: bản quay về 1.0.393 còn chạy "+sec+" giây | hình: "+pic()+", ẩn: "+(document.hidden?"có":"không")+" | mã TV "+c,'
      +'text:"Hóng Sub - báo lỗi\\nTheo dõi bản quay về 1.0.393 trên TV Samsung\\nTV: "+navigator.userAgent+"\\nMã TV: "+c+"\\nCòn chạy "+sec+" giây, hình game: "+pic()+"\\n\\nNhật ký:\\n"+tl().join("\\n")});}'
      +'[3000,10000,30000,60000].forEach(function(ms){setTimeout(d,ms);});setTimeout(b,180000);})();<\/script>';
    var cut=h.lastIndexOf('</body>'); if(cut>0) h=h.slice(0,cut)+inj+h.slice(cut);
    document.open(); document.write(h); document.close(); };
  var keep=null; try{ keep=localStorage.getItem('hs.t393.html'); }catch(e){}
  var U='https://raw.githubusercontent.com/nvhnhi96-ui/hong-sub-tv/main/tizen/test-1.0.393.html?t='+Date.now();
  /* 11/12 22:20: the newest copy first (at most 5 s), the one kept on the TV if it does not come: a copy fetched in the
     background while the kept one took the screen was never kept on the shop's TV, so a change never reached it */
  if(keep&&keep.indexOf(SV)>0){ var gone=false, tk=setTimeout(function(){ gone=true; fin(keep); },5000);
    try{ var y=new XMLHttpRequest(); y.onreadystatechange=function(){ if(y.readyState!==4) return; var ok=y.status===200&&String(y.responseText||'').indexOf(SV)>0;
        if(ok) try{ localStorage.setItem('hs.t393.html',y.responseText); }catch(e){}
        if(gone) return; clearTimeout(tk); fin(ok?y.responseText:keep); }; y.open('GET',U,true); y.send(); }catch(e){}
    return true; }
  setTimeout(function(){ fin(null); },10000);
  var x=new XMLHttpRequest(); x.onreadystatechange=function(){ if(x.readyState===4) fin(x.status===200?x.responseText:null); };
  x.open('GET',U,true); x.send();
  return true; }catch(e){ return false; } }
if(t393()) return;
"""
if not re.search(r"var VERSION='[^']*';", t):
    sys.exit('tizen build: VERSION line not found')
t = re.sub(r"var VERSION='[^']*';", "var VERSION='%s';" % ver, t, count=1)
rep("if(liteGo()) return;\nvar VERSION='%s';\n" % ver, "if(liteGo()) return;\nvar VERSION='%s';\n" % ver + T393, 1)
# Samsung's own scripts (the IP of the TV); missing in a browser, harmless
# pkg.js (10/12/2026): only in packages built from now on (the ones without "chạy nền"), so the page knows which package the TV has
rep('<script>\n', '<script src="$WEBAPIS/webapis/webapis.js"></script>\n<script src="preset.js"></script>\n<script src="pkg.js"></script>\n<script>\n', 1)
# preset.js: written by Hóng Sub on the computer when it installs the app, so the TV already knows its code and the computer
# opened by Hóng Sub on a phone (POST to the TV's port 8001 with {code, pc}): that comes first, then preset.js
rep("function launchParams(){ try{ var s=window.PalmSystem", "function launchParams(){ try{ var tl=tzLaunch(); if(tl) return tl; if(window.HS_PRESET&&typeof window.HS_PRESET==='object') return window.HS_PRESET; var s=window.PalmSystem")
# report 2059 (5/12/2026, Samsung UA65AU7000, Tizen 6 = Chromium 76): the TV closed the app 20-60 s after the HDMI picture
# came up, again and again, while subtitles came in. Tizen 6 is the first Samsung browser with backdrop-filter, and a blur
# over the TV's own HDMI picture layer can bring the app down; it cannot blur that picture anyway (the game is on a layer
# under the page). Samsung gets the plain patch, as every Tizen 5 TV already has.
rep("var canBlur=false; try{ canBlur=", "var canBlur=false; if(!window.tizen) try{ canBlur=")
# the diary shows when the first subtitle reached the game picture (report 2059: did the app close at that moment?)
rep("function handle(j){\n  pcAt=Date.now();", "function handle(j){\n  try{ if(!window.sub1&&j&&j.vi&&srcOk){ window.sub1=1; tlog('phụ đề đầu tiên trên hình game'); } }catch(e){}\n  pcAt=Date.now();")
rep("var packaged=location.protocol==='file:';", "var packaged=typeof tizen!=='undefined';   /* installed on a Samsung TV */")
# keys: Back on a Samsung remote is 10009
rep("if(k===461||k===27||k===8){ if($('home').className==='off'&&P.src)", "if(k===461||k===10009||k===27||k===8){ if($('home').className==='off'&&P.src)")
rep("else if(k===461||k===27||k===8){ panel(false); }", "else if(k===461||k===10009||k===27||k===8){ panel(false); }")
rep("'Hóng Sub '+VERSION+(packaged?' cho TV LG':' trên trình duyệt')", "'Hóng Sub '+VERSION+(packaged?' cho TV Samsung':' trên trình duyệt')")
rep("function quit(){ sayStop(); try{ if(window.webOS&&window.webOS.platformBack) window.webOS.platformBack(); else window.close(); }catch(e){ window.close(); } }",
    "function quit(){ sayStop(); try{ tizen.tvwindow.hide(function(){},function(){}); }catch(e){} try{ tizen.application.getCurrentApplication().exit(); }catch(e){ window.close(); } }")

TIZEN = r"""
/* opened from Hóng Sub on a phone: the code and the phone's address come with the launch (the TV hands them over as
   app-control data); the same as an LG relaunch when the app is already open */
function tzLaunch(){
  try{ var r=tizen.application.getCurrentApplication().getRequestedAppControl(), d=(r&&r.appControl&&r.appControl.data)||[];
    for(var i=0;i<d.length;i++){ var vs=d[i].value||[]; for(var k=0;k<vs.length;k++){ var o=null; try{ o=JSON.parse(vs[k]); }catch(e){}
      if(o&&typeof o==='object'&&(o.code||o.pc)) return o; } } }catch(e){}
  return null;
}
window.addEventListener('appcontrol',function(){ if(window.probing){ tlog('TV báo app được gọi lại (appcontrol)'); return; } try{ var ev=document.createEvent('Event'); ev.initEvent('webOSRelaunch',false,false); document.dispatchEvent(ev); }catch(e){} });
/* ---------- Samsung (Tizen) ----------
   The HDMI picture is drawn by the TV itself in a window under the page: the page turns see-through where the game shows. */
function setSource(n){
  /* some Samsung TVs report the app hidden for a moment while the HDMI picture opens: opening it again then hid it
     again, and the screen went black. Asked again within 3 s for the same input: nothing to do. */
  if(n&&n===window.srcN&&Date.now()-(window.srcAt||0)<3000) return;
  if(n!==window.srcN){ window.srcTry=0; clearTimeout(window.srcT); }
  window.srcN=n; window.srcAt=Date.now(); window.srcAsk=Date.now();
  srcOk=false; if(n) tlog('mở hình HDMI '+n+(document.hidden?' (app đang ẩn)':''));
  try{ video.style.display='none'; }catch(e){}
  if(!n||!window.tizen||!tizen.tvwindow){ document.documentElement.className=''; try{ tizen.tvwindow.hide(function(){},function(){}); }catch(e){} if(!n) homeShow(); else srcFail(n); return; }
  /* the port did not open (the PS5 still off or waking, the TV just started and has no list of inputs yet): the app
     tries again by itself every 5 s for a minute, and at once when the TV sees a device come on. Before, the message
     stayed until someone picked the port again with the remote */
  var fail=function(e){ tlog('HDMI '+n+' không mở được: '+((e&&(e.message||e.name))||'TV từ chối')); if(P.src!==n) return; document.documentElement.className=''; srcFail(n); try{ $('hState').textContent+=' ('+((e&&(e.message||e.name))||'TV từ chối')+')'; }catch(x){}
    clearTimeout(window.srcT); window.srcTry=(window.srcTry||0)+1;
    if(window.srcTry<=12){ try{ $('hState').textContent+=' Hóng Sub tự thử lại sau 5 giây.'; }catch(x){} window.srcT=setTimeout(function(){ if(P.src===n&&!srcOk&&!document.hidden) setSource(n); },5000); } };
  var go=function(src){
    if(window.probeTv||+load('picVar',-1)>0){ probeGo(src,n,fail); return; }   /* trying the ways, or this TV's own way of opening the picture */
    try{
      save('picTry',Date.now());   /* a TV that kills the app while the picture opens (no answer yet) counts too */
      tizen.tvwindow.setSource(src,function(){
        /* three ways of opening the picture (12/2026, report 2059: a Samsung closed the app a few seconds after the picture
           came up, every time). A TV that closes the app after one way gets the next one at the next start, and keeps the
           way that works. 1: at once, full screen, the TV's screen saver off. 2: 2 s later, the page see-through 3 s after
           the picture, no screen-saver call. 3: as 2, the picture first in a smaller window, full screen 4 s later */
        var W=window.picWay||0, full=['0px','0px','100%','100%'];
        var ok=function(){ tlog('hình HDMI '+n+' đang hiện (tvwindow, cách '+(W+1)+')'); picShown(); if(!W) ssSet(true); if(P.src!==n) return; srcOk=true; window.srcTry=0; clearTimeout(window.srcT); window.srcAt=Date.now();
          if(W) setTimeout(function(){ if(srcOk&&P.src===n&&!document.hidden) document.documentElement.className='see'; },3000); else document.documentElement.className='see'; homeHide();
          /* the first times: what to do if the game picture turns black (the PS5's HDCP protection) */
          var nb=+load('hdcpTip',0); if(nb<3){ save('hdcpTip',nb+1); setTimeout(function(){ pill('Hình game bị đen? Trên PS5: Cài đặt › Hệ thống › HDMI › tắt "Bật HDCP"',false); },2500); } };
        /* BEHIND: the game picture goes under the page, so the Vietnamese subtitles stay on top (the default, FRONT, covers them) */
        var show=function(){
          if(W===2) tizen.tvwindow.show(function(){ ok(); setTimeout(function(){ if(P.src!==n||!srcOk) return; try{ tizen.tvwindow.show(function(){ tlog('hình HDMI toàn màn hình'); },function(e){ tlog('không phóng to được hình: '+((e&&(e.message||e.name))||e)); },full,'MAIN','BEHIND'); }catch(e){} },4000); },fail,['5%','5%','90%','90%'],'MAIN','BEHIND');
          else tizen.tvwindow.show(ok,fail,full,'MAIN','BEHIND'); };
        if(W) setTimeout(function(){ if(P.src!==n) return; try{ show(); }catch(e){ fail(e); } },2000); else show();
      },fail,'MAIN');
    }catch(e){ fail(e); }
  };
  /* the TV only takes its own description of the input (a SystemInfoVideoSourceInfo from its list of sources): a plain
     {type,number} is refused ("Cannot convert [object Object] to SystemInfoVideoSourceInfo"). So the list is always
     asked for (no early guess): the port among the connected ones; else, when only one HDMI has something on it, that
     one (kept for next time); else the port among the not connected ones (a PS5 that is resting). */
  var done=false, t0=Date.now();
  var timer=setTimeout(function(){ if(done) return; done=true; fail({message:'TV chưa trả lời danh sách cổng HDMI'}); },8000);
  var ask=function(tries){
    try{
      tizen.systeminfo.getPropertyValue('VIDEOSOURCE',function(vs){
        if(done) return;
        var con=(vs&&vs.connected)||[], dis=(vs&&vs.disconnected)||[], hit=null, i;
        for(i=0;i<con.length;i++) if(con[i].type==='HDMI'&&+con[i].number===n) hit=con[i];
        var hdmi=con.filter(function(s){ return s.type==='HDMI'; });
        if(!hit&&hdmi.length===1){ hit=hdmi[0]; var m=+hit.number; if(m>=1&&m<=4&&m!==n){ P.src=m; save('src',m); n=m; try{ pill('Máy PS5 đang cắm ở HDMI '+m+', Hóng Sub chuyển sang cổng này',false); }catch(e){} } }
        if(!hit) for(i=0;i<dis.length;i++) if(dis[i].type==='HDMI'&&+dis[i].number===n) hit=dis[i];   /* nothing on it now (a resting PS5): the port anyway */
        if(!hit){
          if(tries<2){ setTimeout(function(){ ask(tries+1); },900); return; }
          done=true; clearTimeout(timer);
          var have=hdmi.map(function(s){ return 'HDMI '+s.number; }).join(', ');
          fail({message:have?'TV đang thấy thiết bị ở '+have+', không thấy ở HDMI '+n+'. Chọn đúng cổng':'TV chưa thấy thiết bị nào ở cổng HDMI. Bật PS5 và kiểm tra dây HDMI'});
          return;
        }
        done=true; clearTimeout(timer); go(hit);
      },function(e){ if(done) return; if(tries<2){ setTimeout(function(){ ask(tries+1); },900); return; } done=true; clearTimeout(timer); fail(e); });
    }catch(e){ if(!done){ done=true; clearTimeout(timer); fail(e); } }
  };
  ask(0);
  homeBtns();
}
function gameSound(){}
/* 10/12/2026 "dò từng cách" (see the note at the start of the page): the picture opened one step at a time on a TV not
   yet known to keep the app running with it. Each step is saved (the next start reads where the last one stopped),
   written in a box on the screen (a photo of a frozen TV shows the step) and sent to the phone at once, with a line
   every second in between (every 0.2 s in the first second of the picture). Steps: 1 which source the TV is on, 2 the
   TV changes to the HDMI port, 3 the picture, 4 the page see-through over it.
   The ways (PV), one per start, the next one after a run that stopped: the plain one (full screen behind the page,
   stops the app on the shop's TV); one point smaller than the screen (a TV may treat a full-screen picture as "the
   input is being watched, the app is not"); the app asked back on top the moment the picture shows; the TV sent to
   another source and back first; a picture at 80% behind the page; a picture at 80% in front of the page. */
var PV=[
  {n:'toàn màn hình, phía sau trang',rect:['0px','0px','100%','100%'],z:'BEHIND',see:0},
  {n:'hình nhỏ hơn màn hình 1 điểm',rect:['1px','1px','1918px','1078px'],z:'BEHIND',see:1},
  {n:'toàn màn hình, gọi app lên lại ngay',rect:['0px','0px','100%','100%'],z:'BEHIND',see:1,relaunch:1},
  {n:'đổi sang nguồn khác rồi quay lại',rect:['0px','0px','100%','100%'],z:'BEHIND',see:1,dance:1},
  {n:'hình thu nhỏ 80%, phía sau trang',rect:['10%','10%','80%','80%'],z:'BEHIND',see:1},
  {n:'hình thu nhỏ 80%, phía trước trang',rect:['10%','4%','80%','80%'],z:'FRONT',see:0}
];
function tline(m){ tlog(m); try{ if(bbT){ clearTimeout(bbT); bbT=0; bbSend(); } }catch(e){} }
function probeBox(t){ try{ var e=$('probeBox'); if(!e){ if(!t) return; e=document.createElement('div'); e.id='probeBox';
    e.style.cssText='position:fixed;left:3vw;top:4vh;max-width:66vw;z-index:99;background:rgba(0,0,0,.85);color:#FFD60A;font:600 2.5vh/1.4 Arial,sans-serif;padding:1.3vh 1.8vh;border-radius:1vh;white-space:pre-line'; document.body.appendChild(e); }
  if(t){ e.textContent=t; e.style.display='block'; } else e.style.display='none'; }catch(x){} }
function probeSumSet(pr){ window.probeRes=pr; save('probeRes',pr); window.probeSum=pr.length?'kết quả dò: '+pr.map(function(r){ return 'cách '+(r.v+1)+(r.ok?' chạy được':' dừng bước '+r.k); }).join(', '):''; }
function probeGo(src,n,fail){
  if(window.probing&&Date.now()-window.probing<40000) return; window.probing=Date.now();
  var N=PV.length, v=+window.probeVar||0, kept=+load('picVar',-1);
  if(kept>=0&&kept<N) v=kept;
  else if(v>=N){ v=0; window.probeVar=0; save('probeVar',0); save('probeRep',0); probeSumSet([]); window.probeDied=0; }   /* the yellow button after every way stopped: from the first way again */
  var W=PV[v], quick=kept===v;
  var bad=function(e){ window.probing=0; save('probe',null); probeBox(''); if(W.see){ document.documentElement.className=''; homeShow(); } fail(e); };
  var st=function(k,txt){ if(!quick) save('probe',{v:v,k:k,t:Date.now(),fin:0}); save('picTry',Date.now()); tline('dò cách '+(v+1)+'/'+N+' bước '+k+'/4: '+txt);
    if(!quick) probeBox('Hóng Sub đang thử cách '+(v+1)+'/'+N+' để mở hình game ('+W.n+').\nBước '+k+'/4: '+txt+'.\nNếu TV đứng ở đây hơn 15 giây: bấm Home trên remote rồi mở lại Hóng Sub, app tự thử cách kế tiếp.'); };
  var state=function(){ var f=true; try{ f=document.hasFocus(); }catch(e){} return (document.hidden?' (app đang ẩn)':'')+(f?'':' (không nhận phím)'); };
  var beat=function(what,secs,then,fine){ var i=0;
    if(fine&&secs>0) [200,400,600,800].forEach(function(ms){ setTimeout(function(){ tline('còn chạy 0.'+(ms/100)+' giây sau khi '+what+state()); },ms); });
    var tick=function(){ if(P.src!==n){ window.probing=0; save('probe',null); probeBox(''); return; } if(i>=secs){ then(); return; } i++;
      setTimeout(function(){ tline('còn chạy '+i+' giây sau khi '+what+state()); tick(); },1000); }; tick(); };
  var done=function(){ window.probing=0; if(quick) return;
    save('probe',{v:v,k:4,t:Date.now(),fin:1}); save('picVar',v); probeSumSet((window.probeRes||[]).concat([{v:v,k:4,s:0,ok:1}]).slice(-12));
    tline('dò xong: cách '+(v+1)+'/'+N+' ('+W.n+') mở được hình game trên TV này');
    probeBox('Cách '+(v+1)+'/'+N+' mở được hình game trên TV này. Hóng Sub dùng cách này từ nay.'); setTimeout(function(){ probeBox(''); },7000);
    try{ dbgBeat('Dò từng cách: cách '+(v+1)+' ('+W.n+') mở được hình game'); }catch(e){} };
  var showIt=function(){
    st(3,'hiện hình game');
    if(W.see){ document.documentElement.className='see'; homeHide(); }
    try{ tizen.tvwindow.show(function(){
      tlog('hình HDMI '+n+' đang hiện (tvwindow, dò cách '+(v+1)+')'); picShown();
      if(W.relaunch){ try{ var me=tizen.application.getCurrentApplication(); tizen.application.launch(me.appInfo.id,function(){ tline('đã gọi app lên lại'); },function(e){ tline('gọi app lên lại không được: '+((e&&(e.message||e.name))||e)); }); }catch(e){ tline('gọi app lên lại lỗi: '+e.message); } }
      tline('bước 3 xong: TV báo hình đang hiện');
      beat('hiện hình',quick?0:4,function(){
        st(4,W.z==='FRONT'?'giữ hình ở phía trước trang':'trang trong suốt, hình game ở dưới');
        srcOk=true; window.srcTry=0; clearTimeout(window.srcT); window.srcAt=Date.now();
        if(W.z!=='FRONT'){ document.documentElement.className='see'; homeHide(); }
        beat('vào bước 4',quick?0:5,done);
      },true);
    },bad,W.rect,'MAIN',W.z); }catch(e){ bad(e); } };
  var setIt=function(s,label,then){ try{ tizen.tvwindow.setSource(s,function(){ tline(label+' xong'); then(); },bad,'MAIN'); }catch(e){ bad(e); } };
  var toHdmi=function(){ st(2,'chuyển TV sang HDMI '+n); setIt(src,'bước 2',function(){ beat('chuyển sang HDMI '+n,quick?1:3,showIt); }); };
  st(1,'hỏi TV đang ở nguồn nào');
  try{ var cur=tizen.tvwindow.getSource('MAIN'); tline('TV đang ở nguồn '+(cur?cur.type+' '+cur.number:'không rõ')); }catch(e){ tline('TV không cho biết nguồn đang xem: '+((e&&(e.message||e.name))||e)); }
  if(!quick) try{ tizen.application.getAppsContext(function(cs){ var ids=[]; for(var q=0;q<cs.length;q++) ids.push(String(cs[q].appId).replace(/^org\.tizen\./,'')); tline('app đang chạy trên TV ('+ids.length+'): '+ids.join(', ').slice(0,120)); },function(){}); }catch(e){}
  if(W.dance){
    try{ tizen.systeminfo.getPropertyValue('VIDEOSOURCE',function(vs){ var all=((vs&&vs.connected)||[]).concat((vs&&vs.disconnected)||[]), alt=null, q;
      for(q=0;q<all.length;q++) if(all[q].type!=='HDMI'){ alt=all[q]; break; }
      if(!alt) for(q=0;q<all.length;q++) if(all[q].type==='HDMI'&&+all[q].number!==n){ alt=all[q]; break; }
      if(!alt){ tline('TV không có nguồn nào khác để đổi qua lại'); toHdmi(); return; }
      st(2,'đổi TV sang '+alt.type+' '+alt.number+' rồi quay lại HDMI '+n);
      setIt(alt,'đổi sang '+alt.type+' '+alt.number,function(){ beat('đổi sang nguồn khác',quick?1:2,toHdmi); });
    },function(){ toHdmi(); }); }catch(e){ toHdmi(); }
  } else toHdmi();
}
/* what the TV does to the page around the picture (Tizen 6 = Chromium 76/85 has the page life-cycle events) */
try{ document.addEventListener('freeze',function(){ tlog('TV làm đứng trang (freeze)'); }); document.addEventListener('resume',function(){ tline('trang chạy lại (resume)'); });
  window.addEventListener('blur',function(){ if(window.probing) tline('app mất quyền nhận phím (blur)'); }); window.addEventListener('focus',function(){ if(window.probing) tline('app nhận phím lại (focus)'); }); }catch(e){}
/* the TV's screen saver off while the game picture is up (12/2026: newer Samsung TVs went to their resting screen a while
   into a game: nobody presses the remote while playing on the PS5 pad), back on when the app leaves or shows no game */
/* report 2059 (UA65AU7000, Tizen 6): the TV closed the app within seconds of the game picture, again and again. The
   screen-saver call was made at that same moment; it now waits 15 s with the picture up, and a TV that closes the app
   while that call is in the air (the mark left from before the call is still there at the next start) never gets it again */
/* 6/12/2026 (reports 2139-2142, Samsung Tizen 6, TV CDTEBR): the newest app was closed by the TV a second after the game
   picture every time, while 1.0.400 ran for hours on the same TV. Two such closes in a row: the TV opens the stable copy
   1.0.400 from now on (for 3 days, then the newest is tried again). Nothing is opened here meanwhile. */
(function(){
  /* 10/12/2026: on the shop's TV (Tizen 6.5) the stable copy froze at once (no remote key worked) and the shop asked to
     run the newest app there, to see where it fails: TVs listed here, and TVs opening the picture step by step, never
     go to the stable copy */
  try{ var ai=tizen.application.getCurrentApplication().appInfo; tlog('gói cài trên TV: '+(window.HS_PKG?window.HS_PKG.v+' (không chạy nền)':'bản cũ '+((ai&&ai.version)||'?')+' (có chạy nền)')+(window.probeTv?', mở hình từng bước':'')); }catch(e){}
  if(window.probeTv&&!window.probeDied&&window.probeVar>0&&!(+load('picVar',-1)>=0)) setTimeout(function(){ try{ var pe=$('hOut'); pe.textContent='Lần trước TV đứng hình khi mở hình game. Hóng Sub đang thử cách tiếp theo ('+(window.probeVar+1)+'/'+PV.length+')...'; pe.hidden=false; }catch(e){} },50);
  if(window.probeDied&&!+load('probeRep',0)){ save('probeRep',1); setTimeout(function(){ try{ dbgBeat('Dò từng cách: cả '+PV.length+' cách đều làm app dừng'); }catch(e){} },4000); }
  if(window.probeTv||+load('picVar',-1)>0||['83T5XL'].indexOf(P.code)>=0){ if(+load('useStable',0)){ save('useStable',0); save('picDieN',0); save('hdmiCrash',0); tlog('TV này không dùng bản ổn định 1.0.400 nữa (shop thử bản mới)'); } return; }
  var n=+load('picDieN',0); n=window.picDied?n+1:n; save('picDieN',n);
  var us=+load('useStable',0); if(us&&Date.now()-us>3*864e5){ us=0; save('useStable',0); save('picDieN',0); n=0; }
  if(n<2&&!us) return;
  if(!us){ save('useStable',Date.now()); tlog('TV đóng app ngay sau hình game 2 lần liền: mở bản ổn định 1.0.400'); }
  window.stableBoot=true; var SV='var VERSION=\''+'1.0.400\'';   /* split: the build stamps every "var VERSION=" it finds */
  var x=new XMLHttpRequest(), done=false, fin=function(h){ if(done) return; done=true; if(!h||h.indexOf(SV)<0){ window.stableBoot=false; tlog('không tải được bản ổn định ('+(x.status||'không mạng')+'), dùng bản mới'); if(P.src&&!srcOk) setSource(P.src); return; }
    try{ localStorage.setItem('hs.stable.html',h); }catch(e){}
    /* 9/12/2026: nobody knew whether the stable copy really keeps running on these TVs (it sends no diary). A few
       lines added to it tell the shop's server: still running 5, 15, 40 and 120 s after it took the page */
    /* 10/12/2026: the "tv-dbg" notes never reached the shop (the server keeps only known kinds): they go as tv-out with
       "Theo dõi" in the title. The stable copy also sends its diary to the phone (the newest app's diary path) 3, 10,
       30 and 60 s after it took the page, so the phone's error report shows what the stable copy did */
    try{ var inj='<script>(function(){var t0=Date.now();function tl(){try{return JSON.parse(localStorage.getItem("hs.tlog"))||[];}catch(e){return [];}}'
      +'function code(){return (window.hsTv&&hsTv.P&&hsTv.P.code)||"";}function pic(){return document.documentElement.className==="see"?"có":"chưa";}'
      +'function post(u,o){if(localStorage.getItem("hs.noRep")==="1")return;try{var x=new XMLHttpRequest();x.open("POST",u,true);x.setRequestHeader("Content-Type","text/plain");x.send(JSON.stringify(o));}catch(e){}}'
      +'function d(){var c=code();if(!/^[A-Z0-9]{4,10}$/.test(c))return;post("https://hongsub-relay.nvhnhi96.workers.dev/push",{room:c+"T",kind:"alive",vi:"tv 1.0.400",en:("tl bản ổn định 1.0.400, chạy "+Math.round((Date.now()-t0)/1000)+" giây, hình: "+pic()+" | "+tl().slice(-12).join(" | ")).slice(0,1490)});}'
      +'function b(){try{var day=new Date().toDateString(),k=JSON.parse(localStorage.getItem("hs.dbgCnt")||"null");if(!k||k.d!==day)k={d:day,n:0};if(k.n>=12)return;k.n++;localStorage.setItem("hs.dbgCnt",JSON.stringify(k));}catch(e){}'
      +'var c=code(),sec=Math.round((Date.now()-t0)/1000);post("https://hongsub-api.nvhnhi96.workers.dev/report",{kind:"tv-out",ver:"App TV Samsung 1.0.400 (bản ổn định)",head:"Theo dõi: bản ổn định 1.0.400 còn chạy "+sec+" giây | hình: "+pic()+", ẩn: "+(document.hidden?"có":"không")+" | mã TV "+c,'
      +'text:"Hóng Sub - báo lỗi\\nTheo dõi bản ổn định 1.0.400 trên TV Samsung\\nTV: "+navigator.userAgent+"\\nMã TV: "+c+"\\nCòn chạy "+sec+" giây, hình game: "+pic()+"\\n\\nNhật ký:\\n"+tl().join("\\n")});}'
      +'[3000,10000,30000,60000].forEach(function(ms){setTimeout(d,ms);});[5000,40000].forEach(function(ms){setTimeout(b,ms);});})();<\/script>';
      var cut=h.lastIndexOf('</body>'); if(cut>0) h=h.slice(0,cut)+inj+h.slice(cut); }catch(e){}
    /* this copy stops everything it started (timers, relay connections) before the stable one takes the page */
    try{ var top=setTimeout(function(){},0); for(var i=1;i<=top+50;i++){ clearTimeout(i); clearInterval(i); } }catch(e){}
    try{ if(NR.rx){ NR.rx.close(); } if(NR.tx){ NR.tx.close(); } NR.rx=NR.tx=null; NR.code='~'; }catch(e){}
    document.open(); document.write(h); document.close(); };
  var keep=null; try{ keep=localStorage.getItem('hs.stable.html'); }catch(e){}
  if(keep&&keep.indexOf(SV)>0){ setTimeout(function(){ fin(keep); },0); return; }
  setTimeout(function(){ fin(null); },10000);
  x.onreadystatechange=function(){ if(x.readyState===4) fin(x.status===200?x.responseText:null); };
  try{ x.open('GET','https://raw.githubusercontent.com/nvhnhi96-ui/hong-sub-tv/main/tizen/stable-1.0.400.html?t='+Date.now(),true); x.send(); }catch(e){ fin(null); }
})();
setInterval(function(){ var pa=+load('picAt',0); if(!(srcOk&&pa&&Date.now()-pa>60000)) return; if(+load('picDieN',0)) save('picDieN',0);
  if(window.probeTv&&!+load('picProven',0)){ save('picProven',1); tline('hình game đã chạy 1 phút: TV này mở hình được, từ lần sau mở thẳng'); } },15000);
window.picWay=+load('picWay',0); if(!(window.picWay>=0&&window.picWay<=2)) window.picWay=0;
if(window.picDied){ window.picWay=(window.picWay+1)%3; save('picWay',window.picWay); }
tlog('cách mở hình: '+(window.picWay+1)+(+load('picWayOk',-1)===window.picWay?' (đã chạy ổn trên TV này)':''));
setInterval(function(){ var pa=+load('picAt',0); if(window.picOkSaid||!srcOk||!pa||Date.now()-pa<60000) return; window.picOkSaid=1; if(+load('picWayOk',-1)!==window.picWay){ save('picWayOk',window.picWay); tlog('cách mở hình '+(window.picWay+1)+' chạy ổn trên TV này'); } },10000);
/* 10/12/2026 (reports 2699/2702, Samsung Tizen 9, code JVM5T7): the mark "this TV closes the app after the screen-saver
   call" was also set by the call that turns the screen saver back ON when the app is put away (a normal close right
   after it), so a TV that had no trouble lost the call for good. Only the OFF call is watched now, and the old mark
   (ssBad) is dropped once: a TV that really closes after it is found again */
var ssBad=+load('ssBad2',0); (function(){ var pend=+load('ssPend',0); if(pend){ save('ssPend',0); if(Date.now()-pend<60000){ ssBad=1; save('ssBad2',1); tlog('TV đóng app ngay sau lệnh tắt chế độ nghỉ: từ nay không gửi lệnh này'); } } })();
function ssCall(off){ if(ssBad) return; try{ var A=webapis.appcommon; if(!A||!A.setScreenSaver) return; if(off){ save('ssPend',Date.now()); setTimeout(function(){ save('ssPend',0); },12000); }
  A.setScreenSaver(off?A.AppCommonScreenSaverState.SCREEN_SAVER_OFF:A.AppCommonScreenSaverState.SCREEN_SAVER_ON,function(){},function(e){ if(!window.ssErr){ window.ssErr=1; tlog('chưa tắt được chế độ nghỉ của TV: '+((e&&e.message)||e)); } }); if(off&&!window.ssOk){ window.ssOk=1; tlog('tắt chế độ nghỉ của TV trong lúc chơi'); } }catch(e){ save('ssPend',0); } }
function ssSet(off){ if(window.picWay){ return; } if(!off){ clearTimeout(window.ssT); if(window.ssOk) ssCall(false); return; } if(window.ssOk){ ssCall(true); return; }
  clearTimeout(window.ssT); window.ssT=setTimeout(function(){ if(srcOk&&!document.hidden) ssCall(true); },15000); }
setInterval(function(){ if(srcOk&&!document.hidden) ssSet(true); },300000);
document.addEventListener('visibilitychange',function(){ if(document.hidden) ssSet(false); else if(srcOk) ssSet(true); });
function ipAsk(){
  try{ if(window.webapis&&webapis.network&&webapis.network.getIp){ ipShow(webapis.network.getIp()); return; } }catch(e){}
  try{ tizen.systeminfo.getPropertyValue('ETHERNET_NETWORK',function(n){ if(n&&n.ipAddress) ipShow(n.ipAddress); },function(){}); }catch(e){}
  try{ tizen.systeminfo.getPropertyValue('WIFI_NETWORK',function(n){ if(n&&n.ipAddress) ipShow(n.ipAddress); },function(){}); }catch(e){}
}
/* report 2000 (4/12/2026, Samsung Tizen 5): after the app updated itself it stayed on "chưa có hình" for hours, the
   picture never asked for again (no try and no failure in the diary). Every 15 s: a port is chosen, no picture, the
   app in front and nothing asked for the last 20 s: the picture is asked for again */
setInterval(function(){ if(!P.src||srcOk||document.hidden||window.hdmiSafe||Date.now()-(window.srcAsk||0)<20000) return;
  tlog('chưa có hình HDMI '+P.src+': mở lại'); window.srcTry=0; clearTimeout(window.srcT); window.srcAt=0; setSource(P.src); },15000);
/* a device comes on at an HDMI port (the PS5 wakes): the picture that could not open is asked for again */
try{ tizen.systeminfo.addPropertyValueChangeListener('VIDEOSOURCE',function(){ window.vsAt=Date.now(); tlog('TV báo cổng HDMI thay đổi'); tzBackCheck(); if(P.src&&!srcOk&&!document.hidden){ window.srcTry=0; clearTimeout(window.srcT); window.srcT=setTimeout(function(){ if(P.src&&!srcOk) setSource(P.src); },1200); } }); }catch(e){}
try{ ['ColorF0Red','ColorF1Green','ColorF2Yellow','ColorF3Blue','Info','1','2','3','4'].forEach(function(k){ try{ tizen.tvinputdevice.registerKey(k); }catch(e){} }); }catch(e){}
/* the app really went to the background (not the short blink some TVs give while the HDMI picture opens): let the
   TV's picture go */
/* no HDMI chosen yet (reports 1476-1479: a Samsung opened on the home screen again and again, no port ever picked):
   when exactly one HDMI has a device on it, that one is opened by itself */
setTimeout(function(){
  if(P.src||window.hdmiSafe||!window.tizen||!tizen.systeminfo) return;
  try{ tizen.systeminfo.getPropertyValue('VIDEOSOURCE',function(vs){
    var hdmi=((vs&&vs.connected)||[]).filter(function(x){ return x.type==='HDMI'; }), m=hdmi.length===1?+hdmi[0].number:0;
    tlog('cổng HDMI có thiết bị: '+(hdmi.map(function(x){ return x.number; }).join(', ')||'không có'));
    if(!P.src&&m>=1&&m<=4){ P.src=m; save('src',m); tlog('tự chọn HDMI '+m); setSource(m); try{ pill('Máy PS5 đang cắm ở HDMI '+m+', Hóng Sub tự mở cổng này',false); }catch(e){} }
  },function(){}); }catch(e){}
},1500);
/* the TV jumped to the PS5's HDMI by itself (Anynet+ / HDMI-CEC) and put Hóng Sub behind it: the app now stays alive
   in the background (background-support) and comes back on top by itself. Only when the TV said its input changed
   within a few seconds of hiding the app (Home or another app: no input change, nothing is done), at most 3 times in
   10 minutes, off with P.noBack */
function tzBackCheck(){
  var n=Date.now(); if(!document.hidden||!window.hidAt||Math.abs((window.vsAt||0)-window.hidAt)>6000||!window.hidHad||!P.src||!backOk()) return;
  /* at once: an app installed before 1.0.395 has no background-support and the TV closes it within a second */
  if(Date.now()-(window.tzBackAt||0)<4000) return; window.tzBackAt=Date.now();
  (function(){ if(!document.hidden) return; backLog.push(Date.now()); tlog('tự quay lại app: TV tự chuyển cổng HDMI');
    try{ var me=tizen.application.getCurrentApplication(); tizen.application.launch(me.appInfo.id,function(){},function(e){ tlog('chưa tự quay lại được: '+(e&&e.message)); }); }catch(e){ tlog('chưa tự quay lại được: '+e.message); } })();
}
document.addEventListener('visibilitychange',function(){ if(document.hidden){ window.hidAt=Date.now(); window.hidHad=srcOk||!!window.srcAt; tzBackCheck(); setTimeout(tzBackCheck,300); setTimeout(tzBackCheck,3000); setTimeout(tzBackIdle,1200); } });
/* 10/12/2026 (reports 2699/2702, Samsung Tizen 9: in the middle of a game the TV put Hóng Sub away again and again,
   36-60 s after the picture came up, 19-235 s after the last remote key, and the TV said nothing about its HDMI ports,
   so the come-back above never ran; the customer opened the app again by hand each time): the game picture was up and
   nobody touched the remote in the last 8 s, so the person did not leave (Home, Back, another app all come from the
   remote): Hóng Sub comes back on top by itself, with the game picture. At most 3 times in 10 minutes, off with the
   TV's own setting "TV tự chuyển sang PS5: tự mở lại Hóng Sub" */
function tzBackIdle(){
  var ka=window.keyAt?(Date.now()-window.keyAt)/1000:999;
  if(!document.hidden||!window.hidHad||!P.src||ka<8||!backOk()) return;
  if(Date.now()-(window.tzBackAt||0)<4000) return; window.tzBackAt=Date.now(); backLog.push(Date.now());
  tlog('tự quay lại app: TV tự đưa app ra sau lúc đang chơi (không bấm remote '+Math.round(ka)+' giây)');
  try{ var me=tizen.application.getCurrentApplication(); tizen.application.launch(me.appInfo.id,function(){},function(e){ tlog('chưa tự quay lại được: '+(e&&e.message)); }); }catch(e){ tlog('chưa tự quay lại được: '+e.message); }
}
document.addEventListener('visibilitychange',function(){ if(document.hidden) setTimeout(function(){ if(document.hidden){ try{ tizen.tvwindow.hide(function(){},function(){}); }catch(e){} srcOk=false; window.srcAt=0; } },1500); });
"""
UPD = r"""
/* ---------- staying up to date ----------
   index.html (the loader) opens the newest Hóng Sub from the internet, so the TV never needs a reinstall.
   While the app runs it looks for a new version every half hour and switches over when nobody is reading subtitles. */
(function(){
  var LIVE='https://raw.githubusercontent.com/nvhnhi96-ui/hong-sub-tv/tv-live/samsung/', last=Date.now();
  function vn(v){ var p=String(v||'').split('.'); return (+p[0]||0)*1e8+(+p[1]||0)*1e4+(+p[2]||0); }
  try{ new MutationObserver(function(){ last=Date.now(); }).observe($('sub'),{childList:true,subtree:true,characterData:true}); }catch(e){}
  function check(){
    var x=new XMLHttpRequest();
    x.onreadystatechange=function(){
      if(x.readyState!==4||x.status!==200) return;
      var v=String(x.responseText||'').trim();
      if(!/^\d+\.\d+\.\d+$/.test(v)) return;
      if(vn(v)<=vn(VERSION)){ $('hVer').textContent='Bản '+VERSION+' · đang dùng bản mới nhất, app tự cập nhật'; return; }
      $('hVer').textContent='Bản '+VERSION+' · có bản mới '+v+', app tự chuyển sang khi đang rảnh';
      var idle=$('home').className!=='off';   /* 6/12/2026: only on the TV's start screen, never during a game (20 min without a subtitle restarted the app mid-game on busy update days, "văng, mất kết nối"); the next start opens the newest anyway */
      if(!idle) return;
      /* switched over once already and still the old page (the internet copy not refreshed yet): no reopening in a loop */
      var tr=load('updTry',{}); if(tr&&tr.v===v&&Date.now()-tr.t<6*3600e3) return; save('updTry',{v:v,t:Date.now()});
      pill('Đang cập nhật Hóng Sub lên '+v+'...',false);
      setTimeout(function(){ tlEnd('cập nhật lên '+v); location.replace('index.html'); },2500);
    };
    try{ x.open('GET',LIVE+'version.txt?t='+Date.now(),true); x.send(); }catch(e){}
  }
  setTimeout(check,5000); setInterval(check,30*60e3);
})();
"""
rep("window.hsTv={handle:handle,P:P,version:VERSION,said:function(){ return {n:saidN,last:saidLast,dup:RX.dup}; }};", TIZEN + UPD + "window.hsTv={handle:handle,P:P,version:VERSION,said:function(){ return {n:saidN,last:saidLast,dup:RX.dup}; }};")
rep("var TVNAME=packaged?'TV LG':", "var TVNAME=packaged?'TV Samsung':")
# see-through page while the game shows
rep("</style>", "html.see,html.see body{background:transparent!important}\n</style>", 1)

LOADER = r"""<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Hóng Sub</title>
<style>html,body{margin:0;width:100%;height:100%;background:#0E1014;color:#F4F5F7;font-family:Arial,sans-serif;overflow:hidden}#m{position:fixed;left:8vw;top:46vh;font-size:3.2vh;opacity:.8}</style>
</head><body><div id="m">Hóng Sub đang mở...</div>
<script>
/* Hóng Sub for Samsung: opens the newest version from the internet (no reinstall needed);
   the copy installed on the TV (app.html) is used when the internet is slow or down. */
(function(){
  var BUNDLED='%VER%', LIVE='https://raw.githubusercontent.com/nvhnhi96-ui/hong-sub-tv/tv-live/samsung/', ls=null, done=false;
  try{ ls=window.localStorage; }catch(e){}
  function vn(v){ var p=String(v||'').split('.'); return (+p[0]||0)*1e8+(+p[1]||0)*1e4+(+p[2]||0); }
  function get(u,ms,cb){
    var x=new XMLHttpRequest(), fin=false;
    var t=setTimeout(function(){ if(fin) return; fin=true; try{ x.abort(); }catch(e){} cb(null); },ms);
    x.onreadystatechange=function(){ if(x.readyState!==4||fin) return; fin=true; clearTimeout(t); cb(x.status===200?x.responseText:null); };
    try{ x.open('GET',u+'?t='+Date.now(),true); x.send(); }catch(e){ if(!fin){ fin=true; clearTimeout(t); cb(null); } }
  }
  function local(){ if(done) return; done=true; location.replace('app.html'); }
  function boot(h){ if(done) return; done=true; document.open(); document.write(h); document.close(); }
  function saved(){ try{ var v=ls.getItem('hs.live.v'), h=ls.getItem('hs.live.html'); if(h&&vn(v)>vn(BUNDLED)&&h.indexOf("var VERSION='"+v+"'")>0) return h; }catch(e){} return null; }
  setTimeout(function(){ var s=saved(); if(s) boot(s); else local(); },15000);   /* never hang on a slow network */
  get(LIVE+'version.txt',4000,function(v){
    v=String(v||'').replace(/\s+/g,'');
    if(!/^\d+\.\d+\.\d+$/.test(v)){ var s=saved(); if(s) boot(s); else local(); return; }
    if(vn(v)<=vn(BUNDLED)){ local(); return; }
    try{ if(ls.getItem('hs.live.v')===v){ var s1=saved(); if(s1){ boot(s1); return; } } }catch(e){}
    get(LIVE+'app.html',9000,function(h){
      if(h&&h.indexOf("var VERSION='"+v+"'")>0){ try{ ls.setItem('hs.live.html',h); ls.setItem('hs.live.v',v); }catch(e){} boot(h); }
      else { var s2=saved(); if(s2) boot(s2); else local(); }
    });
  });
})();
</script></body></html>
"""

# 11/12/2026 lite-2: the light TV page (webos/lite.html) goes into the package as lite.html, with Samsung's own scripts
# (webapis for the screen saver and the TV's address, preset.js for the code Hóng Sub set at install). The loader opens
# it straight away on the TVs listed in webos/lite-tvs.txt, the same way as on LG (the gate is taken from webos/loader.html).
LG_LOADER = (SRC / 'loader.html').read_text(encoding='utf-8')
g0 = LG_LOADER.index('/* 11/12/2026 lite-2')
g1 = LG_LOADER.index("(function(){\n  if(HS_LITE&&HS_LITE.go) return;")
GATE = LG_LOADER[g0:g1]
GUARD = "(function(){\n  if(HS_LITE&&HS_LITE.go) return;\n  if(HS_LITE&&HS_LITE.wait){ HS_LITE.then=arguments.callee; return; }\n  if(hsStableGo(arguments.callee)) return;\n"
assert LOADER.count("(function(){\n  var BUNDLED='%VER%',") == 1
LOADER = LOADER.replace("(function(){\n  var BUNDLED='%VER%',", GATE + GUARD + "  var BUNDLED='%VER%',", 1)
assert LOADER.count('<script>\n/* Hóng Sub for Samsung') == 1
LOADER = LOADER.replace('<script>\n/* Hóng Sub for Samsung', '<script src="preset.js"></script>\n<script>\n/* Hóng Sub for Samsung', 1)
LITE = (SRC / 'lite.html').read_text(encoding='utf-8')
assert LITE.count('<div id="pill"></div>\n<script>\n') == 1
LITE = LITE.replace('<div id="pill"></div>\n<script>\n', '<div id="pill"></div>\n<script src="$WEBAPIS/webapis/webapis.js"></script>\n<script src="preset.js"></script>\n<script src="pkg.js"></script>\n<script>\n', 1)

if OUT.exists():
    shutil.rmtree(OUT)
(OUT / 'fonts').mkdir(parents=True)
(OUT / 'app.html').write_text(t, encoding='utf-8')
(OUT / 'index.html').write_text(LOADER.replace('%VER%', ver), encoding='utf-8')
(OUT / 'lite.html').write_text(LITE, encoding='utf-8')
# 12/12/2026 step 0 + 1: the 1.0.393 page in the package (stable.html) and its fingerprint (stable.txt); the loader opens it
# for the TVs on webos/stable-tvs.txt (see webos/loader.html and tools/build_stable.py)
sys.path.insert(0, str(SRC.parent / 'tools'))
import build_stable
stid = build_stable.build('samsung', ver, OUT)
LOADER_OUT = (OUT / 'index.html').read_text(encoding='utf-8')
assert LOADER_OUT.count("'%STID%'") == 1 and LOADER_OUT.count("'%STVER%'") == 1
(OUT / 'index.html').write_text(LOADER_OUT.replace("'%STID%'", "'%s'" % stid).replace("'%STVER%'", "'%s'" % ver), encoding='utf-8')
# 10/12/2026: background-support back to "disable" (it was "enable" from 29/11, build 395). From the first days of
# December TVs on Tizen 6.0/6.5 stop the app (frozen picture, dead remote) within seconds of the HDMI picture, on every
# page version including the 1.0.400 copy, while a TV still on a package from before 29/11 ran for hours with the same
# pages; this setting is the only thing that changed in the package. With it on, the TV may hand the screen to the HDMI
# source and put the app in the background. pkg.js marks the packages built without it.
(OUT / 'pkg.js').write_text("window.HS_PKG={v:'%s',bg:0};   /* this package: no background-support (10/12/2026) */\n" % ver, encoding='utf-8')
(OUT / 'preset.js').write_text('window.HS_PRESET=null;   /* {code, pc}: filled in by Hóng Sub on the computer when it installs the app */\n', encoding='utf-8')
for f in (SRC / 'fonts').iterdir():
    shutil.copy(f, OUT / 'fonts' / f.name)
shutil.copy(SRC / 'largeIcon.png', OUT / 'icon.png')
(OUT / 'config.xml').write_text('''<?xml version="1.0" encoding="UTF-8"?>
<widget xmlns="http://www.w3.org/ns/widgets" xmlns:tizen="http://tizen.org/ns/widgets" id="https://honggame.store/hongsub" version="%s" viewmodes="maximized">
    <tizen:application id="HongSubTv1.HongSub" package="HongSubTv1" required_version="2.3"/>
    <content src="index.html"/>
    <feature name="http://tizen.org/feature/screen.size.all"/>
    <icon src="icon.png"/>
    <name>Hóng Sub</name>
    <description>Phụ đề tiếng Việt cho game PS5 trên TV, từ Hóng Sub trên máy tính.</description>
    <author href="https://honggame.store">Hóng Game Store</author>
    <tizen:profile name="tv-samsung"/>
    <access origin="*" subdomains="true"/>
    <tizen:privilege name="http://tizen.org/privilege/internet"/>
    <tizen:privilege name="http://tizen.org/privilege/tv.window"/>
    <tizen:privilege name="http://tizen.org/privilege/tv.inputdevice"/>
    <tizen:privilege name="http://tizen.org/privilege/application.launch"/>
    <tizen:privilege name="http://developer.samsung.com/privilege/network.public"/>
    <tizen:setting screen-orientation="landscape" context-menu="disable" background-support="disable" encryption="disable" install-location="auto" hwkey-event="enable"/>
</widget>
''' % ver, encoding='utf-8')
print('tizen app', ver, '->', OUT)
