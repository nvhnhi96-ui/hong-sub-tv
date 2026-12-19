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
    // ca kho, theo so thu tu cau (lan chep dau)
    function hgs_kcf_rows($req) {
        global $wpdb; $t = hgs_tm_table();
        $after = max(0, (int) $req->get_param('after')); $n = min(8000, max(1, (int) $req->get_param('n') ?: 4000));
        $rows = (array) $wpdb->get_results($wpdb->prepare("SELECT id,g,kind,en,vi,who,gd,std,q,ok FROM $t WHERE id>%d ORDER BY id LIMIT %d", $after, $n), ARRAY_A);
        $out = array(); $last = $after;
        foreach ($rows as $r) { $last = (int) $r['id']; if ((int) $r['ok'] === 1) $out[] = hgs_kcf_row($r); }   // ok=0: nhan chua du 2 may dong y
        return array('rows' => $out, 'last' => $last, 'more' => count($rows) === $n);
    }
    // cac thay doi sau lan chep truoc: cau con dung thi tra ca cau, cau da xoa / chua duyet (ok=0) thi tra "xoa"
    function hgs_kcf_chg($req) {
        global $wpdb; $t = hgs_tm_table(); $c = $wpdb->prefix . 'hgs_tm_chg';
        $after = max(0, (int) $req->get_param('after')); $n = min(5000, max(1, (int) $req->get_param('n') ?: 2000));
        $rows = $wpdb->get_results($wpdb->prepare("SELECT c.id AS cid, c.rid, c.op, x.id, x.g, x.kind, x.en, x.vi, x.who, x.gd, x.std, x.q, x.ok FROM $c c LEFT JOIN $t x ON x.id=c.rid WHERE c.id>%d ORDER BY c.id LIMIT %d", $after, $n), ARRAY_A);
        $up = array(); $del = array(); $last = $after;
        foreach ((array) $rows as $r) {
            $last = (int) $r['cid'];
            if ($r['id'] !== null && (int) $r['ok'] === 1) $up[(int) $r['id']] = hgs_kcf_row($r);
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
