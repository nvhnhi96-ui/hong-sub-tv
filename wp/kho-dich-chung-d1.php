// Hong Sub: cau khoa cua kho dich chung chi nam tren Cloudflare (D1). 19/12/2026, chu shop: co so du lieu web gan cham gioi
// han cua Hostinger, "Chuyen kho sang Cloudflare truoc".
// Cau shop nap va khoa (kind 's', q>=3: file game, Viet hoa) khong con giu trong bang hgs_tm nua: chung da nam tren may chu
// kho Cloudflare (hongsub-kho, bang l, lk=1) tu truoc, app tra cau o do. Bang hgs_tm chi con cau nguoi choi doi duoc (cau mo,
// chu tren man hinh, phieu bau, de xuat). Doan ma nay:
//  - hgs_d1(): goi duong quan tri cua may chu kho (khoa hgs_kcf_key, giong may chu kho dung de chep kho);
//  - bang hgs_tm_gc: so cau khoa cua moi game (de danh sach Thu vien Viet hoa van dem dung);
//  - /tm/d1/*: chuyen cau khoa sang D1 (tung dot, chi xoa cau D1 da co), day bieu cam, thu nho bang, nap cau khoa moi,
//    xem cau tren D1. Chi quan tri vien.
// Cac doan ma khac goi hgs_tm_d1_locked() (them cau: cau da khoa tren D1 thi thanh de xuat), hgs_tm_gc_map() (dem cau).
if (!function_exists('hgs_d1')) {
    function hgs_d1($path, $body = null, $timeout = 25) {
        $key = (string) get_option('hgs_kcf_key', '');
        if (strlen($key) < 24) return new WP_Error('nokey', 'chua co khoa hgs_kcf_key');
        $url = 'https://hongsub-kho.nvhnhi96.workers.dev/admin/' . $path;
        $args = array('timeout' => $timeout, 'headers' => array('x-hgs-key' => $key, 'User-Agent' => 'honggame.store'));
        if ($body === null) $r = wp_remote_get($url, $args);
        else { $args['body'] = wp_json_encode($body); $args['headers']['Content-Type'] = 'text/plain'; $r = wp_remote_post($url, $args); }
        if (is_wp_error($r)) return $r;
        $code = (int) wp_remote_retrieve_response_code($r);
        $j = json_decode(wp_remote_retrieve_body($r), true);
        if ($code !== 200 || !is_array($j)) return new WP_Error('d1', 'may chu kho tra ' . $code . ' ' . substr(wp_remote_retrieve_body($r), 0, 200));
        return $j;
    }
    function hgs_tm_gc_table() {
        global $wpdb; $c = $wpdb->prefix . 'hgs_tm_gc';
        if (get_option('hgs_tm_gc_db') !== '1') {
            $wpdb->query("CREATE TABLE IF NOT EXISTS $c (g varchar(80) NOT NULL, gn varchar(120) NOT NULL DEFAULT '', s int(10) unsigned NOT NULL DEFAULT 0, PRIMARY KEY (g)) " . $wpdb->get_charset_collate());
            update_option('hgs_tm_gc_db', '1', false);
        }
        return $c;
    }
    // so cau khoa chi nam tren D1, theo game: array(g => array('gn' => ten, 's' => so cau))
    function hgs_tm_gc_map() {
        global $wpdb; $c = hgs_tm_gc_table(); $m = array();
        foreach ((array) $wpdb->get_results("SELECT g, gn, s FROM $c WHERE s>0", ARRAY_A) as $r) $m[$r['g']] = array('gn' => $r['gn'], 's' => (int) $r['s']);
        return $m;
    }
    function hgs_tm_gc_add($g, $gn, $ds) {
        global $wpdb; $c = hgs_tm_gc_table();
        $wpdb->query($wpdb->prepare("INSERT INTO $c (g, gn, s) VALUES (%s, %s, %d) ON DUPLICATE KEY UPDATE s=GREATEST(0, CAST(s AS SIGNED) + %d), gn=IF(%s<>'', %s, gn)", $g, $gn, max(0, (int) $ds), (int) $ds, $gn, $gn));
        delete_transient('hgs_tm_games2'); delete_transient('hgs_tm_games3'); delete_transient('hgs_tm_games_ai');
    }
    // cau nao (trong $items: array of array('kind','en')) da khoa tren D1 cho game $g: array(i => vi). Loi mang: array() (cau van vao
    // kho nhu cau mo; tren D1 cau khoa van duoc uu tien khi tra cau)
    function hgs_tm_d1_locked($g, $items) {
        $q = array();
        foreach ($items as $i => $it) $q[] = array('g' => $g, 'kind' => isset($it['kind']) && $it['kind'] === 'z' ? 'z' : 's', 'en' => (string) $it['en'], 'i' => $i);
        if (!$q) return array();
        $r = hgs_d1('lk', array('items' => array_map(function ($x) { return array('g' => $x['g'], 'kind' => $x['kind'], 'en' => $x['en']); }, $q)), 8);
        if (is_wp_error($r) || !isset($r['r'])) return array();
        $out = array();
        foreach ((array) $r['r'] as $x) if (isset($q[(int) $x[0]])) $out[$q[(int) $x[0]]['i']] = (string) $x[1];
        return $out;
    }
    // nap cau khoa vao D1: items array(en, vi, who?, gd?, emo?). Cau mo cung cau trong bang hgs_tm bi xoa (ban khoa thay no).
    function hgs_tm_d1_import($gn, $items) {
        global $wpdb; $t = hgs_tm_table();
        $g = hgs_tm_game($gn); if (strlen($g) < 2) return new WP_Error('bad', 'thieu ten game');
        $send = array(); $ks = array();
        foreach (array_slice((array) $items, 0, 1000) as $it) {
            if (!is_array($it)) continue;
            $en = hgs_tm_clean(isset($it['en']) ? $it['en'] : '', 1500); $vi = hgs_tm_clean(isset($it['vi']) ? $it['vi'] : '', 2000);
            $nm = hgs_tm_norm($en); if (mb_strlen($nm) < 2 || $vi === '') continue;
            $x = array('en' => $en, 'vi' => $vi);
            foreach (array('who' => 60, 'gd' => 8, 'emo' => 40) as $f => $n) if (isset($it[$f]) && $it[$f] !== '') $x[$f] = mb_substr((string) $it[$f], 0, $n);
            $send[] = $x; $ks[] = sha1($g . '|s|' . $nm);
        }
        if (!$send) return array('ok' => true, 'game' => $g, 'set' => 0, 'added' => 0, 'mysql_deleted' => 0);
        $r = hgs_d1('import', array('g' => $g, 'items' => $send), 40);
        if (is_wp_error($r)) return $r;
        $del = 0;
        foreach (array_chunk($ks, 500) as $c) {
            $in = implode(',', array_fill(0, count($c), '%s'));
            $del += (int) $wpdb->query($wpdb->prepare("DELETE FROM $t WHERE kind='s' AND k IN ($in)", $c));
        }
        hgs_tm_gc_add($g, $gn, (int) $r['added']);
        return array('ok' => true, 'game' => $g, 'set' => (int) $r['set'], 'added' => (int) $r['added'], 'mysql_deleted' => $del);
    }
}

add_action('rest_api_init', function () {
    $adm = function () { return current_user_can('manage_options'); };
    $ns = 'hgs-sub/v1';
    // xem kho tren D1
    register_rest_route($ns, '/tm/d1/stat', array('methods' => 'GET', 'permission_callback' => $adm, 'callback' => function () { return hgs_d1('stat'); }));
    // may chu kho chep toi dau: so nhat ky thay doi o day va tren D1
    register_rest_route($ns, '/tm/d1/lag', array('methods' => 'GET', 'permission_callback' => $adm, 'callback' => function () {
        global $wpdb; $c = $wpdb->prefix . 'hgs_tm_chg';
        $m = hgs_d1('meta'); if (is_wp_error($m)) return $m;
        $mx = (int) $wpdb->get_var("SELECT IFNULL(MAX(id),0) FROM $c");
        return array('wp_maxchg' => $mx, 'd1_chg' => isset($m['chg']) ? (int) $m['chg'] : 0, 'behind' => $mx - (isset($m['chg']) ? (int) $m['chg'] : 0), 'synced' => isset($m['synced']) ? $m['synced'] : '', 'err' => isset($m['err']) ? $m['err'] : '', 'pause' => isset($m['pause']) ? $m['pause'] : '');
    }));
    register_rest_route($ns, '/tm/d1/gcount', array('methods' => 'GET', 'permission_callback' => $adm, 'callback' => function () { return hgs_d1('gcount', null, 60); }));
    register_rest_route($ns, '/tm/d1/rows', array('methods' => 'GET', 'permission_callback' => $adm, 'callback' => function ($req) {
        $g = hgs_tm_game((string) $req->get_param('game'));
        return hgs_d1('rows?g=' . rawurlencode($g) . '&after=' . (int) $req->get_param('after') . '&n=' . min(10000, max(1, (int) $req->get_param('n') ?: 5000)) . ($req->get_param('lk') ? '&lk=1' : ''), null, 40);
    }));
    // nap cau khoa moi (thay /tm/import2 lk=1): {game, items:[{en, vi, who, gd, emo}]}
    register_rest_route($ns, '/tm/d1/import', array('methods' => 'POST', 'permission_callback' => $adm, 'callback' => function ($req) {
        return hgs_tm_d1_import(hgs_tm_clean($req->get_param('game'), 120), $req->get_param('items'));
    }));
    // nhan vat / gioi tinh / bieu cam cua cau khoa
    register_rest_route($ns, '/tm/d1/who', array('methods' => 'POST', 'permission_callback' => $adm, 'callback' => function ($req) {
        $g = hgs_tm_game(hgs_tm_clean($req->get_param('game'), 120));
        return hgs_d1('who', array('g' => $g, 'items' => array_slice((array) $req->get_param('items'), 0, 1000)), 40);
    }));
    // xoa cau khoa cua mot game tren D1 (truoc khi nap lai ca game bang file moi)
    register_rest_route($ns, '/tm/d1/purge', array('methods' => 'POST', 'permission_callback' => $adm, 'callback' => function ($req) {
        global $wpdb; $g = hgs_tm_game((string) $req->get_param('game'));
        if (strlen($g) < 2) return new WP_Error('bad', 'thieu ten game', array('status' => 400));
        $r = hgs_d1('purge', array('g' => $g), 40); if (is_wp_error($r)) return $r;
        $wpdb->query($wpdb->prepare("UPDATE " . hgs_tm_gc_table() . " SET s=0 WHERE g=%s", $g));
        delete_transient('hgs_tm_games2'); delete_transient('hgs_tm_games3'); delete_transient('hgs_tm_games_ai');
        return array('ok' => true, 'game' => $g, 'deleted' => (int) $r['deleted']);
    }));

    // ---- chuyen mot lan (19/12/2026) ----
    // 1. trigger xoa khong ghi nhat ky khi @hgs_nolog = 1 (de xoa cau khoa o day ma khong xoa tren D1)
    register_rest_route($ns, '/tm/d1/trigger', array('methods' => 'POST', 'permission_callback' => $adm, 'callback' => function () {
        global $wpdb; $t = hgs_tm_table(); $c = $wpdb->prefix . 'hgs_tm_chg';
        $wpdb->query("DROP TRIGGER IF EXISTS hgs_tm_kcf_d");
        $ok = $wpdb->query("CREATE TRIGGER hgs_tm_kcf_d AFTER DELETE ON $t FOR EACH ROW BEGIN IF @hgs_nolog IS NULL THEN INSERT INTO $c (rid,op) VALUES (OLD.id,'d'); END IF; END");
        return array('ok' => $ok !== false, 'err' => $wpdb->last_error);
    }));
    // 2. bieu cam (cot emo, chi co o day) cua cau khoa -> D1, theo so thu tu cau
    register_rest_route($ns, '/tm/d1/emo-push', array('methods' => 'POST', 'permission_callback' => $adm, 'callback' => function ($req) {
        global $wpdb; $t = hgs_tm_table();
        $cols = $wpdb->get_col("SHOW COLUMNS FROM $t LIKE 'emo'"); if (!$cols) return array('ok' => true, 'sent' => 0, 'last' => 0, 'more' => 0);
        $after = (int) $req->get_param('after');
        $rows = (array) $wpdb->get_results($wpdb->prepare("SELECT id, emo FROM $t WHERE id>%d AND emo<>'' ORDER BY id LIMIT 2000", $after), ARRAY_N);
        if (!$rows) return array('ok' => true, 'sent' => 0, 'last' => $after, 'more' => 0);
        $r = hgs_d1('emo', array('r' => array_map(function ($x) { return array((int) $x[0], (string) $x[1]); }, $rows)), 40);
        if (is_wp_error($r)) return $r;
        $last = (int) $rows[count($rows) - 1][0];
        return array('ok' => true, 'sent' => count($rows), 'set' => (int) $r['set'], 'last' => $last, 'more' => count($rows) === 2000 ? 1 : 0);
    }));
    // 3. so cau khoa tung game (tren MySQL) va tren D1, de doi chieu truoc khi xoa
    register_rest_route($ns, '/tm/d1/compare', array('methods' => 'GET', 'permission_callback' => $adm, 'callback' => function () {
        global $wpdb; $t = hgs_tm_table();
        $my = array(); foreach ((array) $wpdb->get_results("SELECT g, COUNT(*) n FROM $t WHERE kind='s' AND q>=3 AND ok=1 GROUP BY g", ARRAY_A) as $r) $my[$r['g']] = (int) $r['n'];
        $d1 = hgs_d1('gcount', null, 60); if (is_wp_error($d1)) return $d1;
        $dm = array(); foreach ((array) $d1['r'] as $r) $dm[$r['g']] = (int) $r['s'];
        $out = array(); $short = 0;
        foreach ($my as $g => $n) { $d = isset($dm[$g]) ? $dm[$g] : 0; if ($d < $n) { $short++; } $out[] = array($g, $n, $d); }
        return array('ok' => true, 'games' => count($my), 'short' => $short, 'rows' => $out);
    }));
    // 4. chuyen: mot dot cau khoa (kind 's', q>=3) theo so thu tu; chi xoa o day nhung cau D1 da co (lk=1), khong ghi nhat ky
    //    {after, n, really}. Dem vao hgs_tm_gc.
    register_rest_route($ns, '/tm/d1/move', array('methods' => 'POST', 'permission_callback' => $adm, 'callback' => function ($req) {
        global $wpdb; $t = hgs_tm_table();
        @set_time_limit(120);
        $after = (int) $req->get_param('after'); $n = min(20000, max(100, (int) $req->get_param('n') ?: 10000)); $really = (int) $req->get_param('really') === 1;
        $rows = (array) $wpdb->get_results($wpdb->prepare("SELECT id, g, gn FROM $t WHERE id>%d AND kind='s' AND q>=3 ORDER BY id LIMIT %d", $after, $n), ARRAY_A);
        if (!$rows) return array('ok' => true, 'found' => 0, 'on_d1' => 0, 'deleted' => 0, 'last' => $after, 'more' => 0);
        $ids = array_map(function ($r) { return (int) $r['id']; }, $rows);
        $h = hgs_d1('has', array('ids' => $ids), 60); if (is_wp_error($h)) return $h;
        $on = array_flip(array_map('intval', (array) $h['ids']));
        $go = array(); $cnt = array(); $gn = array();
        foreach ($rows as $r) { if (!isset($on[(int) $r['id']])) continue; $go[] = (int) $r['id']; $cnt[$r['g']] = (isset($cnt[$r['g']]) ? $cnt[$r['g']] : 0) + 1; $gn[$r['g']] = $r['gn']; }
        $del = 0;
        if ($really && $go) {
            $wpdb->query("SET @hgs_nolog = 1");
            foreach (array_chunk($go, 2000) as $c) $del += (int) $wpdb->query("DELETE FROM $t WHERE kind='s' AND q>=3 AND id IN (" . implode(',', $c) . ")");
            $wpdb->query("SET @hgs_nolog = NULL");
            foreach ($cnt as $g => $k) hgs_tm_gc_add($g, $gn[$g], $k);
        }
        $last = (int) $rows[count($rows) - 1]['id'];
        return array('ok' => true, 'found' => count($rows), 'on_d1' => count($go), 'deleted' => $del, 'last' => $last, 'more' => count($rows) === $n ? 1 : 0);
    }));
    // 5. thu nho bang (lam lai bang de tra cho trong cho Hostinger)
    register_rest_route($ns, '/tm/d1/optimize', array('methods' => 'POST', 'permission_callback' => $adm, 'callback' => function () {
        global $wpdb; $t = hgs_tm_table(); @set_time_limit(300);
        $ok = $wpdb->query("ALTER TABLE $t ENGINE=InnoDB");
        return array('ok' => $ok !== false, 'err' => $wpdb->last_error);
    }));
});

// cau shop duyet (Cong cu > Kho dich - duyet cau) cho mot cau khoa da chuyen sang D1: sua tren D1
add_action('admin_post_hgs_tm_prop', function () {
    if (!current_user_can('manage_options') || (isset($_POST['act']) ? $_POST['act'] : '') !== 'ok') return;
    global $wpdb; $t = hgs_tm_table(); $p = $wpdb->prefix . 'hgs_tm_prop';
    $row = $wpdb->get_row($wpdb->prepare("SELECT * FROM $p WHERE id=%d", (int) (isset($_POST['id']) ? $_POST['id'] : 0)), ARRAY_A);
    if (!$row || $wpdb->get_var($wpdb->prepare("SELECT id FROM $t WHERE k=%s", $row['k']))) return;   // cau con o day: doan ma cu lam
    $vi = isset($_POST['vi']) ? hgs_tm_clean(wp_unslash($_POST['vi']), 800) : $row['vi_new'];
    if ($vi !== '') hgs_d1('import', array('g' => $row['g'], 'items' => array(array('en' => $row['en'], 'vi' => $vi))));
}, 5);
