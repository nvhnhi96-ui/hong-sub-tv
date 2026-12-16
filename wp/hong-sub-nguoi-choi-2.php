<?php
// Hong Sub - Nguoi choi 2 (WPCode snippet rieng, chay CUNG snippet "Hong Sub - Nguoi choi").
// 13/12/2026, shop: "con may cai kia nua" (cac phan de lai sau buoc 1):
//   - Bang xep hang: gio choi tuan nay, tong gio choi, Hong Xu da kiem, chuoi diem danh, theo tung game. Top 50 + hang cua minh.
//   - Moi ban: moi ho so co ma moi 6 ky tu. Ban moi (ho so duoi 7 ngay) nhap ma: ban moi +50 xu ngay,
//     nguoi moi +100 xu khi ban moi choi du 60 phut voi Hong Sub. Moi nguoi duoc thuong toi da 20 ban.
//   - Binh chon game Viet hoa tiep theo: shop dua danh sach game, moi ngay 1 phieu mien phi, phieu them 20 xu (toi da 5/ngay).
//     Khach de xuat game moi, shop duyet o trang quan tri.
//   - Doi xu ra phieu giam gia shop (WooCommerce, khong co tren iPhone): 500 xu = 20.000d (don tu 200.000d), 1.200 xu = 50.000d (don tu 500.000d),
//     ma dung 1 lan, han 30 ngay. Toi da 2 phieu moi ngay.
//   - The thanh tich chia se Facebook: app tu ve anh, may chu khong lam gi them.
// Khong dem so cau dich. Xem va sua o trang Quan tri > Hong Sub VIP > Xếp hạng, mời bạn, bình chọn.

if (!defined('HGS_ME_REF_NEW')) define('HGS_ME_REF_NEW', 50);     // xu ban moi nhan khi nhap ma
if (!defined('HGS_ME_REF_GET')) define('HGS_ME_REF_GET', 100);    // xu nguoi moi nhan
if (!defined('HGS_ME_REF_MIN')) define('HGS_ME_REF_MIN', 60);     // phut choi ban moi can de nguoi moi nhan thuong
if (!defined('HGS_ME_REF_CAP')) define('HGS_ME_REF_CAP', 20);     // so ban toi da duoc thuong
if (!defined('HGS_ME_VOTE_XU')) define('HGS_ME_VOTE_XU', 20);     // xu moi phieu binh chon them
if (!defined('HGS_ME_VOTE_PAID')) define('HGS_ME_VOTE_PAID', 5);  // phieu them toi da moi ngay

// WPCode co the chay snippet nay truoc snippet "Nguoi choi", nen cho toi khi snippet kia da nap.
if (!function_exists('hgs_me2_boot')) { function hgs_me2_boot() {
if (function_exists('hgs_me_table') && !function_exists('hgs_me2_db')) {
    function hgs_me2_db() {
        global $wpdb;
        if (get_option('hgs_me2_db') === '2') return;
        require_once ABSPATH . 'wp-admin/includes/upgrade.php';
        $c = $wpdb->get_charset_collate(); $p = $wpdb->prefix;
        dbDelta("CREATE TABLE {$p}hgs_me_wk (
  dev varchar(40) NOT NULL,
  wk char(8) NOT NULL,
  mins int(10) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY  (dev,wk),
  KEY wk (wk,mins)
) $c;");
        dbDelta("CREATE TABLE {$p}hgs_me_gm (
  dev varchar(40) NOT NULL,
  game varchar(80) NOT NULL,
  mins int(10) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY  (dev,game),
  KEY game (game,mins)
) $c;");
        dbDelta("CREATE TABLE {$p}hgs_me_ref (
  dev varchar(40) NOT NULL,
  code char(6) NOT NULL,
  ref_by varchar(40) NOT NULL DEFAULT '',
  ref_at datetime NULL DEFAULT NULL,
  paid tinyint(1) unsigned NOT NULL DEFAULT 0,
  n_ok int(10) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY  (dev),
  UNIQUE KEY code (code),
  KEY ref_by (ref_by)
) $c;");
        dbDelta("CREATE TABLE {$p}hgs_me_vote (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  dev varchar(40) NOT NULL,
  rnd int(10) unsigned NOT NULL DEFAULT 1,
  gid varchar(20) NOT NULL,
  day char(10) NOT NULL,
  xu int(10) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY  (id),
  KEY rnd (rnd,gid),
  KEY dev (dev,day)
) $c;");
        dbDelta("CREATE TABLE {$p}hgs_me_sugg (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  dev varchar(40) NOT NULL,
  at datetime NOT NULL,
  name varchar(80) NOT NULL,
  status tinyint(1) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY  (id),
  KEY status (status,id),
  KEY dev (dev,at)
) $c;");
        dbDelta("CREATE TABLE {$p}hgs_me_cp (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  dev varchar(40) NOT NULL,
  at datetime NOT NULL,
  code varchar(20) NOT NULL,
  vnd int(10) unsigned NOT NULL DEFAULT 0,
  xu int(10) unsigned NOT NULL DEFAULT 0,
  until datetime NOT NULL,
  PRIMARY KEY  (id),
  KEY dev (dev,id)
) $c;");
        // so phut theo game da co tu buoc 1: chep sang bang theo game
        $rows = $wpdb->get_results("SELECT dev, games FROM {$p}hgs_me WHERE games IS NOT NULL AND games<>'{}'");
        foreach ($rows as $r) {
            $g = json_decode((string) $r->games, true); if (!is_array($g)) continue;
            foreach ($g as $name => $m) if ((int) $m > 0)
                $wpdb->query($wpdb->prepare("INSERT IGNORE INTO {$p}hgs_me_gm (dev,game,mins) VALUES (%s,%s,%d)", $r->dev, mb_substr((string) $name, 0, 80), (int) $m));
        }
        update_option('hgs_me2_db', '2', false);
    }
    // tuan theo gio Viet Nam, bat dau thu Hai: "2026-W50"
    function hgs_me2_wk($ts = null) { return hgs_me_vn('o-\WW', $ts); }
    // bang thang, bang nam (13/12/2026, shop: "bang xep hang ngoai tuan ra thi theo thang, theo nam"): cung bang hgs_me_wk, khoa M2026-12 / Y2026
    function hgs_me2_mo($ts = null) { return 'M' . hgs_me_vn('Y-m', $ts); }
    function hgs_me2_yr($ts = null) { return 'Y' . hgs_me_vn('Y', $ts); }
    // may an khoi bang xep hang (may thu cua shop, may gian lan)
    function hgs_me2_hidden() {
        $h = get_option('hgs_me_hide', null);
        if (!is_array($h)) $h = array('d0000000000000000c1a0de');
        return $h;
    }
    function hgs_me2_titles_all() { $o = array(); foreach (hgs_me_titles() as $x) $o[$x['id']] = $x; return $o; }

    // ---- choi: cong vao bang tuan va bang theo game, tra thuong moi ban
    add_action('hgs_me_played', function ($dev, $min, $gd) {
        global $wpdb;
        hgs_me2_db(); $p = $wpdb->prefix;
        foreach (array(hgs_me2_wk(), hgs_me2_mo(), hgs_me2_yr()) as $k)
            $wpdb->query($wpdb->prepare("INSERT INTO {$p}hgs_me_wk (dev,wk,mins) VALUES (%s,%s,%d) ON DUPLICATE KEY UPDATE mins=mins+VALUES(mins)", $dev, $k, (int) $min));
        foreach ((array) $gd as $name => $m) if ((int) $m > 0)
            $wpdb->query($wpdb->prepare("INSERT INTO {$p}hgs_me_gm (dev,game,mins) VALUES (%s,%s,%d) ON DUPLICATE KEY UPDATE mins=mins+VALUES(mins)", $dev, mb_substr((string) $name, 0, 80), (int) $m));
        // ban moi choi du gio: nguoi moi nhan thuong (1 lan)
        $ref = $wpdb->get_row($wpdb->prepare("SELECT * FROM {$p}hgs_me_ref WHERE dev=%s AND ref_by<>'' AND paid=0", $dev));
        // 16/12/2026 (shop owner: "ok sua di"): the play minutes come from the app alone, so a script could earn +100 per
        // fresh profile. The friend must also show real use as for exchanging xu (hgs_me_real_days: days on which the server
        // filed a translation, HGS_ME_REAL_DAYS of them).
        if ($ref && hgs_me_real_days($dev) >= HGS_ME_REAL_DAYS) {
            $mins = (int) $wpdb->get_var($wpdb->prepare("SELECT mins FROM {$p}hgs_me WHERE dev=%s", $dev));
            if ($mins >= HGS_ME_REF_MIN && $wpdb->query($wpdb->prepare("UPDATE {$p}hgs_me_ref SET paid=1 WHERE dev=%s AND paid=0", $dev))) {
                $n = $wpdb->query($wpdb->prepare("UPDATE {$p}hgs_me_ref SET n_ok=n_ok+1 WHERE dev=%s AND n_ok<%d", $ref->ref_by, HGS_ME_REF_CAP));
                if ($n) hgs_me_add($ref->ref_by, HGS_ME_REF_GET, 'Bạn được mời đã chơi ' . HGS_ME_REF_MIN . ' phút');
            }
        }
    }, 10, 3);

    // ---- danh hieu moi
    add_filter('hgs_me_titles', function ($t) {
        $t[] = array('id' => 'thulinh', 'name' => 'Thủ lĩnh hội game', 'r' => 2, 'k' => 'ref', 'n' => 3, 'how' => 'Mời 3 bạn chơi Hóng Sub');
        $t[] = array('id' => 'truyenlua', 'name' => 'Người truyền lửa', 'r' => 3, 'k' => 'ref', 'n' => 10, 'how' => 'Mời 10 bạn chơi Hóng Sub');
        $t[] = array('id' => 'top10', 'name' => 'Top 10 tuần', 'r' => 3, 'k' => 'top', 'n' => 1, 'how' => 'Lọt top 10 giờ chơi của một tuần');
        $t[] = array('id' => 'cutri', 'name' => 'Cử tri nhiệt huyết', 'r' => 1, 'k' => 'votes', 'n' => 10, 'how' => 'Bình chọn game Việt hóa 10 lần');
        return $t;
    }, 10, 1);
    add_filter('hgs_me_stats', function ($s, $r) {
        static $c = array();
        global $wpdb;
        if (!isset($c[$r->dev])) {
            hgs_me2_db(); $p = $wpdb->prefix;
            $c[$r->dev] = array(
                'ref' => (int) $wpdb->get_var($wpdb->prepare("SELECT n_ok FROM {$p}hgs_me_ref WHERE dev=%s", $r->dev)),
                'top' => in_array($r->dev, (array) get_option('hgs_me_top10', array()), true) ? 1 : 0,
                'votes' => (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$p}hgs_me_vote WHERE dev=%s", $r->dev)));
        }
        return array_merge($s, $c[$r->dev]);
    }, 10, 2);

    // ---- ma moi
    function hgs_me2_ref_row($dev) {
        global $wpdb;
        $t = $wpdb->prefix . 'hgs_me_ref';
        $r = $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE dev=%s", $dev));
        if ($r) return $r;
        $abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        for ($i = 0; $i < 8; $i++) {
            $code = ''; for ($k = 0; $k < 6; $k++) $code .= $abc[random_int(0, strlen($abc) - 1)];
            if ($wpdb->query($wpdb->prepare("INSERT IGNORE INTO $t (dev,code) VALUES (%s,%s)", $dev, $code))) break;
        }
        return $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE dev=%s", $dev));
    }

    // ---- binh chon
    function hgs_me2_vote_games() { $g = get_option('hgs_me_vote_games', array()); return is_array($g) ? $g : array(); }
    function hgs_me2_vote_out($dev) {
        global $wpdb;
        $p = $wpdb->prefix; $rnd = (int) get_option('hgs_me_vote_rnd', 1); $today = hgs_me_vn('Y-m-d');
        $cnt = array(); foreach ($wpdb->get_results($wpdb->prepare("SELECT gid, COUNT(*) n FROM {$p}hgs_me_vote WHERE rnd=%d GROUP BY gid", $rnd)) as $x) $cnt[$x->gid] = (int) $x->n;
        $mine = array(); foreach ($wpdb->get_results($wpdb->prepare("SELECT gid, COUNT(*) n FROM {$p}hgs_me_vote WHERE rnd=%d AND dev=%s GROUP BY gid", $rnd, $dev)) as $x) $mine[$x->gid] = (int) $x->n;
        $td = $wpdb->get_row($wpdb->prepare("SELECT SUM(xu=0) f, SUM(xu>0) pd FROM {$p}hgs_me_vote WHERE dev=%s AND day=%s", $dev, $today));
        $games = array();
        foreach (hgs_me2_vote_games() as $g) $games[] = array('id' => $g['id'], 'name' => $g['name'], 'n' => isset($cnt[$g['id']]) ? $cnt[$g['id']] : 0, 'mine' => isset($mine[$g['id']]) ? $mine[$g['id']] : 0);
        usort($games, function ($a, $b) { return $b['n'] - $a['n']; });
        return array('games' => $games, 'free' => ($td && (int) $td->f) ? 0 : 1, 'paidLeft' => max(0, HGS_ME_VOTE_PAID - ($td ? (int) $td->pd : 0)), 'cost' => HGS_ME_VOTE_XU,
            'note' => (string) get_option('hgs_me_vote_note', ''));
    }

    // ---- phieu giam gia
    function hgs_me2_cp_opts() {
        $o = get_option('hgs_me_cp', null);
        if (!is_array($o) || !$o) $o = array(array('id' => 'c20', 'vnd' => 20000, 'xu' => 500, 'min' => 200000), array('id' => 'c50', 'vnd' => 50000, 'xu' => 1200, 'min' => 500000));
        return $o;
    }
    function hgs_me2_cp_on() { return class_exists('WC_Coupon') && get_option('hgs_me_cp_on', '1') === '1'; }

    // ---- them vao ho so gui ve app
    add_filter('hgs_me_out', function ($o, $r) {
        global $wpdb;
        hgs_me2_db(); $p = $wpdb->prefix;
        $ref = hgs_me2_ref_row($r->dev);
        $pend = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$p}hgs_me_ref WHERE ref_by=%s AND paid=0", $r->dev));
        $young = (time() - strtotime($r->created . ' UTC')) < 7 * DAY_IN_SECONDS;
        $o['ref'] = array('code' => $ref ? $ref->code : '', 'n' => $ref ? (int) $ref->n_ok : 0, 'pend' => $pend, 'by' => ($ref && $ref->ref_by !== '') ? 1 : 0,
            'can' => ($young && $ref && $ref->ref_by === '') ? 1 : 0, 'give' => HGS_ME_REF_NEW, 'get' => HGS_ME_REF_GET, 'need' => HGS_ME_REF_MIN, 'cap' => HGS_ME_REF_CAP,
            'needDays' => HGS_ME_REAL_DAYS);   // 16/12/2026: and that many days with a translation
        $o['vote'] = hgs_me2_vote_out($r->dev);
        if ($r->plat !== 'ios' && hgs_me2_cp_on()) {
            $mine = array();
            foreach ($wpdb->get_results($wpdb->prepare("SELECT * FROM {$p}hgs_me_cp WHERE dev=%s ORDER BY id DESC LIMIT 5", $r->dev)) as $x) {
                $used = 0;
                if (function_exists('wc_get_coupon_id_by_code')) { $cid = wc_get_coupon_id_by_code($x->code); if ($cid) { $wc = new WC_Coupon($cid); $used = $wc->get_usage_count() > 0 ? 1 : 0; } }
                $mine[] = array('code' => $x->code, 'vnd' => (int) $x->vnd, 'until' => strtotime($x->until . ' UTC') * 1000, 'used' => $used);
            }
            $o['cp'] = array('opts' => hgs_me2_cp_opts(), 'mine' => $mine);
        }
        return $o;
    }, 10, 2);

    function hgs_me2_start(WP_REST_Request $q, $make = false) {
        $j = $q->get_json_params(); if (!is_array($j)) $j = array();
        $dev = hgs_me_dev($j); if (!$dev) return hgs_me_err('me_bad', 'Thiếu mã máy.', 400);
        $r = hgs_me_get_row($dev, $make); if (is_wp_error($r)) return $r;
        hgs_me2_db();
        return array($j, $dev, $r);
    }

    // ---- /me/top {kind: week|hours|xu|streak|game, game}
    function hgs_me2_rest_top(WP_REST_Request $q) {
        global $wpdb;
        $st = hgs_me2_start($q); if (is_wp_error($st)) return $st;
        list($j, $dev, $me) = $st; $p = $wpdb->prefix; $m = "{$p}hgs_me";
        $kind = isset($j['kind']) ? sanitize_key($j['kind']) : 'week';
        if (!in_array($kind, array('week', 'month', 'year', 'hours', 'xu', 'streak', 'game'), true)) $kind = 'week';
        $game = isset($j['game']) ? mb_substr(trim((string) $j['game']), 0, 80) : '';
        $hid = hgs_me2_hidden(); $hidSql = $hid ? " AND m.dev NOT IN ('" . implode("','", array_map('esc_sql', $hid)) . "')" : '';
        $yest = hgs_me_vn('Y-m-d', time() - DAY_IN_SECONDS);
        $wk = hgs_me2_wk();
        // cot gia tri va bang theo loai
        if ($kind === 'week' || $kind === 'month' || $kind === 'year') { $from = "{$p}hgs_me_wk w JOIN $m m ON m.dev=w.dev"; $val = 'w.mins';
            $where = $wpdb->prepare('w.wk=%s', $kind === 'week' ? $wk : ($kind === 'month' ? hgs_me2_mo() : hgs_me2_yr())); }
        elseif ($kind === 'game') {
            if ($game === '') $game = (string) $wpdb->get_var("SELECT game FROM {$p}hgs_me_gm GROUP BY game ORDER BY COUNT(*) DESC, SUM(mins) DESC LIMIT 1");
            $from = "{$p}hgs_me_gm g JOIN $m m ON m.dev=g.dev"; $val = 'g.mins'; $where = $wpdb->prepare('g.game=%s', $game);
        }
        elseif ($kind === 'hours') { $from = "$m m"; $val = 'm.mins'; $where = '1=1'; }
        elseif ($kind === 'xu') { $from = "$m m"; $val = 'm.xu_all'; $where = '1=1'; }
        else { $from = "$m m"; $val = 'm.streak'; $where = $wpdb->prepare('m.ck_last>=%s', $yest); }
        $ck = 'hgs_me_top_' . md5($kind . '|' . $game . '|' . $wk . '|' . hgs_me2_mo() . '|' . implode(',', $hid) . '|3');
        $rows = get_transient($ck);
        if (!is_array($rows)) {
            $rows = $wpdb->get_results("SELECT m.dev, m.name, m.av, m.title, m.xu_all, $val v FROM $from WHERE $where AND $val>0 $hidSql ORDER BY $val DESC, m.created ASC LIMIT 50", ARRAY_A);
            set_transient($ck, $rows, 5 * MINUTE_IN_SECONDS);
        }
        $tn = hgs_me2_titles_all();
        $out = array(); $myRank = 0;
        // snippet Nguoi choi 3: ma cong khai (bam vao xem ho so), anh tai tu may, khung avatar, khach VIP
        $cards = function_exists('hgs_me3_cards') ? hgs_me3_cards(array_map(function ($x) { return $x['dev']; }, $rows)) : array();
        foreach ($rows as $i => $x) {
            if ($x['dev'] === $dev) $myRank = $i + 1;
            $lv = hgs_me_level($x['xu_all']);
            $out[] = array_merge(array('rk' => $i + 1, 'name' => $x['name'], 'av' => $x['av'] ? $x['av'] : 'pad', 'tt' => isset($tn[$x['title']]) ? $tn[$x['title']]['name'] : 'Tân binh',
                'r' => isset($tn[$x['title']]) ? (int) $tn[$x['title']]['r'] : 1, 'lv' => $lv['lv'], 'v' => (int) $x['v'], 'me' => $x['dev'] === $dev ? 1 : 0),
                isset($cards[$x['dev']]) ? $cards[$x['dev']] : array());
        }
        // hang cua minh khi ngoai top 50
        $mine = (int) $wpdb->get_var($wpdb->prepare("SELECT $val FROM $from WHERE $where AND m.dev=%s", $dev));
        if (!$myRank && $mine > 0 && !in_array($dev, $hid, true)) $myRank = 1 + (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM $from WHERE $where AND $val>%d $hidSql", $mine));
        $games = array();
        if ($kind === 'game') foreach ($wpdb->get_results("SELECT game, COUNT(*) n FROM {$p}hgs_me_gm GROUP BY game ORDER BY n DESC, SUM(mins) DESC LIMIT 30") as $x) $games[] = $x->game;
        return array('ok' => true, 'kind' => $kind, 'game' => $game, 'games' => $games, 'rows' => $out, 'me' => array('rk' => $myRank, 'v' => $mine),
            'unit' => in_array($kind, array('week', 'month', 'year', 'hours', 'game'), true) ? 'min' : ($kind === 'xu' ? 'xu' : 'day'),
            'ends' => $kind === 'week' ? (strtotime('next monday', strtotime(hgs_me_vn('Y-m-d') . ' 00:00:00 Asia/Ho_Chi_Minh'))) * 1000
                : ($kind === 'month' ? strtotime(hgs_me_vn('Y-m-01', strtotime(hgs_me_vn('Y-m-15')) + 31 * DAY_IN_SECONDS) . ' 00:00:00 Asia/Ho_Chi_Minh') * 1000
                : ($kind === 'year' ? strtotime((hgs_me_vn('Y') + 1) . '-01-01 00:00:00 Asia/Ho_Chi_Minh') * 1000 : 0)));
    }

    // ---- /me/ref {code}: ban moi nhap ma moi
    function hgs_me2_rest_ref(WP_REST_Request $q) {
        global $wpdb;
        $st = hgs_me2_start($q, true); if (is_wp_error($st)) return $st;
        list($j, $dev, $me) = $st; $t = $wpdb->prefix . 'hgs_me_ref';
        $code = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', isset($j['code']) ? (string) $j['code'] : ''));
        if (strlen($code) !== 6) return hgs_me_err('me_ref', 'Mã mời có 6 ký tự.', 400);
        $mine = hgs_me2_ref_row($dev);
        if ($mine && $mine->ref_by !== '') return hgs_me_err('me_ref', 'Bạn đã nhập mã mời rồi.', 409);
        if (time() - strtotime($me->created . ' UTC') >= 7 * DAY_IN_SECONDS) return hgs_me_err('me_ref', 'Mã mời chỉ dành cho người mới dùng Hóng Sub trong 7 ngày đầu.', 409);
        $by = $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE code=%s", $code));
        if (!$by) return hgs_me_err('me_ref', 'Không có mã mời này, kiểm tra lại giúp nhé.', 404);
        if ($by->dev === $dev) return hgs_me_err('me_ref', 'Đây là mã của chính bạn, gửi nó cho bạn bè nhé.', 409);
        if ($by->ref_by === $dev) return hgs_me_err('me_ref', 'Người này được bạn mời rồi, không mời ngược lại được.', 409);
        // chan 1 mang tao nhieu ho so de nhan thuong
        $ipk = 'hgs_me_ref_' . md5(isset($_SERVER['REMOTE_ADDR']) ? (string) $_SERVER['REMOTE_ADDR'] : '');
        if ((int) get_transient($ipk) >= 5) return hgs_me_err('me_busy', 'Mạng này nhập mã mời nhiều quá, thử lại ngày mai.', 429);
        if (!$wpdb->query($wpdb->prepare("UPDATE $t SET ref_by=%s, ref_at=%s WHERE dev=%s AND ref_by=''", $by->dev, gmdate('Y-m-d H:i:s'), $dev)))
            return hgs_me_err('me_ref', 'Bạn đã nhập mã mời rồi.', 409);
        set_transient($ipk, (int) get_transient($ipk) + 1, DAY_IN_SECONDS);
        hgs_me_add($dev, HGS_ME_REF_NEW, 'Nhập mã mời của bạn bè');
        $name = (string) $wpdb->get_var($wpdb->prepare("SELECT name FROM {$wpdb->prefix}hgs_me WHERE dev=%s", $by->dev));
        return hgs_me_out(hgs_me_get_row($dev, false), array('got' => HGS_ME_REF_NEW, 'refName' => $name));
    }

    // ---- /me/vote {gid}: binh chon (khong co gid: chi lay danh sach)
    function hgs_me2_rest_vote(WP_REST_Request $q) {
        global $wpdb;
        $st = hgs_me2_start($q, true); if (is_wp_error($st)) return $st;
        list($j, $dev, $me) = $st; $p = $wpdb->prefix;
        $gid = isset($j['gid']) ? sanitize_key($j['gid']) : '';
        if ($gid === '') return hgs_me_out($me);
        $ok = false; foreach (hgs_me2_vote_games() as $g) if ($g['id'] === $gid) $ok = true;
        if (!$ok) return hgs_me_err('me_bad', 'Game này không còn trong danh sách bình chọn.', 400);
        $v = hgs_me2_vote_out($dev); $today = hgs_me_vn('Y-m-d'); $rnd = (int) get_option('hgs_me_vote_rnd', 1);
        $cost = 0;
        if (!$v['free']) {
            if ($v['paidLeft'] <= 0) return hgs_me_err('me_much', 'Hôm nay bạn đã bình chọn đủ rồi, mai quay lại nhé.', 429);
            if (!$wpdb->query($wpdb->prepare("UPDATE {$p}hgs_me SET xu=xu-%d WHERE dev=%s AND xu>=%d", HGS_ME_VOTE_XU, $dev, HGS_ME_VOTE_XU)))
                return hgs_me_err('me_poor', 'Chưa đủ xu. Mỗi phiếu thêm cần ' . HGS_ME_VOTE_XU . ' xu.', 409);
            $cost = HGS_ME_VOTE_XU;
            hgs_me_log($dev, -$cost, 'Phiếu bình chọn thêm');
        }
        $wpdb->insert("{$p}hgs_me_vote", array('dev' => $dev, 'rnd' => $rnd, 'gid' => $gid, 'day' => $today, 'xu' => $cost));
        return hgs_me_out(hgs_me_get_row($dev, false), array('voted' => $gid, 'cost' => $cost));
    }

    // ---- /me/suggest {name}: khach de xuat game muon Viet hoa
    function hgs_me2_rest_suggest(WP_REST_Request $q) {
        global $wpdb;
        $st = hgs_me2_start($q, true); if (is_wp_error($st)) return $st;
        list($j, $dev, $me) = $st; $s = $wpdb->prefix . 'hgs_me_sugg';
        $name = mb_substr(trim(preg_replace('/\s+/u', ' ', preg_replace('/[\x00-\x1F<>"`\\\\]/u', '', wp_check_invalid_utf8(isset($j['name']) ? (string) $j['name'] : '')))), 0, 80);
        if (mb_strlen($name) < 2 || preg_match('/(https?:|www\.|t\.me|zalo)/iu', $name)) return hgs_me_err('me_bad', 'Gõ tên game giúp nhé (không cần link).', 400);
        if ((int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM $s WHERE dev=%s AND at>%s", $dev, gmdate('Y-m-d H:i:s', time() - DAY_IN_SECONDS))) >= 3)
            return hgs_me_err('me_much', 'Hôm nay bạn đã đề xuất 3 game rồi, mai gửi tiếp nhé.', 429);
        $wpdb->insert($s, array('dev' => $dev, 'at' => gmdate('Y-m-d H:i:s'), 'name' => $name, 'status' => 0));
        return array('ok' => true);
    }

    // 16/12/2026: phone numbers as the shop writes them (0xxxxxxxxx), '' when it is not one
    function hgs_me2_phone($s) {
        $d = preg_replace('/\D/', '', (string) $s);
        if (strlen($d) >= 11 && strpos($d, '84') === 0) $d = '0' . substr($d, 2);
        return preg_match('/^0\d{9,10}$/', $d) ? $d : '';
    }
    // 16/12/2026: a coupon made for a phone number is accepted only with that billing phone (WooCommerce itself checks the email)
    add_action('woocommerce_after_checkout_validation', function ($data, $errors) {
        if (!function_exists('WC') || !WC() || empty(WC()->cart) || !class_exists('WC_Coupon')) return;
        $ph = hgs_me2_phone(is_array($data) && isset($data['billing_phone']) ? $data['billing_phone'] : '');
        foreach ((array) WC()->cart->get_applied_coupons() as $code) {
            $c = new WC_Coupon($code);
            $want = (string) $c->get_meta('_hgs_phone', true);
            if ($want !== '' && $want !== $ph) $errors->add('hgs_cp_phone', 'Phiếu giảm giá ' . strtoupper($code) . ' chỉ dùng được với số điện thoại đã nhập khi đổi xu.');
        }
    }, 10, 2);

    // ---- /me/coupon {opt, email?, phone?}: doi xu ra phieu giam gia (khong co tren iPhone)
    // 16/12/2026 (shop owner: "ok sua di"): a coupon was a bearer code anyone could use (only usage_limit 1), so farmed xu
    // became coupons that could be sold. Now: only profiles that may exchange xu (hgs_me_xu_why), one use, one per customer,
    // 30 days, and bound to the email (WooCommerce email_restrictions) or phone given here. Both are optional for now
    // because the app does not send them yet; without them the coupon still has usage_limit 1, per-user 1 and 30 days.
    function hgs_me2_rest_coupon(WP_REST_Request $q) {
        global $wpdb;
        $st = hgs_me2_start($q); if (is_wp_error($st)) return $st;
        list($j, $dev, $me) = $st; $p = $wpdb->prefix;
        if ((isset($j['p']) && $j['p'] === 'ios') || $me->plat === 'ios' || !hgs_me2_cp_on()) return hgs_me_err('me_shop_off', 'Chưa mở đổi phiếu giảm giá trên bản này.', 409);
        $opt = null; foreach (hgs_me2_cp_opts() as $x) if ($x['id'] === (isset($j['opt']) ? (string) $j['opt'] : '')) $opt = $x;
        if (!$opt) return hgs_me_err('me_bad', 'Không có phiếu này.', 400);
        $why = hgs_me_xu_why($me); if ($why !== '') return hgs_me_err('me_young', $why, 409);
        $em = isset($j['email']) ? strtolower(trim(sanitize_email((string) $j['email']))) : '';
        $ph = isset($j['phone']) ? trim((string) $j['phone']) : '';
        if ((isset($j['email']) && trim((string) $j['email']) !== '' && !is_email($em)) || ($ph !== '' && hgs_me2_phone($ph) === ''))
            return hgs_me_err('me_bad', 'Email hoặc số điện thoại chưa đúng, kiểm tra lại giúp shop nhé.', 400);
        $ph = $ph !== '' ? hgs_me2_phone($ph) : '';
        if ((int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$p}hgs_me_cp WHERE dev=%s AND at>%s", $dev, gmdate('Y-m-d H:i:s', time() - DAY_IN_SECONDS))) >= 2)
            return hgs_me_err('me_much', 'Mỗi ngày đổi tối đa 2 phiếu, mai đổi tiếp nhé.', 429);
        if (!$wpdb->query($wpdb->prepare("UPDATE {$p}hgs_me SET xu=xu-%d WHERE dev=%s AND xu>=%d", (int) $opt['xu'], $dev, (int) $opt['xu'])))
            return hgs_me_err('me_poor', 'Chưa đủ xu. Cần ' . number_format((int) $opt['xu'], 0, ',', '.') . ' xu.', 409);
        $code = ''; $until = time() + 30 * DAY_IN_SECONDS;
        try {
            for ($i = 0; $i < 5 && $code === ''; $i++) {
                $c = 'HSXU-' . strtoupper(substr(bin2hex(random_bytes(4)), 0, 6));
                if (wc_get_coupon_id_by_code($c)) continue;
                $wc = new WC_Coupon();
                $wc->set_code($c);
                $wc->set_discount_type('fixed_cart');
                $wc->set_amount((int) $opt['vnd']);
                $wc->set_usage_limit(1);
                $wc->set_usage_limit_per_user(1);
                if ($em !== '') $wc->set_email_restrictions(array($em));
                if ($ph !== '') $wc->update_meta_data('_hgs_phone', $ph);
                $wc->set_individual_use(true);
                $wc->set_minimum_amount((int) $opt['min']);
                $wc->set_date_expires($until);
                $wc->set_description('Hóng Sub: đổi ' . (int) $opt['xu'] . ' Hóng Xu (' . $me->name . ', ' . $dev . ')');
                if ($wc->save()) $code = $c;
            }
        } catch (Exception $e) { $code = ''; }
        if ($code === '') {   // khong tao duoc: tra xu lai
            $wpdb->query($wpdb->prepare("UPDATE {$p}hgs_me SET xu=xu+%d WHERE dev=%s", (int) $opt['xu'], $dev));
            return hgs_me_err('me_busy', 'Chưa đổi được, thử lại sau. Xu vẫn còn nguyên.', 500);
        }
        $wpdb->insert("{$p}hgs_me_cp", array('dev' => $dev, 'at' => gmdate('Y-m-d H:i:s'), 'code' => $code, 'vnd' => (int) $opt['vnd'], 'xu' => (int) $opt['xu'], 'until' => gmdate('Y-m-d H:i:s', $until)));
        hgs_me_log($dev, -(int) $opt['xu'], 'Đổi phiếu giảm giá ' . number_format((int) $opt['vnd'], 0, ',', '.') . 'đ');
        return hgs_me_out(hgs_me_get_row($dev, false), array('coupon' => $code, 'vnd' => (int) $opt['vnd'], 'until' => $until * 1000));
    }

    add_action('rest_api_init', function () {
        foreach (array('/top' => 'hgs_me2_rest_top', '/ref' => 'hgs_me2_rest_ref', '/vote' => 'hgs_me2_rest_vote', '/suggest' => 'hgs_me2_rest_suggest', '/coupon' => 'hgs_me2_rest_coupon') as $p => $cb)
            register_rest_route('hgs-sub/v1', '/me' . $p, array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => $cb));
    });

    // mot lan (13/12/2026, shop: "len cap nhat hom nay luon di, thay vi cho 24h"): gio choi truoc khi co bang tuan/thang/nam
    // (ho so co tu 12/12/2026, nen tong gio choi cua moi nguoi deu nam trong tuan 50, thang 12 va nam 2026) dua vao cac bang nay,
    // va gio choi tung game vao bang theo game. GREATEST: khong cong trung phan da dem.
    add_action('init', function () {
        if (get_option('hgs_me2_bf') === '1') return;
        update_option('hgs_me2_bf', '1', false);
        global $wpdb;
        hgs_me2_db(); $p = $wpdb->prefix;
        $keys = array();
        if (hgs_me2_wk() === '2026-W50') $keys[] = '2026-W50';
        if (hgs_me2_mo() === 'M2026-12') $keys[] = 'M2026-12';
        if (hgs_me2_yr() === 'Y2026') $keys[] = 'Y2026';
        foreach ($keys as $k)
            $wpdb->query($wpdb->prepare("INSERT INTO {$p}hgs_me_wk (dev,wk,mins) SELECT dev, %s, mins FROM {$p}hgs_me WHERE mins>0 ON DUPLICATE KEY UPDATE mins=GREATEST({$p}hgs_me_wk.mins, VALUES(mins))", $k));
        foreach ($wpdb->get_results("SELECT dev, games FROM {$p}hgs_me WHERE mins>0") as $r) {
            $g = json_decode((string) $r->games, true); if (!is_array($g)) continue;
            foreach ($g as $name => $m) if ((int) $m > 0)
                $wpdb->query($wpdb->prepare("INSERT INTO {$p}hgs_me_gm (dev,game,mins) VALUES (%s,%s,%d) ON DUPLICATE KEY UPDATE mins=GREATEST(mins, VALUES(mins))", $r->dev, mb_substr((string) $name, 0, 80), (int) $m));
        }
    }, 31);

    // top 10 tuan truoc nhan danh hieu "Top 10 tuan" (chay 1 lan moi tuan, khi co nguoi mo app)
    add_action('init', function () {
        $last = hgs_me2_wk(time() - 7 * DAY_IN_SECONDS);
        if (get_option('hgs_me_top10_wk') === $last) return;
        global $wpdb;
        hgs_me2_db();
        update_option('hgs_me_top10_wk', $last, false);
        $hid = hgs_me2_hidden();
        $devs = $wpdb->get_col($wpdb->prepare("SELECT dev FROM {$wpdb->prefix}hgs_me_wk WHERE wk=%s AND mins>0 ORDER BY mins DESC LIMIT 15", $last));
        $devs = array_slice(array_values(array_diff($devs, $hid)), 0, 10);
        $all = array_values(array_unique(array_merge((array) get_option('hgs_me_top10', array()), $devs)));
        update_option('hgs_me_top10', $all, false);
    });

    // ================= trang quan tri: Hong Sub VIP > Xep hang, moi ban, binh chon
    add_action('admin_post_hgs_me2', function () {
        global $wpdb;
        if (!current_user_can('manage_options')) wp_die('no');
        check_admin_referer('hgs_me2');
        hgs_me2_db(); $p = $wpdb->prefix;
        $do = isset($_POST['do']) ? sanitize_key($_POST['do']) : '';
        $id = isset($_POST['id']) ? (int) $_POST['id'] : 0;
        $msg = '';
        $games = hgs_me2_vote_games();
        if ($do === 'vadd' || $do === 'sok') {
            $name = $do === 'sok' ? (string) $wpdb->get_var($wpdb->prepare("SELECT name FROM {$p}hgs_me_sugg WHERE id=%d", $id)) : sanitize_text_field(wp_unslash(isset($_POST['name']) ? $_POST['name'] : ''));
            if ($name !== '') { $games[] = array('id' => 'g' . substr(md5($name . microtime()), 0, 8), 'name' => mb_substr($name, 0, 80)); update_option('hgs_me_vote_games', $games, false); $msg = 'Đã thêm ' . $name . ' vào bình chọn.'; }
            if ($do === 'sok') $wpdb->update("{$p}hgs_me_sugg", array('status' => 1), array('name' => $name, 'status' => 0));
        } elseif ($do === 'vdel') {
            $gid = sanitize_key(isset($_POST['gid']) ? $_POST['gid'] : '');
            update_option('hgs_me_vote_games', array_values(array_filter($games, function ($g) use ($gid) { return $g['id'] !== $gid; })), false); $msg = 'Đã bỏ game khỏi bình chọn.';
        } elseif ($do === 'vnew') {
            update_option('hgs_me_vote_rnd', (int) get_option('hgs_me_vote_rnd', 1) + 1, false); $msg = 'Đã bắt đầu vòng bình chọn mới, số phiếu về 0.';
        } elseif ($do === 'sno') {
            $wpdb->update("{$p}hgs_me_sugg", array('status' => 2), array('id' => $id)); $msg = 'Đã bỏ qua đề xuất.';
        } elseif ($do === 'set') {
            update_option('hgs_me_cp_on', !empty($_POST['cp']) ? '1' : '0', false);
            update_option('hgs_me_vote_note', sanitize_text_field(wp_unslash(isset($_POST['note']) ? $_POST['note'] : '')), false);
            $o = array();
            foreach (array('c20', 'c50') as $k) {
                $v = (int) (isset($_POST['vnd_' . $k]) ? $_POST['vnd_' . $k] : 0); $x = (int) (isset($_POST['xu_' . $k]) ? $_POST['xu_' . $k] : 0); $mi = (int) (isset($_POST['min_' . $k]) ? $_POST['min_' . $k] : 0);
                if ($v > 0 && $x > 0) $o[] = array('id' => $k, 'vnd' => $v, 'xu' => $x, 'min' => max(0, $mi));
            }
            if ($o) update_option('hgs_me_cp', $o, false);
            $h = array_values(array_filter(array_map(function ($s) { return preg_replace('/[^a-f0-9d]/', '', trim($s)); }, explode("\n", isset($_POST['hide']) ? wp_unslash($_POST['hide']) : '')), 'strlen'));
            update_option('hgs_me_hide', $h, false);
            $msg = 'Đã lưu.';
        }
        wp_safe_redirect(admin_url('admin.php?page=hgs-me2' . ($msg ? '&msg=' . rawurlencode($msg) : ''))); exit;
    });

    add_action('admin_menu', function () {
        add_submenu_page('hgs-vip', 'Xếp hạng, mời bạn, bình chọn', 'Xếp hạng, bình chọn', 'manage_options', 'hgs-me2', function () {
            global $wpdb;
            if (!current_user_can('manage_options')) return;
            hgs_me2_db(); $p = $wpdb->prefix;
            $f = function ($do, $id, $label, $extra = '') {
                return '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '" style="display:inline">' . wp_nonce_field('hgs_me2', '_wpnonce', true, false)
                    . '<input type="hidden" name="action" value="hgs_me2"><input type="hidden" name="do" value="' . esc_attr($do) . '"><input type="hidden" name="id" value="' . (int) $id . '">'
                    . $extra . '<button class="button button-small">' . esc_html($label) . '</button></form> ';
            };
            echo '<div class="wrap"><h1>Hóng Sub - Xếp hạng, mời bạn, bình chọn</h1>';
            if (!empty($_GET['msg'])) echo '<div class="notice notice-info"><p>' . esc_html(wp_unslash(rawurldecode($_GET['msg']))) . '</p></div>';
            // binh chon
            $rnd = (int) get_option('hgs_me_vote_rnd', 1);
            $cnt = array(); foreach ($wpdb->get_results($wpdb->prepare("SELECT gid, COUNT(*) n, COUNT(DISTINCT dev) u FROM {$p}hgs_me_vote WHERE rnd=%d GROUP BY gid", $rnd)) as $x) $cnt[$x->gid] = $x;
            echo '<h2>Bình chọn game Việt hóa tiếp theo (vòng ' . $rnd . ')</h2><table class="widefat striped" style="max-width:760px"><thead><tr><th>Game</th><th>Phiếu</th><th>Số người</th><th></th></tr></thead><tbody>';
            foreach (hgs_me2_vote_games() as $g) echo '<tr><td>' . esc_html($g['name']) . '</td><td>' . (isset($cnt[$g['id']]) ? (int) $cnt[$g['id']]->n : 0) . '</td><td>' . (isset($cnt[$g['id']]) ? (int) $cnt[$g['id']]->u : 0) . '</td><td>'
                . $f('vdel', 0, 'Bỏ khỏi bình chọn', '<input type="hidden" name="gid" value="' . esc_attr($g['id']) . '">') . '</td></tr>';
            if (!hgs_me2_vote_games()) echo '<tr><td colspan="4">Chưa có game nào. Thêm game ở dưới thì khách mới bình chọn được.</td></tr>';
            echo '</tbody></table><p>' . $f('vadd', 0, 'Thêm game', '<input name="name" placeholder="Tên game" style="width:260px"> ') . $f('vnew', 0, 'Bắt đầu vòng mới (số phiếu về 0)') . '</p>';
            $ss = $wpdb->get_results("SELECT s.*, m.name who FROM {$p}hgs_me_sugg s LEFT JOIN {$p}hgs_me m ON m.dev=s.dev WHERE s.status=0 ORDER BY s.id DESC LIMIT 100");
            echo '<h3>Khách đề xuất (' . count($ss) . ')</h3><table class="widefat striped" style="max-width:760px"><tbody>';
            foreach ($ss as $s) echo '<tr><td>' . esc_html($s->name) . '</td><td>' . esc_html($s->who) . '</td><td>' . esc_html(hgs_me_vn('H:i d/m', strtotime($s->at . ' UTC'))) . '</td><td>' . $f('sok', $s->id, 'Đưa vào bình chọn') . $f('sno', $s->id, 'Bỏ qua') . '</td></tr>';
            if (!$ss) echo '<tr><td>Chưa có đề xuất mới.</td></tr>';
            echo '</tbody></table>';
            // moi ban
            $top = $wpdb->get_results("SELECT r.code, r.n_ok, m.name, (SELECT COUNT(*) FROM {$p}hgs_me_ref x WHERE x.ref_by=r.dev) nall FROM {$p}hgs_me_ref r JOIN {$p}hgs_me m ON m.dev=r.dev WHERE r.dev IN (SELECT ref_by FROM {$p}hgs_me_ref WHERE ref_by<>'') ORDER BY nall DESC LIMIT 20");
            $nRef = (int) $wpdb->get_var("SELECT COUNT(*) FROM {$p}hgs_me_ref WHERE ref_by<>''");
            echo '<h2>Mời bạn</h2><p><b>' . $nRef . '</b> người mới vào nhờ mã mời. Bạn mới +' . HGS_ME_REF_NEW . ' xu, người mời +' . HGS_ME_REF_GET . ' xu khi bạn mới chơi đủ ' . HGS_ME_REF_MIN . ' phút (tối đa ' . HGS_ME_REF_CAP . ' bạn).</p>'
                . '<table class="widefat striped" style="max-width:760px"><thead><tr><th>Người mời</th><th>Mã</th><th>Đã mời</th><th>Đã nhận thưởng</th></tr></thead><tbody>';
            foreach ($top as $x) echo '<tr><td>' . esc_html($x->name) . '</td><td><code>' . esc_html($x->code) . '</code></td><td>' . (int) $x->nall . '</td><td>' . (int) $x->n_ok . '</td></tr>';
            if (!$top) echo '<tr><td colspan="4">Chưa ai mời bạn.</td></tr>';
            echo '</tbody></table>';
            // phieu giam gia
            $nCp = $wpdb->get_row("SELECT COUNT(*) n, COALESCE(SUM(vnd),0) v FROM {$p}hgs_me_cp");
            $o = array(); foreach (hgs_me2_cp_opts() as $x) $o[$x['id']] = $x;
            echo '<h2>Cài đặt</h2><form method="post" action="' . esc_url(admin_url('admin-post.php')) . '" style="background:#fff;border:1px solid #dcdcde;padding:12px 16px;max-width:760px">' . wp_nonce_field('hgs_me2', '_wpnonce', true, false)
                . '<input type="hidden" name="action" value="hgs_me2"><input type="hidden" name="do" value="set">'
                . '<p><label><input type="checkbox" name="cp" value="1"' . checked(get_option('hgs_me_cp_on', '1') === '1', true, false) . '> Cho khách đổi Hóng Xu ra phiếu giảm giá shop (không có trên iPhone)' . (class_exists('WC_Coupon') ? '' : ' <b>(chưa thấy WooCommerce nên chưa chạy)</b>') . '</label></p>';
            foreach (array('c20', 'c50') as $k) echo '<p>Phiếu ' . $k . ': giảm <input type="number" name="vnd_' . $k . '" value="' . (isset($o[$k]) ? (int) $o[$k]['vnd'] : '') . '" style="width:100px">đ = <input type="number" name="xu_' . $k . '" value="' . (isset($o[$k]) ? (int) $o[$k]['xu'] : '') . '" style="width:80px"> xu, đơn từ <input type="number" name="min_' . $k . '" value="' . (isset($o[$k]) ? (int) $o[$k]['min'] : '') . '" style="width:100px">đ</p>';
            echo '<p>Đã đổi ' . (int) $nCp->n . ' phiếu, tổng ' . number_format((int) $nCp->v, 0, ',', '.') . 'đ. Mỗi phiếu dùng 1 lần, hạn 30 ngày, mã bắt đầu bằng HSXU (xem ở WooCommerce › Mã ưu đãi).</p>'
                . '<p>Ghi chú trên khung bình chọn (không bắt buộc):<br><input name="note" value="' . esc_attr(get_option('hgs_me_vote_note', '')) . '" style="width:100%" placeholder="Ví dụ: Game nhiều phiếu nhất cuối tháng 12 shop Việt hóa trước"></p>'
                . '<p>Máy ẩn khỏi bảng xếp hạng (mỗi dòng một mã máy, ví dụ máy thử của shop):<br><textarea name="hide" rows="3" style="width:100%">' . esc_textarea(implode("\n", hgs_me2_hidden())) . '</textarea></p>'
                . '<button class="button button-primary">Lưu</button></form></div>';
        });
    }, 21);
}
} }
if (function_exists('hgs_me_table')) hgs_me2_boot(); else add_action('after_setup_theme', 'hgs_me2_boot', 1);
