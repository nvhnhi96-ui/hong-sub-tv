#!/usr/bin/env python3
"""25/12/2026: "chữ nổi" for TV LG: a second small package whose window lies over the TV's own HDMI picture.

Made from the light TV page (webos/lite.html), which only puts ready drawings on the screen: the HDMI picture, the
welcome screen and the port buttons are taken out. The TV shows the PS5 on its own input (its game mode, no picture
inside the app). "defaultWindowType": "overlay" is not documented by LG, so the usual app stays installed beside it and
pc/lg.js goes back to it when this one does not run on a TV. ES5 only (old TVs).

usage: build_noi.py <version> <out-dir>      then: ares-package <out-dir>
"""
import json, pathlib, re, shutil, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
ver, out = sys.argv[1], pathlib.Path(sys.argv[2])
if not re.fullmatch(r'\d+\.\d+\.\d+', ver): sys.exit('version must look like 1.0.76')
t = (ROOT / 'webos' / 'lite.html').read_text(encoding='utf-8')
def rep(a, b):
    global t
    if t.count(a) != 1: sys.exit('build_noi: expected 1 of %r, found %d' % (a[:80], t.count(a)))
    t = t.replace(a, b)
def cut(a, b, new):
    """from a up to (not with) b"""
    global t
    if t.count(a) != 1: sys.exit('build_noi: start %r found %d' % (a[:80], t.count(a)))
    i = t.index(a); k = t.find(b, i)
    if k < 0: sys.exit('build_noi: end %r not found' % b[:80])
    t = t[:i] + new + t[k:]
rep('<html lang="vi">', '<html lang="vi" class="see">')
rep('html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#0B0B0D;', 'html,body{margin:0;width:100%;height:100%;overflow:hidden;background:transparent;')
rep('<video id="tvin" autoplay></video>\n', '')
cut('<section id="home">', '<div id="pill">', '')
rep("var LV='lite-2';", "var LV='lite-noi1', ME='store.honggame.hongsubtv.noi';")
cut("function codeDraw(){", "/* ---------- 1b.", r"""
/* ---------- 1. no picture here: the TV shows the PS5 on its own HDMI input. The letters only show while the TV is on an
   HDMI input (when it tells; a TV that does not tell shows them always) ---------- */
var srcOk=true, fgBad=false, fgTold=false, idle=Date.now();
function state(){}
function codeDraw(){}
function btns(){}
function setSource(n){}
function fgAsk(){ luna('luna://com.webos.applicationManager/getForegroundAppInfo',{},function(j){
  var id=String(j.appId||(j.foregroundAppInfo&&j.foregroundAppInfo[0]&&j.foregroundAppInfo[0].appId)||''); if(!id||id===ME) return;
  if(!fgTold){ fgTold=true; tlog('TV đang mở: '+id); }
  var ok=/hdmi|externalinput|inputcommon/i.test(id); if(ok===srcOk) return;
  srcOk=ok; $('L').style.visibility=ok?'':'hidden'; $('P').style.visibility=ok?'':'hidden'; if(!ok) sayStop(); tlog(ok?'TV về cổng HDMI: hiện chữ':'TV sang '+id+': ẩn chữ'); }); }

""")
cut("var ssBad=tz?+load('ssBad2',0):1", "/* ---------- 2 + 3.", "function awake(on){}\n\n")
rep("  pcAt=Date.now();\n", "  pcAt=idle=Date.now();\n")
cut("function ipAsk(){", "/* ---------- the shop's check", "function ipAsk(){}\n\n")
cut("function ipShow(ip){", "function ipAsk(){", "function ipShow(ip){}\n")
rep("if(was&&!load('lback',0)) setTimeout(function(){ note('lần trước bị đóng sau khoảng '+wasRan+' giây'); },20000);", "if(was&&!load('lback',0)) setTimeout(function(){ note('chữ nổi: lần trước bị đóng sau khoảng '+wasRan+' giây'); },20000);")
rep("  nrSync(); },10000);", """  fgAsk();
  if(Date.now()-idle>1200000){ tlog('20 phút không có Hóng Sub: tự đóng'); quit(); return; }   /* never left on top of the TV for nothing */
  nrSync(); },10000);""")
cut("function quit(){", "var pillT=0;", r"""var gone=false;
function quit(){ if(gone) return; gone=true; save('lback',1); save('lrun',0); tlKeep(); sayStop();
  /* told to Hóng Sub, so it does not open it again */
  try{ if(NR.tx&&NR.tx.open) NR.tx.send({kind:'alive',vi:'tv '+LV,en:'bye'}); }catch(e){}
  if(P.pc) try{ var x=new XMLHttpRequest(); x.open('GET','http://'+P.pc+'/alive?code='+P.code+'&ver='+LV+'&bye=1',true); x.timeout=1500; x.send(); }catch(e){}
  setTimeout(function(){ try{ window.close(); }catch(e){} },500); }
""")
cut("function run(){ want=true;", "var bkAt=0;", "tlog('chữ nổi, cài sẵn trong app');\n")
cut("document.addEventListener('keydown',function(e){", "document.addEventListener('webOSRelaunch'", r"""document.addEventListener('keydown',function(e){ var k=e.keyCode;
  if(k===461||k===27||k===8){ e.preventDefault(); if(Date.now()-bkAt<2500){ tlog('Back 2 lần'); quit(); return; } bkAt=Date.now(); pill('Bấm Back lần nữa để tắt chữ nổi Hóng Sub'); } });
document.addEventListener('visibilitychange',function(){ tlog(document.hidden?'TV ẩn chữ nổi':'chữ nổi hiện lại'); tlKeep(); });
""")
rep("if(!srcOk) run(); });", "pill('Hóng Sub: chữ nổi đang chạy'); });")
cut("if(tz){ try{ ['1','2','3','4']", "btns(); ipAsk();", "")
cut("/* 11/12 20:30: the light page runs only", "window.hsLite=", "pill('Hóng Sub: chữ nổi đang chạy, mã '+P.code); fgAsk();\n")
for bad in ('hdmiFind', 'video.', 'listCheck', "$('home')", "$('ip')", "$('st')", 'location.replace', 'tvwindow'):
    if bad in t: sys.exit('build_noi: %r is still in the page' % bad)
if out.exists(): shutil.rmtree(out)
out.mkdir(parents=True)
(out / 'index.html').write_text(t, encoding='utf-8')
app = json.loads((ROOT / 'webos' / 'appinfo.json').read_text(encoding='utf-8'))
app.update(id='store.honggame.hongsubtv.noi', version=ver, title='Hóng Sub chữ nổi', transparent=True, defaultWindowType='overlay', spinnerOnLaunch=False, noSplashOnLaunch=True, handlesRelaunch=True)
app.pop('enablePigScreenSaver', None)
(out / 'appinfo.json').write_text(json.dumps(app, ensure_ascii=False, indent=2), encoding='utf-8')
shutil.copytree(ROOT / 'webos' / 'fonts', out / 'fonts')
for f in (app['icon'], app['largeIcon']): shutil.copy(ROOT / 'webos' / f, out / f)
print('build_noi: ok', ver, len(t))
