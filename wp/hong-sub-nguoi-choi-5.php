<?php
// Hong Sub - Nguoi choi 5 (WPCode snippet rieng, chay CUNG cac snippet "Hong Sub - Nguoi choi" 1 den 4).
// 15/12/2026, shop: "them nhiem vu hang tuan, thang", "ket ban tang xu cho nhau".
//   - Nhiem vu tuan nay va thang nay (cung kieu nhiem vu hom nay): bam "Nhan" de lay xu, moi nhiem vu 1 lan moi tuan/thang.
//     Tuan: diem danh 5 ngay, choi 5 gio, binh chon 3 lan. Thang: diem danh 20 ngay, choi 20 gio, moi 1 ban choi du gio.
//   - Tang xu cho ban be: chi tang cho nguoi dang la ban (hoi may chu chat tren Cloudflare), 10/20/50/100 xu moi lan.
//     Gioi han de khong ai lam nhieu ho so roi don xu: nguoi tang tu cap 3 va dung Hong Sub tu 3 ngay; moi ngay tang toi da 200 xu,
//     nhan toi da 300 xu. Xu nhan duoc KHONG tinh vao "xu da kiem" (khong len cap, khong len bang xep hang).
// Khong dem so cau dich.

if (!defined('HGS_ME_W_CK')) define('HGS_ME_W_CK', 5);          // tuan: so ngay diem danh
if (!defined('HGS_ME_W_CK_XU')) define('HGS_ME_W_CK_XU', 20);
if (!defined('HGS_ME_W_PLAY')) define('HGS_ME_W_PLAY', 300);     // tuan: so phut choi
if (!defined('HGS_ME_W_PLAY_XU')) define('HGS_ME_W_PLAY_XU', 30);
if (!defined('HGS_ME_W_VOTE')) define('HGS_ME_W_VOTE', 3);
if (!defined('HGS_ME_W_VOTE_XU')) define('HGS_ME_W_VOTE_XU', 10);
if (!defined('HGS_ME_W_ALL_XU')) define('HGS_ME_W_ALL_XU', 40);
if (!defined('HGS_ME_M_CK')) define('HGS_ME_M_CK', 20);         // thang
if (!defined('HGS_ME_M_CK_XU')) define('HGS_ME_M_CK_XU', 60);
if (!defined('HGS_ME_M_PLAY')) define('HGS_ME_M_PLAY', 1200);
if (!defined('HGS_ME_M_PLAY_XU')) define('HGS_ME_M_PLAY_XU', 80);
if (!defined('HGS_ME_M_REF_XU')) define('HGS_ME_M_REF_XU', 60);
if (!defined('HGS_ME_M_ALL_XU')) define('HGS_ME_M_ALL_XU', 100);
if (!defined('HGS_ME_GIFT_SEND')) define('HGS_ME_GIFT_SEND', 200);   // moi ngay tang toi da
if (!defined('HGS_ME_GIFT_RECV')) define('HGS_ME_GIFT_RECV', 300);   // moi ngay nhan toi da
if (!defined('HGS_ME_GIFT_LV')) define('HGS_ME_GIFT_LV', 3);
if (!defined('HGS_ME_GIFT_DAYS')) define('HGS_ME_GIFT_DAYS', 3);

if (!function_exists('hgs_me5_boot')) { function hgs_me5_boot() {
if (function_exists('hgs_me_table') && function_exists('hgs_me2_wk') && !function_exists('hgs_me5_db')) {
    function hgs_me5_db() {
        global $wpdb;
        if (get_option('hgs_me5_db') === '1') return;
        require_once ABSPATH . 'wp-admin/includes/upgrade.php';
        $c = $wpdb->get_charset_collate(); $p = $wpdb->prefix;
        dbDelta("CREATE TABLE {$p}hgs_me_qp (
  dev varchar(40) NOT NULL,
  per varchar(12) NOT NULL,
  k varchar(10) NOT NULL,
  at datetime NOT NULL,
  PRIMARY KEY  (dev,per,k)
) $c;");
        dbDelta("CREATE TABLE {$p}hgs_me_gift (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  fdev varchar(40) NOT NULL,
  tdev varchar(40) NOT NULL,
  at datetime NOT NULL,
  amt int(10) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY  (id),
  KEY fdev (fdev,at),
  KEY tdev (tdev,at)
) $c;");
        if ($wpdb->get_var("SHOW TABLES LIKE '{$p}hgs_me_gift'") && $wpdb->get_var("SHOW TABLES LIKE '{$p}hgs_me_qp'")) update_option('hgs_me5_db', '1', false);
    }
    function hgs_me5_ok() { hgs_me5_db(); return get_option('hgs_me5_db') === '1'; }

    // ---- ky: tuan (thu Hai 0 gio, gio Viet Nam) va thang
    function hgs_me5_per($kind) {
        if ($kind === 'week') {
            $n = (int) hgs_me_vn('N');
            $from = strtotime(hgs_me_vn('Y-m-d', time() - ($n - 1) * DAY_IN_SECONDS) . ' 00:00:00 Asia/Ho_Chi_Minh');
            return array('key' => hgs_me2_wk(), 'from' => $from, 'to' => $from + 7 * DAY_IN_SECONDS);
        }
        $from = strtotime(hgs_me_vn('Y-m-01') . ' 00:00:00 Asia/Ho_Chi_Minh');
        $to = strtotime(hgs_me_vn('Y-m-01', strtotime(hgs_me_vn('Y-m-15')) + 31 * DAY_IN_SECONDS) . ' 00:00:00 Asia/Ho_Chi_Minh');
        return array('key' => hgs_me2_mo(), 'from' => $from, 'to' => $to);
    }
    function hgs_me5_quests($r, $kind) {
        global $wpdb; $p = $wpdb->prefix;
        $per = hgs_me5_per($kind); $fromUtc = gmdate('Y-m-d H:i:s', $per['from']); $fromDay = hgs_me_vn('Y-m-d', $per['from']);
        $nck = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$p}hgs_me_log WHERE dev=%s AND at>=%s AND amt>0 AND why LIKE %s", $r->dev, $fromUtc, $wpdb->esc_like('Điểm danh') . '%'));
        $mins = (int) $wpdb->get_var($wpdb->prepare("SELECT mins FROM {$p}hgs_me_wk WHERE dev=%s AND wk=%s", $r->dev, $per['key']));
        $paid = $wpdb->get_col($wpdb->prepare("SELECT k FROM {$p}hgs_me_qp WHERE dev=%s AND per=%s", $r->dev, $per['key']));
        if ($kind === 'week') {
            $list = array(
                array('k' => 'ck', 'name' => 'Điểm danh ' . HGS_ME_W_CK . ' ngày trong tuần', 'have' => min($nck, HGS_ME_W_CK), 'need' => HGS_ME_W_CK, 'xu' => HGS_ME_W_CK_XU, 'unit' => 'ngày'),
                array('k' => 'play', 'name' => 'Chơi game với Hóng Sub ' . (HGS_ME_W_PLAY / 60) . ' giờ', 'have' => min($mins, HGS_ME_W_PLAY), 'need' => HGS_ME_W_PLAY, 'xu' => HGS_ME_W_PLAY_XU, 'unit' => 'phút'),
            );
            if (function_exists('hgs_me2_vote_games') && count(hgs_me2_vote_games()) > 0) {
                $nv = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$p}hgs_me_vote WHERE dev=%s AND day>=%s", $r->dev, $fromDay));
                $list[] = array('k' => 'vote', 'name' => 'Bình chọn game Việt hóa ' . HGS_ME_W_VOTE . ' lần', 'have' => min($nv, HGS_ME_W_VOTE), 'need' => HGS_ME_W_VOTE, 'xu' => HGS_ME_W_VOTE_XU, 'unit' => 'lần');
            }
            $allXu = HGS_ME_W_ALL_XU;
        } else {
            $nref = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$p}hgs_me_ref WHERE ref_by=%s AND paid=1 AND ref_at>=%s", $r->dev, $fromUtc));
            $list = array(
                array('k' => 'ck', 'name' => 'Điểm danh ' . HGS_ME_M_CK . ' ngày trong tháng', 'have' => min($nck, HGS_ME_M_CK), 'need' => HGS_ME_M_CK, 'xu' => HGS_ME_M_CK_XU, 'unit' => 'ngày'),
                array('k' => 'play', 'name' => 'Chơi game với Hóng Sub ' . (HGS_ME_M_PLAY / 60) . ' giờ', 'have' => min($mins, HGS_ME_M_PLAY), 'need' => HGS_ME_M_PLAY, 'xu' => HGS_ME_M_PLAY_XU, 'unit' => 'phút'),
                array('k' => 'ref', 'name' => 'Mời 1 bạn mới chơi Hóng Sub', 'how' => 'Bạn nhập mã mời của bạn và chơi đủ 60 phút', 'have' => min($nref, 1), 'need' => 1, 'xu' => HGS_ME_M_REF_XU),
            );
            $allXu = HGS_ME_M_ALL_XU;
        }
        $all = 1;
        foreach ($list as $i => $q) { $done = $q['have'] >= $q['need']; if (!$done) $all = 0;
            $list[$i]['done'] = $done ? 1 : 0; $list[$i]['paid'] = in_array($q['k'], $paid, true) ? 1 : 0; }
        return array('list' => $list, 'all' => array('xu' => $allXu, 'done' => $all, 'paid' => in_array('all', $paid, true) ? 1 : 0), 'ends' => $per['to'] * 1000, 'per' => $per['key']);
    }

    // ---- tang xu: so da tang / da nhan hom nay
    function hgs_me5_day_from() { return gmdate('Y-m-d H:i:s', strtotime(hgs_me_vn('Y-m-d') . ' 00:00:00 Asia/Ho_Chi_Minh')); }
    function hgs_me5_gift_info($r) {
        global $wpdb; $p = $wpdb->prefix; $from = hgs_me5_day_from();
        $sent = (int) $wpdb->get_var($wpdb->prepare("SELECT COALESCE(SUM(amt),0) FROM {$p}hgs_me_gift WHERE fdev=%s AND at>=%s", $r->dev, $from));
        $lv = hgs_me_level($r->xu_all); $days = (int) floor((time() - strtotime($r->created . ' UTC')) / DAY_IN_SECONDS);
        $why = '';
        if ($lv['lv'] < HGS_ME_GIFT_LV) $why = 'Đạt cấp ' . HGS_ME_GIFT_LV . ' để tặng xu cho bạn bè.';
        elseif ($days < HGS_ME_GIFT_DAYS) $why = 'Dùng Hóng Sub từ ' . HGS_ME_GIFT_DAYS . ' ngày trở lên để tặng xu cho bạn bè.';
        return array('amts' => array(10, 20, 50, 100), 'left' => max(0, HGS_ME_GIFT_SEND - $sent), 'max' => HGS_ME_GIFT_SEND, 'recvMax' => HGS_ME_GIFT_RECV,
            'ok' => $why === '' ? 1 : 0, 'why' => $why, 'n' => (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$p}hgs_me_gift WHERE fdev=%s", $r->dev)));
    }

    /* may chu chat (Cloudflare) phai co /admin/isfriend thi moi tang xu duoc; ban cu chua co thi an nut tang xu.
       Ket qua nho 10 phut (chua co: nho 2 phut) de khong goi may chu chat moi lan mo app. */
    function hgs_me5_gift_ready() {
        $v = get_transient('hgs_me5_gready');
        if ($v !== false) return $v === 'y';
        $ok = false;
        if (function_exists('hgs_chat_admin_call')) {
            $d = hgs_chat_admin_call('/admin/isfriend?a=0000000000&b=0000000000');
            $ok = is_array($d) && (isset($d['f']) || (isset($d['error']) && $d['error'] === 'pid'));
        }
        set_transient('hgs_me5_gready', $ok ? 'y' : 'n', $ok ? 600 : 120);
        return $ok;
    }
    add_filter('hgs_me_out', function ($o, $r) {
        if (!hgs_me5_ok()) return $o;
        global $wpdb;
        $r2 = $wpdb->get_row($wpdb->prepare("SELECT * FROM " . hgs_me_table() . " WHERE dev=%s", $r->dev));
        if (!$r2) return $o;
        $o['questW'] = hgs_me5_quests($r2, 'week');
        $o['questM'] = hgs_me5_quests($r2, 'month');
        if (hgs_me5_gift_ready()) $o['gift'] = hgs_me5_gift_info($r2);   // chi hien nut tang xu khi may chu chat da biet kiem tra ban be
        return $o;
    }, 32, 2);

    function hgs_me5_start(WP_REST_Request $q) {
        $j = $q->get_json_params(); if (!is_array($j)) $j = array();
        $dev = hgs_me_dev($j); if (!$dev) return hgs_me_err('me_bad', 'Thiếu mã máy.', 400);
        $r = hgs_me_get_row($dev, false); if (is_wp_error($r)) return $r;
        if (!hgs_me5_ok()) return hgs_me_err('me_busy', 'Máy chủ đang cập nhật, thử lại sau ít phút.', 503);
        return array($j, $dev, $r);
    }

    // ---- /me/questp {kind: week|month, k: ck|play|vote|ref|all}
    function hgs_me5_rest_quest(WP_REST_Request $q) {
        global $wpdb;
        $st = hgs_me5_start($q); if (is_wp_error($st)) return $st;
        list($j, $dev, $r) = $st;
        $kind = isset($j['kind']) && $j['kind'] === 'month' ? 'month' : 'week';
        $k = isset($j['k']) ? sanitize_key($j['k']) : '';
        $qs = hgs_me5_quests($r, $kind); $xu = 0; $why = '';
        $lbl = $kind === 'week' ? 'tuần' : 'tháng';
        if ($k === 'all') { if (!$qs['all']['done']) return hgs_me_err('me_q', 'Làm xong các nhiệm vụ ' . $lbl . ' này trước nhé.', 400); $xu = (int) $qs['all']['xu']; $why = 'Xong nhiệm vụ ' . $lbl; }
        else {
            foreach ($qs['list'] as $x) if ($x['k'] === $k) { if (!$x['done']) return hgs_me_err('me_q', 'Nhiệm vụ này chưa xong.', 400); $xu = (int) $x['xu']; $why = 'Nhiệm vụ ' . $lbl . ': ' . $x['name']; }
            if (!$xu) return hgs_me_err('me_q', 'Không có nhiệm vụ này.', 400);
        }
        // chi 1 lan moi ky, du app gui 2 lan cung luc
        $n = $wpdb->query($wpdb->prepare("INSERT IGNORE INTO {$wpdb->prefix}hgs_me_qp (dev,per,k,at) VALUES (%s,%s,%s,%s)", $dev, $qs['per'], $k, gmdate('Y-m-d H:i:s')));
        $got = 0; if ($n) { hgs_me_add($dev, $xu, $why); $got = $xu; }
        return hgs_me_out(hgs_me_get_row($dev, false), array('got' => $got));
    }

    // ---- /me/gift {to: ma game thu, amt}
    function hgs_me5_rest_gift(WP_REST_Request $q) {
        global $wpdb;
        $st = hgs_me5_start($q); if (is_wp_error($st)) return $st;
        list($j, $dev, $r) = $st; $t = hgs_me_table(); $p = $wpdb->prefix;
        $amt = isset($j['amt']) ? (int) $j['amt'] : 0;
        if (!in_array($amt, array(10, 20, 50, 100), true)) return hgs_me_err('me_gift', 'Chọn 10, 20, 50 hoặc 100 xu.', 400);
        $to = preg_replace('/[^a-f0-9]/', '', strtolower(isset($j['to']) ? (string) $j['to'] : ''));
        if (strlen($to) !== 10) return hgs_me_err('me_gift', 'Không tìm thấy bạn này.', 400);
        $info = hgs_me5_gift_info($r);
        if (!$info['ok']) return hgs_me_err('me_gift', $info['why'], 409);
        $rt = $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE pid=%s", $to));
        if (!$rt) return hgs_me_err('me_gift', 'Không tìm thấy bạn này.', 404);
        if ($rt->dev === $dev) return hgs_me_err('me_gift', 'Không tự tặng xu cho mình được.', 400);
        if (!function_exists('hgs_chat_admin_call')) return hgs_me_err('me_gift', 'Chưa mở tặng xu, thử lại sau nhé.', 503);
        $me = function_exists('hgs_me3_pid') ? hgs_me3_pid($dev, isset($r->pid) ? $r->pid : '') : '';
        $fc = hgs_chat_admin_call('/admin/isfriend?a=' . rawurlencode($me) . '&b=' . rawurlencode($to));
        if (empty($fc['ok'])) return hgs_me_err('me_gift', 'Chưa kiểm tra được danh sách bạn bè, thử lại sau ít phút.', 503);
        if (empty($fc['f'])) return hgs_me_err('me_gift', 'Chỉ tặng xu được cho bạn bè.', 409);
        // mot luc chi mot lan tang cua may nay
        $lock = 'hgs_gift_' . md5($dev);
        if (!$wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, 5)', $lock))) return hgs_me_err('me_busy', 'Đang tặng, thử lại sau giây lát.', 429);
        $from = hgs_me5_day_from(); $err = null;
        $sent = (int) $wpdb->get_var($wpdb->prepare("SELECT COALESCE(SUM(amt),0) FROM {$p}hgs_me_gift WHERE fdev=%s AND at>=%s", $dev, $from));
        $recv = (int) $wpdb->get_var($wpdb->prepare("SELECT COALESCE(SUM(amt),0) FROM {$p}hgs_me_gift WHERE tdev=%s AND at>=%s", $rt->dev, $from));
        if ($sent + $amt > HGS_ME_GIFT_SEND) $err = hgs_me_err('me_gift', 'Hôm nay bạn còn tặng được ' . max(0, HGS_ME_GIFT_SEND - $sent) . ' xu.', 409);
        elseif ($recv + $amt > HGS_ME_GIFT_RECV) $err = hgs_me_err('me_gift', 'Hôm nay ' . $rt->name . ' đã nhận đủ xu rồi, mai tặng tiếp nhé.', 409);
        elseif (!$wpdb->query($wpdb->prepare("UPDATE $t SET xu=xu-%d WHERE dev=%s AND xu>=%d", $amt, $dev, $amt))) $err = hgs_me_err('me_poor', 'Bạn chưa đủ ' . $amt . ' xu.', 409);
        else {
            $wpdb->insert("{$p}hgs_me_gift", array('fdev' => $dev, 'tdev' => $rt->dev, 'at' => gmdate('Y-m-d H:i:s'), 'amt' => $amt));
            $wpdb->query($wpdb->prepare("UPDATE $t SET xu=xu+%d WHERE dev=%s", $amt, $rt->dev));   // khong cong vao xu da kiem
            hgs_me_log($dev, -$amt, 'Tặng xu cho ' . $rt->name);
            hgs_me_log($rt->dev, $amt, $r->name . ' tặng xu');
        }
        $wpdb->query($wpdb->prepare('SELECT RELEASE_LOCK(%s)', $lock));
        if ($err) return $err;
        return hgs_me_out(hgs_me_get_row($dev, false), array('gave' => $amt, 'toName' => $rt->name));
    }

    add_action('rest_api_init', function () {
        register_rest_route('hgs-sub/v1', '/me/questp', array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => 'hgs_me5_rest_quest'));
        register_rest_route('hgs-sub/v1', '/me/gift', array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => 'hgs_me5_rest_gift'));
    });

    // ---- danh hieu moi: "Hao phong" (tang xu cho ban be 10 lan), "Sieng nang ca tuan" (xong du nhiem vu tuan 4 lan)
    add_filter('hgs_me_titles', function ($t) {
        $t[] = array('id' => 'haophong', 'name' => 'Hào phóng', 'r' => 2, 'k' => 'gift', 'n' => 10, 'how' => 'Tặng xu cho bạn bè 10 lần');
        $t[] = array('id' => 'tuantron', 'name' => 'Tuần nào cũng xong', 'r' => 3, 'k' => 'nqw', 'n' => 4, 'how' => 'Xong đủ nhiệm vụ tuần 4 lần');
        return $t;
    }, 25, 1);
    add_filter('hgs_me_stats', function ($s, $r) {
        static $c = array();
        global $wpdb;
        if (!isset($c[$r->dev])) {
            $ok = get_option('hgs_me5_db') === '1';
            $c[$r->dev] = array(
                'gift' => $ok ? (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$wpdb->prefix}hgs_me_gift WHERE fdev=%s", $r->dev)) : 0,
                'nqw' => $ok ? (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$wpdb->prefix}hgs_me_qp WHERE dev=%s AND k='all' AND per NOT LIKE 'M%%'", $r->dev)) : 0);
        }
        return array_merge($s, $c[$r->dev]);
    }, 25, 2);
}
} }
if (function_exists('hgs_me_table') && function_exists('hgs_me2_wk')) hgs_me5_boot(); else add_action('after_setup_theme', 'hgs_me5_boot', 2);
