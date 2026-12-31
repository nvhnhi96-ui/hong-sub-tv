/* 31/12/2026 (shop: "iPhone chơi lâu có thể bị tắt ngang", "làm"): put at the end of the page only for the memory measurement in
   the simulator. A made-up film is played as if a PS5 sent it; SOAK says which parts run: "du" everything (picture, sound,
   reading, translating), "hinh" the picture alone, "tieng" picture and sound, "khongluong" the picture without the small copy
   that is read for subtitles */
(function(){
  var M=window.SOAK||{}, T0=Date.now(), errs=0; window.addEventListener('error',function(){ errs++; });
  if(M.mode==='khongluong'){ var cs=HTMLCanvasElement.prototype.captureStream; HTMLCanvasElement.prototype.captureStream=function(){ return cs.call(this,0); }; }
  function say(o){ try{ fetch('http://127.0.0.1:9797/?'+encodeURIComponent(JSON.stringify(o)),{mode:'no-cors'}).catch(function(){}); }catch(e){} }
  setTimeout(function(){
    var V=window.hsPsApi, A=window.hsApi; if(!V||!A){ say({err:'khong co hsPsApi'}); return; }
    A.save('regionSet',true); A.S.region={x:.12,y:.72,w:.76,h:.2};
    V.PS.host={id:'X',name:'SOAK',addr:'127.0.0.1',ps5:true}; V.PS.last=V.PS.host; V.view();
    V.dps.raw.send('feed '+M.film+' 30 100000 '+(M.mode==='hinh'||M.mode==='khongluong'?0:1));
    if(M.mode==='du') setTimeout(function(){ try{ A.start(); }catch(e){ say({err:String(e)}); } },5000);
    setInterval(function(){ var S=A.S, P=V.PS;
      say({s:Math.round((Date.now()-T0)/1000),khung:P.frames,goi:P.pk,cho:P.dec?P.dec.decodeQueueSize:-1,chay:!!S.running,cau:document.getElementById('hsVi').textContent.slice(0,40),log:(A.logs()||[]).length,
        nut:document.getElementsByTagName('*').length,fs:S.fs&&S.fs.cache?S.fs.cache.size:0,hist:(S.hist||[]).length,am:P.aOut||0,ctx:P.actx?P.actx.state:'',loi:errs}); },30000);
  },7000);
})();
