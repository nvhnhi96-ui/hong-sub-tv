// Hong Sub: dem khach dung app moi ngay (mien phi va VIP).
// App gui 1 lan/ngay luc mo (k=o) va 1 lan luc dich cau dau tien trong ngay (k=t): ma may ngau nhien, nen tang, ban, VIP hay khong.
// Khong co ma AI, ten game hay thong tin ca nhan. Xem o trang admin: Hong Sub VIP > Khach dung app.
if (!function_exists('hgs_use_table')) {
    function hgs_use_table() {
        global $wpdb;
        $t = $wpdb->prefix . 'hgs_use';
        if (get_option('hgs_use_db') !== '1') {
            require_once ABSPATH . 'wp-admin/includes/upgrade.php';
            $c = $wpdb->get_charset_collate();
            dbDelta("CREATE TABLE $t (
  day date NOT NULL,
  d varchar(32) NOT NULL,
  p varchar(10) NOT NULL DEFAULT '',
  v varchar(20) NOT NULL DEFAULT '',
  vip tinyint(1) unsigned NOT NULL DEFAULT 0,
  o tinyint(1) unsigned NOT NULL DEFAULT 0,
  tr tinyint(1) unsigned NOT NULL DEFAULT 0,
  seen datetime NOT NULL,
  PRIMARY KEY  (day,d),
  KEY d (d)
) $c;");
            update_option('hgs_use_db', '1', false);
        }
        return $t;
    }

    // ngay gio theo gio Viet Nam (website dang de mui gio UTC)
    function hgs_use_now($f) {
        $n = new DateTime('now', new DateTimeZone('Asia/Ho_Chi_Minh'));
        return $n->format($f);
    }

    function hgs_use_ping(WP_REST_Request $r) {
        global $wpdb;
        $j = $r->get_json_params();
        if (!is_array($j)) $j = array();
        $d = isset($j['d']) ? (string) $j['d'] : '';
        $k = isset($j['k']) ? (string) $j['k'] : '';
        if (!preg_match('/^d[0-9a-f]{16,30}$/', $d) || ($k !== 'o' && $k !== 't')) {
            return new WP_REST_Response(array('ok' => false), 400);
        }
        $p = isset($j['p']) ? (string) $j['p'] : '';
        if (!in_array($p, array('win', 'mac', 'android', 'ios', 'web'), true)) $p = 'web';
        $v = substr(preg_replace('/[^0-9A-Za-z.\-]/', '', isset($j['v']) ? (string) $j['v'] : ''), 0, 20);
        $vip = !empty($j['vip']) ? 1 : 0;
        $t = hgs_use_table();
        $day = hgs_use_now('Y-m-d');
        $o = $k === 'o' ? 1 : 0;
        $tr = $k === 't' ? 1 : 0;
        $wpdb->query($wpdb->prepare(
            "INSERT INTO $t (day,d,p,v,vip,o,tr,seen) VALUES (%s,%s,%s,%s,%d,%d,%d,%s)
             ON DUPLICATE KEY UPDATE p=VALUES(p), v=IF(VALUES(v)='',v,VALUES(v)), vip=GREATEST(vip,VALUES(vip)), o=GREATEST(o,VALUES(o)), tr=GREATEST(tr,VALUES(tr))",
            $day, $d, $p, $v, $vip, $o, $tr, hgs_use_now('Y-m-d H:i:s')
        ));
        if (mt_rand(1, 500) === 1) {   // giu 180 ngay gan nhat
            $wpdb->query($wpdb->prepare("DELETE FROM $t WHERE day < %s", date('Y-m-d', strtotime($day . ' -180 days'))));
        }
        return array('ok' => true);
    }

    add_action('rest_api_init', function () {
        register_rest_route('hgs-sub/v1', '/ping', array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => 'hgs_use_ping'));
    });

    // so lieu 1 ngay: tong may, may da dich, mien phi/VIP, theo nen tang, may moi
    function hgs_use_day($day) {
        global $wpdb;
        $t = hgs_use_table();
        $r = $wpdb->get_row($wpdb->prepare(
            "SELECT COUNT(*) n, SUM(tr) tr, SUM(vip) vip, SUM(tr=1 AND vip=0) trfree, SUM(tr=1 AND vip=1) trvip FROM $t WHERE day=%s", $day), ARRAY_A);
        $plat = $wpdb->get_results($wpdb->prepare(
            "SELECT p, COUNT(*) n, SUM(tr) tr FROM $t WHERE day=%s GROUP BY p", $day), ARRAY_A);
        $new = (int) $wpdb->get_var($wpdb->prepare(
            "SELECT COUNT(*) FROM $t a WHERE a.day=%s AND NOT EXISTS (SELECT 1 FROM $t b WHERE b.d=a.d AND b.day<a.day)", $day));
        $pp = array();
        foreach ((array) $plat as $x) $pp[$x['p']] = array((int) $x['n'], (int) $x['tr']);
        return array('n' => (int) $r['n'], 'tr' => (int) $r['tr'], 'vip' => (int) $r['vip'], 'trfree' => (int) $r['trfree'], 'trvip' => (int) $r['trvip'], 'new' => $new, 'p' => $pp);
    }

    function hgs_use_admin() {
        global $wpdb;
        $t = hgs_use_table();
        $today = hgs_use_now('Y-m-d');
        $names = array('win' => 'Windows', 'mac' => 'Mac', 'android' => 'Android', 'ios' => 'iPhone', 'web' => 'Trang web');
        $s = hgs_use_day($today);
        echo '<div class="wrap"><h1>Hóng Sub – Khách dùng app</h1>';
        echo '<p>Mỗi máy được đếm 1 lần mỗi ngày (theo mã máy ngẫu nhiên của app). "Đã dịch" là máy đã dịch được ít nhất 1 câu trong ngày. Số liệu có từ ngày app được cập nhật bản có bộ đếm; máy chưa cập nhật bản mới thì chưa được đếm.</p>';
        echo '<h2>Hôm nay (' . esc_html(date_i18n('d/m/Y', strtotime($today))) . ')</h2>';
        echo '<table class="widefat striped" style="max-width:640px"><tbody>';
        echo '<tr><td>Máy mở app</td><td><b>' . $s['n'] . '</b> (máy mới lần đầu: ' . $s['new'] . ')</td></tr>';
        echo '<tr><td>Máy đã dịch</td><td><b>' . $s['tr'] . '</b> — miễn phí: <b>' . $s['trfree'] . '</b>, VIP: <b>' . $s['trvip'] . '</b></td></tr>';
        foreach ($names as $k => $nm) {
            if (!isset($s['p'][$k])) continue;
            echo '<tr><td>' . esc_html($nm) . '</td><td>' . $s['p'][$k][0] . ' máy mở, ' . $s['p'][$k][1] . ' máy đã dịch</td></tr>';
        }
        echo '</tbody></table>';
        echo '<h2>30 ngày gần nhất</h2><table class="widefat striped" style="max-width:900px"><thead><tr><th>Ngày</th><th>Máy mở app</th><th>Máy đã dịch</th><th>Miễn phí đã dịch</th><th>VIP đã dịch</th><th>Máy mới</th>';
        foreach ($names as $nm) echo '<th>' . esc_html($nm) . '</th>';
        echo '</tr></thead><tbody>';
        $days = $wpdb->get_col($wpdb->prepare("SELECT DISTINCT day FROM $t WHERE day >= %s ORDER BY day DESC", date('Y-m-d', strtotime($today . ' -29 days'))));
        if (!$days) echo '<tr><td colspan="11">Chưa có số liệu.</td></tr>';
        foreach ((array) $days as $day) {
            $x = hgs_use_day($day);
            echo '<tr><td>' . esc_html(date_i18n('d/m', strtotime($day))) . '</td><td><b>' . $x['n'] . '</b></td><td>' . $x['tr'] . '</td><td>' . $x['trfree'] . '</td><td>' . $x['trvip'] . '</td><td>' . $x['new'] . '</td>';
            foreach ($names as $k => $nm) echo '<td>' . (isset($x['p'][$k]) ? $x['p'][$k][0] : 0) . '</td>';
            echo '</tr>';
        }
        echo '</tbody></table>';
        $all = (int) $wpdb->get_var("SELECT COUNT(DISTINCT d) FROM $t");
        echo '<p>Tổng số máy khác nhau đã từng dùng (từ lúc có bộ đếm): <b>' . $all . '</b></p></div>';
    }

    add_action('admin_menu', function () {
        add_submenu_page('hgs-vip', 'Khách dùng app', 'Khách dùng app', 'manage_options', 'hgs-use', 'hgs_use_admin');
    }, 20);

    // dong tom tat ngay tren trang Hong Sub VIP
    add_action('admin_notices', function () {
        if (!current_user_can('manage_options') || !isset($_GET['page']) || $_GET['page'] !== 'hgs-vip') return;
        $s = hgs_use_day(hgs_use_now('Y-m-d'));
        echo '<div class="notice notice-info"><p><b>Khách dùng Hóng Sub hôm nay:</b> ' . $s['n'] . ' máy mở app, ' . $s['tr'] . ' máy đã dịch (miễn phí ' . $s['trfree'] . ', VIP ' . $s['trvip'] . '). <a href="' . esc_url(admin_url('admin.php?page=hgs-use')) . '">Xem chi tiết</a></p></div>';
    });
}
