// HGS - Hong Sub: nhan goi tu Cloudflare (hongsub-api), 15/12/2026.
// App gui ping (dem khach), bao loi va cau dich moi len Cloudflare; Cloudflare gom lai, moi phut gui 1 lan ve day.
// O day tung goi duoc chay lai qua dung duong cu (/ping, /report, /tm/add) nen trang quan tri giu nguyen.
// Khoa (x-hgs-key) giong secret KEY cua worker hongsub-api.
if (!function_exists('hgs_cfin_take')) {
    // khoa that chi nam trong snippet tren website va secret KEY cua worker, khong dua len GitHub
    // (16/12/2026: this comment used to sit after the code on the same line and swallowed the closing }, so the snippet
    // did not parse; moved onto its own line. The placeholder stays: the real key is only on the website.)
    function hgs_cfin_key() { return 'KHOA_BI_MAT'; }
    function hgs_cfin_take(WP_REST_Request $r) {
        if (!hash_equals(hgs_cfin_key(), (string) $r->get_header('x-hgs-key'))) return new WP_Error('no', 'no', array('status' => 403));
        $j = $r->get_json_params();
        $items = (is_array($j) && isset($j['items']) && is_array($j['items'])) ? $j['items'] : array();
        $ok = 0; $bad = 0;
        $ra = isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : '';
        $allow = array('ping' => 1, 'report' => 1, 'tm/add' => 1);
        @set_time_limit(120);
        foreach (array_slice($items, 0, 400) as $it) {
            $kind = (is_array($it) && isset($it['kind'])) ? (string) $it['kind'] : '';
            if (!isset($allow[$kind])) { $bad++; continue; }
            // gioi han theo dia chi (bao loi, kho dich) van tinh theo may cua khach, khong theo Cloudflare
            $_SERVER['REMOTE_ADDR'] = isset($it['ip']) ? substr(preg_replace('/[^0-9a-fA-F:.]/', '', (string) $it['ip']), 0, 45) : '';
            $q = new WP_REST_Request('POST', '/hgs-sub/v1/' . $kind);
            $q->set_header('Content-Type', 'application/json');
            $q->set_body(isset($it['body']) ? (string) $it['body'] : '');
            try {
                $res = rest_do_request($q);
                $st = $res->get_status();
                if ($st >= 200 && $st < 300) $ok++; else $bad++;
            } catch (\Throwable $e) { $bad++; }
        }
        $_SERVER['REMOTE_ADDR'] = $ra;
        return array('ok' => true, 'filed' => $ok, 'skipped' => $bad);
    }
    add_action('rest_api_init', function () {
        register_rest_route('hgs-sub/v1', '/cf/inbox', array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => 'hgs_cfin_take'));
    });
}
