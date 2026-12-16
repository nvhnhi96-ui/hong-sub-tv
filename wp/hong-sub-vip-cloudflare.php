<?php
// Hong Sub VIP tren Cloudflare (16/12/2026, shop: "ok chuyen di" - dich VIP chuyen khoi honggame.store).
// WPCode snippet rieng (PHP, everywhere), can snippet "Hong Sub VIP" (hgs_vip_table, hgs_vip_key, hgs_vip_model).
// May chu VIP moi la worker hongsub-vip (vip/src/index.js): app gui cau can dich thang toi do, khong qua WordPress nua.
// WordPress van giu bang ma VIP (trang quan tri, don hang, SePay, Google Play, dung thu...); worker chi:
//   GET  /wp-json/hgs-sub/v1/vip/cf/sync   moi 2 phut: chep danh sach ma VIP (va khoa Claude) sang Cloudflare
//   POST /wp-json/hgs-sub/v1/vip/cf/code   ma moi / ma chua gan may: kiem tra va gan may nhu hgs_vip_auth
//   POST /wp-json/hgs-sub/v1/vip/cf/use    moi phut: so cau da dich (gom lai) de trang quan tri hien dung
// Ca 3 can header x-hgs-key = tuy chon hgs_vcf_key (xem o Hong Sub VIP > VIP - Cloudflare, dan vao secret KEY cua worker).
// Khong dem "nhap sai ma" theo dia chi IP o day: moi yeu cau deu tu may chu Cloudflare (worker tu dem theo IP cua khach).

if (!function_exists('hgs_vcf_key')) {
    function hgs_vcf_key() {
        $k = (string) get_option('hgs_vcf_key', '');
        if ($k === '') { $k = wp_generate_password(40, false, false); update_option('hgs_vcf_key', $k, false); }
        return $k;
    }
    function hgs_vcf_ok($req) {
        $h = (string) $req->get_header('x-hgs-key');
        return $h !== '' && hash_equals(hgs_vcf_key(), $h);
    }
    function hgs_vcf_ts($d) { return $d ? (int) strtotime($d . ' UTC') : 0; }
    // [id, code, dev, days, activated, expires, off, tier, lim, hint, quota, nq, day, nday, nd, mon, nmon]
    function hgs_vcf_row($r) {
        return array((int) $r->id, (string) $r->code, (string) $r->dev, (int) $r->days, hgs_vcf_ts($r->activated), hgs_vcf_ts($r->expires),
            (int) $r->off, (string) $r->tier, (int) $r->lim, (int) $r->hint, (int) $r->quota, (int) $r->nq,
            (string) $r->day, (int) $r->nday, (int) $r->nd, (string) $r->mon, (int) $r->nmon);
    }
    function hgs_vcf_sync($req) {
        if (!hgs_vcf_ok($req)) return new WP_Error('no', 'no', array('status' => 403));
        global $wpdb;
        $t = hgs_vip_table();
        // ma con dung duoc hoac moi het han (ma da het han lau: worker hoi lai khi khach go, WordPress tra loi "het han")
        $rows = $wpdb->get_results("SELECT * FROM $t WHERE quota>0 OR expires IS NULL OR expires > (UTC_TIMESTAMP() - INTERVAL 3 DAY) ORDER BY id LIMIT 30000");
        update_option('hgs_vcf_seen', time(), false);
        $res = rest_ensure_response(array('ok' => true, 'ck' => hgs_vip_key(), 'model' => hgs_vip_model(), 't' => time(),
            'rows' => array_map('hgs_vcf_row', (array) $rows)));
        $res->header('Cache-Control', 'no-store');
        return $res;
    }
    // nhu hgs_vip_auth nhung khong dem nhap sai theo IP (IP la cua Cloudflare)
    function hgs_vcf_code($req) {
        if (!hgs_vcf_ok($req)) return new WP_Error('no', 'no', array('status' => 403));
        global $wpdb;
        $t = hgs_vip_table();
        $code = hgs_vip_norm($req->get_param('code'));
        $dev = substr(preg_replace('/[^a-zA-Z0-9]/', '', (string) $req->get_param('dev')), 0, 40);
        $no = function ($c, $m, $s) { return array('ok' => false, 'code' => $c, 'message' => $m, 'status' => $s); };
        if (strlen($dev) < 8) return $no('vip_bad', 'Thiếu mã máy.', 400);
        $row = $code !== '' ? $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE code=%s", $code)) : null;
        if (!$row) return $no('vip_bad', 'Mã VIP không đúng. Kiểm tra lại từng ký tự, hoặc nhắn nhóm Telegram Hóng Sub (t.me/honggamesub).', 403);
        if ($row->dev === '' && !(int) $row->off) {
            $now = time();
            $exp = gmdate('Y-m-d H:i:s', $now + max(1, (int) $row->days) * DAY_IN_SECONDS);
            $wpdb->query($wpdb->prepare("UPDATE $t SET dev=%s, activated=IFNULL(activated,%s), expires=IF(quota>0,expires,IFNULL(expires,%s)) WHERE id=%d AND dev=''",
                $dev, gmdate('Y-m-d H:i:s', $now), $exp, $row->id));
            $row = $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE id=%d", $row->id));
        }
        return array('ok' => true, 'row' => hgs_vcf_row($row));
    }
    // items: [id, day, mon, nd, nday, nq, tin, tout, cread, nimg, last] - so cau gom theo ma va ngay
    function hgs_vcf_use($req) {
        if (!hgs_vcf_ok($req)) return new WP_Error('no', 'no', array('status' => 403));
        global $wpdb;
        $t = hgs_vip_table();
        $n = 0;
        foreach (array_slice((array) $req->get_param('items'), 0, 3000) as $x) {
            if (!is_array($x) || count($x) < 11) continue;
            $id = (int) $x[0]; $day = substr(preg_replace('/[^0-9-]/', '', (string) $x[1]), 0, 10); $mon = substr($day, 0, 7);
            if (!$id || strlen($day) !== 10) continue;
            $nd = max(0, (int) $x[3]); $nday = max(0, (int) $x[4]); $nq = max(0, (int) $x[5]);
            $last = gmdate('Y-m-d H:i:s', max(0, (int) $x[10]));
            // MySQL gan tu trai sang phai: nd, nday, nmon tinh theo ngay/thang cu roi moi doi day, mon
            $wpdb->query($wpdb->prepare(
                "UPDATE $t SET nd=IF(day=%s,nd+%d,IF(day<%s,%d,nd)), nday=IF(day=%s,nday+%d,IF(day<%s,%d,nday)), day=GREATEST(day,%s),
                 nmon=IF(mon=%s,nmon+%d,IF(mon<%s,%d,nmon)), mon=GREATEST(mon,%s), ntotal=ntotal+%d, nq=nq+%d,
                 tin=tin+%d, tout=tout+%d, cread=cread+%d, nimg=nimg+%d, last=GREATEST(IFNULL(last,'2000-01-01'),%s) WHERE id=%d",
                $day, $nd, $day, $nd, $day, $nday, $day, $nday, $day, $mon, $nd, $mon, $nd, $mon, $nday, $nq,
                max(0, (int) $x[6]), max(0, (int) $x[7]), max(0, (int) $x[8]), max(0, (int) $x[9]), $last, $id));
            $n++;
        }
        $dg = $req->get_param('diag');
        if (is_array($dg) && $dg) {
            $old = get_option('hgs_vip_diag', array());
            if (!is_array($old)) $old = array();
            foreach (array_slice($dg, -80) as $r) if (is_array($r)) $old[] = array_map(function ($v) { return is_scalar($v) ? mb_substr((string) $v, 0, 200) : ''; }, $r);
            update_option('hgs_vip_diag', array_slice($old, -80), false);
        }
        $er = (string) $req->get_param('err');
        if ($er !== '') update_option('hgs_vip_last_err', mb_substr(sanitize_text_field($er), 0, 320), false);
        update_option('hgs_vcf_push', time(), false);
        return array('ok' => true, 'n' => $n);
    }
}
add_action('rest_api_init', function () {
    register_rest_route('hgs-sub/v1', '/vip/cf/sync', array('methods' => 'GET', 'permission_callback' => '__return_true', 'callback' => 'hgs_vcf_sync'));
    register_rest_route('hgs-sub/v1', '/vip/cf/code', array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => 'hgs_vcf_code'));
    register_rest_route('hgs-sub/v1', '/vip/cf/use', array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => 'hgs_vcf_use'));
});
add_action('admin_menu', function () {
    add_submenu_page('hgs-vip', 'VIP - Cloudflare', 'VIP – Cloudflare', 'manage_options', 'hgs-vip-cf', function () {
        if (!current_user_can('manage_options')) return;
        $seen = (int) get_option('hgs_vcf_seen', 0); $push = (int) get_option('hgs_vcf_push', 0);
        $ago = function ($t) { return $t ? human_time_diff($t, time()) . ' trước' : 'chưa'; };
        echo '<div class="wrap"><h1>Hóng Sub VIP – máy chủ Cloudflare</h1>'
            . '<p>Từ 16/12/2026 app dịch VIP qua Cloudflare (worker <code>hongsub-vip</code>), không qua honggame.store. Mã VIP, đơn hàng và trang quản trị vẫn ở đây như cũ.</p>'
            . '<p>Cloudflare chép danh sách mã lần cuối: <b>' . esc_html($ago($seen)) . '</b> · gửi số câu đã dịch lần cuối: <b>' . esc_html($ago($push)) . '</b></p>'
            . '<p>Khóa nối với Cloudflare (secret <code>KEY</code> của worker hongsub-vip):</p><input readonly id="hgs-vcf-key" style="width:420px;font-family:monospace" value="' . esc_attr(hgs_vcf_key()) . '"></div>';
    });
}, 99);
