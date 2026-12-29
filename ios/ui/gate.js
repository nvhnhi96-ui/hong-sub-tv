/* What may leave this iPhone (bản 1, App Store guidelines 5.1.1 and 5.1.2). First script of the page: it stands in front of
   every way the page has to send something (fetch, XMLHttpRequest, sendBeacon, WebSocket; the app's own requests ask
   hsGate.may too). An address that is not on the list below is refused, so a new one cannot slip through unasked.
     srv  Hóng Sub's servers: the library, contributed lines, the TV relay, daily count, automatic reports -> "Đồng ý gửi"
     ai   Google Gemini, Groq -> their own switch, off until the person turns it on
     user a report the person sends by pressing the button (kind "user" / "shot")
     pub  public files that are only downloaded, the same for everyone
     lan  this iPhone itself and the home network */
(function(){
  'use strict';
  var K='hs_gate', st={srv:'',ai:0}, subs=[], socks=[];
  try{ var o=JSON.parse(localStorage.getItem(K)||'{}'); if(o.srv==='yes'||o.srv==='no') st.srv=o.srv; st.ai=o.ai?1:0; }catch(e){}
  function kind(u,method,body){
    var x; try{ x=new URL(String(u),location.href); }catch(e){ return 'no'; }
    if(/^(data|blob|about):$/.test(x.protocol)) return 'lan';
    var h=x.hostname.toLowerCase(), get=!method||/^(GET|HEAD)$/i.test(method), p=x.pathname;
    if(h==='127.0.0.1'||h==='localhost'||/^(10|192\.168|172\.(1[6-9]|2\d|3[01])|169\.254)\./.test(h)&&/^[\d.]+$/.test(h)) return 'lan';
    if(h==='generativelanguage.googleapis.com'||h==='api.groq.com') return 'ai';
    if(h==='hongsub-api.nvhnhi96.workers.dev'&&/^\/report$/.test(p)&&!get){
      var k=''; try{ k=JSON.parse(String(body)).kind; }catch(e){} return k==='user'||k==='shot'?'user':'srv'; }
    if(get&&(h==='hongsub-goi.nvhnhi96.workers.dev'||h==='hongsub-kho.nvhnhi96.workers.dev'&&/^\/wp\//.test(p)||h==='honggame.store'&&(/^\/wp-content\/uploads\/hgs-tm\//.test(p)||/^\/wp-json\/hgs-sub\/v1\/(hot|tm\/(games|aigames))$/.test(p)))) return 'pub';
    if(/^hongsub-[a-z]+\.nvhnhi96\.workers\.dev$/.test(h)||h==='honggame.store') return 'srv';
    if(/\/presets\/seq\//.test(p)) return 'srv';   /* one file for each game: asking for it tells which game is played */
    if(get&&(h==='raw.githubusercontent.com'||h==='cdn.jsdelivr.net'||h==='github.com'||h==='itunes.apple.com'||h==='fonts.googleapis.com'||h==='fonts.gstatic.com')) return 'pub';
    if(/(^|\.)(samsung|samsungqbe)\.com$/.test(h)) return 'pub';   /* the certificate for the person's own TV, asked when they press "Cài app lên TV" */
    return 'no';
  }
  function may(u,method,body){ var k=kind(u,method,body); return k==='lan'||k==='pub'||k==='user'||(k==='srv'&&st.srv==='yes')||(k==='ai'&&!!st.ai); }
  function err(u){ var e=new Error(kind(u)==='ai'?'Chưa bật "Cho gửi chữ tới Google và Groq"':'Đang để Không gửi'); e.gate=true; return e; }
  var G=window.hsGate={
    srv:function(){ return st.srv==='yes'; }, asked:function(){ return !!st.srv; }, ai:function(){ return !!st.ai; },
    may:may, kind:kind,
    set:function(o){
      if('srv' in o) st.srv=o.srv?'yes':'no'; if('ai' in o) st.ai=o.ai?1:0;
      try{ localStorage.setItem(K,JSON.stringify(st)); }catch(e){}
      if(st.srv!=='yes') socks.splice(0).forEach(function(w){ try{ w.close(); }catch(e){} });
      subs.forEach(function(f){ try{ f(st); }catch(e){} }); },
    on:function(f){ subs.push(f); }
  };
  var F=window.fetch;
  window.fetch=function(u,o){
    var url=u&&u.url||u, m=o&&o.method||u&&u.method, b=o&&o.body;
    if(!may(url,m,b)) return Promise.reject(err(url));
    if(kind(url)==='ai'&&typeof b==='string'&&/"(?:inlineData|inline_data|image_url)"/.test(b)) return Promise.reject(new Error('không gửi hình cho AI'));   /* only text goes to Google and Groq */
    return F.apply(window,arguments); };
  var XO=window.XMLHttpRequest.prototype.open, XS=window.XMLHttpRequest.prototype.send;
  window.XMLHttpRequest.prototype.open=function(m,u){ this._hsU=u; this._hsM=m; return XO.apply(this,arguments); };
  window.XMLHttpRequest.prototype.send=function(b){ if(!may(this._hsU,this._hsM,b)) throw err(this._hsU); return XS.apply(this,arguments); };
  if(navigator.sendBeacon){ var B=navigator.sendBeacon.bind(navigator); navigator.sendBeacon=function(u,d){ return may(u,'POST',d)?B(u,d):false; }; }
  var W=window.WebSocket;
  var WS=function(u,p){ if(!may(u,'POST')) throw err(u); var w=p===undefined?new W(u):new W(u,p); if(kind(u,'POST')==='srv') socks.push(w); return w; };
  WS.prototype=W.prototype; WS.CONNECTING=0; WS.OPEN=1; WS.CLOSING=2; WS.CLOSED=3; window.WebSocket=WS;
})();
