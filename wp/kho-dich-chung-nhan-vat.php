// Hong Sub: ghi ten nhan vat (nguoi noi) vao cau da co trong kho dich chung (WPCode snippet rieng, 18/12/2026).
// Chu shop: "dua ca cac game kia luon" - ten nguoi noi lay tu du lieu game (bang hoi thoai, ma cau, file giong noi...)
// trong cac file gop Anh-Viet co cot Nhan vat. Chi ghi cot who cua cau da co (cung game, cung tieng Anh sau khi bo dau cau),
// khong them cau, khong doi tieng Viet, khong doi khoa/mo. Cau chua co trong kho thi bo qua (dem vao 'missing').
// Trigger hgs_tm_kcf_u da theo doi cot who nen Cloudflare (hongsub-kho) tu chep lai. Chi quan tri vien.
// App chi hien ten nay khi tren man hinh game cung ghi "Ten:" (pc/web.html show()), nen khong hien sai ten.
if (!function_exists('hgs_tm_setwho')) {
    function hgs_tm_setwho($req) {
        if (!function_exists('hgs_tm_table')) return new WP_Error('nokho', 'thieu doan ma kho dich chung', array('status' => 500));
        global $wpdb;
        $t  = hgs_tm_table();
        $g  = hgs_tm_game(hgs_tm_clean($req->get_param('game'), 120));
        $items = $req->get_param('items');
        if (strlen($g) < 2 || !is_array($items)) return new WP_Error('bad', 'bad request', array('status' => 400));
        $set = 0; $same = 0; $miss = 0;
        foreach (array_slice($items, 0, 1000) as $it) {
            if (!is_array($it)) continue;
            $en  = hgs_tm_clean(isset($it['en']) ? $it['en'] : '', 500);
            $who = hgs_tm_clean(isset($it['who']) ? $it['who'] : '', 60);
            $nm  = hgs_tm_norm($en);
            if (mb_strlen($nm) < 2 || $who === '') continue;
            $k = sha1($g . '|s|' . $nm);
            $r = $wpdb->query($wpdb->prepare("UPDATE $t SET who=%s WHERE k=%s AND g=%s AND kind='s' AND who<>%s", $who, $k, $g, $who));
            if ($r) { $set++; continue; }
            $has = $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM $t WHERE k=%s AND g=%s AND kind='s'", $k, $g));
            if ($has) $same++; else $miss++;
        }
        return array('ok' => true, 'game' => $g, 'set' => $set, 'same' => $same, 'missing' => $miss);
    }
}
add_action('rest_api_init', function () {
    register_rest_route('hgs-sub/v1', '/tm/who', array('methods' => 'POST', 'callback' => 'hgs_tm_setwho',
        'permission_callback' => function () { return current_user_can('manage_options'); }));
});
