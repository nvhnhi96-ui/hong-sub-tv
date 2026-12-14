// Hong Sub: quan tri vien xem tung cau trong kho dich chung (admin-stat, admin-rows: chi doc) + sao luu roi xoa kho mot game (admin-backup, admin-delete) - WPCode snippet rieng, 14/12/2026.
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
    // 14/12/2026 chu shop: "xoa toan bo kho GTA 6 cu, them lai file moi lay nay". /tm/purge khong sao luu duoc (bang hgs_tm_bak cu khac cot),
    // nen sao luu vao mot bang moi rieng (hgs_tm_bak_<ngay gio>) roi moi xoa, moi lan toi da 50.000 cau.
    register_rest_route('hgs-sub/v1', '/tm/admin-backup', array('methods' => 'POST', 'permission_callback' => $adm, 'callback' => function ($req) {
        global $wpdb; $t = hgs_tm_table();
        $g = hgs_tm_game((string) $req->get_param('game'));
        if (strlen($g) < 2) return new WP_Error('bad', 'thieu ten game', array('status' => 400));
        $b = $wpdb->prefix . 'hgs_tm_bak_' . gmdate('Ymd_His');
        if ($wpdb->query("CREATE TABLE $b LIKE $t") === false) return new WP_Error('bak', $wpdb->last_error, array('status' => 500));
        $n = $wpdb->query($wpdb->prepare("INSERT INTO $b SELECT * FROM $t WHERE g=%s", $g));
        if ($n === false) return new WP_Error('bak', $wpdb->last_error, array('status' => 500));
        return array('ok' => true, 'table' => $b, 'backed_up' => (int) $n, 'in_kho' => (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM $t WHERE g=%s", $g)));
    }));
    register_rest_route('hgs-sub/v1', '/tm/admin-delete', array('methods' => 'POST', 'permission_callback' => $adm, 'callback' => function ($req) {
        global $wpdb; $t = hgs_tm_table();
        $g = hgs_tm_game((string) $req->get_param('game')); $b = (string) $req->get_param('bak');
        if (strlen($g) < 2 || !preg_match('/^' . preg_quote($wpdb->prefix, '/') . 'hgs_tm_bak_\\d{8}_\\d{6}$/', $b)) return new WP_Error('bad', 'thieu ten game / bang sao luu', array('status' => 400));
        $have = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM $b WHERE g=%s", $g));
        if ($have < 1) return new WP_Error('bak', 'bang sao luu khong co cau nao cua game nay, khong xoa', array('status' => 500));
        $n = $wpdb->query($wpdb->prepare("DELETE FROM $t WHERE g=%s LIMIT 50000", $g));
        delete_transient('hgs_tm_games2');
        return array('ok' => true, 'deleted' => (int) $n, 'left' => (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM $t WHERE g=%s", $g)), 'in_backup' => $have);
    }));
    // 14/12/2026 18:38 chu shop: "xoa han k can sao luu" - bo bang sao luu tam (chi bang ten hgs_tm_bak_<ngay>_<gio>).
    register_rest_route('hgs-sub/v1', '/tm/admin-dropbak', array('methods' => 'POST', 'permission_callback' => $adm, 'callback' => function ($req) {
        global $wpdb; $b = (string) $req->get_param('bak');
        if (!preg_match('/^' . preg_quote($wpdb->prefix, '/') . 'hgs_tm_bak_\\d{8}_\\d{6}$/', $b)) return new WP_Error('bad', 'ten bang khong hop le', array('status' => 400));
        $r = $wpdb->query("DROP TABLE IF EXISTS $b");
        return array('ok' => $r !== false, 'dropped' => $b, 'exists' => (bool) $wpdb->get_var($wpdb->prepare("SHOW TABLES LIKE %s", $b)));
    }));
});
