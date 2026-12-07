// Hong Sub: kho dich chung xuat ra file nen (7/12/2026).
// Truoc day moi may tai kho bang 10.000 cau moi lan hoi (GTA VI: khoang 60 lan, moi lan web phai chay WordPress va doc
// co so du lieu). Gio kho cua game lon (tu 20.000 cau) duoc xuat san thanh cac file nen (40.000 cau moi file) nam trong wp-content/uploads/hgs-tm,
// may chu web tra file thang, khong chay WordPress. App hoi /tm/file 1 lan de biet danh sach file, tai file, roi chi hoi
// /tm/pack cho cac cau moi hon file. Khong co file thi app tai nhu cu.
// File duoc lam lai moi 12 gio, hoac som hon khi cau cua shop (da khoa) thay doi. Lam tung phan nho bang WP-cron de khong
// qua thoi gian chay cua web. Doan ma nay chi DOC bang kho dich, khong sua gi trong do. Can doan ma kho dich chung (hgs_tm_*).
// Ten file duoi .bin (ben trong la JSON nen gzip): may chu CDN cua Hostinger giu san (cache) loai .bin va tra thang tu CDN;
// duoi .gz thi khong duoc giu va bi gioi han rat chat theo tung dia chi mang (thu 7/12/2026: sau khoang 30 lan hoi lien tiep
// la bi tu choi 429 trong nhieu phut), .json va .txt cung khong duoc giu.
if (!function_exists('hgs_tmx_dir')) {
    function hgs_tmx_dir() {
        $u = wp_upload_dir();
        $d = trailingslashit($u['basedir']) . 'hgs-tm';
        if (!is_dir($d)) wp_mkdir_p($d);
        if (!file_exists($d . '/.htaccess')) {
            // app (dien thoai, may tinh) doc file tu trang khac ten mien: can cho phep; file co ten rieng moi lan xuat nen giu lau duoc
            @file_put_contents($d . '/.htaccess', "<IfModule mod_headers.c>\nHeader set Access-Control-Allow-Origin \"*\"\nHeader set Cache-Control \"public, max-age=604800\"\n</IfModule>\nOptions -Indexes\n");
            @file_put_contents($d . '/index.html', '');
        }
        return array($d, set_url_scheme(trailingslashit($u['baseurl']) . 'hgs-tm', 'https'));
    }
    function hgs_tmx_key($g) { return 'hgs_tmx_f_' . substr(md5($g), 0, 12); }

    // dau hieu cac cau cua shop (da khoa) cua game co thay doi
    function hgs_tmx_sig($g) {
        global $wpdb;
        $t = hgs_tm_table();
        return (string) $wpdb->get_var($wpdb->prepare("SELECT CONCAT(COUNT(*),'-',IFNULL(MAX(t),'')) FROM $t WHERE g=%s AND q>=3", $g));
    }

    // game nao can lam (lai) file: du lon, va file chua co / da qua 12 gio / cau cua shop da doi
    function hgs_tmx_plan($force = '') {
        global $wpdb;
        $t = hgs_tm_table();
        $q = get_option('hgs_tmx_queue');
        if (!is_array($q)) $q = array();
        $st = get_option('hgs_tmx_state');
        $now = is_array($st) && !empty($st['g']) ? $st['g'] : '';
        $big = (array) $wpdb->get_col("SELECT g FROM $t GROUP BY g HAVING COUNT(*) >= 20000");
        foreach ($big as $g) {
            if ($g === $now || in_array($g, $q, true)) continue;
            $m = get_option(hgs_tmx_key($g));
            if ($g === $force || !is_array($m) || time() - (int) $m['at'] > 12 * 3600 || $m['sig'] !== hgs_tmx_sig($g)) $q[] = $g;
        }
        update_option('hgs_tmx_queue', $q, false);
        return $q;
    }

    // lam 1 file (toi da 40.000 cau) cua game dang xuat; false khi khong con gi de lam
    function hgs_tmx_step() {
        global $wpdb;
        $st = get_option('hgs_tmx_state');
        if (is_array($st) && !empty($st['g']) && time() - (int) $st['t0'] > 2 * 3600) $st = null;   // bo do tu lau: lam lai
        if (!is_array($st) || empty($st['g'])) {
            $q = get_option('hgs_tmx_queue');
            if (!is_array($q) || !$q) { delete_option('hgs_tmx_state'); return false; }
            $g = array_shift($q);
            update_option('hgs_tmx_queue', $q, false);
            $st = array('g' => $g, 'gen' => base_convert((string) time(), 10, 36), 'cur' => 0, 'parts' => array(), 'rows' => 0, 't0' => time(), 'sig' => hgs_tmx_sig($g));
        }
        list($dir, $url) = hgs_tmx_dir();
        $t = hgs_tm_table();
        $g = $st['g'];
        // 1 file = toi da 40.000 cau, doc tung 10.000 cau va ghi thang vao file nen (it ton bo nho). It file lon thi tot hon nhieu
        // file nho: may chu web (CDN) tu choi (429) may nao hoi qua nhieu lan lien tiep (7/12/2026: 39 file cua GTA VI bi tu choi)
        $N = 10000;
        $pre = substr(md5($g), 0, 12) . '-';
        $name = $pre . $st['gen'] . '-' . count($st['parts']) . '.bin';   // .bin: xem ghi chu dau file
        $tmp = $dir . '/' . $name . '.tmp';
        $gz = @gzopen($tmp, 'wb6');
        if (!$gz) { delete_option('hgs_tmx_state'); return false; }
        gzwrite($gz, '[');
        $n = 0;
        $last = (int) $st['cur'];
        $more = true;
        for ($c = 0; $c < 4 && $more; $c++) {
            $rows = (array) $wpdb->get_results($wpdb->prepare("SELECT id,kind,en,vi,who,gd,std,q FROM $t WHERE g=%s AND id>%d AND ok=1 ORDER BY id LIMIT %d", $g, $last, $N), ARRAY_N);
            $k = count($rows);
            if (!$k) { $more = false; break; }
            $buf = array();
            foreach ($rows as $r) {
                $last = (int) $r[0];
                $e = wp_json_encode(array($r[1], $r[2], $r[3], $r[4], $r[5], (int) $r[6], (int) $r[7] >= 3 ? 1 : 0), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);   // nhu /tm/pack
                if ($e !== false) { $buf[] = $e; $n++; }
            }
            unset($rows);
            if ($buf) gzwrite($gz, ($n > count($buf) ? ',' : '') . implode(',', $buf));
            unset($buf);
            if ($k < $N) $more = false;
        }
        gzwrite($gz, ']');
        gzclose($gz);
        if ($n) {
            if (!@rename($tmp, $dir . '/' . $name)) { @unlink($tmp); delete_option('hgs_tmx_state'); return false; }
            $st['parts'][] = array('f' => $name, 'n' => $n, 'last' => $last);
            $st['rows'] += $n;
        } else {
            @unlink($tmp);
        }
        $st['cur'] = $last;
        if (!$more) {
            // xong: danh sach file moi thay danh sach cu; giu lai file cua lan xuat truoc (may dang tai do), xoa cac lan cu hon
            $key = hgs_tmx_key($g);
            $old = get_option($key);
            $prev = is_array($old) && !empty($old['gen']) ? $old['gen'] : '';
            if ($st['parts']) update_option($key, array('g' => $g, 'gen' => $st['gen'], 'prev' => $prev, 'parts' => $st['parts'], 'last' => (int) $st['cur'], 'total' => (int) $st['rows'], 'at' => time(), 'sig' => $st['sig']), false);
            foreach ((array) glob($dir . '/' . $pre . '*') as $f) {
                $b = basename($f);
                if (substr($b, -4) === '.bin' && (strpos($b, $pre . $st['gen'] . '-') === 0 || ($prev !== '' && strpos($b, $pre . $prev . '-') === 0))) continue;
                @unlink($f);
            }
            foreach ((array) glob($dir . '/probe-*') as $f) @unlink($f);   // file thu luc dau
            delete_option('hgs_tmx_state');
        } else {
            update_option('hgs_tmx_state', $st, false);
        }
        return true;
    }

    // lam trong toi da $max giay; tra ve so phan da lam (-1: dang co luot khac chay)
    function hgs_tmx_run($max = 12) {
        if (!function_exists('hgs_tm_table')) return 0;
        if (get_transient('hgs_tmx_lock')) return -1;
        set_transient('hgs_tmx_lock', 1, 90);
        $t0 = microtime(true);
        $did = 0;
        while (microtime(true) - $t0 < $max) { if (!hgs_tmx_step()) break; $did++; }
        delete_transient('hgs_tmx_lock');
        return $did;
    }
    function hgs_tmx_left() {
        $st = get_option('hgs_tmx_state');
        $q = get_option('hgs_tmx_queue');
        return (is_array($st) && !empty($st['g'])) || (is_array($q) && $q);
    }

    // moi gio: xem game nao can lam lai; con viec thi tu hen chay tiep sau 30 giay
    add_action('hgs_tmx_cron', function () {
        if (!function_exists('hgs_tm_table')) return;
        if (!hgs_tmx_left()) hgs_tmx_plan();
        hgs_tmx_run(12);
        if (hgs_tmx_left()) wp_schedule_single_event(time() + 30, 'hgs_tmx_more', array(time()));
    });
    add_action('hgs_tmx_more', function () {
        hgs_tmx_run(12);
        if (hgs_tmx_left()) wp_schedule_single_event(time() + 30, 'hgs_tmx_more', array(time()));
    });
    add_action('init', function () {
        if (!wp_next_scheduled('hgs_tmx_cron')) wp_schedule_event(time() + 600, 'hourly', 'hgs_tmx_cron');
    });

    add_action('rest_api_init', function () {
        // app hoi: game nay co file khong
        register_rest_route('hgs-sub/v1', '/tm/file', array('methods' => 'GET', 'permission_callback' => '__return_true', 'callback' => function ($req) {
            $out = array('parts' => array());
            if (function_exists('hgs_tm_game')) {
                $g = hgs_tm_game($req->get_param('game'));
                $m = strlen($g) >= 2 ? get_option(hgs_tmx_key($g)) : null;
                if (is_array($m) && !empty($m['parts'])) {
                    list($dir, $url) = hgs_tmx_dir();
                    $ps = array();
                    foreach ($m['parts'] as $p) $ps[] = array('u' => $url . '/' . $p['f'], 'n' => (int) $p['n'], 'last' => (int) $p['last']);
                    $out = array('parts' => $ps, 'last' => (int) $m['last'], 'total' => (int) $m['total'], 'at' => (int) $m['at'], 'gen' => $m['gen']);
                }
            }
            $r = new WP_REST_Response($out);
            $r->header('Cache-Control', 'no-store');
            return $r;
        }));
        // quan tri: lam ngay (khong cho WP-cron), moi lan goi lam toi da 12 giay
        register_rest_route('hgs-sub/v1', '/tm/export-run', array('methods' => 'POST', 'permission_callback' => function () { return current_user_can('manage_options'); }, 'callback' => function ($req) {
            if (!function_exists('hgs_tm_table')) return array('ok' => false, 'err' => 'no store');
            if ($req->get_param('plan')) hgs_tmx_plan(hgs_tm_game((string) $req->get_param('game')));
            $did = hgs_tmx_run(12);
            $st = get_option('hgs_tmx_state');
            $q = get_option('hgs_tmx_queue');
            return array('ok' => true, 'did' => $did, 'now' => is_array($st) && !empty($st['g']) ? array('g' => $st['g'], 'parts' => count($st['parts']), 'rows' => (int) $st['rows']) : null, 'queue' => is_array($q) ? array_values($q) : array());
        }));
    });
}
