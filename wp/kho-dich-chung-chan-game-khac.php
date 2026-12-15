// HGS - Kho dich chung: chan cau cua game khac (15/12/2026).
// Chu shop: "cach gop cau nhu the nay thi k dc" - khach choi GTA VI ma dang chon Pragmata, cau GTA VI bi luu vao kho Pragmata.
// 1. Cau nguoi choi gop (q=2) cho game X bi bo qua neu cau tieng Anh do da la cau KHOA cua shop (q>=3) o mot game khac
//    (60 game nhieu cau nhat). Chi xet cau du dai (tu 20 chu cai tro len): cau ngan chung cho moi game van gop duoc.
// 2. GET /tm/cross-dry?game=X (chi quan tri vien, chi DOC): cac cau mo (q<3) cua game X trung cau khoa cua game khac.
// Can doan ma kho dich chung (hgs_tm_*). Khong sua doan ma do: loc goi /tm/add truoc khi no chay.
if (!function_exists('hgs_tmx_other_keys')) {
    function hgs_tmx_other_keys($g, $nm) {
        $out = array();
        foreach ((array) hgs_tm_games() as $gm) { if ($gm['g'] !== $g) $out[sha1($gm['g'] . '|s|' . $nm)] = $gm['g']; }
        return $out;
    }
    function hgs_tmx_locked_elsewhere($g, $nm) {
        global $wpdb; $t = hgs_tm_table();
        $keys = hgs_tmx_other_keys($g, $nm); if (!$keys) return '';
        $in = implode(',', array_fill(0, count($keys), '%s'));
        $k = $wpdb->get_var($wpdb->prepare("SELECT k FROM $t WHERE ok=1 AND q>=3 AND k IN ($in) LIMIT 1", array_keys($keys)));
        return $k ? $keys[$k] : '';
    }
}
add_filter('rest_request_before_callbacks', function ($resp, $handler, $req) {
    if ($req->get_route() !== '/hgs-sub/v1/tm/add' || !function_exists('hgs_tm_table') || !function_exists('hgs_tm_games')) return $resp;
    $g = hgs_tm_game(hgs_tm_clean($req->get_param('game'), 120));
    $items = $req->get_param('items');
    if (strlen($g) < 2 || !is_array($items)) return $resp;
    $keep = array(); $drop = 0;
    foreach (array_slice($items, 0, 25) as $it) {
        if (is_array($it) && (!isset($it['kind']) || $it['kind'] !== 'z') && (!isset($it['q']) || (int) $it['q'] <= 2)) {
            $nm = hgs_tm_norm(hgs_tm_clean(isset($it['en']) ? $it['en'] : '', 500));
            if (mb_strlen($nm) >= 20 && hgs_tmx_locked_elsewhere($g, $nm) !== '') { $drop++; continue; }
        }
        $keep[] = $it;
    }
    if ($drop) {
        $req->set_param('items', $keep);
        set_transient('hgs_tmx_dropped', (int) get_transient('hgs_tmx_dropped') + $drop, DAY_IN_SECONDS * 30);
    }
    return $resp;
}, 10, 3);
add_action('rest_api_init', function () {
    register_rest_route('hgs-sub/v1', '/tm/cross-dry', array('methods' => 'GET',
        'permission_callback' => function () { return current_user_can('manage_options'); },
        'callback' => function ($req) {
            if (!function_exists('hgs_tm_table')) return new WP_Error('nokho', 'thieu doan ma kho dich chung', array('status' => 500));
            global $wpdb; $t = hgs_tm_table();
            $g = hgs_tm_game((string) $req->get_param('game'));
            if (strlen($g) < 2) return new WP_Error('bad', 'thieu ten game', array('status' => 400));
            $after = max(0, (int) $req->get_param('after'));
            $n = min(3000, max(1, (int) $req->get_param('n') ?: 1500));
            @set_time_limit(120);
            $rows = (array) $wpdb->get_results($wpdb->prepare("SELECT id,en,vi,q,n,t FROM $t WHERE g=%s AND kind='s' AND q<3 AND id>%d ORDER BY id LIMIT %d", $g, $after, $n), ARRAY_N);
            $last = $after; $hits = array();
            foreach ($rows as $r) {
                $last = (int) $r[0];
                $nm = hgs_tm_norm($r[1]); if (mb_strlen($nm) < 20) continue;
                $og = hgs_tmx_locked_elsewhere($g, $nm);
                if ($og !== '') $hits[] = array('id' => (int) $r[0], 'en' => $r[1], 'vi' => $r[2], 'other' => $og, 'n' => (int) $r[4], 't' => $r[5]);
            }
            return array('game' => $g, 'checked' => count($rows), 'last' => $last, 'more' => count($rows) === $n, 'hits' => $hits, 'blocked_since' => (int) get_transient('hgs_tmx_dropped'));
        }));
});
