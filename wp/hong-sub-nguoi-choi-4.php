<?php
// Hong Sub - Nguoi choi 4 (WPCode snippet rieng, chay CUNG cac snippet "Hong Sub - Nguoi choi", "Nguoi choi 2", "Nguoi choi 3").
// 15/12/2026, shop: "cai tien ho so game thu", "cho theo game nhin roi, bang xep hang tuan thang nam tong gio thi nhieu qua",
// "khach VIP de chu ra luon di", "muc ban be, de xuat ban de ket", "danh sach 50 nhieu qua", "game de anh minh hoa cho dep", "lam het di".
//   - Anh bia ho so (chon trong danh sach co san; vai anh can cap, vai anh danh cho khach da mua goi VIP), mot cau gioi thieu, may PS4/PS5,
//     3 game yeu thich (chon trong cac game da choi voi Hong Sub; chua chon thi lay 3 game choi nhieu nhat).
//   - Nhiem vu hom nay: diem danh, choi 30 phut, binh chon 1 game; xong ca 3 duoc them xu. Bam "Nhan" de lay xu.
//   - Bang xep hang chi tra ve top 10 (truoc la 50) + hang cua minh. Hang cua minh trong 3 game choi nhieu nhat.
//   - Goi y ket ban: nguoi choi cung game, moi choi gan day. App bo nhung nguoi da la ban hoac da gui loi moi.
//   - Anh game: lay anh san pham cua chinh shop (WooCommerce) theo ten game; shop sua anh sai o Quan tri > Hong Sub VIP > Anh game.
// Khong dem so cau dich.

if (!defined('HGS_ME_Q_PLAY')) define('HGS_ME_Q_PLAY', 30);    // phut choi cho nhiem vu "choi"
if (!defined('HGS_ME_Q_PLAY_XU')) define('HGS_ME_Q_PLAY_XU', 15);
if (!defined('HGS_ME_Q_VOTE_XU')) define('HGS_ME_Q_VOTE_XU', 5);
if (!defined('HGS_ME_Q_ALL_XU')) define('HGS_ME_Q_ALL_XU', 20);
if (!defined('HGS_ME_TOP_N')) define('HGS_ME_TOP_N', 10);      // so nguoi tren bang xep hang

if (!function_exists('hgs_me4_boot')) { function hgs_me4_boot() {
if (function_exists('hgs_me_table') && !function_exists('hgs_me4_db')) {
    function hgs_me4_db() {
        global $wpdb;
        if (get_option('hgs_me4_db') === '1') return;
        $t = hgs_me_table();
        $cols = $wpdb->get_col("SHOW COLUMNS FROM $t", 0);
        $add = array('cover' => "varchar(16) NOT NULL DEFAULT ''", 'bio' => "varchar(160) NOT NULL DEFAULT ''", 'cons' => "varchar(8) NOT NULL DEFAULT ''",
            'fav' => "varchar(400) NOT NULL DEFAULT ''", 'q_day' => "char(10) NOT NULL DEFAULT ''", 'q_paid' => "varchar(40) NOT NULL DEFAULT ''");
        foreach ($add as $c => $def) if (!in_array($c, $cols, true)) $wpdb->query("ALTER TABLE $t ADD COLUMN $c $def");
        $cols = $wpdb->get_col("SHOW COLUMNS FROM $t", 0);
        foreach (array_keys($add) as $c) if (!in_array($c, $cols, true)) return;
        update_option('hgs_me4_db', '1', false);
    }
    function hgs_me4_ok() { hgs_me4_db(); return get_option('hgs_me4_db') === '1'; }
    function hgs_me4_vip($dev) { return function_exists('hgs_me3_is_vip') && hgs_me3_is_vip($dev); }

    // ---- anh bia: app ve bang mau, may chu chi giu ma. lv: cap can dat; gold: khach da mua goi VIP
    function hgs_me4_covers() {
        return array(
            array('id' => 'hoanghon', 'name' => 'Hoàng hôn'),
            array('id' => 'demxanh', 'name' => 'Đêm xanh'),
            array('id' => 'rung', 'name' => 'Rừng sương'),
            array('id' => 'phonhon', 'name' => 'Phố đêm'),
            array('id' => 'lua', 'name' => 'Lửa', 'lv' => 10),
            array('id' => 'bang', 'name' => 'Băng giá', 'lv' => 15),
            array('id' => 'hoangkim', 'name' => 'Hoàng kim', 'gold' => 1),
            array('id' => 'tim', 'name' => 'Tím huyền bí', 'gold' => 1),
            array('id' => 'ngan', 'name' => 'Ngân hà', 'gold' => 1),
            array('id' => 'rong', 'name' => 'Rồng thiêng', 'gold' => 1, 'lv' => 10),
        );
    }
    function hgs_me4_cover_ok($id, $lv, $vip) {
        foreach (hgs_me4_covers() as $c) if ($c['id'] === $id) return (empty($c['gold']) || $vip) && $lv >= (isset($c['lv']) ? (int) $c['lv'] : 0);
        return false;
    }
    function hgs_me4_cover_show($r, $vip) {
        $lv = hgs_me_level($r->xu_all); $c = isset($r->cover) ? (string) $r->cover : '';
        if ($c !== '' && hgs_me4_cover_ok($c, $lv['lv'], $vip)) return $c;
        return $vip ? 'hoangkim' : 'hoanghon';
    }

    // ---- gioi thieu: toi da 80 ky tu, khong link, khong so dien thoai, khong tu khong phu hop
    function hgs_me4_cleanbio($s) {
        $s = wp_check_invalid_utf8((string) $s);
        $s = preg_replace('/[\x00-\x1F\x7F<>"`\\\\{}\[\]|]/u', '', $s);
        $s = preg_replace('/\s+/u', ' ', trim($s));
        if ($s === '') return '';
        if (preg_match('/(https?:|www\.|\.com|\.vn|\.net|t\.me|zalo|facebook|fb\.)/iu', $s)) return false;
        if (preg_match('/\d[\d .\-]{6,}\d/u', $s)) return false;
        $bad = (array) get_option('hgs_me_badwords', array());
        foreach ($bad as $w) { $w = trim((string) $w); if ($w !== '' && mb_stripos($s, $w) !== false) return false; }
        return mb_strlen($s) <= 80 ? $s : false;
    }
    // game yeu thich da chon (chi giu game da choi), chua chon thi 3 game choi nhieu nhat
    function hgs_me4_fav($r, $fill = true) {
        $g = json_decode((string) $r->games, true); if (!is_array($g)) $g = array();
        $f = json_decode((string) $r->fav, true); if (!is_array($f)) $f = array();
        $out = array(); foreach ($f as $n) if (is_string($n) && isset($g[$n]) && !in_array($n, $out, true)) $out[] = $n;
        if ($fill && !$out) { arsort($g); $out = array_slice(array_map('strval', array_keys($g)), 0, 3); }
        $res = array(); foreach (array_slice($out, 0, 3) as $n) $res[] = array('g' => $n, 'h' => isset($g[$n]) ? round($g[$n] / 60, 1) : 0);
        return $res;
    }

    // ---- nhiem vu hom nay
    function hgs_me4_quests($r) {
        global $wpdb;
        $today = hgs_me_vn('Y-m-d');
        $paid = ($r->q_day === $today && $r->q_paid !== '') ? explode(',', $r->q_paid) : array();
        $pmin = $r->pday === $today ? (int) $r->pmin : 0;
        $hasVote = function_exists('hgs_me2_vote_games') && count(hgs_me2_vote_games()) > 0;
        $nv = $hasVote ? (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$wpdb->prefix}hgs_me_vote WHERE dev=%s AND day=%s", $r->dev, $today)) : 0;
        $list = array(
            array('k' => 'ck', 'name' => 'Điểm danh hôm nay', 'have' => $r->ck_last === $today ? 1 : 0, 'need' => 1, 'xu' => 0, 'auto' => 1),
            array('k' => 'play', 'name' => 'Chơi game với Hóng Sub ' . HGS_ME_Q_PLAY . ' phút', 'have' => min($pmin, HGS_ME_Q_PLAY), 'need' => HGS_ME_Q_PLAY, 'xu' => HGS_ME_Q_PLAY_XU, 'unit' => 'phút'),
        );
        if ($hasVote) $list[] = array('k' => 'vote', 'name' => 'Bình chọn 1 game Việt hóa tiếp theo', 'have' => min($nv, 1), 'need' => 1, 'xu' => HGS_ME_Q_VOTE_XU);
        $all = 1;
        foreach ($list as $i => $q) { $done = $q['have'] >= $q['need']; if (!$done) $all = 0;
            $list[$i]['done'] = $done ? 1 : 0; $list[$i]['paid'] = (!empty($q['auto']) && $done) || in_array($q['k'], $paid, true) ? 1 : 0; }
        return array('list' => $list, 'all' => array('xu' => HGS_ME_Q_ALL_XU, 'done' => $all, 'paid' => in_array('all', $paid, true) ? 1 : 0),
            'ends' => strtotime(hgs_me_vn('Y-m-d', time() + DAY_IN_SECONDS) . ' 00:00:00 Asia/Ho_Chi_Minh') * 1000);
    }

    // ---- them vao ho so gui ve app
    add_filter('hgs_me_out', function ($o, $r) {
        if (!hgs_me4_ok()) return $o;
        global $wpdb;
        $r2 = $wpdb->get_row($wpdb->prepare("SELECT * FROM " . hgs_me_table() . " WHERE dev=%s", $r->dev));
        if (!$r2) return $o;
        $vip = hgs_me4_vip($r->dev); $lv = hgs_me_level($r2->xu_all);
        $cv = array();
        foreach (hgs_me4_covers() as $c) $cv[] = array('id' => $c['id'], 'name' => $c['name'], 'gold' => !empty($c['gold']) ? 1 : 0, 'lv' => isset($c['lv']) ? (int) $c['lv'] : 0,
            'own' => hgs_me4_cover_ok($c['id'], $lv['lv'], $vip) ? 1 : 0,
            'need' => !empty($c['gold']) ? (!empty($c['lv']) ? 'Khách VIP, cấp ' . $c['lv'] : 'Khách VIP') : (!empty($c['lv']) ? 'Cấp ' . $c['lv'] : ''));
        $g = json_decode((string) $r2->games, true); if (!is_array($g)) $g = array(); arsort($g);
        $o['cover'] = hgs_me4_cover_show($r2, $vip);
        $o['covers'] = $cv;
        $o['bio'] = (string) $r2->bio;
        $o['cons'] = (string) $r2->cons;
        $o['fav'] = hgs_me4_fav($r2);
        $o['favSet'] = count(hgs_me4_fav($r2, false)) ? 1 : 0;
        $o['played'] = array_slice(array_map('strval', array_keys($g)), 0, 40);
        $o['quest'] = hgs_me4_quests($r2);
        return $o;
    }, 30, 2);

    function hgs_me4_start(WP_REST_Request $q, $make = true) {
        $j = $q->get_json_params(); if (!is_array($j)) $j = array();
        $dev = hgs_me_dev($j); if (!$dev) return hgs_me_err('me_bad', 'Thiếu mã máy.', 400);
        $r = hgs_me_get_row($dev, $make); if (is_wp_error($r)) return $r;
        if (!hgs_me4_ok()) return hgs_me_err('me_busy', 'Máy chủ đang cập nhật, thử lại sau ít phút.', 503);
        return array($j, $dev, $r);
    }

    // ---- /me/info {bio, cons, fav: [ten game], cover}
    function hgs_me4_rest_info(WP_REST_Request $q) {
        global $wpdb;
        $st = hgs_me4_start($q); if (is_wp_error($st)) return $st;
        list($j, $dev) = $st; $t = hgs_me_table();
        $r = $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE dev=%s", $dev));
        $set = array();
        if (isset($j['bio'])) {
            $b = hgs_me4_cleanbio($j['bio']);
            if ($b === false) return hgs_me_err('me_bio', 'Lời giới thiệu tối đa 80 ký tự, không có link, số điện thoại hay từ không phù hợp.', 400);
            $set['bio'] = $b;
        }
        if (isset($j['cons'])) { $c = (string) $j['cons']; if (in_array($c, array('', 'ps4', 'ps5', 'ca2'), true)) $set['cons'] = $c; }
        if (isset($j['fav']) && is_array($j['fav'])) {
            $g = json_decode((string) $r->games, true); if (!is_array($g)) $g = array();
            $f = array(); foreach ($j['fav'] as $n) { $n = (string) $n; if (isset($g[$n]) && !in_array($n, $f, true)) $f[] = $n; if (count($f) >= 3) break; }
            $set['fav'] = $f ? wp_json_encode($f, JSON_UNESCAPED_UNICODE) : '';
        }
        if (isset($j['cover'])) {
            $c = sanitize_key($j['cover']); $lv = hgs_me_level($r->xu_all);
            if ($c !== '' && !hgs_me4_cover_ok($c, $lv['lv'], hgs_me4_vip($dev))) return hgs_me_err('me_cover', 'Bạn chưa mở khóa ảnh bìa này.', 400);
            $set['cover'] = $c;
        }
        if ($set) $wpdb->update($t, $set, array('dev' => $dev));
        return hgs_me_out(hgs_me_get_row($dev, false));
    }

    // ---- /me/quest {k: play|vote|all}: nhan xu nhiem vu hom nay (moi nhiem vu 1 lan/ngay)
    function hgs_me4_rest_quest(WP_REST_Request $q) {
        global $wpdb;
        $st = hgs_me4_start($q); if (is_wp_error($st)) return $st;
        list($j, $dev) = $st; $t = hgs_me_table(); $today = hgs_me_vn('Y-m-d');
        $k = isset($j['k']) ? sanitize_key($j['k']) : '';
        $wpdb->query($wpdb->prepare("UPDATE $t SET q_day=%s, q_paid='' WHERE dev=%s AND q_day<>%s", $today, $dev, $today));
        $r = $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE dev=%s", $dev));
        $qs = hgs_me4_quests($r); $xu = 0; $why = '';
        if ($k === 'all') { if (!$qs['all']['done']) return hgs_me_err('me_q', 'Làm xong các nhiệm vụ hôm nay trước nhé.', 400); $xu = HGS_ME_Q_ALL_XU; $why = 'Xong nhiệm vụ hôm nay'; }
        else {
            foreach ($qs['list'] as $x) if ($x['k'] === $k && empty($x['auto'])) { if (!$x['done']) return hgs_me_err('me_q', 'Nhiệm vụ này chưa xong.', 400); $xu = (int) $x['xu']; $why = 'Nhiệm vụ: ' . $x['name']; }
            if (!$xu) return hgs_me_err('me_q', 'Không có nhiệm vụ này.', 400);
        }
        // chi 1 lan, du app gui 2 lan cung luc
        $n = $wpdb->query($wpdb->prepare("UPDATE $t SET q_paid=IF(q_paid='',%s,CONCAT(q_paid,',',%s)) WHERE dev=%s AND q_day=%s AND FIND_IN_SET(%s,q_paid)=0", $k, $k, $dev, $today, $k));
        $got = 0; if ($n) { hgs_me_add($dev, $xu, $why); $got = $xu; }
        return hgs_me_out(hgs_me_get_row($dev, false), array('got' => $got));
    }

    // ---- /me/myrk: hang cua minh trong 3 game choi nhieu nhat
    function hgs_me4_rest_myrk(WP_REST_Request $q) {
        global $wpdb;
        $st = hgs_me4_start($q, false); if (is_wp_error($st)) return $st;
        list($j, $dev) = $st; $p = $wpdb->prefix;
        if (function_exists('hgs_me2_db')) hgs_me2_db();
        $hid = function_exists('hgs_me2_hidden') ? hgs_me2_hidden() : array();
        $hidSql = $hid ? " AND dev NOT IN ('" . implode("','", array_map('esc_sql', $hid)) . "')" : '';
        $out = array();
        foreach ($wpdb->get_results($wpdb->prepare("SELECT game, mins FROM {$p}hgs_me_gm WHERE dev=%s AND mins>0 ORDER BY mins DESC LIMIT 3", $dev)) as $x) {
            $above = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$p}hgs_me_gm WHERE game=%s AND mins>%d $hidSql", $x->game, $x->mins));
            $n = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$p}hgs_me_gm WHERE game=%s AND mins>0 $hidSql", $x->game));
            $out[] = array('g' => $x->game, 'rk' => $above + 1, 'n' => max($n, $above + 1), 'v' => (int) $x->mins);
        }
        return array('ok' => true, 'rows' => $out);
    }

    // ---- /me/sugg {skip: [pid]}: goi y ket ban
    function hgs_me4_rest_sugg(WP_REST_Request $q) {
        global $wpdb;
        $st = hgs_me4_start($q, false); if (is_wp_error($st)) return $st;
        list($j, $dev, $me) = $st; $p = $wpdb->prefix; $m = hgs_me_table();
        if (function_exists('hgs_me2_db')) hgs_me2_db();
        $skip = array(); if (isset($j['skip']) && is_array($j['skip'])) foreach (array_slice($j['skip'], 0, 300) as $s) { $s = preg_replace('/[^a-f0-9]/', '', (string) $s); if (strlen($s) === 10) $skip[$s] = 1; }
        $hid = function_exists('hgs_me2_hidden') ? hgs_me2_hidden() : array(); $hid[] = $dev;
        $hidSql = "'" . implode("','", array_map('esc_sql', $hid)) . "'";
        $since = gmdate('Y-m-d H:i:s', time() - 14 * DAY_IN_SECONDS);
        $day = gmdate('Y-m-d H:i:s', time() - DAY_IN_SECONDS);
        $mine = $wpdb->get_col($wpdb->prepare("SELECT game FROM {$p}hgs_me_gm WHERE dev=%s AND mins>0 ORDER BY mins DESC LIMIT 5", $dev));
        $cand = array();   // dev => ly do
        if ($mine) {
            $in = "'" . implode("','", array_map('esc_sql', $mine)) . "'";
            foreach ($wpdb->get_results($wpdb->prepare("SELECT g.dev, g.game FROM {$p}hgs_me_gm g JOIN $m m ON m.dev=g.dev
                WHERE g.game IN ($in) AND g.mins>=10 AND m.seen>%s AND g.dev NOT IN ($hidSql) ORDER BY m.seen DESC LIMIT 60", $since)) as $x)
                if (!isset($cand[$x->dev])) $cand[$x->dev] = 'Cùng chơi ' . $x->game;
        }
        foreach ($wpdb->get_col($wpdb->prepare("SELECT dev FROM $m WHERE seen>%s AND mins>=30 AND dev NOT IN ($hidSql) ORDER BY seen DESC LIMIT 30", $day)) as $d)
            if (!isset($cand[$d])) $cand[$d] = 'Mới chơi hôm nay';
        if (!$cand) return array('ok' => true, 'rows' => array());
        $cards = function_exists('hgs_me3_cards') ? hgs_me3_cards(array_keys($cand)) : array();
        $tn = array(); foreach (hgs_me_titles() as $x) $tn[$x['id']] = $x;
        $in = "'" . implode("','", array_map('esc_sql', array_keys($cand))) . "'";
        $rows = array();
        foreach ($wpdb->get_results("SELECT dev, name, av, title, xu_all, seen FROM $m WHERE dev IN ($in)") as $r) {
            $c = isset($cards[$r->dev]) ? $cards[$r->dev] : array(); if (empty($c['pid']) || isset($skip[$c['pid']])) continue;
            $lv = hgs_me_level($r->xu_all); $tt = isset($tn[$r->title]) ? $tn[$r->title] : $tn['tanbinh'];
            $rows[] = array_merge(array('name' => $r->name, 'av' => $r->av ? $r->av : 'pad', 'lv' => $lv['lv'], 'tt' => $tt['name'], 'r' => (int) $tt['r'],
                'why' => $cand[$r->dev], 'same' => strpos($cand[$r->dev], 'Cùng chơi') === 0 ? 1 : 0, 's' => strtotime($r->seen . ' UTC')), $c);
        }
        usort($rows, function ($a, $b) { return ($b['same'] - $a['same']) ?: ($b['s'] - $a['s']); });
        $rows = array_slice($rows, 0, 8);
        foreach ($rows as $i => $x) unset($rows[$i]['s'], $rows[$i]['same']);
        return array('ok' => true, 'rows' => $rows);
    }

    // ---- anh game: anh san pham cua shop theo ten game
    function hgs_me4_norm($s) {
        $s = html_entity_decode(wp_strip_all_tags((string) $s), ENT_QUOTES, 'UTF-8');
        $s = remove_accents(mb_strtolower($s));
        $s = str_replace(array('’', '‘', '™', '®', '©'), array("'", "'", '', '', ''), $s);
        $s = preg_replace('/\((?:[^)]*)\)|\[(?:[^\]]*)\]/u', ' ', $s);
        $s = preg_replace('/\b(dia game|dia|game|ban tieng viet|tieng viet|tieng anh|like new|ps4|ps5|digital|deluxe|ultimate|standard|gold|complete|edition|remastered|enhanced|legacy|definitive|director\'?s cut|goty|game of the year)\b/u', ' ', $s);
        $s = preg_replace("/[^a-z0-9 ]+/", ' ', str_replace("'", '', $s));
        return trim(preg_replace('/\s+/', ' ', $s));
    }
    function hgs_me4_nums($s) {
        $o = array(); foreach (explode(' ', $s) as $w) if (preg_match('/^(\d+|[ivx]+)$/', $w)) $o[] = $w;
        sort($o); return implode(',', $o);
    }
    function hgs_me4_find_img($name) {
        if (!class_exists('WooCommerce')) return '';
        $want = hgs_me4_norm($name); if ($want === '') return '';
        // "Marvel's" khong khop "Marvel’s" trong ten san pham: bo 's va dau nhay truoc khi tim
        $q = preg_replace("/['’‘]s\\b/u", '', $name);
        $q = trim(preg_replace('/[^\p{L}\p{N}\s\-:]+/u', ' ', str_replace(array('™', '®'), '', $q)));
        $ids = get_posts(array('post_type' => 'product', 'post_status' => 'publish', 's' => $q, 'posts_per_page' => 30, 'fields' => 'ids', 'no_found_rows' => true, 'suppress_filters' => false));
        $best = 0; $bestScore = 0;
        foreach ($ids as $id) {
            $title = get_the_title($id);
            if (preg_match('/combo|\+|bundle/i', $title)) continue;
            if (!get_post_thumbnail_id($id)) continue;
            $have = hgs_me4_norm($title); if ($have === '') continue;
            // so phan/so La Ma phai giong nhau: GTA V khong lay anh GTA VI, Spider-Man 2 khong lay Spider-Man 1
            if (hgs_me4_nums($have) !== hgs_me4_nums($want)) continue;
            similar_text($want, $have, $pct);
            if ($have === $want) $pct = 100;
            if ($pct < 84) continue;
            if (has_term('game-digital', 'product_cat', $id) || stripos($title, 'digital') !== false) $pct += 10;   // uu tien anh bia game (ban digital), khong phai anh chup dia
            if ($pct > $bestScore) { $bestScore = $pct; $best = $id; }
        }
        if (!$best || $bestScore < 84) return '';
        $u = wp_get_attachment_image_url(get_post_thumbnail_id($best), 'medium');
        return $u ? (string) $u : '';
    }
    // anh bia ngang cua game tren Steam (dep, deu nhau); game khong co tren Steam thi dung anh san pham cua shop
    function hgs_me4_steam_img($name) {
        $want = hgs_me4_norm($name); if ($want === '') return '';
        $r = wp_remote_get(add_query_arg(array('term' => rawurlencode($name), 'l' => 'english', 'cc' => 'US'), 'https://store.steampowered.com/api/storesearch/'), array('timeout' => 8));
        if (is_wp_error($r) || wp_remote_retrieve_response_code($r) !== 200) return '';
        $j = json_decode(wp_remote_retrieve_body($r), true); if (empty($j['items']) || !is_array($j['items'])) return '';
        $best = 0; $bestScore = 0;
        foreach (array_slice($j['items'], 0, 10) as $it) {
            if (empty($it['id']) || (isset($it['type']) && $it['type'] !== 'app')) continue;
            $t = (string) (isset($it['name']) ? $it['name'] : '');
            if (preg_match('/soundtrack|season pass|\bdlc\b|\bdemo\b|artbook|upgrade|bundle|\bpack\b/i', $t)) continue;
            $have = hgs_me4_norm($t); if ($have === '') continue;
            if (hgs_me4_nums($have) !== hgs_me4_nums($want)) continue;
            similar_text($want, $have, $pct); if ($have === $want) $pct = 100;
            if ($pct >= 84 && $pct > $bestScore) { $bestScore = $pct; $best = (int) $it['id']; }
        }
        if (!$best) return '';
        $r = wp_remote_get('https://store.steampowered.com/api/appdetails?filters=basic&appids=' . $best, array('timeout' => 8));
        if (is_wp_error($r) || wp_remote_retrieve_response_code($r) !== 200) return '';
        $j = json_decode(wp_remote_retrieve_body($r), true);
        $u = isset($j[$best]['data']['header_image']) ? (string) $j[$best]['data']['header_image'] : '';
        return preg_match('#^https://[a-z0-9.\-]+\.(steamstatic|akamaihd)\.(com|net)/#i', $u) ? esc_url_raw($u) : '';
    }
    function hgs_me4_gimg($names, $budget = 3) {
        $fix = get_option('hgs_me_gimg_fix', array()); if (!is_array($fix)) $fix = array();
        $cache = get_option('hgs_me_gimg4', array()); if (!is_array($cache)) $cache = array();
        $out = array(); $wait = array(); $dirty = false;
        foreach ($names as $n) {
            $n = mb_substr(trim((string) $n), 0, 80); if ($n === '' || isset($out[$n])) continue;
            if (isset($fix[$n])) { $out[$n] = (string) $fix[$n]; continue; }
            $c = isset($cache[$n]) ? $cache[$n] : null;
            $fresh = is_array($c) && (time() - (int) $c[1]) < ($c[0] !== '' ? 30 : 3) * DAY_IN_SECONDS;
            if (!$fresh) { if ($budget > 0) { $budget--; $u = hgs_me4_steam_img($n); if ($u === '') $u = hgs_me4_find_img($n); $c = array($u, time()); $cache[$n] = $c; $dirty = true; } elseif (!is_array($c)) { $wait[] = $n; continue; } }
            $out[$n] = is_array($c) ? $c[0] : '';   // '' = shop chua co anh game nay
        }
        if ($dirty) { if (count($cache) > 3000) $cache = array_slice($cache, -2500, null, true); update_option('hgs_me_gimg4', $cache, false); }
        return array($out, $wait);
    }
    // ---- /me/gimg {g: [ten game]} => {m: {ten: link anh}}
    function hgs_me4_rest_gimg(WP_REST_Request $q) {
        $j = $q->get_json_params(); if (!is_array($j)) $j = array();
        $g = isset($j['g']) && is_array($j['g']) ? array_slice($j['g'], 0, 16) : array();
        list($m, $wait) = hgs_me4_gimg($g);
        return array('ok' => true, 'm' => (object) $m, 'wait' => $wait);   // wait: chua tim kip, app hoi lai sau
    }

    add_action('rest_api_init', function () {
        foreach (array('/info' => 'hgs_me4_rest_info', '/quest' => 'hgs_me4_rest_quest', '/myrk' => 'hgs_me4_rest_myrk', '/sugg' => 'hgs_me4_rest_sugg', '/gimg' => 'hgs_me4_rest_gimg') as $p => $cb)
            register_rest_route('hgs-sub/v1', '/me' . $p, array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => $cb));
    });

    // ---- bang xep hang chi gui top 10; ho so cong khai them anh bia, gioi thieu, may, game yeu thich
    add_filter('rest_post_dispatch', function ($res, $server, $req) {
        if (!($res instanceof WP_REST_Response) || $res->is_error()) return $res;
        $route = $req->get_route();
        if ($route === '/hgs-sub/v1/me/top' && $req->get_param('v4')) {   // chi app moi (app cu van nhan 50 nguoi cho toi khi cap nhat)
            $d = $res->get_data();
            if (is_array($d) && isset($d['rows']) && is_array($d['rows'])) { $d['rows'] = array_slice($d['rows'], 0, HGS_ME_TOP_N); $res->set_data($d); }
        } elseif ($route === '/hgs-sub/v1/me/pub' && hgs_me4_ok()) {
            global $wpdb;
            $d = $res->get_data();
            if (is_array($d) && !empty($d['pid'])) {
                $r = $wpdb->get_row($wpdb->prepare("SELECT * FROM " . hgs_me_table() . " WHERE pid=%s", $d['pid']));
                if ($r) { $vip = hgs_me4_vip($r->dev); $d['cover'] = hgs_me4_cover_show($r, $vip); $d['bio'] = (string) $r->bio; $d['cons'] = (string) $r->cons; $d['fav'] = hgs_me4_fav($r); $res->set_data($d); }
            }
        }
        return $res;
    }, 10, 3);

    // ================= danh hieu them (15/12/2026, shop: "them nhieu danh hieu")
    function hgs_me4_more_titles() {
        return array(
            // diem danh
            array('id' => 'comat', 'name' => 'Có mặt', 'r' => 1, 'k' => 'nck', 'n' => 1, 'how' => 'Điểm danh lần đầu'),
            array('id' => 'chuyencan', 'name' => 'Chuyên cần', 'r' => 1, 'k' => 'nck', 'n' => 30, 'how' => 'Điểm danh tổng cộng 30 ngày'),
            array('id' => 'khongnghi', 'name' => 'Không ngày nghỉ', 'r' => 2, 'k' => 'streak', 'n' => 14, 'how' => 'Điểm danh 14 ngày liền'),
            array('id' => 'satda', 'name' => 'Ý chí sắt đá', 'r' => 3, 'k' => 'streak', 'n' => 60, 'how' => 'Điểm danh 60 ngày liền'),
            array('id' => 'trungthanh', 'name' => 'Fan trung thành', 'r' => 3, 'k' => 'nck', 'n' => 200, 'how' => 'Điểm danh tổng cộng 200 ngày'),
            array('id' => 'tramngay', 'name' => 'Trăm ngày như một', 'r' => 4, 'k' => 'streak', 'n' => 100, 'how' => 'Điểm danh 100 ngày liền'),
            // gio choi
            array('id' => 'khoidong', 'name' => 'Khởi động', 'r' => 1, 'k' => 'hours', 'n' => 1, 'how' => 'Chơi 1 giờ với Hóng Sub'),
            array('id' => 'nghiennhe', 'name' => 'Nghiện game nhẹ', 'r' => 2, 'k' => 'hours', 'n' => 50, 'how' => 'Chơi 50 giờ với Hóng Sub'),
            array('id' => 'thanhcay', 'name' => 'Thánh cày', 'r' => 3, 'k' => 'hours', 'n' => 250, 'how' => 'Chơi 250 giờ với Hóng Sub'),
            array('id' => 'batu', 'name' => 'Bất tử', 'r' => 4, 'k' => 'hours', 'n' => 1000, 'how' => 'Chơi 1.000 giờ với Hóng Sub'),
            // game
            array('id' => 'thamhiem', 'name' => 'Nhà thám hiểm', 'r' => 1, 'k' => 'games', 'n' => 2, 'how' => 'Chơi 2 game khác nhau'),
            array('id' => 'luhanh', 'name' => 'Lữ khách đa game', 'r' => 2, 'k' => 'games', 'n' => 10, 'how' => 'Chơi 10 game khác nhau'),
            array('id' => 'thuvien', 'name' => 'Thư viện sống', 'r' => 4, 'k' => 'games', 'n' => 50, 'how' => 'Chơi 50 game khác nhau'),
            array('id' => 'fancung', 'name' => 'Fan cứng', 'r' => 2, 'k' => 'gmax', 'n' => 20, 'how' => 'Chơi một game 20 giờ'),
            array('id' => 'motlong', 'name' => 'Một lòng một dạ', 'r' => 3, 'k' => 'gmax', 'n' => 100, 'how' => 'Chơi một game 100 giờ'),
            // cap va xu
            array('id' => 'cap5', 'name' => 'Lên đời', 'r' => 1, 'k' => 'lv', 'n' => 5, 'how' => 'Đạt cấp 5'),
            array('id' => 'cap10', 'name' => 'Cao thủ', 'r' => 2, 'k' => 'lv', 'n' => 10, 'how' => 'Đạt cấp 10'),
            array('id' => 'cap20', 'name' => 'Đại cao thủ', 'r' => 3, 'k' => 'lv', 'n' => 20, 'how' => 'Đạt cấp 20'),
            array('id' => 'cap30', 'name' => 'Tông sư', 'r' => 4, 'k' => 'lv', 'n' => 30, 'how' => 'Đạt cấp 30'),
            array('id' => 'cocua', 'name' => 'Có của ăn của để', 'r' => 1, 'k' => 'xu', 'n' => 1000, 'how' => 'Kiếm tổng cộng 1.000 Hóng Xu'),
            array('id' => 'typhu', 'name' => 'Tỷ phú Xu', 'r' => 4, 'k' => 'xu', 'n' => 20000, 'how' => 'Kiếm tổng cộng 20.000 Hóng Xu'),
            // cong dong
            array('id' => 'cohoi', 'name' => 'Có hội có thuyền', 'r' => 1, 'k' => 'ref', 'n' => 1, 'how' => 'Mời 1 bạn chơi Hóng Sub'),
            array('id' => 'daisu', 'name' => 'Đại sứ Hóng Sub', 'r' => 4, 'k' => 'ref', 'n' => 20, 'how' => 'Mời 20 bạn chơi Hóng Sub'),
            array('id' => 'tiengnoi', 'name' => 'Tiếng nói cộng đồng', 'r' => 2, 'k' => 'votes', 'n' => 50, 'how' => 'Bình chọn game Việt hóa 50 lần'),
            array('id' => 'matinh', 'name' => 'Mắt tinh', 'r' => 1, 'k' => 'bad', 'n' => 1, 'how' => 'Lần đầu báo câu dịch sai được shop xác nhận'),
            array('id' => 'bientap', 'name' => 'Biên tập viên', 'r' => 3, 'k' => 'bad', 'n' => 8, 'how' => '8 lần báo câu dịch sai được shop xác nhận'),
            array('id' => 'sieng', 'name' => 'Siêng việc', 'r' => 1, 'k' => 'nq', 'n' => 7, 'how' => 'Xong đủ nhiệm vụ trong 7 ngày'),
            array('id' => 'chienbinh', 'name' => 'Chiến binh nhiệm vụ', 'r' => 3, 'k' => 'nq', 'n' => 30, 'how' => 'Xong đủ nhiệm vụ trong 30 ngày'),
            // tham nien va ho so
            array('id' => 'catinh', 'name' => 'Cá tính', 'r' => 1, 'k' => 'prof', 'n' => 1, 'how' => 'Có ảnh đại diện hoặc ảnh bìa, và một câu giới thiệu'),
            array('id' => 'bancu', 'name' => 'Bạn cũ', 'r' => 1, 'k' => 'days', 'n' => 30, 'how' => 'Dùng Hóng Sub 30 ngày'),
            array('id' => 'motnam', 'name' => 'Một năm bên nhau', 'r' => 4, 'k' => 'days', 'n' => 365, 'how' => 'Dùng Hóng Sub 1 năm'),
        );
    }
    add_filter('hgs_me_titles', function ($t) { return array_merge($t, hgs_me4_more_titles()); }, 20, 1);
    add_filter('hgs_me_stats', function ($s, $r) {
        static $c = array();
        global $wpdb;
        if (!isset($c[$r->dev])) {
            $g = json_decode((string) $r->games, true); $gm = is_array($g) && $g ? (int) max(array_map('intval', $g)) : 0;
            $lv = hgs_me_level($r->xu_all);
            $pic = (isset($r->pic) && $r->pic !== '') || (isset($r->cover) && $r->cover !== '');
            $c[$r->dev] = array('nck' => (int) $r->nck, 'lv' => (int) $lv['lv'], 'gmax' => (int) floor($gm / 60),
                'nq' => (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$wpdb->prefix}hgs_me_log WHERE dev=%s AND why=%s", $r->dev, 'Xong nhiệm vụ hôm nay')),
                'prof' => ($pic && isset($r->bio) && trim((string) $r->bio) !== '') ? 1 : 0);
        }
        return array_merge($s, $c[$r->dev]);
    }, 20, 2);
    // nhom danh hieu de app moi chia muc (app cu bo qua)
    function hgs_me4_title_group($k) {
        $m = array('streak' => 'Điểm danh', 'nck' => 'Điểm danh', 'hours' => 'Giờ chơi', 'games' => 'Game', 'gmax' => 'Game', 'lv' => 'Cấp và Hóng Xu', 'xu' => 'Cấp và Hóng Xu',
            'ref' => 'Cộng đồng', 'gift' => 'Cộng đồng', 'nqw' => 'Cộng đồng', 'votes' => 'Cộng đồng', 'bad' => 'Cộng đồng', 'nq' => 'Cộng đồng', 'top' => 'Cộng đồng', 'days' => 'Thâm niên và hồ sơ', 'prof' => 'Thâm niên và hồ sơ');
        return isset($m[$k]) ? $m[$k] : 'Khác';
    }
    add_filter('hgs_me_out', function ($o, $r) {
        if (empty($o['titles']) || !is_array($o['titles'])) return $o;
        $k = array(); foreach (hgs_me_titles() as $x) $k[$x['id']] = $x['k'];
        foreach ($o['titles'] as $i => $x) $o['titles'][$i]['g'] = hgs_me4_title_group(isset($k[$x['id']]) ? $k[$x['id']] : '');
        return $o;
    }, 31, 2);

    // ================= the khoe thanh tich tren Facebook (15/12/2026, shop: "chia se len fb anh khong dung")
    // App ve the 1200x630 roi gui len day; server luu anh va tra ve link rieng. Facebook doc link do thay anh the cua nguoi choi;
    // nguoi bam vao link thi duoc chuyen toi trang Hong Sub kem ma moi.
    function hgs_me4_card_dir() { $u = wp_upload_dir(); return array(trailingslashit($u['basedir']) . 'hongsub-the', trailingslashit($u['baseurl']) . 'hongsub-the'); }
    function hgs_me4_rest_card(WP_REST_Request $q) {
        global $wpdb;
        $j = $q->get_json_params(); if (!is_array($j)) $j = array();
        $dev = hgs_me_dev($j); if (!$dev) return hgs_me_err('me_bad', 'Thiếu mã máy.', 400);
        $r = hgs_me_get_row($dev, false); if (is_wp_error($r)) return $r;
        $k = 'hgs_me_card_' . md5($dev); $n = (int) get_transient($k);
        if ($n >= 30) return hgs_me_err('me_busy', 'Hôm nay bạn chia sẻ nhiều quá, mai thử lại nhé.', 429);
        $img = isset($j['img']) ? (string) $j['img'] : '';
        if (strpos($img, 'data:image/png;base64,') !== 0 || strlen($img) > 3000000) return hgs_me_err('me_card', 'Ảnh thẻ không hợp lệ.', 400);
        $bin = base64_decode(substr($img, 22), true);
        $sz = $bin ? @getimagesizefromstring($bin) : false;
        if (!$sz || $sz[2] !== IMAGETYPE_PNG || $sz[0] !== 1200 || $sz[1] !== 630) return hgs_me_err('me_card', 'Ảnh thẻ không hợp lệ.', 400);
        if (function_exists('imagecreatefromstring')) {   // ve lai anh de bo moi thu la gan trong file
            $im = @imagecreatefromstring($bin); if (!$im) return hgs_me_err('me_card', 'Ảnh thẻ không hợp lệ.', 400);
            ob_start(); imagejpeg($im, null, 88); $bin = ob_get_clean(); imagedestroy($im); $ext = 'jpg';
        } else $ext = 'png';
        $pid = function_exists('hgs_me3_pid') ? hgs_me3_pid($r->dev, isset($r->pid) ? $r->pid : '') : substr(md5($dev . '|' . wp_salt('auth')), 0, 10);
        list($dir, $url) = hgs_me4_card_dir();
        if (!wp_mkdir_p($dir)) return hgs_me_err('me_card', 'Chưa lưu được ảnh, thử lại sau.', 500);
        foreach ((array) glob($dir . '/' . $pid . '-*') as $old) @unlink($old);
        $v = time(); $file = $pid . '-' . $v . '.' . $ext;
        if (!file_put_contents($dir . '/' . $file, $bin)) return hgs_me_err('me_card', 'Chưa lưu được ảnh, thử lại sau.', 500);
        set_transient($k, $n + 1, DAY_IN_SECONDS);
        $ref = function_exists('hgs_me2_ref_row') ? hgs_me2_ref_row($dev) : null;
        update_option('hgs_me_card_' . $pid, array('f' => $file, 'name' => (string) $r->name, 'ref' => $ref ? (string) $ref->code : ''), false);
        return array('ok' => true, 'url' => home_url('/') . '?hsthe=' . $pid . '-' . $v, 'img' => $url . '/' . $file);
    }
    add_action('rest_api_init', function () {
        register_rest_route('hgs-sub/v1', '/me/card', array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => 'hgs_me4_rest_card'));
    });
    add_action('template_redirect', function () {
        if (empty($_GET['hsthe'])) return;
        $id = preg_replace('/[^a-z0-9\-]/', '', strtolower((string) $_GET['hsthe']));
        $pid = strtok($id, '-');
        $c = $pid ? get_option('hgs_me_card_' . $pid) : false;
        $go = 'https://honggame.store/hong-sub' . ($c && $c['ref'] !== '' ? '?ref=' . rawurlencode($c['ref']) : '');
        if (!$c) { wp_safe_redirect($go); exit; }
        list($dir, $url) = hgs_me4_card_dir();
        $img = $url . '/' . $c['f'];
        $t = $c['name'] . ' trên Hóng Sub: chơi game PS4, PS5 có phụ đề tiếng Việt';
        $d = 'Xem thành tích của ' . $c['name'] . ' và tải Hóng Sub' . ($c['ref'] !== '' ? ', nhập mã mời ' . $c['ref'] . ' để nhận Hóng Xu.' : '.');
        nocache_headers(); status_header(200); header('Content-Type: text/html; charset=utf-8');
        echo '<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>' . esc_html($t) . '</title>'
            . '<meta property="og:type" content="website"><meta property="og:site_name" content="Hóng Game Store">'
            . '<meta property="og:title" content="' . esc_attr($t) . '"><meta property="og:description" content="' . esc_attr($d) . '">'
            . '<meta property="og:url" content="' . esc_url(home_url('/') . '?hsthe=' . $id) . '">'
            . '<meta property="og:image" content="' . esc_url($img) . '"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">'
            . '<meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="' . esc_url($img) . '">'
            . '</head><body style="background:#0B0D10;color:#fff;font-family:sans-serif">'
            . '<p><a href="' . esc_url($go) . '" style="color:#FFC400">Mở Hóng Sub</a></p><script>location.replace(' . wp_json_encode($go) . ');</script></body></html>';
        exit;
    }, 0);

    // anh game shop dan link tu trang khac (vd GTA VI chua co tren Steam): tai ve, cat ngang 920x430 giong anh Steam, luu vao uploads/hongsub-game
    function hgs_me4_local_img($name, $url) {
        $up = wp_upload_dir();
        if (strpos($url, $up['baseurl']) === 0 || !preg_match('#^https://#i', $url)) return $url;
        if (!function_exists('download_url')) require_once ABSPATH . 'wp-admin/includes/file.php';
        $tmp = download_url($url, 20);
        if (is_wp_error($tmp)) return $url;
        $sz = @getimagesize($tmp);
        if (!$sz || !in_array($sz[2], array(IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP), true)) { @unlink($tmp); return $url; }
        $dir = trailingslashit($up['basedir']) . 'hongsub-game'; wp_mkdir_p($dir);
        $file = sanitize_file_name(remove_accents($name)) . '-' . substr(md5($url), 0, 6) . '.jpg';
        $ed = wp_get_image_editor($tmp);
        if (is_wp_error($ed)) { @unlink($tmp); return $url; }
        $ed->resize(920, 430, true); $ed->set_quality(86);
        $res = $ed->save($dir . '/' . $file, 'image/jpeg');
        @unlink($tmp);
        return is_wp_error($res) ? $url : trailingslashit($up['baseurl']) . 'hongsub-game/' . $file;
    }

    // ================= trang quan tri: Hong Sub VIP > Anh game
    add_action('admin_post_hgs_me4', function () {
        if (!current_user_can('manage_options')) wp_die('no');
        check_admin_referer('hgs_me4');
        $fix = array();
        foreach (explode("\n", isset($_POST['fix']) ? wp_unslash($_POST['fix']) : '') as $line) {
            $p = explode('|', $line, 2); if (count($p) < 2) continue;
            $n = mb_substr(trim($p[0]), 0, 80); $u = esc_url_raw(trim($p[1]));
            if ($n !== '' && $u !== '') $u = hgs_me4_local_img($n, $u);   // anh o trang khac: chep ve website cua shop (khong phu thuoc trang kia)
            if ($n !== '') $fix[$n] = $u;   // link trong = khong hien anh cho game nay
        }
        update_option('hgs_me_gimg_fix', $fix, false);
        if (!empty($_POST['again'])) delete_option('hgs_me_gimg4');
        wp_safe_redirect(admin_url('admin.php?page=hgs-me4&msg=1')); exit;
    });
    add_action('admin_menu', function () {
        add_submenu_page('hgs-vip', 'Ảnh game trong Hóng Sub', 'Ảnh game', 'manage_options', 'hgs-me4', function () {
            if (!current_user_can('manage_options')) return;
            $fix = get_option('hgs_me_gimg_fix', array()); if (!is_array($fix)) $fix = array();
            $cache = get_option('hgs_me_gimg4', array()); if (!is_array($cache)) $cache = array();
            echo '<div class="wrap"><h1>Hóng Sub - Ảnh game</h1><p>Hồ sơ game thủ, bảng xếp hạng và bình chọn hiện ảnh game. App tự lấy ảnh bìa game trên Steam; game không có trên Steam thì lấy ảnh sản phẩm của shop có tên giống tên game (bỏ qua combo). Ảnh nào sai thì sửa ở ô dưới.</p>';
            if (!empty($_GET['msg'])) echo '<div class="notice notice-success"><p>Đã lưu.</p></div>';
            echo '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '">' . wp_nonce_field('hgs_me4', '_wpnonce', true, false) . '<input type="hidden" name="action" value="hgs_me4">'
                . '<p><b>Sửa ảnh</b>: mỗi dòng <code>Tên game | link ảnh</code>. Để trống link thì game đó không hiện ảnh.</p><textarea name="fix" rows="8" style="width:100%;max-width:900px">';
            foreach ($fix as $n => $u) echo esc_textarea($n . ' | ' . $u) . "\n";
            echo '</textarea><p><label><input type="checkbox" name="again" value="1"> Tìm lại ảnh cho mọi game</label></p><p><button class="button button-primary">Lưu</button></p></form>';
            echo '<h2>Ảnh app đang dùng</h2><div style="display:flex;flex-wrap:wrap;gap:12px">';
            $shown = 0;
            foreach (array_reverse($cache, true) as $n => $c) {
                if ($shown++ >= 120) break;
                $u = isset($fix[$n]) ? $fix[$n] : (is_array($c) ? $c[0] : '');
                echo '<div style="width:150px;background:#fff;border:1px solid #dcdcde;padding:8px;border-radius:8px">'
                    . ($u ? '<img src="' . esc_url($u) . '" style="width:134px;height:63px;object-fit:cover;display:block;border-radius:6px">' : '<div style="width:134px;height:63px;background:#f0f0f1;display:flex;align-items:center;justify-content:center;border-radius:6px">Chưa có ảnh</div>')
                    . '<small style="display:block;margin-top:6px">' . esc_html($n) . '</small></div>';
            }
            if (!$cache) echo '<p>Chưa có game nào.</p>';
            echo '</div></div>';
        });
    }, 23);
}
} }
if (function_exists('hgs_me_table')) hgs_me4_boot(); else add_action('after_setup_theme', 'hgs_me4_boot', 1);
