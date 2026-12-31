/* 31/12/2026 (shop: "iPhone chơi lâu có thể bị tắt ngang", "làm"): put at the end of the page only for the memory measurement in
   the simulator. A made-up film is played as if a PS5 sent it; SOAK says which parts run: "du" everything (picture, sound,
   reading, translating, reading aloud), "hinh" the picture alone, "tieng" picture and sound, "doc" picture, reading and translating */
(function(){
  var M=window.SOAK||{}, T0=Date.now(), errs=0; window.addEventListener('error',function(){ errs++; });
  function say(o){ try{ fetch('http://127.0.0.1:9797/?'+encodeURIComponent(JSON.stringify(o)),{mode:'no-cors'}).catch(function(){}); }catch(e){} }
  setTimeout(function(){
    var V=window.hsPsApi, A=window.hsApi; if(!V||!A){ say({err:'khong co hsPsApi'}); return; }
    A.save('regionSet',true); A.S.region={x:.12,y:.72,w:.76,h:.2};
    V.PS.host={id:'X',name:'SOAK',addr:'127.0.0.1',ps5:true}; V.PS.last=V.PS.host; V.view();
    V.dps.raw.send('feed '+M.film+' 30 100000 '+(M.mode==='hinh'||M.mode==='doc'?0:1));
    var on=M.mode==='du'||M.mode==='doc'; if(M.mode==='du') try{ A.setSpeak(true); }catch(e){}
    setInterval(function(){ if(!!A.S.running!==on) try{ on?A.start():A.stop(); }catch(e){ say({err:String(e)}); } },4000);   /* the new look starts translating by itself */
    setInterval(function(){ say({nhatky:(A.logs()||[]).slice(-5).map(function(l){ return String(l).slice(0,130); })}); },150000); setTimeout(function(){ say({nhatky:(A.logs()||[]).slice(-14).map(function(l){ return String(l).slice(0,130); })}); },25000);
    setInterval(function(){ var S=A.S, P=V.PS;
      say({s:Math.round((Date.now()-T0)/1000),khung:P.frames,goi:P.pk,cho:P.dec?P.dec.decodeQueueSize:-1,chay:!!S.running,cau:document.getElementById('hsVi').textContent.slice(0,40),log:(A.logs()||[]).length,
        nut:document.getElementsByTagName('*').length,fs:S.fs&&S.fs.cache?S.fs.cache.size:0,hist:(S.hist||[]).length,am:P.aOut||0,ctx:P.actx?P.actx.state:'',loi:errs}); },30000);
  },7000);
})();
