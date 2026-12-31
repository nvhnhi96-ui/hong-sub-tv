/* 31/12/2026 (shop: the new look for the customers' iPhone app and Android): what phone/ui/app.js may ask of the engine, by
   name. Put inside the engine's own block by ios/khach.py (iPhone) and phone/newui.py (Android) */
var PSL={};
window.hsN={PS:PS,vp:function(){ return VP; },dps:function(){ return DPS; },phone:!!PH,ios:!!IOS,
  where:function(v){ if(v){ var w=$('hsSpeakWhere'); if(w&&w.value!==v){ w.value=v; w.dispatchEvent(new Event('change',{bubbles:true})); } } return speakWhere(); },
  tvVol:function(v){ if(v) save('tvVol',v); return tvVol(); },
  tvHear:function(){ tvSend({vi:'Hóng Sub đọc phụ đề trên TV.',who:'Hóng Sub',speak:true}).catch(function(){}); },
  autoRun:function(){ return psAutoRun(); },running:function(){ return PSST.running; },find:function(ip){ return psFind(ip); },login:function(){ return psLogin(); },logout:function(){ return DPS.logout().then(psRefresh); },
  refresh:function(){ return psRefresh(); },pairFail:function(h,r){ psPairFail(h,r); },remoteUi:function(){ try{ psRemoteUi(); }catch(e){ log('chơi khác mạng: '+e); } },
  tvIp:function(){ return tvIp(); },tvCode:function(){ return tvCode(); },tvUse:function(ip){ tvUse(ip); },tvOn:function(){ return S.tvOk===true||Date.now()-Math.max(S.tvSeen||0,S.tvLanSeen||0)<60000; },tvBye:function(){ zTvClearAll(); tvSend({vi:''}).catch(function(){}); },
  mute:function(on){ gameMuteSet(!!on); },
  safe:function(){ var e=document.createElement('i'), z; e.style.cssText='position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'; document.body.appendChild(e); z=getComputedStyle(e); z={t:parseFloat(z.paddingTop)||0,r:parseFloat(z.paddingRight)||0,b:parseFloat(z.paddingBottom)||0,l:parseFloat(z.paddingLeft)||0}; e.remove(); return z; },
  showRegion:function(){ if(S.stream) showRegion(); },zSave:zSave,zPush:function(){ zPush(); },zDelete:function(z){ zDelete(z); },
  zAdd:function(){ var n=S.zones.length; if(n>=ZMAX||!S.stream) return null; var used=S.zones.map(function(z){ return z.kind; }), kind=['quest','map','item','menu'].filter(function(k){ return used.indexOf(k)<0; })[0]||'other';
    var z={id:'z'+Date.now().toString(36),name:'',kind:kind,x:.06+(n%4)*.05,y:.08+(n%4)*.09,w:.34,h:.16,on:true,mode:'auto',size:'m',show:'float',hold:0,tv:true}; S.zones.push(z); zSave(); zShow(); zPush(); return z; },
  noStream:function(){ if(S.demo) S.demo=null; if(S.stream){ S.stream=null; video.srcObject=null; reg.hidden=true; $('hsEmpty').hidden=false; steps(); } },
  /* the library: the games, their covers (the same pictures as before), kinds, the most played */
  games:function(){ return gfList(); },colors:function(e){ return gfColors(e); },cover:function(e){ return gfArt(e); },kind:function(e){ return gfGenre(e); },kinds:function(){ return GF_GEN.map(function(g){ return [g[0],g[1]]; }); },
  hot:function(L){ try{ gfHotLoad(); return gfHotRank(L).map(function(x){ return x.e.n; }); }catch(e){ return []; } },artReady:function(){ return !!S.psArt; },word:function(e){ return (e.f&&e.f.m)||gfMono(e.n); },
  official:function(n){ var f=fullGameOf(n); return f?f.n:(officialName(n)||n); },
  pick:function(n){ tmPickGame(n); },subStyle:function(){ return subStyleNow(); },styleSet:function(k){ subStyleSet(k); subStyleUi(); },
  /* 31/12/2026 (shop: "ô tìm kiếm ở kho game nó k còn danh sách của playstation"): the PlayStation Store's own list of PS4 / PS5
     games, the one the old search box used: read once, when something is typed. null: still being read */
  store:function(q,cb){ if(!PSL.a){ if(PSL.st!=='load'&&Date.now()-(PSL.at||0)>15000){ PSL.st='load'; PSL.at=Date.now();
      psGamesFetch().then(function(r){ return r.ok?r.json():null; }).then(function(d){ if(!d||!d.games||!d.games.length) throw new Error('ps-games'); var seen={}, a=[];
        d.games.forEach(function(g){ var k=akaKey(g[0]); if(!k||seen[k]) return; seen[k]=1; var w=gfNorm(g[0]).split(' ').filter(Boolean); a.push({n:g[0],p:g[1]||0,k:k,w:w,i:w.map(function(x){ return /^\d+$/.test(x)?x:x[0]; }).join('')}); }); PSL.a=a; PSL.st='ok'; cb(); }).catch(function(){ PSL.st='fail'; cb(); }); }
      return PSL.st==='load'?null:[]; }
    var k=akaKey(q), qw=gfNorm(q).split(' ').filter(Boolean); if(!k) return [];
    function sc(e){ if(e.k===k) return 1000; if(e.k.indexOf(k)===0) return 900-e.k.length; if(k.length>=2&&e.i.indexOf(k)===0) return 800-e.k.length;
      if(qw.every(function(x){ return e.w.some(function(w){ return w.indexOf(x)===0; }); })) return 700-e.k.length; return k.length>=4&&e.k.indexOf(k)>=0?500-e.k.length:0; }
    return PSL.a.map(function(e){ return [sc(e),e]; }).filter(function(x){ return x[0]>0; }).sort(function(x,y){ return y[0]-x[0]; }).slice(0,120).map(function(x){ return x[1]; }); },
  gKeys:function(){ return gKeys(); },qKeys:function(){ return groqKeys(); },oKeys:function(){ return orKeys(); },sample:function(){ sample(); },
  cast:function(){ return S.cast[castKey()]||{}; },sex:function(k,g){ var c=S.cast[castKey()]; if(!c||!c[k]) return; c[k].g=g; c[k].auto=false; c[k].av=''; castVoice(c,k); save('cast',S.cast); stopSpeak(); devSpeak('Xin chào, tôi là '+c[k].n+'.','auto',g,c[k].n); }};
/* 31/12/2026: the phones never asked whether the TV is there (tvListen runs on the computer only): a TV LG / Samsung connected
   straight over the home network was still called "chưa mở Hóng Sub" unless the internet way also worked. Asked of the app
   itself (nothing leaves the phone); an Android TV is asked only while the TV page is open */
(function run(){
  try{ var c=tvCode(), ip=tvIp();
    if(lanTv()&&DPS&&DPS.lan&&DPS.lan.seen&&c.length>=4) DPS.lan.seen(c).then(function(at){ if(at&&c===tvCode()&&at>(S.tvLanSeen||0)){ S.tvLanSeen=at; tvState(); } }).catch(function(){});
    else if(S.tvType==='android'&&ip&&TVD()&&window.hsN1&&window.hsN1.cur()==='tv') TVD().ping(ip).then(function(r){ if(ip!==tvIp()) return; if(r&&r.ok&&r.app==='hongsubtv'){ S.tvName=r.name||S.tvName; S.tvVer=String(r.ver||'old'); tvLan(true); } else tvLan(false); }).catch(function(){});
  }catch(e){} setTimeout(run,4000); })();
