<?php
// Hong Sub - "Ai noi cau nao": cau thoai theo tung nhan vat va nguoi choi da di toi dau (WPCode snippet rieng, 17/12/2026).
// Chu shop hoi "co khach nao da choi het GTA 6 chua", roi: "can ghi lai. va tach rieng cau thoai tung nhan vat".
// App gui cac cau phu de da hien (kem ten nguoi noi khi game ghi ten tren man hinh) toi may chu kho tren Cloudflare
// (hongsub-kho /see, kho/src/index.js). Trang nay (Hong Sub VIP > Ai noi cau nao) doc so lieu do qua /admin/see va
// /admin/see-rows cua may chu kho, bang khoa hgs_kcf_key (giu tren web, khong dua ra trinh duyet).
//  GET /hgs-sub/v1/tm/admin-see?game=            : nhan vat (so cau), nguoi choi (so cau da gap), so cau trong kho
//  GET /hgs-sub/v1/tm/admin-see-rows?game=&who=&aw=&ak= : tung cau (5.000 cau mot lan)
// Chi quan tri vien. Can snippet "kho dich chung - Cloudflare" (option hgs_kcf_key).

if (!function_exists('hgs_see_cf')) {
    function hgs_see_cf($path, $args) {
        $key = (string) get_option('hgs_kcf_key', '');
        if ($key === '') return new WP_Error('nokey', 'chua co khoa hgs_kcf_key (snippet kho dich chung - Cloudflare)', array('status' => 500));
        $url = add_query_arg(array_map('rawurlencode', $args), 'https://hongsub-kho.nvhnhi96.workers.dev/admin/' . $path);
        $r = wp_remote_get($url, array('timeout' => 25, 'headers' => array('x-hgs-key' => $key)));
        if (is_wp_error($r)) return $r;
        $c = (int) wp_remote_retrieve_response_code($r);
        $d = json_decode((string) wp_remote_retrieve_body($r), true);
        if ($c !== 200 || !is_array($d)) return new WP_Error('cf', 'may chu kho tra loi ' . $c, array('status' => 502));
        return $d;
    }
}

add_action('rest_api_init', function () {
    $adm = function () { return current_user_can('manage_options'); };
    register_rest_route('hgs-sub/v1', '/tm/admin-see', array('methods' => 'GET', 'permission_callback' => $adm, 'callback' => function ($req) {
        return hgs_see_cf('see', array('g' => (string) $req->get_param('game')));
    }));
    register_rest_route('hgs-sub/v1', '/tm/admin-see-rows', array('methods' => 'GET', 'permission_callback' => $adm, 'callback' => function ($req) {
        return hgs_see_cf('see-rows', array('g' => (string) $req->get_param('game'), 'who' => (string) $req->get_param('who'),
            'aw' => (string) $req->get_param('aw'), 'ak' => (string) $req->get_param('ak'), 'n' => '5000'));
    }));
});

add_action('admin_menu', function () {
    add_submenu_page('hgs-vip', 'Ai nói câu nào', 'Ai nói câu nào', 'manage_options', 'hgs-see', function () {
        if (!current_user_can('manage_options')) return;
        $api = esc_url_raw(rest_url('hgs-sub/v1/tm/'));
        $nonce = wp_create_nonce('wp_rest');
        ?>
<div class="wrap" id="hgsSee">
  <h1>Ai nói câu nào – người chơi đã tới đâu</h1>
  <p>Hóng Sub ghi lại các câu phụ đề đã hiện khi khách chơi, kèm <b>tên nhân vật</b> khi game ghi tên người nói trên màn hình (GTA VI: bật <i>Speaker Names</i> trong cài đặt phụ đề của game). Tên do app đoán không được tính. Số liệu có từ ngày 17/12/2026, khách cần cập nhật app bản mới.</p>
  <p><label>Game: <input id="hgsSeeG" value="Grand Theft Auto VI" style="width:280px"></label> <button class="button button-primary" id="hgsSeeGo">Xem</button> <span id="hgsSeeMsg"></span></p>
  <div id="hgsSeeOut"></div>
</div>
<script>
(function(){
  var API=<?php echo wp_json_encode($api); ?>, NONCE=<?php echo wp_json_encode($nonce); ?>;
  var $=function(i){ return document.getElementById(i); }, esc=function(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); };
  var num=function(n){ return Number(n||0).toLocaleString('vi-VN'); };
  function get(p,q){ return fetch(API+p+'?'+new URLSearchParams(q),{headers:{'X-WP-Nonce':NONCE},credentials:'same-origin'}).then(function(r){ return r.json().then(function(d){ if(!r.ok) throw new Error(d&&d.message||r.status); return d; }); }); }
  async function rows(g,who){ var all=[], aw='', ak=''; for(;;){ var d=await get('admin-see-rows',{game:g,who:who||'',aw:aw,ak:ak}); all=all.concat(d.r||[]); aw=d.aw; ak=d.ak; $('hgsSeeMsg').textContent='đang tải '+num(all.length)+' câu…'; if(!d.more) break; } return all; }
  function csv(name,L){
    var head=['Nhân vật','Câu tiếng Anh','Câu tiếng Việt (kho)','Số lần gặp','Số người chơi','Lần đầu','Lần cuối','Mã câu trong kho'];
    var q=function(s){ s=String(s==null?'':s); return /[",\n;]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s; };
    var t='\ufeff'+[head].concat(L.map(function(x){ return [x[0],x[1],x[7],x[2],x[3],x[4],x[5],x[6]||'']; })).map(function(r){ return r.map(q).join(','); }).join('\n');
    var a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([t],{type:'text/csv'})); a.download=name+'.csv'; document.body.appendChild(a); a.click(); a.remove();
  }
  async function go(){
    var g=$('hgsSeeG').value.trim(); if(!g) return; $('hgsSeeMsg').textContent='đang tải…'; $('hgsSeeOut').innerHTML='';
    try{
      var d=await get('admin-see',{game:g}), st=d.store||0, h='';
      h+='<h2>Người chơi đã tới đâu ('+num((d.players||[]).length)+' máy)</h2><p>Kho dịch của game có '+num(st)+' câu thoại (gồm cả thoại ngoài đường, nên chơi hết cốt truyện thường chỉ gặp một phần). Mỗi máy là một mã rút gọn, không biết là ai.</p>';
      h+='<table class="widefat striped" style="max-width:900px"><thead><tr><th>Máy</th><th>Câu đã gặp</th><th>% so với kho</th><th>Câu có tên nhân vật</th><th>Ngày đầu</th><th>Lần cuối</th></tr></thead><tbody>';
      (d.players||[]).forEach(function(p){ h+='<tr><td><code>'+esc(String(p.d).slice(0,8))+'</code></td><td>'+num(p.n)+'</td><td>'+(st?(100*p.n/st).toFixed(1)+'%':'–')+'</td><td>'+num(p.nw)+'</td><td>'+esc(p.t1)+'</td><td>'+esc(p.t2)+'</td></tr>'; });
      if(!(d.players||[]).length) h+='<tr><td colspan="6">Chưa có máy nào gửi số liệu cho game này.</td></tr>';
      h+='</tbody></table>';
      h+='<h2>Câu thoại theo nhân vật ('+num(d.named&&d.named.lines)+' câu có tên)</h2><p><button class="button" data-who="">Tải tất cả (CSV)</button></p>';
      h+='<table class="widefat striped" style="max-width:900px"><thead><tr><th>Nhân vật</th><th>Số câu</th><th>Số lần gặp</th><th>Số người chơi</th><th></th></tr></thead><tbody>';
      (d.who||[]).forEach(function(w){ h+='<tr><td><b>'+esc(w.who)+'</b></td><td>'+num(w.lines)+'</td><td>'+num(w.seen)+'</td><td>'+num(w.players)+'</td><td><button class="button" data-who="'+esc(w.who)+'">Tải CSV</button></td></tr>'; });
      if(!(d.who||[]).length) h+='<tr><td colspan="5">Chưa có câu nào kèm tên nhân vật.</td></tr>';
      h+='</tbody></table>';
      if((d.games||[]).length){ h+='<h2>Các game đã có số liệu</h2><table class="widefat striped" style="max-width:900px"><thead><tr><th>Game</th><th>Số máy</th><th>Tổng câu đã gặp</th><th>Máy đi xa nhất</th></tr></thead><tbody>'; d.games.forEach(function(x){ h+='<tr><td>'+esc(x.g)+'</td><td>'+num(x.players)+'</td><td>'+num(x.lines)+'</td><td>'+num(x.best)+' câu</td></tr>'; }); h+='</tbody></table>'; }
      $('hgsSeeOut').innerHTML=h; $('hgsSeeMsg').textContent='';
    }catch(e){ $('hgsSeeMsg').textContent='Lỗi: '+e.message; }
  }
  $('hgsSeeGo').addEventListener('click',go);
  $('hgsSeeOut').addEventListener('click',async function(e){ var b=e.target.closest('button[data-who]'); if(!b) return; var g=$('hgsSeeG').value.trim(), w=b.getAttribute('data-who');
    try{ var L=await rows(g,w); csv((g+' - '+(w||'tat ca nhan vat')).replace(/[^\w\- ]+/g,''),L); $('hgsSeeMsg').textContent='đã tải '+num(L.length)+' câu'; }catch(x){ $('hgsSeeMsg').textContent='Lỗi: '+x.message; } });
  go();
})();
</script>
        <?php
    });
}, 22);
