// Hong Sub: kho dich chung - doi ten game cho dung ten nha phat hanh (chi quan tri vien). 10/12/2026
// /tm/games-all: liet ke tat ca game trong kho (g, ten, so cau).
// /tm/rename {from: g cu, name: ten moi, dry: 1}: doi ten. Neu ten moi cho ra cung khoa g thi chi doi ten hien thi;
// neu khac khoa thi chuyen tung cau sang khoa moi (moi lan toi da 1500 cau), cau trung voi cau da co o ten moi thi giu cau da co.
// Bang hgs_tm co trigger ghi thay doi nen may chu Cloudflare tu chep theo.
add_action('rest_api_init', function () {
    if (!function_exists('hgs_tm_table') || !function_exists('hgs_tm_game') || !function_exists('hgs_tm_norm') || !function_exists('hgs_tm_clean')) return;
    $adm = function () { return current_user_can('manage_options'); };
    register_rest_route('hgs-sub/v1', '/tm/games-all', array('methods' => 'GET', 'callback' => 'hgs_tm_games_all', 'permission_callback' => $adm));
    register_rest_route('hgs-sub/v1', '/tm/rename', array('methods' => 'POST', 'callback' => 'hgs_tm_rename', 'permission_callback' => $adm));
});
if (!function_exists('hgs_tm_games_all')) {
    function hgs_tm_games_all($req) {
        global $wpdb;
        $t = hgs_tm_table();
        return $wpdb->get_results("SELECT g, gn, COUNT(*) AS n, SUM(q=3) AS shop FROM $t GROUP BY g, gn ORDER BY n DESC", ARRAY_A);
    }
}
if (!function_exists('hgs_tm_rename')) {
    function hgs_tm_rename($req) {
        global $wpdb;
        $t = hgs_tm_table();
        $from = (string) $req->get_param('from');
        $gn = hgs_tm_clean($req->get_param('name'), 120);
        $to = hgs_tm_game($gn);
        $dry = (bool) $req->get_param('dry');
        if (strlen($from) < 2 || strlen($to) < 2) return new WP_Error('bad', 'bad request', array('status' => 400));
        $total = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM $t WHERE g=%s", $from));
        if ($to === $from) {
            if ($dry) return array('ok' => true, 'mode' => 'name', 'to' => $to, 'rows' => $total);
            $n = $wpdb->query($wpdb->prepare("UPDATE $t SET gn=%s WHERE g=%s AND BINARY gn<>%s", $gn, $from, $gn));
            delete_transient('hgs_tm_games2'); delete_transient('hgs_tm_games3');
            return array('ok' => true, 'mode' => 'name', 'to' => $to, 'updated' => $n, 'left' => 0);
        }
        $target = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM $t WHERE g=%s", $to));
        if ($dry) return array('ok' => true, 'mode' => 'move', 'to' => $to, 'rows' => $total, 'target_rows' => $target);
        $cols = array();
        foreach ($wpdb->get_results("SHOW COLUMNS FROM $t", ARRAY_A) as $c) {
            if (stripos($c['Extra'], 'auto_increment') === false) $cols[] = $c['Field'];
        }
        $rows = $wpdb->get_results($wpdb->prepare("SELECT * FROM $t WHERE g=%s LIMIT 1500", $from), ARRAY_A);
        $moved = 0; $kept = 0;
        foreach ($rows as $r) {
            $new = array();
            foreach ($cols as $c) $new[$c] = $r[$c];
            $new['g'] = $to; $new['gn'] = $gn;
            $new['k'] = sha1($to . '|' . $r['kind'] . '|' . hgs_tm_norm($r['en']));
            $ph = implode(',', array_fill(0, count($cols), '%s'));
            $ins = $wpdb->query($wpdb->prepare("INSERT IGNORE INTO $t (`" . implode('`,`', $cols) . "`) VALUES ($ph)", array_values($new)));
            if ($ins === false) return new WP_Error('db', $wpdb->last_error, array('status' => 500));
            if ($ins) $moved++; else $kept++;
            $wpdb->query($wpdb->prepare("DELETE FROM $t WHERE g=%s AND k=%s", $from, $r['k']));
        }
        delete_transient('hgs_tm_games2'); delete_transient('hgs_tm_games3');
        $left = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM $t WHERE g=%s", $from));
        return array('ok' => true, 'mode' => 'move', 'to' => $to, 'moved' => $moved, 'kept_existing' => $kept, 'left' => $left);
    }
}

// O tim kiem game trong app chi goi y ten dung cua nha phat hanh: /tm/games chi tra cac game cua hang da chi dinh (co cau q=3),
// bo ten gop kieu "A / B", ten trong danh sach an (option hgs_tm_hide, sua qua /tm/hide). 10/12/2026
// s = so cau shop nap bang file (q=3): app ghi "Kho day du" cho moi game shop da nap file (s >= 500). 11/12/2026, shop:
// "toi gui file len thi phai la chu kho day du", "ap dung cho tat ca cac game toi dua file nhap"
add_action('rest_api_init', function () {
    if (!function_exists('hgs_tm_table')) return;
    register_rest_route('hgs-sub/v1', '/tm/hide', array('methods' => 'POST', 'callback' => 'hgs_tm_hide', 'permission_callback' => function () { return current_user_can('manage_options'); }));
}, 99);
// (hgs-relay.php o goc trang tra /tm/games tu file tm-games.json, 10 phut lam moi 1 lan qua rest_do_request, nen cung di qua bo loc nay)
add_filter('rest_pre_dispatch', function ($res, $srv, $req) {
    if ($req->get_method() === 'GET' && untrailingslashit($req->get_route()) === '/hgs-sub/v1/tm/games' && function_exists('hgs_tm_table')) return rest_ensure_response(hgs_tm_games_official($req));
    return $res;
}, 1000, 3);
if (!function_exists('hgs_tm_games_official')) {
    function hgs_tm_games_official($req) {
        $c = get_transient('hgs_tm_games3');
        if (is_array($c)) return $c;
        global $wpdb;
        $t = hgs_tm_table();
        $rows = $wpdb->get_results("SELECT g, MAX(gn) AS name, SUM(kind='s') AS n, SUM(kind='s' AND q=3) AS s FROM $t WHERE g NOT LIKE 'zz %' GROUP BY g HAVING SUM(q=3)>0 ORDER BY n DESC LIMIT 400", ARRAY_A);
        $hide = (array) get_option('hgs_tm_hide', array());
        $out = array();
        foreach ($rows as $r) {
            if (in_array($r['g'], $hide, true)) continue;
            if (strpos($r['name'], ' / ') !== false || preg_match('/\((chung|các phần|cac phan)/iu', $r['name'])) continue;
            if (preg_match('/^(kiểu chung|kieu chung|nhan chung)/iu', $r['name'])) continue;
            $out[] = array('g' => $r['g'], 'name' => $r['name'], 'n' => (int) $r['n'], 's' => (int) $r['s']);
        }
        set_transient('hgs_tm_games3', $out, 600);
        return $out;
    }
}
if (!function_exists('hgs_tm_hide')) {
    function hgs_tm_hide($req) {
        $g = (string) $req->get_param('g');
        $on = (bool) $req->get_param('on');
        $hide = (array) get_option('hgs_tm_hide', array());
        $hide = array_values(array_diff($hide, array($g)));
        if ($on && strlen($g) > 1) $hide[] = $g;
        update_option('hgs_tm_hide', $hide, false);
        delete_transient('hgs_tm_games3');
        return array('ok' => true, 'hide' => $hide);
    }
}

// Ten game cua PlayStation Store (PS4, PS5) cho o tim game cua app: quan tri gui len (lay tu store.playstation.com), luu thanh file tinh
// wp-content/uploads/hgs-tm/ps-games.json (thu muc nay da co .htaccess cho phep app o dia chi khac doc). 10/12/2026
add_action('rest_api_init', function () {
    register_rest_route('hgs-sub/v1', '/tm/psstore', array('methods' => 'POST', 'callback' => function ($req) {
        $g = $req->get_param('games');
        if (!is_array($g)) { $b = json_decode($req->get_body(), true); $g = isset($b['games']) ? $b['games'] : null; }
        delete_transient('hgs_ps_key');
        if (!is_array($g) || count($g) < 1000) return new WP_Error('bad', 'it qua', array('status' => 400));
        $out = array();
        foreach ($g as $x) { if (!is_array($x) || !isset($x[0])) continue; $n = trim(wp_strip_all_tags((string) $x[0])); if ($n === '' || mb_strlen($n) > 120) continue; $out[] = array($n, isset($x[1]) ? (int) $x[1] : 0); }
        $up = wp_upload_dir(); $dir = $up['basedir'] . '/hgs-tm';
        if (!is_dir($dir)) wp_mkdir_p($dir);
        $ok = file_put_contents($dir . '/ps-games.json', wp_json_encode(array('at' => gmdate('Y-m-d'), 'games' => $out), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
        update_option('hgs_ps_games_at', gmdate('Y-m-d'), false);
        return array('ok' => $ok !== false, 'n' => count($out), 'url' => $up['baseurl'] . '/hgs-tm/ps-games.json', 'bytes' => $ok);
    }, 'permission_callback' => function ($req) { if (current_user_can('manage_options')) return true; $k = (string) get_transient('hgs_ps_key'); $b = json_decode($req->get_body(), true); $p = $req->get_param('key') ? (string) $req->get_param('key') : (isset($b['key']) ? (string) $b['key'] : ''); return strlen($k) > 20 && hash_equals($k, $p); }));
    // ma dung mot lan (10 phut) de trang store.playstation.com gui danh sach len thang (khong mang dang nhap)
    register_rest_route('hgs-sub/v1', '/tm/pskey', array('methods' => 'POST', 'callback' => function ($req) { set_transient('hgs_ps_key', (string) $req->get_param('key'), 600); return array('ok' => true); }, 'permission_callback' => function () { return current_user_can('manage_options'); }));
});

// Thu vien Viet hoa trong app: game chi co cau AI cua may nguoi choi dich (chua co cau cua hang, q=3) de app ghi "Co kho dich".
// Ai cung doc duoc (chi ten game va so cau), giu 10 phut. App chi hien ten game that (danh sach game, danh sach PlayStation Store). 11/12/2026
add_action('rest_api_init', function () {
    if (!function_exists('hgs_tm_table')) return;
    register_rest_route('hgs-sub/v1', '/tm/aigames', array('methods' => 'GET', 'callback' => 'hgs_tm_games_ai', 'permission_callback' => '__return_true'));
}, 99);
if (!function_exists('hgs_tm_games_ai')) {
    function hgs_tm_games_ai($req) {
        $out = get_transient('hgs_tm_games_ai');
        if (!is_array($out)) {
            global $wpdb;
            $t = hgs_tm_table();
            $rows = $wpdb->get_results("SELECT g, MAX(gn) AS name, SUM(kind='s') AS n, SUM(kind='s' AND q=3) AS s FROM $t WHERE g NOT LIKE 'zz %' GROUP BY g HAVING SUM(q=3)=0 AND SUM(kind='s')>=30 ORDER BY n DESC LIMIT 300", ARRAY_A);
            $hide = (array) get_option('hgs_tm_hide', array());
            $out = array();
            foreach ((array) $rows as $r) {
                if (in_array($r['g'], $hide, true)) continue;
                if (strpos($r['name'], ' / ') !== false || preg_match('/\((chung|các phần|cac phan)/iu', $r['name'])) continue;
                if (preg_match('/^(kiểu chung|kieu chung|nhan chung)/iu', $r['name'])) continue;
                $out[] = array('g' => $r['g'], 'name' => $r['name'], 'n' => (int) $r['n'], 's' => (int) $r['s']);
            }
            set_transient('hgs_tm_games_ai', $out, 600);
        }
        $res = rest_ensure_response($out);
        $res->header('Cache-Control', 'no-store, max-age=0');
        return $res;
    }
}
