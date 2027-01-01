/* 31/12/2026: what only the Android app has in the new look: the plans (tab in the middle, shop: "gói víp để chính giữa"),
   the games kept for VIP, "Gợi ý", and sharing the screen of Sony's own app. Drawn with phone/ui/app.js's own pieces; the
   prices, the orders, the codes are the engine's (window.hsVP). Never put in the iPhone page */
(function(){
  'use strict';
  var V=window.hsVP; if(!V) return; var T=null, SEL='', $=function(i){ return document.getElementById(i); };
  var shop=V.shop(), sv=function(b,p){ return '<svg aria-hidden="true" width="'+b+'" height="'+b+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+p+'</svg>'; };
  window.N1ART.bulb=sv(24,'<path d="M9 18h6M10 21h4M8.500 14.500a6 6 0 1 1 7 0c-.6.5-1 1.200-1 2h-5c0-.8-.4-1.500-1-2z"/>');
  window.N1ART.share='<svg class="n1-shr" aria-hidden="true" viewBox="0 0 160 160"><circle cx="80" cy="80" r="80" fill="#F2B500"/><rect x="50" y="18" width="62" height="124" rx="14" fill="#111"/><rect x="58" y="32" width="46" height="92" rx="6" fill="#F4F1EA"/><path d="M81 52v44M64 80l17 18 17-18" fill="none" stroke="#111" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  window.hsPlan={badge:'<em>VIP</em>',asks:'.vip-ask,.vip-yay',tab:shop?['vip',window.N1ART.nStar,'Gói VIP']:null,
    locks:function(){ return shop&&!V.on(); },filters:[['free','Miễn phí'],['vip','VIP']],
    tag:function(n){ return !shop||V.on()?'':V.free(n)?'<em class="f">Miễn phí</em>':'<em class="v">VIP</em>'; },
    keep:function(f,n){ return f==='free'?V.free(n):f==='vip'?!V.free(n):true; },
    ask:function(n){ if(!shop||V.on()||V.free(n)) return false; T.sheet(T.esc(n),'<p class="n1-nt" style="margin-top:0;font-size:16px">Bản dịch sẵn của game này dành cho VIP. Chưa có VIP, app vẫn dịch ngay khi phụ đề hiện.</p><button class="n1-bt y" type="button" data-s="vip">Xem Gói VIP</button><button class="n1-bt d" type="button" data-s="play">Vẫn chơi game này</button>',function(k,b,c){ c(); if(k==='vip') T.go('vip'); else if(k==='play') T.pick(n); }); return true; },
    row:function(nv){ return shop?nv('vip','Gói VIP',V.on()?(V.vip().until?'Còn '+V.left()+' ngày':'Đang bật'):'Chưa có'):'<button class="n1-r" type="button" data-k="vpcode">'+T.lab('Nhập mã VIP')+'<span class="v">'+(V.on()?'Đang bật':'')+'</span></button>'; },
    tools:function(L){ var r=L.filter(function(x){ return x[0]!=='sets'&&x[0]!=='mute'; }), mu=L.filter(function(x){ return x[0]==='mute'; })[0]; r.push(['hint',T.ART.bulb,'Gợi ý']); if(mu) r.push(mu); return r; },
    voice:function(){ return V.voice(); },
    act:function(k){ if(k!=='hint') return false; if(!V.on()){ T.sheet('Gợi ý khi kẹt nhiệm vụ','<p class="n1-nt" style="margin-top:0;font-size:16px">App nhìn màn hình game rồi gợi ý bước tiếp theo. Có trong Gói VIP.</p>'+(shop?'<button class="n1-bt y" type="button" data-s="vip">Xem Gói VIP</button>':''),function(q,b,c){ c(); T.go('vip'); }); return true; }
      if(!T.S.running){ T.toast('Bấm Bắt đầu dịch trước đã.',false,3000); return true; } V.hint(); T.toast('Đang xem màn hình để gợi ý',false,4000); return true; },
    tv:function(){ if(!V.swLocked()) return ''; var s=V.sw(); return T.grp('','<button class="n1-r" type="button" data-k="vpsw">'+T.lab('Phụ đề lên TV cần Gói phần mềm',s?V.money(s.amount)+', '+s.per:'')+'<span class="v">Xem</span></button>'+(V.swTry()?'<button class="n1-r" type="button" data-k="vptrysw">'+T.lab('Dùng thử 1 ngày')+'<span class="v">Miễn phí</span></button>':'')); },
    init:function(t){ T=t; var D=t.DRAW, K=t.KEY;
      D.vip=function(o){
        if(!o._ok){ o._ok=1; o.innerHTML='<div id="nVpA"></div><div class="hs n1-eng" id="nVpP"></div>'; T.eng('hsVipBuy',$('nVpP')); V.load(); }
        var h=V.on()?have():V.order()?paying():offer(), a=$('nVpA'); if(a._h!==h){ a._h=h; a.innerHTML=h; } };
      K.vpsel=function(b){ SEL=b.dataset.v; T.draw('vip'); };
      K.vpbuy=function(){ var c=pickd(); if(!c){ V.load(); T.toast('Tạm thời chưa mua được, thử lại sau ít phút.',true); return; } V.buy(c.k,c.i); var n=0, iv=setInterval(function(){ if(++n>40||V.order()){ clearInterval(iv); T.draw('vip'); T.PG.vip.scrollTop=0; } },300); };
      K.vpmore=function(){ MORE=true; T.draw('vip'); T.PG.vip.scrollTop=0; }; K.vpless=function(){ MORE=false; T.draw('vip'); };
      K.vptry=function(){ V.tryVip(); setTimeout(function(){ T.draw('vip'); },2500); }; K.vptrysw=function(){ V.trySw(); T.toast('Đang bật dùng thử',false,2500); setTimeout(function(){ T.redraw(); },2500); };
      K.vptv=function(){ T.go('tv'); }; K.vpsw=function(){ SEL='s0'; MORE=true; T.go('vip'); }; K.vpback=function(){ $('hsVipPayBack').click(); T.draw('vip'); };
      K.vpcode=function(){ var v=V.vip(); T.sheet('Mã của bạn',(V.on()&&v.code?'<p class="n1-nt" style="margin-top:0">Mã đang dùng trên máy này. Ghi lại để dùng khi cài lại máy.</p><p class="n1-code">'+T.esc(v.code)+'</p>':'')+'<label class="n1-gt" for="nVc">Nhập mã</label><input class="n1-fd" id="nVc" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="HSV-XXXX-XXXX"><p class="n1-nt" id="nVcM" role="status">Mã Gói VIP bắt đầu bằng HSV, mã Gói phần mềm bắt đầu bằng HSP. Mỗi mã dùng trên một máy.</p><button class="n1-bt y" type="button" data-s="ok">Kích hoạt</button>',function(k,b,c){ if(k!=='ok') return; var x=$('nVc').value.trim(); if(x.length<8){ $('nVcM').textContent='Mã có dạng HSV-XXXX-XXXX.'; return; } $('hsVip').value=x; $('hsCodeMsg').className='hs-msg'; $('nVcM').textContent='Đang kiểm tra mã'; V.code(x);
          var n=0, iv=setInterval(function(){ var m=$('hsCodeMsg'), e=$('nVcM'); if(!e||++n>60){ clearInterval(iv); return; } if(/\b(ok|err)\b/.test(m.className)){ clearInterval(iv); if(/\bok\b/.test(m.className)){ c(); T.toast(m.textContent,false,5000); T.redraw(); } else { e.textContent=m.textContent; e.classList.add('err'); } } },300); }); };
      D.chiase=function(o){ o.innerHTML=T.top('')+'<div class="n1-ask">Đang chơi bằng app của Sony?</div>'+T.ans(T.ART.share,'Chia sẻ đi!','Để Hóng Sub đọc phụ đề trong app đó',{k:'share',wide:1})
        +'<div class="n1-bx">'+T.stepRow(1,'Chạm ô vàng, cho phép chia sẻ','Android hỏi thì chọn cả màn hình')+T.stepRow(2,'Mở app của Sony, vào game','Hóng Sub vẫn chạy phía sau')+T.stepRow(3,'Chạm nút H vàng trên game','Kéo khung trùm lên dòng phụ đề')+'</div>'+T.whRow()+'<div class="n1-sp"></div><p class="n1-nt">Hóng Sub chỉ đọc chữ trên màn hình để dịch, không quay video.</p>'; };
      K.share=function(){ T.share(); $('hsPick').click(); };
      setInterval(function(){ if(T.cur()==='vip') D.vip(T.PG.vip.firstChild); },1200); }};
  var MORE=false;
  function list(){ var L=[], C=V.combos(), s=V.sw(); V.plans().forEach(function(x){ L.push({key:'v'+x.i,k:'v',i:x.i,n:'Gói VIP',s:'Nghe và mở cả kho',a:x.amount,d:x.cau?x.cau.toLocaleString('vi-VN')+' câu':V.dur(x.days),p:x.perks}); });
    C.forEach(function(x){ L.push({key:'c'+x.i,k:'c',i:x.i,n:'Combo',s:'VIP và phụ đề trên TV',a:x.amount,d:V.dur(x.days),tag:x.was>x.amount?'Bớt '+V.money(x.was-x.amount):'Lợi nhất'}); });
    if(s&&!(s.on&&!s.trial&&s.per==='vĩnh viễn')) L.push({key:'s0',k:'s',i:0,n:'Gói phần mềm',s:'Đưa phụ đề Việt lên TV',a:s.amount,d:s.per}); return L; }
  function pickd(){ var L=list(); return L.filter(function(x){ return x.key===SEL; })[0]||L[0]; }
  function offer(more){ var L=list(), c=pickd(), up=V.on(), pk;
    if(!L.length) return '<div class="n1-ask">Muốn nghe tiếng Việt không?</div>'+T.ans('','Lên VIP thôi!','Đang lấy giá, đợi chút nhé',{busy:1})+codeLn();
    pk=c.k==='s'?['Phụ đề tiếng Việt hiện lên TV','Dùng với TV Android, LG và Samsung','Dịch trên điện thoại vẫn miễn phí']:(c.k==='c'?['Phụ đề tiếng Việt hiện lên TV']:[]).concat(['Thuyết minh, lồng tiếng câu thoại','Cả kho Việt hóa, không giới hạn game','Máy chủ của shop dịch, không cần mã AI','Gợi ý khi kẹt nhiệm vụ']);
    return (more?T.top(''):'')+'<div class="n1-ask">'+(up?'Mua thêm thời gian nhé?':'Muốn nghe tiếng Việt không?')+'</div>'+T.ans('',up?'Chọn gói':'Lên VIP thôi!',up?'Thời gian mua thêm được cộng dồn':'Có thuyết minh, lồng tiếng, cả kho game')
      +'<div class="n1-pl" role="radiogroup" aria-label="Chọn gói">'+L.map(function(x){ return '<button type="button" role="radio" data-k="vpsel" data-v="'+x.key+'" aria-checked="'+(x.key===c.key)+'"><span class="n1-rd"></span><span class="l"><b>'+x.n+(x.tag?' <em>'+T.esc(x.tag)+'</em>':'')+'</b><small>'+x.s+'</small></span><span class="p"><b>'+V.money(x.a)+'</b><small>'+T.esc(x.d)+'</small></span></button>'; }).join('')+'</div>'
      +'<ul class="n1-tc">'+pk.map(function(p){ return '<li>'+T.ART.ok+T.esc(p)+'</li>'; }).join('')+'</ul>'
      +'<button class="n1-bt y" type="button" data-k="vpbuy"'+(V.canBuy()?'':' disabled')+'>Mua '+c.n+'</button><p class="n1-nt" style="text-align:center">'+(V.play()?'Thanh toán qua Google Play, gói tự bật ngay':'Quét mã QR bằng app ngân hàng, gói tự bật ngay')+'</p>'
      +(c.k==='v'&&V.vipTry()?'<button class="n1-ln" type="button" data-k="vptry">Dùng thử VIP 1 ngày miễn phí</button>':c.k==='s'&&V.swTry()?'<button class="n1-ln" type="button" data-k="vptrysw">Dùng thử 1 ngày miễn phí</button>':'')+codeLn()+(more?'<button class="n1-ln" type="button" data-k="vpless">Quay về gói đang dùng</button>':''); }
  function codeLn(){ return '<button class="n1-ln" type="button" data-k="vpcode">'+(V.on()?'Xem mã của tôi':'Đã có mã? Nhập mã ở đây')+'</button>'; }
  function paying(){ return '<div class="n1-ask">Chuyển khoản sao đây?</div>'+T.ans('','Quét mã này!','Tiền vào là gói tự bật')+'<button class="n1-ln" type="button" data-k="vpback">Chọn gói khác</button><div style="height:14px"></div>'; }
  function have(){ if(V.order()) return paying(); if(MORE) return offer(true).replace(/<div class="n1-top">.*?<\/div>/,''); var v=V.vip(), s=V.sw(), d=v.until?new Date(v.until).toLocaleDateString('vi-VN'):'';
    return '<div class="n1-ask">Còn dùng được bao lâu?</div>'+T.ans('',v.q?(+v.left||0).toLocaleString('vi-VN')+' câu':v.until?'Còn '+V.left()+' ngày':'Đang bật',(v.trial?'VIP dùng thử':'Gói VIP')+(s&&s.on?' và phần mềm':'')+(d?', tới '+d:''))
      +T.grp('Đang có','<button class="n1-r" type="button" data-go="giong">'+T.lab('Thuyết minh, lồng tiếng')+'<span class="v">'+($('hsSpeak').checked?'Đang bật':'Đang tắt')+'</span></button><button class="n1-r" type="button" data-go="kho">'+T.lab('Kho game')+'<span class="v">Mở cả kho</span></button>'
        +(s?'<button class="n1-r" type="button" data-k="'+(s.on?'vptv':'vpsw')+'">'+T.lab('Phụ đề trên TV')+'<span class="v">'+(s.on?(s.left||'Đã mở'):'Xem gói')+'</span></button>':'')+'<div class="n1-r">'+T.lab('Gợi ý nhiệm vụ','Bấm nút Gợi ý ở màn đang chơi')+'</div>')
      +'<button class="n1-bt" type="button" data-k="vpmore">Mua thêm thời gian</button>'+codeLn(); }
})();
