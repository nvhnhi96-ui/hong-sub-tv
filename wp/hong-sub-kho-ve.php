<?php
// Hong Sub - ve VIP cho kho dich chung tren Cloudflare (WPCode snippet rieng, chay CUNG snippet "Hong Sub VIP - may chu
// goi VIP" va "kho dich chung - Cloudflare"). 15/12/2026, shop: "khong co vip co su dung duoc kho thuoc vip khong" ...
// "Sua di".
// App hoi /vip/kt (POST {code, dev}): ma VIP con han tren dung may nay thi nhan mot ve (kt) dung khoang 1 ngay. App gui ve
// kem moi cau hoi may chu kho (hongsub-kho, kho/src/index.js); may chu kho kiem chu ky bang cung khoa voi option
// hgs_kcf_key (bien KEY cua worker). Khong co ve: may chu kho chi tra cau cua cac game mien phi (Thu vien mien phi).

if (!function_exists('hgs_kho_ve')) {
    function hgs_kho_ve_b64u($b) { return rtrim(strtr(base64_encode($b), '+/', '-_'), '='); }
    function hgs_kho_ve($req) {
        if (!function_exists('hgs_vip_auth')) return new WP_REST_Response(array('ok' => false, 'code' => 'vip_busy'), 503);
        $key = (string) get_option('hgs_kcf_key', '');
        if ($key === '') return new WP_REST_Response(array('ok' => false, 'code' => 'vip_busy'), 503);
        $row = hgs_vip_auth($req);
        if (is_wp_error($row) || $row instanceof WP_REST_Response) return $row;
        $dev = substr(preg_replace('/[^a-zA-Z0-9]/', '', (string) $req->get_param('dev')), 0, 40);
        $e = time() + 26 * HOUR_IN_SECONDS;
        if (!empty($row->until)) $e = min($e, (int) $row->until);
        return hgs_kho_ve_out($dev, $e, $key);
    }
    function hgs_kho_ve_out($dev, $e, $key) {
        $sig = substr(hgs_kho_ve_b64u(hash_hmac('sha256', 'kt|' . $dev . '|' . $e, $key, true)), 0, 32);
        $r = new WP_REST_Response(array('ok' => true, 'kt' => $e . '.' . $sig, 'e' => $e));
        $r->header('Cache-Control', 'no-store, max-age=0');
        return $r;
    }
    // 15/12/2026 (shop chon "cach 2": app cu chua gui ve van phai nhanh): may chu kho hoi danh sach may dang co VIP con han
    // (moi phut, kem khoa hgs_kcf_key) va cho cac may nay lay cau cua moi game, khong can ve. [ma may, het han (0 = goi theo cau)]
    function hgs_kho_vdev($req) {
        global $wpdb;
        $key = (string) get_option('hgs_kcf_key', '');
        if ($key === '' || !hash_equals($key, (string) $req->get_header('x-hgs-key'))) return new WP_REST_Response(array('ok' => false), 403);
        if (!function_exists('hgs_vip_table')) return new WP_REST_Response(array('ok' => false), 503);
        $t = hgs_vip_table();
        $rows = $wpdb->get_results("SELECT dev, expires, quota FROM $t WHERE dev<>'' AND off=0 AND (quota>0 OR expires IS NULL OR expires > UTC_TIMESTAMP())");
        $d = array();
        foreach ((array) $rows as $r) $d[] = array((string) $r->dev, ((int) $r->quota > 0 || !$r->expires) ? 0 : strtotime($r->expires . ' UTC'));
        $o = new WP_REST_Response(array('ok' => true, 'd' => $d));
        $o->header('Cache-Control', 'no-store, max-age=0');
        return $o;
    }
    // chi quan tri vien: ve 10 phut cho mot ma may bat ky, de thu may chu kho (khong dung ma VIP cua khach)
    function hgs_kho_ve_test($req) {
        $dev = substr(preg_replace('/[^a-zA-Z0-9]/', '', (string) $req->get_param('dev')), 0, 40);
        $key = (string) get_option('hgs_kcf_key', '');
        if (strlen($dev) < 8 || $key === '') return new WP_REST_Response(array('ok' => false), 400);
        return hgs_kho_ve_out($dev, time() + 600, $key);
    }
}

add_action('rest_api_init', function () {
    register_rest_route('hgs-sub/v1', '/vip/kt', array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => 'hgs_kho_ve'));
    register_rest_route('hgs-sub/v1', '/vip/kdev', array('methods' => 'GET', 'permission_callback' => '__return_true', 'callback' => 'hgs_kho_vdev'));
    register_rest_route('hgs-sub/v1', '/vip/kt-test', array('methods' => 'GET', 'permission_callback' => function () { return current_user_can('manage_options'); }, 'callback' => 'hgs_kho_ve_test'));
});
