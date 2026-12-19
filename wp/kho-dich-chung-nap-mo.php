// Hong Sub: nap file Viet hoa vao kho dich chung, co cau KHOA va cau MO (WPCode snippet rieng, 12/12/2026).
// Chu shop: "Dua chung nhung khoa cau Viet hoa goc" - cau Viet hoa goc khoa, cau Claude dich bo sung / sua thi mo.
//  - lk=1 (cau Viet hoa goc): nhu /tm/import - q=3, khoa: may nguoi choi va AI khong thay duoc, ban khac thanh de xuat cho duyet.
//  - lk=0 (cau Claude dich bo sung / sua): q=2, std=1 - mo: ban AI da kiem lai (fx) van sua duoc, nhu cau may dich chuan.
// Mot cau trung (cung tieng Anh sau khi bo dau cau) thi cau khoa thang cau mo. Chi quan tri vien.
// Thay toan bo kho mot game: goi /tm/purge voi all=1 truoc (co sao luu vao hgs_tm_bak), roi nap. Can doan ma kho dich chung (hgs_tm_*).
if (!function_exists('hgs_tm_import2')) {
    function hgs_tm_import2($req) {
        if (!function_exists('hgs_tm_table')) return new WP_Error('nokho', 'thieu doan ma kho dich chung', array('status' => 500));
        global $wpdb;
        $t  = hgs_tm_table();
        $gn = hgs_tm_clean($req->get_param('game'), 120);
        $g  = hgs_tm_game($gn);
        $items = $req->get_param('items');
        if (strlen($g) < 2 || !is_array($items)) return new WP_Error('bad', 'bad request', array('status' => 400));
        $now = current_time('mysql', 1);
        $ok = 0; $lk = 0; $fail = 0; $err = '';
        $items = array_slice($items, 0, 1000);
        // 19/12/2026: locked lines go to Cloudflare, where the shop's locked lines are kept (kho-dich-chung-d1.php); an open line
        // whose sentence is locked there is not added
        if (function_exists('hgs_tm_d1_import')) {
            $L = array(); $O = array();
            foreach ($items as $it) { if (is_array($it)) { if (!empty($it['lk'])) $L[] = $it; else $O[] = $it; } }
            if ($L) { $r = hgs_tm_d1_import($gn, $L); if (is_wp_error($r)) return $r; $ok += (int) $r['set'] + (int) $r['added']; $lk += (int) $r['set'] + (int) $r['added']; }
            $items = $O;
            if ($items) { $dl = hgs_tm_d1_locked($g, array_map(function ($x) { return array('kind' => 's', 'en' => isset($x['en']) ? (string) $x['en'] : ''); }, $items)); foreach (array_keys($dl) as $i) unset($items[$i]); }
        }
        foreach ($items as $it) {
            if (!is_array($it)) continue;
            $en = hgs_tm_clean(isset($it['en']) ? $it['en'] : '', 500);
            $vi = hgs_tm_clean(isset($it['vi']) ? $it['vi'] : '', 800);
            $nm = hgs_tm_norm($en);
            if (mb_strlen($nm) < 2 || $vi === '') continue;
            $q = !empty($it['lk']) ? 3 : 2;
            $k = sha1($g . '|s|' . $nm);
            // en, vi doi truoc q (MySQL gan tu trai sang phai): cau mo khong ghi de cau khoa
            $r = $wpdb->query($wpdb->prepare(
                "INSERT INTO $t (g,gn,k,kind,en,vi,who,gd,q,std,n,t,ok,dv) VALUES (%s,%s,%s,'s',%s,%s,'','',%d,1,1,%s,1,'')
                 ON DUPLICATE KEY UPDATE en=IF(VALUES(q)>=q,VALUES(en),en), vi=IF(VALUES(q)>=q,VALUES(vi),vi), std=1, ok=1, dv='', q=GREATEST(q,VALUES(q)), n=n+1",
                $g, $gn, $k, $en, $vi, $q, $now));
            if ($wpdb->last_error !== '' && $r === false) { $fail++; $err = $wpdb->last_error; continue; }
            $ok++; if ($q === 3) $lk++;
        }
        delete_transient('hgs_tm_games2');
        return array('ok' => true, 'game' => $g, 'saved' => $ok, 'locked' => $lk, 'fail' => $fail, 'err' => $err);
    }
    // so cau cua mot game: tong, khoa, mo (de kiem tra sau khi nap)
    function hgs_tm_count2($req) {
        if (!function_exists('hgs_tm_table')) return new WP_Error('nokho', 'thieu doan ma kho dich chung', array('status' => 500));
        global $wpdb; $t = hgs_tm_table();
        $g = hgs_tm_game((string) $req->get_param('game'));
        $r = $wpdb->get_row($wpdb->prepare("SELECT COUNT(*) n, SUM(q>=3) lk, SUM(q<3) mo, MAX(gn) gn FROM $t WHERE g=%s", $g), ARRAY_A);
        $gc = function_exists('hgs_tm_gc_map') ? hgs_tm_gc_map() : array(); $d1 = isset($gc[$g]) ? $gc[$g]['s'] : 0;   // 19/12/2026: + locked lines on Cloudflare
        return array('game' => $g, 'name' => $r['gn'] ?: ($d1 ? $gc[$g]['gn'] : ''), 'n' => (int) $r['n'] + $d1, 'locked' => (int) $r['lk'] + $d1, 'open' => (int) $r['mo']);
    }
}
add_action('rest_api_init', function () {
    $adm = function () { return current_user_can('manage_options'); };
    register_rest_route('hgs-sub/v1', '/tm/import2', array('methods' => 'POST', 'callback' => 'hgs_tm_import2', 'permission_callback' => $adm));
    register_rest_route('hgs-sub/v1', '/tm/count2', array('methods' => 'GET', 'callback' => 'hgs_tm_count2', 'permission_callback' => $adm));
});
