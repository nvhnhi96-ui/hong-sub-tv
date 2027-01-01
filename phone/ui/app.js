/* 31/12/2026: the approved new look (29 and 30/12/2026) for the customers' app, drawn over the engine of Hóng Sub: the iPhone
   (ios/khach.py) and Android (phone/newui.py). Every setting shown here is the engine's own (its input is changed and told
   so); nothing is kept twice. The picture (#hsStage) is moved once into the new play screen and stays there. The profile,
   the friends and the chat are the engine's own parts (pc/desk.js), moved into the new pages and dressed by more.css. */
(function(){
  'use strict';
  var N=window.hsN, A=window.hsApi, ART=window.N1ART; if(!N||!A) return;
  var IP=N.ios, DT=IP?'iPhone':'điện thoại', DTH=IP?'iPhone':'Điện thoại', P=window.hsPlan||null, BR=IP?'Safari':'trình duyệt';   /* P: what only the Android app has (phone/ui/plan.js) */
  var S=A.S, H=document.documentElement, $=function(i){ return document.getElementById(i); };
  var esc=function(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); };
  var PS=N.PS, DPS=function(){ return N.dps(); };
  function fire(e,t){ e.dispatchEvent(new Event(t||'change',{bubbles:true})); }
  function setCk(id,on){ var e=$(id); if(e&&e.checked!==!!on){ e.checked=!!on; fire(e); } }
  function setVal(id,v){ var e=$(id); if(!e) return; e.value=v; fire(e,'input'); fire(e); }
  function wait(ms){ return new Promise(function(r){ setTimeout(r,ms); }); }

  /* ---- first run of this look: the shop's defaults ---- */
  if(!A.load('n1',0)){ A.save('n1',1); if(window.hsFresh){ setCk('hsFsLive',false); setCk('hsMicMenu',false); setCk('hsMapTr',true); setCk('hsTvAutoOpen',true); if(A.setScan) A.setScan(250); } }   /* only on a phone that never had Hóng Sub: a customer's own choices stay */
  A.save('regionSet',true);   /* the area is moved on the picture, never drawn */
  var DL=document.createElement('div'); DL.id='hsDlgs'; DL.className='hs n1-dl'; document.body.appendChild(DL); window.hsDlgs=DL;

  /* ---- the frame of the app ---- */
  var old=document.querySelector('.hs'); H.classList.add('n1');
  /* on an iPad the app says "iPad": its own words only, never a line of the game nor what the person types */
  var PAD=!!(window.HSIOS&&HSIOS.pad)||/iPad/.test(navigator.userAgent)||/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1||!IP&&Math.min(window.screen.width,window.screen.height)>=600;   /* PAD: also an Android tablet */
  if(PAD){ H.classList.add('n1-pad'); var OWN='#hsDlgs,#p-ban,#p-hoso,#hsStage,#hsSubBox,#nVi,#nEn,#nPre,#nTvS,script,style,textarea', sayPad=function(r){
      if(r.nodeType===3) r={t:[r]}; else if(r.nodeType!==1) return; else { var w=document.createTreeWalker(r,4), l=[], q; while(q=w.nextNode()) l.push(q); r={t:l}; }
      r.t.forEach(function(q){ if(!IP){ if(/điện thoại/i.test(q.nodeValue)&&q.parentElement&&!q.parentElement.closest(OWN)){ var nv=q.nodeValue.replace(/(số )?điện thoại/gi,function(a,n){ return n?a:a.charAt(0)==='Đ'?'Máy tính bảng':'máy tính bảng'; }); if(nv!==q.nodeValue) q.nodeValue=nv; } return; }   /* PAD on Android */
      if(/iPhone/.test(q.nodeValue)&&q.parentElement&&!q.parentElement.closest(OWN)) q.nodeValue=q.nodeValue.replace(/iPhone chạy iOS/g,'iPad chạy iPadOS').replace(/iPhone/g,'iPad'); }); };
    new MutationObserver(function(m){ m.forEach(function(x){ if(x.type==='characterData') sayPad(x.target); else [].forEach.call(x.addedNodes,sayPad); }); }).observe(document.body,{childList:true,subtree:true,characterData:true}); sayPad(document.body); }
  [].forEach.call(document.body.children,function(c){ if(c.contains(old)) c.classList.add('n1-old'); });
  var R=document.createElement('div'); R.id='n1'; R.className='n1'; document.body.appendChild(R);
  var play=document.createElement('section'); play.id='nPlay'; play.className='hs'; R.appendChild(play);
  play.style.background='#0C0D10';
  play.innerHTML='<div class="wr"><div class="hd n1-top"><b id="nGame"></b><span class="n1-pill" id="nPill"><i></i><span></span></span><button type="button" class="n1-pill" id="nHide">Ẩn tay cầm</button><button class="n1-zm" type="button" id="nZoom" aria-label="Phóng to">'+ART.big+'</button></div><div class="st" id="nSt"></div>'
    +'<div class="bt"><div class="pre" id="nPre"></div><div class="n1-ask en" id="nEn"></div><div class="n1-ans"><span class="tx"><b id="nVi"></b></span><button type="button" class="n1-fl" id="nBad" aria-label="Báo câu này dịch sai" hidden>'+ART.flag+'Báo sai</button></div><div class="n1-sp"></div>'
    +'<div class="tl" id="nTl"></div><button class="n1-bt stop" type="button" id="nStop">Dừng dịch</button></div><div id="nDock"><i id="nVpAt"></i></div></div>';
  var stage=$('hsStage'), sub=$('hsSubBox'); $('nSt').appendChild(stage); $('nSt').parentNode.insertBefore(sub,$('nSt').nextSibling);
  /* the box of the upright controller goes after the subtitle box: both beside the picture's own parent */
  var vid=$('hsVideo');
  var PG={}, cur='', stack=[];
  function mk(id,tab){ var s=document.createElement('section'); s.className='n1-pg n1'+(tab?' tab':''); s.id='n-'+id; s.innerHTML='<div class="n1-in"></div>'; R.appendChild(s); PG[id]=s; return s; }
  ['home','kho','ban','set'].concat(P&&P.tab?[P.tab[0]]:[]).forEach(function(k){ mk(k,true); });
  var nav=document.createElement('nav'); nav.className='n1-nav'; nav.setAttribute('aria-label','Chuyển trang');
  nav.innerHTML=[['home',ART.nPlay,'Chơi'],['kho',ART.nKho,'Kho game']].concat(P&&P.tab?[P.tab]:[],[['ban',ART.nBan,'Bạn bè'],['set',ART.nSet,'Cài đặt']]).map(function(x){ return '<button type="button" data-t="'+x[0]+'">'+x[1]+x[2]+(x[0]==='ban'?'<b class="n1-un" id="nBanN" hidden></b>':'')+'</button>'; }).join(''); R.appendChild(nav);
  nav.addEventListener('click',function(e){ var b=e.target.closest('button'); if(b){ stack=[]; go(b.dataset.t); } });
  var DRAW={};
  function live(){ return !!S.stream; }
  function go(p,back){
    if(!p) return; if(!back&&cur&&cur!==p&&!(PG[p]&&PG[p].classList.contains('tab'))) stack.push(cur);
    cur=p; R.dataset.cur=p; Object.keys(PG).forEach(function(k){ PG[k].classList.toggle('on',k===p&&!(p==='home'&&live())); });
    if(p!=='home'&&!PG[p]) mk(p).classList.add('on');
    var tab=PG[p].classList.contains('tab'); nav.classList.toggle('on',tab);
    [].forEach.call(nav.children,function(b){ if(b.dataset.t===p) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current'); });
    var s=PG[p]; if(s){ s.scrollTop=0; draw(p); if(!s.classList.contains('on')&&!(p==='home'&&live())) s.classList.add('on'); }
    if(p==='home'&&live()) setTimeout(function(){ window.dispatchEvent(new Event('resize')); },60);
    if(oldGo) oldGo(EN[p]||'choi');   /* the engine's own page of the profile and the friends must know it is open (it connects the chat then) */
  }
  /* the engine asks for one of its old pages ("Mở Bạn bè", "mở phần kết nối"...): the new one opens */
  var oldGo=window.hsGo, EN={hoso:'hoso',hs2:'hoso',ban:'ban'}, MAP={choi:'home',game:'kho',hoso:'hoso',ban:'ban',dich:'ma',phude:'phude',loinoi:'home',vung:'vung',giong:'giong',nhanvat:'giong',phim:'set',khac:'hotro'};
  if(P&&P.tab) EN[P.tab[0]]=MAP[P.tab[0]]=P.tab[0];
  window.hsGo=function(p){ if(p==='ketnoi') go(known()?'may':'dangnhap'); else go(MAP[p]||'home'); };
  document.addEventListener('click',function(e){ var b=e.target.closest&&e.target.closest('.n1-eng [data-go],.n1-dl [data-go]'); if(!b||!MAP[b.dataset.go]&&b.dataset.go!=='ketnoi') return; e.stopPropagation(); e.preventDefault(); window.hsGo(b.dataset.go); },true);
  function goBack(){ go(stack.pop()||'home',true); }
  /* the big screen: what follows the title goes into two columns of about the same height */
  var TWO={set:1,phude:1,giong:1,may:1,hotro:1,nangcao:1};
  function two(o){ if(!window.matchMedia||!matchMedia('(min-width:700px) and (min-height:600px)').matches||o.querySelector(':scope>.n1-2c')) return; var k=[].slice.call(o.children), i=0; while(i<k.length&&k[i].matches('.n1-top,h1,h1+p')) i++; k=k.slice(i); if(k.length<2) return;
    var hs=k.map(function(x){ return x.offsetHeight+12; }), all=hs.reduce(function(a,b){ return a+b; },0), w=document.createElement('div'), a=document.createElement('div'), b=document.createElement('div'), n=0; w.className='n1-2c'; w.appendChild(a); w.appendChild(b); o.appendChild(w);
    k.forEach(function(x,j){ (n+hs[j]/2<=all/2||!j?a:b).appendChild(x); n+=hs[j]; }); }
  function draw(p){ var s=PG[p||cur]; if(s&&DRAW[p||cur]){ DRAW[p||cur](s.firstChild); if(TWO[p||cur]) two(s.firstChild); } }
  function redraw(){ if(!cur||!PG[cur]) return; var a=document.activeElement; if(a&&PG[cur].contains(a)&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return; var t=PG[cur].scrollTop; draw(cur); PG[cur].scrollTop=t; }
  window.hsN1={go:go,cur:function(){ return cur; }};

  /* ---- small pieces ---- */
  var BK='<button class="n1-bk" type="button" data-k="back">'+ART.back+'Quay lại</button>';
  function top(t,step){ return '<div class="n1-top">'+BK+(step?'<span class="n1-step">'+step+'</span>':'')+'</div>'+(t?'<h1>'+t+'</h1>':''); }
  function lab(a,b){ return '<span class="l">'+a+(b?'<small>'+b+'</small>':'')+'</span>'; }
  function tog(id,a,b,on){ return '<div class="n1-r">'+lab(a,b)+'<button class="n1-tg" type="button" role="switch" aria-label="'+esc(a)+'" aria-checked="'+!!(on==null?$(id)&&$(id).checked:on)+'" data-ck="'+id+'"></button></div>'; }
  function stp(id,a,b,v,u,o){ return '<div class="n1-r">'+lab(a,b)+'<span class="n1-st"><button type="button" aria-label="Giảm '+esc(a.toLowerCase())+'" data-st="'+id+'" data-d="-1">−</button><span data-v="'+id+'">'+v+(u||'')+'</span><button type="button" aria-label="Tăng '+esc(a.toLowerCase())+'" data-st="'+id+'" data-d="1">+</button></span></div>'; }
  function nv(k,a,v){ return '<button class="n1-r" type="button" data-go="'+k+'">'+lab(a)+'<span class="v">'+esc(v||'')+'</span></button>'; }
  function grp(t,h){ var b='<div class="n1-bx">'+h+'</div>'; return t?'<div class="n1-g"><div class="n1-gt">'+t+'</div>'+b+'</div>':b; }   /* .n1-g: one piece, kept together in the two columns of the iPad */
  function ans(art,b,s,o){ o=o||{}; return '<'+(o.k?'button type="button" data-k="'+o.k+'"':'div')+' class="n1-ans'+(o.wide?' wide':'')+'"'+(o.busy?' aria-busy="true"':'')+'>'+(art||'')+'<span class="tx"><b>'+b+'</b><small>'+s+'</small></span></'+(o.k?'button':'div')+'>'; }
  function stepRow(n,a,b){ return '<div class="n1-r"><span class="num">'+n+'</span>'+lab(a,b)+'</div>'; }
  var KEY={};   /* what the buttons do: data-k */
  R.addEventListener('click',function(e){
    var b=e.target.closest('button'); if(!b||!R.contains(b)) return; var d=b.dataset;
    if(d.go) return go(d.go);
    if(d.k==='back') return goBack();
    if(d.k&&KEY[d.k]) return KEY[d.k](b);
    if(d.ck){ var on=b.getAttribute('aria-checked')!=='true'; b.setAttribute('aria-checked',on); if(CK[d.ck]) CK[d.ck](on); else setCk(d.ck,on); if(d.ck==='speak'&&on) N.sample(); setTimeout(redraw,60); return; }
    if(d.st) return step(d.st,+d.d);
  });
  var CK={ speak:function(on){ A.setSpeak(on); }, sound:function(on){ N.mute(!on); }, kho:function(on){ setCk('hsVoiceKho',on); } };
  var RNG={ size:{id:'hsSize',lo:18,hi:44,by:2,t:function(v){ return v; }}, bg:{id:'dkBg',lo:0,hi:100,by:10,t:function(v){ return v+'%'; }}, hold:{id:'dkHold',lo:0,hi:20,by:1,t:function(v){ return v+' giây'; }},
    rate:{id:'hsRate',lo:.6,hi:2,by:.1,t:function(v){ return String(Math.round(v*10)/10).replace('.',',')+'x'; }}, wid:{id:'dkWidth',lo:20,hi:100,by:5,t:function(v){ return v+'%'; }}, hgt:{id:'dkHgt',lo:40,hi:300,by:10,t:function(v){ return v+'%'; }}, tvv:{get:function(){ return N.tvVol(); },set:function(v){ N.tvVol(v); },lo:50,hi:300,by:10,t:function(v){ return v+'%'; }}, vol:{get:function(){ return A.load('voVol',100); },set:function(v){ A.save('voVol',v); },lo:10,hi:100,by:10,t:function(v){ return v+'%'; }} };
  function rget(r){ return r.get?r.get():+($(r.id)||{}).value||0; }
  function step(k,d){ var r=RNG[k]; if(!r) return; var v=Math.max(r.lo,Math.min(r.hi,Math.round((rget(r)+d*r.by)*100)/100)); if(r.set) r.set(v); else setVal(r.id,v); [].forEach.call(document.querySelectorAll('[data-v="'+k+'"]'),function(x){ x.textContent=r.t(rget(r)); }); if(cur==='phude') prev(); }
  function stR(k,a,b){ return stp(k,a,b,RNG[k].t(rget(RNG[k]))); }

  /* ---- a word at the top, for what goes wrong or needs doing ---- */
  var toT=0; function toast(t,bad,ms){ var o=$('n1Toast'); if(o) o.remove(); clearTimeout(toT); if(!t) return; o=document.createElement('button'); o.type='button'; o.id='n1Toast'; o.className='n1-toast'+(bad?' err':''); o.setAttribute('role','status'); o.textContent=t; o.onclick=function(){ o.remove(); }; document.body.appendChild(o); toT=setTimeout(function(){ o.remove(); },ms||5000); }
  new MutationObserver(function(){ var k=$('hsStatus').dataset.s, t=$('hsStatusTxt').textContent; if((k==='err'||k==='warn')&&t&&cur!=='noimay'&&!(cur==='home'&&!live()&&!lost&&(psTxt()||{}).bad)) toast(say(t),k==='err',7000); }).observe($('hsStatus'),{attributes:true,childList:true,subtree:true,characterData:true});
  /* the engine's words name the buttons and pages of the old look: said with the ones on this screen (31/12/2026) */
  function say(t){ var b=lost?'Nối lại ngay':'Chơi luôn'; return String(t).replace(/Kết nối lại ở trang Kết nối PS và TV/g,'Kết nối lại').replace(/([Bb]ấm )"?Kết nối lại"?/g,function(x,a){ return a+b; }).replace(/ở (trang|mục) Kết nối PS và TV/g,'trong Máy và tài khoản'); }
  /* its own buttons ("Ghép lại", "Kết nối lại") sit in the same box: they are not part of the words */
  function psTxt(){ var m=$('hsPsMsg'); if(!m||m.hidden) return null; var c=m.cloneNode(true), rw=c.querySelectorAll('.hs-row'), re=false; [].forEach.call(rw,function(x){ if(/Ghép lại/.test(x.textContent)) re=true; x.remove(); }); return {t:say(c.textContent.trim()),bad:/err|warn/.test(m.className),re:re}; }

  /* ---- 1. the first screen ---- */
  var want=false, mine=false, busy=false, lost=false, WH=A.load('n1Where','');
  function game(){ return (($('hsGame')||{}).value||'').trim(); }
  function regHost(){ return (PS.hosts||[]).filter(function(h){ return h.registered; })[0]; }
  function known(){ return !!regHost()||!!(PS.acc&&(PS.acc.hosts||[]).length); }
  function hasTv(){ return !!(N.tvIp()||N.tvCode().length>=4); }
  function where(){ return hasTv()?(WH||'tv'):'ip'; }
  function me(){ return A.load('meCache',null); }
  function meAv(c){ var e=$('meAv'); if(!e||!me()) return '<span class="n1-av '+(c||'')+'"><span class="me-av" data-av="pad"><b>'+ART.nMe+'</b></span></span>'; e=e.cloneNode(true); e.removeAttribute('id'); return '<span class="n1-av '+(c||'')+'">'+e.outerHTML+'</span>'; }
  var SHR=IP?'':'<button class="n1-ln" type="button" data-go="chiase">Chơi bằng app của Sony? Chia sẻ màn hình</button>';
  function whRow(){ return '<div class="n1-wh"><span>Hiện phụ đề ở</span><span class="n1-sg"><button type="button" data-k="wh" data-w="ip" aria-pressed="'+(where()==='ip')+'">iPhone</button><button type="button" data-k="wh" data-w="tv" aria-pressed="'+(where()==='tv')+'">TV</button></span></div>'; }
  DRAW.home=function(o){
    var ok=known(), h=regHost(), on=h&&h.state==='ready', nap=h&&h.state==='standby';
    var t='<div class="n1-top"><div class="n1-logo">Hóng <span>Sub</span></div><span class="n1-pill'+(lost?' bad':ok&&on?' ok':'')+'"><i></i><span>'+(lost?'Mất kết nối':ok?(on?'Đã thấy máy':nap?'Máy đang nghỉ':'Máy đang tắt'):'Chưa nối máy')+'</span></span><button class="n1-meb" type="button" data-go="hoso" aria-label="Hồ sơ của bạn">'+meAv()+(me()&&!me().ck?'<i></i>':'')+'</button></div>';
    if(lost){ t+='<div class="n1-ask">Ủa, máy đâu mất rồi?</div>'+ans(ART.boxl,busy?'Đang nối lại':'Nối lại ngay!',busy?'App đang tự nối lại với máy':'Chạm để nối lại với máy',{k:'play',busy:busy})
      +'<div class="n1-bx"><div class="n1-r">'+lab('Game của bạn vẫn chạy','Chỉ phụ đề tạm dừng, bạn cứ chơi tiếp trên TV')+'</div><div class="n1-r">'+lab('Hay bị mất kết nối?','Để iPhone gần cục Wi-Fi, hoặc hạ chất lượng hình trong Máy và tài khoản')+'</div></div><div class="n1-sp"></div><button class="n1-bt" type="button" data-k="unlost">Dừng dịch</button>'; }
    else if(!ok){ t+='<div class="n1-ask">Máy chơi game đâu rồi?</div>'+ans(ART.pad,'Nối máy đã!','App tự tìm máy trong Wi-Fi nhà bạn',{k:'join',wide:1})
      +'<div class="n1-bx"><div class="n1-r">'+lab('<span style="font-weight:400;font-size:15px">Bật máy chơi game, để chung Wi-Fi với iPhone rồi chạm vào ô vàng.</span>')+'</div></div><button class="n1-ln" type="button" data-k="demo" style="margin-top:14px">Xem thử, chưa cần máy chơi game</button>'+SHR; }
    else { t+='<div class="n1-ask">'+(busy?'Đợi chút nhé':on||nap||!h?'Sẵn sàng chơi chưa?':'Bật máy chơi game trước nhé!')+'</div>'+ans(ART.pad,busy?'Đang nối':'Chơi luôn!',busy?esc((psTxt()||{}).t||'Đang nối với '+((h&&h.name)||'máy')):esc(nap?(h.name||'Máy')+' đang nghỉ, app sẽ bật giúp bạn':(game()||'Game nào cũng được')+(where()==='tv'?', phụ đề trên TV':', phụ đề trên iPhone')),{k:'play',wide:1,busy:busy})
      +errBox()+whRow()
      +'<div class="n1-two"><button type="button" data-go="kho"><small>Game</small><b>'+esc(game()||'Tự nhận')+'</b></button><button type="button" data-go="giong"><small>Đọc to phụ đề</small><b>'+($('hsSpeak').checked?'Đang bật':'Đang tắt')+'</b>'+(P&&P.voice()?P.badge:'')+'</button></div>'+SHR; }
    if(!ok&&!lost) t+=noteErr();
    o.innerHTML=t; };
  function noteErr(){ var m=psTxt(); return m&&m.bad&&!busy?'<p class="n1-nt err" role="status">'+esc(m.t)+'</p>':''; }
  /* what went wrong stands right under the yellow button, never below the edge of the screen */
  function errBox(){ var m=psTxt(); return m&&m.bad&&!busy?'<div class="n1-er" role="status"><p>'+esc(m.t)+'</p>'+(m.re?'<button class="n1-bt" type="button" data-k="repair">Ghép lại</button>':'')+'</div>':''; }
  /* pair again: the old pairing is dropped, the page that finds the console asks for the new 8 digits */
  KEY.repair=function(){ var h=regHost(); if(!h||busy) return; busy=true; redraw(); DPS().forget(h.id).then(function(){ return N.find(); }).catch(function(){}).then(function(){ busy=false; go('noimay'); }); };
  KEY.wh=function(b){ setWhere(b.dataset.w); };
  /* where the Vietnamese shows: the TV's address is put aside while "iPhone" is chosen, and given back for "TV" */
  function setWhere(w){
    if(w==='tv'){ var k=A.load('n1Tv',null); if(!hasTv()&&k&&(k.ip||k.code)){ if($('hsTvIp')) setVal('hsTvIp',k.ip||''); A.save('tvip',k.ip||''); if(k.code) setVal('hsTv',k.code); if(k.ip) N.tvUse(k.ip); } if(!hasTv()){ go('tv'); return; } setCk('hsPsWatch',true); N.mute(true); }
    else { if(hasTv()) A.save('n1Tv',{ip:N.tvIp(),code:N.tvCode()}); try{ N.tvBye(); }catch(e){} if($('hsTvIp')) setVal('hsTvIp',''); A.save('tvip',''); setVal('hsTv',''); setCk('hsPsWatch',false); N.mute(false); }
    WH=w; A.save('n1Where',w); redraw(); }
  /* the drawn scene is read and translated like a game; with no network our own sample lines show, and the screen says so */
  KEY.demo=function(){ mine=true; want=true; var r=S.region&&JSON.parse(JSON.stringify(S.region)); $('hsDemo').click(); if(IP&&navigator.onLine!==false) S.offlineDemo=false; demoR=r; };
  var demoR=null;
  KEY.join=function(){ join(); };
  KEY.unlost=function(){ lost=false; want=false; redraw(); };
  function join(){ var acc=PS.acc||{}; if(!acc.loggedIn) go('dangnhap'); else if(!known()||!regHost()) go('noimay'); else KEY.play(); }
  KEY.play=async function(){
    if(busy) return; if(!(PS.acc&&PS.acc.loggedIn)){ go('dangnhap'); return; }
    busy=true; want=true; mine=true; redraw();
    try{ await N.autoRun(); }catch(e){}
    for(var i=0;i<8&&!live()&&N.running();i++) await wait(500);
    busy=false; if(!live()) want=false; redraw(); };

  /* ---- 2. signing in, the console, the TV ---- */
  DRAW.dangnhap=function(o){ o.innerHTML=top('','Bước 1 trong 3')+'<div class="n1-ask">Ai đang chơi đó?</div>'+ans(ART.who,'Là mình đây!','Chạm để đăng nhập PlayStation Network',{k:'login',wide:1,busy:o._b})
    +'<div class="n1-bx"><div class="n1-r">'+lab('<small>Đăng nhập ở đâu</small>Trên trang của Sony, mở ngay trong app')+'</div><div class="n1-r">'+lab('<small>Mật khẩu của bạn</small>App không đọc và không lưu')+'</div></div>'+noteErr()
    +'<button class="n1-ln" type="button" data-go="safari">Không đăng nhập được? Mở bằng '+BR+'</button><button class="n1-ln" type="button" data-k="demo">Xem thử, chưa cần máy chơi game</button>'; };
  function afterLogin(r){ if(!r||!r.ok) return false; stack=[]; N.refresh().then(function(){ go(known()&&regHost()?'home':'noimay'); }); return true; }
  KEY.login=function(){ var o=PG.dangnhap.firstChild; if(o._b) return; o._b=1; redraw(); N.login().then(function(){ o._b=0; if(PS.acc&&PS.acc.loggedIn) afterLogin({ok:true}); else redraw(); },function(){ o._b=0; redraw(); }); };
  DRAW.safari=function(o){ o.innerHTML=top('','Bước 1 trong 3')+'<div class="n1-ask">Còn cách nào khác không?</div>'+ans('','Có, bằng '+BR,'Đăng nhập xong thì dán địa chỉ về đây')
    +'<div class="n1-bx">'+stepRow(1,'Mở trang của Sony, đăng nhập','Chạm nút bên dưới, '+BR+' sẽ mở')+stepRow(2,'Chép địa chỉ trang cuối','Trang gần như trống. Chạm giữ thanh địa chỉ, chọn Sao chép')+stepRow(3,'Quay lại đây rồi dán','Chỉ dán địa chỉ, không dán mật khẩu')+'</div>'
    +'<button class="n1-bt" type="button" data-k="sfOpen">Mở trang Sony bằng '+BR+'</button><label class="n1-fl" for="nSf">Dán địa chỉ vào đây</label><input class="n1-fd" id="nSf" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="https://"><p class="n1-nt err" id="nSfE"></p><button class="n1-bt y" type="button" data-k="sfGo">Tiếp tục</button>'; };
  KEY.sfOpen=function(){ DPS().loginBrowser().then(function(r){ if(r&&r.ok) afterLogin(r); }); };
  KEY.sfGo=function(){ var u=$('nSf').value.trim(); if(!u) return; $('nSfE').textContent=''; DPS().loginCancel(); DPS().loginUrl(u).then(function(r){ if(!afterLogin(r)) $('nSfE').textContent=r&&r.err==='url'?'Địa chỉ chưa đúng: cần địa chỉ có chữ redirect?code=':'Chưa đăng nhập được. Mở lại trang Sony rồi làm lại nhé.'; }); };
  var FM={st:'',pick:null,err:''};
  DRAW.noimay=function(o){
    var L=(PS.hosts||[]).filter(function(h){ return h.state!=='offline'; }), h=FM.pick&&L.filter(function(x){ return x.id===FM.pick; })[0]||L.filter(function(x){ return !x.registered; })[0]||L[0];
    if(FM.st==='find'){ o.innerHTML=top('','Bước 2 trong 3')+'<div class="n1-ask">Máy chơi game đâu rồi?</div>'+ans(ART.box,'Đang tìm','Tìm trong Wi-Fi nhà bạn',{busy:1}); return; }
    if(!h){ o.innerHTML=top('','Bước 2 trong 3')+'<div class="n1-ask">Alo, có máy nào không?</div>'+ans(ART.boxx,'Chưa thấy máy!','Xem 3 chỗ này rồi tìm lại')
      +'<div class="n1-bx">'+stepRow(1,'Bật máy và bật Chơi từ xa','Trên máy: Cài đặt, Hệ thống, Chơi từ xa')+stepRow(2,'Chung một Wi-Fi','iPhone và máy cùng mạng nhà')+(IP?stepRow(3,'Cho phép Mạng cục bộ','Chưa cho phép thì app không thấy máy'):stepRow(3,'Tắt VPN','Đang bật VPN thì app không thấy máy'))+'</div>'+(IP?'<button class="n1-bt d" type="button" data-k="ios">Mở Cài đặt iPhone</button>':'')+'<button class="n1-bt y" type="button" data-k="find">Tìm lại</button><button class="n1-ln" type="button" data-k="ip">Tự nhập địa chỉ IP của máy</button>'; return; }
    o.innerHTML=top('','Bước 2 trong 3')+'<div class="n1-ask">Máy chơi game đâu rồi?</div>'+ans(ART.box,'Thấy rồi!',esc(h.name)+(h.state==='ready'?', đang bật':', đang nghỉ'))
      +(L.length>1?'<div class="n1-gt">Có '+L.length+' máy trong nhà</div><div class="n1-bx">'+L.map(function(x){ return '<button class="n1-r" type="button" role="radio" aria-checked="'+(x===h)+'" data-k="pick" data-i="'+esc(x.id)+'">'+lab(esc(x.name),(x.ps5?'PS5':'PS4')+(x.registered?', đã nối':''))+'<span class="n1-rd"></span></button>'; }).join('')+'</div>':'')
      +(h.registered?'<div class="n1-sp"></div><button class="n1-bt y" type="button" data-k="useit">Dùng máy này</button>'
      :'<label class="n1-fl" for="nPin" style="margin-top:40px">Nhập mã 8 số đang hiện trên TV</label><input class="n1-fd pin" id="nPin" inputmode="numeric" maxlength="9" autocomplete="off" placeholder="0000 0000"><p class="n1-nt">Chưa thấy mã? Trên máy chơi game mở Cài đặt, '+(h.ps5?'Hệ thống, Chơi từ xa, rồi chọn Liên kết thiết bị':'Cài đặt kết nối Chơi từ xa, rồi chọn Thêm thiết bị')+'. Để nguyên màn hình đó.</p>'
        +(FM.err?'<p class="n1-nt err" role="alert">'+esc(FM.err)+'</p>':'')+'<div class="n1-sp"></div><button class="n1-bt y" type="button" data-k="pair" data-i="'+esc(h.id)+'"'+(FM.st==='pair'?' disabled':'')+'>'+(FM.st==='pair'?'Đang nối...':'Nối máy này')+'</button>')
      +'<button class="n1-ln" type="button" data-k="find">Không phải máy này, tìm lại</button>';
    var p=$('nPin'); if(p){ p.value=FM.pin||''; p.addEventListener('input',function(){ var v=p.value.replace(/\D/g,'').slice(0,8); FM.pin=p.value=v.length>4?v.slice(0,4)+' '+v.slice(4):v; }); } };
  async function find(ip){ FM.st='find'; FM.err=''; FM.pick=null; draw('noimay'); try{ await N.find(ip); if(!(PS.hosts||[]).some(function(h){ return h.state!=='offline'; })&&!ip){ await wait(700); await N.find(); } }catch(e){} FM.st=''; if(cur==='noimay') draw('noimay'); }
  var _go=go; go=function(p,b){ _go(p,b); if(p==='noimay'&&!b) find(); if(p==='tv') tvIn(); }; window.hsN1.go=go;
  KEY.find=function(){ find(); }; KEY.pick=function(b){ FM.pick=b.dataset.i; draw('noimay'); };
  KEY.ios=function(){ try{ webkit.messageHandlers.hs.postMessage({cmd:'openSettings',id:'os'}); }catch(e){} };
  KEY.ip=function(){ sheet('Địa chỉ IP của máy','<p class="n1-nt" style="margin-top:0">Xem trên máy chơi game: Cài đặt, Mạng, Trạng thái kết nối.</p><input class="n1-fd" id="nIp" inputmode="decimal" placeholder="192.168.1.20"><button class="n1-bt y" type="button" data-s="ok">Tìm máy này</button>',function(k,b,c){ if(k!=='ok') return; var v=$('nIp').value.trim().replace(/,/g,'.'); if(!/^\d{1,3}(\.\d{1,3}){3}$/.test(v)) return; c(); find(v); }); };
  KEY.useit=function(){ stack=[]; go('home'); };
  KEY.pair=async function(b){ var h=(PS.hosts||[]).filter(function(x){ return x.id===b.dataset.i; })[0], pin=String(FM.pin||'').replace(/\D/g,''); if(!h) return; if(pin.length!==8){ FM.err='Mã có đủ 8 số.'; draw('noimay'); return; }
    FM.st='pair'; FM.err=''; draw('noimay'); PS.regLog=[]; var r=await DPS().regist(h,pin).catch(function(e){ return {ok:false,err:String(e)}; }); FM.st='';
    if(r&&r.ok){ PS.pairedAt=Date.now(); PS.n26=0; PS.pairFail=0; FM.pin=''; await N.find(); stack=[]; go(A.load('n1TvAsked',0)?'home':'tv'); }
    else { N.pairFail(h,r); FM.err=(psTxt()||{}).t||'Chưa nối được.'; draw('noimay'); } };
  /* the TV (30/12/2026, shop: "ở phần mục tivi android xem có làm gọn hơn dc k"): one card that says where things stand and is
     itself the thing to press, two rows under it; the engine's own steps stay for LG and Samsung, its options stay folded */
  var TF={st:'',list:[]};
  DRAW.tv=function(o){ if(o._ok){ tvDraw(); return; } o._ok=1; PG.tv.classList.add('n1-tv'); o.innerHTML=top('','')+'<div id="nTvA"></div><div id="nTvH"></div><div class="n1-sp"></div><div id="nTvZ"></div>';
    var t=$('hsTvSec'), m=$('knTvMore'); if(t) $('nTvH').appendChild(t); if(m) m.open=false; var bk=$('knTvBackup'), bs=bk&&bk.querySelector('summary'); if(bs) bs.textContent='Không cài được? Cách dự phòng'; if(IP) [].forEach.call(document.querySelectorAll('#hsTvRead option'),function(x){ x.textContent=x.textContent.replace(/điện thoại/gi,'iPhone'); }); tvDraw(); };
  function tvPick(){ var b=$('knTvBody'); return !b||!b.hidden; }
  function tvDraw(){ var o=$('nTvA'); if(!o) return; var k=S.tvType, pk=tvPick(), has=hasTv(), and=k==='android', nm=S.tvName||'TV của bạn', t='', bad=and&&has&&N.tvIp()&&S.tvOk===false, wait=and&&has&&N.tvIp()&&S.tvOk==null, eb=/\bbad\b/.test(($('hsTvState')||{}).className||''), et=($('hsTvStateT')||{}).textContent||'';
    var chips='<div class="n1-tk" role="radiogroup" aria-label="Loại TV">'+[['android','Android','Sony, TCL...'],['lg','LG','webOS'],['samsung','Samsung','Tizen']].map(function(x){ return '<button type="button" role="radio" data-k="tvty" data-v="'+x[0]+'" aria-checked="'+(pk&&k===x[0])+'"><b>'+x[1]+'</b><small>'+x[2]+'</small></button>'; }).join('')+'</div>';
    if(!pk) t='<div class="n1-ask">TV của bạn loại nào?</div>'+chips+'<div class="n1-bx" style="margin-top:12px"><button class="n1-r" type="button" data-k="tvwhat">'+lab('Không biết TV loại nào?')+'<span class="v">Xem</span></button></div>';
    else if(!and) t=chips+tvLan();
    else if(TF.st==='find') t=chips+'<div class="n1-ask">TV đâu rồi ta?</div>'+ans('','Đang tìm TV','Đợi vài giây',{busy:1});
    else if(TF.list.length) t=chips+'<div class="n1-ask">Thấy '+TF.list.length+' TV</div>'+grp('',TF.list.map(function(x){ return '<button class="n1-r" type="button" data-k="tvone" data-i="'+x[0]+'">'+lab(esc(x[1]))+'<span class="v">Nối</span></button>'; }).join(''));
    else if(has&&!bad&&!wait) t=chips+'<div class="n1-ask">Phụ đề lên TV chưa?</div>'+ans('','Đã nối rồi!',eb&&et?esc(et):N.tvIp()?esc(nm)+', cùng Wi-Fi':'Gửi qua internet bằng mã '+esc(N.tvCode()))+grp('','<button class="n1-r" type="button" data-k="tvtest">'+lab('Gửi thử một câu lên TV')+'<span class="v">Thử</span></button>'+tvMau()+'<button class="n1-r" type="button" data-k="tvfind">'+lab('Tìm TV khác')+'</button>');
    else t=chips+'<div class="n1-ask">'+(wait?'TV còn đó không?':bad?esc(nm)+' chưa trả lời':TF.st==='none'?'Chưa thấy TV nào':'TV bật chưa?')+'</div>'+(wait?ans('','Đang hỏi TV',esc(N.tvIp()),{busy:1}):ans('',bad||TF.st==='none'?'Tìm lại':'Tìm TV!',bad||TF.st==='none'?'Mở app Hóng Sub TV trên TV, bấm Bật phụ đề. TV và iPhone chung Wi-Fi':'Mở app Hóng Sub TV trên TV trước nhé',{k:'tvfind'}))
      +grp('','<button class="n1-r" type="button" data-tvguide="android">'+lab('TV chưa có app Hóng Sub TV')+'<span class="v">Cách cài</span></button><button class="n1-r" type="button" data-k="tvtype2">'+lab('Tìm không ra')+'<span class="v">Gõ IP hoặc mã</span></button>');
    if(pk&&P&&P.tv) t+=P.tv();
    if(pk&&and) t+='<div class="n1-bx" style="margin-top:12px"><button class="n1-r" type="button" data-k="tvquit">'+lab('TV hay tự thoát app')+'<span class="v">Cách sửa</span></button></div>';
    if(o._h!==t){ o._h=t; o.innerHTML=t; bind(o); }
    var z=has?'<button class="n1-bt y" type="button" data-k="tvok">Xong</button>':'<button class="n1-ln" type="button" data-k="tvno">Để sau, xem phụ đề trên iPhone</button>', Z=$('nTvZ'); if(Z._h!==z){ Z._h=z; Z.innerHTML=z; }
    PG.tv.dataset.ty=pk?k:''; PG.tv.dataset.has=has?1:0; }
  /* LG and Samsung (30/12/2026, shop: "làm cho cả webos và tizen luôn"): the same card; the installing steps have their own page, one at a time */
  function tvLan(){ var lg=S.tvType==='lg', nm=lg?'TV LG':'TV Samsung', code=N.tvCode(), has=code.length>=4, ok=/\bok\b/.test(($('hsTvState')||{}).className||''), et=($('hsTvStateT')||{}).textContent||'', op=lg?window.hsLgOpen:window.hsTzOpen, m=$(lg?'mpLgMsg':'mpTzMsg'), t='';
    if(ok) t='<div class="n1-ask">Phụ đề lên TV chưa?</div>'+ans('','Đã nối rồi!',nm+(/internet/.test(et)?', qua internet':', cùng Wi-Fi'));
    else if(TF.st==='open') t='<div class="n1-ask">TV ơi, dậy đi!</div>'+ans('','Đang mở trên TV','TV hỏi thì chọn Cho phép',{busy:1});
    else if(op) t='<div class="n1-ask">'+(has?nm+' chưa mở Hóng Sub':'TV bật chưa?')+'</div>'+ans('','Mở trên TV!','Bật TV trước, app tự mở Hóng Sub trên TV',{k:'tvopen'});
    else if(has) t='<div class="n1-ask">'+nm+' chưa trả lời</div>'+ans('','Mở app trên TV','Trên TV bấm Home, mở Hóng Sub. Mã trên TV phải là '+esc(code));
    else t='<div class="n1-ask">TV có app Hóng Sub chưa?</div>'+ans('','Có rồi, gõ mã','Mở app trên TV, mã 6 chữ hiện trên màn hình',{k:'tvcode'});
    if(!ok&&TF.st!=='open'&&TF.op&&m&&!m.hidden&&/\b(err|warn)\b/.test(m.className)) t+='<p class="n1-nt err" style="margin:30px 4px 0">'+esc(m.textContent)+'</p>';
    if(/bản cũ/.test(et)) t+='<p class="n1-nt err" style="margin:30px 4px 0">App trên TV là bản cũ. Cài lại một lần, sau đó TV tự cập nhật.</p>';
    t+=grp('',(ok?'<button class="n1-r" type="button" data-k="tvtest">'+lab('Gửi thử một câu lên TV')+'<span class="v">Thử</span></button>'+tvMau():'')
      +'<button class="n1-r" type="button" data-go="tvcai">'+lab(ok||op?'Cài lại app trên TV':'TV chưa có app')+'<span class="v">Cách cài</span></button>'
      +(has||op?'<button class="n1-r" type="button" data-k="tvcode">'+lab('Mã trên TV khác')+'<span class="v">'+(has?esc(code):'Gõ mã')+'</span></button>':'')
      +pick('hsTvHdmi','Cổng HDMI cắm máy PS'));
    return t; }
  KEY.tvopen=function(){ var f=S.tvType==='lg'?window.hsLgOpen:window.hsTzOpen; if(!f) return; TF.st='open'; TF.op=1; tvDraw(); var end=function(){ setTimeout(function(){ if(TF.st==='open'){ TF.st=''; tvDraw(); } },2500); }; try{ Promise.resolve(f()).then(end,end); }catch(e){ end(); } setTimeout(end,15000); };
  KEY.tvcode=function(){ sheet('Mã trên TV','<p class="n1-nt" style="margin-top:0">Trên TV bấm Home, mở app Hóng Sub. TV hiện mã 6 chữ, gõ vào đây.</p><input class="n1-fd" id="nTco" autocomplete="off" autocapitalize="characters" maxlength="8" placeholder="K7P2QX" aria-label="Mã trên TV"><button class="n1-bt y" type="button" data-s="ok">Nối TV</button>',function(k,b,c){ if(k!=='ok') return; var co=$('nTco').value.toUpperCase().replace(/[^A-Z0-9]/g,''); if(co.length<4){ toast('Mã trên TV có 6 chữ.',true); return; } c(); setVal('hsTv',co); $('hsTvTest').click(); toast('Đã gửi thử. Nhìn lên TV xem có chữ không.',false,4000); setTimeout(tvDraw,300); }); };
  /* the engine's own steps, one at a time */
  var CI={n:1,k:''};
  DRAW.tvcai=function(o){ var k=S.tvType==='samsung'?'samsung':'lg', nm=k==='lg'?'TV LG':'TV Samsung';
    if(!o._ok){ o._ok=1; PG.tvcai.classList.add('n1-tv'); o.innerHTML='<div id="nCiT"></div><div id="nCiB"></div><div class="n1-sp"></div><div id="nCiZ"></div>'; ['mpLgBox','mpTzBox'].forEach(function(i){ var x=$(i); if(!x) return; $('nCiB').appendChild(x); var w=document.createTreeWalker(x,4), y; while(IP&&(y=w.nextNode())) if(/điện thoại(?! Android)/i.test(y.nodeValue)) y.nodeValue=y.nodeValue.replace(/điện thoại( này)?(?! Android)/gi,function(a,n){ return 'iPhone'+(n||''); }); }); }
    if(CI.k!==k){ CI.k=k; CI.n=1; } PG.tvcai.dataset.ty=k;
    var det=$(k==='lg'?'mpLg':'mpTz'); if(!det) return; det.open=true; var li=[].filter.call(det.querySelectorAll('.kn-steps>li'),function(x){ return !x.hidden&&x.style.display!=='none'; }); if(CI.n>li.length) CI.n=li.length;
    li.forEach(function(x,i){ x.classList.toggle('n1-now2',i===CI.n-1); });
    var ok=/\bok\b/.test(($('hsTvState')||{}).className||''), h=top('Cài app lên '+nm,'Bước '+CI.n+' trong '+li.length), z=(CI.n<li.length?'<button class="n1-bt y" type="button" data-k="cin">Xong bước này</button>':ok?'<button class="n1-bt y" type="button" data-k="back">Đã nối rồi, xong!</button>':'')+(CI.n>1?'<button class="n1-ln" type="button" data-k="cip">Xem lại bước trước</button>':'');
    if($('nCiT')._h!==h){ $('nCiT')._h=h; $('nCiT').innerHTML=h; } if($('nCiZ')._h!==z){ $('nCiZ')._h=z; $('nCiZ').innerHTML=z; } };
  KEY.cin=function(){ CI.n++; DRAW.tvcai(PG.tvcai.firstChild); PG.tvcai.scrollTop=0; }; KEY.cip=function(){ CI.n--; DRAW.tvcai(PG.tvcai.firstChild); PG.tvcai.scrollTop=0; };
  setInterval(function(){ if(cur==='tv'){ var a=document.activeElement; if(!(a&&a.tagName==='SELECT'&&$('nTvA')&&$('nTvA').contains(a))) tvDraw(); } else if(cur==='tvcai') DRAW.tvcai(PG.tvcai.firstChild); },700);
  KEY.tvty=function(b){ TF.st=''; TF.op=0; TF.list=[]; var x=document.querySelector('#hsTvType [data-k='+b.dataset.v+']'); if(x) x.click(); tvDraw(); PG.tv.scrollTop=0; };
  KEY.tvfind=function(){ var f=$('hsTvFind'), L=$('hsTvList'); if(!f) return; TF.st='find'; TF.list=[]; tvDraw(); L.innerHTML=''; var was=N.tvIp(), t0=Date.now(); f.click();
    var iv=setInterval(function(){ if(f.disabled&&Date.now()-t0<9000) return; clearInterval(iv); TF.list=[].map.call(L.querySelectorAll('[data-i]'),function(x){ return [x.dataset.i,x.textContent]; }); TF.st=TF.list.length||S.tvOk&&N.tvIp()?'':'none'; tvDraw(); },200); };
  KEY.tvone=function(b){ var x=document.querySelector('#hsTvList [data-i="'+b.dataset.i+'"]'); TF.list=[]; TF.st=''; if(x) x.click(); tvDraw(); };
  /* 31/12/2026, from the release of that day: the colour of the patch, set once for each TV */
  function tvMau(){ return $('hsTvWzO')?'<button class="n1-r" type="button" data-k="tvmau">'+lab('Chỉnh màu cho TV này')+'<span class="v">1 phút</span></button>':''; }
  KEY.tvmau=function(){ $('hsTvWzO').click(); };
  KEY.tvtest=function(){ $('hsTvTest').click(); toast('Đã gửi. Nhìn lên TV xem có chữ không.',false,4000); };
  KEY.tvwhat=function(){ sheet('TV của bạn loại nào?','<p class="n1-nt" style="margin-top:0">Nhìn logo trên TV hoặc trên remote.</p><ol class="n1-ol"><li>Chữ <b>SAMSUNG</b>: chọn Samsung.</li><li>Chữ <b>LG</b>: chọn LG.</li><li>Sony, TCL, Xiaomi, Casper hay hãng khác, màn hình chính có <b>Google TV</b>, <b>Android TV</b> hoặc <b>Google Play</b>: chọn Android.</li></ol>'); };
  KEY.tvquit=function(){ sheet('TV hay tự thoát app','<p class="n1-nt" style="margin-top:0">Thường do PS5 giành TV qua HDMI-CEC. Tắt trên PS5:</p><ol class="n1-ol"><li>Vào <b>Cài đặt</b>, <b>Hệ thống</b>, <b>HDMI</b>.</li><li>Tắt <b>Bật liên kết thiết bị HDMI</b>.</li></ol>'); };
  KEY.tvtype2=function(){ sheet('Nối bằng số trên TV','<p class="n1-nt" style="margin-top:0">Mở app Hóng Sub TV trên TV, màn hình có hai dòng này. Gõ một trong hai là được.</p><label class="n1-gt" for="nTip">IP mạng của TV</label><input class="n1-fd" id="nTip" inputmode="decimal" autocomplete="off" placeholder="192.168.1.50"><label class="n1-gt" for="nTco">Mã TV của bạn</label><input class="n1-fd" id="nTco" autocomplete="off" autocapitalize="characters" maxlength="8" placeholder="K7P2QX"><p class="n1-nt">Mã TV dùng được cả khi TV khác Wi-Fi.</p><button class="n1-bt y" type="button" data-s="ok">Nối TV</button>',function(k,b,c){ if(k!=='ok') return; var ip=$('nTip').value.trim().replace(/,/g,'.'), co=$('nTco').value.toUpperCase().replace(/[^A-Z0-9]/g,'');
      if(/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)){ c(); toast(''); TF.st=''; setVal('hsTvIp',ip); $('hsTvIpGo').click(); }
      else if(co.length>=4){ c(); toast(''); TF.st=''; setVal('hsTv',co); $('hsTvTest').click(); toast('Đã gửi thử. Nhìn lên TV xem có chữ không.',false,4000); }
      else { toast('Gõ IP dạng 192.168.1.50 hoặc mã TV 6 chữ.',true); return; } setTimeout(tvDraw,300); }); };
  /* "Cách tải app lên TV": its box belonged to the old pages and never showed here */
  document.addEventListener('click',function(e){ var b=e.target.closest&&e.target.closest('[data-tvguide]'); if(!b) return; e.stopPropagation(); e.preventDefault();
    sheet('Tải app lên TV','<p class="n1-nt" style="margin-top:0">Dành cho TV, box chạy Android TV hoặc Google TV.</p><ol class="n1-ol"><li>Mở <b>kho ứng dụng</b> trên TV, tìm và cài app <b>Downloader</b> của AFTVnews.</li><li>Mở Downloader, gõ số <b>3982893</b> rồi bấm <b>Go</b>.</li><li>Tải xong bấm <b>Cài đặt</b>. TV hỏi thì bật <b>Cho phép cài app từ Downloader</b> rồi bấm lại.</li><li>Mở app <b>Hóng Sub TV</b>, bấm <b>Cho phép hiện trên app khác</b>, rồi <b>Bật phụ đề</b>.</li><li>Quay lại đây bấm <b>Tìm TV</b>.</li></ol>'); },true);
  function tvIn(){ A.save('n1TvAsked',1); }
  KEY.tvok=function(){ if(hasTv()){ WH=''; setWhere('tv'); stack=[]; go('home'); } else toast('Chưa nối TV nào.',true); };
  KEY.tvno=function(){ setWhere('ip'); stack=[]; go('home'); };
  /* the console asks for its own passcode */
  setInterval(function(){ if(PS.pinWait&&!$('n1Pass')){ var c=sheet('Máy có mã khóa','<p class="n1-nt" style="margin-top:0">Nhập mã khóa 4 số của người dùng trên máy chơi game.</p><input class="n1-fd pin" id="n1Pass" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="0000"><button class="n1-bt y" type="button" data-s="ok">Mở khóa</button>',function(k,b,cl){ if(k!=='ok') return; var v=$('n1Pass').value.replace(/\D/g,''); if(v.length<4) return; PS.pinWait=false; PS.t0=Date.now(); DPS().input('p '+v); cl(); }); } },700);

  /* ---- 3. the play screen ---- */
  var bar=document.createElement('div'); bar.className='n1-bar'; bar.innerHTML='<div class="a"><button type="button" data-p="out" aria-label="Trở về">'+ART.back+'</button><button type="button" class="tx" data-p="stop">Dừng dịch</button></div><div class="b"><button type="button" data-p="spk" aria-label="Đọc to">'+ART.spk+'</button><button type="button" data-p="menu" aria-label="Dịch menu">'+ART.menu+'</button><button type="button" data-p="aa" aria-label="Cỡ chữ">'+ART.aa+'</button><button type="button" data-p="reg" aria-label="Vùng dịch">'+ART.reg+'</button><button type="button" data-p="pad" aria-label="Tay cầm ảo">'+ART.gp+'</button><button type="button" data-p="set" aria-label="Cài đặt">'+ART.set+'</button></div>';
  stage.appendChild(bar);
  var xk=document.createElement('button'); xk.type='button'; xk.className='n1-keys'; xk.setAttribute('aria-label','Ẩn tay cầm ảo'); xk.textContent='✕'; stage.appendChild(xk);
  xk.addEventListener('click',function(e){ e.stopPropagation(); padOn(false); wake(); });
  function padUp(){ return !!N.vp().on; }
  function padOn(on){ if(padUp()!==on) $('hsPsVpad').click(); [['cre','M12 4v5M6 7l3 4M18 7l-3 4M5 17h14'],['opt','M5 8h14M5 12h14M5 16h14']].forEach(function(x){ var e=document.querySelector('#hsVpad [data-k='+x[0]+']'); if(e&&!e.firstElementChild) e.innerHTML='<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="pointer-events:none"><path d="'+x[1]+'"/></svg>'; }); sync(); }
  var hideT=0; function full(){ return H.classList.contains('hs-pfs'); }
  function wake(ms){ if(!full()||padUp()){ sleep(); return; } bar.classList.add('on'); H.classList.add('n1-rg'); N.showRegion(); clearTimeout(hideT); hideT=setTimeout(sleep,ms||3500); }
  function sleep(){ clearTimeout(hideT); bar.classList.remove('on'); H.classList.remove('n1-rg'); }
  /* the first touch only brings the bar and the frame back; while they show, every touch keeps them */
  stage.addEventListener('pointerdown',function(e){ if(!full()||H.classList.contains('n1-ed')) return; if(e.target.closest('#hsVpad,.n1-keys')) return; var was=bar.classList.contains('on'); wake(); if(!was){ e.stopPropagation(); e.preventDefault(); swallow=Date.now(); } },true);
  var swallow=0; stage.addEventListener('click',function(e){ if(!full()) return; if(Date.now()-swallow<500){ e.stopPropagation(); e.preventDefault(); return; } if(e.target.closest('.n1-bar button')) return; if(e.target===stage||e.target.closest('canvas,video,.hs-ov')) e.stopPropagation(); },true);
  stage.addEventListener('dblclick',function(e){ e.stopPropagation(); },true);
  document.addEventListener('pointermove',function(){ if(bar.classList.contains('on')&&document.querySelector('.hs-region.drag')) wake(); },true);
  new MutationObserver(function(){ var f=full(); if(f!==wasFull){ wasFull=f; if(f) setTimeout(function(){ wake(5000); },450); else sleep(); setTimeout(function(){ window.dispatchEvent(new Event('resize')); },450); } }).observe(H,{attributes:true,attributeFilter:['class']}); var wasFull=false;
  function act(k){
    if(P&&P.act(k)) return;
    if(k==='out'){ window.hsFullOff(); }
    else if(k==='stop') stop();
    else if(k==='spk') spkSheet();
    else if(k==='aa') sizeSheet();
    else if(k==='reg') edit(true);
    else if(k==='menu'){ if(!S.running){ toast('Bấm Bắt đầu dịch trước, mở menu trong game rồi bấm lại.',false,4000); return; } var mb=$('hsMenuBtn'); if(mb.disabled) mb.disabled=false; mb.click(); setTimeout(sync,120); }
    else if(k==='mute'){ var gm=!A.load('gameMute',false); N.mute(gm); sync(); toast(gm?'Đã tắt tiếng game trên máy này. Giọng đọc vẫn nghe bình thường.':'Đã bật lại tiếng game trên máy này.',false,2500); }
    else if(k==='badp'){ var pq=preQ; if(!pq) return; window.hsBadLine={en:String(pq.en||''),vi:String(pq.vi||'')}; $('hsBadBtn').click(); window.hsBadLine=null; }
    else if(k==='bad'){ var bv=$('nVi').textContent.trim(), be=$('nEn').hidden?'':$('nEn').textContent.trim();   /* the line in the yellow bubble, also once the game has taken it away */
      if(!bv||bv==='Phụ đề Việt sẽ hiện ở đây'){ toast('Chưa có câu nào để báo.',false,3500); return; } window.hsBadLine={en:be,vi:bv}; $('hsBadBtn').click(); window.hsBadLine=null; }
    else if(k==='sets') go('set');
    else if(k==='pad') padOn(!padUp());
    else if(k==='off'){ var d=$('hsDarkBtn'); if(d) d.click(); if(IP) A.save('tipOff',{no:1}); }
    else if(k==='set'){ window.hsFullOff(); go('set'); } }
  bar.addEventListener('click',function(e){ var b=e.target.closest('[data-p]'); if(!b) return; e.stopPropagation(); wake(); act(b.dataset.p); });
  $('nHide').addEventListener('click',function(){ padOn(false); });
  $('nZoom').addEventListener('click',function(){ $('hsStFs').click(); });
  $('nTl').addEventListener('click',function(e){ var b=e.target.closest('[data-p]'); if(b) act(b.dataset.p); });
  $('nStop').addEventListener('click',function(){ stop(); });
  function stop(){ mine=false; want=false; lost=false; window.hsFullOff(); if(S.running) A.stop(); if(PS.host) $('hsPsEnd').click(); else if(S.demo){ S.demo.stop(); N.noStream(); } else if(!IP&&window.HSPhone&&HSPhone.stopCapture) HSPhone.stopCapture(); if(demoR){ S.region=demoR; A.save('region',demoR); demoR=null; } S.offlineDemo=false; stack=[]; setTimeout(function(){ go('home'); },80); }
  /* 31/12/2026 (shop: "thêm"; report 4748: a customer left the app four times in five minutes of play, the translation stopped each time and iOS ended the page): back from another app or a locked phone in a game, the iPhone says what goes on
     translating: Tắt màn. Three times at most, ten minutes apart, never again once that button has been used; not over the full screen or the gamepad (there the phone is what they play on) */
  var TIP={at:0,run:false}; function tipOff(){ var o=$('n1Tip'); if(o) o.remove(); clearTimeout(TIP.t); }
  function tip(){ var q=A.load('tipOff',0)||{}; if(!IP||q.no||q.n>=3||Date.now()-(q.t||0)<600000||S.demo||!live()||cur!=='home'||padUp()||document.hidden||document.documentElement.classList.contains('hs-pfs')||!$('hsDarkBtn')||$('n1Tip')) return;
    A.save('tipOff',{n:(q.n||0)+1,t:Date.now()}); var o=document.createElement('div'); o.id='n1Tip'; o.className='n1-toast n1-tip'; o.setAttribute('role','status'); o.innerHTML='<p>Thoát app là ngừng dịch. Muốn tắt màn hình mà vẫn dịch, bấm Tắt màn.</p><div><button type="button" class="y" data-p="off">Tắt màn</button><button type="button" data-p="ok">Đã hiểu</button></div>';
    o.addEventListener('click',function(e){ var b=e.target.closest('button'); if(!b) return; tipOff(); if(b.dataset.p==='off') act('off'); }); document.body.appendChild(o); TIP.t=setTimeout(tipOff,15000); }
  document.addEventListener('visibilitychange',function(){ if(document.hidden){ TIP.at=Date.now(); TIP.run=!!S.running&&!!PS.host; tipOff(); } else if(TIP.run&&Date.now()-TIP.at>5000){ TIP.run=false; setTimeout(tip,1200); } });
  function pill(c,t){ var p=$('nPill'); p.className='n1-pill '+c; p.lastChild.textContent=t; }
  function sync(){
    $('nGame').textContent=S.demo?(S.offlineDemo?'Xem thử câu mẫu':'Xem thử'):game()||'Đang chơi';
    var tv=where()==='tv'&&hasTv(); if(!S.running) pill('','Chưa dịch'); else if(tv) pill(N.tvOn()?'ok':'',N.tvOn()?'Trên TV':'Đang tìm TV'); else pill('ok','Đang dịch');
    /* 31/12/2026 (shop): "Dịch menu" and "Cài đặt" are in Cài đặt, one tap away in the bar below: not here again */
    var tl=$('nTl'), L=[['spk',ART.spk,'Đọc to',$('hsSpeak').checked],['aa',ART.aa,'Cỡ chữ'],['reg',ART.reg,'Vùng']]; L.push(['off',ART.off,'Tắt màn']); if(!S.demo) L.push(['pad',ART.gp,'Tay cầm',padUp()]); /* 01/01/2027 (shop: "thay cái báo sai bằng tắt tiếng game (trên thiết bị dịch) của app đt, cờ báo sai thì nên gắn các câu dịch bên trên để dễ báo"): only where the game's sound plays in this app (Remote Play) */ if(PS.host&&!S.demo) L.push(['mute',ART.mute,'Tắt tiếng game',!!A.load('gameMute',false)]); if(P) L=P.tools(L);
    var h=L.map(function(x){ return '<button type="button" data-p="'+x[0]+'"'+(x.length>3?' aria-pressed="'+!!x[3]+'"':'')+'>'+x[1]+x[2]+(P&&P.tab&&(x[0]==='spk'&&P.voice()||x[0]==='hint'&&P.locks())?P.badge:'')+'</button>'; }).join(''); if(tl._h!==h){ tl._h=h; tl.innerHTML=h; tl.style.gridTemplateColumns='repeat(12,minmax(0,1fr))'; var n=L.length, up=n>4?Math.ceil(n/2):n; [].forEach.call(tl.children,function(x,i){ x.style.gridColumn='span '+12/(i<up?up:n-up); }); }
    $('nStop').textContent=S.running?'Dừng dịch':'Bắt đầu dịch'; $('nStop').classList.toggle('y',!S.running);
    nav.classList.toggle('live',live()); bar.querySelector('[data-p=spk]').setAttribute('aria-pressed',$('hsSpeak').checked); bar.querySelector('[data-p=pad]').hidden=!!S.demo; bar.querySelector('[data-p=stop]').textContent=S.running?'Dừng dịch':'Bắt đầu dịch';
    stage.classList.toggle('n1-vp',padUp()); }
  $('nStop').addEventListener('click',function(e){ },true);
  var _stop=stop; stop=function(){ if(!S.running&&live()){ A.start(); setTimeout(sync,200); return; } _stop(); };
  /* the lines: the English in the white bubble, the Vietnamese in the yellow one, the line before above them */
  var preQ=null; $('nBad').addEventListener('click',function(){ act('bad'); }); $('nPre').addEventListener('click',function(e){ if(e.target.closest('[data-p=badp]')) act('badp'); });
  function vnow(){ var v=$('hsVi'); return !v.classList.contains('placeholder')&&v.textContent.trim(); }
  function line(){ var v=$('hsVi'), ph=v.classList.contains('placeholder'), t=ph?'':v.textContent.trim(), en=$('hsEn').textContent.trim();
    if(t){ $('nVi').innerHTML=v.innerHTML; if(en) $('nEn').textContent=en; $('nEn').hidden=!en; $('nBad').hidden=false; var p=(S.hist||[])[1]; preQ=p&&p.vi?{en:p.en,vi:p.vi}:null; $('nPre').innerHTML=preQ?'<span><small lang="en">'+esc(p.en)+'</small><div>'+esc(p.vi)+'</div></span><button type="button" class="n1-fl" data-p="badp" aria-label="Báo câu trước dịch sai">'+ART.flag+'Báo sai</button>':''; $('nPre').hidden=false; if(play.scrollHeight>play.clientHeight+2) $('nPre').hidden=true; }   /* a long line: the one before it gives its place, the button below stays on the screen */
    else if(!$('nVi').textContent){ $('nEn').textContent='Đang chờ câu thoại'; $('nVi').textContent='Phụ đề Việt sẽ hiện ở đây'; $('nPre').hidden=true; $('nBad').hidden=true; } }
  new MutationObserver(line).observe($('hsVi'),{childList:true,subtree:true,characterData:true}); line();
  /* the picture comes and goes */
  var wasLive=false; function tick(){
    var l=live(); if(l!==wasLive){ wasLive=l; if(l){ lost=false; $('nVi').textContent=''; line(); stack=[]; go('home'); } else { sleep(); if(mine&&!PS.retrying&&want){ lost=true; } if(cur==='home') go('home'); } }
    if(l&&want&&!S.running&&(S.demo||PS.frames>0)){ want=false; A.start(); want=true; }
    if(l&&S.running) mine=true;
    if(l) sync(); else if(cur==='home'&&!H.classList.contains('n1-ed')){ var sg=[busy,lost,known(),(regHost()||{}).state,game(),where(),$('hsSpeak').checked,(psTxt()||{}).t,(me()||{}).ck,(me()||{}).av,(me()||{}).pic].join('|'); if(sg!==tick.s){ tick.s=sg; redraw(); } } }
  setInterval(tick,400);

  /* the first screen sees the console come up or go to rest by itself: only "who is there" is asked, on the home network */
  var asking=false; setInterval(function(){ var h=regHost(); if(asking||cur!=='home'||busy||live()||PS.host||N.running()||!h||h.state==='ready'||document.hidden) return; asking=true;
    DPS().discover(h.addr||null).then(function(L){ if(busy||live()||PS.host) return; var x=(L||[]).filter(function(y){ return y.id===h.id; })[0]; if(x&&x.state!==h.state){ h.state=x.state; if(x.state==='ready') $('hsPsMsg').hidden=true; } }).catch(function(){}).then(function(){ asking=false; }); },5000);

  /* ---- sheets ---- */
  function sheet(t,h,f,clear){ var o=document.createElement('div'); o.className='n1-sheet'+(clear?' clear':''); o.setAttribute('role','dialog'); o.setAttribute('aria-modal','true'); o.innerHTML='<div class="bd"><h2><span>'+t+'</span><button type="button" data-s="x">Xong</button></h2>'+h+'</div>'; document.body.appendChild(o);
    var c=function(){ o.remove(); }; o.addEventListener('click',function(e){ if(e.target===o) return c(); var b=e.target.closest('[data-s],[data-st]'); if(!b) return; if(b.dataset.s==='x') return c(); if(b.dataset.st) return step(b.dataset.st,+b.dataset.d); f&&f(b.dataset.s,b,c); }); return c; }
  /* read aloud: off, on the iPhone, on the TV, or both */
  function spkNow(){ return !$('hsSpeak').checked?'off':N.where(); }
  function spkRows(d){ var w=spkNow(), tv=hasTv(), net=S.tvType!=='android'; return [['off','Tắt đọc',''],['pc','Trên iPhone','Giọng tiếng Việt có sẵn của iPhone'],['tv','Trên TV',tv?(net?'TV không có giọng Việt thì lấy giọng Google':'Giọng có sẵn của TV'):'Nối TV trước'],['both','Cả iPhone và TV','']].map(function(x){ return '<button class="n1-r" type="button" role="radio" aria-checked="'+(w===x[0])+'" '+d+'="spkw" data-w="'+x[0]+'">'+lab(x[1],x[2])+'<span class="n1-rd"></span></button>'; }).join(''); }
  function spkSet(w){ if(w!=='off'&&w!=='pc'){ if(!hasTv()){ toast('Chưa nối TV. Vào Cài đặt, TV để nối trước.',true,4000); return; } }
    if(w==='off') A.setSpeak(false); else { N.where(w); if(!$('hsSpeak').checked) A.setSpeak(true); if(w!=='pc') N.tvHear(); } sync(); redraw(); }
  function spkSheet(){ sheet('Đọc to phụ đề',grp('',spkRows('data-s')).replace('n1-bx','n1-bx n1-bs')+grp('',stR('rate','Tốc độ đọc')+(hasTv()?stR('tvv','Âm lượng trên TV'):'')).replace('n1-bx','n1-bx n1-bs'),function(k,b){ if(k!=='spkw') return; spkSet(b.dataset.w); var w=spkNow(); [].forEach.call(b.parentNode.children,function(x){ x.setAttribute('aria-checked',x.dataset.w===w); }); }); }
  KEY.spkw=function(b){ spkSet(b.dataset.w); };
  function sizeSheet(){ sheet('Cỡ chữ',grp('',stR('size','Cỡ chữ','28 là bằng chữ trong game')+(N.subStyle()==='above'?stR('bg','Độ đậm nền'):'')).replace('n1-bx','n1-bx" style="background:#30343D;margin:0'),null,true); }
  function fontSheet(){ var F=A.fonts, c=$('dkFont').value; sheet('Kiểu chữ',Object.keys(F).map(function(k){ return '<button class="n1-ft" type="button" role="radio" aria-checked="'+(k===c)+'" data-s="f" data-f="'+k+'" style="font-family:'+esc(String(F[k].css).replace(/"/g,"'"))+'">'+esc(F[k].n.replace(/\s*\(.*\)$/,''))+'</button>'; }).join(''),function(k,b){ setVal('dkFont',b.dataset.f); [].forEach.call(b.parentNode.querySelectorAll('.n1-ft'),function(x){ x.setAttribute('aria-checked',x===b); }); redraw(); },true); Object.keys(F).forEach(function(k){ A.fontLoad(k); }); }

  /* ---- 4. the areas, on the picture ---- */
  var ed=document.createElement('div'); ed.id='n1Ed'; ed.innerHTML='<div class="hint">Kéo khung vào chỗ có chữ, kéo chấm tròn ở góc để đổi cỡ</div><div class="pn"></div>'; R.appendChild(ed); var sel=null;
  var KD=[['quest','Nhiệm vụ'],['item','Vật phẩm'],['map','Bản đồ'],['menu','Menu'],['other','Khác']], KC={quest:'#8FE3B0',item:'#FFB4E0',map:'#9CD3FF',menu:'#C9B8FF',other:'#FFD0A0'};
  function kname(z){ return (KD.filter(function(k){ return k[0]===z.kind; })[0]||KD[4])[1]; }
  function edDraw(){ var p=ed.querySelector('.pn'), z=sel&&S.zones.indexOf(sel)>=0?sel:null; sel=z;
    p.innerHTML='<button class="n1-bt d" type="button" data-e="add"'+(S.zones.length>=8?' disabled':'')+'>'+(S.zones.length>=8?'Đã đủ 8 vùng':'+ Thêm vùng')+'</button>'
      +(z?'<div class="n1-gt">Vùng này là chữ gì?</div><div class="kd">'+KD.map(function(k){ return '<button type="button" data-e="kind" data-i="'+k[0]+'" aria-pressed="'+(z.kind===k[0])+'">'+k[1]+'</button>'; }).join('')+'<button type="button" class="del" data-e="del">Xóa vùng</button></div>':'<div class="n1-gt">'+(S.zones.length?'Chạm vào một vùng để chỉnh vùng đó':'Khung vàng là chỗ app đọc phụ đề')+'</div>')
      +'<div class="n1-sp"></div><button class="n1-ln" type="button" data-e="one">Chỉnh từng vùng</button><button class="n1-bt y" type="button" data-e="ok">Xong</button>'; edMark(); }
  function edMark(){ S.zones.forEach(function(z){ if(!z.el) return; z.el.classList.toggle('sel',z===sel); z.el.style.setProperty('--zc',KC[z.kind]||KC.other); z.el.style.setProperty('border-color',KC[z.kind]||KC.other,'important'); var s=z.el.querySelector('.hd span'); if(s) s.textContent=kname(z); var r=z.el.querySelector('.rs'); if(r) r.style.setProperty('background',KC[z.kind]||KC.other,'important'); }); }
  function edPlace(){ if(!H.classList.contains('n1-ed')) return; var W=innerWidth,h=innerHeight,cs=getComputedStyle(R),land=W>h,p=ed.querySelector('.pn'),t=ed.querySelector('.hint'),x,y,w,q, sl=N.safe();
    if(land){ var l=Math.max(20,sl.l), r=Math.max(16,sl.r), pw=200; w=W-l-r-pw-16; q=Math.min(h-14-46,w*9/16); w=Math.min(w,q*16/9); x=l; y=14; p.style.cssText='left:'+(x+w+16)+'px;right:'+r+'px;top:14px;bottom:'+Math.max(12,sl.b)+'px'; t.style.cssText='left:'+x+'px;width:'+w+'px;top:'+(y+q+10)+'px'; }
    else { x=10; w=W-20; q=w*9/16; y=Math.max(56,sl.t+20); if(W>700) y=Math.max(y,70); t.style.cssText='left:16px;right:16px;top:'+(y+q+30)+'px'; p.style.cssText='left:16px;right:16px;max-width:480px;margin:0 auto;top:'+(y+q+84)+'px;bottom:'+Math.max(14,sl.b)+'px'; }
    stage.style.setProperty('left',x+'px','important'); stage.style.setProperty('top',y+'px','important'); stage.style.setProperty('width',w+'px','important'); stage.style.setProperty('height',q+'px','important'); stage.style.setProperty('right','auto','important'); stage.style.setProperty('bottom','auto','important'); N.showRegion(); edMark(); }
  function edit(on){ if(on&&!live()){ toast('Bấm Chơi luôn (hoặc Xem thử) để có hình game, rồi kéo vùng trên hình.',false,5000); return; }
    if(on){ edFull=full(); if(edFull) H.classList.remove('hs-pfs'); sleep(); H.classList.add('n1-ed'); sel=S.zones[0]||null; edDraw(); edPlace(); setTimeout(edPlace,300); }
    else { H.classList.remove('n1-ed'); ['left','top','width','height','right','bottom'].forEach(function(k){ stage.style.removeProperty(k); }); if(edFull) H.classList.add('hs-pfs'); S.zones.forEach(function(z){ if(z.el) z.el.style.removeProperty('border-color'); }); N.zSave(); setTimeout(function(){ window.dispatchEvent(new Event('resize')); },60); } }
  var edFull=false; window.addEventListener('resize',function(){ setTimeout(edPlace,30); });
  stage.addEventListener('pointerdown',function(e){ if(!H.classList.contains('n1-ed')) return; var el=e.target.closest('.hs-zone'); var z=el&&S.zones.filter(function(x){ return x.el===el; })[0]||null; if(z!==sel){ sel=z; edDraw(); } },true);
  ed.addEventListener('click',function(e){ var b=e.target.closest('[data-e]'); if(!b) return; var k=b.dataset.e;
    if(k==='ok') edit(false); else if(k==='one'){ edit(false); if(full()) window.hsFullOff(); go('vung'); }
    else if(k==='kind'&&sel){ sel.kind=b.dataset.i; sel.name=''; sel.lastText=''; sel.doneMask=null; N.zSave(); N.zPush(); edDraw(); }
    else if(k==='del'&&sel){ N.zDelete(sel); sel=S.zones[S.zones.length-1]||null; edDraw(); }
    else if(k==='add'){ sel=N.zAdd(); edDraw(); edPlace(); } });

  /* ---- 5. the library ---- */
  var kq=''; function norm(s){ return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim(); }
  function cover(e){ var c=N.colors(e), u=N.cover(e); return '<span class="n1-cv" style="background:linear-gradient(135deg,'+c[0]+','+c[1]+')"><span>'+esc(N.word(e))+'</span>'+(u?'<img alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="'+esc(u)+'">':'')+'</span>'; }
  /* a picture shows once it has loaded; one that fails goes, the coloured card with the game's name stays */
  R.addEventListener('load',function(e){ if(e.target.matches&&e.target.matches('.n1-cv img')) e.target.classList.add('ok'); },true);
  R.addEventListener('error',function(e){ if(e.target.matches&&e.target.matches('.n1-cv img')) e.target.remove(); },true);
  var KH={f:'all',g:'all',n:30,m:12};
  /* is there a ready translation of this game in the library */
  function inKho(n){ var k=norm(N.official(n)); try{ return N.games().some(function(e){ return norm(e.n)===k; }); }catch(e){ return false; } }
  function srow(e){ return '<button class="n1-gm" type="button" data-k="game" data-n="'+esc(e.n)+'">'+cover(e)+'<span><b>'+esc(e.n)+'</b><small>'+(e.p===3?'PS4, PS5':e.p===2?'PS5':'PS4')+'</small></span></button>'; }
  function gcard(e,i){ var hot=KH.hot?KH.hot.indexOf(e.n):-1, lk=P?P.tag(e.n):'', on=game()&&norm(N.official(game()))===norm(e.n);
    return '<button class="n1-gc" type="button" data-k="game" data-n="'+esc(e.n)+'"'+(on?' aria-current="true"':'')+'>'+cover(e)+lk+(hot>=0&&hot<3?'<em class="r">Top '+(hot+1)+'</em>':'')+'<b>'+esc(e.n)+'</b></button>'; }
  DRAW.kho=function(o){ var c=game(), L=[]; try{ L=N.games(); }catch(e){} KH.hot=N.hot(L); var mineE=c&&L.filter(function(e){ return norm(e.n)===norm(N.official(c)); })[0];
    if(!o._ok){ o._ok=1; o.innerHTML='<div class="n1-top"><h1 style="margin:0 4px">Kho game</h1><span class="n1-cnt" id="nKc"></span></div><div class="n1-se">'+ART.find+'<input class="n1-fd" id="nQ" type="search" enterkeyhint="search" autocomplete="off" placeholder="Tìm game bạn đang chơi" aria-label="Tìm game bạn đang chơi"></div><div class="n1-ch" id="nKf"></div><div id="nKh"></div>'; $('nQ').addEventListener('input',function(){ kq=this.value; KH.n=30; KH.m=12; KH.draw(); }); }
    var FL=[['all','Tất cả']].concat(P&&P.locks()?P.filters:(KH.hot.length>=3?[['pop','Chơi nhiều']]:[]),[['az','A-Z']]), kinds=N.kinds().filter(function(k){ return L.some(function(e){ return N.kind(e)===k[0]; }); });
    $('nKf').innerHTML=FL.map(function(x){ return '<button type="button" data-k="kf" data-f="'+x[0]+'" aria-pressed="'+(KH.f===x[0])+'">'+x[1]+'</button>'; }).join('')+'<label class="n1-chs'+(KH.g!=='all'?' on':'')+'"><select id="nKg" aria-label="Thể loại"><option value="all">Thể loại</option>'+kinds.map(function(k){ return '<option value="'+k[0]+'"'+(KH.g===k[0]?' selected':'')+'>'+k[1]+'</option>'; }).join('')+'</select></label>';
    $('nKg').addEventListener('change',function(){ KH.g=this.value; KH.n=30; draw('kho'); }); $('nKc').textContent=L.length+' game';
    khoL();
    function khoL(){ var q=norm(kq), l=L.filter(function(e){ return (!q||norm(e.n+' '+(e.p&&e.p.aka||[]).join(' ')).indexOf(q)>=0||norm(e.n).split(' ').map(function(w){ return /^\d/.test(w)?w:w[0]; }).join('').indexOf(q.replace(/ /g,''))===0)&&(KH.g==='all'||N.kind(e)===KH.g)&&(KH.f!=='pop'||KH.hot.indexOf(e.n)>=0)&&(!P||P.keep(KH.f,e.n)); }), t='';
      if(KH.f==='az') l=l.slice().sort(function(x,y){ return x.n.localeCompare(y.n,'vi'); }); else l=l.map(function(e,i){ var h=KH.hot.indexOf(e.n); return [h<0?1000+i:h,e]; }).sort(function(x,y){ return x[0]-y[0]; }).map(function(x){ return x[1]; });
      if(!q&&c) t+='<div class="n1-now">'+(mineE?cover(mineE):'<span class="n1-cv"><span>?</span></span>')+'<span class="l"><small>Đang chọn</small><b>'+esc(c)+'</b><small>'+(mineE?'Có sẵn bản dịch, chữ Việt hiện ngay':'App dịch ngay khi phụ đề hiện')+'</small></span><button type="button" data-k="nogame">Bỏ chọn</button></div>';
      t+='<div class="n1-gt">'+(q?(l.length?'Tìm thấy '+l.length+' game trong kho':'Trong kho chưa có game này'):'Dịch sẵn cả game, chữ Việt hiện ngay')+'</div><div class="n1-gg">'+l.slice(0,KH.n).map(gcard).join('')+'</div>'
        +(l.length>KH.n?'<button class="n1-bt d" type="button" data-k="kmore">Xem thêm '+(l.length-KH.n)+' game</button>':'')
        +(q?store(q,l):'')
        +'<div class="n1-bx"><div class="n1-r">'+lab('Game ngoài kho vẫn chơi được','App dịch ngay khi phụ đề hiện và lưu lại, lần sau hiện nhanh hơn')+'</div></div>'+(q?'':'<p class="n1-nt">Tên và ảnh game thuộc về các hãng sở hữu. Hóng Sub là công cụ dịch phụ đề độc lập, không liên kết với các hãng này.</p>');
      $('nKh').innerHTML=t; }
    /* the games of the PlayStation Store the library does not have; and what was typed, when no list has it */
    function store(q,l){ var a=N.store(kq,function(){ if(cur==='kho'&&kq&&KH.draw) KH.draw(); }), have={}, t='', ex=l.some(function(e){ return norm(e.n)===q; }); L.forEach(function(e){ have[norm(e.n)]=1; });
      var s=(a||[]).filter(function(e){ return !have[norm(e.n)]&&!have[norm(N.official(e.n))]; }); if(s.some(function(e){ return norm(e.n)===q; })) ex=true;
      if(!a) t+='<p class="n1-nt">Đang tìm thêm trong danh sách PlayStation</p>';
      if(s.length) t+='<div class="n1-gt">Game PlayStation chưa có bản dịch sẵn</div>'+s.slice(0,KH.m).map(srow).join('')+(s.length>KH.m?'<button class="n1-bt d" type="button" data-k="smore">Xem thêm '+(s.length-KH.m)+' game</button>':'');
      if(!ex&&a) t+='<button class="n1-gm" type="button" data-k="game" data-n="'+esc(kq.trim())+'"><i style="background:#30343D">+</i><span><b>Chơi '+esc(kq.trim())+'</b><small>'+(s.length||l.length?'Không thấy đúng tên game thì chọn dòng này':'App dịch ngay khi phụ đề hiện')+'</small></span></button>';
      return t; }
    KH.draw=khoL; };
  KEY.smore=function(){ KH.m+=30; KH.draw(); };
  KEY.kf=function(b){ KH.f=b.dataset.f; KH.n=30; draw('kho'); }; KEY.kmore=function(){ KH.n+=60; KH.draw(); };
  /* the list of covers and of the most played games come a little later than the page */
  var khS=''; setInterval(function(){ if(cur!=='kho') return; var x=(N.artReady()?1:0)+'|'+((S.hot&&S.hot.got)||0)+'|'+((S.tmNames||[]).length)+'|'+game(); if(x===khS) return; khS=x; var a=document.activeElement; if(a&&a.id==='nQ'){ KH.draw&&draw('kho'); $('nQ').focus(); } else redraw(); },900);
  /* 31/12/2026 (shop): a game the library does not have opens its own guide, where the way it is translated is set */
  KEY.game=function(b){ var n=b.dataset.n, k=inKho(n); if(k&&P&&P.ask(n)) return; $('hsNotesMsg').hidden=true; N.pick(n); kq=''; if($('nQ')) $('nQ').value=''; toast('Đã chọn '+n,false,1800); go(k?'home':'gamenay'); };
  KEY.nogame=function(){ setVal('hsGame',''); draw('kho'); };

  /* ---- 6. settings ---- */
  function keysTx(){ var g=N.gKeys().length+N.qKeys().length+N.oKeys().length; return g?g+' mã':'Không bắt buộc'; }
  DRAW.set=function(o){ var h=regHost(), m=me();
    o.innerHTML='<h1 style="margin-top:4px">Cài đặt</h1>'+grp('Của bạn',nv('hoso','Hồ sơ game thủ',m?Math.round(m.xu||0).toLocaleString('vi-VN')+' xu':'')+(P?P.row(nv):''))
      +grp('Dịch và đọc',nv('phude','Phụ đề','Kiểu, cỡ chữ, màu')+nv('vung','Vùng dịch',S.zones.length?S.zones.length+' vùng thêm':'Chưa thêm vùng')+nv('menu','Dịch menu, bản đồ',$('hsFsLive').checked?'Đang bật':'Đang tắt')+nv('giong','Giọng đọc, nhân vật',$('hsSpeak').checked?'Đang bật':'Đang tắt')+nv('noi','Dịch lời nhân vật nói',$('hsTalk')&&$('hsTalk').checked?'Đang bật':'Đang tắt')+nv('ma','Mã AI',keysTx())+nv('gamenay','Chỉ dẫn game, cách dịch',game()||'Chưa chọn game')+nv('nangcao','Nâng cao',''))
      +grp('Thiết bị',nv('may','Máy và tài khoản',h?h.name:'Chưa nối')+nv('tv','TV',hasTv()?({android:'Android TV',lg:'LG',samsung:'Samsung'}[S.tvType]||'Đã nối'):'Chưa nối')+(IP?'':nv('chiase','Chia sẻ màn hình','Dùng app của Sony')))
      +grp('Khác',nv('hotro','Hỗ trợ, báo lỗi')+'<button class="n1-r" type="button" data-k="u" data-u="https://github.com/nvhnhi96-ui/hong-sub-tv/blob/main/PRIVACY.md">'+lab('Chính sách riêng tư')+'<span class="v">Mở</span></button><button class="n1-r" type="button" data-k="u" data-u="https://github.com/nvhnhi96-ui/hong-sub-tv">'+lab('Mã nguồn mở')+'<span class="v">GitHub</span></button><div class="n1-r">'+lab('Phiên bản')+'<span class="v">'+esc(String((window.HSIOS&&HSIOS.ver)||(window.HSPhone&&HSPhone.version&&HSPhone.version())||'').slice(0,24))+'</span></div>'); };
  /* Apple's own translator: its language files are fetched once */
  DRAW.goi=function(o){ o.innerHTML=top('Gói dịch của Apple')+'<div class="n1-ask">iPhone tự dịch được không?</div>'+ans('','<span id="nGoT">Đang xem</span>','<span id="nGoS">&nbsp;</span>')+'<div class="n1-bx"><div class="n1-r">'+lab('Dùng khi nào?','Khi máy dịch miễn phí không trả lời, iPhone tự dịch bằng gói này nên phụ đề không bị ngắt')+'</div><div class="n1-r">'+lab('Cần gì?','iOS 18 trở lên. Tải một lần, miễn phí, sau đó không cần mạng')+'</div></div><div class="n1-sp"></div><button class="n1-bt y" type="button" data-k="goiget" id="nGoB" hidden>Tải về</button>'; goiShow(); };
  function goiShow(){ window.hsAppleTr.state().then(function(s){ var T=$('nGoT'); if(!T) return; T.textContent=s==='installed'?'Được rồi!':s==='supported'?'Tải gói đã!':'Chưa được'; $('nGoS').textContent=s==='installed'?'iPhone đã có gói tiếng Việt':s==='supported'?'Tải một lần, dùng không cần mạng':s==='unsupported'?'iPhone này chưa có bộ dịch tiếng Việt':'Cần iPhone chạy iOS 18 trở lên'; $('nGoB').hidden=s!=='supported'; }); }
  KEY.goiget=function(b){ b.disabled=true; b.textContent='Đang chờ iPhone tải'; window.hsAppleTr.get().catch(function(e){ A.log('gói dịch của Apple: '+e.message); }).then(function(){ b.disabled=false; b.textContent='Tải về'; goiShow(); }); };
  /* the subtitles */
  function prev(){ var p=$('nPvT'); if(!p) return; var F=A.fonts[$('dkFont').value]||{}, c=document.querySelector('#dkColor button.on'), k=N.subStyle(), bg=k==='above'?rget(RNG.bg):100; p.style.cssText='font-family:'+String(F.css||'').replace(/"/g,"'")+';font-weight:700;color:'+(c?c.dataset.c:'#fff')+';font-size:'+Math.round(+$('hsSize').value*.68)+'px;background:'+(k==='erase'?'none':'rgba(0,0,0,'+bg/100+')')+';text-shadow:0 1px 3px #000'; }
  DRAW.phude=function(o){ var k=N.subStyle(), F=A.fonts[$('dkFont').value]||{n:''}, on=document.querySelector('#dkColor button.on');
    o.innerHTML=top('Phụ đề')+'<div class="n1-pv">'+ART.scene+'<p><span id="nPvT">Chèo nhanh lên, sắp tới rồi!</span></p></div>'
      +grp('Chữ',stR('size','Cỡ chữ','28 là bằng chữ trong game')+'<button class="n1-r" type="button" data-k="font">'+lab('Kiểu chữ')+'<span class="v" style="font-size:16px;font-weight:600;color:#F4F1EA">'+esc(F.n.replace(/\s*\(.*\)$/,''))+' ›</span></button>'
        +'<div class="n1-r">'+lab('Màu chữ')+'<span class="n1-cl">'+[['#FFFFFF','trắng'],['#FFC400','vàng'],['#B8F2A6','xanh lá'],['#5BD6FF','xanh dương']].map(function(c){ return '<button type="button" aria-label="Chữ màu '+c[1]+'" data-k="col" data-c="'+c[0]+'" aria-pressed="'+!!(on&&on.dataset.c.toUpperCase()===c[0])+'"><i style="background:'+c[0]+'"></i></button>'; }).join('')+'</span></div>'
        +(k==='above'?stR('bg','Độ đậm nền'):'')+stR('hold','Giữ chữ','0 là giữ tới câu sau'))
      +grp('Kiểu hiện',[['above','Hiện phía trên','Không che, vẫn thấy câu tiếng Anh'],['band','Dải nền che chữ gốc','Nền đen che câu tiếng Anh'],['erase','Xóa chữ gốc, không nền','Chữ Việt nằm đúng chỗ câu tiếng Anh']].map(function(x){ return '<button class="n1-r" type="button" role="radio" aria-checked="'+(k===x[0])+'" data-k="style" data-s1="'+x[0]+'">'+lab(x[1],x[2])+'<span class="n1-rd"></span></button>'; }).join(''))
      +'<button class="n1-bt" type="button" data-k="edit">Kéo chỗ đặt phụ đề</button><button class="n1-bt d" type="button" data-k="def">Đưa về mặc định</button>'; prev(); };
  KEY.font=fontSheet; KEY.col=function(b){ var x=document.querySelector('#dkColor button[data-c="'+b.dataset.c+'"]'); if(x) x.click(); draw('phude'); }; KEY.style=function(b){ N.styleSet(b.dataset.s1); setTimeout(redraw,60); }; KEY.edit=function(){ edit(true); };
  KEY.def=function(){ $('dkDefaults').click(); N.styleSet('band'); setTimeout(redraw,80); };
  /* the areas, one by one */
  DRAW.vung=function(o){ o.innerHTML=top('Vùng dịch')+'<p class="n1-nt">Khoanh chỗ có chữ để dịch riêng. Tối đa 8 vùng.</p><button class="n1-bt y" type="button" data-k="edit">Kéo vùng trên hình game</button>'
      +S.zones.map(function(z,i){ return '<div class="n1-bx"><div class="n1-r">'+lab('<i style="display:inline-block;width:12px;height:12px;border-radius:4px;margin-right:9px;background:'+(KC[z.kind]||KC.other)+'"></i>'+esc(z.name||kname(z)),'Vùng '+(i+1))+'<button class="n1-tg" type="button" role="switch" aria-label="Bật vùng '+(i+1)+'" aria-checked="'+!!z.on+'" data-k="zon" data-i="'+i+'"></button></div>'
        +'<div style="padding:10px 14px;border-bottom:1px solid #30343D"><span class="n1-sg"><button type="button" data-k="zmode" data-i="'+i+'" data-m="auto" aria-pressed="'+(z.mode!=='key')+'">Tự dịch</button><button type="button" data-k="zmode" data-i="'+i+'" data-m="key" aria-pressed="'+(z.mode==='key')+'">Khi bấm nút mic</button></span></div>'
        +'<div class="n1-r">'+lab('Cỡ chữ','100% là bằng chữ trong game')+'<span class="n1-st"><button type="button" aria-label="Giảm cỡ chữ" data-k="zsc" data-i="'+i+'" data-d="-10">−</button><span>'+(+z.sc||100)+'%</span><button type="button" aria-label="Tăng cỡ chữ" data-k="zsc" data-i="'+i+'" data-d="10">+</button></span></div>'
        +'<label class="n1-r">'+lab('Kiểu chữ')+'<select data-zf="'+i+'" style="flex:none;max-width:58%;height:44px;border:0;border-radius:14px;padding:0 10px;background:#30343D;color:#F4F1EA;font-size:16px"><option value="">Như phụ đề</option>'+Object.keys(A.fonts).map(function(k){ return '<option value="'+k+'"'+(z.font===k?' selected':'')+'>'+esc(A.fonts[k].n.replace(/\s*\(.*\)$/,''))+'</option>'; }).join('')+'</select></label>'
        +'<div class="n1-r">'+lab('Đọc to vùng này')+'<button class="n1-tg" type="button" role="switch" aria-label="Đọc to vùng '+(i+1)+'" aria-checked="'+!!z.speak+'" data-k="zspk" data-i="'+i+'"></button></div></div>'; }).join('');
    [].forEach.call(o.querySelectorAll('[data-zf]'),function(s){ s.addEventListener('change',function(){ zset(+s.dataset.zf,'font',s.value); }); }); };
  function zset(i,f,v){ var z=S.zones[i]; if(!z) return; z[f]=v; if(f==='sc') z.px=0; if(f==='on'){ z.lastText=''; z.doneMask=null; } N.zSave(); N.zPush(); N.showRegion(); if(cur==='vung') redraw(); }
  KEY.zon=function(b){ zset(+b.dataset.i,'on',!S.zones[+b.dataset.i].on); }; KEY.zspk=function(b){ zset(+b.dataset.i,'speak',!S.zones[+b.dataset.i].speak); }; KEY.zmode=function(b){ zset(+b.dataset.i,'mode',b.dataset.m); }; KEY.zsc=function(b){ var z=S.zones[+b.dataset.i]; zset(+b.dataset.i,'sc',Math.max(30,Math.min(160,(+z.sc||100)+ +b.dataset.d))); };
  function pick2(){ return $('hsFsLive').checked?grp('Dịch những gì',pick('hsFsMode','Chữ trên màn hình')):''; }
  DRAW.menu=function(o){ o.innerHTML=top('Dịch menu, bản đồ')+'<p class="n1-nt">Ngoài phụ đề, app dịch thêm những chữ này trong game.</p>'+grp('',tog('hsFsLive','Tự dịch chữ trên màn hình','Menu, nhiệm vụ, hướng dẫn, tin nhắn')+tog('hsMapTr','Dịch cả bản đồ','Đi kèm mục trên, giữ nguyên địa danh')+tog('hsMicMenu','Dịch menu bằng nút mic','Không bắt buộc, chỉ tay cầm có nút mic'))+pick2()+'<button class="n1-bt d" type="button" data-k="menunow">'+(S.micMenu?'Tắt dịch menu':'Dịch menu đang mở trong game')+'</button>'+grp('Khi nào dịch',tog('hsGuard','Chỉ dịch khi đang chơi','Tự nghỉ ở màn hình chính của máy')); bind(o); };
  /* 29/12/2026 (shop: "dựng lại đầy đủ tính năng của bảng mới"): the engine's finer settings, each with a place of its own */
  function pick(id,a,b){ var e=$(id); if(!e) return ''; return '<label class="n1-r">'+lab(a,b)+'<select class="n1-sel" data-sel="'+id+'">'+[].map.call(e.options,function(x){ return '<option value="'+esc(x.value)+'"'+(x.value===e.value?' selected':'')+'>'+esc((SHORT[id]||{})[x.value]||x.textContent)+'</option>'; }).join('')+'</select></label>'; }
  function area(id,a,b){ var e=$(id); return e?'<label class="n1-fl" for="n_'+id+'">'+a+'</label><textarea class="n1-fd n1-ta" id="n_'+id+'" data-ta="'+id+'" rows="4" placeholder="'+esc(b)+'">'+esc(e.value)+'</textarea>':''; }
  var SHORT={hsTvHdmi:{'0':'TV tự tìm'},hsAbvN:{auto:'Tự động','0':'Sát câu tiếng Anh','2':'Chừa 2 dòng','3':'Chừa 3 dòng'},hsFsMode:{auto:'Tự động',all:'Dịch hết',sent:'Chỉ dịch câu'},hsStyle:{'':'Theo game',modern:'Đời thường',street:'Đường phố',military:'Quân đội',wuxia:'Kiếm hiệp',japan:'Samurai',fantasy:'Giả tưởng',scifi:'Viễn tưởng',anime:'Anime',western:'Cao bồi'}};
  function bind(o){ [].forEach.call(o.querySelectorAll('[data-sel]'),function(e){ e.addEventListener('change',function(){ setVal(e.dataset.sel,e.value); }); }); [].forEach.call(o.querySelectorAll('[data-ta]'),function(e){ e.addEventListener('change',function(){ setVal(e.dataset.ta,e.value); }); });
    [].forEach.call(o.querySelectorAll('[data-col]'),function(e){ e.addEventListener('input',function(){ setVal(e.dataset.col,e.value); }); }); }
  DRAW.nangcao=function(o){ var k=N.subStyle();
    o.innerHTML=top('Cài đặt nâng cao')+'<p class="n1-nt">Để nguyên là dùng tốt. Chỉ chỉnh khi bạn cần.</p>'
      +grp('Phụ đề',(k==='above'?pick('hsAbvN','Chỗ đứng câu Việt'):'')+tog('hsShowEn','Hiện câu tiếng Anh','Ở màn chơi cầm dọc')+tog('hsSubSpot','Khung ôm sát chữ gốc')+stR('wid','Độ rộng khung')+stR('hgt','Độ cao khung nền'))
      +grp('Bản dịch có sẵn',tog('hsTmFit','Chỉnh câu theo cài đặt của tôi','Phong cách, xưng hô, từ điển riêng')+tog('hsTmShare','Góp câu dịch vào kho chung','Người chơi khác cùng game dùng lại được'))
      +(!window.hsKept?'':grp('Câu đã lưu trên iPhone','<div class="n1-r">'+lab('<span id="nKept">Đang đếm</span>','App lưu câu đã dịch khi bạn chơi, lần sau hiện nhanh hơn')+'</div><button class="n1-r" type="button" data-k="keptdel">'+lab('Xóa câu đã lưu')+'</button>'))
      ; bind(o); if(window.hsKept) keptN(); };
  function keptN(){ window.hsKept.count().then(function(x){ var e=$('nKept'); if(e) e.textContent=x.n?x.n.toLocaleString('vi-VN')+' câu, '+(x.mb<0.1?'dưới 0,1':x.mb.toFixed(1).replace('.',','))+' MB':'Chưa có câu nào'; }); }
  KEY.keptdel=function(b){ var l=b.querySelector('.l')||b; if(!b._ask){ b._ask=1; l.textContent='Chạm lần nữa để xóa hết'; setTimeout(function(){ if(b._ask){ b._ask=0; l.textContent='Xóa câu đã lưu'; } },4000); return; }
    b._ask=0; window.hsKept.clear().then(function(){ l.textContent='Xóa câu đã lưu'; toast('Đã xóa câu đã lưu',false,1800); keptN(); }); };
  /* 31/12/2026 (shop): how it is translated stands here, with the game's own guide, no more in "Nâng cao" */
  DRAW.gamenay=function(o){ var g=game(), k=g&&inKho(g), hk=N.gKeys().length+N.qKeys().length+N.oKeys().length;
    o.innerHTML=top(g?esc(g):'Chỉ dẫn cho game')+(g?'<p class="n1-nt">'+(k?'Game này có sẵn bản dịch. Chỉ dẫn dưới đây dùng cho câu chưa có sẵn.':'Game này chưa có bản dịch sẵn, app dịch ngay khi phụ đề hiện. Ghi chỉ dẫn thì câu dịch sát hơn.')+'</p>'
        +grp('Chỉ dẫn riêng cho game này',hk?'<button class="n1-r" type="button" data-k="gnweb">'+lab('<span id="nGnB">Tự tra trên mạng</span>','Nhân vật, cách xưng hô, tên riêng')+'</button>':nv('ma','Chỉ dẫn cần có mã AI','Thêm mã'))+'<p class="n1-nt" id="nGnM" role="status"></p>'
        +'<div class="n1-gn">'+area('hsNotes','Nhân vật và cách xưng hô','Ví dụ: Bond gọi M là bà, xưng tôi')+area('hsGloss','Từ điển riêng','Ví dụ: safe = két sắt')+area('hsRules','Luật dịch riêng','Ví dụ: giữ nguyên tên vũ khí')+'</div>'
      :'<p class="n1-nt">Chọn game trong Kho game để ghi chỉ dẫn riêng cho game đó.</p><button class="n1-bt" type="button" data-go="kho">Mở Kho game</button>')
      +grp('Cách dịch',pick('hsLang','Chữ trong game','Ngôn ngữ của phụ đề gốc')+pick('hsStyle','Phong cách dịch','Dùng khi có mã AI')+tog('dkFree','Hết mã thì dùng máy dịch miễn phí','Phụ đề không bị ngắt giữa chừng')+(window.hsAppleTr?nv('goi','Gói dịch của Apple','Dự phòng'):''))
      +(g?'<button class="n1-bt y" type="button" data-k="gnok">'+(live()?'Về màn đang chơi':'Xong')+'</button>':''); bind(o); gnSync(); };
  KEY.gnok=function(){ stack=[]; go('home'); };
  KEY.gnweb=function(){ $('hsAiNotes').click(); gnSync(); };
  /* the look-up on the web writes into the engine's boxes a little later: shown here as it comes, never over what is being typed */
  function gnSync(){ if(!$('nGnM')) return; var m=$('hsNotesMsg'), b=$('nGnB'); $('nGnM').textContent=m&&!m.hidden?m.textContent.trim():''; if(b) b.textContent=$('hsAiNotes').dataset.ask?'Chạm lần nữa để thay phần bạn đã sửa':'Tự tra trên mạng';
    ['hsNotes','hsGloss','hsRules'].forEach(function(i){ var a=$('n_'+i), e=$(i); if(a&&e&&a!==document.activeElement&&a.value!==e.value&&a._e!==e.value) a.value=e.value; if(a&&e) a._e=e.value; }); }
  setInterval(function(){ if(cur==='gamenay') gnSync(); },700);
  KEY.menunow=function(){ if(!live()){ toast('Bấm Chơi luôn trước, mở menu trong game rồi bấm lại.',false,4000); return; } stack=[]; go('home'); setTimeout(function(){ act('menu'); },150); };
  DRAW.giong=function(o){ var c=N.cast(), ks=Object.keys(c);
    o.innerHTML=top('Giọng đọc và nhân vật')+grp('Đọc to phụ đề',spkRows('data-k'))+grp('Giọng',tog('hsVoiceKho','Lồng tiếng có sẵn','Game có kho giọng thì mỗi nhân vật một giọng. Hiện có GTA VI')+[['auto','Giọng của iPhone','Không cần mạng'],['gg:vi','Giọng Google','Giọng nữ, cần mạng']].map(function(x){ var v=$('hsVoice').value||'auto'; return '<button class="n1-r" type="button" role="radio" aria-checked="'+(x[0]==='gg:vi'?v==='gg:vi':v!=='gg:vi')+'" data-k="eng" data-v="'+x[0]+'">'+lab(x[1],x[2])+'<span class="n1-rd"></span></button>'; }).join('')+($('hsVoice').value!=='gg:vi'&&$('hsVoice').options.length>2?pick('hsVoice','Chọn giọng'):'')+(hasTv()&&$('hsTvVoice').options.length>1?pick('hsTvVoice','Giọng trên TV'):''))+grp('',stR('rate','Tốc độ đọc')+(IP?stR('vol','Âm lượng trên iPhone'):'')+(hasTv()?stR('tvv','Âm lượng trên TV'):'')+tog('hsFit','Đọc kịp lời nhân vật','Câu dài thì tự đọc nhanh hơn')+tog('hsBtKeep','Giữ loa Bluetooth luôn thức','Không mất đầu câu khi đọc to'))+'<button class="n1-bt" type="button" data-k="hear">Nghe thử</button><p class="n1-nt">'+(IP?'Muốn giọng hay hơn: mở Cài đặt của iPhone, vào Trợ năng, Nội dung được đọc, Giọng nói, rồi tải giọng Tiếng Việt bản nâng cao.':'Muốn giọng hay hơn: mở Cài đặt của máy, tìm Chuyển văn bản thành giọng nói, chọn giọng của Google rồi tải tiếng Việt.')+'</p>'
      +grp('Nhân vật'+(game()?' trong '+esc(game()):''),tog('hsCastAuto','Mỗi nhân vật một giọng','Khác nhau độ trầm, bổng')+tog('hsMainOn','Câu của nhân vật chính có màu riêng')+'<label class="n1-r">'+lab('Màu của nhân vật chính')+'<input type="color" class="n1-co" data-col="hsMainCol" value="'+esc($('hsMainCol').value)+'"></label>'+ks.slice(0,40).map(function(k){ var x=c[k]; return '<div class="n1-r"><span style="flex:none;width:40px;height:40px;border-radius:14px;display:grid;place-items:center;color:#111;font-weight:700;background:'+esc(x.c||'#FFC400')+'">'+esc(String(x.n||'?').charAt(0).toUpperCase())+'</span>'+lab(esc(x.n))+'<span class="n1-sg" style="flex:none"><button type="button" data-k="sex" data-n="'+esc(k)+'" data-g="male" aria-pressed="'+(x.g==='male')+'">Nam</button><button type="button" data-k="sex" data-n="'+esc(k)+'" data-g="female" aria-pressed="'+(x.g==='female')+'">Nữ</button></span></div>'; }).join(''))
      +'<p class="n1-nt">Tên nhân vật tự vào đây khi phụ đề của game có ghi tên người nói.</p>'; bind(o); };
  KEY.hear=function(){ N.sample(); }; KEY.eng=function(b){ var v=b.dataset.v; if(v==='auto'&&$('hsVoice').value!=='gg:vi'&&$('hsVoice').value) return; setVal('hsVoice',v); redraw(); }; KEY.sex=function(b){ N.sex(b.dataset.n,b.dataset.g); redraw(); };
  DRAW.ma=function(o){ var f=function(id,t,u,rw,ph){ return '<div class="n1-fl"><label for="'+id+'">'+t+'</label>'+(u?'<button type="button" data-k="u" data-u="'+u+'">Tạo mã</button>':'')+'</div><textarea class="n1-fd n1-ky" id="'+id+'" rows="'+(rw||2)+'" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="'+(ph||'Dán mã vào đây, mỗi mã một dòng')+'"></textarea>'; };   /* 31/12/2026 (shop: "ô nhập mã gemini và groq quá nhỏ"): room for every key, one on each line */
    o.innerHTML=top('Mã AI','Không bắt buộc')+'<div class="n1-ask">Có cần mã không?</div>'+ans('','Không cần đâu','Không có mã, app vẫn dịch bằng máy dịch miễn phí')
      +'<div style="height:22px;flex:none"></div>'+f('nK1','Mã Google Gemini','https://aistudio.google.com/apikey',5)+f('nK2','Mã Groq','https://console.groq.com/keys',3)
      +'<p class="n1-nt" id="nKm" role="status">Có mã thì câu dịch hay hơn, đúng xưng hô. Nên có 3 mã Gemini và 1 mã Groq, mỗi mã một dòng. Mã chỉ lưu trên iPhone này.</p>'
      +'<details class="n1-more"><summary>Mã khác</summary>'+f('nK3','Mã OpenRouter','https://openrouter.ai/keys')+f('nK4','Mã DeepL','',2,'Dán mã vào đây')+'</details>';
    [['nK1','hsKeys',N.gKeys],['nK2','hsGroq',N.qKeys],['nK3','hsOr',N.oKeys],['nK4','hsDeepl',null]].forEach(function(x){ var e=$(x[0]); if(!e) return; if(!$(x[1])){ e.previousElementSibling.remove(); e.remove(); return; } e.value=x[2]?x[2]().join('\n'):$(x[1]).value; var fit=function(){ e.style.setProperty('height','auto','important'); e.style.setProperty('height',Math.min(340,Math.max(e.rows*30+36,e.scrollHeight+4))+'px','important'); }; e.addEventListener('input',fit); setTimeout(fit,0);
      e.addEventListener('focus',function(){ e.classList.add('show'); }); e.addEventListener('blur',function(){ e.classList.remove('show'); });
      e.addEventListener('change',function(){ var v=e.value.trim(); setVal(x[1],x[2]?v.split(/[\s,]+/).join('\n'):v); if(!x[2]) A.save('deepl',v); var n=x[2]?x[2]().length:0; $('nKm').textContent=!v?'Đã bỏ mã này.':x[2]&&!n?'Mã chưa đúng, chép lại cả mã rồi dán nhé.':'Đã lưu'+(x[2]?' '+n+' mã':'')+'. Câu mới sẽ dịch bằng mã của bạn.'; }); }); };
  KEY.u=function(b){ window.open(b.dataset.u,'_blank','noopener'); };
  DRAW.may=function(o){ var a=PS.acc||{}, L=PS.hosts||[], q=$('hsPsQ').value, dot='<span style="flex:none;width:8px;height:8px;border-radius:4px;background:#5BE08A"></span>';
    o.innerHTML=top('Máy và tài khoản')+grp('Tài khoản PlayStation Network',a.loggedIn?'<div class="n1-r">'+lab(esc(a.onlineId||'Tài khoản của bạn'),'Đã đăng nhập')+dot+'</div><button class="n1-r" type="button" data-k="relog">'+lab('Đổi tài khoản')+'</button>':nv('dangnhap','Đăng nhập','Chưa đăng nhập'))
      +grp('Máy chơi game',L.filter(function(h){ return h.registered; }).map(function(h){ return '<div class="n1-r">'+lab(esc(h.name),(h.ps5?'PS5':'PS4')+', '+({ready:'đang bật',standby:'đang nghỉ'}[h.state]||'đang tắt'))+(h.state==='ready'?dot:'')+'<button class="n1-ln" type="button" style="color:#FF9C8A" data-k="forget" data-i="'+esc(h.id)+'">Bỏ</button></div>'; }).join('')+nv('noimay','Nối máy khác')+tog('hsPsAutoWake','Tự bật máy khi mở app','Máy đang nghỉ thì app đánh thức rồi vào luôn')+tog('hsPsWatch','Chỉ xem để dịch','Bạn vẫn chơi bằng tay cầm trên TV')+(PS.acc&&PS.acc.loggedIn?nv('xa','Chơi khi khác Wi-Fi','Qua Internet'):'')+tog('sound','Phát tiếng game trên iPhone','',!A.load('gameMute',false))+(!IP&&$('hsAwake')&&!(($('hsAwake').closest('label')||{}).hidden)?tog('hsAwake','Dịch khi tắt màn hình','Phụ đề vẫn lên TV, vẫn đọc to'):''))
      +qlt(q)
      +(live()&&PS.host?'<button class="n1-bt x" type="button" data-k="cut">Ngắt kết nối máy</button>':''); };
  /* the picture: three to choose from, and the one in use; the rest one touch further */
  function qlt(q){ var L=[].map.call($('hsPsQ').options,function(x){ var t=x.textContent.trim(), m=/^([^(]+)\((.*)\)$/.exec(t); return {v:x.value,a:(m?m[1]:t).trim(),b:m?m[2].charAt(0).toUpperCase()+m[2].slice(1):''}; }), top3=['1080/60/15000','720/30/6000','540/30/4000'], main=L.filter(function(x){ return top3.indexOf(x.v)>=0||x.v===q; }), rest=L.filter(function(x){ return main.indexOf(x)<0; });
    var row=function(x){ return '<button class="n1-r" type="button" role="radio" aria-checked="'+(q===x.v)+'" data-k="ql" data-q="'+esc(x.v)+'">'+lab(esc(x.a),esc(IP?x.b.replace(/điện thoại/i,'iPhone'):x.b))+'<span class="n1-rd"></span></button>'; };
    return grp('Chất lượng hình trên iPhone',main.map(row).join(''))+(rest.length?'<details class="n1-more"><summary>Mức khác</summary><div class="n1-bx">'+rest.map(row).join('')+'</div></details>':''); }
  /* playing away from home: the engine's own box (its list of the consoles on the PSN account), in the new look */
  DRAW.xa=function(o){ if(o._ok){ N.remoteUi(); return; } o._ok=1; PG.xa.classList.add('n1-tv'); o.innerHTML=top('Chơi khi khác Wi-Fi')+'<div class="hs n1-eng" id="nXa"></div>'; var b=$('hsPsRemote'); if(b) $('nXa').appendChild(b); N.remoteUi(); };
  KEY.relog=function(){ stack=['may']; N.logout().then(function(){ go('dangnhap',true); }); }; KEY.ql=function(b){ setVal('hsPsQ',b.dataset.q); draw('may'); }; KEY.cut=function(){ _stop(); };
  KEY.forget=function(b){ var h=(PS.hosts||[]).filter(function(x){ return x.id===b.dataset.i; })[0]; if(!h) return; sheet('Bỏ '+esc(h.name)+'?','<p class="n1-nt" style="margin-top:0">Lần sau muốn dùng lại thì nhập mã 8 số mới trên máy.</p><button class="n1-bt x" type="button" data-s="ok" style="background:#30343D">Bỏ máy này</button>',function(k,e,c){ if(k!=='ok') return; c(); DPS().forget(h.id).then(function(){ return N.find(); }).then(redraw); }); };
  DRAW.hotro=function(o){ var vc=$('mpVerCard'); if(vc&&o.contains(vc)) DL.parentNode.querySelector('.n1-old').appendChild(vc); var q=function(a,b){ return '<details style="border-bottom:1px solid #30343D"><summary class="n1-r" style="border:0;cursor:pointer;list-style:none">'+lab(a)+'<span class="v">Xem</span></summary><p class="n1-nt" style="margin:0 18px 14px">'+b+'</p></details>'; };
    o.innerHTML=top('Hỗ trợ, báo lỗi')+'<div class="n1-gt">Báo lỗi</div><textarea class="n1-fd" id="nRp" rows="3" style="margin:0;padding:14px 18px;height:104px;font-size:16px" placeholder="Bạn gặp lỗi gì?" aria-label="Bạn gặp lỗi gì?"></textarea>'+(live()?grp('',tog('hsShotOk','Kèm ảnh hình game','Một ảnh nhỏ lúc này, để shop thấy lỗi ở đâu')):'')+'<button class="n1-bt y" type="button" data-k="rep">Gửi lỗi cho shop</button><p class="n1-nt" id="nRpM" role="status">Gửi kèm đời máy, phiên bản và hoạt động gần nhất của app. Mã Gemini, Groq được che.</p>'
      +grp('Hỏi trực tiếp','<button class="n1-r" type="button" data-k="u" data-u="https://t.me/honggamesub">'+lab('Nhóm Telegram Hóng Sub')+'<span class="v">Mở</span></button><button class="n1-r" type="button" data-k="u" data-u="tel:0949099992">'+lab('Gọi shop')+'<span class="v">0949.099.992</span></button>')
      +grp('Hay gặp',q('Không thấy máy chơi game','Bật máy và bật Chơi từ xa trong Cài đặt, Hệ thống. iPhone và máy chung một Wi-Fi. '+(IP?'Vào Cài đặt của iPhone, Quyền riêng tư và Bảo mật, Mạng cục bộ, bật cho Hóng Sub rồi mở lại app.':'Đang bật VPN thì tắt đi.'))+q('Không đăng nhập được','Ở màn đăng nhập, bấm Mở bằng '+BR+' rồi dán địa chỉ trang cuối về app. Tắt VPN nếu đang bật.')+q('Chưa dịch được câu nào','Kéo khung vàng trùm đúng dòng phụ đề: mở Cài đặt, Vùng dịch. Kiểm tra game đã bật phụ đề tiếng Anh.'))+'<div class="hs n1-eng n1-tv" id="nVer"></div>'; verCard(); };
  KEY.rep=function(b){ b.disabled=true; var t=$('nRp').value.trim(); if(t) A.log('khách viết: '+t.replace(/\s+/g,' ').slice(0,600)); $('hsReport').click(); var n=0, i=setInterval(function(){ var m=$('hsReportMsg'), e=$('nRpM'); if(!e){ clearInterval(i); return; } if(/\b(ok|err)\b/.test(m.className)||++n>40){ clearInterval(i); b.disabled=false; e.textContent=/\bok\b/.test(m.className)?'Đã gửi cho shop, cảm ơn bạn!':'Chưa gửi được, thử lại sau hoặc nhắn nhóm Telegram.'; } },300); };

  /* lines spoken in the game that have no subtitle: the engine's own page, in the new look */
  DRAW.noi=function(o){ if(o._ok) return; o._ok=1; o.innerHTML=top('Dịch lời nhân vật nói')+'<div class="hs n1-eng" id="nNoi"></div>'; eng('p-loinoi',$('nNoi')); };
  function verCard(){ var c=$('mpVerCard'), h=$('nVer'); if(c&&h&&!c.hidden) h.appendChild(c); }
  /* ---- 7. the player profile, the friends (the engine's own: pc/desk.js) ---- */
  function num(n){ return Math.round(+n||0).toLocaleString('vi-VN'); }
  function eng(id,p){ var e=$(id); if(e&&!p.contains(e)) p.appendChild(e); }
  DRAW.hoso=function(o){ var m=me();
    if(A.load('meOff',0)){ o.innerHTML=top('')+'<div class="n1-ask">Hồ sơ của mình đâu?</div>'+ans('','Đã xóa rồi','Hóng Sub vẫn dịch bình thường, không cần hồ sơ')+'<div class="me-gone n1-gone"><p class="me-err n1-nt err" hidden></p><button class="n1-bt y" type="button" data-me-new>Tạo hồ sơ mới</button></div>'; return; }
    if(!m){ o.innerHTML=top('')+'<div class="n1-ask">Bạn là ai đó?</div>'+ans(ART.who,'Đang xem','Hồ sơ của bạn đang được tải',{busy:1}); return; }
    var pos=m.ck?((m.streak-1)%7)+1:(m.streak%7)+1, d=''; for(var i=1;i<=7;i++){ var g=i<pos||m.ck&&i===pos, n=!m.ck&&i===pos; d+='<span class="'+(g?'g':n?'n':'')+'"><i>'+(g?ART.ok:i===7?'?':i)+'</i>'+(n?'Nay':i===7?'Quà':i)+'</span>'; }
    var ti=(m.titles||[]).filter(function(x){ return x.id===m.title; })[0]||{name:'Tân binh'}, own=(m.titles||[]).filter(function(x){ return x.own; }).length, span=Math.max(1,m.lvTo-m.lvFrom), qn=$('meQN'), q=qn&&!qn.hidden?+qn.textContent||0:0, st=function(a,b){ return '<div><small>'+a+'</small><b>'+b+'</b></div>'; };
    o.innerHTML='<div class="n1-top">'+BK+'<button class="n1-pill n1-ed0" type="button" data-k="meed">'+ART.pen+'Sửa</button></div><div class="n1-me">'+meAv('b')+'<div><b>'+esc(m.name||'Game thủ')+'</b><span><em>'+esc(ti.name)+'</em>Cấp '+m.lv+'</span><u><i style="width:'+Math.round(Math.max(0,Math.min(span,m.xuAll-m.lvFrom))/span*100)+'%"></i></u></div></div>'+(m.bio?'<p class="n1-nt">'+esc(m.bio)+'</p>':'')
      +'<div class="n1-ask" style="margin-top:18px">Hôm nay điểm danh chưa?</div>'+(m.ck?ans('','Xong rồi!',num(m.streak)+' ngày liên tiếp, mai quay lại nhé'):ans('','Điểm danh!','Nhận '+num(m.ckXu)+' xu'+(m.streak?', đang có '+num(m.streak)+' ngày liền':''),{k:'ck'}))+'<div class="n1-dy">'+d+'</div>'
      +'<div class="n1-s4">'+st('Hóng Xu',num(m.xu)+' xu')+st('Giờ chơi',String(m.hours||0).replace('.',',')+' giờ')+st('Game đã chơi',num(m.games)+' game')+st('Câu sai đã báo',num(m.bad)+' câu')+'</div>'
      +grp('',sc('tong','Nhiệm vụ',q?q+' việc nhận xu':'')+sc('xu','Hóng Xu',num(m.xu)+' xu')+sc('ti','Danh hiệu',own+' đã mở')+sc('rk','Xếp hạng','')+sc('vote','Bình chọn game Việt hóa','')+sc('ref','Mời bạn','')+'<button class="n1-r" type="button" data-k="mesh">'+lab('Khoe thành tích')+'</button><button class="n1-r" type="button" data-k="mecv">'+lab('Ảnh bìa hồ sơ')+'</button>'); };
  function sc(k,a,v){ return '<button class="n1-r" type="button" data-k="sec" data-s="'+k+'">'+lab(a)+'<span class="v">'+esc(v)+'</span></button>'; }
  var SEC={tong:['Nhiệm vụ','tong'],xu:['Hóng Xu','xu'],ti:['Danh hiệu','nv'],ref:['Mời bạn','nv'],rk:['Xếp hạng','rk'],vote:['Bình chọn game','vote']}, sec='tong';
  KEY.sec=function(b){ sec=b.dataset.s; go('hs2'); };
  DRAW.hs2=function(o){ if(!o._ok){ o._ok=1; o.innerHTML=top('&nbsp;')+'<div class="hs n1-eng" id="nHs2"></div>'; eng('p-hoso',$('nHs2')); var wy=$('meWays'), lg=$('meLog'); if(wy&&lg) lg.closest('.me-card').before(wy.closest('.me-card'));   /* how to earn coins stands with the coins */
      var hd=document.createElement('div'); hd.id='nXuH'; $('nHs2').before(hd); }
    o.querySelector('h1').textContent=SEC[sec][0]; PG.hs2.dataset.s=sec; var m9=me(); $('nXuH').innerHTML=sec==='xu'&&m9?'<div class="n1-ask">Mình có bao nhiêu xu?</div>'+ans('',num(m9.xu)+' xu','Đã kiếm tổng cộng '+num(m9.xuAll)+' xu')+'<div style="height:26px"></div>':''; var b=document.querySelector('#meTabs button[data-t='+SEC[sec][1]+']'); if(b) b.click(); };
  KEY.ck=function(b){ var c=$('meCkBtn'); if(c&&!c.disabled){ b.setAttribute('aria-busy','true'); c.click(); setTimeout(redraw,6000); } }; KEY.meed=function(){ $('meEditBtn').click(); }; KEY.mesh=function(){ $('meShareBtn').click(); }; KEY.mecv=function(){ $('meCoverBtn').click(); };
  DRAW.ban=function(o){ if(!o._ok){ o._ok=1; o.innerHTML='<div class="n1-top"><h1 style="margin:0 4px">Bạn bè</h1><span class="n1-pill ok" id="nOnl" hidden><i></i><span></span></span></div><div class="hs n1-eng" id="nBan"></div>'; eng('p-ban',$('nBan')); } onl(); };
  function onl(){ var a=$('meFrNOn'), p=$('nOnl'); if(p&&a){ p.hidden=!a.textContent; p.lastChild.textContent=a.textContent+' người online'; } var n=$('dkBanN'), b=$('nBanN'); if(b){ b.hidden=!n||n.hidden; b.textContent=n?n.textContent:''; } }
  ['meFrNOn','dkBanN'].forEach(function(i){ if($(i)) new MutationObserver(onl).observe($(i),{childList:true,characterData:true,subtree:true,attributes:true}); }); onl();
  /* the engine draws the profile again after every answer of the shop's server: what shows of it here follows */
  var meT=0; if($('meCkBtn')) new MutationObserver(function(){ clearTimeout(meT); meT=setTimeout(function(){ if(cur==='hoso'||cur==='home'||cur==='set') redraw(); else if(cur==='hs2'&&sec==='xu'&&me()&&$('nXuH').querySelector('b')) $('nXuH').querySelector('b').textContent=num(me().xu)+' xu'; },80); }).observe($('p-hoso'),{childList:true,subtree:true});
  if($('meMsg')) new MutationObserver(function(){ var e=$('meMsg'); if(!e.hidden&&e.textContent&&(cur==='hoso'||cur==='hs2')) toast(e.textContent,true); }).observe($('meMsg'),{attributes:true,childList:true});
  [].forEach.call(document.querySelectorAll('.n1-old .hs-modal,.n1-old #hsTvAsk'),function(e){ DL.appendChild(e); });

  /* Android's own back button: what is open closes first, then one page back; false: the app goes behind the game */
  window.hsBack=function(){ var x=document.querySelector('.n1-sheet'); if(x){ x.remove(); return true; }
    x=[].filter.call(document.querySelectorAll(P&&P.asks||'.n1-none'),function(e){ return e.offsetParent||e.getClientRects().length; })[0]; if(x){ x.remove(); return true; }
    x=[].filter.call(DL.querySelectorAll('.me-dlg,.hs-modal.open'),function(e){ return !e.hidden&&e.getClientRects().length; }).pop(); if(x){ var q=x.querySelector('#meChatX,[id$=No],[id$=X]'); if(q) q.click(); else x.hidden=true; return true; }
    if(H.classList.contains('n1-ed')){ edit(false); return true; } if(full()){ window.hsFullOff(); return true; }
    if(cur==='tvcai'&&CI.n>1){ KEY.cip(); return true; } if(cur&&cur!=='home'){ if(PG[cur].classList.contains('tab')){ stack=[]; go('home'); } else goBack(); return true; } return false; };
  if(P&&P.init) P.init({DRAW:DRAW,KEY:KEY,PG:PG,S:S,ART:ART,esc:esc,go:function(p){ go(p); },cur:function(){ return cur; },draw:function(p){ draw(p); },redraw:redraw,top:top,ans:ans,lab:lab,grp:grp,toast:toast,sheet:sheet,stepRow:stepRow,whRow:whRow,eng:eng,share:function(){ mine=true; want=true; },pick:function(n){ N.pick(n); toast('Đã chọn '+n,false,1800); go('home'); }});

  go('home'); setTimeout(function(){ if(DPS()) N.refresh().then(redraw); },300);
})();
