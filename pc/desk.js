/* Hóng Sub for Windows: page navigation and the settings that only the Windows app has.
   The translating engine (shared with the web page) runs before this file and exposes window.hsApi. */
/* On the web page there is no Windows app behind the page: a stand-in answers for it, and the parts only the
   app can do are hidden by the .dk-only class. */
var UPDTXT='Hóng Sub tự tải, tự cài và mở lại';
window.hsDeskApi=window.hsDesktop||{
  web:true,
  openUrl:function(u){ window.open(u,'_blank','noopener'); },
  sonyRp:function(){ return Promise.resolve({path:''}); }, openSonyRp:function(){ return Promise.resolve({ok:false}); }, windows:function(){ return Promise.resolve([]); },
  sub:function(){}, overlay:function(){}, overlaySize:function(){}, overlayReset:function(){ return Promise.resolve(); }, onOverlay:function(){},
  hotkeys:function(){ return Promise.resolve({keys:{toggle:'Space',full:'T',zones:'N',speak:'R',menu:'M'},state:{}}); }, pauseHotkeys:function(){}, setHotkeys:function(){ return this.hotkeys(); },
  version:function(){ return Promise.resolve('trên web'); },
  update:function(){ return Promise.resolve({}); }, updateInstall:function(){ return Promise.resolve({ok:false,err:'web'}); }
};
(function(){
'use strict';
var $=function(id){return document.getElementById(id);};
var D=window.hsDeskApi, A=window.hsApi;
if(!D||!A) return;
var S=A.S;

/* ---------- pages ---------- */
var TITLES={choi:'Màn hình chơi',game:'Thư viện Việt hóa',vung:'Cài đặt › Vùng dịch',ketnoi:'Kết nối PS5/PS4 và TV',dich:'Cài đặt › Mã AI',giong:'Cài đặt › Giọng đọc & nhân vật',phude:'Cài đặt › Phụ đề',loinoi:'Cài đặt › Lời nhân vật nói',nhanvat:'Cài đặt › Nhân vật',phim:'Cài đặt › Phím tắt',khac:'Hỗ trợ',hoso:'Hồ sơ game thủ',ban:'Bạn bè và tin nhắn',vip:'Gói VIP Hóng Sub'};
var SETP=['dich','phude','loinoi','vung','giong','nhanvat','phim'];
/* Thư viện Việt hóa is in the main menu (10/12/2026, the shop: "Kho việt hóa đem ra ngoài menu chính"). On a phone, Hỗ trợ is a chip
   under Cài đặt (one tab fewer on the bar) */
function inSetP(p){ return SETP.indexOf(p)>=0||(p==='khac'&&document.documentElement.classList.contains('hs-phone')); }
function subOpen(on){ $('dkSub').classList.toggle('open',on); $('dkSetBtn').classList.toggle('open',on); $('dkSetBtn').setAttribute('aria-expanded',on?'true':'false'); }
function go(p){
  if(p==='nhanvat') p='giong';   /* 11/12/2026: Nhân vật nằm chung trang Giọng đọc & nhân vật */
  if(!TITLES[p]) p='choi';
  var inSet=inSetP(p); subOpen(inSet);
  document.querySelectorAll('.dk-nav button').forEach(function(b){ b.classList.toggle('on',b.dataset.p===p); if(b.dataset.p===p) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current'); });
  /* 27/12/2026 21:03 (shop: the HDR sliders for the TV did nothing): the play page went display:none behind another page, the texts of the screen lost their size and were sent to the TV without
     their patch, in a box of one colour. It keeps its size, out of sight, while another page is open */
  var pc=document.getElementById('p-choi'); if(pc){ var r9=pc.getBoundingClientRect(); if(p!=='choi'&&pc.classList.contains('on')&&r9.width>200){ pc.style.setProperty('--lw',r9.width+'px'); pc.style.setProperty('--lh',r9.height+'px'); pc.classList.add('lay'); } else if(p==='choi') pc.classList.remove('lay'); }
  document.querySelectorAll('.dk-page').forEach(function(s){ s.classList.toggle('on',s.id==='p-'+p); });
  $('dkTitle').textContent=TITLES[p]; A.save('dkPage',p); if(inSet&&p!=='khac') A.save('dkSet',p);
  document.querySelector('.dk-body').scrollTop=0;
  if(p==='phim') keysLoad();
  if(p==='choi') setTimeout(function(){ try{ window.dispatchEvent(new Event('resize')); }catch(e){} },60);   /* the picture is visible again: put boxes back in place */
}
document.querySelectorAll('.dk-nav button[data-p]').forEach(function(b){ b.addEventListener('click',function(){ go(b.dataset.p); }); });
$('dkSetBtn').addEventListener('click',function(){ var open=$('dkSub').classList.contains('open'); if(open&&!inSetP(A.load('dkPage','choi'))) subOpen(false); else if(!open){ var ds=A.load('dkSet','dich'); go(inSetP(ds)?ds:'dich'); } });
document.querySelectorAll('[data-go]').forEach(function(b){ b.addEventListener('click',function(){ go(b.dataset.go); }); });
document.querySelectorAll('[data-url]').forEach(function(b){ b.addEventListener('click',function(){ D.openUrl(b.dataset.url); }); });
window.hsGo=go;
go(A.load('dkPage','choi'));

/* when a picture arrives, show the play page */
new MutationObserver(function(){ if($('hsEmpty').hidden) go('choi'); }).observe($('hsEmpty'),{attributes:true,attributeFilter:['hidden']});
new MutationObserver(function(){ if(!$('hsPsFull').classList.contains('hs-off')) go('choi'); }).observe($('hsPsFull'),{attributes:true,attributeFilter:['class']});

/* ---------- sources ---------- */
$('hsPsGo').addEventListener('click',function(){ setTimeout(function(){ if($('hsPsFull').classList.contains('hs-off')) go('ketnoi'); },400); });
$('dkSrcPs').addEventListener('click',function(){ $('hsPsGo').click(); });
$('dkSrcCam').addEventListener('click',function(){ A.pickCam(); });
$('dkSrcWin').addEventListener('click',function(){ A.pick(true); });
var sony='';
function sonyInfo(){
  return D.sonyRp().then(function(r){
    sony=r.path||'';
    $('dkSonyState').textContent=sony?'Máy đã cài app PS Remote Play. Bấm Mở, đăng nhập và kết nối PS5 trong app đó; Hóng Sub tự nhận cửa sổ và đọc phụ đề.':'Máy chưa cài app PS Remote Play của Sony. Không cần app này nếu chơi ngay trong Hóng Sub.';
    $('dkSonyNote').textContent=sony?'Mở app của Sony, Hóng Sub tự đọc cửa sổ đó':'Chưa cài, bấm để tải';
  });
}
if((D.web===true)){ if(!document.documentElement.classList.contains('hs-mps')) TITLES.ketnoi='Kết nối TV'; $('dkSonyNote').textContent='Mở app của Sony rồi chọn cửa sổ đó'; $('dkSrcWin').querySelector('small').textContent='Game trên máy tính, phim, tab khác'; if(A.load('dkPage','choi')==='ketnoi') $('dkTitle').textContent=TITLES.ketnoi; }
else sonyInfo();
function openSony(){
  if((D.web===true)){ A.pick(false); return; }
  D.openSonyRp().then(function(r){
    if(!r.ok){
      if(!sony&&r.err==='missing'){ D.openUrl('https://www.playstation.com/en-vn/support/games/playstation-remote-play-on-pc-and-mac/'); A.status('warn','Máy chưa có app PS Remote Play. Tải và cài xong thì bấm lại.'); }
      else A.status('err','Không mở được PS Remote Play'+(r.err?' ('+r.err+')':''));
      return;
    }
    if(!sony) sonyInfo();
    A.status('busy','Đang chờ cửa sổ PS Remote Play... Đăng nhập và kết nối PS5 trong app của Sony.');
    var t0=Date.now(), macSaid=false;
    (function wait(){
      D.windows().then(function(w){
        if(w.some(function(x){return /remote play/i.test(x.name);})){ setTimeout(function(){ A.pick(false); },1500); return; }
        /* Mac: the Sony app is open but no window of another app can be seen: the "Ghi màn hình" permission is missing or stale */
        if(D.mac&&D.mac.check&&!macSaid&&Date.now()-t0>6000){ D.mac.check().then(function(c){ if(c&&!c.sony&&c.named===0){ macSaid=true; if(window.hsMacPerm) window.hsMacPerm(c); } }).catch(function(){}); }
        if(Date.now()-t0<60000) setTimeout(wait,1500); else A.status('warn',D.mac?'Chưa thấy cửa sổ PS Remote Play. Kiểm tra quyền Ghi màn hình của Hóng Sub (nút ở trên), mở app của Sony rồi bấm Đổi nguồn hình.':'Chưa thấy cửa sổ PS Remote Play. Mở xong thì bấm Đổi nguồn hình.');
      }).catch(function(){});
    })();
  });
}
$('dkSrcSony').addEventListener('click',openSony);
$('dkSonyOpen').addEventListener('click',openSony);
$('dkSonyGet').addEventListener('click',function(){ D.openUrl('https://www.playstation.com/en-vn/support/games/playstation-remote-play-on-pc-and-mac/'); });

/* ---------- translation ---------- */
$('dkFree').checked=S.allowFree;
$('dkFree').addEventListener('change',function(){ A.setFree(this.checked); });

/* ---------- subtitle look ---------- */
var ST=A.load('ovStyle',{color:'#FFFFFF',bg:74,width:80,font:'bevn'}); if(!ST.font||!A.fonts[ST.font]) ST.font='bevn'; if(!ST.hgt) ST.hgt=100;
(function(){ var sel=$('dkFont'); if(!sel) return;
  sel.innerHTML=Object.keys(A.fonts).map(function(k){ return '<option value="'+k+'">'+A.fonts[k].n+'</option>'; }).join('');
  sel.value=ST.font; sel.addEventListener('change',function(){ ST.font=sel.value; applyStyle(); }); })();
function applyStyle(push){
  if(!A.fonts[ST.font]) ST.font='bevn';   /* an old or unknown font name: back to the default */
  document.querySelectorAll('#dkColor button').forEach(function(b){ b.classList.toggle('on',b.dataset.c.toLowerCase()===ST.color.toLowerCase()); });
  $('dkBg').value=ST.bg; $('dkBgV').textContent=ST.bg+'%'; $('dkWidth').value=ST.width; $('dkWidthV').textContent=ST.width+'%'; if($('dkHgt')){ $('dkHgt').value=ST.hgt; $('dkHgtV').textContent=ST.hgt+'%'; }
  var prev=$('dkPrev').firstElementChild; prev.style.background='rgba(8,8,10,'+(ST.bg/100)+')'; prev.style.width=ST.width+'%'; prev.style.boxSizing='border-box'; prev.style.paddingTop=prev.style.paddingBottom=Math.round(8*ST.hgt/100)+'px'; prev.style.marginLeft='auto'; prev.style.marginRight='auto';
  $('dkPrevVi').style.color=ST.color; A.fontLoad(ST.font); $('dkPrevVi').style.fontFamily=A.fonts[ST.font].css; $('hsVi').style.fontFamily=ST.font==='bevn'?'':A.fonts[ST.font].css; $('dkPrevVi').style.fontSize=Math.min(26,Math.round((+$('hsSize').value)*.75))+'px';
  $('dkPrevEn').style.display=$('hsShowEn').checked?'':'none';
  $('hsVi').style.color=ST.color==='#FFFFFF'?'':ST.color;
  A.save('ovStyle',ST);
  if(push!==false) D.sub({style:{color:ST.color,bg:ST.bg/100,family:A.fonts[ST.font].css,fontUrl:A.fontUrl(ST.font),hgt:ST.hgt,lm:true}});
}
document.querySelectorAll('#dkColor button').forEach(function(b){ b.addEventListener('click',function(){ ST.color=b.dataset.c; applyStyle(); }); });
$('dkBg').addEventListener('input',function(){ ST.bg=+this.value; applyStyle(); });
var wT=0; $('dkWidth').addEventListener('input',function(){ ST.width=+this.value; applyStyle(false); clearTimeout(wT); wT=setTimeout(function(){ D.overlaySize(ST.width,undefined,ST.hgt); },120); });
if($('dkHgt')) $('dkHgt').addEventListener('input',function(){ ST.hgt=+this.value; applyStyle(); clearTimeout(wT); wT=setTimeout(function(){ D.overlaySize(ST.width,undefined,ST.hgt); },120); });
if($('hsLines')) $('hsLines').addEventListener('change',function(){ applyStyle(); });
$('dkWidth').addEventListener('change',function(){ D.overlaySize(ST.width); });
$('hsSize').addEventListener('input',function(){ applyStyle(false); });
$('hsShowEn').addEventListener('change',function(){ applyStyle(false); });
applyStyle();
$('dkMove').addEventListener('click',function(){ D.overlay('move'); });
$('dkReset').addEventListener('click',function(){ D.overlayReset().then(function(){ D.overlaySize(ST.width); }); });
D.onOverlay(function(st){ $('dkOvl').checked=!st.hidden; $('dkMove').textContent=st.move?'Xong, giữ chỗ này':'Kéo phụ đề tới chỗ khác'; });
$('dkOvl').addEventListener('change',function(){ D.overlay('toggle'); });

/* ---------- timing ---------- */
function secTxt(ms){ return (ms/1000).toFixed(1).replace('.',',').replace(/,0$/,'')+' giây'; }
function timing(){
  $('dkScan').value=S.interval; $('dkScanV').textContent=secTxt(S.interval);
  $('dkWait').value=S.wait; $('dkWaitV').textContent=secTxt(S.wait);
  $('dkHold').value=S.hold; $('dkHoldV').textContent=S.hold?S.hold+' giây':'đến câu sau';
}
$('dkScan').addEventListener('input',function(){ A.setScan(+this.value); timing(); });
$('dkWait').addEventListener('input',function(){ A.setWait(+this.value); timing(); });
$('dkHold').addEventListener('input',function(){ A.setHold(+this.value); timing(); });
timing();
$('dkDefaults').addEventListener('click',function(){
  A.setScan(300); A.setWait(900); A.setHold(10); timing();
  $('hsSize').value=28; $('hsSize').dispatchEvent(new Event('input'));
  ST={color:'#FFFFFF',bg:74,width:80,font:'bevn',hgt:100}; if($('dkFont')) $('dkFont').value='bevn'; applyStyle(); D.overlaySize(80,undefined,100);
});

/* ---------- characters ---------- */
function castEmpty(){ $('dkCastEmpty').hidden=!$('hsCastBox').hidden; }
new MutationObserver(castEmpty).observe($('hsCastBox'),{attributes:true,attributeFilter:['hidden']}); castEmpty();

/* ---------- shortcuts ---------- */
var KEYN={toggle:'Bật / tắt dịch',menu:'Dịch menu (như bấm nút mic trên tay cầm)',now:'Dịch ngay câu đang hiện',ovl:'Ẩn / hiện phụ đề nổi',full:'Bật / tắt dịch cả màn hình (đè lên chữ Anh)',move:'Di chuyển khung vùng dịch nổi',zones:'Dịch các vùng nhiệm vụ, vật phẩm',speak:'Bật / tắt đọc phụ đề'};
var KEYS={}, KST={}, rec=null;
function keysDraw(){
  $('dkKeys').innerHTML=Object.keys(KEYN).map(function(id){
    var st=KST[id]==='busy'?'<span class="st">app khác đang dùng phím này</span>':KST[id]==='bad'?'<span class="st">phím không hợp lệ</span>':'';
    return '<tr'+(rec===id?' class="rec"':'')+'><td>'+KEYN[id]+'</td><td><kbd>'+(rec===id?'Nhấn phím...':(KEYS[id]||'Không dùng'))+'</kbd>'+st+'</td><td><button class="hs-btn" type="button" data-k="'+id+'">'+(rec===id?'Hủy':'Đổi')+'</button></td></tr>';
  }).join('');
  $('dkKeys').querySelectorAll('button').forEach(function(b){ b.addEventListener('click',function(){ if(rec===b.dataset.k) stopRec(); else startRec(b.dataset.k); }); });
  $('dkKeys2').textContent=(KEYS.toggle||'F7')+' bật/tắt dịch';
}
function keysLoad(){ return D.hotkeys().then(function(r){ KEYS=r.keys; KST=r.state; keysDraw(); }); }
function keyMsg(cls,t){ var m=$('dkKeysMsg'); m.hidden=!t; m.className='hs-msg '+cls; m.textContent=t||''; }
function startRec(id){ rec=id; keyMsg('',''); D.pauseHotkeys(true); keysDraw(); }
function stopRec(){ rec=null; D.pauseHotkeys(false); keysDraw(); }
function accel(e){
  var k=e.key, code=e.code, main='';
  if(/^F([1-9]|1[0-9]|2[0-4])$/.test(k)) main=k;
  else if(/^Key[A-Z]$/.test(code)) main=code.slice(3);
  else if(/^Digit[0-9]$/.test(code)) main=code.slice(5);
  else if(/^Numpad[0-9]$/.test(code)) main='num'+code.slice(6);
  else if(code==='Space') main='Space';
  else if(/^(Insert|Delete|Home|End|PageUp|PageDown)$/.test(code)) main=code;
  if(!main) return null;
  var mods=[]; if(e.ctrlKey) mods.push('Ctrl'); if(e.altKey) mods.push('Alt'); if(e.shiftKey) mods.push('Shift');
  if(!mods.length&&!/^F\d/.test(main)&&!/^(Insert|Delete|Home|End|PageUp|PageDown)$/.test(main)) return {err:'Phím chữ, số hoặc Space phải kèm Ctrl hoặc Alt, nếu không sẽ bắt mất phím khi gõ chữ.'};
  return {acc:mods.concat([main]).join('+')};
}
document.addEventListener('keydown',function(e){
  if(!rec) return;
  e.preventDefault(); e.stopPropagation();
  if(e.key==='Escape'){ stopRec(); return; }
  if(/^(Control|Alt|Shift|Meta)$/.test(e.key)) return;
  var a=accel(e); if(!a){ keyMsg('warn','Phím này không dùng được, chọn phím F1 đến F12 hoặc tổ hợp có Ctrl / Alt.'); return; }
  if(a.err){ keyMsg('warn',a.err); return; }
  var dup=Object.keys(KEYS).filter(function(id){return id!==rec&&KEYS[id]===a.acc;})[0];
  if(dup){ keyMsg('warn','Phím '+a.acc+' đang dùng cho "'+KEYN[dup]+'". Chọn phím khác.'); return; }
  var o={}; o[rec]=a.acc; rec=null;
  D.setHotkeys(o).then(function(r){ KEYS=r.keys; KST=r.state; keysDraw(); keyMsg(r.state[Object.keys(o)[0]]==='ok'?'ok':'warn',r.state[Object.keys(o)[0]]==='ok'?'Đã đổi thành '+a.acc+'.':'Đã lưu '+a.acc+' nhưng app khác đang giữ phím này. Chọn phím khác.'); });
},true);
$('dkKeysReset').addEventListener('click',function(){ D.setHotkeys({toggle:'F7',now:'F8',ovl:'F9',move:'F10',full:'F11',zones:'F6',speak:'F5'}).then(function(r){ KEYS=r.keys; KST=r.state; keysDraw(); keyMsg('ok','Đã về phím mặc định F5 đến F11.'); }); });
keysLoad();

/* ---------- AI voices ---------- */
var AI={st:null};
function mb(n){ return Math.round(n/1048576)+' MB'; }
function aiDraw(st){
  AI.st=st; var m=$('dkAiState'), bar=$('dkAiBar');
  bar.hidden=!(st.busy==='download'&&st.total);
  if(st.total) bar.firstElementChild.style.width=Math.round(st.got/st.total*100)+'%';
  $('dkAiGet').hidden=st.installed&&!st.busy; $('dkAiGet').disabled=!!st.busy;
  $('dkAiOpts').hidden=!st.installed||!!st.busy;
  if(st.busy==='download'){ m.className='hs-msg'; m.textContent='Đang tải bộ giọng: '+mb(st.got)+(st.total?' / '+mb(st.total)+' ('+Math.round(st.got/st.total*100)+'%)':'')+'. Vẫn dùng Hóng Sub bình thường trong lúc tải.'; }
  else if(st.busy==='unzip'){ m.className='hs-msg'; m.textContent='Đang giải nén bộ giọng...'; }
  else if(st.err){ m.className='hs-msg err'; m.textContent='Lỗi: '+st.err+'. Bấm Tải bộ giọng AI để thử lại, hoặc gửi lỗi cho shop.'; $('dkAiGet').hidden=false; }
  else if(!st.installed){ m.className='hs-msg'; m.textContent='Chưa tải. Gói nặng khoảng 510 MB, tải một lần rồi dùng mãi, không cần mạng khi đọc.'; }
  else if(!st.ready){ m.className='hs-msg'; m.textContent='Đang mở bộ giọng AI...'; }
  else { m.className='hs-msg ok'; m.textContent='Bộ giọng AI đã sẵn sàng: '+st.voices.length+' giọng ('+st.voices.filter(function(v){return v.gender==='male';}).length+' nam, '+st.voices.filter(function(v){return v.gender==='female';}).length+' nữ).'; }
  $('dkAiFast').checked=!!st.fast;
  if(st.ready){
    var cur=A.narrator();
    $('dkNarr').innerHTML=st.voices.map(function(v){return '<option value="'+v.id+'"'+(v.id===cur?' selected':'')+'>'+v.id+' ('+(v.gender==='male'?'nam':'nữ')+', '+v.region+')</option>';}).join('');
    $('dkAiList').innerHTML=st.voices.map(function(v){return '<button type="button" data-v="'+v.id+'"><svg viewBox="0 0 10 10"><path d="M2 1l7 4-7 4z"/></svg><b>'+v.id+'</b><small>'+(v.gender==='male'?'nam':'nữ')+' · '+(v.clone?'nhân bản':v.region)+'</small></button>';}).join('');
    $('dkAiList').querySelectorAll('button').forEach(function(b){ b.addEventListener('click',function(){ A.sample('ai:'+b.dataset.v,'Xin chào, tôi là '+b.dataset.v+'. Chúng ta phải rời khỏi đây trước khi trời sáng.'); }); });
  }
}
if(D.aiv){
  D.aiv.onState(aiDraw); D.aiv.state().then(aiDraw);
  $('dkAiGet').addEventListener('click',function(){ D.aiv.install(); });
  $('dkAiOn').checked=!A.aiv.off;
  $('dkAiOn').addEventListener('change',function(){ A.aiv.off=!this.checked; A.save('aivOff',A.aiv.off); });
  $('dkAiFast').addEventListener('change',function(){ D.aiv.fast(this.checked); });
  $('dkNarr').addEventListener('change',function(){ A.save('narrator',this.value); A.sample('ai:'+this.value,'Đây là giọng đọc lời dẫn và những câu không có tên người nói.'); });
  $('dkAiRemove').addEventListener('click',function(){ if(confirm('Gỡ bộ giọng AI khỏi máy? Muốn dùng lại thì phải tải lại.')) D.aiv.remove(); });
}

/* ---------- AI dịch trên máy: llama.cpp + a small Qwen model, downloaded once ---------- */
var LM={st:null};
function gb(n){ return (n/1e9).toFixed(1).replace('.',',')+' GB'; }
function lmDraw(st){
  LM.st=st; var m=$('dkLmState'), bar=$('dkLmBar'), dl=st.busy==='bin'||st.busy==='model';
  bar.hidden=!(dl&&st.total);
  if(st.total) bar.firstElementChild.style.width=Math.round(st.got/st.total*100)+'%';
  $('dkLmGet').hidden=st.installed&&!st.busy&&!st.err; $('dkLmGet').disabled=!!st.busy;
  $('dkLmGet').textContent=st.busy?'Đang tải...':st.got&&!st.installed?'Tải tiếp':'Tải AI dịch trên máy';
  $('dkLmOpts').hidden=!st.installed||!!st.busy;
  $('dkLmOn').checked=!!st.on;
  var low=st.ram&&st.ram<8;
  if(st.busy==='bin'){ m.className='hs-msg'; m.textContent='Đang tải bộ chạy AI: '+mb(st.got)+(st.total?' / '+mb(st.total):'')+'...'; }
  else if(st.busy==='model'){ m.className='hs-msg'; m.textContent='Đang tải mô hình AI: '+gb(st.got)+(st.total?' / '+gb(st.total)+' ('+Math.round(st.got/st.total*100)+'%)':'')+'. Vẫn dùng Hóng Sub bình thường trong lúc tải. Tắt máy giữa chừng thì lần sau bấm Tải tiếp.'; }
  else if(st.busy==='unzip'){ m.className='hs-msg'; m.textContent='Đang giải nén...'; }
  else if(st.err){ m.className='hs-msg err'; m.textContent='Lỗi: '+st.err+'.'+(st.installed?'':' Bấm Tải lại để thử lại.'); $('dkLmGet').textContent=st.got&&!st.installed?'Tải tiếp':'Tải lại'; }
  else if(!st.installed){ m.className='hs-msg'+(low?' warn':''); m.textContent='Chưa tải. Cần tải một lần khoảng '+gb((st.size||2.7e9)+6e7)+(low?'. Máy này có '+st.ram+' GB RAM, nên có từ 8 GB trở lên, máy ít RAM sẽ dịch rất chậm.':'.'); }
  else if(!st.on){ m.className='hs-msg'; m.textContent='Đang tắt. Bật lại để dịch không cần mã.'; }
  else if(!st.ready){ m.className='hs-msg'; m.textContent='Đang mở AI dịch trên máy (lần đầu mất khoảng nửa phút)...'; }
  else { m.className='hs-msg ok'; m.textContent='AI dịch trên máy đã sẵn sàng ('+st.model+'), '+(st.gpu?'đang chạy bằng card đồ họa '+st.gpu+'.':'đang chạy bằng CPU vì không thấy card đồ họa nên sẽ dịch chậm (vài giây mỗi câu). Máy có card đồ họa rời dịch nhanh hơn nhiều.'); }
  if(typeof rail==='function') try{ rail(); }catch(e){}
}
if(D.llm&&$('dkLmCard')){
  $('dkLmCard').hidden=false;
  D.llm.onState(lmDraw); D.llm.state().then(lmDraw);
  $('dkLmGet').addEventListener('click',function(){ D.llm.install(); });
  $('dkLmOn').addEventListener('change',function(){ D.llm.on(this.checked); });
  $('dkLmRemove').addEventListener('click',function(){ if(confirm('Gỡ AI dịch trên máy? Sẽ xóa khoảng '+gb((LM.st&&LM.st.size)||2.7e9)+' trên ổ đĩa. Muốn dùng lại thì phải tải lại.')) D.llm.remove(); });
}

/* ---------- cloning a voice: record or pick a short clip, the page turns it into a clean WAV, the voice engine enrolls it ---------- */
if(D.aiv&&D.aiv.clone&&$('dkClone')){
  var CL={busy:false};
  function clEsc(s){ return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }
  function clMsg(cls,t){ var m=$('dkClMsg'); m.hidden=!t; m.className='hs-msg'+(cls?' '+cls:''); m.textContent=t||''; }
  function clList(st){
    var box=$('dkClList'), list=((st&&st.voices)||[]).filter(function(v){ return v.clone; });
    box.innerHTML=list.map(function(v){ return '<span class="dk-clv"><button type="button" data-v="'+clEsc(v.id)+'"><svg viewBox="0 0 10 10"><path d="M2 1l7 4-7 4z"/></svg><b>'+clEsc(v.id)+'</b><small>nhân bản · '+(v.gender==='male'?'nam':'nữ')+'</small></button><button type="button" class="dk-link" data-x="'+clEsc(v.id)+'">Xóa</button></span>'; }).join('');
    box.querySelectorAll('[data-v]').forEach(function(b){ b.addEventListener('click',function(){ A.sample('ai:'+b.dataset.v,'Xin chào, đây là giọng '+b.dataset.v+'. Chúng ta phải rời khỏi đây trước khi trời sáng.'); }); });
    box.querySelectorAll('[data-x]').forEach(function(b){ b.addEventListener('click',function(){ if(confirm('Xóa giọng nhân bản "'+b.dataset.x+'"?')) D.aiv.unclone(b.dataset.x); }); });
  }
  D.aiv.onState(clList); D.aiv.state().then(clList);
  /* any audio the browser can open -> mono, 24 kHz, at most 15 s, 16-bit WAV (base64) */
  async function toWav(buf){
    var ac=new (window.AudioContext||window.webkitAudioContext)();
    var a; try{ a=await ac.decodeAudioData(buf); } finally{ try{ ac.close(); }catch(e){} }
    var sec=Math.min(15,a.duration); if(sec<3) throw new Error('Đoạn âm thanh quá ngắn: cần ít nhất 3 giây giọng nói.');
    var rate=24000, n=Math.floor(sec*rate), oc=new OfflineAudioContext(1,n,rate), src=oc.createBufferSource();
    src.buffer=a; src.connect(oc.destination); src.start(0);
    var r=await oc.startRendering(), x=r.getChannelData(0), peak=0, i;
    for(i=0;i<x.length;i++) peak=Math.max(peak,Math.abs(x[i]));
    if(peak<0.01) throw new Error('Đoạn âm thanh gần như im lặng. Nói to, rõ hơn rồi thử lại.');
    var g=Math.min(4,0.9/peak), out=new DataView(new ArrayBuffer(44+x.length*2));
    function str(o,s){ for(var k=0;k<s.length;k++) out.setUint8(o+k,s.charCodeAt(k)); }
    str(0,'RIFF'); out.setUint32(4,36+x.length*2,true); str(8,'WAVE'); str(12,'fmt '); out.setUint32(16,16,true); out.setUint16(20,1,true); out.setUint16(22,1,true);
    out.setUint32(24,rate,true); out.setUint32(28,rate*2,true); out.setUint16(32,2,true); out.setUint16(34,16,true); str(36,'data'); out.setUint32(40,x.length*2,true);
    for(i=0;i<x.length;i++) out.setInt16(44+i*2,Math.max(-32767,Math.min(32767,Math.round(x[i]*g*32767))),true);
    var u=new Uint8Array(out.buffer), s=''; for(i=0;i<u.length;i+=0x8000) s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));
    return btoa(s);
  }
  async function clDo(getBuf){
    if(CL.busy) return;
    var name=$('dkClName').value.trim();
    if(!name){ clMsg('warn','Đặt tên cho giọng trước, ví dụ: Giọng anh Nhi.'); $('dkClName').focus(); return; }
    CL.busy=true; $('dkClRec').disabled=$('dkClFile').disabled=true;
    try{
      var buf=await getBuf(); if(!buf){ return; }
      clMsg('','Đang tạo giọng "'+name+'"... Lần đầu máy tải thêm một phần nhỏ của bộ giọng, có thể mất khoảng một phút.');
      var wav=await toWav(buf);
      var r=await D.aiv.clone({name:name,gender:$('dkClGender').value,wav:wav});
      if(r&&r.ok){ clMsg('ok','Đã tạo giọng "'+r.name+'". Bấm tên giọng ở dưới để nghe thử; giọng này cũng có trong danh sách giọng của nhân vật.'); $('dkClName').value=''; A.sample('ai:'+r.name,'Xin chào, đây là giọng '+r.name+' vừa được nhân bản.'); }
      else clMsg('err','Chưa tạo được giọng: '+((r&&r.err)||'lỗi')+(/connect|network|resolve|offline|internet|timed? ?out/i.test(String(r&&r.err))?' (lần đầu cần mạng để tải thêm phần nhận dạng giọng)':''));
    }catch(e){ clMsg('err',String(e&&e.message||e)); }
    finally{ CL.busy=false; $('dkClRec').disabled=$('dkClFile').disabled=false; $('dkClRec').textContent='Thu âm 10 giây'; }
  }
  $('dkClFile').addEventListener('click',function(){ $('dkClIn').value=''; $('dkClIn').click(); });
  $('dkClIn').addEventListener('change',function(){ var f=this.files&&this.files[0]; if(!f) return;
    if(f.size>40*1048576){ clMsg('warn','File quá lớn. Chọn đoạn ngắn 5 đến 15 giây.'); return; }
    clDo(function(){ return f.arrayBuffer(); }); });
  $('dkClRec').addEventListener('click',function(){
    clDo(async function(){
      var st;
      try{ st=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:true,autoGainControl:true,channelCount:1}}); }
      catch(e){ throw new Error('Không mở được micro ('+e.name+'). Kiểm tra micro đã cắm và cho phép Hóng Sub dùng micro.'); }
      var rec=new MediaRecorder(st), parts=[], left=10;
      rec.ondataavailable=function(e){ if(e.data&&e.data.size) parts.push(e.data); };
      var done=new Promise(function(r){ rec.onstop=r; });
      rec.start();
      clMsg('','Đang thu âm: hãy đọc tự nhiên một đoạn, ví dụ kể vài câu về trận game vừa chơi...');
      var tick=setInterval(function(){ left--; $('dkClRec').textContent='Đang thu... '+left+' giây'; if(left<=0){ clearInterval(tick); rec.stop(); } },1000);
      $('dkClRec').textContent='Đang thu... 10 giây';
      await done; clearInterval(tick); st.getTracks().forEach(function(t){ t.stop(); });
      return await new Blob(parts,{type:rec.mimeType||'audio/webm'}).arrayBuffer();
    });
  });
}

/* ---------- left rail summary ---------- */
function srcName(){
  if(!$('hsPsFull').classList.contains('hs-off')) return 'PS5 / PS4 trong Hóng Sub';
  if(!S.stream) return 'chưa chọn';
  if(S.demo) return 'xem thử';
  var t=S.stream.getVideoTracks()[0], l=(t&&t.label)||'';
  var set=(t&&t.getSettings)?t.getSettings():{};
  if(set.displaySurface||/^(screen|window|web-contents)[:-]/i.test(l)) return /remote play/i.test(l)?'PS Remote Play':'cửa sổ game';
  return 'capture card';
}
function rail(){
  var g=$('hsGame').value.trim()||'tự nhận khi chơi', k=$('hsKeys').value.split(/[\s,]+/).filter(function(x){return x.length>20;}).length, q=$('hsGroq').value.split(/[\s,]+/).filter(function(x){return x.length>20;}).length;
  var o=$('hsOr')?$('hsOr').value.split(/[\s,]+/).filter(function(x){return x.length>20;}).length:0;
  var lo=!!(LM.st&&LM.st.ready&&LM.st.on);
  var via=(k?('Gemini, '+k+' mã'):q?('Groq, '+q+' mã'):o?'AI thông minh':lo?'AI trên máy':(S.allowFree?'máy dịch miễn phí':'chưa có mã'))+(o&&(k||q)?' + AI thông minh':'')+(lo&&(k||q||o)?' + AI trên máy':'');
  var src=srcName(), voice=$('hsSpeak').checked?($('hsVoice').selectedOptions[0]?$('hsVoice').selectedOptions[0].textContent:'bật'):'tắt';
  var lang=$('hsLang')&&$('hsLang').selectedOptions[0]?$('hsLang').selectedOptions[0].textContent:'Tiếng Anh';
  [['dkSrc',src],['dkGame',g],['dkGame2',g],['dkVia',via],['dkVia2',via],['dkVoice2',voice],['dkLang2',lang]].forEach(function(x){ if($(x[0]).textContent!==x[1]) $(x[0]).textContent=x[1]; });
  $('dkKeyBadge').hidden=!!(k||q||o);
}
setInterval(rail,1000); rail();
D.version().then(function(v){ $('dkVer').textContent='Bản '+v; $('dkVerNote').textContent='Đang dùng bản '+v+'. Hóng Sub tự xem bản mới 15 phút một lần và báo bằng nút xanh ở trên cùng; bấm Kiểm tra cập nhật để xem ngay.'; });
/* Phiên bản: check now, update in one click, and see what changed */
(function(){
  var btn=$('dkVerCheck'), go=$('dkVerGo'), res=$('dkVerRes'), cur='', last=null;
  if(!btn) return;
  function esc(s){ return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }
  function check(){
    btn.disabled=true; btn.textContent='Đang kiểm tra...'; res.hidden=false; res.textContent='Đang xem có bản mới không...'; go.hidden=true;
    Promise.all([D.version(),D.update()]).then(function(a){
      cur=String(a[0]||''); var u=a[1]; last=u;
      if(!u||!u.version){ res.textContent='Chưa kiểm tra được (máy đang mất mạng?). Thử lại sau ít phút.'; return; }
      if(u.newer){
        res.innerHTML='Có bản mới <b>'+esc(u.version)+'</b> (đang dùng '+esc(cur)+'). Bấm <b>Cập nhật lên '+esc(u.version)+'</b>: '+UPDTXT+', mã và cài đặt vẫn giữ nguyên.';
        go.hidden=false; go.textContent='Cập nhật lên '+u.version;
      } else {
        res.textContent='Đang dùng bản mới nhất ('+cur+').';
      }
    }).catch(function(){ res.textContent='Chưa kiểm tra được. Thử lại sau ít phút.'; })
      .then(function(){ btn.disabled=false; btn.textContent='Kiểm tra cập nhật'; });
  }
  btn.addEventListener('click',check);
  go.addEventListener('click',function(){ if(window.hsUpdateNow){ go.disabled=true; go.textContent='Đang tải bản mới...'; window.hsUpdateNow(last); } });
  if(D.onUpdateProgress) D.onUpdateProgress(function(p){ if(go.disabled) go.textContent='Đang tải bản mới '+Math.round(p*100)+'%'; });
})();
})();

/* floating panel for the extra areas */
(function(){
  var cb=document.getElementById('dkZonePanel'); var hsDesktop=window.hsDeskApi; if(!cb||!hsDesktop||!hsDesktop.zonesPanel) return;
  if(hsDesktop.onOverlay) hsDesktop.onOverlay(function(st){ cb.checked=!st.zonesHidden; });
  cb.addEventListener('change',function(){ hsDesktop.zonesPanel(cb.checked); });
})();

/* zones page: buttons that only the Windows app has, and the short card on the play page */
(function(){
  var hsDesktop=window.hsDeskApi, add2=document.getElementById('dkZoneAdd2'), sum=document.getElementById('dkZoneSum');
  if(add2) add2.addEventListener('click',function(){ var b=document.getElementById('hsZoneAdd'); if(!b.disabled) b.click(); else window.hsApi.status('warn','Chọn nguồn hình trước rồi mới thêm vùng.'); });
  var mv=document.getElementById('dkZoneMove'); if(mv) mv.addEventListener('click',function(){ hsDesktop.overlay('move'); });
  var rs=document.getElementById('dkZoneReset'); if(rs) rs.addEventListener('click',function(){ if(hsDesktop.zonesReset) hsDesktop.zonesReset(); });
  if(hsDesktop.onOverlay&&mv) hsDesktop.onOverlay(function(st){ mv.textContent=st.move?'Xong di chuyển':'Di chuyển các khung'; });
  function upd(){
    var zs=window.hsApi.S.zones||[], on=zs.filter(function(z){return z.on;}).length;
    if(sum) sum.textContent=zs.length?(zs.length+' vùng, '+on+' đang bật'):'chưa có';
    if(add2){ add2.disabled=zs.length>=8; var cn=document.getElementById('dkZoneCnt'); if(cn){ cn.hidden=!zs.length; cn.textContent=zs.length; } }
  }
  setInterval(upd,1000); upd();
})();

/* ---------- play page: current source, quick switches, read-aloud chip ---------- */
(function(){
  var $=function(id){return document.getElementById(id);}, A=window.hsApi, D=window.hsDeskApi, S=A.S;
  /* a quick switch mirrors a setting that lives on a settings page */
  function mirror(qid,id,after){
    var q=$(qid), o=$(id); if(!q||!o) return;
    function pull(){ q.checked=o.checked; if(after) after(); }
    q.addEventListener('change',function(){ if(id==='hsSpeak'){ A.setSpeak(q.checked); } else { o.checked=q.checked; o.dispatchEvent(new Event('change')); } pull(); });
    o.addEventListener('change',pull); o.addEventListener('hs-speak',pull); pull();
  }
  function chip(){ var on=$('hsSpeak').checked; $('dkSpeakChip').setAttribute('aria-pressed',on?'true':'false'); $('dkSpeakTx').textContent='Thuyết minh: '+(on?'bật':'tắt'); }
  mirror('dkQSpeak','hsSpeak',chip); mirror('dkQOvl','dkOvl'); mirror('dkQCast','hsCastAuto'); mirror('dkQCover','hsCover'); mirror('dkQFs','hsFsAuto'); mirror('dkQLive','hsFsLive'); mirror('dkQTalk','hsTalk');
  $('dkSpeakChip').addEventListener('click',function(){ A.setSpeak(!$('hsSpeak').checked); chip(); });
  $('hsSpeak').addEventListener('hs-speak',chip); $('hsSpeak').addEventListener('change',chip); chip();
  $('dkNow').addEventListener('click',function(){ A.now(); });
  function cur(){
    var on=!!S.stream; $('dkCur').hidden=!on; $('dkSrcPick').hidden=on&&!S.pickOpen; $('dkNow').disabled=!on;
    if(on){ var n=$('dkSrc').textContent; $('dkCurName').textContent='Đang nhận hình: '+n; }
  }
  $('dkCurChange').addEventListener('click',function(){ S.pickOpen=!S.pickOpen; cur(); });
  setInterval(cur,800); cur();
  if($('dkBuyZalo')) $('dkBuyZalo').addEventListener('click',function(){
    var msg='Chào shop, mình muốn nhờ nạp tiền OpenRouter để dùng AI dịch thông minh trên Hóng Sub.';
    try{ navigator.clipboard.writeText(msg).catch(function(){}); }catch(e){}
    A.status('idle','Đã chép sẵn tin nhắn, dán (Ctrl+V) vào Zalo của shop.');
    D.openUrl('https://zalo.me/0949099992');
  });
})();

/* ---------- notifications: new version, new games, AI voices, news from the shop ---------- */
(function(){
  var $=function(id){return document.getElementById(id);}, A=window.hsApi, D=window.hsDeskApi;
  var FEED='https://raw.githubusercontent.com/nvhnhi96-ui/hong-sub-tv/main/web/notices.json';
  var GAMES='https://raw.githubusercontent.com/nvhnhi96-ui/hong-sub-tv/main/presets/games.json';
  var list=A.load('notices',[]);
  /* iPhone app (App Store, 9/12/2026): news from the shop shows there only when the item says "ios": true in
     web/notices.json. What the iPhone app shows must be something Apple allows inside it: nothing about buying, prices,
     VIP or paying someone (Apple refused a build over payment parts, see ios/store_page.py). News kept from before
     this rule is dropped. */
  if(window.HSIOS) list=list.filter(function(x){ return !/^feed-/.test(String(x.id))||x.ios; });
  function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function when(t){ var d=new Date(t); return d.toLocaleDateString('vi-VN')+' '+('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2); }
  function draw(){
    var n=list.filter(function(x){return !x.read;}).length;
    $('dkBellN').hidden=!n; $('dkBellN').textContent=n>9?'9+':n;
    $('dkNotiList').innerHTML=list.length?list.map(function(x){
      return '<div class="it'+(x.read?'':' new')+'"><i></i><b>'+esc(x.title)+'</b><p>'+esc(x.body||'')+'</p>'+
        (x.upd?'<button class="dk-link" type="button" data-upd="1">'+esc(x.btn||'Cập nhật')+'</button>':x.go?'<button class="dk-link" type="button" data-go2="'+esc(x.go)+'">'+esc(x.btn||'Mở')+'</button>':x.url?'<button class="dk-link" type="button" data-url2="'+esc(x.url)+'">'+esc(x.btn||'Mở')+'</button>':'')+
        '<small>'+when(x.t)+'</small></div>';
    }).join(''):'<p class="dk-empty" style="padding:10px 12px">Chưa có thông báo nào.</p>';
    $('dkNotiList').querySelectorAll('[data-go2]').forEach(function(b){ b.onclick=function(){ $('dkNoti').hidden=true; window.hsGo(b.dataset.go2); }; });
    $('dkNotiList').querySelectorAll('[data-upd]').forEach(function(b){ b.onclick=function(){ $('dkNoti').hidden=true; if(window.hsUpdateNow) window.hsUpdateNow(); }; });
    $('dkNotiList').querySelectorAll('[data-url2]').forEach(function(b){ b.onclick=function(){ D.openUrl(b.dataset.url2); }; });
  }
  function toast(x){
    var t=document.createElement('div'); t.className='dk-toast'; t.setAttribute('role','status');
    t.innerHTML='<b>'+esc(x.title)+'</b>'+esc(x.body||'');
    t.onclick=function(){ t.remove(); $('dkNoti').hidden=false; draw(); };
    ($('hs')||document.body).appendChild(t); setTimeout(function(){ t.remove(); },7000);
  }
  function add(x){
    if(list.some(function(y){return y.id===x.id;})) return;
    x.t=x.t||Date.now(); x.read=false; list.unshift(x); list=list.slice(0,30); A.save('notices',list); draw(); toast(x);
  }
  $('dkBell').addEventListener('click',function(e){ e.stopPropagation(); var h=!$('dkNoti').hidden; $('dkNoti').hidden=h; $('dkBell').setAttribute('aria-expanded',h?'false':'true'); draw(); });
  $('dkNotiRead').addEventListener('click',function(){ list.forEach(function(x){x.read=true;}); A.save('notices',list); draw(); });
  document.addEventListener('click',function(e){ if(!$('dkNoti').hidden&&!$('dkNoti').contains(e.target)) $('dkNoti').hidden=true; });
  draw();
  function check(){
    /* a newer Hóng Sub */
    D.update().then(function(u){ if(u&&u.newer) add({id:'upd-'+u.version,title:'Có bản Hóng Sub mới '+u.version,body:'Bấm Cập nhật: '+UPDTXT+', mã và cài đặt vẫn giữ nguyên.',upd:true,btn:'Cập nhật ngay'}); }).catch(function(){});
    /* games added to the list */
    fetch(GAMES+'?t='+Math.floor(Date.now()/36e5),{cache:'no-store'}).then(function(r){return r.json();}).then(function(j){
      var names=(Array.isArray(j)?j:(j.games||[])).map(function(g){return g.name||g.title||'';}).filter(Boolean);
      var seen=A.load('seenGames',null);
      if(seen===null){ A.save('seenGames',names); return; }
      var fresh=names.filter(function(n){return seen.indexOf(n)<0;});
      if(fresh.length){ add({id:'games-'+fresh.join('|').slice(0,80),title:'Có '+fresh.length+' game mới trong danh sách',body:fresh.slice(0,6).join(', ')+(fresh.length>6?'...':'')+'. Chọn game để dịch đúng tên và xưng hô.',go:'game',btn:'Chọn game'}); A.save('seenGames',names); }
    }).catch(function(){});
    /* AI voices not downloaded yet */
    if(D.aiv) D.aiv.state().then(function(st){ if(st&&!st.ready&&!st.installing) add({id:'aiv-pack-1',title:'Có bộ 25 giọng đọc AI tiếng Việt',body:'Mỗi nhân vật một giọng riêng, đọc tự nhiên, chạy ngay trên máy. Tải một lần khoảng 510 MB.',go:'giong',btn:'Tải bộ giọng'}); }).catch(function(){});
    /* news from the shop: new voices, new features */
    fetch(FEED+'?t='+Math.floor(Date.now()/36e5),{cache:'no-store'}).then(function(r){return r.json();}).then(function(j){
      (j.items||[]).slice(0,10).reverse().forEach(function(x){ if(x&&x.id&&x.title&&(!window.HSIOS||x.ios===true)&&(!x.until||Date.parse(x.until)>Date.now())&&(window.HSPhone?(x.phone||!(x.pc||x.web)):(!x.phone&&!(x.pc&&(D.web===true))&&!(x.web&&!(D.web===true))))) add({id:'feed-'+x.id,title:x.title,body:x.body||'',url:x.url||'',go:x.go||'',btn:x.btn||'',ios:x.ios===true?1:0,t:x.date?Date.parse(x.date):0}); });
    }).catch(function(){});
  }
  if(D.onUpdate) D.onUpdate(function(u){ if(u&&u.newer) add({id:'upd-'+u.version,title:'Có bản Hóng Sub mới '+u.version,body:'Bấm Cập nhật: '+UPDTXT+', mã và cài đặt vẫn giữ nguyên.',upd:true,btn:'Cập nhật ngay'}); });
  setTimeout(check,4000); setInterval(check,30*60e3);
})();

/* ---------- new version: green button in the top bar, one click to update ---------- */
(function(){
  var $=function(id){return document.getElementById(id);}, A=window.hsApi, D=window.hsDeskApi;
  var btn=$('dkUpdBtn'), info=null, busy=false;
  function show(u){
    if(!u||!u.newer) return; info=u;
    if(!busy){ btn.hidden=false; btn.textContent='Cập nhật lên '+u.version; }
    var b=$('hsUpd'); if(b){ b.innerHTML='Có bản Hóng Sub mới <b>'+u.version+'</b>. Bấm nút xanh <b>Cập nhật</b> ở trên cùng: '+UPDTXT+', mã và cài đặt vẫn giữ nguyên.'; b.style.display='block'; }
  }
  window.hsUpdateNow=function(u){
    if(u&&u.newer) show(u);
    if(busy||!info) return; busy=true; btn.disabled=true; btn.textContent='Đang tải bản mới...';
    A.status('busy','Đang tải Hóng Sub '+info.version+'...');
    D.updateInstall().then(function(r){
      if(r&&r.ok&&r.mac&&!r.auto){ btn.textContent='Kéo Hóng Sub vào Applications'; A.status('warn','Chưa tự thay được bản cũ ('+(r.why||'')+'). Cửa sổ cài đặt đã mở: kéo Hóng Sub vào Applications, chọn Thay thế, rồi mở lại Hóng Sub.'); return; }
      if(r&&r.ok){ btn.textContent='Đang cài, Hóng Sub sẽ mở lại...'; A.status('busy','Đang cài bản mới, Hóng Sub sẽ tự mở lại.'); return; }
      busy=false; btn.disabled=false; btn.textContent='Cập nhật lên '+info.version;
      A.status('warn','Chưa tự cập nhật được ('+((r&&r.err)||'lỗi')+'). Đang mở trang tải về.');
      D.openUrl('https://honggame.store/hongsubpc');
    });
  };
  btn.addEventListener('click',function(){ window.hsUpdateNow(); });
  if(D.onUpdateProgress) D.onUpdateProgress(function(p){ if(busy) btn.textContent='Đang tải bản mới '+Math.round(p*100)+'%'; });
  if(D.onUpdate) D.onUpdate(show);
  D.update().then(show).catch(function(){});
  setInterval(function(){ D.update().then(show).catch(function(){}); },15*60e3);
})();

/* ---------- TV LG: Hóng Sub installs its app on the TV (Developer Mode), so subtitles sit on the game picture ---------- */
(function(){
'use strict';
var D=window.hsDeskApi, A=window.hsApi; if(!D||!D.lg) return;
var $=function(id){return document.getElementById(id);};
var ALPHA='ABCDEFGHJKLMNPQRSTUVWXYZ23456789', busy=false;
function msg(cls,t){ if(cls==='ok'&&window.hsTvBk) window.hsTvBk('lg',false); var m=$('dkLgMsg'); m.hidden=!t; m.className='hs-msg'+(cls?' '+cls:''); m.textContent=t||''; }
/* the TV app is told which TV code to listen on, so nobody has to type it */
function code(){
  var v=String(A.tvCodeFor('lg')||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
  if(v.length<4){
    v=''; for(var i=0;i<6;i++) v+=ALPHA.charAt(Math.floor(Math.random()*ALPHA.length));
    if(A.tvType()==='lg'){ var el=$('hsTv'); el.value=v; el.dispatchEvent(new Event('change',{bubbles:true})); } else A.save('tv_lg',v);
  }
  return v;
}
function openOnTv(){
  msg('','Đang mở Hóng Sub trên TV...');
  return D.lg.launch(code(),{hdmi:window.hsLgHdmi?hsLgHdmi():0}).then(function(r){ wayUi(); msg(r&&r.ok?'ok':'err',r&&r.ok?'Đã mở Hóng Sub trên TV'+(r.way==='noi'?' (chữ nổi). TV chưa ở cổng HDMI của PS5 thì chuyển bằng remote.':r.noiFail?' theo cách cũ, vì chữ nổi chưa chạy được trên TV này.':'.'):'Chưa mở được: '+((r&&r.err)||'')+'. Kiểm tra TV đang bật và Developer Mode chưa hết hạn.'); if(A.tvState) A.tvState(); return r; });
}
/* how the TV LG shows the letters: by itself (floating letters first, the old app when they do not run), or one of the two */
function wayUi(){ var s=$('dkLgWay'); if(!s||!D.lg.way) return; D.lg.way().then(function(w){ $('dkLgWayRow').hidden=!w.has; s.value=w.pick;
  $('dkLgWayNote').textContent=w.pick!=='auto'?'':w.bad?'Chữ nổi không chạy được trên TV này nên đang dùng cách cũ. Chọn "Chữ nổi" để thử lại.':w.way==='noi'?'Đang dùng chữ nổi.':w.way==='cu'?'Đang dùng cách cũ.':''; }).catch(function(){}); }
if($('dkLgWay')) $('dkLgWay').onchange=function(){ D.lg.way(this.value).then(function(){ wayUi(); openOnTv(); }); };
function done(st){
  if(st.installed) wayUi();
  $('dkLgDone').hidden=!st.installed; $('dkLgAutoRow').hidden=!st.installed; $('dkLgAuto').checked=st.auto!==false;
  ['knLg1','knLg2','knLg3'].forEach(function(id){ var el=$(id); if(el) el.className='kn-step'+(st.installed?' ok':''); });
  if(st.installed){
    window.hsLgOpen=openOnTv;
    $('dkLgState').innerHTML='Đã cài trên TV LG <b>'+st.ip+'</b>. Cài lại khi có bản mới hoặc khi TV đã gỡ app.';
    $('dkLgSum').textContent='Cài lại / cập nhật app trên TV LG'; $('dkLg').open=false;
    $('dkLgGo').textContent='Cài lại'; if(!$('dkLgIp').value) $('dkLgIp').value=st.ip;
  }
  if(A.tvState) A.tvState();
}
D.lg.onProgress(function(t){ msg('',t); });
$('dkLgFind').onclick=function(){
  var b=this; b.disabled=true; b.textContent='Đang tìm...'; $('dkLgList').innerHTML='';
  D.lg.find().then(function(list){
    b.disabled=false; b.textContent='Tìm TV LG';
    if(!list||!list.length){ msg('warn','Chưa thấy TV LG nào. Kiểm tra TV đang bật và cùng mạng, hoặc xem IP trong app Developer Mode trên TV rồi gõ vào.'); return; }
    msg('',''); if(list.length===1) $('dkLgIp').value=list[0].ip;
    $('dkLgList').innerHTML=list.map(function(x){ return '<button class="hs-btn" type="button" data-ip="'+x.ip+'">'+String(x.name).replace(/[<>&]/g,'')+' · '+x.ip+'</button>'; }).join('');
    [].forEach.call($('dkLgList').querySelectorAll('[data-ip]'),function(el){ el.onclick=function(){ $('dkLgIp').value=el.getAttribute('data-ip'); }; });
  });
};
function tvRep(k,err){ try{ if(window.hsRep&&window.hsRep.tv) window.hsRep.tv(k,err); }catch(e){} }
$('dkLgGo').onclick=function(){
  if(busy) return;
  var ip=$('dkLgIp').value.trim(), pass=$('dkLgPass').value.trim().toUpperCase();
  if(!ip){ msg('warn','Gõ IP của TV LG, hoặc bấm Tìm TV LG.'); return; }
  if(pass.length<4){ msg('warn','Gõ mã Passphrase đang hiện trong app Developer Mode trên TV.'); return; }
  busy=true; this.disabled=true;
  if(A.tvType()!=='lg') A.setTvType('lg');
  var b=this, c=code();
  D.lg.install(ip,pass,c).then(function(r){
    busy=false; b.disabled=false;
    if(r&&r.ok){ msg('ok','Đã cài xong và mở Hóng Sub trên TV. Trên TV chọn cổng HDMI của máy PS5 là phụ đề nằm trên hình game.'); if(A.toast) A.toast('Đã cài Hóng Sub lên TV LG'); D.lg.state().then(done); }
    else { msg('err',(r&&r.err)||'Chưa cài được.'); if(A.log) A.log('cài app TV LG lỗi: '+((r&&r.err)||'')); tvRep('lg',(r&&r.err)||'Chưa cài được.'); }
  });
};
$('dkLgOpen').onclick=function(){ openOnTv(); };
$('dkLgAuto').onchange=function(){ D.lg.auto(this.checked); };
D.lg.state().then(function(st){
  done(st);
  /* when the computer app opens, open Hóng Sub on the TV too (TV must be on) */
  if(st.installed&&st.auto!==false&&!D.selftest&&A.tvType()==='lg') setTimeout(function(){ D.lg.launch(code(),{hdmi:window.hsLgHdmi?hsLgHdmi():0}).then(function(){ if(A.tvState) A.tvState(); }); },6000);
});
})();

/* ---------- TV Samsung: Hóng Sub signs and installs its app with the person's Samsung certificate (Tizen Studio) ---------- */
(function(){
'use strict';
var D=window.hsDeskApi, A=window.hsApi; if(!D||!D.samsung||!document.getElementById('dkTzGo')) return;
var $=function(id){return document.getElementById(id);};
var ALPHA='ABCDEFGHJKLMNPQRSTUVWXYZ23456789', busy=false, st=null;
function esc(s){ return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }
function msg(cls,t){ if(cls==='ok'&&window.hsTvBk) window.hsTvBk('samsung',false); var m=$('dkTzMsg'); m.hidden=!t; m.className='hs-msg'+(cls?' '+cls:''); m.textContent=t||''; }
function line(id,ok,t){ var el=$(id); el.className='tzst'+(ok===true?' ok':ok===false?' bad':''); el.textContent=t?(ok===true?'✓ ':ok===false?'✗ ':'')+t:''; }
function code(){
  var v=String(A.tvCodeFor('samsung')||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
  if(v.length<4){
    v=''; for(var i=0;i<6;i++) v+=ALPHA.charAt(Math.floor(Math.random()*ALPHA.length));
    if(A.tvType()==='samsung'){ var el=$('hsTv'); el.value=v; el.dispatchEvent(new Event('change',{bubbles:true})); } else A.save('tv_samsung',v);
  }
  return v;
}
function auto(){ return A.load('tzAuto',null); }
function openOnTv(){
  msg('','Đang mở Hóng Sub trên TV...');
  var au=auto();
  return (au&&au.ip&&window.hsTzi?window.hsTzi.launch(au.ip).then(function(r){ return r&&r.ok?r:D.samsung.launch(); }):D.samsung.launch()).then(function(r){ msg(r&&r.ok?'ok':'err',r&&r.ok?'Đã mở Hóng Sub trên TV.':'Chưa mở được. '+((r&&r.err)||'')); if(A.tvState) A.tvState(); });
}
/* the three steps: a tick on the ones done, the first one not done stands out */
var tvi=null;
function steps(){
  var s1=$('dkTzS1').classList.contains('ok'), b1=$('dkTzS1').classList.contains('bad')&&!!(tvi&&tvi.ok), s2=!!(tvi&&tvi.ok), s3=!!(st&&st.installed)||!!auto();
  var cur=!s1?1:!s2?2:!s3?3:0;
  [[1,s1,b1],[2,s2,false],[3,s3,false]].forEach(function(x){ var el=$('knTz'+x[0]); if(el) el.className='kn-step'+(x[1]?' ok':x[2]?' bad':x[0]===cur?' now':''); });
}
function tvCheck(){
  var ip=$('dkTzIp').value.trim(); tvi=null;
  if(!ip){ line('dkTzS1',null,'Chọn TV ở bước 2 để Hóng Sub kiểm tra bước này.'); steps(); return Promise.resolve(); }
  if(window.hsNetLook) window.hsNetLook();
  line('dkTzS1',null,'Đang hỏi TV '+ip+'...'); steps();
  return D.samsung.info(ip).then(function(i){
    var pcs=(i&&i.pcIps)||(st&&st.pcIps)||[]; tvi=i||null;
    if(i&&i.ok&&i.pcIp){ window.hsPcIp=i.pcIp; $('dkTzPcIp').textContent=i.pcIp; }   /* the number to type: the address this computer really uses to reach this TV */
    if(!i||!i.ok) line('dkTzS1',false,'Không thấy TV Samsung ở '+ip+'. Kiểm tra TV đang bật, cùng mạng wifi/modem với máy tính, IP gõ đúng.');
    else if(!i.dev) line('dkTzS1',false,(i.name||'TV')+': Developer Mode đang tắt. Làm lại bước 1 và nhớ tắt TV hẳn rồi bật lại.');
    else if(i.devIp&&pcs.indexOf(i.devIp)<0&&pcs.indexOf(i.devIp.split('.').reverse().join('.'))>=0) line('dkTzS1',false,(i.name||'TV')+': TV lưu Host PC IP bị đảo ngược ('+i.devIp+'). Vào lại bảng Developer mode, gõ IP theo thứ tự ngược: '+pcs.filter(function(x){return x===i.devIp.split('.').reverse().join('.');})[0].split('.').reverse().join('.')+', rồi khởi động lại TV.');
    else if(i.devIp&&i.pcIp&&i.devIp!==i.pcIp&&pcs.indexOf(i.devIp)>=0) line('dkTzS1',false,(i.name||'TV')+': Host PC IP đang là '+i.devIp+'. Số này là của máy tính này, nhưng máy tính có nhiều đường mạng (Wi-Fi và dây mạng) và đang nối với TV bằng IP '+i.pcIp+'. Sửa Host PC IP trên TV thành '+i.pcIp+' (hoặc tắt bớt Wi-Fi hay rút dây mạng), rồi tắt TV hẳn, bật lại.');
    else if(i.devIp&&pcs.indexOf(i.devIp)<0) line('dkTzS1',false,(i.name||'TV')+': Host PC IP đang là '+i.devIp+', phải là '+(window.hsPcIp||pcs[0]||'IP máy tính này')+'. Sửa lại trên TV rồi tắt TV hẳn, bật lại.');
    else line('dkTzS1',true,(i.name||'TV Samsung')+(i.model?' ('+i.model+')':'')+': Developer Mode đã bật cho máy tính này.');
    steps();
  });
}
function draw(s){
  st=s||st||{}; var pcs=st.pcIps||[];
  $('dkTzPcIp').textContent=window.hsPcIp||pcs[0]||'IP máy tính';
  line('dkTzS2',!!st.tools,st.tools?'Đã thấy Tizen Studio ở '+st.root+'.':'Chưa thấy Tizen Studio trên máy này. Cài xong bấm Kiểm tra lại.');
  var pr=st.profiles||[], sel=$('dkTzProf'), keep=sel.value||st.profile||st.active;
  sel.innerHTML=pr.length?pr.map(function(x){ return '<option value="'+esc(x.name)+'">'+esc(x.name)+(x.samsung?' (Samsung)':' (không phải Samsung)')+'</option>'; }).join(''):'<option value="">Chưa có chứng chỉ</option>';
  if(keep&&pr.some(function(x){return x.name===keep;})) sel.value=keep;
  var sam=pr.filter(function(x){return x.samsung;});
  line('dkTzS3',!st.tools?null:sam.length?true:false,!st.tools?'':sam.length?'Đã có chứng chỉ Samsung: '+sam.map(function(x){return x.name;}).join(', ')+'.':pr.length?'Chứng chỉ đang có không phải loại Samsung. Tạo chứng chỉ chọn Samsung › TV.':'Chưa có chứng chỉ Samsung. Tạo chứng chỉ ở bước trên rồi bấm Kiểm tra lại.');
  if(st.ip&&!$('dkTzIp').value) $('dkTzIp').value=st.ip;
  var inst=st.installed||!!auto();
  if(!st.ip&&auto()&&!$('dkTzIp').value) $('dkTzIp').value=auto().ip;
  $('dkTzDone').hidden=!inst;
  if(inst){ $('dkTzAuto').textContent='Cài lại / cập nhật'; }
  if(st.installed){ window.hsTzOpen=openOnTv; $('dkTzSum').textContent='Cài lại / cập nhật app trên TV Samsung'; $('dkTzGo').textContent='Cài lại'; $('dkTz').open=false; }
  steps();
  if(A.tvState) A.tvState();
}
function refresh(){ return D.samsung.state().then(draw).then(tvCheck); }
/* the number to type on the TV (Host PC IP), copied with one press */
(function(){ var b=$('knTzCopy'); if(!b) return; b.onclick=function(){
  var t=String($('dkTzPcIp').textContent||'').trim(); if(!/^\d{1,3}(\.\d{1,3}){3}$/.test(t)){ msg('warn','Chưa biết IP của máy tính này. Kiểm tra máy tính đã nối mạng rồi bấm Kiểm tra lại.'); return; }
  var done=function(){ b.textContent='Đã chép'; setTimeout(function(){ b.textContent='Sao chép'; },1600); };
  var old=function(){ var ta=document.createElement('textarea'); ta.value=t; ta.style.position='fixed'; ta.style.opacity='0'; document.body.appendChild(ta); ta.select(); try{ document.execCommand('copy'); done(); }catch(e){} document.body.removeChild(ta); };
  if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done,old); else old();
}; })();
D.samsung.onProgress(function(t){ msg('',t); });
$('dkTzCheck').onclick=function(){ msg('',''); refresh(); };
$('dkTzIp').addEventListener('change',tvCheck);
$('dkTzFind').onclick=function(){
  var b=this; b.disabled=true; b.textContent='Đang tìm...'; $('dkTzList').innerHTML='';
  D.samsung.find().then(function(list){
    b.disabled=false; b.textContent='Tìm TV Samsung';
    if(!list||!list.length){ msg('warn','Chưa thấy TV Samsung nào. Kiểm tra TV đang bật và cùng mạng, hoặc xem IP trên TV (Cài đặt › Chung › Mạng › Trạng thái mạng) rồi gõ vào.'); return; }
    msg('',''); if(list.length===1){ $('dkTzIp').value=list[0].ip; tvCheck(); }
    $('dkTzList').innerHTML=list.map(function(x){ return '<button class="hs-btn" type="button" data-ip="'+esc(x.ip)+'">'+esc(x.name)+' · '+esc(x.ip)+'</button>'; }).join('');
    [].forEach.call($('dkTzList').querySelectorAll('[data-ip]'),function(el){ el.onclick=function(){ $('dkTzIp').value=el.getAttribute('data-ip'); tvCheck(); }; });
  });
};
/* its own (28/12/2026): the one of the LG part is not seen here, a failed install stopped with "tvRep is not defined" before its message was shown */
function tvRep(k,err){ try{ if(window.hsRep&&window.hsRep.tv) window.hsRep.tv(k,err); }catch(e){} }
$('dkTzGo').onclick=function(){
  if(busy) return;
  var ip=$('dkTzIp').value.trim();
  if(!ip){ msg('warn','Gõ IP của TV Samsung, hoặc bấm Tìm TV Samsung.'); return; }
  busy=true; this.disabled=true;
  if(A.tvType()!=='samsung') A.setTvType('samsung');
  var b=this, c=code();
  D.samsung.install(ip,$('dkTzProf').value,c).then(function(r){
    busy=false; b.disabled=false;
    if(!(r&&r.ok)){ if(A.log) A.log('cài app TV Samsung (Tizen Studio) lỗi: '+((r&&r.err)||'')); tvRep('samsung','Tizen Studio: '+((r&&r.err)||'Chưa cài được.')); }
    if(r&&r.ok){ msg('ok','Đã cài xong và mở Hóng Sub trên TV. TV tự nối với máy tính (mã '+c+'). Chọn cổng HDMI của máy PS5 ở bước 4 là phụ đề nằm trên hình game.'); if(A.toast) A.toast('Đã cài Hóng Sub lên TV Samsung'); refresh(); }
    else msg('err',(r&&r.err)||'Chưa cài được.');
  });
};
/* the automatic install: no Tizen Studio (sign in to Samsung once, the computer gets the certificates, signs and installs) */
$('dkTzAuto').onclick=function(){
  if(busy) return;
  var ip=$('dkTzIp').value.trim();
  if(!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)){ msg('warn','Gõ IP của TV Samsung, hoặc bấm Tìm TV Samsung.'); $('dkTzIp').focus(); return; }
  if(window.hsPcIp&&ip===window.hsPcIp){ msg('warn','Đây là IP của chính máy tính này, không phải của TV. Xem IP của TV trên TV: Cài đặt › Chung › Mạng › Trạng thái mạng › Cài đặt IP.'); $('dkTzIp').focus(); return; }
  var RAW=(D.ps&&D.ps.raw)||D.tzraw;
  if(!window.hsTzi||!RAW){ msg('err','Bản Hóng Sub này chưa cài tự động được. Cập nhật Hóng Sub rồi thử lại.'); return; }
  busy=true; var b=this; b.disabled=true;
  if(A.tvType()!=='samsung') A.setTvType('samsung');
  var c=code(), say=function(t){ msg('',t); if(A.log&&!/\d+%$/.test(t)) A.log('TV Samsung: '+t); };
  RAW.call('pcaddr:'+ip).then(function(r){ return window.hsTzi.install(ip,c,(r&&r.addr)||'',say); }).then(function(r){
    busy=false; b.disabled=false;
    A.save('tzAuto',{ip:ip,duid:r&&r.duid||'',at:Date.now()});
    msg('ok','Đã cài xong và mở Hóng Sub trên TV (mã '+c+'). TV tự nối với máy tính. Có thể tắt Developer Mode trên TV. Chọn cổng HDMI của máy PS5 trên TV là phụ đề nằm trên hình game.');
    if(A.toast) A.toast('Đã cài Hóng Sub lên TV Samsung'); refresh();
  },function(e){
    busy=false; b.disabled=false;
    var t=String(e&&e.message||e);
    msg('err',t); if(A.log) A.log('cài app TV Samsung (tự động) lỗi: '+t); tvRep('samsung',t);
  });
};
$('dkTzOpen').onclick=function(){ openOnTv(); };
refresh();
})();

/* ---------- this computer on the home network: shown in every TV guide (found by itself, checked again every minute) ---------- */
(function(){
  var D=window.hsDeskApi; if(!D||!D.netInfo) return;
  function fill(n){
    if(!n||!n.ip) return;
    var pre=n.ip.split('.').slice(0,3).join('.')+'.';
    var html='Máy tính này: IP <b>'+n.ip+'</b>'+(n.port?', Hóng Sub nhận TV ở cổng <b>'+n.port+'</b>':'')+'. TV phải dùng chung mạng wifi/modem với máy tính: IP của TV thường bắt đầu bằng <b>'+pre+'</b>';
    document.querySelectorAll('[data-pcinfo]').forEach(function(el){ el.innerHTML=html; el.hidden=false; });
    ['hsTvGuidePcIp','dkTzPcIp'].forEach(function(id){ var el=document.getElementById(id); if(el) el.textContent=n.ip; });
    window.hsPcIp=n.ip;
    var th=document.getElementById('knAndThu'); if(th){ th.hidden=!(n.thu&&n.port); document.getElementById('knAndThuUrl').textContent=n.ip+':'+n.port+'/tv'; }   /* 27/12/2026: a test build hands out its own TV app from this computer */
  }
  function look(){ var t=document.getElementById('hsTvIp'), z=document.getElementById('dkTzIp'), A=window.hsApi, sam=A&&A.tvType&&A.tvType()==='samsung';
    var tv=sam?((z&&z.value.trim())||(t&&t.value.trim())):((t&&t.value.trim())||(z&&z.value.trim()));   /* the TV being set up decides which of this computer's addresses to show */
    D.netInfo(tv||'').then(fill).catch(function(){}); }
  look(); setInterval(look,60000);
  window.hsNetLook=look;
})();

/* ---------- how to put the TV app on each kind of TV ---------- */
(function(){
  var tzGo=document.getElementById('hsTvGuideTz'); if(tzGo) tzGo.addEventListener('click',function(){ var A2=window.hsApi; document.getElementById('hsTvGuide').classList.remove('open'); if(A2&&A2.setTvType) A2.setTvType('samsung'); var b=document.querySelector('[data-p=ketnoi]'); if(b) b.click(); setTimeout(function(){ var d=document.getElementById('dkTz'); if(d){ d.open=true; d.scrollIntoView({behavior:'smooth',block:'start'}); } },150); });
  var $=function(id){return document.getElementById(id);}, A=window.hsApi, D=window.hsDeskApi, m=$('hsTvGuide'); if(!m) return;
  function tab(g){
    m.querySelectorAll('.hs-tabs [data-g]').forEach(function(b){ b.setAttribute('aria-selected',b.dataset.g===g?'true':'false'); });
    m.querySelectorAll('.hs-gd').forEach(function(d){ d.hidden=d.dataset.g!==g; });
  }
  function open(g){
    var t=g||(A&&A.tvType&&A.tvType())||'android'; tab(t==='samsung'||t==='lg'?t:'android');
    m.classList.add('open'); var x=$('hsTvGuideX'); if(x) x.focus();
    if(window.hsNetLook) window.hsNetLook();
  }
  function close(){ m.classList.remove('open'); }
  m.querySelectorAll('.hs-tabs [data-g]').forEach(function(b){ b.addEventListener('click',function(){ tab(b.dataset.g); }); });
  $('hsTvGuideX').addEventListener('click',close);
  m.addEventListener('click',function(e){ if(e.target===m) close(); });
  document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&m.classList.contains('open')) close(); });
  document.querySelectorAll('[data-tvguide]').forEach(function(b){ b.addEventListener('click',function(){ open(b.dataset.tvguide); }); });
  window.hsTvGuide=open;
})();

/* ---------- Mac ---------- */
(function(){
  var D=window.hsDeskApi, A=window.hsApi; if(!D||D.platform!=='darwin') return;   /* A: 28/12/2026, the messages of the screen permission stopped with "A is not defined" */
  document.documentElement.classList.add('hs-mac');
  var $=function(id){return document.getElementById(id);};
  /* PS5 on a Mac: Sony's PS Remote Play for Mac, Hóng Sub reads its window */
  var kn=$('p-ketnoi'), col=kn&&kn.querySelector('.dk-cols>div');
  if(col){
    var c=document.createElement('div'); c.className='dk-card';
    c.innerHTML='<h2>PS5 / PS4 trên Mac</h2><ol class="dk-steps">'+
      '<li>Trên PS5 bật <b>Settings › System › Remote Play › Enable Remote Play</b>.</li>'+
      '<li>Cài app <button class="dk-link" type="button" data-macurl="https://www.playstation.com/en-vn/support/games/playstation-remote-play-on-pc-and-mac/">PS Remote Play cho Mac</button> của Sony, đăng nhập và kết nối PS5.</li>'+
      '<li>Về <b>Màn hình chơi</b>, bấm <b>App PS Remote Play của Sony</b>: Hóng Sub tự tìm cửa sổ đó và đọc phụ đề.</li>'+
      '<li>Lần đầu Mac hỏi quyền <b>Ghi màn hình</b>: bật cho Hóng Sub, rồi tắt hẳn Hóng Sub (Cmd+Q) và mở lại.</li></ol>'+
      '<div class="hs-macnote" id="hsMacScr" hidden></div>';
    col.insertBefore(c,col.firstChild);
    c.querySelectorAll('[data-macurl]').forEach(function(b){ b.addEventListener('click',function(){ D.openUrl(b.dataset.macurl); }); });
  }
  /* the screen-recording permission: without it the Mac gives Hóng Sub a black picture */
  var emp=$('hsEmpty'), warn=document.createElement('div'); warn.className='hs-macnote'; warn.hidden=true;
  function plainWarn(){
    warn.innerHTML='<b>Mac chưa cho Hóng Sub ghi màn hình.</b><ol style="margin:6px 0 0 18px;padding:0"><li>Bấm <b>Cấp quyền</b>. Nếu trong danh sách đã có <b>Hong Sub</b> từ bản trước, Hóng Sub tự xóa dòng cũ đó (dòng cũ bật cũng không còn tác dụng).</li><li>Mac hỏi thì bấm <b>Open System Settings</b>, bật <b>Hong Sub</b> trong danh sách.</li><li>Mac hỏi tiếp thì bấm <b>Quit &amp; Reopen</b> (hoặc bấm <b>Mở lại Hóng Sub</b> ở dưới).</li></ol><div class="hs-row" style="margin-top:8px"><button class="hs-btn pri" type="button" data-mp="fix">Cấp quyền</button><button class="hs-btn" type="button" data-mp="re">Mở lại Hóng Sub</button></div>';
    warn.querySelector('[data-mp=fix]').onclick=function(){ (D.mac.fix?D.mac.fix():Promise.resolve(D.mac.openScreen())).then(function(){ A.status('warn','Bật Hong Sub trong Ghi màn hình, rồi bấm Quit & Reopen (hoặc Mở lại Hóng Sub).'); }); };
    warn.querySelector('[data-mp=re]').onclick=function(){ D.mac.relaunch(); };
  }
  plainWarn();
  if(emp&&emp.firstElementChild) emp.firstElementChild.appendChild(warn);
  /* the permission is on in the list but does not work (after an update the Mac no longer matches it to the new app):
     clear it, the Mac asks again; then Hóng Sub opens again by itself */
  var stale=false;
  window.hsMacPerm=function(c){
    stale=true; warn.hidden=false;
    warn.innerHTML='<b>Mac đang chặn Hóng Sub xem cửa sổ PS Remote Play.</b> Thường gặp sau khi cập nhật Hóng Sub: quyền <b>Ghi màn hình</b> cũ không còn dùng được.<ol style="margin:6px 0 0 18px;padding:0"><li>Bấm <b>Cấp lại quyền</b>. Mac hỏi thì bấm <b>Mở Cài đặt hệ thống</b> / <b>Cho phép</b>, bật <b>Hóng Sub</b> trong danh sách Ghi màn hình (nếu có 2 dòng Hóng Sub, bật cả hai).</li><li>Bấm <b>Mở lại Hóng Sub</b>.</li></ol><div class="hs-row" style="margin-top:8px"><button class="hs-btn pri" type="button" data-mf="fix">Cấp lại quyền</button><button class="hs-btn" type="button" data-mf="re">Mở lại Hóng Sub</button></div>';
    warn.querySelector('[data-mf=fix]').onclick=function(){ D.mac.fix().then(function(){ A.status('warn','Bật Hóng Sub trong Ghi màn hình, rồi bấm Mở lại Hóng Sub.'); }); };
    warn.querySelector('[data-mf=re]').onclick=function(){ D.mac.relaunch(); };
    A.status('warn','Mac chưa cho Hóng Sub thấy cửa sổ PS Remote Play: bấm Cấp lại quyền.');
    if(window.hsGo) hsGo('choi');
  };
  /* at start: the permission says on, yet no other app's window can be seen */
  setTimeout(function(){ if(!D.mac.check) return; D.mac.check().then(function(c){ if(c&&c.status==='granted'&&c.windows>0&&c.named===0) window.hsMacPerm(c); }).catch(function(){}); },4000);
  function scr(){ D.mac.screen().then(function(st){
    var ok=st==='granted'&&!stale; if(!stale) warn.hidden=ok;
    var n=document.getElementById('hs'+'MacScr'); if(n){ n.hidden=false; n.innerHTML=ok?'Quyền Ghi màn hình: đã bật.':'Quyền Ghi màn hình: <b>chưa bật</b>. <button class="dk-link" type="button">Mở cài đặt</button>'; var b=n.querySelector('button'); if(b) b.onclick=function(){ D.mac.openScreen(); }; }
  }).catch(function(){}); }
  scr(); setInterval(scr,5000);
  /* words that differ on a Mac */
  var tip=$('hsVoiceTipD'); if(tip){ var p=tip.querySelector('p'); if(p) p.innerHTML='Mac chưa có giọng tiếng Việt. Bấm nút dưới: <b>Nội dung được đọc › Giọng hệ thống › Quản lý giọng</b>, tìm <b>Tiếng Việt</b>, tải giọng <b>Linh</b>, rồi mở lại Hóng Sub.'; var b2=tip.querySelector('button'); if(b2) b2.textContent='Mở cài đặt giọng đọc của Mac'; }
  var vs=$('hsVoiceSet'); if(vs) vs.textContent='Mở cài đặt giọng đọc của Mac';
  document.querySelectorAll('#p-giong .hs-note').forEach(function(n){ if(/^Các bộ đọc có trong danh sách/.test(n.textContent)) n.innerHTML='Các bộ đọc: <b>Google</b> (giọng nữ, cần mạng, không cần mã) và <b>giọng của Mac</b> (giọng Linh tiếng Việt, đọc không cần mạng). Mất mạng thì Hóng Sub tự đọc bằng giọng của Mac.'; else if(/Microsoft An|của Windows/.test(n.textContent)) n.textContent='Muốn đọc không cần mạng: tải giọng Linh (Tiếng Việt) trong cài đặt giọng đọc của Mac rồi mở lại Hóng Sub.'; });
  document.querySelectorAll('.dk-steps li, #p-ketnoi .hs-note').forEach(function(li){ if(/C:\\tizen-studio|Windows 64-bit/.test(li.innerHTML)) li.innerHTML=li.innerHTML.replace(/bản Windows 64-bit vào C:\\tizen-studio|\(Windows 64-bit\) vào C:\\tizen-studio|Windows 64-bit/g,'bản macOS vào thư mục tizen-studio trong Home'); });
  var sn=document.querySelector('#dkSrcSony small'); if(sn&&/Windows/.test(sn.textContent)) sn.textContent=sn.textContent.replace(/Windows/g,'Mac');
})();


/* ---------- Hồ sơ game thủ: tên, ảnh đại diện, danh hiệu, điểm danh, Hóng Xu, báo câu dịch sai
   (12/12/2026, shop: "tạo hồ sơ cá nhân cho từng người chơi, hệ thống danh hiệu, điểm danh" + "nhớ cái danh hiệu luôn").
   Hồ sơ theo máy (mã máy ngẫu nhiên của app, chưa đăng nhập Google/Apple). Máy chủ honggame.store giữ xu và tính danh hiệu.
   Giờ chơi đếm trên máy, chỉ gửi một lần khi dừng dịch: không gửi gì lên máy chủ trong lúc đang dịch. Không hiện số câu đã dịch. ---------- */
(function(){
'use strict';
var $=function(id){return document.getElementById(id);};
var A=window.hsApi;
if(!A||!A.me||!$('p-hoso')) return;
var S=A.S;
var API=(location.hostname==='honggame.store'?'':'https://honggame.store')+'/wp-json/hgs-sub/v1/me';
var AV={
  pad:'<path d="M6 9h12a4 4 0 0 1 3.7 5.5l-1 2.4a2 2 0 0 1-3.4.5L15.5 16h-7l-1.8 1.4a2 2 0 0 1-3.4-.5l-1-2.4A4 4 0 0 1 6 9z"/><path d="M8 11.5v3M6.5 13h3"/><circle cx="16" cy="12" r="1"/><circle cx="17.5" cy="14" r="1"/>',
  sword:'<path d="M20 4l-9.5 9.5M20 4h-4.5M20 4v4.5"/><path d="M7.5 12.5l4 4M5 15l4 4M3.5 20.5l3-3"/>',
  skull:'<path d="M12 3a8 8 0 0 0-5 14.2V20h10v-2.8A8 8 0 0 0 12 3z"/><circle cx="9" cy="11" r="1.7"/><circle cx="15" cy="11" r="1.7"/><path d="M10.5 20v-2.5M13.5 20v-2.5"/>',
  crown:'<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/><path d="M6 16h12"/>',
  bolt:'<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  flame:'<path d="M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-3.5 2-5.5 1 1.5 2 2 2.5 2.5C12 7.5 12 5 12 3z"/>',
  ghost:'<path d="M5 21V11a7 7 0 0 1 14 0v10l-2.4-2-2.3 2-2.3-2-2.3 2-2.3-2z"/><circle cx="9.5" cy="11" r="1"/><circle cx="14.5" cy="11" r="1"/>',
  star:'<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  moon:'<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/><path d="M16 4v3M14.5 5.5h3"/>',
  cat:'<path d="M4 20V5l4.5 3.5h7L20 5v15z"/><circle cx="9" cy="14" r="1"/><circle cx="15" cy="14" r="1"/><path d="M11 17h2"/>',
  helm:'<path d="M4 16a8 8 0 0 1 16 0v4H4z"/><path d="M4 16h7v4M13.5 12.5H20"/>',
  gem:'<path d="M6 3h12l4 6-10 12L2 9z"/><path d="M2 9h20M9 3l3 18 3-18"/>'
};
var AVS=['pad','sword','skull','crown','bolt','flame','ghost','star','moon','cat','helm','gem'];
/* 13/12/2026: ảnh tải từ máy (pic), khung avatar (fr), gold: khung Hoàng kim và vương miện */
function setAv(el,id,pic,fr,gold){
  if(!el) return; id=AV[id]?id:'pad'; el.dataset.av=id;
  if(fr) el.dataset.fr=fr; else delete el.dataset.fr;
  el.classList.toggle('gold',!!gold);
  var u=pic&&/^https:\/\/honggame\.store\//.test(pic)?pic:'';
  el.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+AV[id]+'</svg>'+(u?'<img alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="'+esc(u)+'">':'')+(gold?'<i class="me-crown" aria-hidden="true"></i>':'');
  var im=el.querySelector('img'); if(im){ im.onload=function(){ el.classList.add('has-pic'); }; im.onerror=function(){ im.remove(); el.classList.remove('has-pic'); }; }
  el.classList.remove('has-pic');
}
function avOf(el,m){ setAv(el,m.av,m.pic,m.frShow!=null?m.frShow:m.fr,m.gold); }
/* ---------- chữ Khách VIP cạnh tên (15/12/2026, shop: "khách VIP để chữ ra luôn đi"; bản iPhone cắt đoạn này) ---------- */
function goldTag(g){ return g&&!noSell()?'<span class="me-vtag">Khách VIP</span>':''; }
function goldWord(g){ return g&&!noSell()?'KHÁCH VIP':''; }
/* ---------- end of chữ Khách VIP ---------- */
function noSell(){ var c=document.documentElement.classList; return c.contains('hs-ios')||(c.contains('hs-play')&&!c.contains('hs-gplay'))||!!window.HSIOS; }
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function num(n){ return (Math.round(+n||0)).toLocaleString('vi-VN'); }
var ME=A.load('meCache',null), busy=false, lastGet=0;
/* 17/12/2026 (shop: "đợi làm nút đi"): game thủ tự xóa hồ sơ ngay trong app. OFF = đã xóa: từ đó app không gọi máy chủ
   hồ sơ và máy chủ chat nữa (gọi là máy chủ tạo lại một hồ sơ trống), cho tới khi người dùng bấm Tạo hồ sơ mới. */
var OFF=!!A.load('meOff',0), GONE='Bạn đã xóa hồ sơ game thủ. Mở mục Bạn bè rồi bấm Tạo hồ sơ mới để dùng lại.';

function call(path,body,keep){
  if(OFF&&path!=='/del') return Promise.reject(new Error(GONE));
  body=body||{}; body.dev=A.me.dev(); body.p=A.me.plat();
  return fetch(API+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),keepalive:!!keep}).then(function(r){
    return r.json().catch(function(){ return {}; }).then(function(j){ if(!r.ok||!j||(j.code&&j.message&&!j.ok)) throw new Error((j&&j.message)||'Máy chủ của shop chưa trả lời, thử lại sau.'); return j; });
  });
}
function msg(t){ var m=$('meMsg'); if(!m) return; m.hidden=!t; m.textContent=t||''; }
var toastT=0;
function toast(t){
  var el=$('meToast'); if(!el){ el=document.createElement('div'); el.className='me-toast'; el.id='meToast'; el.setAttribute('role','status'); (document.getElementById('hs')||document.body).appendChild(el); }
  el.innerHTML='<i class="me-coin" aria-hidden="true"></i><span>'+esc(t)+'</span>'; el.hidden=false; clearTimeout(toastT); toastT=setTimeout(function(){ el.hidden=true; },3200);
}

/* ---- vẽ hồ sơ ---- */
function draw(m){
  if(!m||OFF) return;   /* OFF: câu trả lời về muộn sau khi người dùng đã xóa hồ sơ thì bỏ, không nhớ lại */
  ME=m; A.save('meCache',m);
  var chip=$('dkMeChip'); if(chip){ chip.hidden=false; avOf($('dkMeAv'),m); $('dkMeXu').textContent=num(m.xu); $('dkMeDot').hidden=!!m.ck; chip.title=m.ck?'Hồ sơ game thủ':'Hôm nay chưa điểm danh: bấm để nhận Hóng Xu'; }
  avOf($('meAv'),m); $('meName').textContent=m.name||'Game thủ'; $('meName').classList.toggle('gold',!!m.gold);
  var t=(m.titles||[]).filter(function(x){ return x.id===m.title; })[0]||{name:'Tân binh',r:1};
  $('meTitle').textContent=t.name; $('meTitle').dataset.r=t.r;
  $('meLv').textContent=m.lv; $('meLv2').textContent=m.lv;
  var span=Math.max(1,m.lvTo-m.lvFrom), done=Math.max(0,Math.min(span,m.xuAll-m.lvFrom));
  $('meXpBar').style.width=Math.round(done/span*100)+'%';
  $('meXpTx').textContent='còn '+num(m.lvTo-m.xuAll)+' xu nữa lên cấp '+(m.lv+1);
  $('meXu').textContent=num(m.xu); $('meXuAll').textContent='Đã kiếm tổng cộng '+num(m.xuAll)+' xu';
  $('meStreak').innerHTML=num(m.streak)+'<em>ngày</em>'; $('meHours').innerHTML=String(m.hours).replace('.',',')+'<em>giờ</em>';
  $('meGames').textContent=num(m.games); $('meBad').textContent=num(m.bad);
  /* điểm danh: 7 ô của vòng 7 ngày hiện tại */
  var pos=m.ck?((m.streak-1)%7)+1:(m.streak%7)+1, days='', got=0,
      OK='<svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L19 7"/></svg>',
      GIFT='<svg viewBox="0 0 24 24"><path d="M4 11h16v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM3 7h18v3H3zM11 7h2v14h-2zM12 7c-1.5-3-5-3.6-5-1.4C7 7 9 7 12 7zm0 0c1.5-3 5-3.6 5-1.4C17 7 15 7 12 7z"/></svg>';
  for(var d=1;d<=7;d++){ var g=(d<pos||(m.ck&&d===pos)), cls=g?' got':(!m.ck&&d===pos?' now':''); if(g) got=d; if(d===7) cls+=' big';
    days+='<div class="me-day'+cls+'"><i class="dot">'+(d===7?GIFT:(g?OK:d))+'</i><small>'+(cls.indexOf('now')>=0?'Hôm nay':'Ngày '+d)+'</small><em><i class="me-coin" aria-hidden="true"></i>+'+(d===7?m.ck7:m.ckBase)+'</em></div>'; }
  $('meDays').innerHTML=days; $('meDays').style.setProperty('--p',String(got>=7?1:Math.max(0,(got-1)*0.1603)));   /* 6 ô thường + ô quà rộng hơn: tâm ô cách đều 13,4% */
  var left=7-got;
  $('meCkStreak').textContent=m.streak>0?(num(m.streak)+' ngày liên tiếp'):'Bắt đầu chuỗi điểm danh';
  $('meCkHint').textContent=got>=7?'Bạn vừa mở hộp quà '+m.ck7+' Hóng Xu. Mai bắt đầu vòng mới.'
    :(!m.ck&&pos===7?'Điểm danh hôm nay là mở hộp quà '+m.ck7+' Hóng Xu.'
    :(m.ck&&left===1?'Mai điểm danh là mở hộp quà '+m.ck7+' Hóng Xu.':'Còn '+left+' ngày nữa mở hộp quà '+m.ck7+' Hóng Xu.'));
  $('meCkStreak').parentNode.parentNode.classList.toggle('off',!m.streak);
  var b=$('meCkBtn'); b.disabled=!!m.ck; b.innerHTML=m.ck?'✓ Đã điểm danh hôm nay, mai quay lại nhé':'<i class="me-coin" aria-hidden="true"></i>Điểm danh nhận '+m.ckXu+' Hóng Xu';
  $('meCkNote').textContent=m.streakMax>1?'Kỷ lục '+m.streakMax+' ngày':'';
  /* danh hiệu */
  var own=0, h='', tl=(m.titles||[]);
  var tiOne=function(x){
    h+='<button type="button" class="me-ti '+(x.own?'own':'lock')+(x.id===m.title?' on':'')+'" data-t="'+esc(x.id)+'"'+(x.own?'':' disabled')+'><span class="me-tt" data-r="'+x.r+'">'+esc(x.name)+'</span>'
      +(x.own?'<span class="me-use">'+(x.id===m.title?'Đang đeo':'Đeo')+'</span>':'')+'<p>'+esc(x.how)+'</p>'
      +(x.own||!x.need?'':'<div class="me-bar"><i style="width:'+Math.round(x.have/x.need*100)+'%"></i></div>')+'</button>'; };
  tl.forEach(function(x){ if(x.own) own++; });
  if(tl.some(function(x){ return x.g; })){   /* máy chủ mới chia danh hiệu theo nhóm */
    var GO=['Điểm danh','Giờ chơi','Game','Cấp và Hóng Xu','Cộng đồng','Thâm niên và hồ sơ'], by={};
    tl.forEach(function(x){ var g=x.g||'Khác'; (by[g]=by[g]||[]).push(x); if(GO.indexOf(g)<0) GO.push(g); });
    GO.forEach(function(g){ var L=by[g]; if(!L) return; L.sort(function(a,b){ return (a.need||0)-(b.need||0)||a.r-b.r; });
      h+='<div class="me-tig"><b>'+esc(g)+'</b><small>'+L.filter(function(x){ return x.own; }).length+'/'+L.length+' đã mở</small></div>'; L.forEach(tiOne); });
  } else tl.forEach(tiOne);
  $('meTitles').innerHTML=h; $('meTiCnt').textContent=own+'/'+(m.titles||[]).length+' đã mở';
  var r=m.rules||{};
  $('meWays').innerHTML='<li><i>📅</i>Điểm danh mỗi ngày<b>+'+m.ckBase+' <i class="me-coin"></i></b></li>'
    +'<li><i>🔥</i>Ngày thứ 7 liên tiếp<b>+'+m.ck7+' <i class="me-coin"></i></b></li>'
    +'<li><i>🎮</i>Chơi game với Hóng Sub '+(r.play||10)+' phút<b>+1 <i class="me-coin"></i></b></li>'
    +'<li><i>🚩</i>Báo câu dịch sai, shop xác nhận đúng<b>+'+(r.badOk||20)+' <i class="me-coin"></i></b></li>';
  $('meTop').innerHTML=(m.top&&m.top.length)?m.top.map(function(g){ return '<li><span>'+esc(g.g)+'</span><b>'+String(g.h).replace('.',',')+' giờ</b></li>'; }).join(''):'<li class="me-empty">Chơi game với Hóng Sub, game của bạn sẽ hiện ở đây.</li>';
  $('meLog').innerHTML=(m.log&&m.log.length)?m.log.map(function(x){ var dt=new Date(x.t);
    return '<li><b class="'+(x.amt<0?'neg':'')+'">'+(x.amt>0?'+':'')+num(x.amt)+'</b><span>'+esc(x.why)+'</span><small>'+('0'+dt.getDate()).slice(-2)+'/'+('0'+(dt.getMonth()+1)).slice(-2)+'</small></li>'; }).join(''):'<li class="me-empty">Chưa có gì, điểm danh để nhận xu đầu tiên.</li>';
  meShopUi(m);
  meMore(m);
  meV4(m);
}

/* ---------- Hóng Xu: đổi xu ra quà (không có trên iPhone: bản iPhone cắt nguyên đoạn này) ----------
   23/12/2026 (shop: "Bỏ đổi xu qua VIP, xu đổi thêm quà khác"): xu không còn đổi ra ngày VIP. Máy chủ vẫn gửi danh sách
   m.shop (các bản cũ còn đọc nó, bấm đổi thì máy chủ từ chối); ở đây không bày ra nữa. Quà đang có: phiếu giảm giá ở shop. */
function meShopUi(m){
  var box=$('meShop'); if(!box) return;
  box.innerHTML=''; box.hidden=true;
  /* phiếu giảm giá ở shop Hóng Game (13/12/2026): xu đổi ra mã giảm giá dùng 1 lần ở honggame.store */
  var cb=$('meCpBox'), cp=m.cp;
  if(!cb) return;
  cb.hidden=!(cp&&cp.opts&&cp.opts.length);
  var em=$('meShopEmpty'); if(em) em.hidden=!cb.hidden;
  if(cb.hidden) return;
  $('meCp').innerHTML=cp.opts.map(function(o){ var ok=m.xu>=o.xu;
    return '<div class="me-opt"><div><b>Giảm '+num(o.vnd)+'đ</b><span><i class="me-coin"></i>'+num(o.xu)+' xu'+(o.min?' · đơn từ '+num(o.min)+'đ':'')+'</span></div><button type="button" class="hs-btn'+(ok?' pri':'')+'" data-c="'+esc(o.id)+'"'+(ok?'':' disabled')+'>'+(ok?'Đổi':'Còn thiếu '+num(o.xu-m.xu))+'</button></div>'; }).join('');
  $('meCp').querySelectorAll('button[data-c]').forEach(function(bt){ bt.addEventListener('click',function(){
    if(!bt.dataset.sure){ bt.dataset.sure='1'; bt.textContent='Bấm lần nữa để đổi'; setTimeout(function(){ if(bt.isConnected&&!bt.disabled){ delete bt.dataset.sure; bt.textContent='Đổi'; } },4000); return; }
    bt.disabled=true; bt.textContent='Đang đổi...';
    call('/coupon',{opt:bt.dataset.c}).then(function(r){ draw(r); toast('Mã giảm '+num(r.vnd)+'đ: '+r.coupon); })
      .catch(function(e){ msg(e.message); bt.disabled=false; bt.textContent='Đổi'; delete bt.dataset.sure; });
  }); });
  var now=Date.now();
  $('meCpMine').innerHTML=(cp.mine||[]).map(function(x){ var dt=new Date(x.until), old=x.used||x.until<now;
    return '<li class="'+(old?'used':'')+'"><code>'+esc(x.code)+'</code><span>Giảm '+num(x.vnd)+'đ · '+(x.used?'đã dùng':x.until<now?'hết hạn':'hạn '+('0'+dt.getDate()).slice(-2)+'/'+('0'+(dt.getMonth()+1)).slice(-2))+'</span>'
      +(old?'':'<button type="button" class="hs-btn" data-cc="'+esc(x.code)+'">Chép mã</button>')+'</li>'; }).join('')
    +((cp.mine&&cp.mine.length)?'<li><span>Dán mã ở bước thanh toán trên honggame.store.</span><button type="button" class="hs-btn" data-go="1">Mở shop</button></li>':'');
  $('meCpMine').querySelectorAll('button[data-cc]').forEach(function(b){ b.addEventListener('click',function(){ copy(b.dataset.cc); toast('Đã chép mã '+b.dataset.cc); }); });
  $('meCpMine').querySelectorAll('button[data-go]').forEach(function(b){ b.addEventListener('click',function(){ openUrl('https://honggame.store/'); }); });
}
/* ---------- end of Hóng Xu đổi ---------- */

/* ---------- bước 2 (13/12/2026, shop: "còn mấy cái kia nữa"): bảng xếp hạng, mời bạn, bình chọn game, thẻ khoe thành tích ---------- */
function openUrl(u){ try{ if(window.HSPhone&&HSPhone.openUrl){ HSPhone.openUrl(u); return; } }catch(e){} try{ if(window.hsDeskApi&&hsDeskApi.openUrl){ hsDeskApi.openUrl(u); return; } }catch(e){} window.open(u,'_blank','noopener'); }
function copy(t){
  try{ if(navigator.clipboard&&navigator.clipboard.writeText){ navigator.clipboard.writeText(t).catch(function(){ copy2(t); }); return; } }catch(e){} copy2(t);
}
function copy2(t){ var a=document.createElement('textarea'); a.value=t; a.setAttribute('readonly',''); a.style.cssText='position:fixed;left:-9999px;top:0'; document.body.appendChild(a); a.select(); try{ document.execCommand('copy'); }catch(e){} a.remove(); }
var LINK='https://honggame.store/hong-sub';
function hm(min){ min=+min||0; if(min<60) return min+' phút'; var h=Math.floor(min/60), r=min%60; return h+' giờ'+(r?' '+r+' phút':''); }

/* ---- bảng xếp hạng ---- */
var RK={k:'week',game:'',t:0,busy:false};
function rkVal(v,u){ return u==='xu'?num(v)+' xu':u==='day'?num(v)+' ngày':hm(v); }
function rkLoad(force){
  if(RK.busy) return; if(!force&&Date.now()-RK.t<60000) return;
  RK.busy=true; RK.t=Date.now();
  call('/top',{kind:RK.k,game:RK.game,v4:1}).then(function(r){
    var sel=$('meRkGame'); sel.hidden=true;
    if(r.kind==='game'){ RK.game=r.game||''; sel.innerHTML=(r.games||[]).map(function(g){ return '<option'+(g===RK.game?' selected':'')+'>'+esc(g)+'</option>'; }).join(''); }
    $('meRkList').innerHTML=(r.rows&&r.rows.length)?r.rows.map(function(x){
      var cls=(x.me?' me':'')+(x.gold?' gold':'')+(x.pid?' go':'');
      return '<li'+(cls?' class="'+cls.slice(1)+'"':'')+(x.pid?' data-pid="'+esc(x.pid)+'" tabindex="0" role="button" title="Xem hồ sơ '+esc(x.name)+'"':'')+'><span class="rk">'+x.rk+'</span><span class="me-av" data-i="'+(x.rk-1)+'"></span><span class="who"><b>'+esc(x.name)+(x.me?' (bạn)':'')+goldTag(x.gold)+'</b><span class="me-tt" data-r="'+x.r+'">'+esc(x.tt)+'</span></span><span class="v">'+rkVal(x.v,r.unit)+'</span></li>'; }).join('')
      :'<li class="me-empty">'+(r.kind==='week'?'Tuần này chưa ai chơi. Bắt đầu dịch để lên bảng đầu tiên!':r.kind==='month'?'Tháng này chưa ai chơi. Bắt đầu dịch để lên bảng đầu tiên!':r.kind==='year'?'Năm nay chưa ai chơi. Bắt đầu dịch để lên bảng đầu tiên!':r.kind==='streak'?'Chưa ai đang giữ chuỗi điểm danh.':'Chưa có ai trên bảng này.')+'</li>';
    $('meRkList').querySelectorAll('.me-av[data-i]').forEach(function(el){ var x=r.rows[+el.dataset.i]; if(x) setAv(el,x.av,x.pic,x.fr,x.gold); });
    onMark($('meRkList')); onAsk();
    var me=r.me||{};
    $('meRkMe').innerHTML=me.rk?'Bạn đang hạng <b>'+num(me.rk)+'</b> với <b>'+rkVal(me.v,r.unit)+'</b>.'
      :(r.kind==='week'||r.kind==='month'||r.kind==='year'||r.kind==='hours'||r.kind==='game'?'Bạn chưa có trên bảng này. Chơi game với Hóng Sub để lên bảng.':r.kind==='streak'?'Điểm danh hôm nay để có mặt trên bảng.':'Kiếm Hóng Xu để lên bảng.');
    var note='';
    if(r.ends&&(r.kind==='week'||r.kind==='month'||r.kind==='year')){ var d=Math.max(0,Math.ceil((r.ends-Date.now())/86400000)); note='Bảng mới sau '+num(d)+' ngày'+(r.kind==='week'?' · top 10 nhận danh hiệu':''); }
    else if(r.kind==='game') note='10 người chơi nhiều nhất';
    $('meRkNote').textContent=note;
  }).catch(function(e){ $('meRkList').innerHTML='<li class="me-empty">Chưa tải được bảng xếp hạng: '+esc(e.message)+'</li>'; RK.t=0; }).then(function(){ RK.busy=false; });
}
$('meRkTabs').addEventListener('click',function(e){ var b=e.target.closest('button[data-k]'); if(!b||b.dataset.k===RK.k) return;
  RK.k=b.dataset.k; $('meRkTabs').querySelectorAll('button').forEach(function(x){ x.classList.toggle('on',x===b); }); $('meRkList').innerHTML='<li class="me-empty">Đang tải...</li>'; rkLoad(true); });
$('meRkGame').addEventListener('change',function(){ RK.game=this.value; rkLoad(true); });
$('meRkList').addEventListener('click',function(e){ var li=e.target.closest('li[data-pid]'); if(li) pubOpen(li.dataset.pid); });
$('meRkList').addEventListener('keydown',function(e){ if(e.key!=='Enter'&&e.key!==' ') return; var li=e.target.closest('li[data-pid]'); if(li){ e.preventDefault(); pubOpen(li.dataset.pid); } });

/* ---- hồ sơ của game thủ khác (13/12/2026, shop: "có thể ấn vào hồ sơ từng game thủ") ---- */
var pub=null, pubPid='';
function pubOpen(pid){
  if(!pid) return;
  if(!pub){
    pub=document.createElement('div'); pub.className='me-dlg'; pub.id='mePubDlg'; pub.hidden=true;
    pub.innerHTML='<div class="me-box me-pub" role="dialog" aria-modal="true" aria-labelledby="mePubName"><div id="mePubBody"><p class="me-empty">Đang tải...</p></div>'
      +'<div class="me-act"><button type="button" class="hs-btn me-pub-fr" id="mePubFr" hidden>Kết bạn</button><button type="button" class="hs-btn me-rep" id="mePubRep" hidden>Báo ảnh không phù hợp</button><button type="button" class="hs-btn pri" id="mePubNo">Đóng</button></div></div>';
    (document.getElementById('hs')||document.body).appendChild(pub);
    $('mePubNo').addEventListener('click',function(){ pub.hidden=true; });
    $('mePubFr').addEventListener('click',frPubClick);
    pub.addEventListener('click',function(e){ if(e.target===pub) pub.hidden=true; });
    $('mePubRep').addEventListener('click',function(){
      var b=$('mePubRep');
      if(!b.dataset.sure){ b.dataset.sure='1'; b.textContent='Bấm lần nữa để báo'; return; }
      b.disabled=true; call('/report',{pid:pubPid}).then(function(){ b.hidden=true; toast('Đã báo shop, cảm ơn bạn'); }).catch(function(e){ msg(e.message); b.disabled=false; });
    });
  }
  pubPid=pid; pub.hidden=false; $('mePubBody').innerHTML='<p class="me-empty">Đang tải...</p>';
  pubU=null; $('mePubFr').hidden=true;
  var rb=$('mePubRep'); rb.hidden=true; rb.disabled=false; delete rb.dataset.sure; rb.textContent='Báo ảnh không phù hợp';
  call('/pub',{pid:pid}).then(function(u){
    if(pubPid!==pid) return;
    var dt=new Date(u.since);
    $('mePubBody').innerHTML='<div class="me-pub-top" data-cv="'+esc(u.cover||'hoanghon')+'"><div class="me-big"><span class="me-av" id="mePubAv"></span><span class="me-lv">'+u.lv+'</span></div>'
      +'<div class="me-who"><h3 id="mePubName" class="'+(u.gold?'gold':'')+'">'+esc(u.name)+(u.me?' (bạn)':'')+' '+goldTag(u.gold)+'</h3><span class="me-tt" data-r="'+u.r+'">'+esc(u.tt)+'</span> <span class="me-pub-on" id="mePubOn"'+(isOn(u.pid)?'':' hidden')+'><i class="on-pip"></i>Đang online</span>'
      +'<small>Cấp '+u.lv+' · chơi cùng Hóng Sub từ '+('0'+dt.getDate()).slice(-2)+'/'+('0'+(dt.getMonth()+1)).slice(-2)+'/'+dt.getFullYear()+(CONS[u.cons]?' · máy '+CONS[u.cons]:'')+'</small></div></div>'
      +(u.bio?'<p class="me-pub-bio">'+esc(u.bio)+'</p>':'')
      +'<div class="me-pub-st"><div><b>'+String(u.hours).replace('.',',')+'</b><small>giờ chơi</small></div><div><b>'+hm(u.week)+'</b><small>tuần này</small></div><div><b>'+num(u.streakMax)+'</b><small>ngày điểm danh liền</small></div><div><b>'+num(u.games)+'</b><small>game đã chơi</small></div></div>'
      +((u.fav||u.top||[]).length?'<h4 class="me-sub">Game yêu thích</h4><div class="me-pub-favs">'+(u.fav||u.top).slice(0,3).map(function(g){ return '<div>'+gImg(g.g)+'<b title="'+esc(g.g)+'">'+esc(g.g)+'</b></div>'; }).join('')+'</div>':'')
      +'<h4 class="me-sub">Danh hiệu ('+u.titles.length+'/'+u.nTitles+')</h4><div class="me-pub-ti">'+u.titles.map(function(t){ return '<span class="me-tt" data-r="'+t.r+'">'+esc(t.name)+'</span>'; }).join('')+'</div>';
    setAv($('mePubAv'),u.av,u.pic,u.fr,u.gold); if(!u.me) onDot($('mePubAv'),isOn(u.pid));
    rb.hidden=!u.canRep;
    frPubBtn(u); if(!u.me&&!FR.ws) frGo('pub');
  }).catch(function(e){ if(pubPid===pid) $('mePubBody').innerHTML='<p class="me-empty">'+esc(e.message)+'</p>'; });
}
document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&pub) pub.hidden=true; });

/* ---------- bạn bè và chat (13/12/2026, shop: "có chức năng kết bạn, chat", chọn "Làm chat trên Cloudflare") ----------
   Máy chủ chat riêng (Cloudflare, worker hongsub-chat). honggame.store ký "vé" cho máy này (POST /me/chat), app mở WebSocket bằng vé đó.
   Chỉ kết nối khi trang Hồ sơ hoặc khung chat đang mở, và một lần ngắn lúc mở app để biết có tin nhắn mới (không kết nối khi đang dịch).
   Chặn và báo game thủ có sẵn trong khung chat và hồ sơ. */
var FR={newReq:{},tab:'',ws:null,pass:null,st:null,want:false,live:false,off:false,retry:0,rt:0,ping:0,idle:0,open:'',chats:{},seen:{},more:{},wait:{},n:0};
FR.st=A.load('meFrState',null);
function frCard(){ return $('meFrCard'); }
function frPass(){
  if(OFF) return Promise.reject(new Error(GONE));
  if(FR.pass&&FR.pass.until>Date.now()) return Promise.resolve(FR.pass);
  var body={dev:A.me.dev(),p:A.me.plat()};
  return fetch(API+'/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}).then(function(r){
    return r.json().catch(function(){ return {}; }).then(function(j){
      if(r.status===404&&!(j&&j.ok)){ var e=new Error('none'); e.none=1; throw e; }
      if(!r.ok||!j||!j.ok||!j.t||!/^wss:\/\//.test(j.ws||'')) throw new Error((j&&j.message)||'Chưa kết nối được máy chủ chat.');
      FR.pass={t:j.t,ws:j.ws,pid:j.pid,max:j.max||500,until:Date.now()+11*3600000}; return FR.pass;
    });
  });
}
/* 15/12/2026 (shop: "ko có mục tin nhắn với kết bạn để người ta biết có người kết bạn"): giữ kết nối suốt lúc app đang mở để báo lời mời và tin mới; app chạy nền thì ngắt sau 2 phút */
function frNeed(){ return !document.hidden||!!FR.open; }
function frGo(why){
  if(OFF) return;
  FR.want=true; clearTimeout(FR.idle);
  if(FR.off||FR.ws||FR.connecting) return;
  FR.connecting=true; frStatus(FR.st?'':'Đang kết nối...');
  frPass().then(function(p){
    var ws; try{ ws=new WebSocket(p.ws+'?t='+encodeURIComponent(p.t)); }catch(e){ throw new Error('Chưa kết nối được máy chủ chat.'); }
    FR.ws=ws;
    ws.onopen=function(){ FR.live=true; FR.retry=0; frStatus(''); setTimeout(function(){ onAsk(true); },300); clearInterval(FR.ping); FR.ping=setInterval(function(){ try{ ws.readyState===1&&ws.send('ping'); }catch(e){} },45000);
      Object.keys(FR.wait).forEach(function(c){ var w=FR.wait[c]; try{ ws.send(JSON.stringify({t:'msg',to:w.t,x:w.x,c:c})); }catch(e){} }); };
    ws.onmessage=function(e){ if(e.data==='pong') return; var d; try{ d=JSON.parse(e.data); }catch(x){ return; } frOn(d); };
    ws.onclose=function(e){ clearInterval(FR.ping); if(FR.ws===ws) FR.ws=null; FR.live=false;
      if(e.code===4003){ FR.off=true; frStatus('Bạn đã bị tạm khóa chat. Liên hệ shop nếu cần.'); frChatNote('Bạn đã bị tạm khóa chat.'); return; }
      if(FR.want&&frNeed()){ FR.retry=Math.min(FR.retry+1,6); frStatus('Mất kết nối, đang thử lại...'); FR.rt=setTimeout(function(){ frGo('retry'); },Math.min(60000,1500*Math.pow(2,FR.retry))); } };
  }).catch(function(e){
    if(e&&e.none){ FR.off=true; var c=frCard(); if(c) c.hidden=true; return; }
    frStatus(e.message||'Chưa kết nối được máy chủ chat.');
    if(FR.want&&frNeed()){ FR.retry=Math.min(FR.retry+1,6); FR.rt=setTimeout(function(){ frGo('retry'); },Math.min(60000,3000*Math.pow(2,FR.retry))); }
  }).then(function(){ FR.connecting=false; });
}
function frStop(){ FR.want=false; clearTimeout(FR.rt); clearInterval(FR.ping); var w=FR.ws; FR.ws=null; FR.live=false; if(w){ try{ w.close(1000,'bye'); }catch(e){} } }
function frLater(ms){ clearTimeout(FR.idle); FR.idle=setTimeout(function(){ if(!frNeed()) frStop(); },ms); }
function frSend(o){ if(FR.ws&&FR.ws.readyState===1){ FR.ws.send(JSON.stringify(o)); return true; } frGo('send'); return false; }
function frStatus(t){ var el=$('meFrSt'); if(!el) return; el.hidden=!t; el.textContent=t||''; }
function frWho(pid){ var s=FR.st||{}, all=[].concat(s.friends||[],s.reqIn||[],s.reqOut||[],s.blocked||[]); for(var i=0;i<all.length;i++) if(all[i].pid===pid) return all[i]; return null; }
function frIsFriend(pid){ return !!((FR.st&&FR.st.friends)||[]).filter(function(x){ return x.pid===pid; }).length; }
function frAgo(t){ var s=Math.max(0,(Date.now()-t)/1000); if(s<60) return 'vừa xong'; if(s<3600) return Math.floor(s/60)+' phút'; if(s<86400) return Math.floor(s/3600)+' giờ'; var d=new Date(t); return ('0'+d.getDate()).slice(-2)+'/'+('0'+(d.getMonth()+1)).slice(-2); }
function frOn(d){
  if(d.t==='state'){ var was={}; ((FR.st&&FR.st.reqIn)||[]).forEach(function(x){ was[x.pid]=1; });
    (d.reqIn||[]).forEach(function(x){ if(!was[x.pid]){ FR.newReq[x.pid]=1; toast(x.name+' muốn kết bạn với bạn. Xem ở mục Bạn bè, tin nhắn.'); } });
    FR.st=d; A.save('meFrState',{friends:d.friends,reqIn:d.reqIn,reqOut:d.reqOut,blocked:d.blocked,me:d.me}); frDraw(); if(FR.open) frHead(); return; }
  if(d.t==='msg'&&d.m){ var m=d.m, other=m.f===FR.st.me?m.t:m.f, l=FR.chats[other];
    if(d.c&&FR.wait[d.c]){ delete FR.wait[d.c]; if(l) for(var i=0;i<l.length;i++) if(l[i].c===d.c){ l.splice(i,1); break; } }
    if(l&&!l.some(function(x){ return x.id===m.id; })) l.push(m);
    var f=((FR.st&&FR.st.friends)||[]).filter(function(x){ return x.pid===other; })[0];
    if(f){ f.last={id:m.id,mine:m.f===FR.st.me?1:0,x:m.x,at:m.at}; if(m.f===other&&FR.open!==other) f.un=(f.un||0)+1; FR.st.friends.sort(function(a,b){ return (b.last?b.last.at:0)-(a.last?a.last.at:0); }); }
    if(FR.open===other){ frMsgs(true); if(m.f===other&&!document.hidden) frSend({t:'read',pid:other}); }
    else if(m.f===other) toast((f?f.name:'Bạn bè')+': '+m.x.slice(0,60));
    frDraw(); return; }
  if(d.t==='hist'){ var old=FR.chats[d.pid]||[], ids={}; (d.ms||[]).forEach(function(x){ ids[x.id]=1; });
    FR.chats[d.pid]=(d.ms||[]).concat(old.filter(function(x){ return !ids[x.id]; })); FR.more[d.pid]=!!d.more; if(d.seenBy) FR.seen[d.pid]=d.seenBy;
    if(FR.open===d.pid) frMsgs(!d.before); return; }
  if(d.t==='seen'){ FR.seen[d.pid]=d.id; if(FR.open===d.pid) frMsgs(false); return; }
  if(d.t==='reported'){ toast('Đã báo shop, cảm ơn bạn'); return; }
  if(d.t==='online'){ var st={}; (d.pids||[]).forEach(function(p){ st[p]=1; }); FR.onl.n=+d.n||0; FR.onl.set=st; FR.onl.list=d.list||[]; FR.onl.got=true; onDraw(); return; }
  if(d.t==='err'){ if(d.c&&FR.wait[d.c]){ var w=FR.wait[d.c]; delete FR.wait[d.c]; var ll=FR.chats[w.t]||[]; ll.forEach(function(x){ if(x.c===d.c) x.bad=1; }); if(FR.open===w.t) frMsgs(false); }
    if(FR.open) frChatNote(d.e); else frStatus(d.e); toast(d.e); return; }
}
/* danh sách trên trang Hồ sơ */
function frRow(x,kind){
  var on=kind==='f'&&x.on, sub=kind==='f'?(x.last?(x.last.mine?'Bạn: ':'')+x.last.x:(x.on?'Đang online':'Bấm để nhắn tin')):kind==='in'?'Muốn kết bạn với bạn':kind==='out'?'Đang chờ đồng ý':'Đã chặn';
  var btns=kind==='in'?'<button type="button" class="hs-btn pri" data-a="acc">Đồng ý</button><button type="button" class="hs-btn" data-a="del">Từ chối</button>'
    :kind==='out'?'<button type="button" class="hs-btn" data-a="del">Hủy</button>':kind==='b'?'<button type="button" class="hs-btn" data-a="unblock">Bỏ chặn</button>'
    :(x.un?'<span class="un" aria-label="'+x.un+' tin chưa đọc">'+(x.un>99?'99+':x.un)+'</span>':'')+(x.last?'<small class="me-fr-t">'+frAgo(x.last.at)+'</small>':'');
  return '<li class="fr'+(kind==='f'?' go':'')+'" data-pid="'+esc(x.pid)+'"'+(kind==='f'?' tabindex="0" role="button" title="Nhắn tin với '+esc(x.name)+'"':'')+'><span class="me-av" data-k="'+kind+'"></span><span class="who"><b class="'+(x.gold?'gold':'')+'">'+esc(x.name)+goldTag(x.gold)+'</b><small>'+esc(sub)+'</small></span>'+btns+'</li>';
}
function frFill(ul,list,kind){
  ul.innerHTML=list.map(function(x){ return frRow(x,kind); }).join('');
  ul.querySelectorAll('li.fr').forEach(function(li,i){ var x=list[i], av=li.querySelector('.me-av'); setAv(av,x.av,x.pic,x.fr,x.gold); if(kind==='f'&&x.on){ var dot=document.createElement('i'); dot.className='on-dot'; av.appendChild(dot); } });
}
function frDraw(){
  var c=frCard(), s=FR.st; if(!c||FR.off&&!s) return;
  c.hidden=false;
  var code=(FR.pass&&FR.pass.pid)||(s&&s.me)||(ME&&ME.pid)||''; if(code) $('meFrCode').textContent=code;
  var fs=(s&&s.friends)||[], ins=(s&&s.reqIn)||[], outs=(s&&s.reqOut)||[], bl=(s&&s.blocked)||[];
  $('meFrCnt').textContent=fs.length?fs.length+' bạn · '+fs.filter(function(x){ return x.on; }).length+' đang online':'';
  if(!s){ $('meFrList').innerHTML='<li class="me-empty">Đang kết nối...</li>'; }
  else if(fs.length) frFill($('meFrList'),fs,'f');
  else $('meFrList').innerHTML='<li class="me-empty">Chưa có bạn nào. Gửi mã kết bạn của bạn cho bạn bè, hoặc bấm vào một game thủ trên bảng xếp hạng.</li>';
  if(!s) $('meFrMsgs').innerHTML='<li class="me-empty">Đang kết nối...</li>';
  else if(fs.length) frFill($('meFrMsgs'),fs,'f');
  else $('meFrMsgs').innerHTML='<li class="me-empty">Chưa có tin nhắn. Kết bạn ở mục Bạn bè hoặc đồng ý lời mời kết bạn để bắt đầu nhắn tin.</li>';
  frFill($('meFrReq'),ins,'in'); $('meFrReqNone').hidden=!!ins.length;
  $('meFrReq').querySelectorAll('li.fr').forEach(function(li){ if(FR.newReq[li.dataset.pid]) li.classList.add('new'); });
  $('meFrOutBox').hidden=!outs.length; if(outs.length) frFill($('meFrOut'),outs,'out');
  $('meFrBlkBox').hidden=!bl.length; if(bl.length) frFill($('meFrBlk'),bl,'b');
  var un=0; fs.forEach(function(x){ un+=x.un||0; }); FR.n=un+ins.length;
  frNum('dkBanN',FR.n); frNum('meFrGoN',FR.n); frNum('meFrNMsg',un); frNum('meFrNReq',ins.length);
  var nav=$('dkBanNav'); if(nav) nav.title=FR.n?(ins.length?ins.length+' lời mời kết bạn':'')+(ins.length&&un?', ':'')+(un?un+' tin nhắn chưa đọc':''):'Bạn bè và tin nhắn';
  var gc=$('meFrGo'); if(gc) gc.hidden=false;
  if(pub&&!pub.hidden&&pubPid) frPubBtn();
  if(SG) sgDraw();
  if(FR.onl&&FR.onl.got) onDraw();
}
function frNum(id,n){ var el=$(id); if(!el) return; el.hidden=!n; el.textContent=n>99?'99+':String(n); }
/* ba mục: Tin nhắn, Lời mời kết bạn, Bạn bè */
function frTab(k){ FR.tab=k; document.querySelectorAll('#meFrTabs button').forEach(function(b){ var on=b.dataset.k===k; b.classList.toggle('on',on); b.setAttribute('aria-selected',on?'true':'false'); });
  document.querySelectorAll('#meFrCard .fr-pane').forEach(function(p){ p.hidden=p.dataset.k!==k; }); if(k==='req'){ setTimeout(function(){ FR.newReq={}; },4000); } if(k==='on') onAsk(true); }
if($('meFrTabs')) $('meFrTabs').addEventListener('click',function(e){ var b=e.target.closest('button[data-k]'); if(b) frTab(b.dataset.k); });
function frListClick(e){
  var b=e.target.closest('button[data-a]'), li=e.target.closest('li.fr'); if(!li) return;
  var pid=li.dataset.pid;
  if(b){ e.stopPropagation(); b.disabled=true; frSend({t:b.dataset.a,pid:pid}); return; }
  if(li.classList.contains('go')) chatOpen(pid);
}
['meFrMsgs','meFrList','meFrReq','meFrOut','meFrBlk'].forEach(function(id){ var ul=$(id); if(!ul) return; ul.addEventListener('click',frListClick);
  ul.addEventListener('keydown',function(e){ if(e.key!=='Enter'&&e.key!==' ') return; var li=e.target.closest('li.fr.go'); if(li){ e.preventDefault(); chatOpen(li.dataset.pid); } }); });
if($('meFrCopy')) $('meFrCopy').addEventListener('click',function(){ var t=$('meFrCode').textContent; if(/^[a-f0-9]{10}$/.test(t)){ copy(t); toast('Đã chép mã kết bạn '+t); } });
function frAdd(pid){ pid=String(pid||'').toLowerCase().replace(/[^a-f0-9]/g,''); if(pid.length!==10){ frStatus('Mã kết bạn gồm 10 ký tự, kiểm tra lại giúp mình nhé.'); return false; }
  if(FR.st&&pid===FR.st.me){ frStatus('Đây là mã của chính bạn.'); return false; }
  frSend({t:'req',to:pid}); frStatus(FR.live?'':'Đang kết nối, lời mời sẽ gửi ngay khi xong...'); if(!FR.live) FR.pendReq=pid; return true; }
if($('meFrAdd')) $('meFrAdd').addEventListener('click',function(){ if(frAdd($('meFrIn').value)){ $('meFrIn').value=''; toast('Đã gửi lời mời kết bạn'); } });
if($('meFrIn')) $('meFrIn').addEventListener('keydown',function(e){ if(e.key==='Enter') $('meFrAdd').click(); });

/* nút trong hồ sơ của game thủ khác */
var pubU=null;
function frPubBtn(u){
  if(u) pubU=u; u=pubU; var b=$('mePubFr'); if(!b||!u) return;
  if(u.me||FR.off){ b.hidden=true; return; }
  var w=frWho(u.pid), inn=FR.st&&(FR.st.reqIn||[]).some(function(x){ return x.pid===u.pid; }), out=FR.st&&(FR.st.reqOut||[]).some(function(x){ return x.pid===u.pid; }), bl=FR.st&&(FR.st.blocked||[]).some(function(x){ return x.pid===u.pid; });
  b.hidden=false; b.disabled=false; b.dataset.a=frIsFriend(u.pid)?'chat':inn?'acc':out?'none':bl?'unblock':'req';
  b.textContent={chat:'Nhắn tin',acc:'Đồng ý kết bạn',none:'Đã gửi lời mời',unblock:'Bỏ chặn',req:'Kết bạn'}[b.dataset.a]; if(b.dataset.a==='none') b.disabled=true;
  b.classList.toggle('pri',b.dataset.a!=='none');
}
function frPubClick(){
  var b=$('mePubFr'), u=pubU; if(!u) return;
  if(b.dataset.a==='chat'){ pub.hidden=true; chatOpen(u.pid); return; }
  if(b.dataset.a==='acc') frSend({t:'acc',pid:u.pid}); else if(b.dataset.a==='unblock') frSend({t:'unblock',pid:u.pid}); else if(b.dataset.a==='req'){ frAdd(u.pid); toast('Đã gửi lời mời kết bạn tới '+u.name); }
  b.disabled=true;
}

/* khung chat */
var cd=null;
function chatBox(){
  if(cd) return cd;
  cd=document.createElement('div'); cd.className='me-dlg'; cd.id='meChatDlg'; cd.hidden=true;
  cd.innerHTML='<div class="me-box me-chat" role="dialog" aria-modal="true" aria-labelledby="meChatName">'
    +'<div class="me-chat-h"><span class="me-av" id="meChatAv"></span><div class="who" id="meChatWho" title="Xem hồ sơ"><b id="meChatName"></b><small id="meChatOn"></small></div>'
    +'<button type="button" class="hs-btn" id="meChatGift" aria-expanded="false" aria-label="Tặng Hóng Xu" title="Tặng Hóng Xu" hidden><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/></svg></button><button type="button" class="hs-btn" id="meChatMore" aria-expanded="false">Tùy chọn</button><button type="button" class="hs-btn" id="meChatX">Đóng</button></div>'
    +'<div class="me-chat-x" id="meChatOpts" hidden><button type="button" class="hs-btn" data-o="rep">Báo game thủ này</button><button type="button" class="hs-btn" data-o="block">Chặn</button><button type="button" class="hs-btn" data-o="del">Xóa bạn</button></div>'
    +'<div class="me-chat-gift" id="meChatGiftBox" hidden></div>'
    +'<div class="me-chat-m" id="meChatM" aria-live="polite"></div>'
    +'<div class="me-chat-note" id="meChatNote" hidden></div>'
    +'<div class="me-chat-f"><textarea id="meChatIn" maxlength="500" rows="1" placeholder="Nhắn tin..." aria-label="Tin nhắn"></textarea><button type="button" class="hs-btn pri" id="meChatGo">Gửi</button></div></div>';
  (document.getElementById('hs')||document.body).appendChild(cd);
  $('meChatX').addEventListener('click',chatClose);
  cd.addEventListener('click',function(e){ if(e.target===cd) chatClose(); });
  $('meChatWho').addEventListener('click',function(){ var p=FR.open; chatClose(); pubOpen(p); });
  $('meChatMore').addEventListener('click',function(){ var o=$('meChatOpts'); o.hidden=!o.hidden; this.setAttribute('aria-expanded',String(!o.hidden)); $('meChatGiftBox').hidden=true; });
  $('meChatGift').addEventListener('click',function(){ var o=$('meChatGiftBox'); o.hidden=!o.hidden; this.setAttribute('aria-expanded',String(!o.hidden)); $('meChatOpts').hidden=true; if(!o.hidden) giftDraw(); });
  $('meChatGiftBox').addEventListener('click',giftClick);
  $('meChatOpts').addEventListener('click',function(e){
    var b=e.target.closest('button[data-o]'); if(!b) return; var pid=FR.open, w=frWho(pid)||{name:'game thủ này'};
    var ask={rep:'Bấm lần nữa để báo shop',block:'Bấm lần nữa để chặn',del:'Bấm lần nữa để xóa bạn'}[b.dataset.o];
    if(!b.dataset.sure){ b.dataset.sure='1'; b.dataset.tx=b.textContent; b.textContent=ask; setTimeout(function(){ if(b.isConnected&&b.dataset.sure){ delete b.dataset.sure; b.textContent=b.dataset.tx; } },4000); return; }
    delete b.dataset.sure; b.textContent=b.dataset.tx;
    if(b.dataset.o==='rep'){ var l=FR.chats[pid]||[], lastTheirs=l.filter(function(x){ return x.f===pid; }).pop(); frSend({t:'rep',pid:pid,mid:lastTheirs?lastTheirs.id:0,why:'Báo từ khung chat'}); $('meChatOpts').hidden=true; return; }
    if(b.dataset.o==='block'){ frSend({t:'block',pid:pid}); toast('Đã chặn '+w.name); chatClose(); return; }
    if(b.dataset.o==='del'){ frSend({t:'del',pid:pid}); toast('Đã xóa '+w.name+' khỏi bạn bè'); chatClose(); return; }
  });
  var ta=$('meChatIn');
  ta.addEventListener('keydown',function(e){ if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){ e.preventDefault(); chatSend(); } });
  ta.addEventListener('input',function(){ ta.style.height='42px'; ta.style.height=Math.min(110,ta.scrollHeight)+'px'; });
  $('meChatGo').addEventListener('click',chatSend);
  $('meChatM').addEventListener('click',function(e){ if(e.target.closest('[data-more]')){ var l=FR.chats[FR.open]||[], first=l.filter(function(x){ return x.id; })[0]; if(first) frSend({t:'hist',pid:FR.open,before:first.id}); e.target.disabled=true; } });
  return cd;
}
function frChatNote(t){ var n=$('meChatNote'); if(!n) return; n.hidden=!t; n.textContent=t||''; }
function frHead(){
  var w=frWho(FR.open); if(!w) { if(FR.st&&FR.open&&!frIsFriend(FR.open)) { frChatNote('Hai bạn không còn là bạn bè nên không nhắn tin được nữa.'); $('meChatIn').disabled=true; $('meChatGo').disabled=true; } return; }
  setAv($('meChatAv'),w.av,w.pic,w.fr,w.gold); $('meChatName').innerHTML=esc(w.name)+goldTag(w.gold); $('meChatName').className=w.gold?'gold':'';
  var on=$('meChatOn'); on.textContent=w.on?'Đang online':'Không online'; on.classList.toggle('on',!!w.on);
  var ok=frIsFriend(FR.open); $('meChatIn').disabled=!ok; $('meChatGo').disabled=!ok;
  $('meChatGift').hidden=!ok||!(ME&&ME.gift);
}
function frTime(t){ var d=new Date(t), n=new Date(); var hh=('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2); return d.toDateString()===n.toDateString()?hh:hh+' · '+('0'+d.getDate()).slice(-2)+'/'+('0'+(d.getMonth()+1)).slice(-2); }
function frMsgs(down){
  var box=$('meChatM'), pid=FR.open, l=FR.chats[pid];
  if(!l){ box.innerHTML='<p class="me-empty" style="align-self:center">Đang tải tin nhắn...</p>'; return; }
  var atEnd=box.scrollHeight-box.scrollTop-box.clientHeight<60, h=FR.more[pid]?'<button type="button" class="hs-btn more" data-more="1">Xem tin cũ hơn</button>':'', prev=0, me=FR.st&&FR.st.me, lastMine=0;
  l.forEach(function(m){ if(m.f===me&&m.id) lastMine=m.id; });
  if(!l.length) h+='<p class="me-empty" style="align-self:center;text-align:center">Chưa có tin nhắn. Chào '+esc((frWho(pid)||{}).name||'bạn ấy')+' một câu đi!</p>';
  l.forEach(function(m){ if(!prev||m.at-prev>15*60000) h+='<div class="t">'+frTime(m.at)+'</div>'; prev=m.at;
    h+='<div class="b'+(m.f===me?' mine':'')+(m.id?'':' wait')+(m.bad?' bad':'')+'">'+esc(m.x)+'</div>';
    if(m.id&&m.id===lastMine&&FR.seen[pid]>=lastMine) h+='<div class="seen">Đã xem</div>'; });
  var oldH=box.scrollHeight, oldT=box.scrollTop; box.innerHTML=h;
  if(down||atEnd) box.scrollTop=box.scrollHeight; else box.scrollTop=oldT+(box.scrollHeight-oldH);
}
function chatOpen(pid){
  if(!pid) return; chatBox(); FR.open=pid; cd.hidden=false; frChatNote(''); $('meChatOpts').hidden=true; $('meChatGiftBox').hidden=true; $('meChatIn').value='';
  frHead(); frMsgs(true);
  var f=((FR.st&&FR.st.friends)||[]).filter(function(x){ return x.pid===pid; })[0]; if(f&&f.un){ f.un=0; frDraw(); }
  if(!frSend({t:'hist',pid:pid})) FR.afterOpen=pid; else frSend({t:'read',pid:pid});
  setTimeout(function(){ try{ $('meChatIn').focus(); }catch(e){} },50);
}
function chatClose(){ if(cd) cd.hidden=true; FR.open=''; if(!frNeed()) frLater(60000); }
function chatSend(){
  var ta=$('meChatIn'), x=ta.value.replace(/\s+$/,''), pid=FR.open; if(!x.trim()||!pid||ta.disabled) return;
  if(Array.from(x).length>500){ frChatNote('Tin nhắn dài quá, tối đa 500 chữ.'); return; }
  chatPost(pid,x); ta.value=''; ta.style.height='42px'; frChatNote('');
}
function chatPost(pid,x){
  var c='c'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
  FR.wait[c]={t:pid,x:x}; (FR.chats[pid]=FR.chats[pid]||[]).push({c:c,f:FR.st&&FR.st.me,t:pid,x:x,at:Date.now()});
  frSend({t:'msg',to:pid,x:x,c:c}); if(FR.open===pid) frMsgs(true);
}
/* ---------- tặng xu cho bạn bè (15/12/2026, shop: "kết bạn tặng xu cho nhau") ----------
   Chỉ tặng cho bạn bè; máy chủ kiểm tra lại bạn bè, cấp, số xu, giới hạn mỗi ngày. Xu nhận được không tính vào cấp. */
var GF={amt:0};
function giftDraw(){
  var box=$('meChatGiftBox'); if(!box) return; var g=ME&&ME.gift, w=frWho(FR.open)||{name:'bạn này'};
  if(!g){ box.innerHTML='<p>Chưa tặng xu được, mở lại Hồ sơ game thủ rồi thử lại nhé.</p>'; return; }
  if(!g.ok){ box.innerHTML='<p>'+esc(g.why)+'<small>Xu tặng đi lấy từ số xu bạn đang có.</small></p>'; return; }
  box.innerHTML='<p>Tặng Hóng Xu cho <b>'+esc(w.name)+'</b><small>Bạn có '+num(ME.xu)+' xu · hôm nay còn tặng được '+num(g.left)+' xu. Xu tặng không tính vào cấp của bạn ấy.</small></p>'
    +'<div class="amts">'+g.amts.map(function(a){ var no=a>g.left||a>ME.xu; return '<button type="button" class="hs-btn'+(GF.amt===a?' sure':'')+'" data-amt="'+a+'"'+(no?' disabled':'')+'>'+(GF.amt===a?'Tặng '+a+' xu?':a+' xu')+'</button>'; }).join('')+'</div>';
}
function giftClick(e){
  var b=e.target.closest('button[data-amt]'); if(!b||b.disabled) return; var a=+b.dataset.amt, pid=FR.open, w=frWho(pid)||{name:'bạn'};
  if(GF.amt!==a){ GF.amt=a; giftDraw(); clearTimeout(GF.t); GF.t=setTimeout(function(){ GF.amt=0; if($('meChatGiftBox')&&!$('meChatGiftBox').hidden) giftDraw(); },5000); return; }
  GF.amt=0; clearTimeout(GF.t); b.disabled=true; b.textContent='Đang tặng...';
  call('/gift',{to:pid,amt:a}).then(function(m){ draw(m); $('meChatGiftBox').hidden=true; $('meChatGift').setAttribute('aria-expanded','false');
    toast('Đã tặng '+a+' Hóng Xu cho '+w.name); chatPost(pid,'🎁 Mình vừa tặng bạn '+a+' Hóng Xu'); })
    .catch(function(er){ giftDraw(); frChatNote(er.message); });
}
/* ---------- game thủ đang online (15/12/2026, shop: "Hiện thị game thủ đang online") ----------
   Máy chủ chat biết ai đang mở app. Chấm xanh trên bảng xếp hạng, gợi ý kết bạn, hồ sơ; mục "Đang online" trong Bạn bè, tin nhắn. */
FR.onl={n:0,set:{},list:[],t:0,got:false};
function onAsk(force){ if(!FR.ws||FR.ws.readyState!==1) return; if(!force&&Date.now()-FR.onl.t<30000) return; FR.onl.t=Date.now(); try{ FR.ws.send(JSON.stringify({t:'online'})); }catch(e){} }
setInterval(function(){ if(!document.hidden) onAsk(); },60000);
function isOn(pid){ return !!FR.onl.set[pid]; }
function onDot(av,on){ if(!av) return; var d=av.querySelector(':scope>.on-dot'); if(on&&!d){ d=document.createElement('i'); d.className='on-dot'; d.title='Đang online'; av.appendChild(d); } else if(!on&&d) d.remove(); }
function onMark(root){ if(!root) return; root.querySelectorAll('[data-pid]').forEach(function(el){ onDot(el.querySelector('.me-av'),isOn(el.dataset.pid)); }); }
function onDraw(){
  var tab=$('meFrOnTab'); if(!tab) return; tab.hidden=!FR.onl.got;
  $('meFrNOn').textContent=FR.onl.got?num(FR.onl.n):'';
  var ul=$('meFrOnl'), l=FR.onl.list||[];
  if(!FR.onl.got) ul.innerHTML='<li class="me-empty">Đang tải...</li>';
  else if(!l.length) ul.innerHTML='<li class="me-empty">Lúc này chưa có game thủ nào khác đang mở Hóng Sub.</li>';
  else {
    ul.innerHTML=l.map(function(x){
      var s=FR.st||{}, f=frIsFriend(x.pid), out=(s.reqOut||[]).some(function(r){ return r.pid===x.pid; }), inn=(s.reqIn||[]).some(function(r){ return r.pid===x.pid; });
      var btn=f?'<button type="button" class="hs-btn" data-o="chat">Nhắn tin</button>':inn?'<button type="button" class="hs-btn pri" data-o="acc">Đồng ý</button>':out?'<button type="button" class="hs-btn" disabled>Đã gửi lời mời</button>':'<button type="button" class="hs-btn pri" data-o="req">Kết bạn</button>';
      return '<li class="fr go" data-pid="'+esc(x.pid)+'" tabindex="0" role="button" title="Xem hồ sơ '+esc(x.name)+'"><span class="me-av"></span><span class="who"><b class="'+(x.gold?'gold':'')+'">'+esc(x.name)+goldTag(x.gold)+'</b><small class="onl">'+(f?'Bạn bè · đang online':'Đang online')+'</small></span>'+btn+'</li>'; }).join('');
    ul.querySelectorAll('li.fr').forEach(function(li,i){ var x=l[i], av=li.querySelector('.me-av'); setAv(av,x.av,x.pic,x.fr,x.gold); onDot(av,true); });
    if(FR.onl.n>l.length+1) ul.insertAdjacentHTML('beforeend','<li class="me-empty">và '+num(FR.onl.n-l.length-1)+' game thủ khác</li>');
  }
  onMark($('meRkList')); onMark($('meSugs'));
  if(pub&&!pub.hidden&&pubPid){ var pa=$('mePubAv'); onDot(pa,isOn(pubPid)); var c=$('mePubOn'); if(c) c.hidden=!isOn(pubPid); }
}
if($('meFrOnl')){
  $('meFrOnl').addEventListener('click',function(e){ var li=e.target.closest('li.fr'); if(!li) return; var pid=li.dataset.pid, b=e.target.closest('button[data-o]');
    if(b){ e.stopPropagation(); if(b.dataset.o==='chat'){ chatOpen(pid); return; } b.disabled=true; if(b.dataset.o==='acc') frSend({t:'acc',pid:pid}); else { frAdd(pid); b.textContent='Đã gửi lời mời'; toast('Đã gửi lời mời kết bạn'); } return; }
    pubOpen(pid); });
  $('meFrOnl').addEventListener('keydown',function(e){ if(e.key!=='Enter'&&e.key!==' ') return; var li=e.target.closest('li.fr'); if(li&&e.target===li){ e.preventDefault(); pubOpen(li.dataset.pid); } });
}
document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&cd&&!cd.hidden) chatClose(); });
/* khi kết nối xong thì gửi những gì đang chờ */
var frOnState=frOn; frOn=function(d){ frOnState(d); if(d.t==='state'){ if(FR.pendReq){ var p=FR.pendReq; FR.pendReq=''; frSend({t:'req',to:p}); } if(FR.afterOpen){ var q=FR.afterOpen; FR.afterOpen=''; if(FR.open===q){ frSend({t:'hist',pid:q}); frSend({t:'read',pid:q}); } } } };
document.addEventListener('visibilitychange',function(){ if(!document.hidden&&FR.open) frSend({t:'read',pid:FR.open}); });
/* mở trang Hồ sơ thì kết nối, rời trang thì ngắt sau 1 phút; lúc mở app kết nối ngắn để biết có tin mới */
/* mở mục Bạn bè và tin nhắn: có lời mời mới mà chưa có tin chưa đọc thì mở thẳng tab Lời mời */
new MutationObserver(function(){ if(!$('p-ban').classList.contains('on')) return; frDraw(); frGo('page');
  var s=FR.st||{}, un=0; (s.friends||[]).forEach(function(x){ un+=x.un||0; }); frTab((s.reqIn||[]).length&&!un?'req':(FR.tab||'msg')); }).observe($('p-ban'),{attributes:true,attributeFilter:['class']});
new MutationObserver(function(){ if($('p-hoso').classList.contains('on')) frDraw(); }).observe($('p-hoso'),{attributes:true,attributeFilter:['class']});
document.addEventListener('visibilitychange',function(){ if(document.hidden){ if(!FR.open) frLater(120000); } else { clearTimeout(FR.idle); frGo('back'); } });
if(FR.st) frDraw();
setTimeout(function(){ if(!FR.ws) frGo('start'); },4000);
/* ---------- chat chung (15/12/2026, shop: "tạo thêm chỗ chat chung") ----------
   Một phòng cho mọi game thủ trên máy chủ chat. Lúc kết nối, app hỏi {t:'rinfo'}; máy chủ chưa có phòng thì không trả lời và mục
   Chat chung vẫn ẩn. Vào mục thì {t:'rjoin'} (50 tin gần nhất), rời mục thì {t:'rleave'}. Tin của người đã chặn (hai chiều) không hiện.
   Báo tin: 3 người báo thì tin tự ẩn; shop ẩn tin, khóa chat chung của một người, tắt phòng, ghim lời nhắn ở trang admin. */
var RM={ok:false,in:false,ms:[],us:{},more:false,pin:'',off:0,mute:0,n:0,wait:{},menu:0,got:false};
function rmMe(){ return (FR.st&&FR.st.me)||(FR.pass&&FR.pass.pid)||''; }
function rmTabUi(){ var b=$('meFrRoomTab'); if(!b) return; b.hidden=!RM.ok; var n=$('meFrNRoom'); if(n) n.textContent=RM.ok&&RM.n?num(RM.n):''; if(!RM.ok&&FR.tab==='room') frTab('msg'); }
function rmJoin(){ if(!RM.ok) return; RM.in=true; if(!RM.got) $('rmList').innerHTML='<p class="me-empty">Đang vào phòng...</p>'; frSend({t:'rjoin'}); }
function rmLeave(){ if(!RM.in) return; RM.in=false; RM.menu=0; frSend({t:'rleave'}); }
function rmNote(t){ var n=$('rmNote'); if(!n) return; n.hidden=!t; n.textContent=t||''; }
function rmMuteTx(){ if(!(RM.mute>Date.now())) return ''; var d=new Date(RM.mute); return 'Bạn đang bị tạm khóa chat chung tới '+('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2)+' ngày '+d.getDate()+'/'+(d.getMonth()+1)+'.'; }
function rmHead(){
  var pin=$('rmPin'); if(pin){ pin.hidden=!RM.pin; pin.innerHTML=RM.pin?'<b>Shop:</b><span>'+esc(RM.pin)+'</span>':''; }
  var off=!!RM.off, mt=rmMuteTx(), ta=$('rmIn'), go=$('rmGo');
  if(ta){ ta.disabled=off||!!mt; go.disabled=off||!!mt; ta.placeholder=off?'Chat chung đang tạm nghỉ':mt?'Bạn đang bị tạm khóa chat chung':'Nhắn cho mọi game thủ...'; }
  rmNote(off?'Chat chung đang tạm nghỉ, quay lại sau nhé.':mt);
}
function rmDraw(down){
  var box=$('rmList'); if(!box) return; var me=rmMe();
  var atEnd=box.scrollHeight-box.scrollTop-box.clientHeight<80, oldH=box.scrollHeight, oldT=box.scrollTop;
  var h=RM.more?'<button type="button" class="hs-btn more" data-rmore="1">Xem tin cũ hơn</button>':'', prev=null;
  if(!RM.ms.length) h+='<p class="me-empty" style="align-self:center;text-align:center;margin:auto">Chưa có ai nhắn. Chào mọi người một câu đi!</p>';
  RM.ms.forEach(function(m){
    if(!prev||m.at-prev.at>15*60000) h+='<div class="t">'+frTime(m.at)+'</div>';
    var u=RM.us[m.f]||{name:'Game thủ'}, mine=m.f===me, cont=prev&&prev.f===m.f&&m.at-prev.at<3*60000;
    h+='<div class="rm-m'+(mine?' mine':'')+(cont?' cont':'')+(m.id?'':' wait')+(m.bad?' bad':'')+'" data-id="'+(m.id||'')+'" data-f="'+esc(m.f)+'"><span class="me-av" title="Xem hồ sơ"></span><div class="rm-c"><div class="rm-h"><b class="'+(u.gold?'gold':'')+'">'+esc(u.name)+'</b>'+goldTag(u.gold)+'<small>'+frTime(m.at)+'</small></div><div class="rm-x">'+esc(m.x)+'</div></div>'
      +(m.id&&!mine?'<button type="button" class="rm-o" data-ro="1" aria-label="Tùy chọn cho tin này" aria-expanded="'+(RM.menu===m.id)+'">⋯</button>':'')+'</div>';
    if(RM.menu&&RM.menu===m.id) h+='<div class="rm-menu" data-mid="'+m.id+'"><button type="button" class="hs-btn" data-rm="see">Xem hồ sơ</button><button type="button" class="hs-btn" data-rm="rep">Báo tin này</button><button type="button" class="hs-btn" data-rm="block">Chặn '+esc(u.name)+'</button></div>';
    prev=m;
  });
  box.innerHTML=h;
  box.querySelectorAll('.rm-m').forEach(function(el){ var u=RM.us[el.dataset.f]||{}; setAv(el.querySelector('.me-av'),u.av,u.pic,u.fr,u.gold); });
  if(down||atEnd) box.scrollTop=box.scrollHeight; else box.scrollTop=oldT+(box.scrollHeight-oldH);
}
function rmSend(){
  var ta=$('rmIn'), x=ta.value.replace(/\s+$/,''); if(!x.trim()||ta.disabled) return;
  if(Array.from(x).length>500){ rmNote('Tin nhắn dài quá, tối đa 500 chữ.'); return; }
  var c='r'+Date.now().toString(36)+Math.random().toString(36).slice(2,6), me=rmMe();
  RM.wait[c]=1; RM.ms.push({c:c,f:me,x:x,at:Date.now()}); if(me&&!RM.us[me]&&ME) RM.us[me]={name:ME.name,av:ME.av,pic:ME.pic,fr:ME.fr,gold:ME.gold};
  if(!frSend({t:'rmsg',x:x,c:c})){ RM.ms.forEach(function(m){ if(m.c===c) m.bad=1; }); delete RM.wait[c]; rmNote('Đang kết nối lại, gửi lại sau giây lát nhé.'); }
  else rmNote(rmMuteTx());
  ta.value=''; ta.style.height='42px'; rmDraw(true);
}
function rmOn(d){
  if(d.t==='rinfo'){ RM.ok=true; RM.n=+d.n||0; RM.off=d.off?1:0; rmTabUi(); if(FR.tab==='room'&&$('p-ban').classList.contains('on')&&!document.hidden) rmJoin(); return true; }
  if(d.t==='room'){ RM.ok=true; RM.got=true; RM.ms=d.ms||[]; RM.us=d.us||{}; RM.more=!!d.more; RM.pin=d.pin||''; RM.off=d.off?1:0; RM.mute=+d.mute||0; RM.n=+d.n||0; RM.menu=0;
    rmTabUi(); rmHead(); rmDraw(true); return true; }
  if(d.t==='rhist'){ var ids={}; RM.ms.forEach(function(m){ if(m.id) ids[m.id]=1; }); RM.ms=(d.ms||[]).filter(function(m){ return !ids[m.id]; }).concat(RM.ms); Object.assign(RM.us,d.us||{}); RM.more=!!d.more; rmDraw(false); return true; }
  if(d.t==='rmsg'&&d.m){ var m=d.m; if(d.u) RM.us[m.f]=d.u;
    if(d.c&&RM.wait[d.c]){ delete RM.wait[d.c]; RM.ms=RM.ms.filter(function(x){ return x.c!==d.c; }); }
    if(!RM.ms.some(function(x){ return x.id===m.id; })) RM.ms.push(m);
    if(RM.ms.length>300) RM.ms=RM.ms.slice(-200), RM.more=true;
    if(RM.in) rmDraw(m.f===rmMe()); return true; }
  if(d.t==='rdel'){ var had=RM.ms.length; RM.ms=RM.ms.filter(function(x){ return x.id!==d.id; }); if(RM.ms.length!==had&&RM.in) rmDraw(false); return true; }
  if(d.t==='rback'){ if(RM.in) frSend({t:'rjoin'}); return true; }
  if(d.t==='rpin'){ RM.pin=d.pin||''; rmHead(); return true; }
  if(d.t==='roff'){ RM.off=d.off?1:0; rmHead(); return true; }
  if(d.t==='err'&&d.c&&RM.wait[d.c]){ delete RM.wait[d.c]; RM.ms.forEach(function(x){ if(x.c===d.c) x.bad=1; }); if(/khóa chat chung/.test(d.e||'')){ var mm=/(\d\d):(\d\d) ngày (\d+)\/(\d+)/.exec(d.e); if(mm){ var dt=new Date(); dt.setMonth(+mm[4]-1,+mm[3]); dt.setHours(+mm[1],+mm[2],0,0); RM.mute=dt.getTime(); rmHead(); } }
    if(/tạm nghỉ/.test(d.e||'')){ RM.off=1; rmHead(); } rmNote(d.e); rmDraw(false); return true; }
  return false;
}
/* the friends' list code answers first; the room's messages go here */
(function(){ var prev=frOn; frOn=function(d){ if(d&&d.t&&rmOn(d)) return; prev(d); }; })();
(function(){ var oldStop=frStop; frStop=function(){ RM.in=false; oldStop(); }; })();
/* a new connection asks again (FR.ws changes): rinfo, and rjoin when the room is open */
setInterval(function(){ if(FR.ws&&FR.ws.readyState===1&&FR.ws!==RM.ws){ RM.ws=FR.ws; frSend({t:'rinfo'}); } },1500);
(function(){ var old=frTab; frTab=function(k){ if(k!=='room') rmLeave(); old(k); if(k==='room'){ rmJoin(); setTimeout(function(){ try{ $('rmIn').focus({preventScroll:true}); }catch(e){} },60); } }; })();
if($('rmGo')){
  $('rmGo').addEventListener('click',rmSend);
  var rta=$('rmIn');
  rta.addEventListener('keydown',function(e){ if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){ e.preventDefault(); rmSend(); } });
  rta.addEventListener('input',function(){ rta.style.height='42px'; rta.style.height=Math.min(110,rta.scrollHeight)+'px'; });
  $('rmList').addEventListener('click',function(e){
    if(e.target.closest('[data-rmore]')){ var first=RM.ms.filter(function(x){ return x.id; })[0]; if(first) frSend({t:'rhist',before:first.id}); e.target.disabled=true; return; }
    var row=e.target.closest('.rm-m'), mb=e.target.closest('[data-rm]');
    if(mb){ var mid=+mb.closest('.rm-menu').dataset.mid, msg=RM.ms.filter(function(x){ return x.id===mid; })[0]; if(!msg) return; var who=(RM.us[msg.f]||{}).name||'game thủ này';
      if(mb.dataset.rm==='see'){ RM.menu=0; rmDraw(false); pubOpen(msg.f); return; }
      if(!mb.dataset.sure){ mb.dataset.sure='1'; mb.dataset.tx=mb.textContent; mb.textContent=mb.dataset.rm==='rep'?'Bấm lần nữa để báo shop':'Bấm lần nữa để chặn'; setTimeout(function(){ if(mb.isConnected&&mb.dataset.sure){ delete mb.dataset.sure; mb.textContent=mb.dataset.tx; } },4000); return; }
      if(mb.dataset.rm==='rep'){ frSend({t:'rrep',id:mid,why:'Báo từ chat chung'}); RM.menu=0; rmDraw(false); return; }
      if(mb.dataset.rm==='block'){ frSend({t:'block',pid:msg.f}); RM.ms=RM.ms.filter(function(x){ return x.f!==msg.f; }); RM.menu=0; rmDraw(false); toast('Đã chặn '+who+'. Bạn sẽ không thấy tin của người này nữa.'); return; }
      return; }
    if(e.target.closest('[data-ro]')&&row){ var id=+row.dataset.id; RM.menu=RM.menu===id?0:id; rmDraw(false); return; }
    if(row&&(e.target.closest('.me-av')||e.target.closest('.rm-h b'))&&row.dataset.f!==rmMe()) pubOpen(row.dataset.f);
  });
}
new MutationObserver(function(){ if(!$('p-ban').classList.contains('on')) rmLeave(); }).observe($('p-ban'),{attributes:true,attributeFilter:['class']});
document.addEventListener('visibilitychange',function(){ if(document.hidden) rmLeave(); else if(FR.tab==='room'&&$('p-ban').classList.contains('on')) rmJoin(); });
/* ---------- end of bạn bè và chat ---------- */

/* ---- mời bạn ---- */
function inviteText(code){ return 'Mình đang dùng Hóng Sub để chơi game PS4, PS5 có phụ đề tiếng Việt. Tải ở '+LINK+(code?'?ref='+code:'')+(code?' rồi vào Hồ sơ game thủ, nhập mã mời '+code+' để nhận '+((ME&&ME.ref&&ME.ref.give)||50)+' Hóng Xu nhé.':''); }
try{ var rq=(location.search.match(/[?&]ref=([A-Za-z0-9]{6})/)||[])[1]; if(rq) A.save('meRefIn',rq.toUpperCase()); }catch(e){}
function meMore(m){
  var f=m.ref;
  if(f&&f.code){
    $('meRefCode').textContent=f.code;
    $('meRefCnt').textContent=f.n?f.n+' bạn đã chơi':'';
    $('meRefLead').textContent='Bạn bè nhập mã của bạn trong 7 ngày đầu dùng Hóng Sub thì được +'+f.give+' xu. Khi họ chơi đủ '+hm(f.need)+', bạn được +'+f.get+' xu (tối đa '+f.cap+' bạn).'+(f.pend?' Đang chờ '+f.pend+' bạn chơi đủ giờ.':'');
    $('meRefIn').hidden=!f.can;
    var pre=A.load('meRefIn',''); if(f.can&&pre&&!$('meRefInput').value) $('meRefInput').value=pre;
  }
  var v=m.vote;
  if(v){
    var max=1; (v.games||[]).forEach(function(g){ if(g.n>max) max=g.n; });
    $('meVoteLead').textContent=(v.note?v.note+' ':'Game nhiều phiếu nhất được shop ưu tiên Việt hóa. ')+(v.free?'Hôm nay bạn có 1 phiếu miễn phí.':v.paidLeft?'Phiếu thêm: '+v.cost+' xu (còn '+v.paidLeft+' phiếu hôm nay).':'Hôm nay bạn bình chọn đủ rồi, mai quay lại nhé.');
    $('meVote').innerHTML=(v.games&&v.games.length)?v.games.map(function(g){ var can=v.free||(v.paidLeft>0&&m.xu>=v.cost);
      return '<li'+(g.mine?' class="mine"':'')+'><i style="width:'+Math.round(g.n/max*100)+'%"></i>'+gImg(g.name)+'<span>'+esc(g.name)+'</span><small>'+num(g.n)+' phiếu</small><button type="button" class="hs-btn'+(v.free?' pri':'')+'" data-v="'+esc(g.id)+'"'+(can?'':' disabled')+'>'+(v.free?'Bình chọn':v.cost+' xu')+'</button></li>'; }).join('')
      :'<li class="me-empty">Shop đang chuẩn bị danh sách game, bạn đề xuất game muốn Việt hóa ở dưới nhé.</li>';
  }
}
$('meRefCopy').addEventListener('click',function(){ if(!ME||!ME.ref) return; copy(ME.ref.code); toast('Đã chép mã mời '+ME.ref.code); });
$('meRefSend').addEventListener('click',function(){
  if(!ME||!ME.ref) return; var t=inviteText(ME.ref.code);
  if(navigator.share){ navigator.share({title:'Hóng Sub',text:t}).catch(function(){}); return; }
  copy(t); toast('Đã chép lời mời, dán vào Messenger, Zalo cho bạn bè nhé');
});
$('meRefGo').addEventListener('click',function(){
  var b=$('meRefGo'), c=($('meRefInput').value||'').trim(); if(!c) return; b.disabled=true;
  call('/ref',{code:c}).then(function(m){ A.save('meRefIn',''); draw(m); toast('+'+m.got+' Hóng Xu'+(m.refName?', cảm ơn '+m.refName+' đã mời':'')); })
    .catch(function(e){ msg(e.message); }).then(function(){ b.disabled=false; });
});
$('meVote').addEventListener('click',function(e){
  var b=e.target.closest('button[data-v]'); if(!b||!ME||!ME.vote) return;
  if(!ME.vote.free&&!b.dataset.sure){ b.dataset.sure='1'; b.textContent='Bấm lần nữa'; setTimeout(function(){ if(b.isConnected){ delete b.dataset.sure; b.textContent=ME.vote.cost+' xu'; } },4000); return; }
  b.disabled=true;
  call('/vote',{gid:b.dataset.v}).then(function(m){ draw(m); toast(m.cost?'Đã bình chọn, -'+m.cost+' xu':'Đã bình chọn, cảm ơn bạn!'); }).catch(function(er){ msg(er.message); b.disabled=false; });
});
$('meSuggGo').addEventListener('click',function(){
  var b=$('meSuggGo'), n=($('meSuggIn').value||'').trim(); if(!n) return; b.disabled=true;
  call('/suggest',{name:n}).then(function(){ $('meSuggIn').value=''; toast('Đã gửi đề xuất cho shop'); }).catch(function(e){ msg(e.message); }).then(function(){ b.disabled=false; });
});


/* ---------- hồ sơ mới (15/12/2026, shop: "cải tiến hồ sơ game thủ", "game để ảnh minh họa cho đẹp", "mục bạn bè, đề xuất bạn để kết", "làm hết đi") ----------
   5 mục, ảnh bìa, lời giới thiệu, máy đang chơi, 3 game yêu thích, nhiệm vụ hôm nay, sắp mở khóa, hạng trong game hay chơi, gợi ý kết bạn.
   Ảnh game: ảnh sản phẩm của chính shop, máy chủ tìm theo tên game, app nhớ 7 ngày. */
var GI=A.load('meGimg5',{}); if(!GI||typeof GI!=='object') GI={};
var GQ={}, gqT=0;
var GSVG='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9h12a4 4 0 0 1 3.7 5.5l-1 2.4a2 2 0 0 1-3.4.5L15.5 16h-7l-1.8 1.4a2 2 0 0 1-3.4-.5l-1-2.4A4 4 0 0 1 6 9z"/><path d="M8 11.5v3M6.5 13h3"/></svg>';
function gOk(u){ return typeof u==='string'&&/^https:\/\/[^\s"'<>]+$/.test(u); }
function gImg(n){
  n=String(n||'').slice(0,80); var c=GI[n];
  if(c&&gOk(c.u)) return '<img class="me-gi'+(/steamstatic|akamaihd|\/hongsub-game\//.test(c.u)?'':' shop')+'" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="'+esc(c.u)+'" onerror="this.outerHTML=\'<span class=&quot;me-gi no&quot;></span>\'">';
  if(!c||(Date.now()-c.t>(c.u===''?86400000:7*86400000))){ GQ[n]=1; clearTimeout(gqT); gqT=setTimeout(gFetch,60); }
  return '<span class="me-gi no" data-gq="'+esc(n)+'">'+GSVG+'</span>';
}
function gFetch(){
  var names=Object.keys(GQ).slice(0,16); if(!names.length) return; names.forEach(function(n){ delete GQ[n]; });
  call('/gimg',{g:names}).then(function(r){
    var m=r.m||{}, now=Date.now();
    Object.keys(m).forEach(function(n){ GI[n]={u:gOk(m[n])?m[n]:'',t:now}; });
    var keys=Object.keys(GI); if(keys.length>400) keys.slice(0,keys.length-300).forEach(function(k){ delete GI[k]; });
    A.save('meGimg5',GI);
    document.querySelectorAll('.me-gi[data-gq]').forEach(function(el){ var c=GI[el.dataset.gq]; if(c&&c.u){ var t=document.createElement('div'); t.innerHTML=gImg(el.dataset.gq); var im=t.firstChild; im.style.cssText=el.style.cssText; el.replaceWith(im); } });
    if(r.wait&&r.wait.length) setTimeout(function(){ r.wait.forEach(function(n){ GQ[n]=1; }); gFetch(); },1500);
    else if(Object.keys(GQ).length) gFetch();
  }).catch(function(){});
}
function d2(t){ var d=new Date(t); return ('0'+(d.getMonth()+1)).slice(-2)+'/'+d.getFullYear(); }
var CONS={ps4:'PS4',ps5:'PS5',ca2:'PS4 và PS5'};

/* 5 mục */
var MR={t:0,busy:false};
function meTab(t){
  var ok=false; document.querySelectorAll('#meTabs button').forEach(function(b){ var on=b.dataset.t===t; if(on) ok=true; b.classList.toggle('on',on); b.setAttribute('aria-selected',on?'true':'false'); });
  if(!ok) return meTab('tong');
  document.querySelectorAll('#p-hoso .me-pane').forEach(function(p){ p.classList.toggle('on',p.dataset.t===t); });
  A.save('meTab',t);
  if(t==='rk'){ rkLoad(); myrkLoad(); }
}
$('meTabs').addEventListener('click',function(e){ var b=e.target.closest('button[data-t]'); if(b) meTab(b.dataset.t); });
if(noSell()) $('meTabXu').textContent='Hóng Xu';
meTab('tong'); setTimeout(function(){ meTab(A.load('meTab','tong')); },0);   /* after the whole block has loaded, so the ranking tab can open safely */

/* phần mới của hồ sơ, gọi cuối draw() */
function meV4(m){
  var hero=$('meHero'); if(m.cover) hero.dataset.cv=m.cover;
  $('meNameTag').innerHTML=goldTag(m.gold);
  var bio=$('meBio'); bio.hidden=!m.bio; bio.textContent=m.bio||'';
  var ch=[], g=($('hsGame')&&$('hsGame').value||'').trim();
  if(S.running&&g) ch.push('<span class="on">Đang chơi <b>'+esc(g.slice(0,40))+'</b></span>');
  else if(m.fav&&m.fav[0]) ch.push('<span>Hay chơi <b>'+esc(m.fav[0].g)+'</b></span>');
  if(CONS[m.cons]) ch.push('<span>Máy <b>'+CONS[m.cons]+'</b></span>');
  var nf=FR.st&&FR.st.friends?FR.st.friends.length:0; if(nf) ch.push('<span><b>'+nf+'</b> bạn</span>');
  if(m.since) ch.push('<span>Chơi từ <b>'+d2(m.since)+'</b></span>');
  $('meChips').innerHTML=ch.join('');
  /* game yêu thích */
  var fv=m.fav||[], h=fv.map(function(x){ return '<div class="me-fav">'+gImg(x.g)+'<div><b title="'+esc(x.g)+'">'+esc(x.g)+'</b><small>'+String(x.h).replace('.',',')+' giờ chơi</small></div></div>'; }).join('');
  if(fv.length<3&&(m.played||[]).length>fv.length) h+='<button type="button" class="me-fav add" data-fav="1">+ Chọn game</button>';
  $('meFavs').innerHTML=h||'<p class="me-empty" style="grid-column:1/-1">Chơi game với Hóng Sub, rồi chọn 3 game bạn thích nhất để khoe ở đây.</p>';
  $('meFavEdit').hidden=!(m.played||[]).length;
  /* nhiệm vụ: hôm nay, tuần này, tháng này (15/12/2026, shop: "thêm nhiệm vụ hàng tuần, tháng") */
  qDraw(m);
  /* sắp mở khóa: 3 thứ gần mở nhất */
  var nx=[];
  nx.push({k:'Cấp '+(m.lv+1),n:'Lên cấp '+(m.lv+1),have:m.xuAll-m.lvFrom,need:Math.max(1,m.lvTo-m.lvFrom),s:'còn '+num(m.lvTo-m.xuAll)+' xu'});
  (m.titles||[]).filter(function(x){ return !x.own&&x.need>0; }).sort(function(a,b){ return b.have/b.need-a.have/a.need; }).slice(0,2).forEach(function(x){ nx.push({k:'Danh hiệu',n:x.name,have:x.have,need:x.need,s:num(x.have)+'/'+num(x.need)}); });
  (m.covers||[]).filter(function(c){ return !c.own&&!c.gold&&c.lv>m.lv; }).slice(0,1).forEach(function(c){ nx.push({k:'Ảnh bìa',n:c.name+' (cấp '+c.lv+')',have:m.lv,need:c.lv,s:'cấp '+m.lv+'/'+c.lv}); });
  $('meNext').innerHTML=nx.slice(0,3).map(function(x){ return '<li><i class="k">'+esc(x.k)+'</i><span class="n">'+esc(x.n)+'</span><small>'+esc(x.s)+'</small><div class="me-bar"><i style="width:'+Math.max(2,Math.min(100,Math.round(x.have/x.need*100)))+'%"></i></div></li>'; }).join('');
  /* game chơi nhiều nhất: có ảnh */
  $('meTop').innerHTML=(m.top&&m.top.length)?m.top.map(function(x){ return '<li><span class="gn">'+gImg(x.g)+'<span>'+esc(x.g)+'</span></span><b>'+String(x.h).replace('.',',')+' giờ</b></li>'; }).join(''):'<li class="me-empty">Chơi game với Hóng Sub, game của bạn sẽ hiện ở đây.</li>';
}
var QP='d', QM=null;
function qCan(q){ if(!q) return 0; var n=0; q.list.forEach(function(x){ if(x.done&&!x.paid&&!x.auto) n++; }); if(q.all&&q.all.done&&!q.all.paid) n++; return n; }
function qDraw(m){
  if(m) QM=m; m=QM; if(!m) return;
  var has=!!(m.questW&&m.questM); $('meQTabs').hidden=!has; if(!has) QP='d';
  var q=QP==='w'?m.questW:QP==='m'?m.questM:m.quest, per=QP==='w'?'tuần này':QP==='m'?'tháng này':'hôm nay';
  if(q){
    var qh=q.list.map(function(x){
      var st=x.paid?'<span class="ok">✓ '+(x.auto?'Xong':'Đã nhận '+x.xu+' xu')+'</span>':x.done?'<button type="button" class="hs-btn pri" data-q="'+esc(x.k)+'">Nhận +'+x.xu+' xu</button>'
        :x.k==='ck'&&QP==='d'?'<button type="button" class="hs-btn" data-qgo="ck">Điểm danh</button>':x.k==='vote'?'<button type="button" class="hs-btn" data-qgo="vote">Bình chọn</button>':x.k==='ref'?'<button type="button" class="hs-btn" data-qgo="ref">Mời bạn</button>':'<span class="ok" style="color:var(--muted)">+'+x.xu+' xu</span>';
      var have=x.unit==='phút'?hm(x.have):num(x.have), need=x.unit==='phút'?hm(x.need):num(x.need)+' '+(x.unit||'');
      return '<li class="'+(x.done?'done':'')+'"><span class="q">'+esc(x.name)+(x.need>1?'<small>'+have+' / '+need+'</small>':x.how?'<small>'+esc(x.how)+'</small>':'')+'</span>'+st+(x.need>1&&!x.done?'<div class="me-bar"><i style="width:'+Math.round(x.have/x.need*100)+'%"></i></div>':'')+'</li>'; }).join('');
    var a=q.all;
    qh+='<li class="bonus'+(a.done?' done':'')+'"><span class="q">Xong hết nhiệm vụ '+per+'<small>Thưởng thêm khi làm đủ các việc trên</small></span>'+(a.paid?'<span class="ok">✓ Đã nhận '+a.xu+' xu</span>':a.done?'<button type="button" class="hs-btn pri" data-q="all">Nhận +'+a.xu+' xu</button>':'<span class="ok" style="color:var(--brand)">+'+a.xu+' xu</span>')+'</li>';
    $('meQs').innerHTML=qh;
    var left=q.ends?Math.max(0,Math.ceil((q.ends-Date.now())/86400000)):0;
    $('meQNote').textContent=QP==='d'?'Làm mới lúc 0 giờ':'Làm mới sau '+num(left)+' ngày';
  }
  var nd=qCan(m.quest), nw=qCan(m.questW), nm=qCan(m.questM);
  frNum('meQNd',nd); frNum('meQNw',nw); frNum('meQNm',nm);
  var n=$('meQN'); n.hidden=!(nd+nw+nm); n.textContent=nd+nw+nm;
}
$('meQTabs').addEventListener('click',function(e){ var b=e.target.closest('button[data-p]'); if(!b||b.dataset.p===QP) return; QP=b.dataset.p;
  $('meQTabs').querySelectorAll('button').forEach(function(x){ var on=x===b; x.classList.toggle('on',on); x.setAttribute('aria-selected',on?'true':'false'); }); qDraw(); });
$('meQs').addEventListener('click',function(e){
  var go=e.target.closest('[data-qgo]'); if(go){ if(go.dataset.qgo==='ck') $('meCkBtn').click(); else if(go.dataset.qgo==='ref') meTab('nv'); else meTab('vote'); return; }
  var b=e.target.closest('button[data-q]'); if(!b) return; b.disabled=true; b.textContent='Đang nhận...';
  (QP==='d'?call('/quest',{k:b.dataset.q}):call('/questp',{kind:QP==='w'?'week':'month',k:b.dataset.q})).then(function(m){ draw(m); if(m.got) toast('+'+m.got+' Hóng Xu'); }).catch(function(er){ msg(er.message); b.disabled=false; });
});

/* ảnh bìa */
var cvd=null;
function coverOpen(){
  if(!ME) return;
  if(!cvd){
    cvd=document.createElement('div'); cvd.className='me-dlg'; cvd.hidden=true;
    cvd.innerHTML='<div class="me-box" role="dialog" aria-modal="true" aria-labelledby="meCvH"><h3 id="meCvH">Chọn ảnh bìa</h3><p class="me-later">Ảnh có ổ khóa sẽ mở khi bạn đủ điều kiện ghi dưới tên ảnh.</p><div class="me-cvs" id="meCvs"></div><p class="me-err" id="meCvErr" hidden></p><div class="me-act"><button type="button" class="hs-btn pri" id="meCvNo">Xong</button></div></div>';
    (document.getElementById('hs')||document.body).appendChild(cvd);
    $('meCvNo').addEventListener('click',function(){ cvd.hidden=true; });
    cvd.addEventListener('click',function(e){ if(e.target===cvd){ cvd.hidden=true; return; }
      var b=e.target.closest('button[data-cv]'); if(!b||b.disabled||b.classList.contains('on')) return;
      $('meCvErr').hidden=true; call('/info',{cover:b.dataset.cv}).then(function(m){ draw(m); coverDraw(); }).catch(function(er){ $('meCvErr').textContent=er.message; $('meCvErr').hidden=false; }); });
  }
  coverDraw(); cvd.hidden=false;
}
function coverDraw(){
  $('meCvs').innerHTML=(ME.covers||[]).filter(function(c){ return c.own||!(c.gold&&noSell()); }).map(function(c){
    return '<button type="button" data-cv="'+esc(c.id)+'" class="'+(c.id===ME.cover?'on':'')+'"'+(c.own?'':' disabled')+'><span>'+esc(c.name)+'</span>'+(c.own?(c.id===ME.cover?'<small>Đang dùng</small>':''):'<small>'+esc(c.need)+'</small>')+'</button>'; }).join('');
}
$('meCoverBtn').addEventListener('click',coverOpen);

/* chọn 3 game yêu thích */
var fvd=null;
function favOpen(){
  if(!ME) return;
  if(!fvd){
    fvd=document.createElement('div'); fvd.className='me-dlg'; fvd.hidden=true;
    fvd.innerHTML='<div class="me-box" role="dialog" aria-modal="true" aria-labelledby="meFvH"><h3 id="meFvH">Game yêu thích</h3><p class="me-later">Chọn tối đa 3 game bạn đã chơi với Hóng Sub.</p><div class="me-fpick" id="meFvList"></div><p class="me-err" id="meFvErr" hidden></p><div class="me-act"><button type="button" class="hs-btn" id="meFvNo">Hủy</button><button type="button" class="hs-btn pri" id="meFvOk">Lưu</button></div></div>';
    (document.getElementById('hs')||document.body).appendChild(fvd);
    $('meFvNo').addEventListener('click',function(){ fvd.hidden=true; });
    fvd.addEventListener('click',function(e){ if(e.target===fvd) fvd.hidden=true; });
    $('meFvList').addEventListener('change',function(e){
      var on=$('meFvList').querySelectorAll('input:checked'); if(on.length>3){ e.target.checked=false; }
      $('meFvList').querySelectorAll('label').forEach(function(l){ l.classList.toggle('on',l.querySelector('input').checked); });
    });
    $('meFvOk').addEventListener('click',function(){
      var pick=[].map.call($('meFvList').querySelectorAll('input:checked'),function(i){ return i.value; }), b=$('meFvOk'); b.disabled=true;
      call('/info',{fav:pick}).then(function(m){ draw(m); fvd.hidden=true; }).catch(function(er){ $('meFvErr').textContent=er.message; $('meFvErr').hidden=false; }).then(function(){ b.disabled=false; });
    });
  }
  var cur=ME.favSet?(ME.fav||[]).map(function(x){ return x.g; }):[];
  $('meFvList').innerHTML=(ME.played||[]).map(function(n){ var on=cur.indexOf(n)>=0; return '<label class="'+(on?'on':'')+'"><input type="checkbox" value="'+esc(n)+'"'+(on?' checked':'')+'>'+gImg(n)+'<span>'+esc(n)+'</span></label>'; }).join('');
  $('meFvErr').hidden=true; fvd.hidden=false;
}
$('meFavEdit').addEventListener('click',favOpen);
$('meFavs').addEventListener('click',function(e){ if(e.target.closest('[data-fav]')) favOpen(); });

/* hạng của mình trong 3 game hay chơi; bấm để xem top 10 game đó */
function myrkLoad(){
  if(MR.busy||Date.now()-MR.t<60000) return; MR.busy=true; MR.t=Date.now();
  call('/myrk').then(function(r){
    $('meMyRk').innerHTML=(r.rows&&r.rows.length)?r.rows.map(function(x){ return '<li data-g="'+esc(x.g)+'" tabindex="0" role="button">'+gImg(x.g)+'<span class="gn"><b>'+esc(x.g)+'</b><small>Hạng '+num(x.rk)+' trên '+num(x.n)+' người chơi · '+hm(x.v)+'</small></span><span class="h">#'+num(x.rk)+'</span></li>'; }).join('')
      :'<li class="me-empty">Chơi game với Hóng Sub để có hạng trong game bạn chơi.</li>';
  }).catch(function(){ MR.t=0; $('meMyRk').innerHTML='<li class="me-empty">Chưa tải được, thử lại sau.</li>'; }).then(function(){ MR.busy=false; });
}
function rkGame(g){
  var t=$('meRkGameTab'); t.hidden=false; t.textContent=g.length>22?g.slice(0,21)+'…':g; t.title=g;
  RK.k='game'; RK.game=g; $('meRkTabs').querySelectorAll('button').forEach(function(x){ x.classList.toggle('on',x===t); });
  $('meRkList').innerHTML='<li class="me-empty">Đang tải...</li>'; rkLoad(true);
  var c=$('meRankCard'); if(c&&c.scrollIntoView) c.scrollIntoView({behavior:'smooth',block:'start'});
}
$('meMyRk').addEventListener('click',function(e){ var li=e.target.closest('li[data-g]'); if(li) rkGame(li.dataset.g); });
$('meMyRk').addEventListener('keydown',function(e){ if(e.key!=='Enter'&&e.key!==' ') return; var li=e.target.closest('li[data-g]'); if(li){ e.preventDefault(); rkGame(li.dataset.g); } });

/* gợi ý kết bạn ở trang Bạn bè */
var SG={rows:[],at:0,t:0,busy:false,sent:{}};
function sgSkip(){ var s=FR.st||{}, o=[]; [].concat(s.friends||[],s.reqIn||[],s.reqOut||[],s.blocked||[]).forEach(function(x){ o.push(x.pid); }); if(s.me) o.push(s.me); return o; }
function sgLoad(force){
  if(SG.busy||(!force&&Date.now()-SG.t<300000)) return sgDraw(); SG.busy=true; SG.t=Date.now();
  call('/sugg',{skip:sgSkip()}).then(function(r){ SG.rows=r.rows||[]; SG.at=0; sgDraw(); }).catch(function(){ SG.t=0; }).then(function(){ SG.busy=false; });
}
function sgDraw(){
  var c=$('meSugCard'); if(!c) return;
  var skip=sgSkip(), rows=SG.rows.filter(function(x){ return skip.indexOf(x.pid)<0||SG.sent[x.pid]; });
  c.hidden=!rows.length||!!FR.off; if(c.hidden) return;
  if(SG.at>=rows.length) SG.at=0;
  var show=rows.slice(SG.at,SG.at+4); if(show.length<4&&rows.length>4) show=show.concat(rows.slice(0,4-show.length));
  $('meSugMore').hidden=rows.length<=4;
  $('meSugs').innerHTML=show.map(function(x){ var sent=!!SG.sent[x.pid];
    return '<div class="me-sg" data-pid="'+esc(x.pid)+'"><span class="me-av" data-go="1" title="Xem hồ sơ"></span><b data-go="1" class="'+(x.gold?'gold':'')+'">'+esc(x.name)+'</b>'+goldTag(x.gold)+'<span class="me-tt" data-r="'+x.r+'">'+esc(x.tt)+'</span><small>'+esc(x.why)+' · cấp '+x.lv+'</small><button type="button" class="hs-btn'+(sent?'':' pri')+'" data-add="1"'+(sent?' disabled':'')+'>'+(sent?'Đã gửi lời mời':'Kết bạn')+'</button></div>'; }).join('');
  $('meSugs').querySelectorAll('.me-sg').forEach(function(el,i){ var x=show[i]; setAv(el.querySelector('.me-av'),x.av,x.pic,x.fr,x.gold); });
  onMark($('meSugs'));
}
$('meSugs').addEventListener('click',function(e){
  var card=e.target.closest('.me-sg'); if(!card) return; var pid=card.dataset.pid;
  if(e.target.closest('[data-add]')){ var x=SG.rows.filter(function(r){ return r.pid===pid; })[0]; if(frAdd(pid)){ SG.sent[pid]=1; sgDraw(); toast('Đã gửi lời mời kết bạn'+(x?' tới '+x.name:'')); } return; }
  if(e.target.closest('[data-go]')) pubOpen(pid);
});
$('meSugMore').addEventListener('click',function(){ SG.at+=4; sgDraw(); });
new MutationObserver(function(){ if($('p-ban').classList.contains('on')) sgLoad(); }).observe($('p-ban'),{attributes:true,attributeFilter:['class']});
/* ---------- end of hồ sơ mới ---------- */

/* ---- thẻ khoe thành tích: app tự vẽ ảnh 1080x1080 để đăng Facebook ---- */
function rr(c,x,y,w,h,r){ c.beginPath(); c.moveTo(x+r,y); c.arcTo(x+w,y,x+w,y+h,r); c.arcTo(x+w,y+h,x,y+h,r); c.arcTo(x,y+h,x,y,r); c.arcTo(x,y,x+w,y,r); c.closePath(); }
var AVC={pad:['#FFC400','#FF8A00'],sword:['#7DD3FC','#2563EB'],skull:['#E5E7EB','#6B7280'],crown:['#FDE68A','#D97706'],bolt:['#FEF08A','#EAB308'],flame:['#FDBA74','#DC2626'],ghost:['#DDD6FE','#7C3AED'],star:['#F9A8D4','#DB2777'],moon:['#A5B4FC','#312E81'],cat:['#BBF7D0','#16A34A'],helm:['#99F6E4','#0F766E'],gem:['#A5F3FC','#0891B2']};
var RC={1:'#C9D1DB',2:'#5AB8FF',3:'#C08BFF',4:'#FFC400'};
function avDraw(c,m,cx,cy,R){
  var k=R*0.05; c.save(); c.translate(cx-12*k,cy-12*k); c.scale(k,k); c.lineWidth=2; c.lineCap='round'; c.lineJoin='round'; c.strokeStyle=m.av==='moon'?'#EEF0FF':'#101215';
  var src=AV[m.av]||AV.pad, mm, re=/<(path|circle)\s+([^>]*)\/>/g;
  while((mm=re.exec(src))){ var at={}; mm[2].replace(/(\w+)="([^"]*)"/g,function(_,k2,v){ at[k2]=v; });
    try{ if(mm[1]==='path'&&window.Path2D) c.stroke(new Path2D(at.d)); else if(mm[1]==='circle'){ c.beginPath(); c.arc(+at.cx,+at.cy,+at.r,0,7); c.stroke(); } }catch(e){} }
  c.restore();
}
/* thẻ ngang 1200x630 cho ảnh xem trước khi chia sẻ link lên Facebook */
function cardDrawWide(m){
  var W=1200, H=630, cv=document.createElement('canvas'); cv.width=W; cv.height=H; var c=cv.getContext('2d');
  var F='"Be Vietnam Pro","Segoe UI",system-ui,-apple-system,sans-serif';
  var g=c.createLinearGradient(0,0,W,H); g.addColorStop(0,'#1B1608'); g.addColorStop(.45,'#0F1216'); g.addColorStop(1,'#0B0D10'); c.fillStyle=g; c.fillRect(0,0,W,H);
  c.strokeStyle='rgba(255,255,255,.035)'; c.lineWidth=2; for(var i=-H;i<W;i+=18){ c.beginPath(); c.moveTo(i,0); c.lineTo(i+H,H); c.stroke(); }
  var gl=c.createRadialGradient(200,270,20,200,270,360); gl.addColorStop(0,'rgba(255,196,0,.26)'); gl.addColorStop(1,'rgba(255,196,0,0)'); c.fillStyle=gl; c.fillRect(0,0,W,H);
  c.strokeStyle='#FFC400'; c.lineWidth=5; rr(c,22,22,W-44,H-44,34); c.stroke();
  c.textBaseline='alphabetic'; c.fillStyle='#FFC400'; c.font='800 25px '+F; c.fillText('// HỒ SƠ GAME THỦ · HÓNG SUB',66,86);
  var cx=200, cy=258, R=108, ac=AVC[m.av]||AVC.pad, ag=c.createLinearGradient(cx-R,cy-R,cx+R,cy+R); ag.addColorStop(0,ac[0]); ag.addColorStop(1,ac[1]);
  c.beginPath(); c.arc(cx,cy,R+12,0,7); c.fillStyle='#FFC400'; c.fill(); c.beginPath(); c.arc(cx,cy,R+6,0,7); c.fillStyle='#12151A'; c.fill();
  c.beginPath(); c.arc(cx,cy,R,0,7); c.fillStyle=ag; c.fill();
  avDraw(c,m,cx,cy,R);
  rr(c,cx+44,cy+70,96,52,15); c.fillStyle='#101215'; c.fill(); c.strokeStyle='#FFC400'; c.lineWidth=4; c.stroke();
  c.fillStyle='#FFC400'; c.font='800 29px '+F; c.textAlign='center'; c.fillText(String(m.lv),cx+92,cy+107); c.textAlign='left';
  var x0=370, name=m.name||'Game thủ', fs=62; c.fillStyle='#FFFFFF'; c.font='800 '+fs+'px '+F; while(c.measureText(name).width>760&&fs>36){ fs-=4; c.font='800 '+fs+'px '+F; }
  c.fillText(name,x0,212);
  var t=(m.titles||[]).filter(function(x){ return x.id===m.title; })[0]||{name:'Tân binh',r:1}, col=RC[t.r]||RC[1], cx2=x0;
  c.font='700 28px '+F; var tw=c.measureText(t.name).width; rr(c,cx2,236,tw+66,52,13); c.fillStyle='rgba(255,255,255,.06)'; c.fill(); c.strokeStyle=col; c.lineWidth=3; c.stroke();
  c.save(); c.translate(cx2+26,262); c.rotate(Math.PI/4); c.fillStyle=col; c.fillRect(-6,-6,12,12); c.restore();
  c.fillStyle=col; c.fillText(t.name,cx2+47,272);
  var gw=goldWord(m.gold); if(gw){ var gx=cx2+tw+82; c.font='800 24px '+F; var gww=c.measureText(gw).width; rr(c,gx,240,gww+32,44,12); c.fillStyle='#FFC400'; c.fill(); c.fillStyle='#14110A'; c.fillText(gw,gx+16,270); }
  c.fillStyle='#9AA3AF'; c.font='600 26px '+F; c.fillText('Cấp '+m.lv+' · '+num(m.xuAll)+' Hóng Xu đã kiếm',x0,334);
  var own=(m.titles||[]).filter(function(x){ return x.own; }).length;
  var st=[[String(m.hours).replace('.',','),'giờ chơi'],[num(m.streakMax||m.streak),'ngày điểm danh liền'],[num(m.games),'game đã chơi'],[own+'/'+(m.titles||[]).length,'danh hiệu']];
  var bw=(W-132-3*16)/4;
  st.forEach(function(s,i){ var x=66+i*(bw+16), y=392; rr(c,x,y,bw,118,20); c.fillStyle='rgba(22,26,32,.92)'; c.fill(); c.strokeStyle='#2A313B'; c.lineWidth=2; c.stroke();
    c.fillStyle='#FFC400'; var f2=50; c.font='800 '+f2+'px '+F; while(c.measureText(s[0]).width>bw-40&&f2>28){ f2-=4; c.font='800 '+f2+'px '+F; } c.fillText(s[0],x+20,y+62);
    c.fillStyle='#AEB6C1'; c.font='600 22px '+F; c.fillText(s[1],x+20,y+96); });
  c.fillStyle='#FFC400'; c.font='800 30px '+F; c.fillText('Chơi game PS4, PS5 có phụ đề tiếng Việt',66,572);
  c.fillStyle='#9AA3AF'; c.font='600 24px '+F; c.textAlign='right'; c.fillText('honggame.store/hong-sub',W-66,572); c.textAlign='left';
  return cv;
}
function cardDraw(m){
  return new Promise(function(done){
    var W=1080, cv=document.createElement('canvas'); cv.width=W; cv.height=W; var c=cv.getContext('2d');
    var F='"Be Vietnam Pro","Segoe UI",system-ui,-apple-system,sans-serif';
    var g=c.createLinearGradient(0,0,W,W); g.addColorStop(0,'#1B1608'); g.addColorStop(.45,'#0F1216'); g.addColorStop(1,'#0B0D10'); c.fillStyle=g; c.fillRect(0,0,W,W);
    c.strokeStyle='rgba(255,255,255,.035)'; c.lineWidth=2; for(var i=-W;i<W;i+=18){ c.beginPath(); c.moveTo(i,0); c.lineTo(i+W,W); c.stroke(); }
    var gl=c.createRadialGradient(270,300,20,270,300,420); gl.addColorStop(0,'rgba(255,196,0,.28)'); gl.addColorStop(1,'rgba(255,196,0,0)'); c.fillStyle=gl; c.fillRect(0,0,W,W);
    c.strokeStyle='#FFC400'; c.lineWidth=6; rr(c,30,30,W-60,W-60,46); c.stroke();
    c.fillStyle='#FFC400'; c.font='800 34px '+F; c.textBaseline='alphabetic'; c.fillText('// HỒ SƠ GAME THỦ · HÓNG SUB',86,124);
    var cx=270, cy=330, R=150, ac=AVC[m.av]||AVC.pad, ag=c.createLinearGradient(cx-R,cy-R,cx+R,cy+R); ag.addColorStop(0,ac[0]); ag.addColorStop(1,ac[1]);
    c.beginPath(); c.arc(cx,cy,R+16,0,7); c.fillStyle='#FFC400'; c.fill(); c.beginPath(); c.arc(cx,cy,R+8,0,7); c.fillStyle='#12151A'; c.fill();
    c.beginPath(); c.arc(cx,cy,R,0,7); c.fillStyle=ag; c.fill();
    /* the avatar's drawing, from the same SVG paths, drawn as canvas paths (a picture would block saving the card on some phones) */
    avDraw(c,m,cx,cy,R);
    var rest=function(){
      rr(c,cx+70,cy+100,120,64,18); c.fillStyle='#101215'; c.fill(); c.strokeStyle='#FFC400'; c.lineWidth=5; c.stroke();
      c.fillStyle='#FFC400'; c.font='800 36px '+F; c.textAlign='center'; c.fillText(String(m.lv),cx+130,cy+146); c.textAlign='left';
      var x0=470, name=m.name||'Game thủ'; c.fillStyle='#FFFFFF'; var fs=72; c.font='800 '+fs+'px '+F; while(c.measureText(name).width>530&&fs>40){ fs-=4; c.font='800 '+fs+'px '+F; }
      c.fillText(name,x0,300);
      var t=(m.titles||[]).filter(function(x){ return x.id===m.title; })[0]||{name:'Tân binh',r:1}, col=RC[t.r]||RC[1];
      c.font='700 34px '+F; var tw=c.measureText(t.name).width; rr(c,x0,330,tw+76,60,14); c.fillStyle='rgba(255,255,255,.06)'; c.fill(); c.strokeStyle=col; c.lineWidth=3; c.stroke();
      c.save(); c.translate(x0+30,360); c.rotate(Math.PI/4); c.fillStyle=col; c.fillRect(-7,-7,14,14); c.restore();
      c.fillStyle=col; c.fillText(t.name,x0+54,372);
      c.fillStyle='#9AA3AF'; c.font='600 30px '+F; c.fillText('Cấp '+m.lv+' · '+num(m.xuAll)+' Hóng Xu đã kiếm',x0,445);
      var own=(m.titles||[]).filter(function(x){ return x.own; }).length;
      var st=[[String(m.hours).replace('.',','),'giờ chơi'],[num(m.streakMax||m.streak),'ngày điểm danh liền'],[num(m.games),'game đã chơi'],[own+'/'+(m.titles||[]).length,'danh hiệu']];
      st.forEach(function(s,i){ var x=86+i*235, y=560; rr(c,x,y,215,190,24); c.fillStyle='rgba(22,26,32,.92)'; c.fill(); c.strokeStyle='#2A313B'; c.lineWidth=2; c.stroke();
        c.fillStyle='#FFC400'; var f2=64; c.font='800 '+f2+'px '+F; while(c.measureText(s[0]).width>185&&f2>34){ f2-=4; c.font='800 '+f2+'px '+F; } c.fillText(s[0],x+22,y+92);
        c.fillStyle='#AEB6C1'; c.font='600 25px '+F; var words=s[1].split(' '), line='', ly=y+136; words.forEach(function(w){ var tt=line?line+' '+w:w; if(c.measureText(tt).width>180){ c.fillText(line,x+22,ly); line=w; ly+=31; } else line=tt; }); c.fillText(line,x+22,ly); });
      var top=(m.top||[])[0]; c.fillStyle='#D5DBE3'; c.font='600 32px '+F;
      if(top){ var gt='Đang cày: '+top.g; while(c.measureText(gt).width>900&&gt.length>12) gt=gt.slice(0,-2); c.fillText(gt+(gt.length<('Đang cày: '+top.g).length?'…':''),86,820); }
      c.fillStyle='#FFC400'; c.font='800 40px '+F; c.fillText('Chơi game PS4, PS5 có phụ đề tiếng Việt',86,905);
      c.fillStyle='#9AA3AF'; c.font='600 30px '+F; c.fillText('honggame.store/hong-sub'+(m.ref&&m.ref.code?'  ·  mã mời '+m.ref.code:''),86,960);
      done(cv);
    };
    rest();
  });
}
var shareDlg=null;
function shareOpen(){
  if(!ME) return;
  if(!shareDlg){
    shareDlg=document.createElement('div'); shareDlg.className='me-dlg'; shareDlg.id='meShareDlg'; shareDlg.hidden=true;
    shareDlg.innerHTML='<div class="me-box" role="dialog" aria-modal="true" aria-labelledby="meShH"><h3 id="meShH">Khoe thành tích</h3><img class="me-card-img" id="meShImg" alt="Thẻ thành tích Hóng Sub">'
      +'<p class="me-later" id="meShTip"></p><div class="me-act"><button type="button" class="hs-btn" id="meShNo">Đóng</button><button type="button" class="hs-btn" id="meShFb">Đăng Facebook</button><button type="button" class="hs-btn pri" id="meShGo">Lưu ảnh</button></div></div>';
    (document.getElementById('hs')||document.body).appendChild(shareDlg);
    $('meShNo').addEventListener('click',function(){ shareDlg.hidden=true; });
    shareDlg.addEventListener('click',function(e){ if(e.target===shareDlg) shareDlg.hidden=true; });
    $('meShFb').addEventListener('click',function(){
      /* gửi thẻ ngang lên máy chủ để có link riêng: Facebook đọc link đó và hiện đúng thẻ thành tích của mình */
      var b=this; if(b.disabled||!ME) return; var code=ME.ref&&ME.ref.code, t0=b.textContent, FB='https://www.facebook.com/sharer/sharer.php?u=';
      copy(inviteText(code)); b.disabled=true; b.textContent='Đang chuẩn bị ảnh…';
      var app=!!(window.HSPhone||window.HSIOS||window.hsDeskApi), w=null;
      if(!app){ try{ w=window.open('about:blank','_blank'); if(w) w.opener=null; }catch(e){} }   /* trình duyệt chặn cửa sổ mở sau khi chờ mạng */
      var go=function(u){ if(w){ try{ w.location.href=u; return; }catch(e){} } openUrl(u); };
      var cv=null; try{ cv=cardDrawWide(ME); }catch(e){}
      (cv?call('/card',{img:cv.toDataURL('image/png')}):Promise.reject(new Error('')))
        .then(function(j){ go(FB+encodeURIComponent(j&&j.url?j.url:LINK+(code?'?ref='+code:''))); })
        .catch(function(){ go(FB+encodeURIComponent(LINK+(code?'?ref='+code:''))); })
        .then(function(){ b.disabled=false; b.textContent=t0; toast('Đã chép lời giới thiệu, dán vào bài đăng nhé'); });
    });
  }
  var img=$('meShImg'); img.removeAttribute('src'); shareDlg.hidden=false;
  var phone=!!(window.HSPhone||window.HSIOS);
  cardDraw(ME).then(function(cv){
    var url=cv.toDataURL('image/png'); img.src=url;
    var go=$('meShGo');
    cv.toBlob(function(blob){
      var file=null; try{ file=new File([blob],'hong-sub-thanh-tich.png',{type:'image/png'}); }catch(e){}
      var canShare=!!(file&&navigator.canShare&&navigator.canShare({files:[file]}));
      go.textContent=canShare?'Chia sẻ ảnh':'Lưu ảnh'; go.hidden=phone&&!canShare;
      $('meShTip').textContent=canShare?'Bấm Chia sẻ ảnh rồi chọn Facebook, Messenger hoặc Zalo.':phone?'Chụp màn hình thẻ này rồi đăng lên Facebook. Bấm Đăng Facebook để chia sẻ link kèm mã mời của bạn.':'Lưu ảnh rồi đăng lên Facebook kèm link Hóng Sub (bấm Đăng Facebook).';
      go.onclick=function(){
        if(canShare){ navigator.share({files:[file],title:'Hóng Sub',text:inviteText(ME.ref&&ME.ref.code)}).catch(function(){}); return; }
        var a=document.createElement('a'); a.href=url; a.download='hong-sub-thanh-tich.png'; document.body.appendChild(a); a.click(); setTimeout(function(){ a.remove(); },500); toast('Đã lưu ảnh');
      };
    },'image/png');
  });
}
$('meShareBtn').addEventListener('click',shareOpen);
document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&shareDlg) shareDlg.hidden=true; });

function get(){
  if(OFF||busy) return; busy=true; lastGet=Date.now();
  call('').then(function(m){ msg(''); draw(m); }).catch(function(e){ if(!ME) msg('Chưa tải được hồ sơ: '+e.message); }).then(function(){ busy=false; });
}
$('meCkBtn').addEventListener('click',function(){
  var b=$('meCkBtn'); b.disabled=true; b.textContent='Đang điểm danh...';
  call('/checkin').then(function(m){ draw(m); if(m.got) toast('+'+m.got+' Hóng Xu, chuỗi '+m.streak+' ngày'); }).catch(function(e){ msg(e.message); b.disabled=false; b.textContent='Điểm danh'; });
});
$('meTitles').addEventListener('click',function(e){
  var b=e.target.closest('.me-ti.own'); if(!b||!ME||b.dataset.t===ME.title) return;
  call('/save',{title:b.dataset.t}).then(draw).catch(function(er){ msg(er.message); });
});

/* ---- sửa tên, ảnh đại diện (hình có sẵn hoặc ảnh tải từ máy), khung avatar ---- */
var dlg=null, pickAv='pad', pickFr='', pickCons='';
function markCons(){ $('meDlgCons').querySelectorAll('button').forEach(function(b){ b.classList.toggle('on',b.dataset.c===pickCons); }); }
/* ảnh từ máy: thu nhỏ trên máy thành 256x256 (cắt giữa), chỉ gửi ảnh nhỏ đó lên máy chủ */
function picShrink(file){
  return new Promise(function(ok,no){
    if(!file||!/^image\//.test(file.type||'image/')) return no(new Error('Chọn một tấm ảnh nhé.'));
    if(file.size>25e6) return no(new Error('Ảnh lớn quá, chọn ảnh khác nhé.'));
    var u=URL.createObjectURL(file), im=new Image();
    im.onload=function(){
      try{
        var s=Math.min(im.naturalWidth,im.naturalHeight), cv=document.createElement('canvas'); cv.width=cv.height=256;
        var c=cv.getContext('2d'); c.fillStyle='#12151A'; c.fillRect(0,0,256,256);
        c.drawImage(im,(im.naturalWidth-s)/2,(im.naturalHeight-s)/2,s,s,0,0,256,256);
        URL.revokeObjectURL(u); ok(cv.toDataURL('image/jpeg',.86));
      }catch(e){ URL.revokeObjectURL(u); no(new Error('Ảnh không đọc được, chọn ảnh JPG hoặc PNG.')); }
    };
    im.onerror=function(){ URL.revokeObjectURL(u); no(new Error('Ảnh không đọc được, chọn ảnh JPG hoặc PNG.')); };
    im.src=u;
  });
}
function frUi(){
  var box=$('meDlgFrs'); if(!box||!ME) return;
  var fr=ME.frames||[], ns=noSell();
  var list=[{id:'none',name:'Không khung',own:1}].concat(fr.filter(function(f){ return f.own||!(f.gold&&ns); }));
  box.innerHTML=list.map(function(f){
    var lock=!f.own, why=lock?(f.need||''):'';
    return '<button type="button" data-f="'+esc(f.id)+'"'+(lock?' disabled':'')+' title="'+esc(f.name+(why?' · '+why:''))+'"><span class="me-av" data-av="'+esc(ME.av)+'"></span><small>'+esc(f.name)+'</small>'+(lock?'<em>'+esc(why)+'</em>':'')+'</button>'; }).join('');
  box.querySelectorAll('button').forEach(function(b){ var id=b.dataset.f; setAv(b.querySelector('.me-av'),pickAv,ME.pic,id==='none'?'':id,id==='hoangkim'&&ME.gold);
    b.addEventListener('click',function(){ pickFr=id; markFr(); }); });
  markFr();
}
function markFr(){ var cur=pickFr||ME&&ME.frShow||'none'; $('meDlgFrs').querySelectorAll('button').forEach(function(b){ b.classList.toggle('on',b.dataset.f===cur); }); }
function picUi(){
  var has=!!(ME&&ME.pic);
  $('meDlgPicDel').hidden=!has; $('meDlgPicGo').textContent=has?'Đổi ảnh khác':'Tải ảnh từ máy';
  avOf($('meDlgPicAv'),ME||{});
  $('meDlgPicNote').textContent=ME&&ME.picOff?'Ảnh của bạn đang tạm ẩn vì có người báo không phù hợp, shop sẽ xem lại.':'Ảnh hiện cho mọi người trên bảng xếp hạng. Chọn ảnh lịch sự nhé.';
}
function editOpen(){
  if(!dlg){
    dlg=document.createElement('div'); dlg.className='me-dlg'; dlg.id='meDlg'; dlg.hidden=true;
    dlg.innerHTML='<div class="me-box" role="dialog" aria-modal="true" aria-labelledby="meDlgH"><h3 id="meDlgH">Sửa hồ sơ</h3><label for="meDlgName">Tên hiển thị</label><input id="meDlgName" maxlength="24" autocomplete="off" spellcheck="false">'
      +'<label for="meDlgBio" style="margin-top:14px">Giới thiệu ngắn</label><textarea id="meDlgBio" maxlength="80" rows="2" placeholder="VD: Mê game nhập vai, tối nào cũng chơi"></textarea>'
      +'<label style="margin-top:14px">Máy đang chơi</label><div class="me-cons" id="meDlgCons"><button type="button" data-c="ps4">PS4</button><button type="button" data-c="ps5">PS5</button><button type="button" data-c="ca2">Cả hai</button></div>'
      +'<label style="margin-top:14px">Ảnh của bạn</label><div class="me-pic"><span class="me-av" id="meDlgPicAv"></span><div><div class="me-pic-b"><button type="button" class="hs-btn pri" id="meDlgPicGo">Tải ảnh từ máy</button><button type="button" class="hs-btn" id="meDlgPicDel" hidden>Bỏ ảnh</button></div><p class="me-later" id="meDlgPicNote"></p></div></div>'
      +'<input type="file" id="meDlgFile" accept="image/*" hidden>'
      +'<label style="margin-top:14px">Hoặc chọn hình có sẵn</label><div class="me-avs" id="meDlgAvs"></div>'
      +'<label>Khung ảnh đại diện</label><div class="me-frs" id="meDlgFrs"></div><p class="me-err" id="meDlgErr" hidden></p>'
      +'<div class="me-act"><button type="button" class="hs-btn" id="meDlgNo">Hủy</button><button type="button" class="hs-btn pri" id="meDlgOk">Lưu</button></div>'
      +'<div class="me-del"><button type="button" class="dk-link" id="meDlgDel">Xóa hồ sơ game thủ</button></div></div>';
    (document.getElementById('hs')||document.body).appendChild(dlg);
    $('meDlgDel').addEventListener('click',function(){ dlg.hidden=true; delOpen(); });
    $('meDlgAvs').innerHTML=AVS.map(function(a){ return '<button type="button" data-a="'+a+'" aria-label="Ảnh '+a+'"><span class="me-av"></span></button>'; }).join('');
    $('meDlgAvs').querySelectorAll('button').forEach(function(b){ setAv(b.firstChild,b.dataset.a); b.addEventListener('click',function(){
      pickAv=b.dataset.a; markAv();
      /* chọn hình có sẵn thì bỏ ảnh tải lên, cho hình có sẵn hiện ra */
      if(ME&&ME.pic){ call('/avatar',{clear:1}).then(function(m){ draw(m); picUi(); frUi(); }).catch(function(e){ derr(e.message); }); }
    }); });
    $('meDlgCons').addEventListener('click',function(e){ var b=e.target.closest('button[data-c]'); if(!b) return; pickCons=pickCons===b.dataset.c?'':b.dataset.c; markCons(); });
    $('meDlgNo').addEventListener('click',function(){ dlg.hidden=true; });
    dlg.addEventListener('click',function(e){ if(e.target===dlg) dlg.hidden=true; });
    $('meDlgPicGo').addEventListener('click',function(){ $('meDlgFile').value=''; $('meDlgFile').click(); });
    $('meDlgFile').addEventListener('change',function(){
      var f=this.files&&this.files[0]; if(!f) return;
      var b=$('meDlgPicGo'); b.disabled=true; b.textContent='Đang tải ảnh...'; $('meDlgErr').hidden=true;
      picShrink(f).then(function(img){ return call('/avatar',{img:img}); }).then(function(m){ draw(m); picUi(); frUi(); toast('Đã đổi ảnh đại diện'); })
        .catch(function(e){ derr(e.message); }).then(function(){ b.disabled=false; picUi(); });
    });
    $('meDlgPicDel').addEventListener('click',function(){
      var b=$('meDlgPicDel'); b.disabled=true;
      call('/avatar',{clear:1}).then(function(m){ draw(m); picUi(); frUi(); }).catch(function(e){ derr(e.message); }).then(function(){ b.disabled=false; });
    });
    $('meDlgOk').addEventListener('click',function(){
      var ok=$('meDlgOk'); ok.disabled=true; $('meDlgErr').hidden=true;
      var cur=ME&&(ME.fr||''), want=pickFr;
      call('/save',{name:$('meDlgName').value,av:pickAv}).then(function(){ return call('/info',{bio:$('meDlgBio').value,cons:pickCons}); }).then(function(m){
        if(want&&want!==(cur||(m.frShow||'none'))) return call('/frame',{fr:want});
        return m;
      }).then(function(m){ draw(m); dlg.hidden=true; }).catch(function(e){ derr(e.message); }).then(function(){ ok.disabled=false; });
    });
  }
  $('meDlgName').value=ME?ME.name:''; $('meDlgBio').value=ME&&ME.bio||''; pickCons=ME&&ME.cons||''; markCons(); pickAv=ME?ME.av:'pad'; pickFr=''; markAv(); $('meDlgErr').hidden=true; picUi(); frUi(); dlg.hidden=false; setTimeout(function(){ $('meDlgName').focus(); },30);
}
function derr(t){ $('meDlgErr').textContent=t; $('meDlgErr').hidden=false; }
function markAv(){ $('meDlgAvs').querySelectorAll('button').forEach(function(b){ b.classList.toggle('on',b.dataset.a===pickAv&&!(ME&&ME.pic)); }); }
$('meEditBtn').addEventListener('click',editOpen);
$('meAv').addEventListener('click',editOpen);

/* ---------- xóa hồ sơ game thủ (17/12/2026, shop: "đợi làm nút đi") ----------
   Sửa hồ sơ > Xóa hồ sơ game thủ > hộp hỏi lại > máy chủ của shop xóa hồ sơ, xu, bạn bè, tin nhắn (/me/del) > app xóa
   phần đang nhớ trên máy và chuyển sang trạng thái "đã xóa" (OFF). Mã máy vẫn giữ: nó không phải hồ sơ, app cần nó để chạy. */
var delDlg=null;
function offUi(){ document.documentElement.classList.toggle('hs-meoff',OFF); }
function delOpen(){
  if(!delDlg){
    delDlg=document.createElement('div'); delDlg.className='me-dlg'; delDlg.id='meDelDlg'; delDlg.hidden=true;
    delDlg.innerHTML='<div class="me-box" role="alertdialog" aria-modal="true" aria-labelledby="meDelH" aria-describedby="meDelTx"><h3 id="meDelH">Xóa hồ sơ game thủ?</h3>'
      +'<p class="me-del-tx" id="meDelTx">Shop sẽ xóa hẳn khỏi máy chủ: tên, ảnh, lời giới thiệu, Hóng Xu và lịch sử xu, chuỗi điểm danh, giờ chơi, danh hiệu, mã mời, phiếu bầu, bạn bè và toàn bộ tin nhắn của bạn.</p>'
      +'<p class="me-del-tx" id="meDelCp" hidden></p>'
      +'<p class="me-del-tx"><b>Xóa rồi không lấy lại được.</b> Phần dịch phụ đề vẫn dùng bình thường, không cần hồ sơ.</p>'
      +'<p class="me-err" id="meDelErr" hidden></p>'
      +'<div class="me-act"><button type="button" class="hs-btn" id="meDelNo">Giữ hồ sơ</button><button type="button" class="hs-btn del" id="meDelOk">Xóa hồ sơ</button></div></div>';
    (document.getElementById('hs')||document.body).appendChild(delDlg);
    $('meDelNo').addEventListener('click',function(){ delDlg.hidden=true; });
    delDlg.addEventListener('click',function(e){ if(e.target===delDlg&&!$('meDelOk').disabled) delDlg.hidden=true; });
    $('meDelOk').addEventListener('click',function(){
      var ok=$('meDelOk'), no=$('meDelNo'); ok.disabled=no.disabled=true; ok.textContent='Đang xóa...'; $('meDelErr').hidden=true;
      call('/del',{sure:1}).then(function(){ delDlg.hidden=true; delDone(); })
        .catch(function(e){ $('meDelErr').textContent=e.message; $('meDelErr').hidden=false; })
        .then(function(){ ok.disabled=no.disabled=false; ok.textContent='Xóa hồ sơ'; });
    });
  }
  /* phiếu giảm giá đã đổi mà chưa dùng: vẫn dùng được ở shop, nhưng app không còn hiện mã.
     Bản iPhone không có phiếu: noSell() là "true" ở đó nên cả đoạn này được cắt khỏi trang iPhone (ios/store_page.py). */
  var cp=$('meDelCp'), left=[];
  if(!noSell()){
    left=((ME&&ME.cp&&ME.cp.mine)||[]).filter(function(x){ return !x.used&&x.until>Date.now(); });
    cp.textContent=left.length?'Bạn còn '+left.length+' phiếu giảm giá chưa dùng ('+left.map(function(x){ return x.code; }).join(', ')+'). Phiếu vẫn dùng được ở shop đến hết hạn, nhưng app sẽ không còn hiện mã: hãy chép lại trước khi xóa.':'';
  }
  cp.hidden=!left.length;
  $('meDelErr').hidden=true; delDlg.hidden=false; setTimeout(function(){ $('meDelNo').focus(); },30);
}
function delDone(){
  OFF=true; A.save('meOff',1);
  ME=null; A.save('meCache',null); A.save('meFrState',null); A.save('meRefIn','');
  PT={min:0,g:{}}; A.save('mePlay',PT);
  try{ chatClose(); }catch(e){}
  frStop(); clearTimeout(FR.idle); FR.st=null; FR.pass=null; FR.chats={}; FR.seen={}; FR.more={}; FR.wait={}; FR.newReq={}; FR.off=false; FR.retry=0;
  try{ frDraw(); }catch(e){}
  document.querySelectorAll('.me-dlg').forEach(function(d){ d.hidden=true; });
  offUi(); toast('Đã xóa hồ sơ game thủ');
}
function meNew(b){
  var er=b.closest('.me-gone').querySelector('.me-err'); er.hidden=true; b.disabled=true; OFF=false;
  call('').then(function(m){ A.save('meOff',0); offUi(); msg(''); lastGet=Date.now(); draw(m); toast('Đã tạo hồ sơ mới'); if($('p-hoso').classList.contains('on')) rkLoad(); setTimeout(function(){ frGo('new'); },500); })
    .catch(function(e){ OFF=true; er.textContent='Chưa tạo được hồ sơ mới: '+e.message; er.hidden=false; })
    .then(function(){ b.disabled=false; });
}
document.addEventListener('click',function(e){ var b=e.target&&e.target.closest&&e.target.closest('[data-me-new]'); if(b) meNew(b); });
document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&delDlg&&!delDlg.hidden&&!$('meDelOk').disabled) delDlg.hidden=true; });
/* ---------- end of xóa hồ sơ game thủ ---------- */

/* ---- báo câu dịch sai (nút nhỏ trên khung phụ đề) ---- */
var bad=null;
function badOpen(){
  var q=window.hsBadLine, vi=(q?q.vi:$('hsVi').textContent||'').trim(), en=(q?q.en:$('hsEn').textContent||'').trim(); if(!vi) return;
  if(!bad){
    bad=document.createElement('div'); bad.className='me-dlg'; bad.id='meBadDlg'; bad.hidden=true;
    bad.innerHTML='<div class="me-box" role="dialog" aria-modal="true" aria-labelledby="meBadH"><h3 id="meBadH">Báo câu dịch sai</h3><div class="me-line"><small>Câu gốc</small><span id="meBadEn"></span></div><div class="me-line"><small>Hóng Sub đang dịch</small><span id="meBadVi"></span></div>'
      +'<label for="meBadFix">Câu đúng nên là (không bắt buộc)</label><textarea id="meBadFix" maxlength="600"></textarea><p class="me-err" id="meBadErr" hidden></p>'
      +'<div class="me-act"><button type="button" class="hs-btn" id="meBadNo">Hủy</button><button type="button" class="hs-btn pri" id="meBadOk">Gửi cho shop</button></div></div>';
    (document.getElementById('hs')||document.body).appendChild(bad);
    $('meBadNo').addEventListener('click',function(){ bad.hidden=true; });
    bad.addEventListener('click',function(e){ if(e.target===bad) bad.hidden=true; });
    $('meBadOk').addEventListener('click',function(){
      var ok=$('meBadOk'); ok.disabled=true; $('meBadErr').hidden=true;
      call('/bad',{en:bad.dataset.en,vi:bad.dataset.vi,fix:$('meBadFix').value,game:($('hsGame')&&$('hsGame').value||'').trim()}).then(function(r){
        bad.hidden=true; toast(r.dup?'Câu này bạn đã báo rồi':'Đã gửi. Shop xác nhận đúng thì bạn được +'+(r.xu||20)+' xu');
      }).catch(function(e){ $('meBadErr').textContent=e.message; $('meBadErr').hidden=false; }).then(function(){ ok.disabled=false; });
    });
  }
  bad.dataset.en=en; bad.dataset.vi=vi; $('meBadEn').textContent=en||'(không có)'; $('meBadVi').textContent=vi; $('meBadFix').value=''; $('meBadErr').hidden=true; bad.hidden=false;
}
document.addEventListener('keydown',function(e){ if(e.key==='Escape'){ if(dlg) dlg.hidden=true; if(bad) bad.hidden=true; } });
var bb=$('hsBadBtn');
if(bb){
  bb.addEventListener('click',badOpen);
  var badShow=function(){ var v=$('hsVi'); bb.hidden=!v||v.classList.contains('placeholder')||!(v.textContent||'').trim(); };
  new MutationObserver(badShow).observe($('hsVi'),{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['class']}); badShow();
}

/* ---- giờ chơi: đếm trên máy, gửi một lần khi dừng dịch (hoặc lần mở app sau) ---- */
var PT=A.load('mePlay',{min:0,g:{}}), sec=0, wasRun=false, sending=false;
if(!PT||typeof PT.min!=='number') PT={min:0,g:{}};
function flush(keep){
  if(OFF||sending||PT.min<1) return;
  var sent=PT; PT={min:0,g:{}}; A.save('mePlay',PT); sending=true;
  call('/play',{min:sent.min,games:sent.g},keep).then(function(m){ draw(m); }).catch(function(){
    PT.min+=sent.min; Object.keys(sent.g).forEach(function(k){ PT.g[k]=(PT.g[k]||0)+sent.g[k]; }); A.save('mePlay',PT);
  }).then(function(){ sending=false; });
}
setInterval(function(){
  if(OFF){ wasRun=false; sec=0; return; }
  if(S.running){ wasRun=true; sec+=15; if(sec>=60){ sec-=60; PT.min++; var g=($('hsGame')&&$('hsGame').value||'').trim().slice(0,80); if(g) PT.g[g]=(PT.g[g]||0)+1; A.save('mePlay',PT); } }
  else if(wasRun){ wasRun=false; sec=0; flush(); }
},15000);
window.addEventListener('pagehide',function(){ if(!S.running) flush(true); });

/* mở trang Hồ sơ thì tải lại (tối đa mỗi 20 giây) */
new MutationObserver(function(){ if(!$('p-hoso').classList.contains('on')) return; if(Date.now()-lastGet>20000) get(); rkLoad(); }).observe($('p-hoso'),{attributes:true,attributeFilter:['class']});
offUi();
if(ME&&!OFF) draw(ME);
setTimeout(function(){ get(); flush(); if($('p-hoso').classList.contains('on')) rkLoad(); },1500);
})();
