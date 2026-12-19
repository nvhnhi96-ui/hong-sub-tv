// Hong Sub: kho tung cau thoai - nhan vat, gioi tinh, bieu cam cho TUNG cau (WPCode snippet rieng, 19/12/2026).
// Chu shop: "rieng cot nhan vat, gioi tinh va bieu cam phai ghi day du theo tung cau thoai".
// Kho dich chung (hgs_tm_*) chi giu mot dong cho moi cau tieng Anh, nen mot cau nhu "Charge!" do nhieu nguoi noi
// chi ghi duoc mot ten. Bang nay luu tung cau thoai cua game (ma cau + bien the), dung thu tu trong canh:
// canh (sc), thu tu (ord), Anh, Viet, nhan vat (who), gioi tinh (gd: nam/nu), bieu cam (emo),
// doan (gs: 1 = nhan vat doan, 2 = bieu cam doan, 3 = ca hai). Khong dung vao kho dich chung, app tra cau nhu cu.
// Chi quan tri vien. Nap lai cung ma cau thi ghi de (thay toan bo game: /tm/lines voi purge=1 o lo dau).
if (!function_exists('hgs_tl_table')) {
    function hgs_tl_table() {
        global $wpdb;
        $t = $wpdb->prefix . 'hgs_tm_line';
        if (get_option('hgs_tl_db') !== '1') {
            require_once ABSPATH . 'wp-admin/includes/upgrade.php';
            $c = $wpdb->get_charset_collate();
            dbDelta("CREATE TABLE $t (
                id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
                g varchar(120) NOT NULL,
                gn varchar(120) NOT NULL DEFAULT '',
                lid varchar(40) NOT NULL,
                v smallint(5) unsigned NOT NULL DEFAULT 0,
                sc varchar(120) NOT NULL DEFAULT '',
                ord int(10) unsigned NOT NULL DEFAULT 0,
                en text NOT NULL,
                vi text NOT NULL,
                who varchar(60) NOT NULL DEFAULT '',
                gd varchar(10) NOT NULL DEFAULT '',
                emo varchar(40) NOT NULL DEFAULT '',
                gs tinyint(3) unsigned NOT NULL DEFAULT 0,
                t datetime NOT NULL,
                PRIMARY KEY  (id),
                UNIQUE KEY gl (g,lid,v),
                KEY gord (g,ord)
            ) $c;");
            update_option('hgs_tl_db', '1', false);
        }
        return $t;
    }
    function hgs_tl_s($v, $n) {
        $v = is_scalar($v) ? (string) $v : '';
        $v = str_replace("\0", '', $v);
        return mb_substr(trim($v), 0, $n);
    }
    function hgs_tl_import($req) {
        if (!function_exists('hgs_tm_game')) return new WP_Error('nokho', 'thieu doan ma kho dich chung', array('status' => 500));
        global $wpdb;
        $t  = hgs_tl_table();
        $gn = hgs_tl_s($req->get_param('game'), 120);
        $g  = hgs_tm_game($gn);
        $items = $req->get_param('items');
        if (strlen($g) < 2 || !is_array($items)) return new WP_Error('bad', 'bad request', array('status' => 400));
        $del = 0;
        if ($req->get_param('purge')) $del = (int) $wpdb->query($wpdb->prepare("DELETE FROM $t WHERE g=%s", $g));
        $now = current_time('mysql', 1);
        $ok = 0; $fail = 0; $err = '';
        foreach (array_slice($items, 0, 1000) as $it) {
            if (!is_array($it)) continue;
            $lid = preg_replace('/[^0-9A-Za-z_.:-]/', '', hgs_tl_s(isset($it['lid']) ? $it['lid'] : '', 40));
            $en  = hgs_tl_s(isset($it['en']) ? $it['en'] : '', 2000);
            if ($lid === '' || $en === '') continue;
            $gd = hgs_tl_s(isset($it['gd']) ? $it['gd'] : '', 10);
            if (!in_array($gd, array('nam', 'nu', ''), true)) $gd = '';
            $r = $wpdb->query($wpdb->prepare(
                "INSERT INTO $t (g,gn,lid,v,sc,ord,en,vi,who,gd,emo,gs,t) VALUES (%s,%s,%s,%d,%s,%d,%s,%s,%s,%s,%s,%d,%s)
                 ON DUPLICATE KEY UPDATE gn=VALUES(gn), sc=VALUES(sc), ord=VALUES(ord), en=VALUES(en), vi=VALUES(vi),
                 who=VALUES(who), gd=VALUES(gd), emo=VALUES(emo), gs=VALUES(gs), t=VALUES(t)",
                $g, $gn, $lid, max(0, (int) (isset($it['v']) ? $it['v'] : 0)),
                hgs_tl_s(isset($it['sc']) ? $it['sc'] : '', 120), max(0, (int) (isset($it['ord']) ? $it['ord'] : 0)),
                $en, hgs_tl_s(isset($it['vi']) ? $it['vi'] : '', 2000),
                hgs_tl_s(isset($it['who']) ? $it['who'] : '', 60), $gd,
                hgs_tl_s(isset($it['emo']) ? $it['emo'] : '', 40), max(0, min(3, (int) (isset($it['gs']) ? $it['gs'] : 0))), $now));
            if ($r === false) { $fail++; $err = $wpdb->last_error; continue; }
            $ok++;
        }
        return array('ok' => true, 'game' => $g, 'saved' => $ok, 'fail' => $fail, 'deleted' => $del, 'err' => $err);
    }
    // dem: tong cau, co nhan vat, nhan vat doan, co bieu cam, bieu cam doan
    function hgs_tl_count($req) {
        if (!function_exists('hgs_tm_game')) return new WP_Error('nokho', 'thieu doan ma kho dich chung', array('status' => 500));
        global $wpdb; $t = hgs_tl_table();
        $g = hgs_tm_game((string) $req->get_param('game'));
        $r = $wpdb->get_row($wpdb->prepare(
            "SELECT COUNT(*) n, SUM(who<>'') who, SUM(gs&1) who_doan, SUM(gd<>'') gd, SUM(emo<>'') emo, SUM((gs&2)>0) emo_doan, MAX(gn) gn
             FROM $t WHERE g=%s", $g), ARRAY_A);
        return array('game' => $g, 'name' => $r['gn'], 'n' => (int) $r['n'], 'who' => (int) $r['who'], 'who_doan' => (int) $r['who_doan'],
            'gd' => (int) $r['gd'], 'emo' => (int) $r['emo'], 'emo_doan' => (int) $r['emo_doan']);
    }
    // xem tung cau theo thu tu (quan tri vien): ?game=&after=ord&limit=
    function hgs_tl_rows($req) {
        if (!function_exists('hgs_tm_game')) return new WP_Error('nokho', 'thieu doan ma kho dich chung', array('status' => 500));
        global $wpdb; $t = hgs_tl_table();
        $g = hgs_tm_game((string) $req->get_param('game'));
        $after = $req->get_param('after'); $after = ($after === null || $after === '') ? -1 : (int) $after; $lim = max(1, min(2000, (int) ($req->get_param('limit') ?: 500)));
        $rows = $wpdb->get_results($wpdb->prepare(
            "SELECT ord,lid,v,sc,who,gd,emo,gs,en,vi FROM $t WHERE g=%s AND ord>%d ORDER BY ord,v LIMIT %d", $g, $after, $lim), ARRAY_A);
        return array('rows' => $rows, 'more' => count($rows) === $lim ? 1 : 0);
    }
}
add_action('rest_api_init', function () {
    $adm = function () { return current_user_can('manage_options'); };
    register_rest_route('hgs-sub/v1', '/tm/lines', array('methods' => 'POST', 'callback' => 'hgs_tl_import', 'permission_callback' => $adm));
    register_rest_route('hgs-sub/v1', '/tm/lines-count', array('methods' => 'GET', 'callback' => 'hgs_tl_count', 'permission_callback' => $adm));
    register_rest_route('hgs-sub/v1', '/tm/lines-rows', array('methods' => 'GET', 'callback' => 'hgs_tl_rows', 'permission_callback' => $adm));
});
