/* bản 1: the pages about what leaves the iPhone (the shop's approved designs XinPhep, TaiGoi, RiengTu, NguonMo): the
   question on the first opening, Apple's language files, the privacy policy, open source; and Cài đặt › Dữ liệu gửi đi. */
(function(){
  'use strict';
  var G=window.hsGate, A=window.hsApi; if(!G||!A) return;
  var VER=String((window.HSIOS&&HSIOS.ver)||'').split(' ')[0]||'';
  var css=document.createElement('style');
  css.textContent='.b1{position:fixed;inset:0;z-index:2147482000;background:#0C0D10;color:#F4F1EA;overflow:auto;-webkit-overflow-scrolling:touch;font-family:"Be Vietnam Pro",system-ui,sans-serif}'
    +'.b1 .in{box-sizing:border-box;width:100%;max-width:480px;min-height:100%;margin:0 auto;padding:22px 16px 28px;display:flex;flex-direction:column}'
    +'.b1 h1{margin:8px 4px 0;font-size:26px;line-height:1.3;font-weight:700}.b1 .lead{margin:10px 4px 0;font-size:14px;line-height:1.5;color:#B9BDC7}'
    +'.b1 .logo{font:700 26px/1.3 "Chakra Petch",sans-serif;padding:0 4px}.b1 .logo span{color:#FFC400}'
    +'.b1 .ask{position:relative;align-self:flex-start;margin-top:12px;padding:13px 20px;border-radius:24px;background:#F4F1EA;color:#111;font-size:20px;line-height:1.35;font-weight:600}'
    +'.b1 .ask:after{content:"";position:absolute;left:22px;bottom:-15px;border:13px solid transparent;border-bottom-width:0;border-top:16px solid #F4F1EA}'
    +'.b1 .ans{margin-top:28px;border-radius:40px;background:#FFC400;color:#111;padding:26px 24px 22px}.b1 .ans b{display:block;font:700 40px/1.12 "Chakra Petch",sans-serif}.b1 .ans span{display:block;margin-top:4px;font-size:15px;line-height:1.45;font-weight:600}'
    +'.b1 .bx{margin-top:20px;border-radius:20px;background:#1D2027;overflow:hidden}.b1 .r{padding:10px 18px}.b1 .r small{display:block;font-size:14px;line-height:1.4;color:#B9BDC7}.b1 .r b{display:block;margin-top:2px;font-size:15px;line-height:1.45;font-weight:600}'
    +'.b1 .g{margin:20px 4px -12px;font-size:14px;font-weight:600;color:#B9BDC7}.b1 .p{padding:14px 18px;border-bottom:1px solid #30343D}.b1 .p:last-child{border-bottom:0}.b1 .p b{display:block;font-size:16px;line-height:1.4;font-weight:600}.b1 .p span{display:block;margin-top:4px;font-size:15px;line-height:1.55;color:#D5D8DF}'
    +'.b1 .no{margin-top:14px;padding:0 4px;font-size:14px;line-height:1.5;color:#D5D8DF}.b1 .sp{flex:1;min-height:18px}'
    +'.b1 .two{position:sticky;bottom:0;background:#0C0D10;padding:8px 0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.b1 .bt{display:flex;align-items:center;justify-content:center;width:100%;min-height:58px;border:0;border-radius:20px;background:#F4F1EA;color:#111;font:700 17px "Be Vietnam Pro",system-ui,sans-serif;cursor:pointer}.b1 .bt.y{background:#FFC400}.b1 .bt:disabled{opacity:.5}'
    +'.b1 .ln{align-self:center;min-height:44px;margin-top:6px;border:0;background:none;color:#F4F1EA;font:600 14px "Be Vietnam Pro",system-ui,sans-serif;text-decoration:underline;cursor:pointer}'
    +'.b1 .bk{align-self:flex-start;min-height:44px;border:0;background:none;color:#F4F1EA;font:600 15px "Be Vietnam Pro",system-ui,sans-serif;padding:0 12px 0 2px;cursor:pointer}'
    +'.b1 .go{display:flex;align-items:center;justify-content:space-between;gap:12px;box-sizing:border-box;width:100%;min-height:50px;padding:10px 18px;border:0;border-bottom:1px solid #30343D;background:none;color:#F4F1EA;font:600 16px "Be Vietnam Pro",system-ui,sans-serif;text-align:left;cursor:pointer}.b1 .go:last-child{border-bottom:0}.b1 .go small{font-size:14px;font-weight:400;color:#B9BDC7;text-align:right}'
    +'.b1 button:focus-visible{outline:3px solid #3D8BFF;outline-offset:2px}';
  document.head.appendChild(css);
  function page(id,html,wire){
    var old=document.getElementById(id); if(old) old.remove();
    var d=document.createElement('div'); d.className='b1'; d.id=id; d.setAttribute('role','dialog'); d.setAttribute('aria-modal','true'); d.innerHTML='<div class="in">'+html+'</div>';
    document.body.appendChild(d); d.close=function(){ d.remove(); };
    d.addEventListener('click',function(e){ var b=e.target.closest('[data-do]'); if(!b) return; var k=b.dataset.do;
      if(k==='back') d.close(); else if(k==='rt') privacy(); else if(k==='nm') sources(); else if(k==='gui') consent(true); else if(k==='pack') pack(); else if(b.dataset.url) window.open(b.dataset.url,'_blank','noopener'); else if(wire) wire(k,b,d); });
    return d; }
  function rows(a){ return '<div class="bx">'+a.map(function(x){ return '<div class="p"><b>'+x[0]+'</b><span>'+x[1]+'</span></div>'; }).join('')+'</div>'; }
  function grp(t,a){ return '<div class="g">'+t+'</div>'+rows(a); }
  var BACK='<button class="bk" type="button" data-do="back">‹ Quay lại</button>';

  /* ---- the question ---- */
  function consent(again,then){
    var l=function(a,b){ return '<div class="r"><small>'+a+'</small><b>'+b+'</b></div>'; };
    page('b1Gui',(again?BACK:'')+'<div class="logo">Hóng <span>Sub</span></div><div class="ask">App gửi đi những gì?</div>'
      +'<div class="ans"><b>Chỉ có chữ thôi</b><span>Không gửi hình, tiếng hay mật khẩu</span></div>'
      +'<div class="bx" style="padding:6px 0">'
      +l('Gửi gì','Câu phụ đề tiếng Anh, câu đã dịch, tên nhân vật, tên game, kèm một mã ngẫu nhiên của app')
      +l('Gửi cho ai, để làm gì','Máy chủ Hóng Sub (của Hóng Game Store), để tìm và lưu câu dịch dùng chung, và chuyển phụ đề lên TV')
      +l('Google Gemini và Groq','Chỉ khi bạn tự nhập mã, app sẽ hỏi riêng')
      +l('Thống kê và báo lỗi tự động','Không kèm tên, để shop sửa app')+'</div>'
      +'<div class="no">Bấm Không gửi thì không mục nào ở trên được gửi, app vẫn dịch ngay trên iPhone. Đổi ý trong Cài đặt › Hỗ trợ.</div>'
      +(again?'<div class="no"><b>Đang chọn: '+(G.srv()?'Đồng ý gửi':'Không gửi')+'</b></div>':'')
      +'<div class="sp"></div><div class="two"><button class="bt" type="button" data-do="no">Không gửi</button><button class="bt" type="button" data-do="yes">Đồng ý gửi</button></div>'
      +'<button class="ln" type="button" data-do="rt">Chính sách riêng tư</button>',function(k,b,d){
        if(k!=='yes'&&k!=='no') return;
        if(k==='yes') G.set({srv:true}); else G.set({srv:false,ai:false});
        A.log('dữ liệu gửi đi: '+(k==='yes'?'đồng ý':'không gửi')); d.close(); sync(); if(then) then(); });
  }
  /* ---- Google and Groq: their own yes ---- */
  function aiAsk(done){
    page('b1Ai','<div class="ask">Cho gửi chữ tới Google và Groq?</div><div class="ans"><b>Chỉ câu phụ đề</b><span>Để dịch hay hơn bằng mã của bạn</span></div>'
      +rows([['Gửi gì','Câu phụ đề cần dịch, tên game, tên nhân vật và ghi chú xưng hô bạn viết. Không gửi hình.'],
             ['Gửi cho ai','Google (mã Gemini) và Groq (mã Groq), thẳng từ iPhone này. Hai bên xử lý theo chính sách của họ.'],
             ['Không cho cũng được','App vẫn dịch bằng bộ dịch của iPhone, mã được giữ nhưng không dùng.']])
      +'<div class="sp"></div><div class="two"><button class="bt" type="button" data-do="no">Không cho</button><button class="bt" type="button" data-do="yes">Cho gửi</button></div><button class="ln" type="button" data-do="rt">Chính sách riêng tư</button>',
      function(k,b,d){ if(k!=='yes'&&k!=='no') return; G.set({ai:k==='yes'}); A.log('gửi chữ tới Google, Groq: '+(k==='yes'?'cho':'không')); d.close(); sync(); if(done) done(k==='yes'); });
  }
  window.hsAiAsk=aiAsk;
  /* ---- Apple's language files ---- */
  function pack(then){
    var d=page('b1Goi',BACK+'<h1>Tải gói dịch tiếng Việt</h1><div class="ask">iPhone biết tiếng Việt chưa?</div><div class="ans"><b id="b1GoiT">Đang xem...</b><span id="b1GoiS">&nbsp;</span></div>'
      +rows([['Tiếng Anh sang tiếng Việt','Gói dịch của Apple, miễn phí. iPhone tự dịch, chữ không gửi đi đâu.'],['Vì sao cần tải','Câu chưa có trong kho thì iPhone tự dịch bằng gói này. Cần iOS 18 trở lên, máy cũ hơn thì dùng mã Gemini hoặc Groq.']])
      +'<div class="sp"></div><button class="bt y" type="button" data-do="get" id="b1GoiB">Tải về</button><button class="ln" type="button" data-do="later">Để sau</button>',
      function(k,b,d){
        if(k==='later'||b.dataset.ok){ d.close(); if(then) then(); return; }
        if(k==='get'){ b.disabled=true; b.textContent='Đang chờ iPhone tải...'; window.hsAppleTr.get().catch(function(e){ A.log('gói dịch của Apple: '+e.message); }).then(show); } });
    function show(){ return window.hsAppleTr.state().then(function(s){ var T=document.getElementById('b1GoiT'); if(!T) return s; var S=document.getElementById('b1GoiS'), B=document.getElementById('b1GoiB');
      T.textContent=s==='installed'?'Sẵn sàng':s==='supported'?'Chưa có':'Chưa dùng được';
      S.textContent=s==='installed'?'iPhone đã có gói tiếng Việt':s==='supported'?'Tải một lần, dùng không cần mạng':s==='old'?'Cần iPhone chạy iOS 18 trở lên':'iPhone này chưa có bộ dịch tiếng Việt';
      B.disabled=false; var ok=s!=='supported'; if(ok) B.dataset.ok=1; B.textContent=ok?'Tiếp tục':'Tải về'; return s; }); }
    show(); return d; }
  /* ---- the privacy policy, inside the app ---- */
  function privacy(){
    page('b1Rt',BACK+'<h1>Chính sách riêng tư</h1><p class="lead">Không cần tạo tài khoản Hóng Sub. Không quảng cáo, không theo dõi bạn, không bán dữ liệu.</p>'
      +grp('Gửi đi khi bạn đồng ý',[
        ['Máy chủ Hóng Sub','Câu phụ đề tiếng Anh, câu đã dịch, tên nhân vật và tên game, để tìm và lưu câu dịch dùng chung. Kèm một mã ngẫu nhiên do app tự tạo, không phải số máy hay tài khoản của bạn.'],
        ['Chuyển phụ đề lên TV','Khi iPhone và TV không nối thẳng được, chữ phụ đề đi qua máy chủ Hóng Sub tới TV của bạn và không được lưu lại.'],
        ['Google Gemini, Groq','Câu phụ đề cần dịch, tên nhân vật và ghi chú của bạn, không kèm hình. Chỉ khi bạn tự nhập mã và bật cho phép. Hai bên này xử lý theo chính sách của họ.'],
        ['Thống kê ẩn danh','Mỗi ngày một lần: loại máy, phiên bản app, mã ngẫu nhiên và đã nối máy tới bước nào. Không kèm tên bạn hay câu thoại.'],
        ['Báo lỗi tự động','Khi không nối được máy hoặc app TV bị lỗi: đời máy, phiên bản, mã lỗi và hoạt động gần nhất của app, có thể gồm vài câu phụ đề vừa đọc. Không kèm hình.']])
      +grp('Chỉ gửi khi bạn bấm',[
        ['Gửi lỗi cho shop','Đời máy, phiên bản, cài đặt, hoạt động gần nhất của app, và một ảnh nhỏ hình game nếu bạn cho kèm. Mã Gemini, Groq được che.'],
        ['Cài app lên TV Samsung','Bạn đăng nhập tài khoản Samsung trên trang của Samsung để xin chứng chỉ cho TV. Hóng Sub không thấy mật khẩu.']])
      +grp('Không rời khỏi iPhone',[
        ['Hình và tiếng của game','App đọc chữ ngay trên iPhone, không lưu.'],
        ['Tài khoản PlayStation Network','Bạn đăng nhập trên trang của Sony. App chỉ giữ mã kết nối trên iPhone, không đọc và không lưu mật khẩu.'],
        ['Cài đặt và mã bạn nhập','Chỉ lưu trên iPhone này. Xóa app là xóa hết.']])
      +grp('App tải về',[['Danh sách game, từ điển, bản cài app TV','App tải các tệp dùng chung từ GitHub, jsDelivr và máy chủ Hóng Sub. Như mọi trang web, các máy chủ này thấy địa chỉ mạng của bạn. App không gửi kèm gì về bạn.']])
      +'<div class="g">Quyền của bạn</div><div class="bx"><button class="go" type="button" data-do="gui">Đổi ý về dữ liệu gửi đi<small>'+(G.srv()?'Đồng ý gửi':'Không gửi')+'</small></button><button class="go" type="button" data-do="u" data-url="https://t.me/honggamesub">Hỏi hoặc nhờ xóa dữ liệu<small>Telegram</small></button></div>'
      +'<p class="lead">Không dành riêng cho trẻ em dưới 13 tuổi và không cố ý thu thập dữ liệu của trẻ em.</p><p class="lead">Cập nhật 29/12/2026. Hóng Game Store, 754 Hùng Vương, P. Ngã Bảy, TP Cần Thơ. Điện thoại 0949.099.992.</p>');
  }
  /* ---- open source ---- */
  function sources(){
    page('b1Nm',BACK+'<h1>Nguồn mở và bản quyền</h1><div class="g">Nguồn mở</div><div class="bx"><div class="p"><b>chiaki-ng</b><span>Phần kết nối với máy chơi game. Giấy phép AGPL-3.0.</span></div>'
      +'<button class="go" type="button" data-do="u" data-url="https://github.com/nvhnhi96-ui/hong-sub-tv">Xem mã nguồn Hóng Sub<small>GitHub</small></button>'
      +'<div class="p"><b>Mbed TLS, nanopb, Jerasure, GF-Complete</b><span>Mã hóa và truyền hình, đi cùng chiaki-ng. Giấy phép Apache-2.0, zlib và BSD.</span></div>'
      +'<div class="p"><b>wasm-audio-decoders</b><span>Giải mã tiếng của game. Giấy phép MIT.</span></div>'
      +'<div class="p"><b>Kiểu chữ</b><span>Các kiểu chữ từ Google Fonts, dùng theo giấy phép mở của từng kiểu.</span></div></div>'
      +grp('Bản quyền',[['Hóng Sub là app độc lập','Không thuộc Sony, Google, Groq hay Apple. Tên game, tên máy và thương hiệu thuộc về chủ của chúng.'],['Phiên bản '+VER,'Hóng Game Store, Cần Thơ, Việt Nam.']]));
  }
  window.hsB1={consent:consent,privacy:privacy,sources:sources,pack:pack,ai:aiAsk};

  /* ---- where they are opened from: Hỗ trợ, and the switch on the page of the keys ---- */
  function $(i){ return document.getElementById(i); }
  (function(){
    var k=document.querySelector('#p-khac .dk-cols>div:last-child'); if(!k) return;
    var c=document.createElement('div'); c.className='dk-card'; c.innerHTML='<h2>Dữ liệu và quyền riêng tư</h2><p class="hs-note" id="b1Now"></p><div class="hs-row" style="margin-top:8px"><button class="hs-btn" type="button" data-b1="consent">Dữ liệu gửi đi</button><button class="hs-btn" type="button" data-b1="privacy">Chính sách riêng tư</button><button class="hs-btn" type="button" data-b1="pack">Gói dịch tiếng Việt</button><button class="hs-btn" type="button" data-b1="sources">Nguồn mở và bản quyền</button></div>';
    k.insertBefore(c,k.firstChild);
    c.addEventListener('click',function(e){ var b=e.target.closest('[data-b1]'); if(b) window.hsB1[b.dataset.b1](b.dataset.b1==='consent'?true:undefined); });
  })();
  (function(){
    var s=$('dkAiSum'); if(!s) return; var c=document.createElement('div'); c.className='dk-card';
    c.innerHTML='<label class="hs-sw dk-sw">Cho gửi chữ tới Google và Groq <input type="checkbox" id="b1AiOn"></label><p class="hs-note">Chỉ gửi câu phụ đề để dịch. Tắt thì mã không được dùng, app dịch bằng bộ dịch của iPhone.</p>';
    s.parentNode.insertBefore(c,s.nextSibling);
    $('b1AiOn').addEventListener('change',function(){ if(this.checked) aiAsk(); else { G.set({ai:false}); A.log('gửi chữ tới Google, Groq: không'); sync(); } });
    ['hsKeys','hsGroq'].forEach(function(id){ var t=$(id); if(t) t.addEventListener('change',function(){ if(t.value.trim().length>20&&!G.ai()&&!$('b1Ai')) aiAsk(); }); });
    var ck=$('hsCheck'); if(ck) ck.addEventListener('click',function(e){ if(G.ai()) return; e.stopImmediatePropagation(); aiAsk(function(ok){ if(ok) ck.click(); }); },true);
  })();
  function sync(){ var n=$('b1Now'); if(n) n.textContent=G.srv()?'Đang chọn Đồng ý gửi: chữ phụ đề được gửi tới máy chủ Hóng Sub để tìm câu dịch có sẵn.':'Đang chọn Không gửi: app chỉ dịch ngay trên iPhone, không dùng kho câu dịch chung. TV chỉ nối được khi chung Wi-Fi nhà.'; var c=$('b1AiOn'); if(c) c.checked=G.ai(); }
  sync();
  if(!G.asked()) consent(false,function(){ window.hsAppleTr.state().then(function(s){ if(s==='supported') pack(); }); });
})();
