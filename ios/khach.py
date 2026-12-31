# The customers' iPhone app (TestFlight) with the new look (31/12/2026, shop: "riêng phần iphone cần thêm những cái mới ở bên
# app nạp"). Run by ios/store_page.py (same names: t, rep, cut_js, ...), just before the styles are cleaned.
#
# Everything the customers have stays: the whole library with its covers, the player profile, friends and chat, the made
# voices, the controller on the screen, waking the console, playing away from home, OpenRouter and DeepL. Added here:
#   1. the new look (phone/ui: app.js, app.css, art.js, engine.js), its fonts in the app
#   2. the fixes of the text reader made for the App Store version (branch iphone-ban1, ios/ban1.py, same text)
#   3. every line translated while playing is kept on the phone (20,000 for a game, two years)
#   4. Apple's own translator as the last resort when the free one does not answer (AppleTranslate.swift)


def first_line(fn, line):
    """put a line at the start of the function's body"""
    global t
    bl = _blank(); ms = list(re.finditer(r'(?<![\w$.])function\s+' + re.escape(fn) + r'\s*\(', bl))
    if len(ms) != 1:
        die('khach: expected 1 declaration of function %s, found %d' % (fn, len(ms)))
    a = bl.index('{', _close(bl, ms[0].end() - 1)) + 1
    t = t[:a] + ' ' + line + t[a:]


def set_fn(name, code):
    """write another body for the function `name` (declared once in a script)"""
    global t
    bl = _blank(); ms = list(re.finditer(r'(?<![\w$.])(?:async\s+)?function\s+' + re.escape(name) + r'\s*\(', bl))
    if len(ms) != 1:
        die('khach: expected 1 declaration of function %s, found %d' % (name, len(ms)))
    a = ms[0].start(); b = _close(bl, bl.index('{', _close(bl, ms[0].end() - 1)))
    t = t[:a] + code + t[b:]


_ui = ROOT / 'phone' / 'ui'
# ================================================================ 1. the new look
# a phone that never had Hóng Sub starts with the new look's own choices; the customers' choices are never touched
_h = t.index('<title>')
t = t[:_h] + "<script>try{ window.hsFresh=!localStorage.length; }catch(e){}</script>\n" + t[_h:]
rep("steps();\n})();\n</script>", (_ui / 'engine.js').read_text(encoding='utf-8') + "steps();\n})();\n</script>")
# the windows the engine opens (profile, chat, a wrong line...) were put inside the old page, which is not shown any more
rep("document.getElementById('hs')||document.body", "window.hsDlgs||document.body", t.count("document.getElementById('hs')||document.body"))
rep("document.querySelector('.hs')||document.body", "window.hsDlgs||document.body", t.count("document.querySelector('.hs')||document.body"))
rep("($('hs')||document.body).appendChild(t)", "(window.hsDlgs||document.body).appendChild(t)", t.count("($('hs')||document.body).appendChild(t)"))
rep("u.pitch=pitch||1; u.voice=v;", "u.pitch=pitch||1; u.volume=Math.max(.1,Math.min(1,(+load('voVol',100)||100)/100)); u.voice=v;", 1)
_e = t.rindex('</script>') + 9
t = t[:_e] + '<style>\n' + (_ui / 'app.css').read_text(encoding='utf-8') + (_ui / 'more.css').read_text(encoding='utf-8') + '</style>\n<script>\n' + (_ui / 'art.js').read_text(encoding='utf-8') + (_ui / 'app.js').read_text(encoding='utf-8') + '</script>\n' + t[_e:]
# the fonts are in the app (ios/fonts, all under the SIL Open Font License or Apache 2.0)
t, _n = re.subn(r'<link rel="stylesheet" href="https://fonts\.googleapis\.com[^>]*>', '<link rel="stylesheet" href="fonts/bevn.css">', t)
if _n != 1: die('khach: the font link was not found once')
set_fn('fontUrl', "function fontUrl(k){ var f=FONTS[k]; return f&&f.g?'fonts/'+k+'.css':''; }")
_fo = ROOT / 'ios' / 'web' / 'fonts'
_fo.mkdir(parents=True, exist_ok=True)
for _f in sorted((ROOT / 'ios' / 'fonts').iterdir()):
    (_fo / _f.name).write_bytes(_f.read_bytes())
# the virtual controller as approved (29/12/2026): upright it sits at the bottom of the screen, sideways the keys stand
# further apart and the corner stays free for the "hide the keys" button
rep("var after=$('hsSubBox'); if(!after||after.parentNode!==stage.parentNode) after=stage;", "var after=$('nVpAt')||stage;")
rep("top=dock.getBoundingClientRect().top+(sc?sc.scrollTop:0)", "top=(dock.parentNode.id==='nDock'?dock.parentNode:dock).getBoundingClientRect().top+(sc?sc.scrollTop:0)")
rep("sx=58*k, sy=42*k, S3=36*k;", "sy=50*k, S3=38*k, eL=Math.max(L+2*k,58), eR=Math.max(R+2*k,58), cg=18*k, x0=W/2-(3*SM+TP+3*cg)/2;\n    if(x0-8*k-Math.max(eL,eR)<166*k+S3){ cg=8*k; x0=W/2-(3*SM+TP+3*cg)/2; }\n    var o3=Math.min(166*k,x0-8*k-S3-Math.max(eL,eR)), o2=Math.min(68*k,o3-4*k-SHw);")
rep("G.l1=put(E.l1,L+2*k,ty,SHw,SHh); G.l2=put(E.l2,L+2*k+sx,ty+sy,SHw,SHh); put(E.l3,L+2*k+SHw+6*k,ty,S3,S3);", "G.l1=put(E.l1,eL,ty,SHw,SHh); G.l2=put(E.l2,eL+o2,ty+sy,SHw,SHh); put(E.l3,eL+o3,ty+22*k,S3,S3);")
rep("G.r1=put(E.r1,W-R-2*k-SHw,ty,SHw,SHh); G.r2=put(E.r2,W-R-2*k-sx-SHw,ty+sy,SHw,SHh); put(E.r3,W-R-2*k-SHw-6*k-S3,ty,S3,S3);", "G.r1=put(E.r1,W-eR-SHw,ty,SHw,SHh); G.r2=put(E.r2,W-eR-o2-SHw,ty+sy,SHw,SHh); put(E.r3,W-eR-o3-S3,ty+22*k,S3,S3);")
rep("var x0=W/2-(3*SM+TP+3*8*k)/2;", "")
rep("put(E.cre,x0,ty,SM,SM); put(E.tp,x0+SM+8*k,ty,TP,SM); put(E.opt,x0+SM+TP+16*k,ty,SM,SM); put(E.ps,x0+2*SM+TP+24*k,ty,SM,SM);", "put(E.cre,x0,ty,SM,SM); put(E.tp,x0+SM+cg,ty,TP,SM); put(E.opt,x0+SM+TP+2*cg,ty,SM,SM); put(E.ps,x0+2*SM+TP+3*cg,ty,SM,SM);")
rep("Úp điện thoại xuống bàn: màn hình tắt hẳn.<br>Chạm 2 lần để mở lại.<br><br>Đừng bấm nút nguồn: khoá máy là ngừng dịch.</div>';", "'+(window.HSIOS&&HSIOS.pad?'':'Úp iPhone xuống bàn: màn hình tắt hẳn.<br>')+'Chạm 2 lần để mở lại.<br><br>Đừng bấm nút nguồn: khoá máy là ngừng dịch.</div>';")

# words of the computer's app in the iPhone's
rep("'Giống phụ đề trên '+(PH?'điện thoại':'máy tính')+", "'Giống phụ đề trên iPhone này'+")
rep("Đang đọc trên máy tính: chọn \"Đọc ở\" là TV hoặc cả hai để nghe trên TV.", "Đang đọc trên iPhone: chọn Trên TV hoặc cả hai để nghe trên TV.")
rep("Nên cắm dây mạng cho PS5 (hoặc cho máy tính), để ", "Nên cắm dây mạng cho PS5, để ")

# the TV pages of the new look: what these lines point at is somewhere else now
rep("' TV đang bật Developer Mode: gõ Passphrase rồi bấm Cài app lên TV.':' Mở app Hóng Sub trên TV rồi gõ Mã TV đang hiện vào ô dưới.'", "' Bấm Xong bước này.':' Mở app Hóng Sub trên TV rồi gõ mã đang hiện ở mục TV.'")
rep("'. TV đã có app: bấm Mở Hóng Sub trên TV. Chưa có: mở mục cài ở dưới, bấm Cài app lên TV.'", "'. Bấm Xong bước này.'")
rep(" thì gõ mã đang hiện trên TV vào ô dưới.'", " thì bấm Mã trên TV khác.'")
rep("'Đã mở Hóng Sub trên TV. Gõ Mã TV đang hiện vào ô dưới nếu khác '", "'Đã mở Hóng Sub trên TV. Bấm Mã trên TV khác nếu mã trên TV khác '")
rep("Trên remote bấm Home › Ứng dụng › Hóng Sub. TV chưa có app thì mở mục cài ở dưới.", "Trên remote bấm Home, Ứng dụng, Hóng Sub. TV chưa có app thì bấm Cách cài.")

# ================================================================ 2. the text reader
# 29/12/2026 12:14 (shop, GTA VI's settings on the iPhone: "vẫn còn đè"): the Vietnamese of a tab ran over the next tab. The
# first tab, with the L1 button beside it, was taken for a button hint and grew by that rule; a tab whose own frame is not
# seen had no limit. In a bar of tabs each one now keeps to its own part: up to half way to the words of the tabs beside it
rep("  var tbF=it.tab&&!it.hint&&!it.hbar&&!it.inPh&&G.length===1?fsTabFrame(it):null;", """  var tbS=it.tab&&!it.inPh&&G.length===1?fsTabSlot(it,list):null; if(tbS&&(it.hint||it.hbar)){ delete it.hint; delete it.hbar; delete it.hcl; it.al='c'; }
  var tbF=it.tab&&!it.hint&&!it.hbar&&!it.inPh&&G.length===1?fsTabFrame(it):null; if(tbS){ var gS=G[0], eL=tbS.x, eR=tbS.x+tbS.w; G[0]=gS=Object.assign({},gS,{x:eL,w:tbS.w,rx:eL,rw:tbS.w,enw:tbS.w}); tbF=tbF?{l:Math.min(tbF.l,tbS.l),r:Math.min(tbF.r,tbS.r)}:{l:tbS.l,r:tbS.r}; }""")
rep("function fsLinesHtml(it,b,font,list){", """function fsTabSlot(it,list){ var r=it.lr&&it.lr[0]||it, h=it.lh||it.h, ar=video.videoHeight/Math.max(1,video.videoWidth), cap=h*ar*0.45, l=cap, e=cap, n=0, x0=r.x, x1=r.x+r.w;
  (S.fl.items.concat(list||[])).forEach(function(o){ if(!o||o===it||o===it._o||o._o===it||!o.tab||o.inPh||o.hid||Math.abs(o.y+o.h/2-it.y-it.h/2)>h*0.5) return; var q=o.lr&&o.lr[0]||o, m=q.x+q.w/2; if(Math.abs(m-(x0+x1)/2)<r.w*0.3) return; n++; if(m<x0) l=Math.min(l,(x0-q.x-q.w)/2); else if(m>x1) e=Math.min(e,(q.x-x1)/2); });
  return n?{x:x0,w:r.w,l:Math.max(0,l),r:Math.max(0,e)}:null; }
/* rows whose English starts on one line are a list: the Vietnamese starts there too, whatever the guess said ("Độ Nhạy
   Quan Sát Dọc", "Gia Tốc Quan Sát" each in the middle of its English, the list uneven) */
function fsListLeft(it,list){ if(it.tab||it.hint||it.hbar||it.inPh) return false; var r=it.lr&&it.lr[0]||it, h=(it.lh||it.h)*video.videoHeight/Math.max(1,video.videoWidth), n=0;
  (list||S.fl.items).forEach(function(o){ if(!o||o===it||o===it._o||o.tab||o.hbar||o.inPh||String(o.en||'').indexOf('\\n')>=0) return; var q=o.lr&&o.lr[0]||o; if(Math.abs(o.y-it.y)>it.h*0.5&&Math.abs(o.y-it.y)<0.35&&Math.abs(q.x-r.x)<h*0.5&&Math.abs(q.x+q.w-r.x-r.w)>h*0.6) n++; }); return n>=2; }
function fsLinesHtml(it,b,font,list){""")
rep("it.al==='r'?'right':it.al==='c'?'center':'left', h='';", "it.al==='r'?'right':it.al==='c'&&!(G.length===1&&fsListLeft(it,list))?'center':'left', h='';")
# "Standard  1 / 4": a counter after a label is the game's, however near it stands: it was covered or written twice
rep("(g>th*0.55&&g>md*1.6||g>th*0.9)", "(/^\\d{1,3}\\s*\\/\\s*\\d{1,3}\\W*$/.test(rest.trim())||g>th*0.55&&g>md*1.6||g>th*0.9)")
# "using (R) ® to look around": the button's place is marked, the sign it was read as goes
rep("s=s.slice(0,ins[q].i)+' \\uE000'+s.slice(ins[q].i);", "s=s.slice(0,ins[q].i)+' \\uE000'+s.slice(ins[q].i).replace(/^\\s*[©®@™●○◉⊙⦿•°]+(?=\\s|$)/,'');")
# 29/12/2026 (seen by running Apple's reader itself on drawn screens, ios/test/vision): it gives some English labels in
# Russian letters that look the same ("Мар", "MAР"), which no list and no translation knows; and an icon beside a label it
# does not know as a digit or a letter ("8 PAUSE", "RADIO MENU •9"). The letters are put back; a lone sign before a label
# much wider than the label's own letters is the icon (a real number is as narrow as they are: "2 PLAYERS" stays); after
# a label, a dot or an open bracket with one letter or digit
rep("    var s=String(l.t||''), cut=0, wx0=null, wx1=null, ws=l.w||[];", """    var s=natLatin(String(l.t||'')), cut=0, cutE=0, wx0=null, wx1=null, ws=l.w||[];
    if(!b.rot&&ws.length>1){ var tl0=/\\s*[•·●○◦◉(\\[{]\\s*[A-Za-z0-9]?\\s*$/.exec(s), ke=ws.length-1; if(tl0&&/[A-Za-z]{2}\\s*$/.test(s.slice(0,tl0.index))){ while(ke>0&&ws[ke][0]>=tl0.index) ke--; if(ke<ws.length-1&&ws[ke][1]<=tl0.index){ ws=ws.slice(0,ke+1); s=s.slice(0,tl0.index); cutE=1; b.w=Math.max(b.h,Math.min(b.x+b.w,ws[ke][3]*W+b.h*0.12)-b.x); } } }""")
rep("      for(var k=ws.length-1;k>=0;k--){ var w2=s.slice(ws[k][0],ws[k][1]);", """      for(var k=ws.length-1;k>=0;k--){ var w2=s.slice(ws[k][0],ws[k][1]);""")
rep("async function natItems(src,W,H,fast,ico){", """var LATK={'А':'A','В':'B','Е':'E','К':'K','М':'M','Н':'H','О':'O','Р':'P','С':'C','Т':'T','У':'Y','Х':'X','І':'I','Ј':'J','Ѕ':'S','а':'a','е':'e','о':'o','р':'p','с':'c','у':'y','х':'x','і':'i','ј':'j','ѕ':'s'};
function natLatin(s){ if(vLang==='ru'||!/[\\u0400-\\u04FF]/.test(s)) return s; return s.replace(/\\S+/g,function(w){ var o=''; for(var i=0;i<w.length;i++){ var c=w[i]; if(/[\\u0400-\\u04FF]/.test(c)){ if(!LATK[c]) return w; c=LATK[c]; } o+=c; } return o; }); }
""" + (ROOT / 'ios' / 'icocut.js').read_text(encoding='utf-8') + """
if(/[?&]hstest\\b/.test(location.search)) window.__natItems=natItems;
async function natItems(src,W,H,fast,ico){""")
rep("    var tl=[l.tl[0]*W,l.tl[1]*H], tr=[l.tr[0]*W,l.tr[1]*H], bl=[l.bl[0]*W,l.bl[1]*H], br=[l.br[0]*W,l.br[1]*H];", """    l.t=natLatin(String(l.t||'')); var IC=null; try{ if(Math.abs(l.tr[1]-l.tl[1])*H<(l.bl[1]-l.tl[1])*H*0.3) IC=natIco(src,W,H,l); }catch(e){} if(IC){ var iq=IC.w[0][2], iz=IC.w[IC.w.length-1][3]; l=Object.assign({},l,{t:IC.t,w:IC.w,tl:[IC.xl!=null?iq:l.tl[0],l.tl[1]],bl:[IC.xl!=null?iq:l.bl[0],l.bl[1]],tr:[IC.xr!=null?iz:l.tr[0],l.tr[1]],br:[IC.xr!=null?iz:l.br[0],l.br[1]]}); }
    var TR=null; try{ TR=natTrim(l); }catch(e){} if(TR){ var tq=TR.w[0][2], tz=TR.w[TR.w.length-1][3]; l=Object.assign({},l,{t:TR.t,w:TR.w}); if(TR.a){ l.tl=[Math.max(tq,l.tl[0]),l.tl[1]]; l.bl=[Math.max(tq,l.bl[0]),l.bl[1]]; } if(TR.b){ l.tr=[Math.min(tz,l.tr[0]),l.tr[1]]; l.br=[Math.min(tz,l.br[0]),l.br[1]]; } }
    var tl=[l.tl[0]*W,l.tl[1]*H], tr=[l.tr[0]*W,l.tr[1]*H], bl=[l.bl[0]*W,l.bl[1]*H], br=[l.br[0]*W,l.br[1]*H];""")
rep("    if(b.w<4||b.h<4) return;\n    var s=natLatin(", "    if(IC){ if(IC.xl!=null&&b.x<IC.xl){ b.w-=IC.xl-b.x; b.x=IC.xl; } if(IC.xr!=null&&b.x+b.w>IC.xr) b.w=IC.xr-b.x; }\n    if(b.w<4||b.h<4) return;\n    var s=natLatin(")
# "+50 XP", "-20 Gold", "[Door creaks]", "(whispering)": a sign written right against the first word is the text's, no icon
rep("          if(pre&&pre!=='&'&&pre.split(/\\s+/).every(", "          if(pre&&pre!=='&'&&!/^[\"“”‘’'(\\[{+\\-–—¿¡#$<&]{1,3}$/.test(s.slice(0,ws[i][0]))&&pre.split(/\\s+/).every(")
sub_once = "function glossExact("
if t.count(sub_once) < 1: die('ban1: glossExact not found')
t = t.replace(sub_once, "window.hsEnW=function(w){ try{ return !DICT.common||LG()!=='en'?0:enWordish(String(w).toLowerCase())?1:-1; }catch(e){ return 0; } };\nwindow.hsLblKnown=function(x){ try{ return !!glossExact(x); }catch(e){ return false; } };\n" + sub_once, 1)
# a label known whole has no letter missing: its box is not stretched over the icon beside it
rep("if(k5.lx!=null&&(e5=r.x-k5.lx)>", "if(k5.lx!=null&&!(E.length===1&&window.hsLblKnown(it.en))&&(e5=r.x-k5.lx)>")


# ================================================================ 3. the lines kept on the phone
rep("if(!/^(gemini|groq|smart|local)$/.test(via||'')||!S.tm.g||S.tm.g.length<2||viShort(en,vi)", "if(!/^(gemini|groq|smart|local|free)$/.test(via||'')||viShort(en,vi)")
rep("var k=trKey(en); if(k.length<4) return; aikMap()[k]=[String(vi),String(who||''),String(gd||''),Date.now()];\n  if(!AIK.t) AIK.t=setTimeout(aikSave,5000);",
    "var k=trKey(en), M=aikMap(); if(k.length<4||via==='free'&&M[k]&&!M[k][4]) return; M[k]=[String(vi),String(who||''),String(gd||''),Date.now()]; if(via==='free') M[k][4]=1;\n  AIK.n=(AIK.n||0)+1; if(!AIK.t) AIK.t=setTimeout(aikSave,AIK.big?30000:5000);")
rep("function aikFind(t){ if(!S.tm.g||S.tm.g.length<2) return null; var e=aikMap()[trKey(t)]; if(!e) return null; e[3]=Date.now();",
    "function aikFind(t){ var e=S.demo?null:aikMap()[trKey(t)]; if(!e||e[4]&&(groqKeys().length||keys().length||orKeys().length)) return null; e[3]=Date.now();")
rep("if(ks.length>3000) ks.sort(function(a,b){ return A.m[b][3]-A.m[a][3]; }).slice(3000).forEach(", "A.big=ks.length>3000; if(ks.length>20000) ks.sort(function(a,b){ return A.m[b][3]-A.m[a][3]; }).slice(20000).forEach(")
rep("var old=Date.now()-60*86400e3, n=0;", "var old=Date.now()-730*86400e3, n=0;")
rep("if(n) log('câu AI đã dịch lần trước có sẵn trên máy: '+n+' câu');", "if(n) log('câu đã dịch lần trước có sẵn trên máy: '+n+' câu');")
rep("log('AI đã dịch câu này lần trước, lấy từ máy, không gửi AI (0ms)');", "log('câu này đã dịch lần trước, lấy từ máy (0ms)');")
rep("function aikSave(){", """setInterval(function(){ try{ aikMap(); }catch(e){} },1000);   /* the kept lines of the game chosen are in memory before its first line comes */
window.hsKept={ add:tmAdd,
  all:function(f){ return kvDb().then(function(db){ return new Promise(function(ok){ if(!db) return ok(); try{ var tx=db.transaction('kv','readwrite'), q=tx.objectStore('kv').openCursor(window.IDBKeyRange.bound('aik|','aik|\\uffff')); q.onsuccess=function(){ var c=q.result; if(c){ f(c); c.continue(); } }; tx.oncomplete=tx.onerror=tx.onabort=function(){ ok(); }; }catch(e){ ok(); } }); }); },
  count:function(){ if(AIK.t){ clearTimeout(AIK.t); aikSave(); } var n=0, b=0; return this.all(function(c){ var v=String(c.value||''); b+=v.length*2; try{ n+=Object.keys(JSON.parse(v)).length; }catch(e){} }).then(function(){ return {n:n,mb:b/1048576}; }); },
  clear:function(){ if(AIK.t) clearTimeout(AIK.t); AIK={sig:'',m:{},t:0}; return this.all(function(c){ c.delete(); }); }};
function aikSave(){""")

# ================================================================ 4. Apple's own translator, the last resort
rep("async function gtx(text){\n", """/* ---------- the iPhone's own translator (Apple's Translation framework, iOS 18), through the app (AppleTranslate.swift) ----------
   Runs on the phone, needs no network. The language files are downloaded once by iOS (it asks the person). Used only when the
   free translator does not answer */
var ATR={st:'',at:0};   /* installed | supported (files not downloaded) | unsupported | old (before iOS 18) */
function appleAsk(o){
  if(!(DPS&&DPS.raw&&DPS.raw.call)) return Promise.reject(new Error('bộ dịch của iPhone chưa sẵn sàng'));
  var ask=DPS.raw.call('trans:'+JSON.stringify(o));
  if(o.op!=='prepare') ask=Promise.race([ask,new Promise(function(_,no){ setTimeout(function(){ no(new Error('bộ dịch của iPhone chậm')); },8000); })]);   /* the download waits for the person */
  return ask.then(function(r){ if(r&&r.st) ATR.st=r.st; if(!r||!r.ok) throw new Error((r&&r.err)||'bộ dịch của iPhone không trả lời'); return r; });
}
function appleState(){ return appleAsk({op:'state',from:LG()}).then(function(r){ return r.st; },function(){ return ATR.st||'old'; }); }
window.hsAppleTr={state:function(){ return appleState(); },get:function(){ return appleAsk({op:'prepare',from:LG()}); }};
setTimeout(function(){ appleState(); },3000);
async function appleMany(texts){
  var out=texts.map(function(){ return ''; }), ix=[], q=[]; if(ATR.st!=='installed') return out;
  texts.forEach(function(x,i){ var s=String(x||'').replace(/\\s*\\n\\s*/g,' ').trim(); if(s){ ix.push(i); q.push(s); } });
  if(!q.length) return out;
  try{ var r=await appleAsk({op:'text',from:LG(),t:q}); (r.t||[]).forEach(function(v,k){ if(k<ix.length) out[ix[k]]=String(v||'').trim(); }); if(out.some(Boolean)) mtVia('apple'); }catch(e){}
  return out;
}
async function gtx(text){
""")
rep("function mtVia(v){ if(v!==S.mtVia){ S.mtVia=v; log('máy dịch miễn phí: '+(v==='deepl'?'DeepL':'Google dịch')); } }", "function mtVia(v){ if(v!==S.mtVia){ S.mtVia=v; log('máy dịch miễn phí: '+(v==='deepl'?'DeepL':v==='apple'?'bộ dịch của iPhone':'Google dịch')); } }")
rep("    throw new Error('Máy dịch miễn phí không trả lời ('+w+')'); }", "    var ap=(await appleMany([text]))[0]; if(ap) return ap;\n    throw new Error('Máy dịch miễn phí không trả lời ('+w+')'); }")
rep("  return out;\n}\n/* how many lines each key translated today */", "  if(ATR.st==='installed'){ var mi=[]; out.forEach(function(v,i){ if(!v&&String(texts[i]||'').trim()) mi.push(i); }); if(mi.length){ var ar=await appleMany(mi.map(function(i){ return texts[i]; })); mi.forEach(function(i,k){ out[i]=ar[k]; }); } }\n  return out;\n}\n/* how many lines each key translated today */")

# ================================================================ "Xem thử": the drawn scene is read and translated like a game
# "Xem thử" (29/12/2026): the drawn scene is read and translated for real, like a game (ios/ui/app.js KEY.demo). Its lines are
# ours, not a game's: never kept, never asked for in the library, never sent
first_line('tmAdd', 'if(S.demo) return;')
for fn in ('gdVerify', 'gdCheck'): first_line(fn, 'if(S.demo) return;')
rep("""  {en:'Grab the map. We head north at dawn.',vi:'Cầm lấy bản đồ. Rạng sáng ta lên phía bắc.'}
];""", """  {en:'Grab the map. We head north at dawn.',vi:'Cầm lấy bản đồ. Rạng sáng ta lên phía bắc.'},
  {en:'Do you hear that? Someone is following us.',vi:'Anh nghe thấy không? Có ai đó đang bám theo ta.'},
  {en:'Keep your voice down and walk slowly.',vi:'Nói nhỏ thôi và đi chậm lại.'},
  {en:'The old lighthouse is just over that hill.',vi:'Ngọn hải đăng cũ ở ngay sau ngọn đồi kia.'},
  {en:'When this is over, dinner is on me.',vi:'Xong vụ này tôi mời cơm tối.'}
];""")


for fn, ans in (('tmAsk', ' Promise.resolve(false)'), ('tmMiss', ''), ('khoWait', ' 0'), ('khoWarm', ''), ('tmAskOther', ' Promise.resolve(null)'), ('seeSend2', '')):
    first_line(fn, 'if(S.demo) return%s;' % ans)
