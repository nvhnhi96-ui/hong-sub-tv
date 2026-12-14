// Hong Sub: quan tri vien xem tung cau trong kho dich chung (CHI DOC, khong sua gi) - WPCode snippet rieng, 14/12/2026.
// Chu shop: "160.613 nay tu dau ra khi ca game con chua toi con so do" -> "xem di".
// Kho dang "dong" (hgs_kcf_closed) nen /tm/pack khong tra cau nua; doan nay cho rieng quan tri vien doc lai.
//  GET /tm/admin-stat?game=...                 : dem theo loai cau (kind), khoa/mo (q), duyet (ok), thang them vao, nguon (who)
//  GET /tm/admin-rows?game=...&after=&n=&open=1 : tung cau (open=1: chi cau mo q<3). Khong tra ma may (dv).
// Can doan ma kho dich chung (hgs_tm_*).
add_action('rest_api_init', function () {
    $adm = function () { return current_user_can('manage_options'); };
    register_rest_route('hgs-sub/v1', '/tm/admin-stat', array('methods' => 'GET', 'permission_callback' => $adm, 'callback' => function ($req) {
        if (!function_exists('hgs_tm_table')) return new WP_Error('nokho', 'thieu doan ma kho dich chung', array('status' => 500));
        global $wpdb; $t = hgs_tm_table();
        $g = hgs_tm_game((string) $req->get_param('game'));
        return array(
            'game' => $g,
            'kind_q' => $wpdb->get_results($wpdb->prepare("SELECT kind, q, ok, COUNT(*) c, SUM(n) hits FROM $t WHERE g=%s GROUP BY kind, q, ok ORDER BY c DESC", $g), ARRAY_A),
            'month' => $wpdb->get_results($wpdb->prepare("SELECT DATE_FORMAT(t,'%%Y-%%m-%%d') d, SUM(q>=3) lk, SUM(q<3) mo FROM $t WHERE g=%s GROUP BY d ORDER BY d", $g), ARRAY_A),
            'who' => $wpdb->get_results($wpdb->prepare("SELECT who, COUNT(*) c FROM $t WHERE g=%s AND q<3 GROUP BY who ORDER BY c DESC LIMIT 30", $g), ARRAY_A),
            'dev' => (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(DISTINCT dv) FROM $t WHERE g=%s AND q<3", $g)),
        );
    }));
    register_rest_route('hgs-sub/v1', '/tm/admin-rows', array('methods' => 'GET', 'permission_callback' => $adm, 'callback' => function ($req) {
        if (!function_exists('hgs_tm_table')) return new WP_Error('nokho', 'thieu doan ma kho dich chung', array('status' => 500));
        global $wpdb; $t = hgs_tm_table();
        $g = hgs_tm_game((string) $req->get_param('game'));
        $after = max(0, (int) $req->get_param('after'));
        $n = min(20000, max(1, (int) $req->get_param('n') ?: 10000));
        $w = $req->get_param('open') === '1' ? ' AND q<3' : '';
        $rows = (array) $wpdb->get_results($wpdb->prepare("SELECT id,kind,en,vi,who,gd,q,std,n,t,ok FROM $t WHERE g=%s AND id>%d$w ORDER BY id LIMIT %d", $g, $after, $n), ARRAY_N);
        $last = $after; foreach ($rows as $r) $last = (int) $r[0];
        return array('rows' => $rows, 'last' => $last, 'more' => count($rows) === $n);
    }));
});
