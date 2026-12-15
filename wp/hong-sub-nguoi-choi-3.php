<?php
// Hong Sub - Nguoi choi 3 (WPCode snippet rieng, chay CUNG snippet "Hong Sub - Nguoi choi" va "Nguoi choi 2").
// 13/12/2026, shop: "Cho nguoi choi dc tai anh tu thiet bi lam avatar", "khach da mua goi VIP cho avatar hien dep len",
// "them khung cao cap cho avatar", "co the an vao ho so tung game thu", "giam game Viet hoa mien phi xuong con 10 game",
// "ban len thu vai game chua co" (binh chon).
//   - Anh dai dien tu may: app thu nho anh 256x256 roi gui len, may chu ve lai thanh JPEG 256x256 (bo het thong tin trong anh),
//     luu o wp-content/uploads/hgs-av/. Moi may doi anh toi da 6 lan/ngay. Khach bao anh khong phu hop: 3 nguoi bao thi an anh,
//     shop xem va go anh o Quan tri > Hong Sub VIP > Anh dai dien.
//   - Khung avatar: khung theo cap (cap 5, 10, 15) va khung cao cap cho khach da mua goi VIP (13/12: them cap 1/5/10/15/20). Khach VIP chua chon khung thi
//     tu co khung Hoang kim va vuong mien.
//   - Ho so cong khai: moi ho so co ma cong khai (pid, 10 ky tu) thay cho ma may; bam vao nguoi tren bang xep hang de xem.
//   - Mot lan khi snippet chay: thu vien mien phi giu 10 game dau danh sach (danh sach cu luu lai trong hgs_kho_free_cu),
//     them vai game chua Viet hoa vao binh chon (khi danh sach binh chon con trong).
// Khong dem so cau dich.

if (!defined('HGS_ME_AV_DAY')) define('HGS_ME_AV_DAY', 6);   // so lan doi anh moi ngay
if (!defined('HGS_ME_AV_REP')) define('HGS_ME_AV_REP', 3);   // so nguoi bao thi an anh

if (!function_exists('hgs_me3_boot')) { function hgs_me3_boot() {
if (function_exists('hgs_me_table') && !function_exists('hgs_me3_db')) {
    function hgs_me3_db() {
        global $wpdb;
        if (get_option('hgs_me3_db') === '1') return;
        $t = hgs_me_table(); $p = $wpdb->prefix;
        $cols = $wpdb->get_col("SHOW COLUMNS FROM $t", 0);
        if (!in_array('pic', $cols, true)) $wpdb->query("ALTER TABLE $t ADD COLUMN pic varchar(80) NOT NULL DEFAULT ''");
        if (!in_array('fr', $cols, true)) $wpdb->query("ALTER TABLE $t ADD COLUMN fr varchar(16) NOT NULL DEFAULT ''");
        if (!in_array('pid', $cols, true)) { $wpdb->query("ALTER TABLE $t ADD COLUMN pid varchar(12) NOT NULL DEFAULT ''"); $wpdb->query("ALTER TABLE $t ADD INDEX pid (pid)"); }
        if (!in_array('pic_off', $cols, true)) $wpdb->query("ALTER TABLE $t ADD COLUMN pic_off tinyint(1) unsigned NOT NULL DEFAULT 0");
        require_once ABSPATH . 'wp-admin/includes/upgrade.php';
        $c = $wpdb->get_charset_collate();
        dbDelta("CREATE TABLE {$p}hgs_me_rep (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  pid varchar(12) NOT NULL,
  pic varchar(80) NOT NULL DEFAULT '',
  dev varchar(40) NOT NULL,
  at datetime NOT NULL,
  status tinyint(1) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY  (id),
  UNIQUE KEY one (pid,pic,dev),
  KEY status (status,id)
) $c;");
        $cols = $wpdb->get_col("SHOW COLUMNS FROM $t", 0);
        if (in_array('pic', $cols, true) && in_array('fr', $cols, true) && in_array('pid', $cols, true) && in_array('pic_off', $cols, true)) update_option('hgs_me3_db', '1', false);
    }
    function hgs_me3_ok() { hgs_me3_db(); return get_option('hgs_me3_db') === '1'; }

    // ma cong khai cua ho so (khong lo ma may)
    function hgs_me3_pid($dev, $pid = '') {
        global $wpdb;
        if ($pid !== '' && $pid !== null) return $pid;
        $pid = substr(md5($dev . '|' . wp_salt('auth')), 0, 10);
        $wpdb->query($wpdb->prepare("UPDATE " . hgs_me_table() . " SET pid=%s WHERE dev=%s AND pid=''", $pid, $dev));
        return $pid;
    }
    function hgs_me3_dir() { $u = wp_upload_dir(); return array(trailingslashit($u['basedir']) . 'hgs-av', trailingslashit($u['baseurl']) . 'hgs-av'); }
    function hgs_me3_pic_url($r) {
        if (empty($r->pic) || !empty($r->pic_off)) return '';
        $d = hgs_me3_dir(); return $d[1] . '/' . rawurlencode($r->pic);
    }

    // may dang co goi VIP da mua (khong tinh dung thu, khong tinh VIP doi bang Hong Xu)
    function hgs_me3_vip_devs() {
        global $wpdb;
        $v = get_transient('hgs_me3_vipdevs');
        if (is_array($v)) return $v;
        $v = array();
        if (function_exists('hgs_vip_table')) {
            $t = hgs_vip_table();
            $now = gmdate('Y-m-d H:i:s');
            $skip = array(defined('HGS_VIP_TRIAL_TIER') ? HGS_VIP_TRIAL_TIER : 'VIP dùng thử', defined('HGS_ME_TIER') ? HGS_ME_TIER : 'VIP đổi Hóng Xu');
            $rows = $wpdb->get_col($wpdb->prepare("SELECT DISTINCT dev FROM $t WHERE dev<>'' AND off=0 AND tier NOT IN (%s,%s)
                AND ((quota>0 AND nq<quota) OR (quota=0 AND (expires IS NULL OR expires>%s)))", $skip[0], $skip[1], $now));
            foreach ($rows as $d) $v[(string) $d] = 1;
        }
        set_transient('hgs_me3_vipdevs', $v, 10 * MINUTE_IN_SECONDS);
        return $v;
    }
    function hgs_me3_is_vip($dev) { $v = hgs_me3_vip_devs(); return isset($v[$dev]); }

    // khung avatar. need: cap can dat, hoac 'vip' (khach da mua goi VIP)
    function hgs_me3_frames() {
        return array(
            array('id' => 'dong', 'name' => 'Đồng', 'lv' => 5),
            array('id' => 'bac', 'name' => 'Bạc', 'lv' => 10),
            array('id' => 'vang', 'name' => 'Vàng', 'lv' => 15),
            // 13/12/2026 shop chon "Khach VIP, them cap": khung cao cap can goi VIP da mua VA du cap
            array('id' => 'hoangkim', 'name' => 'Hoàng kim', 'vip' => 1, 'lv' => 1),
            array('id' => 'lua', 'name' => 'Lửa địa ngục', 'vip' => 1, 'lv' => 5),
            array('id' => 'neon', 'name' => 'Neon', 'vip' => 1, 'lv' => 10),
            array('id' => 'kimcuong', 'name' => 'Kim cương', 'vip' => 1, 'lv' => 15),
            array('id' => 'rong', 'name' => 'Rồng thiêng', 'vip' => 1, 'lv' => 20),
        );
    }
    function hgs_me3_frame_ok($id, $lv, $vip) {
        foreach (hgs_me3_frames() as $f) if ($f['id'] === $id) return (empty($f['vip']) || $vip) && $lv >= (isset($f['lv']) ? (int) $f['lv'] : 0);
        return $id === '';
    }
    // chu ghi duoi khung con khoa
    function hgs_me3_frame_need($f, $vip) {
        $lv = isset($f['lv']) ? (int) $f['lv'] : 0;
        if (empty($f['vip'])) return 'Cấp ' . $lv;
        if (!$vip) return $lv > 1 ? 'Khách VIP, cấp ' . $lv : 'Khách VIP';
        return 'Cấp ' . $lv;
    }

    // khung hien ra: khung da chon (neu con du dieu kien), khong thi khach VIP tu co Hoang kim
    function hgs_me3_frame_show($r, $vip) {
        $lv = hgs_me_level($r->xu_all); $f = isset($r->fr) ? (string) $r->fr : '';
        if ($f !== '' && $f !== 'none' && hgs_me3_frame_ok($f, $lv['lv'], $vip)) return $f;
        if ($f === 'none') return '';
        return $vip ? 'hoangkim' : '';
    }

    // danh hieu hien cho nguoi khac xem (15/12, shop: "tren bang xep hang, danh hieu hiem nhat se hien len, chu ko phai chu tan binh"):
    // danh hieu khach tu chon (khac Tan binh) neu con giu, khong thi danh hieu hiem nhat khach dang co
    function hgs_me3_show_tt($r) {
        static $tn = null;
        if ($tn === null) { $tn = array(); $i = 0; foreach (hgs_me_titles() as $x) { $x['i'] = $i++; $tn[$x['id']] = $x; } }
        $own = hgs_me_owned($r);
        if ($r->title !== '' && $r->title !== 'tanbinh' && isset($tn[$r->title]) && in_array($r->title, $own, true)) return $tn[$r->title];
        $best = $tn['tanbinh'];
        foreach ($own as $id) if (isset($tn[$id])) { $x = $tn[$id];
            if ((int) $x['r'] > (int) $best['r'] || ((int) $x['r'] === (int) $best['r'] && $x['i'] > $best['i'])) $best = $x; }
        return $best;
    }

    // nhieu ho so mot lan (bang xep hang): pid, anh, khung, vip, danh hieu hien ra
    function hgs_me3_cards($devs) {
        global $wpdb;
        $out = array();
        if (!$devs || !hgs_me3_ok()) return $out;
        $t = hgs_me_table(); $vip = hgs_me3_vip_devs();
        $devs = array_values(array_unique($devs));
        $ck = 'hgs_me3_tt_' . md5(implode(',', $devs));
        $tts = get_transient($ck); $mk = !is_array($tts); if ($mk) $tts = array();
        $in = "'" . implode("','", array_map('esc_sql', $devs)) . "'";
        foreach ($wpdb->get_results("SELECT * FROM $t WHERE dev IN ($in)") as $r) {
            $v = isset($vip[$r->dev]) ? 1 : 0;
            if ($mk) { $x = hgs_me3_show_tt($r); $tts[$r->dev] = array($x['name'], (int) $x['r']); }
            $out[$r->dev] = array('pid' => hgs_me3_pid($r->dev, $r->pid), 'pic' => hgs_me3_pic_url($r), 'fr' => hgs_me3_frame_show($r, $v), 'gold' => $v);
            if (isset($tts[$r->dev])) { $out[$r->dev]['tt'] = $tts[$r->dev][0]; $out[$r->dev]['r'] = $tts[$r->dev][1]; }
        }
        if ($mk) set_transient($ck, $tts, 10 * MINUTE_IN_SECONDS);
        return $out;
    }

    // ---- them vao ho so gui ve app
    add_filter('hgs_me_out', function ($o, $r) {
        if (!hgs_me3_ok()) return $o;
        global $wpdb;
        $r2 = $wpdb->get_row($wpdb->prepare("SELECT dev, pid, pic, pic_off, fr, xu_all FROM " . hgs_me_table() . " WHERE dev=%s", $r->dev));
        if (!$r2) return $o;
        $vip = hgs_me3_is_vip($r->dev) ? 1 : 0; $lv = hgs_me_level($r2->xu_all);
        $fr = array();
        foreach (hgs_me3_frames() as $f) $fr[] = array('id' => $f['id'], 'name' => $f['name'], 'gold' => !empty($f['vip']) ? 1 : 0, 'lv' => isset($f['lv']) ? $f['lv'] : 0,
                'need' => hgs_me3_frame_need($f, $vip),
            'own' => hgs_me3_frame_ok($f['id'], $lv['lv'], $vip) ? 1 : 0);
        $o['pid'] = hgs_me3_pid($r2->dev, $r2->pid);
        $o['pic'] = hgs_me3_pic_url($r2);
        $o['picOff'] = (!empty($r2->pic) && !empty($r2->pic_off)) ? 1 : 0;
        $o['fr'] = (string) $r2->fr;
        $o['frShow'] = hgs_me3_frame_show($r2, $vip);
        $o['frames'] = $fr;
        $o['gold'] = $vip;   // 'gold' (not 'vip'): the iPhone build may not carry that word
        return $o;
    }, 20, 2);

    function hgs_me3_start(WP_REST_Request $q, $make = true) {
        $j = $q->get_json_params(); if (!is_array($j)) $j = array();
        $dev = hgs_me_dev($j); if (!$dev) return hgs_me_err('me_bad', 'Thiếu mã máy.', 400);
        $r = hgs_me_get_row($dev, $make); if (is_wp_error($r)) return $r;
        if (!hgs_me3_ok()) return hgs_me_err('me_busy', 'Máy chủ đang cập nhật, thử lại sau ít phút.', 503);
        return array($j, $dev, $r);
    }

    // ---- /me/avatar {img: "data:image/jpeg;base64,..."} hoac {clear: 1}
    function hgs_me3_rest_avatar(WP_REST_Request $q) {
        global $wpdb;
        $st = hgs_me3_start($q); if (is_wp_error($st)) return $st;
        list($j, $dev, $r) = $st; $t = hgs_me_table();
        $r = $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE dev=%s", $dev));
        $dir = hgs_me3_dir();
        if (!empty($j['clear'])) {
            if ($r->pic !== '') @unlink($dir[0] . '/' . basename($r->pic));
            $wpdb->update($t, array('pic' => '', 'pic_off' => 0), array('dev' => $dev));
            return hgs_me_out(hgs_me_get_row($dev, false));
        }
        $ck = 'hgs_me_av_' . md5($dev . hgs_me_vn('Y-m-d'));
        if ((int) get_transient($ck) >= HGS_ME_AV_DAY) return hgs_me_err('me_av_day', 'Hôm nay bạn đổi ảnh ' . HGS_ME_AV_DAY . ' lần rồi, mai đổi tiếp nhé.', 429);
        $img = isset($j['img']) ? (string) $j['img'] : '';
        if (strlen($img) > 700000) return hgs_me_err('me_av_big', 'Ảnh lớn quá, chọn ảnh khác nhé.', 400);
        if (!preg_match('#^data:image/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=\s]+)$#', $img, $m)) return hgs_me_err('me_av_bad', 'Ảnh không đọc được, chọn ảnh JPG hoặc PNG.', 400);
        $bin = base64_decode(preg_replace('/\s+/', '', $m[2]), true);
        if (!$bin || !function_exists('imagecreatefromstring')) return hgs_me_err('me_av_bad', 'Ảnh không đọc được, chọn ảnh JPG hoặc PNG.', 400);
        $info = @getimagesizefromstring($bin);
        if (!$info || !in_array($info[2], array(IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP), true) || $info[0] < 32 || $info[1] < 32 || $info[0] > 4096 || $info[1] > 4096)
            return hgs_me_err('me_av_bad', 'Ảnh không đọc được, chọn ảnh JPG hoặc PNG.', 400);
        $src = @imagecreatefromstring($bin);
        if (!$src) return hgs_me_err('me_av_bad', 'Ảnh không đọc được, chọn ảnh JPG hoặc PNG.', 400);
        // cat giua thanh hinh vuong, ve lai 256x256 (bo het thong tin an trong anh)
        $w = imagesx($src); $h = imagesy($src); $s = min($w, $h);
        $dst = imagecreatetruecolor(256, 256);
        imagefill($dst, 0, 0, imagecolorallocate($dst, 18, 21, 26));
        imagecopyresampled($dst, $src, 0, 0, (int) (($w - $s) / 2), (int) (($h - $s) / 2), 256, 256, $s, $s);
        imagedestroy($src);
        if (!wp_mkdir_p($dir[0])) { imagedestroy($dst); return hgs_me_err('me_av_dir', 'Máy chủ chưa lưu được ảnh, thử lại sau.', 500); }
        if (!file_exists($dir[0] . '/index.html')) @file_put_contents($dir[0] . '/index.html', '');
        $pid = hgs_me3_pid($dev, $r->pid);
        $name = $pid . '-' . substr(md5(uniqid('', true)), 0, 8) . '.jpg';
        $ok = imagejpeg($dst, $dir[0] . '/' . $name, 84);
        imagedestroy($dst);
        if (!$ok) return hgs_me_err('me_av_dir', 'Máy chủ chưa lưu được ảnh, thử lại sau.', 500);
        if ($r->pic !== '') @unlink($dir[0] . '/' . basename($r->pic));
        $wpdb->update($t, array('pic' => $name, 'pic_off' => 0), array('dev' => $dev));
        set_transient($ck, (int) get_transient($ck) + 1, DAY_IN_SECONDS);
        return hgs_me_out(hgs_me_get_row($dev, false));
    }

    // ---- /me/frame {fr}: chon khung ('' = khung mac dinh, 'none' = khong khung)
    function hgs_me3_rest_frame(WP_REST_Request $q) {
        global $wpdb;
        $st = hgs_me3_start($q); if (is_wp_error($st)) return $st;
        list($j, $dev, $r) = $st;
        $fr = isset($j['fr']) ? sanitize_key($j['fr']) : '';
        if ($fr !== '' && $fr !== 'none') {
            $lv = hgs_me_level($r->xu_all);
            if (!hgs_me3_frame_ok($fr, $lv['lv'], hgs_me3_is_vip($dev))) return hgs_me_err('me_fr', 'Bạn chưa mở khóa khung này.', 400);
        }
        $wpdb->update(hgs_me_table(), array('fr' => $fr), array('dev' => $dev));
        return hgs_me_out(hgs_me_get_row($dev, false));
    }

    // ---- /me/pub {pid}: ho so cong khai cua mot game thu
    function hgs_me3_rest_pub(WP_REST_Request $q) {
        global $wpdb;
        $st = hgs_me3_start($q, false); if (is_wp_error($st)) $dev = ''; else $dev = $st[1];
        if (!hgs_me3_ok()) return hgs_me_err('me_busy', 'Máy chủ đang cập nhật, thử lại sau ít phút.', 503);
        $j = $q->get_json_params(); if (!is_array($j)) $j = array();
        $pid = isset($j['pid']) ? preg_replace('/[^a-f0-9]/', '', (string) $j['pid']) : '';
        if (strlen($pid) !== 10) return hgs_me_err('me_none', 'Không tìm thấy game thủ này.', 404);
        $r = $wpdb->get_row($wpdb->prepare("SELECT * FROM " . hgs_me_table() . " WHERE pid=%s", $pid));
        if (!$r) return hgs_me_err('me_none', 'Không tìm thấy game thủ này.', 404);
        $vip = hgs_me3_is_vip($r->dev) ? 1 : 0;
        $lv = hgs_me_level($r->xu_all); $own = hgs_me_owned($r);
        $tn = array(); foreach (hgs_me_titles() as $x) $tn[$x['id']] = $x;
        $tt = hgs_me3_show_tt($r);
        $titles = array(); foreach ($own as $id) if (isset($tn[$id])) $titles[] = array('name' => $tn[$id]['name'], 'r' => (int) $tn[$id]['r']);
        usort($titles, function ($a, $b) { return $b['r'] - $a['r']; });
        $g = json_decode((string) $r->games, true); if (!is_array($g)) $g = array(); arsort($g);
        $top = array(); foreach (array_slice($g, 0, 5, true) as $k => $m) $top[] = array('g' => (string) $k, 'h' => round($m / 60, 1));
        $yest = hgs_me_vn('Y-m-d', time() - DAY_IN_SECONDS);
        $streak = ($r->ck_last === hgs_me_vn('Y-m-d') || $r->ck_last === $yest) ? (int) $r->streak : 0;
        $wk = $wpdb->get_var($wpdb->prepare("SELECT mins FROM {$wpdb->prefix}hgs_me_wk WHERE dev=%s AND wk=%s", $r->dev, function_exists('hgs_me2_wk') ? hgs_me2_wk() : ''));
        return array('ok' => true, 'pid' => $pid, 'me' => $r->dev === $dev ? 1 : 0, 'name' => $r->name, 'av' => $r->av ? $r->av : 'pad', 'pic' => hgs_me3_pic_url($r),
            'fr' => hgs_me3_frame_show($r, $vip), 'gold' => $vip, 'tt' => $tt['name'], 'r' => (int) $tt['r'], 'lv' => $lv['lv'], 'xuAll' => (int) $r->xu_all,
            'hours' => round((int) $r->mins / 60, 1), 'week' => (int) $wk, 'streak' => $streak, 'streakMax' => (int) $r->streak_max, 'games' => count($g), 'top' => $top,
            'titles' => $titles, 'nTitles' => count(hgs_me_titles()), 'since' => strtotime($r->created . ' UTC') * 1000, 'canRep' => ($r->pic !== '' && !$r->pic_off && $r->dev !== $dev && $dev !== '') ? 1 : 0);
    }

    // ---- /me/report {pid}: bao anh dai dien khong phu hop
    function hgs_me3_rest_report(WP_REST_Request $q) {
        global $wpdb;
        $st = hgs_me3_start($q, false); if (is_wp_error($st)) return $st;
        list($j, $dev) = $st; $p = $wpdb->prefix; $t = hgs_me_table();
        $pid = isset($j['pid']) ? preg_replace('/[^a-f0-9]/', '', (string) $j['pid']) : '';
        $r = $pid ? $wpdb->get_row($wpdb->prepare("SELECT dev, pic, pic_off FROM $t WHERE pid=%s", $pid)) : null;
        if (!$r || $r->pic === '' || $r->dev === $dev) return array('ok' => true);
        $wpdb->query($wpdb->prepare("INSERT IGNORE INTO {$p}hgs_me_rep (pid,pic,dev,at) VALUES (%s,%s,%s,%s)", $pid, $r->pic, $dev, gmdate('Y-m-d H:i:s')));
        $n = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(DISTINCT dev) FROM {$p}hgs_me_rep WHERE pid=%s AND pic=%s", $pid, $r->pic));
        if ($n >= HGS_ME_AV_REP) $wpdb->update($t, array('pic_off' => 1), array('pid' => $pid, 'pic' => $r->pic));
        return array('ok' => true);
    }

    add_action('rest_api_init', function () {
        foreach (array('/avatar' => 'hgs_me3_rest_avatar', '/frame' => 'hgs_me3_rest_frame', '/pub' => 'hgs_me3_rest_pub', '/report' => 'hgs_me3_rest_report') as $p => $cb)
            register_rest_route('hgs-sub/v1', '/me' . $p, array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => $cb));
    });

    // ---- mot lan: thu vien mien phi con 10 game, them game chua Viet hoa vao binh chon
    add_action('init', function () {
        if (get_option('hgs_me3_once') === '1') return;
        update_option('hgs_me3_once', '1', false);
        $free = get_option('hgs_kho_free', null);
        if (is_array($free) && count($free) > 10) {
            if (get_option('hgs_kho_free_cu', null) === null) update_option('hgs_kho_free_cu', $free, false);
            update_option('hgs_kho_free', array_slice(array_values($free), 0, 10), false);
        }
        $vg = get_option('hgs_me_vote_games', array());
        if (!is_array($vg) || !$vg) {
            $vg = array();
            foreach (array('Persona 5 Royal', 'Final Fantasy XVI', 'Kingdom Come: Deliverance II', 'Detroit: Become Human', "Marvel's Spider-Man 2",
                'Final Fantasy VII Remake Intergrade', 'Stellar Blade', 'Persona 3 Reload') as $n)
                $vg[] = array('id' => 'g' . substr(md5($n), 0, 8), 'name' => $n);
            update_option('hgs_me_vote_games', $vg, false);
        }
    }, 30);

    // ================= trang quan tri: Hong Sub VIP > Anh dai dien
    add_action('admin_post_hgs_me3', function () {
        global $wpdb;
        if (!current_user_can('manage_options')) wp_die('no');
        check_admin_referer('hgs_me3');
        hgs_me3_db(); $t = hgs_me_table(); $p = $wpdb->prefix;
        $do = isset($_POST['do']) ? sanitize_key($_POST['do']) : '';
        $pid = isset($_POST['pid']) ? preg_replace('/[^a-f0-9]/', '', (string) $_POST['pid']) : '';
        $msg = '';
        $r = $pid ? $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE pid=%s", $pid)) : null;
        if ($r && $do === 'del') {
            $d = hgs_me3_dir(); if ($r->pic !== '') @unlink($d[0] . '/' . basename($r->pic));
            $wpdb->update($t, array('pic' => '', 'pic_off' => 0), array('pid' => $pid));
            $wpdb->update("{$p}hgs_me_rep", array('status' => 1), array('pid' => $pid));
            $msg = 'Đã gỡ ảnh của ' . $r->name . '.';
        } elseif ($r && $do === 'keep') {
            $wpdb->update($t, array('pic_off' => 0), array('pid' => $pid));
            $wpdb->update("{$p}hgs_me_rep", array('status' => 2), array('pid' => $pid, 'pic' => $r->pic));
            $msg = 'Đã giữ ảnh của ' . $r->name . '.';
        }
        wp_safe_redirect(admin_url('admin.php?page=hgs-me3' . ($msg ? '&msg=' . rawurlencode($msg) : ''))); exit;
    });
    add_action('admin_menu', function () {
        add_submenu_page('hgs-vip', 'Ảnh đại diện của khách', 'Ảnh đại diện', 'manage_options', 'hgs-me3', function () {
            global $wpdb;
            if (!current_user_can('manage_options')) return;
            hgs_me3_db(); $t = hgs_me_table(); $p = $wpdb->prefix;
            $f = function ($do, $pid, $label) {
                return '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '" style="display:inline">' . wp_nonce_field('hgs_me3', '_wpnonce', true, false)
                    . '<input type="hidden" name="action" value="hgs_me3"><input type="hidden" name="do" value="' . esc_attr($do) . '"><input type="hidden" name="pid" value="' . esc_attr($pid) . '">'
                    . '<button class="button button-small">' . esc_html($label) . '</button></form> ';
            };
            echo '<div class="wrap"><h1>Hóng Sub - Ảnh đại diện của khách</h1><p>Khách tải ảnh từ máy làm ảnh đại diện. ' . HGS_ME_AV_REP . ' người báo không phù hợp thì ảnh tự ẩn, chờ shop xem.</p>';
            if (!empty($_GET['msg'])) echo '<div class="notice notice-info"><p>' . esc_html(wp_unslash(rawurldecode($_GET['msg']))) . '</p></div>';
            $show = function ($rows, $rep) use ($f) {
                $d = hgs_me3_dir();
                echo '<div style="display:flex;flex-wrap:wrap;gap:12px">';
                foreach ($rows as $r) echo '<div style="width:150px;background:#fff;border:1px solid #dcdcde;padding:8px;border-radius:8px"><img src="' . esc_url($d[1] . '/' . rawurlencode($r->pic)) . '" style="width:134px;height:134px;border-radius:50%;object-fit:cover;display:block;margin:0 auto 6px' . ($r->pic_off ? ';opacity:.5' : '') . '">'
                    . '<b style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' . esc_html($r->name) . '</b>' . ($rep ? '<small>' . (int) $r->n . ' người báo' . ($r->pic_off ? ', đang ẩn' : '') . '</small><br>' : '')
                    . $f('del', $r->pid, 'Gỡ ảnh') . ($rep ? $f('keep', $r->pid, 'Giữ ảnh') : '') . '</div>';
                if (!$rows) echo '<p>Không có.</p>';
                echo '</div>';
            };
            echo '<h2>Ảnh bị báo</h2>';
            $show($wpdb->get_results("SELECT m.pid, m.name, m.pic, m.pic_off, COUNT(DISTINCT r.dev) n FROM {$p}hgs_me_rep r JOIN $t m ON m.pid=r.pid AND m.pic=r.pic WHERE r.status=0 GROUP BY m.pid ORDER BY n DESC LIMIT 60"), true);
            echo '<h2>Ảnh mới nhất</h2>';
            $show($wpdb->get_results("SELECT pid, name, pic, pic_off FROM $t WHERE pic<>'' ORDER BY seen DESC LIMIT 60"), false);
            echo '</div>';
        });
    }, 22);
}
} }
if (function_exists('hgs_me_table')) hgs_me3_boot(); else add_action('after_setup_theme', 'hgs_me3_boot', 1);
