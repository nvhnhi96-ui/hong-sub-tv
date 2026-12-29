/* bản 1: the approved new look of the iPhone app (29/12/2026), drawn over the engine of Hóng Sub.
   Every setting shown here is the engine's own (its input is changed and told so); nothing is kept twice. The picture
   (#hsStage) is moved once into the new play screen and stays there. */
(function(){
  'use strict';
  var N=window.hsN, A=window.hsApi, G=window.hsGate, B1=window.hsB1, ART=window.N1ART; if(!N||!A||!G||!B1) return;
  var S=A.S, H=document.documentElement, $=function(i){ return document.getElementById(i); };
  var esc=function(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); };
  var PS=N.PS, DPS=function(){ return N.dps(); };
  function fire(e,t){ e.dispatchEvent(new Event(t||'change',{bubbles:true})); }
  function setCk(id,on){ var e=$(id); if(e&&e.checked!==!!on){ e.checked=!!on; fire(e); } }
  function setVal(id,v){ var e=$(id); if(!e) return; e.value=v; fire(e,'input'); fire(e); }
  function wait(ms){ return new Promise(function(r){ setTimeout(r,ms); }); }

  /* ---- first run of this look: the shop's defaults ---- */
  if(!A.load('n1',0)){ A.save('n1',1); setCk('hsFsLive',false); setCk('hsMicMenu',false); setCk('hsMapTr',true); setCk('hsPsAutoWake',false); setCk('hsTvAutoOpen',true); }
  A.save('regionSet',true); if(A.setScan) A.setScan(250);   /* the area is moved on the picture, never drawn; the fastest reading */

  /* ---- the frame of the app ---- */
  var old=document.querySelector('.hs'); H.classList.add('n1');
  /* on an iPad the app says "iPad": its own words only, never a line of the game nor what the person types */
  var PAD=!!(window.HSIOS&&HSIOS.pad)||/iPad/.test(navigator.userAgent)||/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1;
  if(PAD){ H.classList.add('n1-pad'); var OWN='#hsStage,#hsSubBox,#nVi,#nEn,#nPre,#nTvS,script,style,textarea', sayPad=function(r){
      if(r.nodeType===3) r={t:[r]}; else if(r.nodeType!==1) return; else { var w=document.createTreeWalker(r,4), l=[], q; while(q=w.nextNode()) l.push(q); r={t:l}; }
      r.t.forEach(function(q){ if(/iPhone/.test(q.nodeValue)&&q.parentElement&&!q.parentElement.closest(OWN)) q.nodeValue=q.nodeValue.replace(/iPhone chạy iOS/g,'iPad chạy iPadOS').replace(/iPhone/g,'iPad'); }); };
    new MutationObserver(function(m){ m.forEach(function(x){ if(x.type==='characterData') sayPad(x.target); else [].forEach.call(x.addedNodes,sayPad); }); }).observe(document.body,{childList:true,subtree:true,characterData:true}); sayPad(document.body); }
  [].forEach.call(document.body.children,function(c){ if(c.contains(old)) c.classList.add('n1-old'); });
  var R=document.createElement('div'); R.id='n1'; R.className='n1'; document.body.appendChild(R);
  var play=document.createElement('section'); play.id='nPlay'; play.className='hs'; R.appendChild(play);
  play.style.background='#0C0D10';
  play.innerHTML='<div class="wr"><div class="hd n1-top"><b id="nGame"></b><span class="n1-pill" id="nPill"><i></i><span></span></span><button type="button" class="n1-pill" id="nHide">Ẩn tay cầm</button><button class="n1-zm" type="button" id="nZoom" aria-label="Phóng to">'+ART.big+'</button></div><div class="st" id="nSt"></div>'
    +'<div class="bt"><div class="pre" id="nPre"></div><div class="n1-ask en" id="nEn"></div><div class="n1-ans"><span class="tx"><b id="nVi"></b></span></div><div class="n1-sp"></div>'
    +'<div class="tl" id="nTl"></div><button class="n1-bt stop" type="button" id="nStop">Dừng dịch</button></div><div id="nDock"><i id="nVpAt"></i></div></div>';
  var stage=$('hsStage'), sub=$('hsSubBox'); $('nSt').appendChild(stage); $('nSt').parentNode.insertBefore(sub,$('nSt').nextSibling);
  /* the box of the upright controller goes after the subtitle box: both beside the picture's own parent */
  var vid=$('hsVideo');
  var PG={}, cur='', stack=[];
  function mk(id,tab){ var s=document.createElement('section'); s.className='n1-pg n1'+(tab?' tab':''); s.id='n-'+id; s.innerHTML='<div class="n1-in"></div>'; R.appendChild(s); PG[id]=s; return s; }
  ['home','kho','set'].forEach(function(k){ mk(k,true); });
  var nav=document.createElement('nav'); nav.className='n1-nav'; nav.setAttribute('aria-label','Chuyển trang');
  nav.innerHTML='<button type="button" data-t="home">'+ART.nPlay+'Chơi</button><button type="button" data-t="kho">'+ART.nKho+'Kho game</button><button type="button" data-t="set">'+ART.nSet+'Cài đặt</button>'; R.appendChild(nav);
  nav.addEventListener('click',function(e){ var b=e.target.closest('button'); if(b){ stack=[]; go(b.dataset.t); } });
  var DRAW={};
  function live(){ return !!S.stream; }
  function go(p,back){
    if(!p) return; if(!back&&cur&&cur!==p&&!(PG[p]&&PG[p].classList.contains('tab'))) stack.push(cur);
    cur=p; R.dataset.cur=p; Object.keys(PG).forEach(function(k){ PG[k].classList.toggle('on',k===p&&!(p==='home'&&live())); });
    if(p!=='home'&&!PG[p]) mk(p).classList.add('on');
    var tab=p==='home'||p==='kho'||p==='set'; nav.classList.toggle('on',tab);
    [].forEach.call(nav.children,function(b){ if(b.dataset.t===p) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current'); });
    var s=PG[p]; if(s){ s.scrollTop=0; draw(p); if(!s.classList.contains('on')&&!(p==='home'&&live())) s.classList.add('on'); }
    if(p==='home'&&live()) setTimeout(function(){ window.dispatchEvent(new Event('resize')); },60);
  }
  function goBack(){ go(stack.pop()||'home',true); }
  function draw(p){ var s=PG[p||cur]; if(s&&DRAW[p||cur]) DRAW[p||cur](s.firstChild); }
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
  var CK={ speak:function(on){ A.setSpeak(on); }, sound:function(on){ N.mute(!on); }, ai:function(on){ if(on) B1.ai(function(){ redraw(); }); else { G.set({ai:false}); } } };
  var RNG={ size:{id:'hsSize',lo:18,hi:44,by:2,t:function(v){ return v; }}, bg:{id:'dkBg',lo:0,hi:100,by:10,t:function(v){ return v+'%'; }}, hold:{id:'dkHold',lo:0,hi:20,by:1,t:function(v){ return v+' giây'; }},
    rate:{id:'hsRate',lo:.6,hi:2,by:.1,t:function(v){ return String(Math.round(v*10)/10).replace('.',',')+'x'; }}, wid:{id:'dkWidth',lo:20,hi:100,by:5,t:function(v){ return v+'%'; }}, hgt:{id:'dkHgt',lo:40,hi:300,by:10,t:function(v){ return v+'%'; }}, tvv:{get:function(){ return N.tvVol(); },set:function(v){ N.tvVol(v); },lo:50,hi:300,by:10,t:function(v){ return v+'%'; }}, vol:{get:function(){ return A.load('voVol',100); },set:function(v){ A.save('voVol',v); },lo:10,hi:100,by:10,t:function(v){ return v+'%'; }} };
  function rget(r){ return r.get?r.get():+($(r.id)||{}).value||0; }
  function step(k,d){ var r=RNG[k]; if(!r) return; var v=Math.max(r.lo,Math.min(r.hi,Math.round((rget(r)+d*r.by)*100)/100)); if(r.set) r.set(v); else setVal(r.id,v); [].forEach.call(document.querySelectorAll('[data-v="'+k+'"]'),function(x){ x.textContent=r.t(rget(r)); }); if(cur==='phude') prev(); }
  function stR(k,a,b){ return stp(k,a,b,RNG[k].t(rget(RNG[k]))); }

  /* ---- a word at the top, for what goes wrong or needs doing ---- */
  var toT=0; function toast(t,bad,ms){ var o=$('n1Toast'); if(o) o.remove(); clearTimeout(toT); if(!t) return; o=document.createElement('button'); o.type='button'; o.id='n1Toast'; o.className='n1-toast'+(bad?' err':''); o.setAttribute('role','status'); o.textContent=t; o.onclick=function(){ o.remove(); }; document.body.appendChild(o); toT=setTimeout(function(){ o.remove(); },ms||5000); }
  new MutationObserver(function(){ var k=$('hsStatus').dataset.s, t=$('hsStatusTxt').textContent; if((k==='err'||k==='warn')&&t&&cur!=='noimay') toast(t,k==='err',7000); }).observe($('hsStatus'),{attributes:true,childList:true,subtree:true,characterData:true});
  function psTxt(){ var m=$('hsPsMsg'); return m&&!m.hidden?{t:m.textContent.trim(),bad:/err|warn/.test(m.className)}:null; }

  /* ---- 1. the first screen ---- */
  var want=false, mine=false, busy=false, lost=false, WH=A.load('n1Where','');
  function game(){ return (($('hsGame')||{}).value||'').trim(); }
  function regHost(){ return (PS.hosts||[]).filter(function(h){ return h.registered; })[0]; }
  function known(){ return !!regHost()||!!(PS.acc&&(PS.acc.hosts||[]).length); }
  function hasTv(){ return !!(N.tvIp()||N.tvCode().length>=4); }
  function where(){ return WH||(hasTv()?'tv':'ip'); }
  DRAW.home=function(o){
    var ok=known(), h=regHost(), on=h&&h.state!=='offline';
    var t='<div class="n1-top"><div class="n1-logo">Hóng <span>Sub</span></div><span class="n1-pill'+(lost?' bad':ok&&on?' ok':'')+'"><i></i><span>'+(lost?'Mất kết nối':ok?(on?'Đã thấy máy':'Máy đang tắt'):'Chưa nối máy')+'</span></span></div>';
    if(lost){ t+='<div class="n1-ask">Ủa, máy đâu mất rồi?</div>'+ans(ART.boxl,busy?'Đang nối lại':'Nối lại ngay!',busy?'App đang tự nối lại với máy':'Chạm để nối lại với máy',{k:'play',busy:busy})
      +'<div class="n1-bx"><div class="n1-r">'+lab('Game của bạn vẫn chạy','Chỉ phụ đề tạm dừng, bạn cứ chơi tiếp trên TV')+'</div><div class="n1-r">'+lab('Hay bị mất kết nối?','Để iPhone gần cục Wi-Fi, hoặc hạ chất lượng hình trong Máy và tài khoản')+'</div></div><div class="n1-sp"></div><button class="n1-bt" type="button" data-k="unlost">Dừng dịch</button>'; }
    else if(!ok){ t+='<div class="n1-ask">Máy chơi game đâu rồi?</div>'+ans(ART.pad,'Nối máy đã!','App tự tìm máy trong Wi-Fi nhà bạn',{k:'join',wide:1})
      +'<div class="n1-bx"><div class="n1-r">'+lab('<span style="font-weight:400;font-size:15px">Bật máy chơi game, để chung Wi-Fi với iPhone rồi chạm vào ô vàng.</span>')+'</div></div><button class="n1-ln" type="button" data-k="demo" style="margin-top:14px">Xem thử, chưa cần máy chơi game</button>'; }
    else { t+='<div class="n1-ask">'+(busy?'Đợi chút nhé':'Sẵn sàng chơi chưa?')+'</div>'+ans(ART.pad,busy?'Đang nối':'Chơi luôn!',busy?esc((psTxt()||{}).t||'Đang nối với '+((h&&h.name)||'máy')):esc((game()||'Game nào cũng được')+(where()==='tv'?', phụ đề trên TV':', phụ đề trên iPhone')),{k:'play',wide:1,busy:busy})
      +'<div class="n1-wh"><span>Hiện phụ đề ở</span><span class="n1-sg"><button type="button" data-k="wh" data-w="ip" aria-pressed="'+(where()==='ip')+'">iPhone</button><button type="button" data-k="wh" data-w="tv" aria-pressed="'+(where()==='tv')+'">TV</button></span></div>'
      +'<div class="n1-two"><button type="button" data-go="kho"><small>Game</small><b>'+esc(game()||'Tự nhận')+'</b></button><button type="button" data-go="giong"><small>Đọc to phụ đề</small><b>'+($('hsSpeak').checked?'Đang bật':'Đang tắt')+'</b></button></div>'; }
    if(!lost) t+=noteErr();
    o.innerHTML=t; };
  function noteErr(){ var m=psTxt(); return m&&m.bad&&!busy?'<p class="n1-nt err" role="status">'+esc(m.t)+'</p>':''; }
  KEY.wh=function(b){ setWhere(b.dataset.w); };
  /* where the Vietnamese shows: the TV's address is put aside while "iPhone" is chosen, and given back for "TV" */
  function setWhere(w){
    if(w==='tv'){ var k=A.load('n1Tv',null); if(!hasTv()&&k&&(k.ip||k.code)){ if($('hsTvIp')) setVal('hsTvIp',k.ip||''); A.save('tvip',k.ip||''); if(k.code) setVal('hsTv',k.code); if(k.ip) N.tvUse(k.ip); } if(!hasTv()){ go('tv'); return; } setCk('hsPsWatch',true); N.mute(true); }
    else { if(hasTv()) A.save('n1Tv',{ip:N.tvIp(),code:N.tvCode()}); try{ N.tvBye(); }catch(e){} if($('hsTvIp')) setVal('hsTvIp',''); A.save('tvip',''); setVal('hsTv',''); setCk('hsPsWatch',false); N.mute(false); }
    WH=w; A.save('n1Where',w); redraw(); }
  /* the drawn scene is read and translated like a game; with no translator on this iPhone (its language files not fetched, iOS below 18) our own sample lines show, and the screen says so */
  KEY.demo=function(){ var T=window.hsAppleTr, st=function(){ return T.state().catch(function(){ return ''; }); };
    var run=function(s){ mine=true; want=true; var r=S.region&&JSON.parse(JSON.stringify(S.region)); $('hsDemo').click(); S.offlineDemo=s!=='installed'&&S.offlineDemo; demoR=r; };
    st().then(function(s){ if(s==='supported') window.hsB1.pack(function(){ st().then(run); }); else run(s); }); };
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
    +'<button class="n1-ln" type="button" data-go="safari">Không đăng nhập được? Mở bằng Safari</button><button class="n1-ln" type="button" data-k="demo">Xem thử, chưa cần máy chơi game</button>'; };
  function afterLogin(r){ if(!r||!r.ok) return false; stack=[]; N.refresh().then(function(){ go(known()&&regHost()?'home':'noimay'); }); return true; }
  KEY.login=function(){ var o=PG.dangnhap.firstChild; if(o._b) return; o._b=1; redraw(); N.login().then(function(){ o._b=0; if(PS.acc&&PS.acc.loggedIn) afterLogin({ok:true}); else redraw(); },function(){ o._b=0; redraw(); }); };
  DRAW.safari=function(o){ o.innerHTML=top('','Bước 1 trong 3')+'<div class="n1-ask">Còn cách nào khác không?</div>'+ans('','Có, bằng Safari','Đăng nhập xong thì dán địa chỉ về đây')
    +'<div class="n1-bx">'+stepRow(1,'Mở trang của Sony, đăng nhập','Chạm nút bên dưới, Safari sẽ mở')+stepRow(2,'Chép địa chỉ trang cuối','Trang gần như trống. Chạm giữ thanh địa chỉ, chọn Sao chép')+stepRow(3,'Quay lại đây rồi dán','Chỉ dán địa chỉ, không dán mật khẩu')+'</div>'
    +'<button class="n1-bt" type="button" data-k="sfOpen">Mở trang Sony bằng Safari</button><label class="n1-fl" for="nSf">Dán địa chỉ vào đây</label><input class="n1-fd" id="nSf" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="https://"><p class="n1-nt err" id="nSfE"></p><button class="n1-bt y" type="button" data-k="sfGo">Tiếp tục</button>'; };
  KEY.sfOpen=function(){ DPS().loginBrowser().then(function(r){ if(r&&r.ok) afterLogin(r); }); };
  KEY.sfGo=function(){ var u=$('nSf').value.trim(); if(!u) return; $('nSfE').textContent=''; DPS().loginCancel(); DPS().loginUrl(u).then(function(r){ if(!afterLogin(r)) $('nSfE').textContent=r&&r.err==='url'?'Địa chỉ chưa đúng: cần địa chỉ có chữ redirect?code=':'Chưa đăng nhập được. Mở lại trang Sony rồi làm lại nhé.'; }); };
  var FM={st:'',pick:null,err:''};
  DRAW.noimay=function(o){
    var L=(PS.hosts||[]).filter(function(h){ return h.state!=='offline'; }), h=FM.pick&&L.filter(function(x){ return x.id===FM.pick; })[0]||L.filter(function(x){ return !x.registered; })[0]||L[0];
    if(FM.st==='find'){ o.innerHTML=top('','Bước 2 trong 3')+'<div class="n1-ask">Máy chơi game đâu rồi?</div>'+ans(ART.box,'Đang tìm','Tìm trong Wi-Fi nhà bạn',{busy:1}); return; }
    if(!h){ o.innerHTML=top('','Bước 2 trong 3')+'<div class="n1-ask">Alo, có máy nào không?</div>'+ans(ART.boxx,'Chưa thấy máy!','Xem 3 chỗ này rồi tìm lại')
      +'<div class="n1-bx">'+stepRow(1,'Bật máy và bật Chơi từ xa','Trên máy: Cài đặt, Hệ thống, Chơi từ xa')+stepRow(2,'Chung một Wi-Fi','iPhone và máy cùng mạng nhà')+stepRow(3,'Cho phép Mạng cục bộ','Chưa cho phép thì app không thấy máy')+'</div><button class="n1-bt d" type="button" data-k="ios">Mở Cài đặt iPhone</button><button class="n1-bt y" type="button" data-k="find">Tìm lại</button><button class="n1-ln" type="button" data-k="ip">Tự nhập địa chỉ IP của máy</button>'; return; }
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
  DRAW.tv=function(o){ if(o._ok) return; o._ok=1; PG.tv.classList.add('n1-tv'); o.innerHTML=top('','')+'<div class="n1-ask">Xem màn nhỏ hay màn lớn?</div>'+ans('','Lên TV luôn!','Phụ đề Việt nằm ngay trên hình game')+'<div id="nTvH"></div><div class="n1-sp"></div><button class="n1-bt y" type="button" data-k="tvok">Xong</button><button class="n1-ln" type="button" data-k="tvno">Để sau, xem phụ đề trên iPhone</button>';
    var t=$('hsTvSec'); if(t){ $('nTvH').appendChild(t); [['android','Android','Sony, TCL...'],['lg','LG','webOS'],['samsung','Samsung','Tizen']].forEach(function(x){ var b=t.querySelector('#hsTvType [data-k='+x[0]+']'); if(b){ b.querySelector('b').textContent=x[1]; b.querySelector('small').textContent=x[2]; } }); } };
  /* "Cách tải app lên TV": its box belonged to the old pages and never showed here */
  document.addEventListener('click',function(e){ var b=e.target.closest&&e.target.closest('[data-tvguide]'); if(!b) return; e.stopPropagation(); e.preventDefault();
    sheet('Tải app lên TV','<p class="n1-nt" style="margin-top:0">Dành cho TV, box chạy Android TV hoặc Google TV.</p><ol class="n1-ol"><li>Trên TV mở <b>CH Play</b>, tìm và cài app <b>Downloader</b> của AFTVnews.</li><li>Mở Downloader, gõ <b>honggame.store/tv</b> rồi bấm <b>Go</b>.</li><li>Tải xong bấm <b>Cài đặt</b>. TV hỏi thì bật <b>Cho phép cài app từ Downloader</b> rồi bấm lại.</li><li>Mở app <b>Hóng Sub TV</b>, bấm <b>Cho phép hiện trên app khác</b>, rồi <b>Bật phụ đề</b>.</li><li>Quay lại đây bấm <b>Tìm TV</b>.</li></ol>'); },true);
  function tvIn(){ A.save('n1TvAsked',1); }
  KEY.tvok=function(){ if(hasTv()){ WH=''; setWhere('tv'); stack=[]; go('home'); } else toast('Chưa nối TV nào. Làm xong các bước ở trên rồi bấm Xong.',true); };
  KEY.tvno=function(){ setWhere('ip'); stack=[]; go('home'); };
  /* the console asks for its own passcode */
  setInterval(function(){ if(PS.pinWait&&!$('n1Pass')){ var c=sheet('Máy có mã khóa','<p class="n1-nt" style="margin-top:0">Nhập mã khóa 4 số của người dùng trên máy chơi game.</p><input class="n1-fd pin" id="n1Pass" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="0000"><button class="n1-bt y" type="button" data-s="ok">Mở khóa</button>',function(k,b,cl){ if(k!=='ok') return; var v=$('n1Pass').value.replace(/\D/g,''); if(v.length<4) return; PS.pinWait=false; PS.t0=Date.now(); DPS().input('p '+v); cl(); }); } },700);

  /* ---- 3. the play screen ---- */
  var bar=document.createElement('div'); bar.className='n1-bar'; bar.innerHTML='<div class="a"><button type="button" data-p="out" aria-label="Trở về">'+ART.back+'</button><button type="button" class="tx" data-p="stop">Dừng dịch</button></div><div class="b"><button type="button" data-p="spk" aria-label="Đọc to">'+ART.spk+'</button><button type="button" data-p="aa" aria-label="Cỡ chữ">'+ART.aa+'</button><button type="button" data-p="reg" aria-label="Vùng dịch">'+ART.reg+'</button><button type="button" data-p="pad" aria-label="Tay cầm ảo">'+ART.gp+'</button><button type="button" data-p="set" aria-label="Cài đặt">'+ART.set+'</button></div>';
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
    if(k==='out'){ window.hsFullOff(); }
    else if(k==='stop') stop();
    else if(k==='spk') spkSheet();
    else if(k==='aa') sizeSheet();
    else if(k==='reg') edit(true);
    else if(k==='pad') padOn(!padUp());
    else if(k==='off'){ var d=$('hsDarkBtn'); if(d) d.click(); }
    else if(k==='set'){ window.hsFullOff(); go('set'); } }
  bar.addEventListener('click',function(e){ var b=e.target.closest('[data-p]'); if(!b) return; e.stopPropagation(); wake(); act(b.dataset.p); });
  $('nHide').addEventListener('click',function(){ padOn(false); });
  $('nZoom').addEventListener('click',function(){ $('hsStFs').click(); });
  $('nTl').addEventListener('click',function(e){ var b=e.target.closest('[data-p]'); if(b) act(b.dataset.p); });
  $('nStop').addEventListener('click',function(){ stop(); });
  function stop(){ mine=false; want=false; lost=false; window.hsFullOff(); if(S.running) A.stop(); if(PS.host) $('hsPsEnd').click(); else if(S.demo){ S.demo.stop(); N.noStream(); } if(demoR){ S.region=demoR; A.save('region',demoR); demoR=null; } S.offlineDemo=false; stack=[]; setTimeout(function(){ go('home'); },80); }
  function pill(c,t){ var p=$('nPill'); p.className='n1-pill '+c; p.lastChild.textContent=t; }
  function sync(){
    $('nGame').textContent=S.demo?(S.offlineDemo?'Xem thử (câu mẫu)':'Xem thử'):game()||'Đang chơi';
    var tv=where()==='tv'&&hasTv(); if(!S.running) pill('','Chưa dịch'); else if(tv) pill(N.tvOn()?'ok':'',N.tvOn()?'Đang hiện trên TV':'Đang tìm TV'); else pill('ok','Đang dịch');
    var tl=$('nTl'), L=[['spk',ART.spk,'Đọc to',$('hsSpeak').checked],['aa',ART.aa,'Cỡ chữ'],['reg',ART.reg,'Vùng']]; if(!S.demo&&!tv) L.push(['pad',ART.gp,'Tay cầm',padUp()]); L.push(['off',ART.off,'Tắt màn']);
    var h=L.map(function(x){ return '<button type="button" data-p="'+x[0]+'"'+(x.length>3?' aria-pressed="'+!!x[3]+'"':'')+'>'+x[1]+x[2]+'</button>'; }).join(''); if(tl._h!==h){ tl._h=h; tl.innerHTML=h; tl.style.gridTemplateColumns='repeat('+L.length+',minmax(0,1fr))'; }
    $('nStop').textContent=S.running?'Dừng dịch':'Bắt đầu dịch'; $('nStop').classList.toggle('y',!S.running);
    nav.classList.toggle('live',live()); bar.querySelector('[data-p=spk]').setAttribute('aria-pressed',$('hsSpeak').checked); bar.querySelector('[data-p=pad]').hidden=!!S.demo||tv; bar.querySelector('[data-p=stop]').textContent=S.running?'Dừng dịch':'Bắt đầu dịch';
    stage.classList.toggle('n1-vp',padUp()); }
  $('nStop').addEventListener('click',function(e){ },true);
  var _stop=stop; stop=function(){ if(!S.running&&live()){ A.start(); setTimeout(sync,200); return; } _stop(); };
  /* the lines: the English in the white bubble, the Vietnamese in the yellow one, the line before above them */
  function line(){ var v=$('hsVi'), ph=v.classList.contains('placeholder'), t=ph?'':v.textContent.trim(), en=$('hsEn').textContent.trim();
    if(t){ $('nVi').innerHTML=v.innerHTML; if(en) $('nEn').textContent=en; $('nEn').hidden=!en; var p=(S.hist||[])[1]; $('nPre').innerHTML=p&&p.vi?'<small lang="en">'+esc(p.en)+'</small><div>'+esc(p.vi)+'</div>':''; }
    else if(!$('nVi').textContent){ $('nEn').textContent='Đang chờ câu thoại'; $('nVi').textContent='Phụ đề Việt sẽ hiện ở đây'; } }
  new MutationObserver(line).observe($('hsVi'),{childList:true,subtree:true,characterData:true}); line();
  /* the picture comes and goes */
  var wasLive=false; function tick(){
    var l=live(); if(l!==wasLive){ wasLive=l; if(l){ lost=false; $('nVi').textContent=''; line(); stack=[]; go('home'); } else { sleep(); if(mine&&!PS.retrying&&want){ lost=true; } if(cur==='home') go('home'); } }
    if(l&&want&&!S.running&&(S.demo||PS.frames>0)){ want=false; A.start(); want=true; }
    if(l&&S.running) mine=true;
    if(l) sync(); else if(cur==='home'&&!H.classList.contains('n1-ed')){ var sg=[busy,lost,known(),(regHost()||{}).state,game(),where(),$('hsSpeak').checked,(psTxt()||{}).t].join('|'); if(sg!==tick.s){ tick.s=sg; redraw(); } } }
  setInterval(tick,400);

  /* ---- sheets ---- */
  function sheet(t,h,f,clear){ var o=document.createElement('div'); o.className='n1-sheet'+(clear?' clear':''); o.setAttribute('role','dialog'); o.setAttribute('aria-modal','true'); o.innerHTML='<div class="bd"><h2><span>'+t+'</span><button type="button" data-s="x">Xong</button></h2>'+h+'</div>'; document.body.appendChild(o);
    var c=function(){ o.remove(); }; o.addEventListener('click',function(e){ if(e.target===o) return c(); var b=e.target.closest('[data-s],[data-st]'); if(!b) return; if(b.dataset.s==='x') return c(); if(b.dataset.st) return step(b.dataset.st,+b.dataset.d); f&&f(b.dataset.s,b,c); }); return c; }
  /* read aloud: off, on the iPhone, on the TV, or both */
  function spkNow(){ return !$('hsSpeak').checked?'off':N.where(); }
  function spkRows(d){ var w=spkNow(), tv=hasTv(), net=S.tvType!=='android'; return [['off','Tắt đọc',''],['pc','Trên iPhone','Giọng tiếng Việt có sẵn của iPhone'],['tv','Trên TV',tv?(net?'TV không có giọng Việt thì lấy giọng Google':'Giọng có sẵn của TV'):'Nối TV trước'],['both','Cả iPhone và TV','']].map(function(x){ return '<button class="n1-r" type="button" role="radio" aria-checked="'+(w===x[0])+'" '+d+'="spkw" data-w="'+x[0]+'">'+lab(x[1],x[2])+'<span class="n1-rd"></span></button>'; }).join(''); }
  function spkSet(w){ if(w!=='off'&&w!=='pc'){ if(!hasTv()){ toast('Chưa nối TV. Vào Cài đặt, TV để nối trước.',true,4000); return; } if(S.tvType!=='android'&&!G.srv()){ toast('Đang để Không gửi nên TV chưa đọc được. Đổi ở Cài đặt, Dữ liệu gửi đi.',true,5000); return; } }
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
  function gcard(e){ var c=N.colors(e); return '<button class="n1-gm" type="button" data-k="game" data-n="'+esc(e.n)+'"><i style="background:'+c[0]+'">'+esc(String(e.n).replace(/^(The|Marvel's|A) /,'').charAt(0))+'</i><span><b>'+esc(e.n)+'</b><small>Có sẵn bản dịch</small></span></button>'; }
  DRAW.kho=function(o){ var c=game(), L=[]; try{ L=N.games(); }catch(e){} var has=c&&L.some(function(e){ return norm(e.n)===norm(c); });
    if(!o._ok){ o._ok=1; o.innerHTML='<div class="n1-top"><h1 style="margin:0 4px">Kho game</h1><span style="font-size:14px;font-weight:600;color:#FFC400">Miễn phí</span></div><div class="n1-se">'+ART.find+'<input class="n1-fd" id="nQ" type="search" enterkeyhint="search" autocomplete="off" placeholder="Tìm game bạn đang chơi" aria-label="Tìm game bạn đang chơi"></div><div id="nKh"></div>'; $('nQ').addEventListener('input',function(){ kq=this.value; khoL(); }); }
    khoL();
    function khoL(){ var q=norm(kq), l=L.filter(function(e){ return !q||norm(e.n).indexOf(q)>=0; }), t='';
      if(!q&&c) t+='<div class="n1-ans" style="margin-top:12px"><span class="tx"><small style="margin:0">Đang chơi</small><b style="font-size:38px;margin-top:26px">'+esc(c)+'</b><small>'+(has?'Có sẵn bản dịch, chữ Việt hiện ngay':'App dịch ngay khi phụ đề hiện')+'</small></span></div><button class="n1-ln" type="button" data-k="nogame" style="margin-top:28px;width:100%">Bỏ chọn, để app tự nhận game</button>';
      t+='<div class="n1-gt">'+(q?(l.length?'Tìm thấy '+l.length+' game':'Chưa có trong kho'):'Có sẵn bản dịch')+'</div>'+(G.srv()?'':'<div class="n1-bx" style="margin-bottom:10px"><button class="n1-r" type="button" data-k="consent">'+lab('Đang để Không gửi','Muốn dùng bản dịch có sẵn thì app phải hỏi máy chủ Hóng Sub. Chạm để đổi')+'</button></div>')
        +l.slice(0,60).map(gcard).join('')+(q&&!l.length?'<button class="n1-gm" type="button" data-k="game" data-n="'+esc(kq.trim())+'"><i style="background:#30343D">+</i><span><b>Chơi '+esc(kq.trim())+'</b><small>App dịch ngay khi phụ đề hiện</small></span></button>':'')
        +'<div class="n1-bx"><div class="n1-r">'+lab('<span style="font-weight:400;font-size:15px">Game không có trong kho vẫn chơi được, app dịch ngay khi phụ đề hiện và lưu lại trên iPhone, lần sau hiện nhanh hơn.</span>')+'</div></div>';
      $('nKh').innerHTML=t; } };
  KEY.game=function(b){ N.pick(b.dataset.n); kq=''; if($('nQ')) $('nQ').value=''; toast('Đã chọn '+b.dataset.n,false,1800); go('home'); };
  KEY.nogame=function(){ setVal('hsGame',''); draw('kho'); };
  KEY.consent=function(){ B1.consent(true); };

  /* ---- 6. settings ---- */
  DRAW.set=function(o){ var h=regHost();
    o.innerHTML='<h1 style="margin-top:4px">Cài đặt</h1>'+grp('Dịch và đọc',nv('phude','Phụ đề','Kiểu, cỡ chữ, màu')+nv('vung','Vùng dịch',S.zones.length?S.zones.length+' vùng thêm':'Chưa thêm vùng')+nv('menu','Dịch menu, bản đồ',$('hsFsLive').checked?'Đang bật':'Đang tắt')+nv('giong','Giọng đọc, nhân vật',$('hsSpeak').checked?'Đang bật':'Đang tắt')+nv('ma','Mã Gemini, Groq',N.gKeys().length+N.qKeys().length?(G.ai()?'Đang dùng':'Đang tắt'):'Không bắt buộc')+nv('gamenay','Chỉ dẫn cho game',game()||'Chưa chọn game')+nv('nangcao','Nâng cao','')+'<button class="n1-r" type="button" data-k="pack">'+lab('Gói dịch tiếng Việt')+'<span class="v">Của Apple</span></button>')
      +grp('Thiết bị',nv('may','Máy và tài khoản',h?h.name:'Chưa nối')+nv('tv','TV',hasTv()?({android:'Android TV',lg:'LG',samsung:'Samsung'}[S.tvType]||'Đã nối'):'Chưa nối'))
      +grp('Khác','<button class="n1-r" type="button" data-k="consent">'+lab('Dữ liệu gửi đi')+'<span class="v">'+(G.srv()?'Đang cho phép':'Không gửi')+'</span></button>'+nv('hotro','Hỗ trợ, báo lỗi')+'<button class="n1-r" type="button" data-k="rt">'+lab('Chính sách riêng tư')+'</button><button class="n1-r" type="button" data-k="nm">'+lab('Nguồn mở và bản quyền')+'<span class="v">Phiên bản '+esc(String((window.HSIOS&&HSIOS.ver)||'').split(' ')[0])+'</span></button>'); };
  KEY.pack=function(){ B1.pack(); }; KEY.rt=function(){ B1.privacy(); }; KEY.nm=function(){ B1.sources(); };
  G.on(function(){ redraw(); });
  /* the subtitles */
  function prev(){ var p=$('nPvT'); if(!p) return; var F=A.fonts[$('dkFont').value]||{}, c=document.querySelector('#dkColor button.on'), k=N.subStyle(), bg=k==='above'?rget(RNG.bg):100; p.style.cssText='font-family:'+String(F.css||'').replace(/"/g,"'")+';font-weight:700;color:'+(c?c.dataset.c:'#fff')+';font-size:'+Math.round(+$('hsSize').value*.68)+'px;background:'+(k==='erase'?'none':'rgba(0,0,0,'+bg/100+')')+';text-shadow:0 1px 3px #000'; }
  DRAW.phude=function(o){ var k=N.subStyle(), F=A.fonts[$('dkFont').value]||{n:''}, on=document.querySelector('#dkColor button.on');
    o.innerHTML=top('Phụ đề')+'<div class="n1-pv">'+ART.scene+'<p><span id="nPvT">Chèo nhanh lên, sắp tới rồi!</span></p></div>'
      +grp('Chữ',stR('size','Cỡ chữ','28 là bằng chữ trong game')+'<button class="n1-r" type="button" data-k="font">'+lab('Kiểu chữ')+'<span class="v" style="font-size:16px;font-weight:600;color:#F4F1EA">'+esc(F.n.replace(/\s*\(.*\)$/,''))+' ›</span></button>'
        +'<div class="n1-r">'+lab('Màu chữ')+'<span class="n1-cl">'+[['#FFFFFF','trắng'],['#FFC400','vàng'],['#B8F2A6','xanh lá'],['#5BD6FF','xanh dương']].map(function(c){ return '<button type="button" aria-label="Chữ màu '+c[1]+'" data-k="col" data-c="'+c[0]+'" aria-pressed="'+!!(on&&on.dataset.c.toUpperCase()===c[0])+'"><i style="background:'+c[0]+'"></i></button>'; }).join('')+'</span></div>'
        +(k==='above'?stR('bg','Độ đậm nền'):'')+tog('hsLines','Xuống dòng giống phụ đề gốc')+stR('hold','Giữ chữ','0 là giữ tới câu sau'))
      +grp('Kiểu hiện',[['above','Hiện phía trên','Không che, vẫn thấy câu tiếng Anh'],['band','Dải nền che chữ gốc','Nền đen che câu tiếng Anh'],['erase','Xóa chữ gốc, không nền','Chữ Việt nằm đúng chỗ câu tiếng Anh']].map(function(x){ return '<button class="n1-r" type="button" role="radio" aria-checked="'+(k===x[0])+'" data-k="style" data-s1="'+x[0]+'">'+lab(x[1],x[2])+'<span class="n1-rd"></span></button>'; }).join(''))
      +'<button class="n1-bt" type="button" data-k="edit">Kéo chỗ đặt phụ đề</button><button class="n1-bt d" type="button" data-k="def">Đưa về mặc định</button>'; prev(); };
  KEY.font=fontSheet; KEY.col=function(b){ var x=document.querySelector('#dkColor button[data-c="'+b.dataset.c+'"]'); if(x) x.click(); draw('phude'); }; KEY.style=function(b){ N.styleSet(b.dataset.s1); setTimeout(redraw,60); }; KEY.edit=function(){ edit(true); };
  KEY.def=function(){ $('dkDefaults').click(); if(A.setScan) A.setScan(250); N.styleSet('band'); setTimeout(redraw,80); };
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
  DRAW.menu=function(o){ o.innerHTML=top('Dịch menu, bản đồ')+'<p class="n1-nt">Ngoài phụ đề, app dịch thêm những chữ này trong game.</p>'+grp('',tog('hsFsLive','Tự dịch chữ trên màn hình','Menu, nhiệm vụ, hướng dẫn, tin nhắn')+tog('hsMapTr','Dịch cả bản đồ','Đi kèm mục trên, giữ nguyên địa danh')+tog('hsMicMenu','Dịch menu bằng nút mic','Không bắt buộc, chỉ tay cầm có nút mic'))+pick2()+'<button class="n1-bt d" type="button" data-k="menunow">Dịch menu đang mở trong game</button>'+grp('Khi nào dịch',tog('hsGuard','Chỉ dịch khi đang chơi','Tự nghỉ ở màn hình chính của máy')); bind(o); };
  /* 29/12/2026 (shop: "dựng lại đầy đủ tính năng của bảng mới"): the engine's finer settings, each with a place of its own */
  function pick(id,a,b){ var e=$(id); if(!e) return ''; return '<label class="n1-r">'+lab(a,b)+'<select class="n1-sel" data-sel="'+id+'">'+[].map.call(e.options,function(x){ return '<option value="'+esc(x.value)+'"'+(x.value===e.value?' selected':'')+'>'+esc((SHORT[id]||{})[x.value]||x.textContent)+'</option>'; }).join('')+'</select></label>'; }
  function area(id,a,b){ var e=$(id); return e?'<label class="n1-fl" for="n_'+id+'">'+a+'</label><textarea class="n1-fd n1-ta" id="n_'+id+'" data-ta="'+id+'" rows="4" placeholder="'+esc(b)+'">'+esc(e.value)+'</textarea>':''; }
  var SHORT={hsAbvN:{auto:'Tự động','0':'Sát câu tiếng Anh','2':'Chừa 2 dòng','3':'Chừa 3 dòng'},hsFsMode:{auto:'Tự động',all:'Dịch hết',sent:'Chỉ dịch câu'},hsStyle:{'':'Theo game',modern:'Đời thường',street:'Đường phố',military:'Quân đội',wuxia:'Kiếm hiệp',japan:'Samurai',fantasy:'Giả tưởng',scifi:'Viễn tưởng',anime:'Anime',western:'Cao bồi'}};
  function bind(o){ [].forEach.call(o.querySelectorAll('[data-sel]'),function(e){ e.addEventListener('change',function(){ setVal(e.dataset.sel,e.value); }); }); [].forEach.call(o.querySelectorAll('[data-ta]'),function(e){ e.addEventListener('change',function(){ setVal(e.dataset.ta,e.value); }); });
    [].forEach.call(o.querySelectorAll('[data-col]'),function(e){ e.addEventListener('input',function(){ setVal(e.dataset.col,e.value); }); }); }
  DRAW.nangcao=function(o){ var k=N.subStyle();
    o.innerHTML=top('Cài đặt nâng cao')+'<p class="n1-nt">Để nguyên là dùng tốt. Chỉ chỉnh khi bạn cần.</p>'
      +grp('Cách dịch',pick('hsLang','Chữ trong game','Ngôn ngữ của phụ đề gốc')+pick('hsStyle','Phong cách dịch','Dùng khi có mã Gemini hoặc Groq')+tog('dkFree','Hết mã thì dùng gói của Apple','Phụ đề không bị ngắt giữa chừng'))
      +grp('Phụ đề',(k==='above'?pick('hsAbvN','Chỗ đứng câu Việt'):'')+tog('hsShowEn','Hiện câu tiếng Anh','Ở màn chơi cầm dọc')+tog('hsSubSpot','Khung ôm sát chữ gốc')+stR('wid','Độ rộng khung')+stR('hgt','Độ cao khung nền'))
      +grp('Bản dịch có sẵn',tog('hsTmFit','Chỉnh câu theo cài đặt của tôi','Phong cách, xưng hô, từ điển riêng')+tog('hsTmShare','Góp câu dịch vào kho chung','Người chơi khác dùng lại được. Chỉ góp khi bạn đã chọn Đồng ý gửi'))
      +grp('Câu đã lưu trên iPhone','<div class="n1-r">'+lab('<span id="nKept">Đang đếm</span>','App lưu câu đã dịch khi bạn chơi, lần sau hiện nhanh hơn')+'</div><button class="n1-r" type="button" data-k="keptdel">'+lab('Xóa câu đã lưu')+'</button>')
      +grp('Âm thanh',tog('hsBtKeep','Giữ loa Bluetooth luôn thức','Không mất đầu câu khi đọc to')); bind(o); keptN(); };
  function keptN(){ window.hsKept.count().then(function(x){ var e=$('nKept'); if(e) e.textContent=x.n?x.n.toLocaleString('vi-VN')+' câu, '+(x.mb<0.1?'dưới 0,1':x.mb.toFixed(1).replace('.',','))+' MB':'Chưa có câu nào'; }); }
  KEY.keptdel=function(b){ var l=b.querySelector('.l')||b; if(!b._ask){ b._ask=1; l.textContent='Chạm lần nữa để xóa hết'; setTimeout(function(){ if(b._ask){ b._ask=0; l.textContent='Xóa câu đã lưu'; } },4000); return; }
    b._ask=0; window.hsKept.clear().then(function(){ l.textContent='Xóa câu đã lưu'; toast('Đã xóa câu đã lưu',false,1800); keptN(); }); };
  DRAW.gamenay=function(o){ var g=game(); o.innerHTML=top(g?esc(g):'Game đang chơi')+(g?'<p class="n1-nt">Chỉ dẫn riêng cho game này. Dùng khi dịch bằng mã Gemini hoặc Groq.</p>'+area('hsNotes','Nhân vật và cách xưng hô','Ví dụ: Bond gọi M là bà, xưng tôi')+area('hsGloss','Từ điển riêng','Ví dụ: safe = két sắt')+area('hsRules','Luật dịch riêng','Ví dụ: giữ nguyên tên vũ khí'):'<p class="n1-nt">Chọn game trong Kho game trước, rồi quay lại đây.</p><button class="n1-bt y" type="button" data-go="kho">Mở Kho game</button>'); bind(o); };
  KEY.menunow=function(){ if(!live()){ toast('Bấm Chơi luôn trước, mở menu trong game rồi bấm lại.',false,4000); return; } stack=[]; go('home'); setTimeout(function(){ $('hsMenuBtn').click(); },150); };
  DRAW.giong=function(o){ var c=N.cast(), ks=Object.keys(c);
    o.innerHTML=top('Giọng đọc và nhân vật')+grp('Đọc to phụ đề',spkRows('data-k'))+grp('',stR('rate','Tốc độ đọc')+stR('vol','Âm lượng trên iPhone')+(hasTv()?stR('tvv','Âm lượng trên TV'):'')+tog('hsFit','Đọc kịp lời nhân vật','Câu dài thì tự đọc nhanh hơn'))+'<button class="n1-bt" type="button" data-k="hear">Nghe thử</button><p class="n1-nt">Muốn giọng hay hơn: mở Cài đặt của iPhone, vào Trợ năng, Nội dung được đọc, Giọng nói, rồi tải giọng Tiếng Việt bản nâng cao.</p>'
      +grp('Nhân vật'+(game()?' trong '+esc(game()):''),tog('hsCastAuto','Mỗi nhân vật một giọng','Khác nhau độ trầm, bổng')+tog('hsMainOn','Câu của nhân vật chính có màu riêng')+'<label class="n1-r">'+lab('Màu của nhân vật chính')+'<input type="color" class="n1-co" data-col="hsMainCol" value="'+esc($('hsMainCol').value)+'"></label>'+ks.slice(0,40).map(function(k){ var x=c[k]; return '<div class="n1-r"><span style="flex:none;width:40px;height:40px;border-radius:14px;display:grid;place-items:center;color:#111;font-weight:700;background:'+esc(x.c||'#FFC400')+'">'+esc(String(x.n||'?').charAt(0).toUpperCase())+'</span>'+lab(esc(x.n))+'<span class="n1-sg" style="flex:none"><button type="button" data-k="sex" data-n="'+esc(k)+'" data-g="male" aria-pressed="'+(x.g==='male')+'">Nam</button><button type="button" data-k="sex" data-n="'+esc(k)+'" data-g="female" aria-pressed="'+(x.g==='female')+'">Nữ</button></span></div>'; }).join(''))
      +'<p class="n1-nt">Tên nhân vật tự vào đây khi phụ đề của game có ghi tên người nói.</p>'; bind(o); };
  KEY.hear=function(){ N.sample(); }; KEY.sex=function(b){ N.sex(b.dataset.n,b.dataset.g); redraw(); };
  DRAW.ma=function(o){ o.innerHTML=top('','Không bắt buộc')+'<div class="n1-ask">Có cần mã không?</div>'+ans('','Không cần đâu','Không có mã, app vẫn dịch bình thường')
      +'<div class="n1-fl" style="margin-top:44px"><label for="nK1">Mã Google Gemini</label><button type="button" data-k="u" data-u="https://aistudio.google.com/apikey">Tạo mã miễn phí</button></div><input class="n1-fd" id="nK1" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Dán mã vào đây"><div class="n1-fl"><label for="nK2">Mã Groq</label><button type="button" data-k="u" data-u="https://console.groq.com/keys">Tạo mã miễn phí</button></div><input class="n1-fd" id="nK2" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Dán mã vào đây">'
      +grp('',tog('ai','Cho gửi chữ tới Google và Groq','Chỉ gửi câu phụ đề để dịch. Tắt thì mã không được dùng.',G.ai()))+'<p class="n1-nt">Mã do bạn tự tạo, chỉ lưu trên iPhone này. Hóng Sub không bán mã.</p>';
    [['nK1','hsKeys',N.gKeys],['nK2','hsGroq',N.qKeys]].forEach(function(x){ var e=$(x[0]); e.value=x[2]().join(' '); e.addEventListener('change',function(){ setVal(x[1],e.value.trim().split(/[\s,]+/).join('\n')); if(e.value.trim().length>20&&!G.ai()&&!$('b1Ai')) B1.ai(function(){ redraw(); }); }); }); };
  KEY.u=function(b){ window.open(b.dataset.u,'_blank','noopener'); };
  DRAW.may=function(o){ var a=PS.acc||{}, L=PS.hosts||[], q=$('hsPsQ').value, dot='<span style="flex:none;width:8px;height:8px;border-radius:4px;background:#5BE08A"></span>';
    o.innerHTML=top('Máy và tài khoản')+grp('Tài khoản PlayStation Network',a.loggedIn?'<div class="n1-r">'+lab(esc(a.onlineId||'Tài khoản của bạn'),'Đã đăng nhập')+dot+'</div><button class="n1-r" type="button" data-k="relog">'+lab('Đổi tài khoản')+'</button>':nv('dangnhap','Đăng nhập','Chưa đăng nhập'))
      +grp('Máy chơi game',L.filter(function(h){ return h.registered; }).map(function(h){ return '<div class="n1-r">'+lab(esc(h.name),(h.ps5?'PS5':'PS4')+', '+({ready:'đang bật',standby:'đang nghỉ'}[h.state]||'đang tắt'))+(h.state==='ready'?dot:'')+'<button class="n1-ln" type="button" style="color:#FF9C8A" data-k="forget" data-i="'+esc(h.id)+'">Bỏ</button></div>'; }).join('')+nv('noimay','Nối máy khác')+tog('hsPsWatch','Chỉ xem để dịch','Bạn vẫn chơi bằng tay cầm trên TV')+tog('hsPsAutoWake','Tự bật máy khi mở app')+tog('sound','Phát tiếng game trên iPhone','',!A.load('gameMute',false)))
      +grp('Chất lượng hình trên iPhone',[['1080/60/15000','1080p, 60 hình mỗi giây','Nét và mượt, Wi-Fi khỏe'],['720/30/6000','720p, 30 hình mỗi giây','Đủ để dịch, nên dùng'],['540/30/4000','540p, 30 hình mỗi giây','Wi-Fi yếu']].map(function(x){ return '<button class="n1-r" type="button" role="radio" aria-checked="'+(q===x[0])+'" data-k="ql" data-q="'+x[0]+'">'+lab(x[1],x[2])+'<span class="n1-rd"></span></button>'; }).join(''))
      +(live()&&PS.host?'<button class="n1-bt x" type="button" data-k="cut">Ngắt kết nối máy</button>':''); };
  KEY.relog=function(){ stack=['may']; N.logout().then(function(){ go('dangnhap',true); }); }; KEY.ql=function(b){ setVal('hsPsQ',b.dataset.q); draw('may'); }; KEY.cut=function(){ _stop(); };
  KEY.forget=function(b){ var h=(PS.hosts||[]).filter(function(x){ return x.id===b.dataset.i; })[0]; if(!h) return; sheet('Bỏ '+esc(h.name)+'?','<p class="n1-nt" style="margin-top:0">Lần sau muốn dùng lại thì nhập mã 8 số mới trên máy.</p><button class="n1-bt x" type="button" data-s="ok" style="background:#30343D">Bỏ máy này</button>',function(k,e,c){ if(k!=='ok') return; c(); DPS().forget(h.id).then(function(){ return N.find(); }).then(redraw); }); };
  DRAW.hotro=function(o){ var q=function(a,b){ return '<details style="border-bottom:1px solid #30343D"><summary class="n1-r" style="border:0;cursor:pointer;list-style:none">'+lab(a)+'<span class="v">Xem</span></summary><p class="n1-nt" style="margin:0 18px 14px">'+b+'</p></details>'; };
    o.innerHTML=top('Hỗ trợ, báo lỗi')+'<div class="n1-gt">Báo lỗi</div><textarea class="n1-fd" id="nRp" rows="3" style="margin:0;padding:14px 18px;height:104px;font-size:16px" placeholder="Bạn gặp lỗi gì?" aria-label="Bạn gặp lỗi gì?"></textarea>'+(live()?grp('',tog('hsShotOk','Kèm ảnh hình game','Một ảnh nhỏ lúc này, để shop thấy lỗi ở đâu')):'')+'<button class="n1-bt y" type="button" data-k="rep">Gửi lỗi cho shop</button><p class="n1-nt" id="nRpM" role="status">Gửi kèm đời máy, phiên bản và hoạt động gần nhất của app. Mã Gemini, Groq được che.</p>'
      +grp('Hỏi trực tiếp','<button class="n1-r" type="button" data-k="u" data-u="https://t.me/honggamesub">'+lab('Nhóm Telegram Hóng Sub')+'<span class="v">Mở</span></button><button class="n1-r" type="button" data-k="u" data-u="tel:0949099992">'+lab('Gọi shop')+'<span class="v">0949.099.992</span></button>')
      +grp('Hay gặp',q('Không thấy máy chơi game','Bật máy và bật Chơi từ xa trong Cài đặt, Hệ thống. iPhone và máy chung một Wi-Fi. Vào Cài đặt của iPhone, Quyền riêng tư và Bảo mật, Mạng cục bộ, bật cho Hóng Sub rồi mở lại app.')+q('Không đăng nhập được','Ở màn đăng nhập, bấm Mở bằng Safari rồi dán địa chỉ trang cuối về app. Tắt VPN nếu đang bật.')+q('Chưa dịch được câu nào','Kéo khung vàng trùm đúng dòng phụ đề: mở Cài đặt, Vùng dịch. Kiểm tra game đã bật phụ đề tiếng Anh.')); };
  KEY.rep=function(b){ b.disabled=true; var t=$('nRp').value.trim(); if(t) A.log('khách viết: '+t.replace(/\s+/g,' ').slice(0,600)); $('hsReport').click(); var n=0, i=setInterval(function(){ var m=$('hsReportMsg'), e=$('nRpM'); if(!e){ clearInterval(i); return; } if(/\b(ok|err)\b/.test(m.className)||++n>40){ clearInterval(i); b.disabled=false; e.textContent=/\bok\b/.test(m.className)?'Đã gửi cho shop, cảm ơn bạn!':'Chưa gửi được, thử lại sau hoặc nhắn nhóm Telegram.'; } },300); };

  go('home'); setTimeout(function(){ if(DPS()) N.refresh().then(redraw); },300);
})();
