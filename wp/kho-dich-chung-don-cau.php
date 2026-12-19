// Hong Sub: don cau rac trong kho dich chung (chi quan tri vien). 19/12/2026
// Chi dong q<3 kind 's' (khong bao gio dung cau shop da khoa q>=3, khong dung nhan 'z').
//  rac : khong co chu cai, tieng Anh 1 ky tu, tieng Viet rong, chua dich (vi = en voi cau dai), chu loi OCR
//  cu  : cau may dich cu ma game da co ban chuan (q>=3) chi khac loi OCR (0-o, 1-l-i), hoac la mot doan cau bi cat (khong ket thuc bang dau cau) nam trong cau chuan
//  gan : cau may dich trung nhau chi khac loi OCR (0-o, 1-l-i), giu cau duoc dung nhieu nhat
//  all=1 : game thu nghiem (vd security-test-game), xoa het cau q<3 cua game do
// Cau xoa duoc chep vao bang hgs_tm_trash (giu 14 ngay) de khoi phuc khi can: POST /tm/clean-undo {game}.
if (!function_exists('hgs_tm_clean_loose')) {
    function hgs_tm_clean_loose($nm) {
        return strtr($nm, array('0' => 'o', '1' => 'l', 'i' => 'l'));
    }
    function hgs_tm_clean_trash() {
        global $wpdb;
        $tr = $wpdb->prefix . 'hgs_tm_trash';
        if (get_option('hgs_tm_trash_db') !== '1') {
            $wpdb->query("CREATE TABLE IF NOT EXISTS $tr (id bigint(20) unsigned NOT NULL, g varchar(80) NOT NULL, gn varchar(120) NOT NULL DEFAULT '', k char(40) NOT NULL, kind char(1) NOT NULL, en text NOT NULL, vi text NOT NULL, who varchar(60) NOT NULL DEFAULT '', gd varchar(8) NOT NULL DEFAULT '', q tinyint(3) unsigned NOT NULL, std tinyint(1) unsigned NOT NULL, n int(10) unsigned NOT NULL, t datetime NOT NULL, ok tinyint(1) unsigned NOT NULL, dv varchar(255) NOT NULL DEFAULT '', why varchar(8) NOT NULL, dt datetime NOT NULL, PRIMARY KEY (id), KEY g (g), KEY dt (dt)) " . $wpdb->get_charset_collate());
            update_option('hgs_tm_trash_db', '1', false);
        }
        return $tr;
    }
}
add_action('rest_api_init', function () {
    $adm = function () { return current_user_can('manage_options'); };
    register_rest_route('hgs-sub/v1', '/tm/clean', array('methods' => 'POST', 'permission_callback' => $adm,
        'callback' => function ($req) {
            global $wpdb;
            if (!function_exists('hgs_tm_norm')) return new WP_Error('bad', 'thieu kho dich chung', array('status' => 500));
            @set_time_limit(120);
            $t = $wpdb->prefix . 'hgs_tm';
            $g = (string) $req->get_param('g');
            $really = (int) $req->get_param('really') === 1;
            $all = (int) $req->get_param('all') === 1;
            if (strlen($g) < 1) return new WP_Error('bad', 'thieu g', array('status' => 400));
            $low = $wpdb->get_results($wpdb->prepare("SELECT id,en,vi,n FROM $t WHERE g=%s AND kind='s' AND q<3", $g), ARRAY_N);
            $out = array('g' => $g, 'low' => count($low), 'rac' => 0, 'cu' => 0, 'gan' => 0, 'deleted' => 0, 'ex' => array());
            if (!$low) return $out;
            // ban chuan cua game: khoa long (bo so) va chi muc 12 ky tu dau / cuoi
            $lk = array(); $pre = array(); $suf = array();
            $last = 0;
            while (true) {
                $hi = $wpdb->get_results($wpdb->prepare("SELECT id,en FROM $t WHERE g=%s AND kind='s' AND q>=3 AND id>%d ORDER BY id LIMIT 50000", $g, $last), ARRAY_N);
                if (!$hi) break;
                foreach ($hi as $r) {
                    $last = (int) $r[0];
                    $nm = hgs_tm_norm($r[1]);
                    if (mb_strlen($nm) < 4) continue;
                    $lk[hgs_tm_clean_loose($nm)] = 1;
                    if (mb_strlen($nm) >= 20) { $pre[mb_substr($nm, 0, 12)][] = $nm; $suf[mb_substr($nm, -12)][] = $nm; }
                }
                if (count($hi) < 50000) break;
            }
            $why = array(); $best = array();
            foreach ($low as $r) {
                $id = (int) $r[0]; $en = (string) $r[1]; $vi = (string) $r[2];
                $nm = hgs_tm_norm($en); $nv = hgs_tm_norm($vi); $L = mb_strlen($nm);
                $letters = preg_match_all('/\p{L}/u', $en); $len = max(1, mb_strlen(preg_replace('/\s+/u', '', $en)));
                $weird = preg_match_all('/[^\p{L}\p{N}\s.,!?\'"\x{2018}\x{2019}\x{201C}\x{201D}\x{2026}:;\-()&\/$%+#*]/u', $en);
                $cut = preg_match('/[,;:\x{2013}\-]\s*$/u', $en) || (preg_match('/\p{Ll}\s*$/u', $en) && count(preg_split('/\s+/u', trim($en))) >= 5);
                $w = '';
                if ($all || !$letters || $L <= 1 || $nv === '') $w = 'rac';
                elseif ($L >= 15 && $nv === $nm && substr_count(trim($en), ' ') >= 2) $w = 'rac';
                elseif ($len >= 6 && $weird / $len > 0.3) $w = 'rac';
                elseif ($L >= 6 && isset($lk[hgs_tm_clean_loose($nm)])) $w = 'cu';
                elseif ($L >= 12 && $cut) {
                    foreach (array($pre[mb_substr($nm, 0, 12)] ?? array(), $suf[mb_substr($nm, -12)] ?? array()) as $cands) {
                        foreach ($cands as $full) if (mb_strlen($full) > $L && mb_strpos($full, $nm) !== false) { $w = 'cu'; break 2; }
                    }
                }
                if ($w === '') {
                    $lz = hgs_tm_clean_loose($nm);
                    if (mb_strlen($lz) >= 4) {
                        if (isset($best[$lz])) {
                            $o = $best[$lz];
                            if ((int) $r[3] > $o[1]) { $why[$o[0]] = 'gan'; $best[$lz] = array($id, (int) $r[3]); }
                            else $w = 'gan';
                        } else $best[$lz] = array($id, (int) $r[3]);
                    }
                }
                if ($w !== '') $why[$id] = $w;
            }
            $rows = array();
            foreach ($low as $r) $rows[(int) $r[0]] = $r;
            foreach ($why as $id => $w) {
                $out[$w]++;
                if (count($out['ex']) < 40 && mt_rand(0, 9) < 3) $out['ex'][] = array($w, mb_substr($rows[$id][1], 0, 70), mb_substr($rows[$id][2], 0, 50));
            }
            if ($really && $why) {
                $tr = hgs_tm_clean_trash();
                $now = current_time('mysql', true);
                foreach (array('rac', 'cu', 'gan') as $w) {
                    $ids = array_keys(array_filter($why, function ($x) use ($w) { return $x === $w; }));
                    foreach (array_chunk($ids, 1000) as $c) {
                        $in = implode(',', array_map('intval', $c));
                        $wpdb->query($wpdb->prepare("INSERT IGNORE INTO $tr SELECT id,g,gn,k,kind,en,vi,who,gd,q,std,n,t,ok,dv,%s,%s FROM $t WHERE id IN ($in) AND q<3", $w, $now));
                        $out['deleted'] += (int) $wpdb->query("DELETE FROM $t WHERE id IN ($in) AND q<3");
                    }
                }
                delete_transient('hgs_tm_games2');
            }
            return $out;
        }));
    register_rest_route('hgs-sub/v1', '/tm/clean-undo', array('methods' => 'POST', 'permission_callback' => $adm,
        'callback' => function ($req) {
            global $wpdb;
            $t = $wpdb->prefix . 'hgs_tm'; $tr = hgs_tm_clean_trash();
            $g = (string) $req->get_param('g');
            $n = (int) $wpdb->query($wpdb->prepare("INSERT IGNORE INTO $t (g,gn,k,kind,en,vi,who,gd,q,std,n,t,ok,dv) SELECT g,gn,k,kind,en,vi,who,gd,q,std,n,t,ok,dv FROM $tr WHERE g=%s", $g));
            $wpdb->query($wpdb->prepare("DELETE FROM $tr WHERE g=%s", $g));
            delete_transient('hgs_tm_games2');
            return array('ok' => true, 'restored' => $n);
        }));
});
// thung rac chi giu 14 ngay
add_action('init', function () {
    if (get_transient('hgs_tm_trash_gc')) return;
    set_transient('hgs_tm_trash_gc', 1, DAY_IN_SECONDS);
    global $wpdb;
    if (get_option('hgs_tm_trash_db') === '1') $wpdb->query("DELETE FROM {$wpdb->prefix}hgs_tm_trash WHERE dt < UTC_TIMESTAMP() - INTERVAL 14 DAY");
});
