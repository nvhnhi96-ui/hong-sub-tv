// Hong Sub: ghi nhan vat, gioi tinh, bieu cam vao cau da co trong kho dich chung + xem dung luong co so du lieu (WPCode snippet rieng, 19/12/2026).
// Chu shop: "k them gop vao trung vs file tren kho dc a" -> "ghi du k thieu bat ky dong nhan vat nao".
// Bang tung cau (hgs_tm_line) lam day dung luong hosting (Hostinger khoa ghi 13:03-13:10) nen ghi thang vao kho:
// chi cap nhat cau da co (cung game, cung tieng Anh sau khi bo dau cau), khong them cau, khong doi tieng Viet, khong doi khoa/mo.
// Cot emo (bieu cam) them vao bang kho mot lan (ADD COLUMN o cuoi bang, khong dung lai bang). Chi quan tri vien.
//  POST /tm/who2  {game, items:[{en, who, gd, emo}]}  (toi da 1000 cau moi lan)
//  GET  /tm/dbsize : dung luong tung bang (chi doc information_schema)
if (!function_exists('hgs_tm_setwho2')) {
    function hgs_tm_emo_col() {
        global $wpdb; $t = hgs_tm_table();
        if (get_option('hgs_tm_emo_col') === '1') return true;
        $has = $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=%s AND COLUMN_NAME='emo'", $t));
        if (!$has && $wpdb->query("ALTER TABLE $t ADD COLUMN emo varchar(40) NOT NULL DEFAULT ''") === false) return false;
        update_option('hgs_tm_emo_col', '1', false);
        return true;
    }
    function hgs_tm_setwho2($req) {
        if (!function_exists('hgs_tm_table')) return new WP_Error('nokho', 'thieu doan ma kho dich chung', array('status' => 500));
        global $wpdb;
        $t = hgs_tm_table();
        if (!hgs_tm_emo_col()) return new WP_Error('col', 'khong them duoc cot emo: ' . $wpdb->last_error, array('status' => 500));
        $g = hgs_tm_game(hgs_tm_clean($req->get_param('game'), 120));
        $items = $req->get_param('items');
        if (strlen($g) < 2 || !is_array($items)) return new WP_Error('bad', 'bad request', array('status' => 400));
        $set = 0; $same = 0; $miss = 0; $err = '';
        foreach (array_slice($items, 0, 1000) as $it) {
            if (!is_array($it)) continue;
            $nm = hgs_tm_norm(hgs_tm_clean(isset($it['en']) ? $it['en'] : '', 500));
            if (mb_strlen($nm) < 2) continue;
            $who = hgs_tm_clean(isset($it['who']) ? $it['who'] : '', 60);
            $gd  = isset($it['gd']) && in_array($it['gd'], array('nam', 'nu', 'nam/nu'), true) ? $it['gd'] : '';
            $emo = hgs_tm_clean(isset($it['emo']) ? $it['emo'] : '', 40);
            $k = sha1($g . '|s|' . $nm);
            $r = $wpdb->query($wpdb->prepare("UPDATE $t SET who=IF(%s='',who,%s), gd=IF(%s='',gd,%s), emo=IF(%s='',emo,%s)
                WHERE k=%s AND g=%s AND kind='s' AND NOT (who<=>IF(%s='',who,%s) AND gd<=>IF(%s='',gd,%s) AND emo<=>IF(%s='',emo,%s))",
                $who, $who, $gd, $gd, $emo, $emo, $k, $g, $who, $who, $gd, $gd, $emo, $emo));
            if ($r === false) { $err = $wpdb->last_error; break; }
            if ($r) { $set++; continue; }
            $has = $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM $t WHERE k=%s AND g=%s AND kind='s'", $k, $g));
            if ($has) $same++; else $miss++;
        }
        // 19/12/2026: the shop's locked lines are kept only on Cloudflare (kho-dich-chung-d1.php): the same there
        $d1 = 0;
        if ($miss && function_exists('hgs_d1')) {
            $r = hgs_d1('who', array('g' => $g, 'items' => array_values(array_filter(array_slice($items, 0, 1000), 'is_array'))), 40);
            if (is_wp_error($r)) $err = $err ?: $r->get_error_message(); else { $d1 = (int) $r['set']; $miss = max(0, $miss - $d1); }
        }
        return array('ok' => $err === '', 'game' => $g, 'set' => $set + $d1, 'same' => $same, 'missing' => $miss, 'd1' => $d1, 'err' => $err);
    }
}
add_action('rest_api_init', function () {
    $adm = function () { return current_user_can('manage_options'); };
    register_rest_route('hgs-sub/v1', '/tm/who2', array('methods' => 'POST', 'callback' => 'hgs_tm_setwho2', 'permission_callback' => $adm));
    register_rest_route('hgs-sub/v1', '/tm/dbsize', array('methods' => 'GET', 'permission_callback' => $adm, 'callback' => function () {
        global $wpdb;
        $rows = $wpdb->get_results("SELECT TABLE_NAME n, TABLE_ROWS r, ROUND(DATA_LENGTH/1048576,1) d, ROUND(INDEX_LENGTH/1048576,1) i, ROUND(DATA_FREE/1048576,1) f
            FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() ORDER BY DATA_LENGTH+INDEX_LENGTH DESC LIMIT 25", ARRAY_A);
        $tot = $wpdb->get_row("SELECT ROUND(SUM(DATA_LENGTH+INDEX_LENGTH)/1048576,1) mb, ROUND(SUM(DATA_FREE)/1048576,1) free_mb, COUNT(*) tables FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()", ARRAY_A);
        return array('total' => $tot, 'tables' => $rows);
    }));
});
