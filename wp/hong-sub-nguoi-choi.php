<?php
// Hong Sub - Nguoi choi (WPCode snippet rieng, chay CUNG snippet "Hong Sub VIP - may chu goi VIP").
// 12/12/2026, shop: "tao ho so ca nhan cho tung nguoi choi, he thong danh hieu, diem danh" + "nho cai danh hieu luon".
// Buoc 1: ho so theo MAY (ma may ngau nhien cua app, giong ma VIP), chua dang nhap Google/Apple.
//   - Ho so: ten hien thi, anh dai dien (chon trong bo hinh co san, khong tai anh len), danh hieu dang deo.
//   - Diem danh moi ngay (gio Viet Nam): +10 xu, ngay thu 7, 14, 21... lien tiep +50 xu.
//   - Choi: app tu cong don phut choi tren may, gui 1 lan khi dung (khong gui gi trong luc dang dich). 10 phut = 1 xu, toi da 30 xu/ngay.
//   - Bao cau dich sai: shop xac nhan o trang quan tri thi khach duoc +20 xu.
//   - Doi xu ra ngay VIP (khong co tren iPhone): 300 xu = 1 ngay, 1800 xu = 7 ngay. Cong vao ma VIP con han cua may, khong co thi tao ma moi.
//   - Cap do tinh theo tong xu da kiem (khong tru khi doi).
//   - Danh hieu: may chu tinh tu so lieu (chuoi diem danh, gio choi, so game, bao loi duoc xac nhan, xu, so ngay). Khach chon 1 danh hieu de hien.
// Khong luu gi ca nhan: khong ten that, khong so dien thoai, khong ma AI. Khong dem so cau dich.
// Xem va sua o trang Quan tri > Hong Sub VIP > Nguoi choi.

if (!defined('HGS_ME_CK')) define('HGS_ME_CK', 10);          // xu moi lan diem danh
if (!defined('HGS_ME_CK7')) define('HGS_ME_CK7', 50);        // xu ngay thu 7, 14, 21... lien tiep
if (!defined('HGS_ME_PLAY_MIN')) define('HGS_ME_PLAY_MIN', 10);  // so phut choi doi 1 xu
if (!defined('HGS_ME_PLAY_CAP')) define('HGS_ME_PLAY_CAP', 30);  // xu choi toi da moi ngay
if (!defined('HGS_ME_BAD_OK')) define('HGS_ME_BAD_OK', 20);  // xu khi bao loi dich duoc xac nhan
if (!defined('HGS_ME_BAD_DAY')) define('HGS_ME_BAD_DAY', 20); // so lan bao loi toi da moi ngay moi may
if (!defined('HGS_ME_TIER')) define('HGS_ME_TIER', 'VIP đổi Hóng Xu');
// 16/12/2026 (shop owner: "ok sua di"): xu farming. A script could make 30 fresh profiles per network a day, report 16 hours
// of play on each and turn the xu into VIP days or shop coupons. Now:
if (!defined('HGS_ME_NEW_IP')) define('HGS_ME_NEW_IP', 3);       // new profiles per network (IP) per day (was 30)
if (!defined('HGS_ME_PLAY_DAY')) define('HGS_ME_PLAY_DAY', 480); // play minutes credited per device per day (was 960 = 16 hours)
if (!defined('HGS_ME_X_DAYS')) define('HGS_ME_X_DAYS', 7);       // a profile exchanges xu (VIP days, coupons) only from this age
if (!defined('HGS_ME_REAL_DAYS')) define('HGS_ME_REAL_DAYS', 3); // ... and only after real use on this many different days

if (!function_exists('hgs_me_table')) {
    function hgs_me_table() {
        global $wpdb;
        $t = $wpdb->prefix . 'hgs_me';
        if (get_option('hgs_me_db') !== '1') {
            require_once ABSPATH . 'wp-admin/includes/upgrade.php';
            $c = $wpdb->get_charset_collate();
            dbDelta("CREATE TABLE $t (
  dev varchar(40) NOT NULL,
  name varchar(40) NOT NULL DEFAULT '',
  av varchar(16) NOT NULL DEFAULT '',
  title varchar(24) NOT NULL DEFAULT '',
  xu int(10) NOT NULL DEFAULT 0,
  xu_all int(10) unsigned NOT NULL DEFAULT 0,
  streak int(10) unsigned NOT NULL DEFAULT 0,
  streak_max int(10) unsigned NOT NULL DEFAULT 0,
  ck_last date NULL DEFAULT NULL,
  nck int(10) unsigned NOT NULL DEFAULT 0,
  mins int(10) unsigned NOT NULL DEFAULT 0,
  games text NULL,
  nbad int(10) unsigned NOT NULL DEFAULT 0,
  nbad_ok int(10) unsigned NOT NULL DEFAULT 0,
  pday char(10) NOT NULL DEFAULT '',
  pmin int(10) unsigned NOT NULL DEFAULT 0,
  pxu int(10) unsigned NOT NULL DEFAULT 0,
  plat varchar(10) NOT NULL DEFAULT '',
  created datetime NOT NULL,
  seen datetime NOT NULL,
  PRIMARY KEY  (dev),
  KEY xu_all (xu_all),
  KEY mins (mins)
) $c;");
            $l = $wpdb->prefix . 'hgs_me_log';
            dbDelta("CREATE TABLE $l (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  dev varchar(40) NOT NULL,
  at datetime NOT NULL,
  amt int(10) NOT NULL DEFAULT 0,
  why varchar(80) NOT NULL DEFAULT '',
  PRIMARY KEY  (id),
  KEY dev (dev,id)
) $c;");
            $b = $wpdb->prefix . 'hgs_me_bad';
            dbDelta("CREATE TABLE $b (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  dev varchar(40) NOT NULL,
  at datetime NOT NULL,
  game varchar(120) NOT NULL DEFAULT '',
  en text NULL,
  vi text NULL,
  fix text NULL,
  status tinyint(1) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY  (id),
  KEY status (status,id),
  KEY dev (dev)
) $c;");
            update_option('hgs_me_db', '1', false);
        }
        return $t;
    }
    function hgs_me_vn($f, $ts = null) {
        $n = new DateTime('@' . ($ts === null ? time() : (int) $ts));
        $n->setTimezone(new DateTimeZone('Asia/Ho_Chi_Minh'));
        return $n->format($f);
    }
    function hgs_me_dev($j) {
        $d = isset($j['dev']) ? (string) $j['dev'] : '';
        return preg_match('/^d[0-9a-f]{16,30}$/', $d) ? $d : '';
    }
    function hgs_me_err($code, $msg, $st) { return new WP_Error($code, $msg, array('status' => $st)); }

    // ---- doi xu: cac goi (sua o trang quan tri)
    function hgs_me_shop() {
        $s = get_option('hgs_me_shop', null);
        if (!is_array($s) || !$s) $s = array(array('id' => 'd1', 'days' => 1, 'xu' => 300), array('id' => 'd7', 'days' => 7, 'xu' => 1800));
        return $s;
    }

    // ---- cap do: tong xu da kiem. Cap n can 25*(n-1)^2 xu: cap 2 = 25, cap 3 = 100, cap 5 = 400, cap 10 = 2.025, cap 20 = 9.025
    function hgs_me_level($xa) {
        $lv = (int) floor(sqrt(max(0, (int) $xa) / 25)) + 1;
        $a = 25 * ($lv - 1) * ($lv - 1); $b = 25 * $lv * $lv;
        return array('lv' => $lv, 'from' => $a, 'to' => $b);
    }

    // ---- danh hieu. r = do hiem: 1 thuong, 2 hiem, 3 su thi, 4 huyen thoai. k = so lieu, n = muc can dat
    function hgs_me_titles() {
        return apply_filters('hgs_me_titles', array(
            array('id' => 'tanbinh', 'name' => 'Tân binh', 'r' => 1, 'k' => 'days', 'n' => 0, 'how' => 'Có hồ sơ Hóng Sub'),
            array('id' => 'chamchi', 'name' => 'Chăm chỉ', 'r' => 1, 'k' => 'streak', 'n' => 3, 'how' => 'Điểm danh 3 ngày liền'),
            array('id' => 'kyluat', 'name' => 'Kỷ luật thép', 'r' => 2, 'k' => 'streak', 'n' => 7, 'how' => 'Điểm danh 7 ngày liền'),
            array('id' => 'bentbi', 'name' => 'Bền bỉ', 'r' => 3, 'k' => 'streak', 'n' => 30, 'how' => 'Điểm danh 30 ngày liền'),
            array('id' => 'caythu', 'name' => 'Cày thủ', 'r' => 1, 'k' => 'hours', 'n' => 10, 'how' => 'Chơi 10 giờ với Hóng Sub'),
            array('id' => 'chienthan', 'name' => 'Chiến thần cày game', 'r' => 3, 'k' => 'hours', 'n' => 100, 'how' => 'Chơi 100 giờ với Hóng Sub'),
            array('id' => 'huyenthoai', 'name' => 'Huyền thoại Hóng Sub', 'r' => 4, 'k' => 'hours', 'n' => 500, 'how' => 'Chơi 500 giờ với Hóng Sub'),
            array('id' => 'suutam', 'name' => 'Nhà sưu tầm', 'r' => 2, 'k' => 'games', 'n' => 5, 'how' => 'Chơi 5 game khác nhau'),
            array('id' => 'dagame', 'name' => 'Phá đảo đa vũ trụ', 'r' => 3, 'k' => 'games', 'n' => 20, 'how' => 'Chơi 20 game khác nhau'),
            array('id' => 'thosan', 'name' => 'Thợ săn lỗi', 'r' => 2, 'k' => 'bad', 'n' => 3, 'how' => '3 lần báo câu dịch sai được shop xác nhận'),
            array('id' => 'thamtu', 'name' => 'Thám tử ngôn từ', 'r' => 4, 'k' => 'bad', 'n' => 20, 'how' => '20 lần báo câu dịch sai được shop xác nhận'),
            array('id' => 'daigia', 'name' => 'Đại gia Xu', 'r' => 3, 'k' => 'xu', 'n' => 5000, 'how' => 'Kiếm tổng cộng 5.000 Hóng Xu'),
            array('id' => 'laolang', 'name' => 'Lão làng', 'r' => 2, 'k' => 'days', 'n' => 90, 'how' => 'Dùng Hóng Sub 90 ngày'),
        ));   // buoc 2 (snippet Nguoi choi 2) them danh hieu moi qua bo loc nay
    }
    function hgs_me_stats($r) {
        $g = json_decode((string) $r->games, true);
        return apply_filters('hgs_me_stats', array('streak' => (int) $r->streak_max, 'hours' => floor((int) $r->mins / 60), 'games' => is_array($g) ? count($g) : 0, 'bad' => (int) $r->nbad_ok,
            'xu' => (int) $r->xu_all, 'days' => (int) floor((time() - strtotime($r->created . ' UTC')) / DAY_IN_SECONDS)), $r);
    }
    function hgs_me_owned($r) {
        $s = hgs_me_stats($r); $own = array();
        foreach (hgs_me_titles() as $x) if (isset($s[$x['k']]) && $s[$x['k']] >= $x['n']) $own[] = $x['id'];
        return $own;
    }

    function hgs_me_log($dev, $amt, $why) {
        global $wpdb;
        $wpdb->insert($wpdb->prefix . 'hgs_me_log', array('dev' => $dev, 'at' => gmdate('Y-m-d H:i:s'), 'amt' => (int) $amt, 'why' => mb_substr($why, 0, 80)));
    }
    // cong (hoac tru) xu, ghi so; cong thi tinh vao tong da kiem
    function hgs_me_add($dev, $amt, $why) {
        global $wpdb;
        $t = hgs_me_table();
        $amt = (int) $amt;
        if (!$amt) return;
        $wpdb->query($wpdb->prepare("UPDATE $t SET xu=xu+%d, xu_all=xu_all+%d WHERE dev=%s", $amt, max(0, $amt), $dev));
        hgs_me_log($dev, $amt, $why);
    }

    // ten mac dinh: "Game thủ" + 4 so tu ma may
    function hgs_me_defname($dev) { return 'Game thủ ' . sprintf('%04d', hexdec(substr(md5($dev), 0, 6)) % 10000); }
    // ten khach tu dat: 2-24 ky tu, bo link, bo so dien thoai, bo ky tu la
    function hgs_me_cleanname($s) {
        $s = wp_check_invalid_utf8((string) $s);
        $s = preg_replace('/[\x00-\x1F\x7F<>"\'`\\\\{}\[\]|]/u', '', $s);
        $s = preg_replace('/\s+/u', ' ', trim($s));
        if (preg_match('/(https?:|www\.|\.com|\.vn|\.net|t\.me|zalo|facebook|fb\.)/iu', $s)) return '';
        if (preg_match('/\d[\d .\-]{6,}\d/u', $s)) return '';   // so dien thoai
        $bad = (array) get_option('hgs_me_badwords', array());
        foreach ($bad as $w) { $w = trim((string) $w); if ($w !== '' && mb_stripos($s, $w) !== false) return ''; }
        $n = mb_strlen($s);
        return ($n >= 2 && $n <= 24) ? $s : '';
    }
    function hgs_me_avs() { return array('pad', 'sword', 'skull', 'crown', 'bolt', 'flame', 'ghost', 'star', 'moon', 'cat', 'helm', 'gem'); }

    function hgs_me_get_row($dev, $make, $plat = '') {
        global $wpdb;
        $t = hgs_me_table();
        $r = $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE dev=%s", $dev));
        if (!$r && $make) {
            $ipk = 'hgs_me_new_' . md5(isset($_SERVER['REMOTE_ADDR']) ? (string) $_SERVER['REMOTE_ADDR'] : '');
            if ((int) get_transient($ipk) >= HGS_ME_NEW_IP) return hgs_me_err('me_busy', 'Mạng này tạo nhiều hồ sơ quá, thử lại ngày mai.', 429);
            $now = gmdate('Y-m-d H:i:s');
            $wpdb->query($wpdb->prepare("INSERT IGNORE INTO $t (dev,name,av,title,games,plat,created,seen) VALUES (%s,%s,%s,%s,%s,%s,%s,%s)",
                $dev, hgs_me_defname($dev), 'pad', 'tanbinh', '{}', $plat, $now, $now));
            set_transient($ipk, (int) get_transient($ipk) + 1, DAY_IN_SECONDS);
            $r = $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE dev=%s", $dev));
        }
        return $r ? $r : hgs_me_err('me_none', 'Chưa có hồ sơ.', 404);
    }

    // 16/12/2026: "real use" = days on which the SERVER filed that this device translated a line (snippet "dem khach",
    // table hgs_use, tr=1; the day is stamped by the server, not sent by the app). The app reports play minutes itself, so
    // minutes cannot be the proof. A script can still ping, but each day of use costs a real calendar day.
    // Without the "dem khach" snippet nobody passes (closed rather than open).
    function hgs_me_real_days($dev) {
        global $wpdb;
        if (!function_exists('hgs_use_table')) return 0;
        return (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM " . hgs_use_table() . " WHERE d=%s AND tr=1", $dev));
    }
    // why this profile may not exchange xu yet ('' = it may)
    function hgs_me_xu_why($r) {
        if (time() - strtotime($r->created . ' UTC') < HGS_ME_X_DAYS * DAY_IN_SECONDS) return 'Hồ sơ cần dùng app ít nhất ' . HGS_ME_X_DAYS . ' ngày mới đổi được xu.';
        if (hgs_me_real_days($r->dev) < HGS_ME_REAL_DAYS) return 'Cần dịch game bằng Hóng Sub ít nhất ' . HGS_ME_REAL_DAYS . ' ngày khác nhau mới đổi được xu.';
        return '';
    }
    // 16/12/2026: most play minutes still creditable today: never more than the time since the server first saw this device
    // today (hgs_use.seen, Vietnam time, +5 minutes for the app's batching); a session that began yesterday: since midnight.
    // No record of the device at all: only the daily cap HGS_ME_PLAY_DAY.
    function hgs_me_play_room($dev, $pmin) {
        global $wpdb;
        $room = HGS_ME_PLAY_DAY - $pmin;
        if (!function_exists('hgs_use_table')) return $room;
        $tz = new DateTimeZone('Asia/Ho_Chi_Minh');
        $u = hgs_use_table();
        $seen = $wpdb->get_var($wpdb->prepare("SELECT seen FROM $u WHERE day=%s AND d=%s", hgs_me_vn('Y-m-d'), $dev));
        if (!$seen && $wpdb->get_var($wpdb->prepare("SELECT 1 FROM $u WHERE day=%s AND d=%s", hgs_me_vn('Y-m-d', time() - DAY_IN_SECONDS), $dev)))
            $seen = hgs_me_vn('Y-m-d') . ' 00:00:00';
        if ($seen) $room = min($room, (int) floor((time() - (new DateTime($seen, $tz))->getTimestamp()) / 60) + 5 - $pmin);
        return $room;
    }

    // ho so gui ve app
    function hgs_me_out($r, $extra = array()) {
        global $wpdb;
        $today = hgs_me_vn('Y-m-d');
        $lv = hgs_me_level($r->xu_all);
        $own = hgs_me_owned($r);
        $st = hgs_me_stats($r);
        $titles = array();
        foreach (hgs_me_titles() as $x) $titles[] = array('id' => $x['id'], 'name' => $x['name'], 'r' => $x['r'], 'how' => $x['how'], 'own' => in_array($x['id'], $own, true) ? 1 : 0,
            'have' => min((int) (isset($st[$x['k']]) ? $st[$x['k']] : 0), (int) $x['n']), 'need' => (int) $x['n']);
        $log = $wpdb->get_results($wpdb->prepare("SELECT at, amt, why FROM {$wpdb->prefix}hgs_me_log WHERE dev=%s ORDER BY id DESC LIMIT 12", $r->dev), ARRAY_A);
        foreach ($log as $i => $x) $log[$i] = array('t' => strtotime($x['at'] . ' UTC') * 1000, 'amt' => (int) $x['amt'], 'why' => $x['why']);
        $ckToday = $r->ck_last === $today;
        $yest = hgs_me_vn('Y-m-d', time() - DAY_IN_SECONDS);
        $streak = ($ckToday || $r->ck_last === $yest) ? (int) $r->streak : 0;   // bo 1 ngay la chuoi ve 0
        $next = $streak + ($ckToday ? 1 : 1);
        $g = json_decode((string) $r->games, true); if (!is_array($g)) $g = array();
        arsort($g);
        $top = array(); foreach (array_slice($g, 0, 5, true) as $k => $m) $top[] = array('g' => (string) $k, 'h' => round($m / 60, 1));
        return apply_filters('hgs_me_out', array_merge(array('ok' => true, 'name' => $r->name, 'av' => $r->av ? $r->av : 'pad', 'title' => in_array($r->title, $own, true) ? $r->title : 'tanbinh',
            'xu' => (int) $r->xu, 'xuAll' => (int) $r->xu_all, 'lv' => $lv['lv'], 'lvFrom' => $lv['from'], 'lvTo' => $lv['to'],
            'streak' => $streak, 'streakMax' => (int) $r->streak_max, 'ck' => $ckToday ? 1 : 0, 'nck' => (int) $r->nck,
            'ckXu' => ($next % 7 === 0) ? HGS_ME_CK7 : HGS_ME_CK, 'ck7' => HGS_ME_CK7, 'ckBase' => HGS_ME_CK,
            'hours' => round((int) $r->mins / 60, 1), 'games' => count($g), 'top' => $top, 'bad' => (int) $r->nbad_ok,
            'since' => strtotime($r->created . ' UTC') * 1000, 'titles' => $titles, 'avs' => hgs_me_avs(), 'log' => $log,
            'rules' => array('play' => HGS_ME_PLAY_MIN, 'playCap' => HGS_ME_PLAY_CAP, 'badOk' => HGS_ME_BAD_OK),
            'shop' => hgs_me_shop()), $extra), $r);
    }

    function hgs_me_rest_get(WP_REST_Request $q) {
        global $wpdb;
        $j = $q->get_json_params(); if (!is_array($j)) $j = array();
        $dev = hgs_me_dev($j); if (!$dev) return hgs_me_err('me_bad', 'Thiếu mã máy.', 400);
        $p = isset($j['p']) && in_array($j['p'], array('win', 'mac', 'android', 'ios', 'web'), true) ? $j['p'] : '';
        $r = hgs_me_get_row($dev, true, $p); if (is_wp_error($r)) return $r;
        $wpdb->query($wpdb->prepare("UPDATE " . hgs_me_table() . " SET seen=%s, plat=IF(%s='',plat,%s) WHERE dev=%s", gmdate('Y-m-d H:i:s'), $p, $p, $dev));
        return hgs_me_out($r);
    }

    function hgs_me_rest_save(WP_REST_Request $q) {
        global $wpdb;
        $j = $q->get_json_params(); if (!is_array($j)) $j = array();
        $dev = hgs_me_dev($j); if (!$dev) return hgs_me_err('me_bad', 'Thiếu mã máy.', 400);
        $r = hgs_me_get_row($dev, true); if (is_wp_error($r)) return $r;
        $set = array();
        if (isset($j['name'])) {
            $n = hgs_me_cleanname($j['name']);
            if ($n === '') return hgs_me_err('me_name', 'Tên cần 2 đến 24 ký tự, không có link, số điện thoại hay từ không phù hợp.', 400);
            $set['name'] = $n;
        }
        if (isset($j['av'])) { $a = (string) $j['av']; if (in_array($a, hgs_me_avs(), true)) $set['av'] = $a; }
        if (isset($j['title'])) {
            $ti = (string) $j['title'];
            if (!in_array($ti, hgs_me_owned($r), true)) return hgs_me_err('me_title', 'Bạn chưa mở khóa danh hiệu này.', 400);
            $set['title'] = $ti;
        }
        if ($set) $wpdb->update(hgs_me_table(), $set, array('dev' => $dev));
        return hgs_me_out(hgs_me_get_row($dev, false));
    }

    function hgs_me_rest_checkin(WP_REST_Request $q) {
        global $wpdb;
        $t = hgs_me_table();
        $j = $q->get_json_params(); if (!is_array($j)) $j = array();
        $dev = hgs_me_dev($j); if (!$dev) return hgs_me_err('me_bad', 'Thiếu mã máy.', 400);
        $r = hgs_me_get_row($dev, true); if (is_wp_error($r)) return $r;
        $today = hgs_me_vn('Y-m-d');
        if ($r->ck_last === $today) return hgs_me_out($r, array('got' => 0));
        $yest = hgs_me_vn('Y-m-d', time() - DAY_IN_SECONDS);
        $streak = $r->ck_last === $yest ? (int) $r->streak + 1 : 1;
        // chi 1 lan moi ngay, du app gui 2 lan cung luc
        $n = $wpdb->query($wpdb->prepare("UPDATE $t SET ck_last=%s, streak=%d, streak_max=GREATEST(streak_max,%d), nck=nck+1 WHERE dev=%s AND (ck_last IS NULL OR ck_last<>%s)",
            $today, $streak, $streak, $dev, $today));
        $got = 0;
        if ($n) {
            $got = ($streak % 7 === 0) ? HGS_ME_CK7 : HGS_ME_CK;
            hgs_me_add($dev, $got, $streak % 7 === 0 ? 'Điểm danh ngày thứ ' . $streak . ' liên tiếp' : 'Điểm danh');
        }
        return hgs_me_out(hgs_me_get_row($dev, false), array('got' => $got));
    }

    // app gui khi dung choi: {min: phut, games: {"Ten game": phut}}. Moi lan toi da 6 gio, moi ngay tinh toi da 8 gio (16/12/2026, truoc la 16 gio).
    function hgs_me_rest_play(WP_REST_Request $q) {
        global $wpdb;
        $t = hgs_me_table();
        $j = $q->get_json_params(); if (!is_array($j)) $j = array();
        $dev = hgs_me_dev($j); if (!$dev) return hgs_me_err('me_bad', 'Thiếu mã máy.', 400);
        $r = hgs_me_get_row($dev, true); if (is_wp_error($r)) return $r;
        $min = max(0, min(360, (int) (isset($j['min']) ? $j['min'] : 0)));
        $today = hgs_me_vn('Y-m-d');
        $pmin = $r->pday === $today ? (int) $r->pmin : 0;
        $pxu = $r->pday === $today ? (int) $r->pxu : 0;
        $min = max(0, min($min, hgs_me_play_room($dev, $pmin)));   // 16/12/2026: was 960 - $pmin
        if (!$min) return hgs_me_out($r, array('got' => 0));
        $g = json_decode((string) $r->games, true); if (!is_array($g)) $g = array();
        $in = isset($j['games']) && is_array($j['games']) ? $j['games'] : array();
        $left = $min; $gd = array();
        foreach ($in as $name => $m) {
            $name = mb_substr(trim(preg_replace('/[\x00-\x1F<>"]/u', '', (string) $name)), 0, 80);
            $m = max(0, min((int) $m, $left));
            if ($name === '' || !$m) continue;
            if (!isset($g[$name]) && count($g) >= 300) continue;
            $g[$name] = (isset($g[$name]) ? (int) $g[$name] : 0) + $m;
            $gd[$name] = (isset($gd[$name]) ? $gd[$name] : 0) + $m;
            $left -= $m;
        }
        $xu = (int) floor(($pmin + $min) / HGS_ME_PLAY_MIN) - (int) floor($pmin / HGS_ME_PLAY_MIN);
        $xu = max(0, min($xu, HGS_ME_PLAY_CAP - $pxu));
        $wpdb->query($wpdb->prepare("UPDATE $t SET mins=mins+%d, games=%s, pday=%s, pmin=%d, pxu=%d, seen=%s WHERE dev=%s",
            $min, wp_json_encode($g, JSON_UNESCAPED_UNICODE), $today, $pmin + $min, $pxu + $xu, gmdate('Y-m-d H:i:s'), $dev));
        if ($xu) hgs_me_add($dev, $xu, 'Chơi ' . $min . ' phút');
        do_action('hgs_me_played', $dev, $min, $gd);   // buoc 2: bang xep hang tuan, theo game, thuong moi ban
        return hgs_me_out(hgs_me_get_row($dev, false), array('got' => $xu));
    }

    // bao cau dich sai: cau tieng Anh, cau Viet dang hien, cau khach de nghi (khong bat buoc), ten game
    function hgs_me_rest_bad(WP_REST_Request $q) {
        global $wpdb;
        $t = hgs_me_table();
        $b = $wpdb->prefix . 'hgs_me_bad';
        $j = $q->get_json_params(); if (!is_array($j)) $j = array();
        $dev = hgs_me_dev($j); if (!$dev) return hgs_me_err('me_bad', 'Thiếu mã máy.', 400);
        $r = hgs_me_get_row($dev, true); if (is_wp_error($r)) return $r;
        $cl = function ($s, $n) { return mb_substr(trim(wp_check_invalid_utf8((string) $s)), 0, $n); };
        $en = $cl(isset($j['en']) ? $j['en'] : '', 600); $vi = $cl(isset($j['vi']) ? $j['vi'] : '', 600);
        if ($en === '' && $vi === '') return hgs_me_err('me_bad', 'Chưa có câu nào để báo.', 400);
        $since = gmdate('Y-m-d H:i:s', time() - DAY_IN_SECONDS);
        if ((int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM $b WHERE dev=%s AND at>%s", $dev, $since)) >= HGS_ME_BAD_DAY)
            return hgs_me_err('me_much', 'Hôm nay bạn đã báo nhiều câu rồi, mai báo tiếp nhé.', 429);
        if ($wpdb->get_var($wpdb->prepare("SELECT id FROM $b WHERE dev=%s AND en=%s AND vi=%s LIMIT 1", $dev, $en, $vi))) return array('ok' => true, 'dup' => 1);
        $wpdb->insert($b, array('dev' => $dev, 'at' => gmdate('Y-m-d H:i:s'), 'game' => $cl(isset($j['game']) ? $j['game'] : '', 120), 'en' => $en, 'vi' => $vi,
            'fix' => $cl(isset($j['fix']) ? $j['fix'] : '', 600), 'status' => 0));
        $wpdb->query($wpdb->prepare("UPDATE $t SET nbad=nbad+1 WHERE dev=%s", $dev));
        return array('ok' => true, 'xu' => HGS_ME_BAD_OK);
    }

    // doi xu ra ngay VIP. Khong co tren iPhone (app iPhone khong ban gi) va ban CH Play cu khong ban VIP.
    function hgs_me_rest_redeem(WP_REST_Request $q) {
        global $wpdb;
        $t = hgs_me_table();
        $j = $q->get_json_params(); if (!is_array($j)) $j = array();
        $dev = hgs_me_dev($j); if (!$dev) return hgs_me_err('me_bad', 'Thiếu mã máy.', 400);
        if ((isset($j['p']) && $j['p'] === 'ios') || get_option('hgs_me_shop_on', '1') !== '1') return hgs_me_err('me_shop_off', 'Chưa mở đổi xu trên bản này.', 409);
        if (!function_exists('hgs_vip_table')) return hgs_me_err('me_shop_off', 'Chưa mở đổi xu.', 409);
        $opt = null; foreach (hgs_me_shop() as $x) if ($x['id'] === (isset($j['opt']) ? (string) $j['opt'] : '')) $opt = $x;
        if (!$opt) return hgs_me_err('me_bad', 'Không có gói đổi này.', 400);
        $r = hgs_me_get_row($dev, false); if (is_wp_error($r)) return $r;
        $why = hgs_me_xu_why($r); if ($why !== '') return hgs_me_err('me_young', $why, 409);   // 16/12/2026
        // tru xu truoc (chi tru khi con du), roi moi cap ngay
        $n = $wpdb->query($wpdb->prepare("UPDATE $t SET xu=xu-%d WHERE dev=%s AND xu>=%d", (int) $opt['xu'], $dev, (int) $opt['xu']));
        if (!$n) return hgs_me_err('me_poor', 'Chưa đủ xu. Cần ' . number_format((int) $opt['xu'], 0, ',', '.') . ' xu.', 409);
        $v = hgs_vip_table(); $now = time(); $secs = (int) $opt['days'] * DAY_IN_SECONDS;
        $cur = $wpdb->get_row($wpdb->prepare("SELECT * FROM $v WHERE dev=%s AND off=0 AND quota=0 AND expires > UTC_TIMESTAMP() AND tier<>%s ORDER BY expires DESC LIMIT 1", $dev, HGS_VIP_TRIAL_TIER));
        if ($cur) {
            $wpdb->query($wpdb->prepare("UPDATE $v SET days=days+%d, expires=DATE_ADD(expires, INTERVAL %d SECOND) WHERE id=%d", (int) $opt['days'], $secs, $cur->id));
            $code = $cur->code; $until = strtotime($cur->expires . ' UTC') + $secs;
        } else {
            $code = '';
            for ($try = 0; $try < 6 && $code === ''; $try++) {
                $c = hgs_vip_new_code();
                if ($wpdb->insert($v, array('code' => $c, 'note' => 'Đổi ' . (int) $opt['xu'] . ' Hóng Xu', 'days' => (int) $opt['days'], 'dev' => $dev, 'tier' => HGS_ME_TIER, 'lim' => 0, 'hint' => 1,
                    'created' => gmdate('Y-m-d H:i:s', $now), 'activated' => gmdate('Y-m-d H:i:s', $now), 'expires' => gmdate('Y-m-d H:i:s', $now + $secs)))) $code = $c;
            }
            $until = $now + $secs;
            if ($code === '') {   // khong tao duoc ma: tra xu lai
                $wpdb->query($wpdb->prepare("UPDATE $t SET xu=xu+%d WHERE dev=%s", (int) $opt['xu'], $dev));
                return hgs_me_err('me_busy', 'Chưa đổi được, thử lại sau. Xu vẫn còn nguyên.', 500);
            }
        }
        hgs_me_log($dev, -(int) $opt['xu'], 'Đổi ' . (int) $opt['days'] . ' ngày VIP');
        return hgs_me_out(hgs_me_get_row($dev, false), array('code' => $code, 'until' => $until * 1000, 'days' => (int) $opt['days']));
    }

    // ---- /me/del {dev, sure: 1}: the player deletes the profile from the app
    // 17/12/2026 (shop owner: "đợi làm nút đi"; App Store guideline 5.1.1(v): an app that keeps a profile lets its owner
    // delete it in the app). Everything filed under this device's profile goes: the profile row, the xu history,
    // check-ins, play time per week and per game, wrong-line reports, the invite code, votes, game suggestions, the
    // records of coupons, quests, gifts given and received, reports about the picture, the uploaded picture file; and on
    // the chat server (hgs_chat_admin_call /admin/purge) friends, requests, private conversations, room messages and
    // the player's own block list.
    //   - The chat server goes FIRST and the website only after it said ok: the player's public code (pid) is made from
    //     the device code, so a profile made again on the same device gets the same pid, and friends and messages left
    //     on the chat server would come back to it. If the chat server does not answer, nothing is deleted and the app
    //     says to try again.
    //   - Other players' rows that only name this device (who invited them) keep the row, without the name.
    //   - Not the profile, so not touched: the anonymous daily count (snippet "dem khach") and a VIP code of the device.
    //   - A discount coupon already exchanged is the customer's and keeps working at the shop until it expires; the
    //     note on it loses the player's name and device code, and the app no longer lists it.
    //   - sure must be 1: a stray call deletes nothing. A device without a profile gets ok all the same.
    //   - The app may open the profile again afterwards: that makes a new, empty one (the limits on new profiles apply).
    function hgs_me_rest_del(WP_REST_Request $q) {
        global $wpdb;
        $j = $q->get_json_params(); if (!is_array($j)) $j = array();
        $dev = hgs_me_dev($j); if (!$dev) return hgs_me_err('me_bad', 'Thiếu mã máy.', 400);
        if (!isset($j['sure']) || (int) $j['sure'] !== 1) return hgs_me_err('me_bad', 'Chưa xác nhận xóa hồ sơ.', 400);
        $t = hgs_me_table(); $p = $wpdb->prefix;
        $r = $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE dev=%s", $dev));
        $pid = $r && isset($r->pid) && $r->pid !== '' ? (string) $r->pid : substr(md5($dev . '|' . wp_salt('auth')), 0, 10);
        if (function_exists('hgs_chat_admin_call')) {
            $c = hgs_chat_admin_call('/admin/purge', array('pid' => $pid));
            if (empty($c['ok'])) return hgs_me_err('me_busy', 'Máy chủ chat chưa trả lời nên chưa xóa được, thử lại sau nhé. Hồ sơ vẫn còn nguyên.', 503);
        }
        if ($r && isset($r->pic) && $r->pic !== '' && function_exists('hgs_me3_dir')) { $d = hgs_me3_dir(); @unlink($d[0] . '/' . basename($r->pic)); }
        $has = function ($n) use ($wpdb, $p) { return $wpdb->get_var($wpdb->prepare('SHOW TABLES LIKE %s', $wpdb->esc_like($p . $n))) === $p . $n; };
        if ($has('hgs_me_cp') && function_exists('wc_get_coupon_id_by_code') && class_exists('WC_Coupon')) {
            foreach ($wpdb->get_col($wpdb->prepare("SELECT code FROM {$p}hgs_me_cp WHERE dev=%s", $dev)) as $code) {
                try { $cid = wc_get_coupon_id_by_code($code); if ($cid) { $wc = new WC_Coupon($cid); $wc->set_description('Hóng Sub: phiếu đổi bằng Hóng Xu (hồ sơ đã xóa)'); $wc->save(); } }
                catch (Exception $e) { /* the coupon stays as it is */ }
            }
        }
        foreach (array('hgs_me_log', 'hgs_me_bad', 'hgs_me_wk', 'hgs_me_gm', 'hgs_me_vote', 'hgs_me_sugg', 'hgs_me_cp', 'hgs_me_qp', 'hgs_me_ref') as $n)
            if ($has($n)) $wpdb->query($wpdb->prepare("DELETE FROM {$p}{$n} WHERE dev=%s", $dev));
        if ($has('hgs_me_ref')) $wpdb->query($wpdb->prepare("UPDATE {$p}hgs_me_ref SET ref_by='' WHERE ref_by=%s", $dev));
        if ($has('hgs_me_gift')) $wpdb->query($wpdb->prepare("DELETE FROM {$p}hgs_me_gift WHERE fdev=%s OR tdev=%s", $dev, $dev));
        if ($has('hgs_me_rep')) $wpdb->query($wpdb->prepare("DELETE FROM {$p}hgs_me_rep WHERE pid=%s OR dev=%s", $pid, $dev));
        $wpdb->query($wpdb->prepare("DELETE FROM $t WHERE dev=%s", $dev));
        return array('ok' => true, 'gone' => 1);
    }

    add_action('rest_api_init', function () {
        foreach (array('' => 'hgs_me_rest_get', '/save' => 'hgs_me_rest_save', '/checkin' => 'hgs_me_rest_checkin', '/play' => 'hgs_me_rest_play',
            '/bad' => 'hgs_me_rest_bad', '/redeem' => 'hgs_me_rest_redeem', '/del' => 'hgs_me_rest_del') as $p => $cb)
            register_rest_route('hgs-sub/v1', '/me' . $p, array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => $cb));
    });

    // ================= trang quan tri: Hong Sub VIP > Nguoi choi
    add_action('admin_post_hgs_me', function () {
        global $wpdb;
        if (!current_user_can('manage_options')) wp_die('no');
        check_admin_referer('hgs_me');
        $t = hgs_me_table(); $b = $wpdb->prefix . 'hgs_me_bad';
        $do = isset($_POST['do']) ? sanitize_key($_POST['do']) : '';
        $id = isset($_POST['id']) ? (int) $_POST['id'] : 0;
        $dev = isset($_POST['dev']) ? preg_replace('/[^a-f0-9d]/', '', (string) $_POST['dev']) : '';
        $msg = '';
        if ($do === 'ok' || $do === 'no') {
            $row = $wpdb->get_row($wpdb->prepare("SELECT * FROM $b WHERE id=%d AND status=0", $id));
            if ($row) {
                $wpdb->update($b, array('status' => $do === 'ok' ? 1 : 2), array('id' => $id));
                if ($do === 'ok') {
                    $wpdb->query($wpdb->prepare("UPDATE $t SET nbad_ok=nbad_ok+1 WHERE dev=%s", $row->dev));
                    hgs_me_add($row->dev, HGS_ME_BAD_OK, 'Báo câu dịch sai được xác nhận');
                    $msg = 'Đã xác nhận, khách được +' . HGS_ME_BAD_OK . ' xu. Nhớ sửa câu đó trong kho dịch chung.';
                } else $msg = 'Đã bỏ qua báo lỗi.';
            }
        } elseif ($do === 'xu' && $dev) {
            $n = (int) (isset($_POST['n']) ? $_POST['n'] : 0);
            if ($n) { hgs_me_add($dev, $n, $n > 0 ? 'Shop tặng xu' : 'Shop trừ xu'); $msg = 'Đã ' . ($n > 0 ? 'cộng ' : 'trừ ') . abs($n) . ' xu.'; }
        } elseif ($do === 'name' && $dev) {
            $wpdb->update($t, array('name' => hgs_me_defname($dev)), array('dev' => $dev)); $msg = 'Đã đổi tên về tên mặc định.';
        } elseif ($do === 'set') {
            update_option('hgs_me_shop_on', !empty($_POST['shop']) ? '1' : '0', false);
            $sh = array();
            foreach (array('d1', 'd7') as $k) {
                $d = (int) (isset($_POST['days_' . $k]) ? $_POST['days_' . $k] : 0); $x = (int) (isset($_POST['xu_' . $k]) ? $_POST['xu_' . $k] : 0);
                if ($d > 0 && $x > 0) $sh[] = array('id' => $k, 'days' => $d, 'xu' => $x);
            }
            if ($sh) update_option('hgs_me_shop', $sh, false);
            $bw = array_filter(array_map('trim', explode("\n", isset($_POST['bad']) ? wp_unslash($_POST['bad']) : '')), 'strlen');
            update_option('hgs_me_badwords', array_values($bw), false);
            $msg = 'Đã lưu.';
        }
        wp_safe_redirect(admin_url('admin.php?page=hgs-me' . ($msg ? '&msg=' . rawurlencode($msg) : ''))); exit;
    });

    add_action('admin_menu', function () {
        add_submenu_page('hgs-vip', 'Người chơi', 'Người chơi', 'manage_options', 'hgs-me', function () {
            global $wpdb;
            if (!current_user_can('manage_options')) return;
            $t = hgs_me_table(); $b = $wpdb->prefix . 'hgs_me_bad';
            $f = function ($do, $id, $dev, $label, $extra = '') {
                return '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '" style="display:inline">' . wp_nonce_field('hgs_me', '_wpnonce', true, false)
                    . '<input type="hidden" name="action" value="hgs_me"><input type="hidden" name="do" value="' . esc_attr($do) . '"><input type="hidden" name="id" value="' . (int) $id . '"><input type="hidden" name="dev" value="' . esc_attr($dev) . '">'
                    . $extra . '<button class="button button-small">' . esc_html($label) . '</button></form> ';
            };
            echo '<div class="wrap"><h1>Hóng Sub - Người chơi</h1><p>Hồ sơ theo máy: tên, danh hiệu, điểm danh, Hóng Xu, giờ chơi. Báo câu dịch sai của khách ở dưới, xác nhận thì khách được +' . HGS_ME_BAD_OK . ' xu.</p>';
            if (!empty($_GET['msg'])) echo '<div class="notice notice-info"><p>' . esc_html(wp_unslash(rawurldecode($_GET['msg']))) . '</p></div>';
            $nP = (int) $wpdb->get_var("SELECT COUNT(*) FROM $t");
            $today = hgs_me_vn('Y-m-d');
            $nCk = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM $t WHERE ck_last=%s", $today));
            echo '<p><b>' . number_format($nP, 0, ',', '.') . '</b> hồ sơ · <b>' . $nCk . '</b> máy điểm danh hôm nay.</p>';
            // bao loi
            $rows = $wpdb->get_results("SELECT b.*, m.name FROM $b b LEFT JOIN $t m ON m.dev=b.dev WHERE b.status=0 ORDER BY b.id DESC LIMIT 100");
            echo '<h2>Báo câu dịch sai đang chờ (' . count($rows) . ')</h2><table class="widefat striped"><thead><tr><th>Lúc</th><th>Người báo</th><th>Game</th><th>Tiếng Anh</th><th>Đang dịch</th><th>Khách đề nghị</th><th></th></tr></thead><tbody>';
            foreach ($rows as $r) echo '<tr><td>' . esc_html(hgs_me_vn('H:i d/m', strtotime($r->at . ' UTC'))) . '</td><td>' . esc_html($r->name) . '</td><td>' . esc_html($r->game) . '</td><td>' . esc_html($r->en) . '</td><td>' . esc_html($r->vi) . '</td><td>' . esc_html($r->fix) . '</td><td>'
                . $f('ok', $r->id, '', 'Đúng là sai (+' . HGS_ME_BAD_OK . ' xu)') . $f('no', $r->id, '', 'Bỏ qua') . '</td></tr>';
            if (!$rows) echo '<tr><td colspan="7">Chưa có báo lỗi nào đang chờ.</td></tr>';
            echo '</tbody></table>';
            // nguoi choi
            $q = isset($_GET['q']) ? sanitize_text_field(wp_unslash($_GET['q'])) : '';
            echo '<h2>Người chơi</h2><form method="get"><input type="hidden" name="page" value="hgs-me"><input name="q" value="' . esc_attr($q) . '" placeholder="Tìm tên hoặc mã máy"> <button class="button">Tìm</button></form>';
            $ps = $q !== '' ? $wpdb->get_results($wpdb->prepare("SELECT * FROM $t WHERE name LIKE %s OR dev=%s ORDER BY xu_all DESC LIMIT 100", '%' . $wpdb->esc_like($q) . '%', $q))
                : $wpdb->get_results("SELECT * FROM $t ORDER BY seen DESC LIMIT 100");
            echo '<table class="widefat striped" style="margin-top:8px"><thead><tr><th>Tên</th><th>Cấp</th><th>Xu (đã kiếm)</th><th>Chuỗi điểm danh</th><th>Giờ chơi</th><th>Nền tảng</th><th>Mã máy</th><th></th></tr></thead><tbody>';
            foreach ($ps as $r) { $lv = hgs_me_level($r->xu_all);
                echo '<tr><td>' . esc_html($r->name) . '</td><td>' . $lv['lv'] . '</td><td>' . (int) $r->xu . ' (' . (int) $r->xu_all . ')</td><td>' . (int) $r->streak . ' (cao nhất ' . (int) $r->streak_max . ')</td><td>' . round($r->mins / 60, 1) . '</td><td>' . esc_html($r->plat) . '</td><td><code>' . esc_html($r->dev) . '</code></td><td>'
                    . $f('xu', 0, $r->dev, 'Cộng/trừ xu', '<input name="n" type="number" style="width:70px" placeholder="+50"> ') . $f('name', 0, $r->dev, 'Đổi tên về mặc định') . '</td></tr>'; }
            echo '</tbody></table>';
            // cai dat
            $sh = array(); foreach (hgs_me_shop() as $x) $sh[$x['id']] = $x;
            echo '<h2>Đổi xu</h2><form method="post" action="' . esc_url(admin_url('admin-post.php')) . '" style="background:#fff;border:1px solid #dcdcde;padding:12px 16px;max-width:760px">' . wp_nonce_field('hgs_me', '_wpnonce', true, false)
                . '<input type="hidden" name="action" value="hgs_me"><input type="hidden" name="do" value="set">'
                . '<p><label><input type="checkbox" name="shop" value="1"' . checked(get_option('hgs_me_shop_on', '1') === '1', true, false) . '> Cho khách đổi xu ra ngày VIP (không có trên iPhone)</label></p>';
            foreach (array('d1', 'd7') as $k) echo '<p>Gói ' . $k . ': <input type="number" name="days_' . $k . '" value="' . (isset($sh[$k]) ? (int) $sh[$k]['days'] : '') . '" style="width:70px"> ngày VIP = <input type="number" name="xu_' . $k . '" value="' . (isset($sh[$k]) ? (int) $sh[$k]['xu'] : '') . '" style="width:90px"> xu</p>';
            echo '<p>Từ cấm đặt tên (mỗi dòng một từ):<br><textarea name="bad" rows="4" style="width:320px">' . esc_textarea(implode("\n", (array) get_option('hgs_me_badwords', array()))) . '</textarea></p>'
                . '<p>Cách kiếm xu: điểm danh +' . HGS_ME_CK . ' (ngày thứ 7 liên tiếp +' . HGS_ME_CK7 . '), chơi ' . HGS_ME_PLAY_MIN . ' phút +1 (tối đa ' . HGS_ME_PLAY_CAP . '/ngày), báo lỗi được xác nhận +' . HGS_ME_BAD_OK . '.</p>'
                . '<button class="button button-primary">Lưu</button></form></div>';
        });
    }, 20);
}
