/* 31/12/2026 (shop: "iPhone chơi lâu có thể bị tắt ngang", "làm"): put at the end of the page only for the memory measurement in
   the simulator. A made-up film is played as if a PS5 sent it; SOAK says which parts run: "du" everything (picture, sound,
   reading, translating, reading aloud), "hinh" the picture alone, "tieng" picture and sound, "doc" picture, reading and translating, "moi" the page renews itself in the middle of the game, twice, and is
   ended once as iOS does it (the script kills its process): the same console must go on each time */
(function(){
  var M=window.SOAK||{}, T0=Date.now(), errs=0; window.addEventListener('error',function(){ errs++; });
  function say(o){ try{ fetch('http://127.0.0.1:9797/?'+encodeURIComponent(JSON.stringify(o)),{mode:'no-cors'}).catch(function(){}); }catch(e){} }
  setTimeout(function(){
    var V=window.hsPsApi, A=window.hsApi; if(!V||!A){ say({err:'khong co hsPsApi'}); return; }
    var L0=(A.logs()||[]).join(' | '), took=!!(V.PS.host&&V.PS.frames>0), pageNo=1+(+localStorage.getItem('soakPage')||0); localStorage.setItem('soakPage',pageNo);
    say({trang:pageNo,nhantiep:took,khung:V.PS.frames,chay:!!A.S.running,tatngang:/TẮT NGANG/.test(L0),tieng:V.PS.actx?V.PS.actx.state:'',mo:/nhận tiếp máy[^|]*/.exec(L0)});
    if(M.mode==='moi'&&pageNo<3) setTimeout(function(){ var b=hsFreshT.b; A.S.t0=Date.now()-80*60000; b.touch=b.pad=b.at=0; setInterval(function(){ say({cho:hsFreshT.why()}); },5000); },40000);
    if(!took){ A.save('regionSet',true); A.S.region={x:.12,y:.72,w:.76,h:.2};
    V.PS.host={id:'X',name:'SOAK',addr:'127.0.0.1',ps5:true}; V.PS.last=V.PS.host; V.view(); V.dps.raw.send('hold 30000');
    V.dps.raw.send('feed '+M.film+' 30 100000 '+(M.mode==='hinh'||M.mode==='doc'?0:M.mode==='am'?10:1)); }
    /* "am": ten times as much sound, one way of playing it after the other, four minutes each */
    if(M.mode==='am'){ var AV=[['cu: moi goi mot loa, bo giai cua may',{ring:0,wasm:0,old:1}],['moi goi mot loa, nga ra khi xong',{ring:0,wasm:0}],['mot bo phat, bo giai cua may',{ring:1,wasm:0}],['mot bo phat, bo giai cua trang',{ring:1,wasm:1}],['cu: moi goi mot loa, bo giai cua trang',{ring:0,wasm:1,old:1}]], ai=0;
      var nx=function(){ var v=AV[ai++]; if(!v){ say({buoc:'het'}); return; } window.HS_AV=v[1]; window.hsPsT.ah(V.PS.lastAh||{channels:2,rate:48000,frame_size:480}); say({buoc:v[0],am:V.PS.aOut}); setTimeout(nx,240000); }; setTimeout(nx,15000); }
    var on=M.mode==='du'||M.mode==='doc'||M.mode==='moi'; if(M.mode==='du') try{ A.setSpeak(true); }catch(e){}
    if(M.mode!=='moi') setInterval(function(){ if(!!A.S.running!==on) try{ on?A.start():A.stop(); }catch(e){ say({err:String(e)}); } },4000);   /* the new look starts translating by itself */
    setInterval(function(){ say({nhatky:(A.logs()||[]).slice(-5).map(function(l){ return String(l).slice(0,130); })}); },150000); setTimeout(function(){ say({nhatky:(A.logs()||[]).slice(-14).map(function(l){ return String(l).slice(0,130); })}); },25000);
    setInterval(function(){ var S=A.S, P=V.PS;
      say({s:Math.round((Date.now()-T0)/1000),khung:P.frames,goi:P.pk,cho:P.dec?P.dec.decodeQueueSize:-1,chay:!!S.running,cau:document.getElementById('hsVi').textContent.slice(0,40),log:(A.logs()||[]).length,
        nut:document.getElementsByTagName('*').length,fs:S.fs&&S.fs.cache?S.fs.cache.size:0,hist:(S.hist||[]).length,am:P.aOut||0,ctx:P.actx?P.actx.state:'',loi:errs}); },M.mode==='moi'?5000:30000);
  },7000);
})();
