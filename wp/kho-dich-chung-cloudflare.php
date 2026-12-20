// Hong Sub: kho dich chung tren Cloudflare (08/12/2026, chu shop: "day kho chung len cloudflare, khong de khach tai ve nua").
// App khong tai ca kho ve may nua: moi cau hoi may chu Cloudflare (hongsub-kho), may chu tra cau do va vai chuc cau ke tiep,
// chi giu tam trong bo nho cua app. Kho goc van nam o day (WordPress): cac doan ma khac van ghi vao bang hgs_tm nhu cu.
// Doan ma nay:
//  1. ghi lai moi thay doi cua bang hgs_tm (them, sua, xoa) vao bang hgs_tm_chg bang trigger cua MySQL, de may chu Cloudflare
//     chep theo ma khong phai sua cac doan ma dang ghi vao kho;
//  2. cho may chu Cloudflare (va chi no: can khoa bi mat hgs_kcf_key) doc kho: /tm/cf/head, /tm/cf/rows, /tm/cf/chg;
//  3. khi chu shop bat "dong kho" (option hgs_kcf_closed = 1): /tm/pack va /tm/file khong tra kho cho ai nua (tru nhan chung),
//     file nen trong uploads/hgs-tm bi xoa va khong lam lai.
// Can doan ma kho dich chung (hgs_tm_*).
if (!function_exists('hgs_kcf_ok')) {
    function hgs_kcf_ok($req) {
        $k = (string) get_option('hgs_kcf_key', '');
        $h = (string) $req->get_header('x-hgs-key');
        return strlen($k) >= 24 && hash_equals($k, $h);
    }
    function hgs_kcf_setup() {
        global $wpdb;
        $t = hgs_tm_table(); $c = $wpdb->prefix . 'hgs_tm_chg';
        $wpdb->query("CREATE TABLE IF NOT EXISTS $c (id bigint(20) unsigned NOT NULL AUTO_INCREMENT, rid bigint(20) unsigned NOT NULL, op char(1) NOT NULL DEFAULT 'u', PRIMARY KEY (id)) " . $wpdb->get_charset_collate());
        $err = array();
        $wpdb->query("DROP TRIGGER IF EXISTS hgs_tm_kcf_i");
        if ($wpdb->query("CREATE TRIGGER hgs_tm_kcf_i AFTER INSERT ON $t FOR EACH ROW INSERT INTO $c (rid,op) VALUES (NEW.id,'u')") === false) $err[] = $wpdb->last_error;
        $wpdb->query("DROP TRIGGER IF EXISTS hgs_tm_kcf_u");
        // chi khi cau dich doi (khong phai moi lan dem n tang len)
        if ($wpdb->query("CREATE TRIGGER hgs_tm_kcf_u AFTER UPDATE ON $t FOR EACH ROW BEGIN IF NOT (OLD.vi <=> NEW.vi AND OLD.en <=> NEW.en AND OLD.ok <=> NEW.ok AND OLD.q <=> NEW.q AND OLD.who <=> NEW.who AND OLD.gd <=> NEW.gd AND OLD.std <=> NEW.std AND OLD.g <=> NEW.g AND OLD.kind <=> NEW.kind) THEN INSERT INTO $c (rid,op) VALUES (NEW.id,'u'); END IF; END") === false) $err[] = $wpdb->last_error;
        $wpdb->query("DROP TRIGGER IF EXISTS hgs_tm_kcf_d");
        if ($wpdb->query("CREATE TRIGGER hgs_tm_kcf_d AFTER DELETE ON $t FOR EACH ROW INSERT INTO $c (rid,op) VALUES (OLD.id,'d')") === false) $err[] = $wpdb->last_error;
        if (!$err) update_option('hgs_kcf_db', '1', false);
        return $err;
    }
    // [id,g,kind,en,vi,who,gd,std,lk] cua mot cau con dung (ok=1)
    function hgs_kcf_row($r) {
        return array((int) $r['id'], $r['g'], $r['kind'], $r['en'], $r['vi'], $r['who'], $r['gd'], (int) $r['std'], (int) $r['q'] >= 3 ? 1 : 0);
    }
    function hgs_kcf_head($req) {
        global $wpdb; $t = hgs_tm_table(); $c = $wpdb->prefix . 'hgs_tm_chg';
        return array('db' => get_option('hgs_kcf_db') === '1', 'maxid' => (int) $wpdb->get_var("SELECT MAX(id) FROM $t"),
                     'maxchg' => (int) $wpdb->get_var("SELECT IFNULL(MAX(id),0) FROM $c"), 'rows' => (int) $wpdb->get_var("SELECT COUNT(*) FROM $t WHERE ok=1"));
    }
    // 19/12/2026 (chuyen han kho sang Cloudflare): ?ex=1 tra moi cot, ca nhan chua du 2 may (ok=0), de may chu kho giu du:
    // [id,g,kind,en,vi,who,gd,std,lk, q,n,t,dv,ok,gn,emo]
    function hgs_kcf_xcols($p) { $c = array('id','g','kind','en','vi','who','gd','std','q','ok','n','t','dv','gn'); if (get_option('hgs_tm_emo_col') === '1') $c[] = 'emo'; return implode(',', array_map(function ($x) use ($p) { return $p . $x; }, $c)); }
    function hgs_kcf_rowx($r) {
        return array((int) $r['id'], $r['g'], $r['kind'], $r['en'], $r['vi'], $r['who'], $r['gd'], (int) $r['std'], (int) $r['q'] >= 3 ? 1 : 0,
            (int) $r['q'], (int) $r['n'], (string) $r['t'], (string) $r['dv'], (int) $r['ok'], (string) $r['gn'], isset($r['emo']) ? (string) $r['emo'] : '');
    }
    // ca kho, theo so thu tu cau (lan chep dau)
    function hgs_kcf_rows($req) {
        global $wpdb; $t = hgs_tm_table();
        $after = max(0, (int) $req->get_param('after')); $n = min(8000, max(1, (int) $req->get_param('n') ?: 4000));
        if ($req->get_param('ex')) {
            // sel=q1: chi cau may dich (q=1) va nhan chua du 2 may (ok=0) - phan may chu kho chua biet (cau con lai: q=2 hoac q=3 nhu da co)
            $w = $req->get_param('sel') === 'q1' ? ' AND (q=1 OR ok=0)' : '';
            $rows = (array) $wpdb->get_results($wpdb->prepare("SELECT " . hgs_kcf_xcols('') . " FROM $t WHERE id>%d$w ORDER BY id LIMIT %d", $after, $n), ARRAY_A);
            $out = array(); $last = $after;
            foreach ($rows as $r) { $last = (int) $r['id']; $out[] = hgs_kcf_rowx($r); }
            return array('rows' => $out, 'last' => $last, 'more' => count($rows) === $n);
        }
        $rows = (array) $wpdb->get_results($wpdb->prepare("SELECT id,g,kind,en,vi,who,gd,std,q,ok FROM $t WHERE id>%d ORDER BY id LIMIT %d", $after, $n), ARRAY_A);
        $out = array(); $last = $after;
        foreach ($rows as $r) { $last = (int) $r['id']; if ((int) $r['ok'] === 1) $out[] = hgs_kcf_row($r); }   // ok=0: nhan chua du 2 may dong y
        return array('rows' => $out, 'last' => $last, 'more' => count($rows) === $n);
    }
    // cac thay doi sau lan chep truoc: cau con dung thi tra ca cau, cau da xoa / chua duyet (ok=0) thi tra "xoa"
    function hgs_kcf_chg($req) {
        global $wpdb; $t = hgs_tm_table(); $c = $wpdb->prefix . 'hgs_tm_chg';
        $after = max(0, (int) $req->get_param('after')); $n = min(5000, max(1, (int) $req->get_param('n') ?: 2000));
        $ex = (bool) $req->get_param('ex');
        $cols = $ex ? hgs_kcf_xcols('x.') : 'x.id, x.g, x.kind, x.en, x.vi, x.who, x.gd, x.std, x.q, x.ok';
        $rows = $wpdb->get_results($wpdb->prepare("SELECT c.id AS cid, c.rid, c.op, $cols FROM $c c LEFT JOIN $t x ON x.id=c.rid WHERE c.id>%d ORDER BY c.id LIMIT %d", $after, $n), ARRAY_A);
        $up = array(); $del = array(); $last = $after;
        foreach ((array) $rows as $r) {
            $last = (int) $r['cid'];
            if ($ex && $r['id'] !== null) $up[(int) $r['id']] = hgs_kcf_rowx($r);   // ok=0 too: may chu kho de rieng
            elseif ($r['id'] !== null && (int) $r['ok'] === 1) $up[(int) $r['id']] = hgs_kcf_row($r);
            // 19/12/2026: a line gone from this table is deleted on Cloudflare only when it was deleted with the log on ('d'):
            // the shop's locked lines moved to Cloudflare (kho-dich-chung-d1.php) leave this table without it, and an older
            // change of theirs ('u') must not delete them there
            elseif ($r['id'] !== null || $r['op'] === 'd') { $del[] = (int) $r['rid']; unset($up[(int) $r['rid']]); }
        }
        // nhat ky cu (da chep xong tu lau) duoc don bot
        if ($after > 200000 && mt_rand(1, 50) === 1) $wpdb->query($wpdb->prepare("DELETE FROM $c WHERE id<%d", $after - 100000));
        return array('up' => array_values($up), 'del' => array_values(array_unique($del)), 'last' => $last, 'more' => count((array) $rows) === $n);
    }
    // chu shop (dang nhap quan tri): dat khoa bi mat, tao trigger, dong / mo kho
    function hgs_kcf_admin($req) {
        $out = array();
        $key = (string) $req->get_param('key');
        if ($key !== '') { if (strlen($key) < 24) return new WP_Error('bad', 'khoa qua ngan', array('status' => 400)); update_option('hgs_kcf_key', $key, false); $out['key'] = 'ok'; }
        if ($req->get_param('setup')) $out['setup_err'] = hgs_kcf_setup();
        $cl = $req->get_param('closed');
        if ($cl !== null && $cl !== '') {
            update_option('hgs_kcf_closed', (string) $cl === '1' ? '1' : '0', false);
            if ((string) $cl === '1') $out['files_deleted'] = hgs_kcf_rm_files();
        }
        // 19/12/2026: 1 = kho nam han tren Cloudflare (moi lenh kho cua website chuyen sang do); 0 = tro lai nhu cu (chi khi can gap)
        $ms = $req->get_param('master');
        if ($ms !== null && $ms !== '') update_option('hgs_kcf_master', (string) $ms === '1' ? '1' : '0', false);
        $out['master'] = get_option('hgs_kcf_master') === '1';
        $out['closed'] = get_option('hgs_kcf_closed') === '1';
        $out['db'] = get_option('hgs_kcf_db') === '1';
        return $out;
    }
    function hgs_kcf_rm_files() {
        $u = wp_upload_dir(); $d = trailingslashit($u['basedir']) . 'hgs-tm'; $n = 0;
        foreach ((array) glob($d . '/*.bin') as $f) { if (@unlink($f)) $n++; }
        foreach ((array) glob($d . '/*.tmp') as $f) @unlink($f);
        delete_option('hgs_tmx_queue'); delete_option('hgs_tmx_state');
        return $n;
    }
    function hgs_kcf_closed() { return get_option('hgs_kcf_closed') === '1'; }
}
add_action('rest_api_init', function () {
    register_rest_route('hgs-sub/v1', '/tm/cf/head', array('methods' => 'GET', 'permission_callback' => 'hgs_kcf_ok', 'callback' => 'hgs_kcf_head'));
    register_rest_route('hgs-sub/v1', '/tm/cf/rows', array('methods' => 'GET', 'permission_callback' => 'hgs_kcf_ok', 'callback' => 'hgs_kcf_rows'));
    register_rest_route('hgs-sub/v1', '/tm/cf/chg', array('methods' => 'GET', 'permission_callback' => 'hgs_kcf_ok', 'callback' => 'hgs_kcf_chg'));
    register_rest_route('hgs-sub/v1', '/tm/cf/admin', array('methods' => 'POST', 'callback' => 'hgs_kcf_admin',
        'permission_callback' => function () { return current_user_can('manage_options'); }));
});
// kho da dong: /tm/pack chi con tra nhan chung (cac chu menu dung chung moi game), /tm/file khong tra file nao
add_filter('rest_pre_dispatch', function ($res, $server, $req) {
    if ($res !== null || !function_exists('hgs_kcf_closed') || !hgs_kcf_closed()) return $res;
    $r = $req->get_route();
    if ($r === '/hgs-sub/v1/tm/file') return array('parts' => array());
    if ($r === '/hgs-sub/v1/tm/pack' && !hgs_kcf_ok($req) && (function_exists('hgs_tm_game') ? hgs_tm_game((string) $req->get_param('game')) : '') !== 'zz nhan chung')
        return array('lines' => array(), 'last' => (int) $req->get_param('since'), 'more' => false, 'total' => 0, 'closed' => true);
    return $res;
}, 10, 3);
// kho da dong: khong lam file nen nua
add_filter('pre_option_hgs_tmx_queue', function ($v) { return (function_exists('hgs_kcf_closed') && hgs_kcf_closed()) ? array() : $v; });

// ---- 19/12/2026: kho nam han tren Cloudflare. Chu shop: "dua kho dich chung len cloudflare, tu nay kho dich chung them moi deu
// dua len cloudflare", chon "Chuyen han". Khi bat (option hgs_kcf_master = 1, dat qua /tm/cf/admin master=1): moi lenh kho goi
// toi website (cau moi cua app cu, nap file, sua nhan vat, doi ten, xoa, xem...) duoc chuyen nguyen sang may chu kho
// (hongsub-kho, /admin/wp/<duong>, khoa hgs_kcf_key); bang hgs_tm cua website khong con ghi them, chi con la ban sao luu cu.
// Cau moi cua app cu den qua goi moi phut cua Cloudflare (/cf/inbox): gom lai gui mot lan. Trang quan tri moi: Cong cu > Kho dich
// chung (Cloudflare) thay cho "Kho dich - duyet cau" va "Cau bi thay".
if (!function_exists('hgs_kcf_cf')) {
    function hgs_kcf_master() { return get_option('hgs_kcf_master') === '1'; }
    // goi may chu kho: array(ma tra ve, noi dung) hoac WP_Error
    function hgs_kcf_cf($route, $body, $timeout = 60) {
        $key = (string) get_option('hgs_kcf_key', '');
        if (strlen($key) < 24) return new WP_Error('nokey', 'chua co khoa hgs_kcf_key');
        $r = wp_remote_post('https://hongsub-kho.nvhnhi96.workers.dev/admin/wp/' . $route, array('timeout' => $timeout,
            'headers' => array('x-hgs-key' => $key, 'Content-Type' => 'text/plain', 'User-Agent' => 'honggame.store'), 'body' => wp_json_encode($body)));
        if (is_wp_error($r)) return $r;
        $j = json_decode(wp_remote_retrieve_body($r), true);
        if (!is_array($j)) return new WP_Error('kho', 'may chu kho tra ' . wp_remote_retrieve_response_code($r) . ' ' . substr(wp_remote_retrieve_body($r), 0, 200), array('status' => 502));
        return array((int) wp_remote_retrieve_response_code($r), $j);
    }
    // cau moi cua app cu trong goi moi phut (/cf/inbox): gui mot lan; phan con lai (dem khach, bao loi) de doan ma cu lam
    function hgs_kcf_inbox($req) {
        if (!function_exists('hgs_cfin_key') || !hash_equals(hgs_cfin_key(), (string) $req->get_header('x-hgs-key'))) return null;
        $j = $req->get_json_params(); $items = (is_array($j) && isset($j['items']) && is_array($j['items'])) ? $j['items'] : array();
        $keep = array(); $list = array();
        foreach (array_slice($items, 0, 400) as $it) {
            if (is_array($it) && isset($it['kind']) && $it['kind'] === 'tm/add') {
                $p = json_decode(isset($it['body']) ? (string) $it['body'] : '', true);
                if (is_array($p)) $list[] = array('ip' => isset($it['ip']) ? substr(preg_replace('/[^0-9a-fA-F:.]/', '', (string) $it['ip']), 0, 45) : '', 'p' => $p);
            } else $keep[] = $it;
        }
        if (!$list) return null;
        @set_time_limit(150);
        $r = hgs_kcf_cf('tm/add-many', array('list' => $list), 110);
        if (is_wp_error($r) || $r[0] !== 200) return new WP_Error('kho', 'may chu kho chua nhan cau moi, gui lai sau', array('status' => 502));   // Cloudflare gui lai ca goi phut sau
        if (!$keep) return array('ok' => true, 'filed' => (int) $r[1]['filed'], 'skipped' => 0);
        $req->set_body(wp_json_encode(array('items' => $keep)));
        return null;
    }
}
add_filter('rest_pre_dispatch', function ($res, $server, $req) {
    if ($res !== null || !function_exists('hgs_kcf_master') || !hgs_kcf_master()) return $res;
    $route = untrailingslashit($req->get_route());
    if (strpos($route, '/hgs-sub/v1/') !== 0) return $res;
    $r = substr($route, 12);
    if ($r === 'cf/inbox') return hgs_kcf_inbox($req);
    $pub = array('tm/add' => 1, 'tm/games' => 1, 'tm/aigames' => 1, 'tm/pack' => 1, 'tm/which' => 1);
    $adm = array('tm/import', 'tm/import2', 'tm/markall', 'tm/count2', 'tm/who', 'tm/who2', 'tm/lines', 'tm/lines-count', 'tm/lines-rows',
        'tm/games-all', 'tm/rename', 'tm/hide', 'tm/admin-stat', 'tm/admin-rows', 'tm/admin-backup', 'tm/admin-delete', 'tm/admin-dropbak',
        'tm/purge', 'tm/restore', 'tm/purge-old', 'tm/clean', 'tm/clean-undo', 'tm/cross-dry', 'tm/d1/import', 'tm/d1/who', 'tm/d1/purge');
    if (!isset($pub[$r]) && !in_array($r, $adm, true)) return $res;
    $routes = $server->get_routes(); if (!isset($routes[$route])) return $res;   // doan ma da tat (vd xoa cau cu) thi van tat
    if (!isset($pub[$r]) && !current_user_can('manage_options')) return new WP_Error('rest_forbidden', 'khong du quyen', array('status' => 401));
    $p = $req->get_params(); unset($p['_'], $p['t']);
    $body = $r === 'tm/add' ? array('p' => $p, 'ip' => isset($_SERVER['REMOTE_ADDR']) ? (string) $_SERVER['REMOTE_ADDR'] : '') : $p;
    @set_time_limit(120);
    $x = hgs_kcf_cf($r, $body, 100);
    if (is_wp_error($x)) return $x;
    $out = new WP_REST_Response($x[1], $x[0] ?: 200);
    if ($r === 'tm/games' || $r === 'tm/aigames') $out->header('Cache-Control', 'no-store, max-age=0');
    return $out;
}, 5, 3);
add_action('rest_api_init', function () {
    $adm = function () { return current_user_can('manage_options'); };
    // goi thang may chu kho tu trang quan tri (Claude, cong cu cua shop): {r: duong, b: noi dung}
    register_rest_route('hgs-sub/v1', '/tm/cf/x', array('methods' => 'POST', 'permission_callback' => $adm, 'callback' => function ($req) {
        $r = (string) $req->get_param('r'); if (!preg_match('#^[a-z0-9/-]{3,40}$#', $r)) return new WP_Error('bad', 'duong khong hop le', array('status' => 400));
        $b = $req->get_param('b'); @set_time_limit(180);
        $x = hgs_kcf_cf($r, is_array($b) ? $b : array(), 170); if (is_wp_error($x)) return $x;
        return new WP_REST_Response($x[1], $x[0] ?: 200);
    }));
    // 20/12/2026 (chu shop: bang "tung cau thoai" cung chuyen): doc bang hgs_tm_line cua website theo so thu tu de chep sang may chu kho
    register_rest_route('hgs-sub/v1', '/tm/cf/tl', array('methods' => 'GET', 'permission_callback' => $adm, 'callback' => function ($req) {
        global $wpdb; if (!function_exists('hgs_tl_table')) return array('rows' => array(), 'all' => 0, 'more' => false);
        $t = hgs_tl_table(); $after = max(0, (int) $req->get_param('after')); $n = min(2000, max(1, (int) $req->get_param('n') ?: 1000));
        $rows = (array) $wpdb->get_results($wpdb->prepare("SELECT id, g, gn, lid, v, sc, ord, en, vi, who, gd, emo, gs FROM $t WHERE id>%d ORDER BY id LIMIT %d", $after, $n), ARRAY_A);
        $out = array('rows' => $rows, 'last' => $rows ? (int) $rows[count($rows) - 1]['id'] : $after, 'more' => count($rows) === $n);
        if ($after === 0) { $out['all'] = (int) $wpdb->get_var("SELECT COUNT(*) FROM $t"); $out['games'] = $wpdb->get_results("SELECT g, MAX(gn) gn, COUNT(*) n FROM $t GROUP BY g", ARRAY_A); }
        return $out;
    }));
    // 20/12/2026 (chu shop: "doi chieu" truoc khi xoa kho cu tren web): dem cau cua bang cu theo tung khoang so thu tu
    // (100.000 so mot khoang), va so dong cac bang kho cu khac. Chi doc.
    register_rest_route('hgs-sub/v1', '/tm/cf/wpcount', array('methods' => 'GET', 'permission_callback' => $adm, 'callback' => function ($req) {
        global $wpdb; $t = hgs_tm_table(); @set_time_limit(120);
        $pb = $req->get_param('pend');   // ?pend=<khoang>: cac cau cho may thu 2 (ok=0) cua khoang do: so, game, loai, tieng Anh
        if ($pb !== null && $pb !== '') { $k = (int) $pb; return array('rows' => $wpdb->get_results($wpdb->prepare("SELECT id, g, kind, en, n, t FROM $t WHERE id>=%d AND id<%d AND ok=0 ORDER BY id", $k * 100000, ($k + 1) * 100000), ARRAY_N)); }
        // ?sums=1: moi khoang (cau dang dung, ok=1): so cau, tong do dai tieng Anh, tieng Viet, so cau khoa
        if ($req->get_param('sums')) return array('buckets' => $wpdb->get_results("SELECT FLOOR(id/100000) b, COUNT(*) n, SUM(CHAR_LENGTH(en)) le, SUM(CHAR_LENGTH(vi)) lv, SUM(q>=3) lk FROM $t WHERE ok=1 GROUP BY b ORDER BY b", ARRAY_N));
        // ?games=1: so cau dang dung cua tung game
        if ($req->get_param('games')) return array('games' => $wpdb->get_results("SELECT g, COUNT(*) n, SUM(q>=3) lk FROM $t WHERE ok=1 GROUP BY g", ARRAY_N));
        // ?sample=N: N cau ngau nhien (so thu tu ngau nhien), du cac cot
        $sm = (int) $req->get_param('sample');
        if ($sm > 0) { $mx = (int) $wpdb->get_var("SELECT MAX(id) FROM $t"); $ids = array(); for ($i = 0; $i < min(4000, $sm * 2); $i++) $ids[] = mt_rand(1, $mx);
            return array('rows' => $wpdb->get_results("SELECT id, g, kind, en, vi, who, gd, std, q, ok FROM $t WHERE ok=1 AND id IN (" . implode(',', array_unique($ids)) . ") LIMIT " . min(3000, $sm), ARRAY_N)); }
        $b = (array) $wpdb->get_results("SELECT FLOOR(id/100000) b, COUNT(*) n, SUM(ok=1) ok FROM $t GROUP BY b ORDER BY b", ARRAY_N);
        $x = array('buckets' => $b, 'all' => (int) $wpdb->get_var("SELECT COUNT(*) FROM $t"), 'maxid' => (int) $wpdb->get_var("SELECT MAX(id) FROM $t"));
        foreach (array('hgs_tm_prop', 'hgs_tm_hist', 'hgs_tm_vote', 'hgs_tm_line', 'hgs_tm_chg') as $n) { $tn = $wpdb->prefix . $n; $x[$n] = $wpdb->get_var("SHOW TABLES LIKE '$tn'") ? (int) $wpdb->get_var("SELECT COUNT(*) FROM $tn") : null; }
        return $x;
    }));
    // chuyen mot lan: cau de xuat cho duyet va cac lan thay cau cua website sang may chu kho
    register_rest_route('hgs-sub/v1', '/tm/cf/carry', array('methods' => 'POST', 'permission_callback' => $adm, 'callback' => function ($req) {
        global $wpdb; hgs_tm_table();
        // ?after=<so de xuat>: gui tiep cac de xuat sau so do (moi lan 3000), khong gui lai lich su va ten game
        $after = (int) $req->get_param('after'); $lim = min(3000, max(1, (int) $req->get_param('n') ?: 3000));
        $prop = (array) $wpdb->get_results($wpdb->prepare("SELECT g, en, vi_old, vi_new, n, t, id FROM {$wpdb->prefix}hgs_tm_prop WHERE id>%d ORDER BY id LIMIT %d", $after, $lim), ARRAY_N);
        $last = $prop ? (int) $prop[count($prop) - 1][6] : $after;
        if ($after > 0) {
            $x = hgs_kcf_cf('kho/carry', array('prop' => $prop), 170); if (is_wp_error($x)) return $x;
            return array('sent_prop' => count($prop), 'last' => $last, 'more' => count($prop) === $lim, 'kho' => $x[1]);
        }
        $hist = (array) $wpdb->get_results("SELECT g, en, vi_old, vi_new, who, net, why, t FROM {$wpdb->prefix}hgs_tm_hist ORDER BY id DESC LIMIT 1000", ARRAY_N);
        // ten va so cau tung game: bang hgs_tm (cau dang dung) + hgs_tm_gc (cau khoa da chuyen sang may chu kho)
        @set_time_limit(180);
        $gm = array();
        foreach ((array) $wpdb->get_results("SELECT g, MAX(gn) gn, COUNT(*) n, SUM(kind='s') ns, SUM(kind='s' AND q>=3) s3, SUM(q>=3) q3 FROM " . hgs_tm_table() . " WHERE ok=1 GROUP BY g", ARRAY_A) as $r)
            $gm[$r['g']] = array($r['g'], (string) $r['gn'], (int) $r['n'], (int) $r['ns'], (int) $r['s3'], (int) $r['q3']);
        if (function_exists('hgs_tm_gc_table')) foreach ((array) $wpdb->get_results("SELECT g, gn, s FROM " . hgs_tm_gc_table() . " WHERE s>0", ARRAY_A) as $r) {
            $x = isset($gm[$r['g']]) ? $gm[$r['g']] : array($r['g'], '', 0, 0, 0, 0); $k = (int) $r['s'];
            if ($x[1] === '') $x[1] = (string) $r['gn'];
            $x[2] += $k; $x[3] += $k; $x[4] += $k; $x[5] += $k; $gm[$r['g']] = $x;
        }
        $names = array_values($gm);
        $x = hgs_kcf_cf('kho/carry', array('prop' => $prop, 'hist' => array_reverse($hist), 'names' => $names), 170); if (is_wp_error($x)) return $x;
        return array('sent_prop' => count($prop), 'last' => $last, 'more' => count($prop) === 3000, 'sent_hist' => count($hist), 'names' => count($names), 'kho' => $x[1]);
    }));
});
// trang quan tri moi (doc va sua tren may chu kho)
add_action('admin_menu', function () {
    add_management_page('Kho dịch chung (Cloudflare)', 'Kho dịch chung (Cloudflare)', 'manage_options', 'hgs-kho-cf', 'hgs_kcf_page');
    if (function_exists('hgs_kcf_master') && hgs_kcf_master()) { remove_submenu_page('tools.php', 'hgs-tm-prop'); remove_submenu_page('hgs-vip', 'hgs-tm-hist'); }
}, 99);
add_action('admin_init', function () {
    if (!function_exists('hgs_kcf_master') || !hgs_kcf_master() || !isset($_GET['page'])) return;
    if ($_GET['page'] === 'hgs-tm-prop') { wp_safe_redirect(admin_url('tools.php?page=hgs-kho-cf')); exit; }
    if ($_GET['page'] === 'hgs-tm-hist') { wp_safe_redirect(admin_url('tools.php?page=hgs-kho-cf&tab=hist')); exit; }
});
add_action('admin_post_hgs_kho_cf', function () {
    if (!current_user_can('manage_options')) wp_die('no');
    check_admin_referer('hgs_kho_cf');
    $act = isset($_POST['act']) ? (string) $_POST['act'] : ''; $id = (int) (isset($_POST['id']) ? $_POST['id'] : 0); $tab = 'prop';
    if ($act === 'restore') { $x = hgs_kcf_cf('kho/hist-restore', array('id' => $id)); $tab = 'hist'; }
    else $x = hgs_kcf_cf('kho/prop-act', array('id' => $id, 'act' => $act === 'ok' ? 'ok' : 'no', 'vi' => isset($_POST['vi']) ? wp_unslash($_POST['vi']) : null));
    $msg = is_wp_error($x) ? 'Lỗi: ' . $x->get_error_message() : (isset($x[1]['msg']) ? $x[1]['msg'] : 'Xong.');
    wp_safe_redirect(add_query_arg(array('page' => 'hgs-kho-cf', 'tab' => $tab, 'msg' => rawurlencode($msg)), admin_url('tools.php'))); exit;
});
if (!function_exists('hgs_kcf_page')) {
function hgs_kcf_page() {
    if (!current_user_can('manage_options')) return;
    $tab = isset($_GET['tab']) && $_GET['tab'] === 'hist' ? 'hist' : 'prop';
    $u = admin_url('tools.php?page=hgs-kho-cf');
    echo '<div class="wrap"><h1>Kho dịch chung (Cloudflare)</h1>';
    if (!hgs_kcf_master()) echo '<div class="notice notice-warning"><p>Kho chưa chuyển hẳn sang Cloudflare: câu đề xuất và câu bị thay vẫn ở trang cũ.</p></div>';
    if (!empty($_GET['msg'])) echo '<div class="notice notice-info"><p>' . esc_html(wp_unslash(rawurldecode($_GET['msg']))) . '</p></div>';
    $st = hgs_kcf_cf('kho/state', array(), 20);
    if (!is_wp_error($st)) { $m = $st[1]; echo '<p>Kho đang có <b>' . number_format_i18n((int) $m['rows']) . '</b> câu của <b>' . (int) $m['games'] . '</b> game, <b>' . (int) $m['pending_labels'] . '</b> chữ trên màn hình chờ máy thứ 2.</p>'; }
    else echo '<div class="notice notice-error"><p>Không đọc được máy chủ kho: ' . esc_html($st->get_error_message()) . '</p></div>';
    echo '<h2 class="nav-tab-wrapper"><a class="nav-tab' . ($tab === 'prop' ? ' nav-tab-active' : '') . '" href="' . esc_url($u) . '">Câu đề xuất chờ duyệt</a><a class="nav-tab' . ($tab === 'hist' ? ' nav-tab-active' : '') . '" href="' . esc_url($u . '&tab=hist') . '">Câu bị thay</a></h2>';
    $form = function ($id, $inner) { return '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '">' . wp_nonce_field('hgs_kho_cf', '_wpnonce', true, false) . '<input type="hidden" name="action" value="hgs_kho_cf"><input type="hidden" name="id" value="' . (int) $id . '">' . $inner . '</form>'; };
    if ($tab === 'prop') {
        $x = hgs_kcf_cf('kho/prop', array(), 20); $rows = is_wp_error($x) ? array() : $x[1]['rows'];
        echo '<p>Câu shop đã khóa không ai thay được. Bản dịch khác cho câu đã khóa nằm ở đây chờ bạn duyệt. Đang có <b>' . (is_wp_error($x) ? 0 : (int) $x[1]['all']) . '</b> đề xuất (hiện 200 đề xuất được gửi nhiều nhất).</p>';
        if (!$rows) { echo '<p><i>Chưa có đề xuất nào.</i></p></div>'; return; }
        echo '<table class="widefat striped"><thead><tr><th>Game</th><th>Tiếng Anh</th><th>Đang dùng (đã khóa)</th><th>Đề xuất (sửa được trước khi duyệt)</th><th>Lần</th></tr></thead><tbody>';
        foreach ($rows as $r) echo '<tr><td>' . esc_html($r['g']) . '</td><td>' . esc_html($r['en']) . '</td><td>' . esc_html($r['vi_old']) . '</td><td>' . $form($r['id'], '<textarea name="vi" rows="2" style="width:100%">' . esc_textarea($r['vi_new']) . '</textarea><button class="button button-primary" name="act" value="ok">Duyệt</button> <button class="button" name="act" value="no">Bỏ</button>') . '</td><td>' . (int) $r['n'] . '</td></tr>';
        echo '</tbody></table></div>'; return;
    }
    $x = hgs_kcf_cf('kho/hist', array(), 20); $rows = is_wp_error($x) ? array() : $x[1]['rows'];
    $how = array('vip' => 'Máy VIP sửa', 'votes' => '3 máy, 3 mạng cùng sửa', 'q1q2' => 'Câu máy dịch, AI dịch lại', 'label-vip' => 'Chữ trên màn hình: máy VIP sửa',
        'label-votes' => 'Chữ trên màn hình: 3 máy, 3 mạng cùng sửa', 'label-q1' => 'Chữ trên màn hình: câu máy dịch, AI dịch lại', 'restore' => 'Shop khôi phục');
    echo '<p>Mỗi lần câu trong kho bị thay, bản cũ được giữ ở đây; bấm <b>Khôi phục</b> để đưa bản cũ trở lại. Hiện 200 lần thay gần nhất.</p>';
    if (!$rows) { echo '<p><i>Chưa có câu nào bị thay.</i></p></div>'; return; }
    echo '<table class="widefat striped"><thead><tr><th>Lúc</th><th>Game</th><th>Tiếng Anh</th><th>Câu cũ</th><th>Câu mới</th><th>Cách thay</th><th>Máy / mạng</th><th></th></tr></thead><tbody>';
    foreach ($rows as $r) echo '<tr><td>' . esc_html(wp_date('H:i d/m/Y', strtotime($r['t'] . ' UTC'), new DateTimeZone('Asia/Ho_Chi_Minh'))) . '</td><td>' . esc_html($r['g']) . '</td><td>' . esc_html($r['en']) . '</td><td>' . esc_html($r['vi_old']) . '</td><td>' . esc_html($r['vi_new'])
        . '</td><td>' . esc_html(isset($how[$r['why']]) ? $how[$r['why']] : $r['why']) . '</td><td><code>' . esc_html($r['who']) . '</code><br>' . esc_html($r['net']) . '</td><td>' . $form($r['id'], '<input type="hidden" name="act" value="restore"><button class="button">Khôi phục</button>') . '</td></tr>';
    echo '</tbody></table></div>';
}
}
