
// Hong Sub: kho dich chung. Moi cau thoai da dich duoc nho theo tung game,
// nguoi choi sau gap lai cau do thi hien ngay, khong phai cho AI dich lai.
if (!function_exists('hgs_tm_table')) {
    function hgs_tm_table() {
        global $wpdb;
        $t = $wpdb->prefix . 'hgs_tm';
        if (get_option('hgs_tm_db') !== '5') {
            require_once ABSPATH . 'wp-admin/includes/upgrade.php';
            $c = $wpdb->get_charset_collate();
            dbDelta("CREATE TABLE $t (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  g varchar(80) NOT NULL,
  gn varchar(120) NOT NULL DEFAULT '',
  k char(40) NOT NULL,
  kind char(1) NOT NULL DEFAULT 's',
  en text NOT NULL,
  vi text NOT NULL,
  who varchar(60) NOT NULL DEFAULT '',
  gd varchar(8) NOT NULL DEFAULT '',
  q tinyint(3) unsigned NOT NULL DEFAULT 1,
  std tinyint(1) unsigned NOT NULL DEFAULT 0,
  n int(10) unsigned NOT NULL DEFAULT 1,
  t datetime NOT NULL,
  ok tinyint(1) unsigned NOT NULL DEFAULT 1,
  dv varchar(255) NOT NULL DEFAULT '',
  PRIMARY KEY  (id),
  UNIQUE KEY k (k),
  KEY g (g,id)
) $c;");
            // cau de xuat sua mot cau da khoa (q>=3: ban dich chu shop da duyet). Chi chu shop duyet moi thay. 06/12/2026
            $p = $wpdb->prefix . 'hgs_tm_prop';
            dbDelta("CREATE TABLE $p (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  k char(40) NOT NULL,
  h char(12) NOT NULL,
  g varchar(80) NOT NULL,
  en text NOT NULL,
  vi_old text NOT NULL,
  vi_new text NOT NULL,
  n int(10) unsigned NOT NULL DEFAULT 1,
  t datetime NOT NULL,
  PRIMARY KEY  (id),
  UNIQUE KEY kh (k,h),
  KEY g (g,id)
) $c;");
            // 16/12/2026 (shop owner: "ok sua di"): a line other players already use is no longer changed by one device.
            // Votes: one row per line, new translation and device; 3 devices on 3 networks within 7 days change the line.
            $v = $wpdb->prefix . 'hgs_tm_vote';
            dbDelta("CREATE TABLE $v (
  k char(40) NOT NULL,
  h char(12) NOT NULL,
  dev char(8) NOT NULL,
  net varchar(48) NOT NULL DEFAULT '',
  t datetime NOT NULL,
  PRIMARY KEY  (k,h,dev),
  KEY t (t)
) $c;");
            // every change of the Vietnamese of a line (VIP, votes, q1->q2, labels, restore), so the shop can put it back
            $hh = $wpdb->prefix . 'hgs_tm_hist';
            dbDelta("CREATE TABLE $hh (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  k char(40) NOT NULL,
  g varchar(80) NOT NULL,
  en text NOT NULL,
  vi_old text NOT NULL,
  vi_new text NOT NULL,
  who varchar(40) NOT NULL DEFAULT '',
  net varchar(48) NOT NULL DEFAULT '',
  why varchar(12) NOT NULL DEFAULT '',
  t datetime NOT NULL,
  PRIMARY KEY  (id),
  KEY k (k,id)
) $c;");
            update_option('hgs_tm_db', '5', false);
        }
        return $t;
    }
    function hgs_tm_game($s) {
        $s = remove_accents(mb_strtolower(trim((string) $s), 'UTF-8'));
        $s = preg_replace('/[^a-z0-9]+/', ' ', $s);
        return substr(trim($s), 0, 80);
    }
    function hgs_tm_norm($s) {
        return preg_replace('/[^\p{L}\p{N}]+/u', '', mb_strtolower((string) $s, 'UTF-8'));
    }
    function hgs_tm_clean($s, $max) {
        $s = trim(wp_strip_all_tags(wp_check_invalid_utf8((string) $s)));
        return mb_substr(preg_replace('/[ \t]+/u', ' ', $s), 0, $max);
    }
    // a line locked by the shop owner (q>=3): a different translation is kept as a proposal, never written over it
    function hgs_tm_propose($k, $g, $en, $vold, $vnew, $now) {
        global $wpdb;
        if (hgs_tm_norm($vnew) === hgs_tm_norm($vold)) return;
        $p = $wpdb->prefix . 'hgs_tm_prop';
        $wpdb->query($wpdb->prepare("INSERT INTO $p (k,h,g,en,vi_old,vi_new,n,t) VALUES (%s,%s,%s,%s,%s,%s,1,%s)
            ON DUPLICATE KEY UPDATE n=n+1, vi_old=VALUES(vi_old), t=VALUES(t)",
            $k, substr(md5(hgs_tm_norm($vnew)), 0, 12), $g, $en, $vold, $vnew, $now));
    }
    // ---- 16/12/2026 (shop owner: "ok sua di"): who may change the Vietnamese of a line other players already use.
    // Until now anyone could POST /tm/add with q=2 and fx=1 and overwrite an unlocked line (q<=2) for everyone. A NEW line
    // still goes in at once. An existing line gets another Vietnamese only when the sending device is a VIP device, or when
    // 3 devices on 3 different networks sent the same new text for it within 7 days. A line still machine-translated (q=1)
    // is upgraded by q=2 as before. Every replacement is kept in hgs_tm_hist (admin page "Cau bi thay" puts it back).
    // the network of an address: IPv4 /24, IPv6 /48 (several devices of one home, office or farm count once)
    function hgs_tm_net($ip) {
        $ip = trim((string) $ip);
        if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4)) { $p = explode('.', $ip); return $p[0] . '.' . $p[1] . '.' . $p[2] . '.0/24'; }
        if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6)) return '';
        $b = inet_pton($ip);
        if (substr($b, 0, 12) === str_repeat("\0", 10) . "\xff\xff") return hgs_tm_net(inet_ntop(substr($b, 12)));   // ::ffff:a.b.c.d
        $g = array(); foreach (str_split(bin2hex(substr($b, 0, 6)), 4) as $x) $g[] = ltrim($x, '0') === '' ? '0' : ltrim($x, '0');
        return implode(':', $g) . '::/48';
    }
    // a VIP device: same condition as hgs_kho_vdev (wp/hong-sub-kho-ve.php). Without the VIP snippet no device is VIP.
    function hgs_tm_vip_dev($dv0) {
        global $wpdb;
        if (!function_exists('hgs_vip_table')) return false;
        $d = substr(preg_replace('/[^a-zA-Z0-9]/', '', (string) $dv0), 0, 40);   // as hgs_vip_auth keeps it
        if (strlen($d) < 8) return false;
        $vt = hgs_vip_table();
        return (bool) $wpdb->get_var($wpdb->prepare("SELECT 1 FROM $vt WHERE dev=%s AND dev<>'' AND off=0 AND (quota>0 OR expires IS NULL OR expires > UTC_TIMESTAMP()) LIMIT 1", $d));
    }
    function hgs_tm_hist_add($k, $g, $en, $old, $new, $who, $why, $now, $net = null) {
        global $wpdb;
        if ($net === null) $net = hgs_tm_net(isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : '');
        $wpdb->insert($wpdb->prefix . 'hgs_tm_hist', array('k' => $k, 'g' => $g, 'en' => $en, 'vi_old' => (string) $old, 'vi_new' => (string) $new,
            'who' => substr((string) $who, 0, 40), 'net' => $net, 'why' => $why, 't' => $now));
    }
    // may device $dev replace the Vietnamese of existing line $k with $vi? 'vip', 'votes', or '' (not yet: the vote is kept)
    function hgs_tm_gate($k, $vi, $dev, $dv0, $now) {
        global $wpdb;
        if (hgs_tm_vip_dev($dv0)) return 'vip';
        $net = hgs_tm_net(isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : '');
        if ($net === '') return '';
        $v = $wpdb->prefix . 'hgs_tm_vote';
        $h = substr(md5(hgs_tm_norm($vi)), 0, 12);
        // one row per device: a device that moves to another network still counts once
        $wpdb->query($wpdb->prepare("INSERT INTO $v (k,h,dev,net,t) VALUES (%s,%s,%s,%s,%s) ON DUPLICATE KEY UPDATE net=VALUES(net), t=VALUES(t)", $k, $h, $dev, $net, $now));
        $since = gmdate('Y-m-d H:i:s', strtotime($now . ' UTC') - 7 * DAY_IN_SECONDS);
        if (mt_rand(1, 200) === 1) $wpdb->query($wpdb->prepare("DELETE FROM $v WHERE t<%s", $since));
        // distinct devices (the key) on at least 3 distinct networks
        if ((int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(DISTINCT net) FROM $v WHERE k=%s AND h=%s AND t>%s", $k, $h, $since)) < 3) return '';
        $wpdb->query($wpdb->prepare("DELETE FROM $v WHERE k=%s", $k));
        return 'votes';
    }
    // a short label of the screen (menu, button, HUD: "Give Up", "Multiplier", "Age NUM"): shared with everyone
    // once 2 machines have translated it the same way. Until then only the machine that translated it uses it (a
    // misreading or a bad translation from one machine stays with that machine). 27/11/2026
    function hgs_tm_label($t, $g, $gn, $k, $en, $vi, $q, $std, $now, $fx, $dev, $dv0 = '') {
        global $wpdb;
        $vh = substr(md5(hgs_tm_norm($vi)), 0, 6);
        $row = $wpdb->get_row($wpdb->prepare("SELECT id,ok,dv,q,vi FROM $t WHERE k=%s", $k), ARRAY_A);
        if ($row && (int) $row['q'] >= 3) {
            hgs_tm_propose($k, $g, $en, $row['vi'], $vi, $now);
            $wpdb->query($wpdb->prepare("UPDATE $t SET n=n+1 WHERE id=%d", $row['id']));
            return;
        }
        if (!$row) {
            $wpdb->query($wpdb->prepare("INSERT INTO $t (g,gn,k,kind,en,vi,who,gd,q,std,n,t,ok,dv) VALUES (%s,%s,%s,'z',%s,%s,'','',%d,%d,1,%s,0,%s)", $g, $gn, $k, $en, $vi, $q, $std, $now, $vh . ':' . $dev));
            return;
        }
        if ((int) $row['ok'] === 1) {
            // 16/12/2026: a label everyone uses changes only as hgs_tm_gate allows (a q=1 one is upgraded as before); recorded
            $why = '';
            if ($fx && (int) $row['q'] <= 2 && hgs_tm_norm($vi) !== hgs_tm_norm($row['vi'])) {
                $why = (int) $row['q'] < 2 ? 'q1' : hgs_tm_gate($k, $vi, $dev, $dv0, $now);
                if ($why === '') $fx = 0; else $why = 'label-' . $why;
            }
            $wpdb->query($wpdb->prepare("UPDATE $t SET n=n+1, vi=IF(%d=1 AND q<=2,%s,vi) WHERE id=%d", $fx, $vi, $row['id']));
            if ($why !== '') hgs_tm_hist_add($k, $g, $en, $row['vi'], $vi, $dev, $why, $now);
            return;
        }
        $votes = array();
        foreach (array_filter(explode(';', (string) $row['dv'])) as $part) { $p = explode(':', $part, 2); if (count($p) === 2) $votes[$p[0]] = array_filter(explode(',', $p[1])); }
        foreach ($votes as $h => $ds) $votes[$h] = array_values(array_diff($ds, array($dev)));
        if (!isset($votes[$vh])) $votes[$vh] = array();
        $votes[$vh][] = $dev;
        $votes = array_filter($votes);
        if (count($votes[$vh]) >= 2) {
            $wpdb->query($wpdb->prepare("DELETE FROM $t WHERE id=%d", $row['id']));
            $wpdb->query($wpdb->prepare("INSERT INTO $t (g,gn,k,kind,en,vi,who,gd,q,std,n,t,ok,dv) VALUES (%s,%s,%s,'z',%s,%s,'','',%d,%d,2,%s,1,'')", $g, $gn, $k, $en, $vi, $q, $std, $now));
            // the same label shared in 3 games or more ("Continue", "Back", "Options"): into the labels of every game
            if (strpos($g, 'zz ') !== 0) {
                $ng = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(DISTINCT g) FROM $t WHERE kind='z' AND ok=1 AND en=%s AND g NOT LIKE 'zz %%'", $en));
                if ($ng >= 3) {
                    $cv = $wpdb->get_var($wpdb->prepare("SELECT vi FROM $t WHERE kind='z' AND ok=1 AND en=%s AND g NOT LIKE 'zz %%' GROUP BY vi ORDER BY COUNT(*) DESC LIMIT 1", $en));
                    $gk = sha1('zz nhan chung|z|' . hgs_tm_norm($en));
                    if ($cv) $wpdb->query($wpdb->prepare("INSERT IGNORE INTO $t (g,gn,k,kind,en,vi,who,gd,q,std,n,t,ok,dv) VALUES ('zz nhan chung','Nhan chung',%s,'z',%s,%s,'','',2,0,%d,%s,1,'')", $gk, $en, $cv, $ng, $now));
                }
            }
            return;
        }
        $s = array(); foreach ($votes as $h => $ds) $s[] = $h . ':' . implode(',', array_slice($ds, -6));
        $wpdb->query($wpdb->prepare("UPDATE $t SET n=n+1, dv=%s WHERE id=%d", substr(implode(';', $s), 0, 250), $row['id']));
    }
    function hgs_tm_add($req) {
        global $wpdb;
        $t  = hgs_tm_table();
        $gn = hgs_tm_clean($req->get_param('game'), 120);
        $g  = hgs_tm_game($gn);
        $items = $req->get_param('items');
        if (strlen($g) < 2 || !is_array($items)) return new WP_Error('bad', 'bad request', array('status' => 400));
        $items = array_slice($items, 0, 25);
        $ip = isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : '';
        $rk = 'hgs_tm_rl_' . md5($ip);
        $used = (int) get_transient($rk);
        if ($used > 600) return new WP_Error('busy', 'too many', array('status' => 429));
        $now = current_time('mysql', 1);
        $ok = 0;
        $dv0 = (string) $req->get_param('dev');
        $dev = substr(md5($dv0 !== '' ? $dv0 : $ip), 0, 8);
        // 19/12/2026: the shop's locked lines are kept only on Cloudflare (kho-dich-chung-d1.php). A line not in this table may be
        // one of them: it then becomes a proposal, as a locked line here does.
        $d1l = array();
        if (function_exists('hgs_tm_d1_locked')) {
            $cand = array();
            foreach ($items as $i => $it) {
                if (!is_array($it) || (isset($it['kind']) && $it['kind'] === 'z')) continue;
                $en0 = hgs_tm_clean(isset($it['en']) ? $it['en'] : '', 500); $nm0 = hgs_tm_norm($en0);
                if (mb_strlen($nm0) < 2) continue;
                $cand[sha1($g . '|s|' . $nm0)] = array('i' => $i, 'kind' => 's', 'en' => $en0);
            }
            if ($cand) {
                $in = implode(',', array_fill(0, count($cand), '%s'));
                foreach ((array) $wpdb->get_col($wpdb->prepare("SELECT k FROM $t WHERE k IN ($in)", array_keys($cand))) as $hk0) unset($cand[$hk0]);
            }
            if ($cand) { $vals = array_values($cand); foreach (hgs_tm_d1_locked($g, $vals) as $j => $v0) $d1l[$vals[$j]['i']] = $v0; }
        }
        foreach ($items as $idx => $it) {
            if (!is_array($it)) continue;
            $en = hgs_tm_clean(isset($it['en']) ? $it['en'] : '', 500);
            $vi = hgs_tm_clean(isset($it['vi']) ? $it['vi'] : '', 800);
            $nm = hgs_tm_norm($en);
            if (mb_strlen($nm) < 2 || $vi === '') continue;
            $kind = (isset($it['kind']) && $it['kind'] === 'z') ? 'z' : 's';
            $who  = hgs_tm_clean(isset($it['who']) ? $it['who'] : '', 60);
            $gd   = (isset($it['gd']) && in_array($it['gd'], array('male', 'female'), true)) ? $it['gd'] : '';
            $q    = (isset($it['q']) && (int) $it['q'] === 2) ? 2 : 1;
            $fx   = ($q === 2 && !empty($it['fx'])) ? 1 : 0;   // a stored line checked and fixed by AI: replaces a line of the same level (not an imported one)
            // std: translated with the GAME's own settings (its style, its character notes, its rules), not with one
            // player's personal ones. A player who uses the game's settings shows such a line as it is, with no AI.
            $std  = ($q === 2 && !empty($it['std'])) ? 1 : 0;
            $k    = sha1($g . '|' . $kind . '|' . $nm);
            if ($kind === 'z' && $q === 2 && strpos($en, "\n") === false && count(preg_split('/\s+/u', trim($en))) <= 6 && !preg_match('/[.!?…]["”’)]*$/u', $en)) {
                hgs_tm_label($t, $g, $gn, $k, $en, $vi, $q, $std, $now, $fx, $dev, $dv0); $ok++; continue;
            }
            $lk = $wpdb->get_row($wpdb->prepare("SELECT id,q,vi FROM $t WHERE k=%s", $k), ARRAY_A);
            if (!$lk && $kind === 's' && isset($d1l[$idx])) { hgs_tm_propose($k, $g, $en, $d1l[$idx], $vi, $now); $ok++; continue; }
            if ($lk && (int) $lk['q'] >= 3) {
                hgs_tm_propose($k, $g, $en, $lk['vi'], $vi, $now);
                $wpdb->query($wpdb->prepare("UPDATE $t SET n=n+1 WHERE id=%d", $lk['id']));
                $ok++; continue;
            }
            // 16/12/2026: another Vietnamese for a line already in the store only as hgs_tm_gate allows; q1 -> q2 as before.
            // Not allowed (yet): the line is counted (n+1) exactly as when nothing is replaced.
            $why = '';
            if ($lk && hgs_tm_norm($vi) !== hgs_tm_norm($lk['vi']) && ($q > (int) $lk['q'] || ($fx && (int) $lk['q'] <= 2))) {
                $why = $q > (int) $lk['q'] ? 'q1q2' : hgs_tm_gate($k, $vi, $dev, $dv0, $now);
                if ($why === '') $fx = 0;
            }
            $wpdb->query($wpdb->prepare(
                "INSERT INTO $t (g,gn,k,kind,en,vi,who,gd,q,std,n,t) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%d,%d,1,%s)
                 ON DUPLICATE KEY UPDATE n=n+1, std=IF(VALUES(q)>q OR (%d=1 AND q<=2),VALUES(std),std), vi=IF(VALUES(q)>q OR (%d=1 AND q<=2),VALUES(vi),vi), who=IF(VALUES(q)>q,VALUES(who),who), gd=IF(VALUES(q)>q AND VALUES(gd)<>'',VALUES(gd),gd), q=GREATEST(q,VALUES(q))",
                $g, $gn, $k, $kind, $en, $vi, $who, $gd, $q, $std, $now, $fx, $fx));
            if ($why !== '') hgs_tm_hist_add($k, $g, $en, $lk['vi'], $vi, $dev, $why, $now);
            $ok++;
        }
        set_transient($rk, $used + max(1, $ok), 600);
        return array('ok' => true, 'saved' => $ok);
    }
    function hgs_tm_pack($req) {
        global $wpdb;
        $t = hgs_tm_table();
        $g = hgs_tm_game($req->get_param('game'));
        if (strlen($g) < 2) return array('lines' => array(), 'last' => 0, 'more' => false, 'total' => 0);
        $since = max(0, (int) $req->get_param('since'));
        $rows = $wpdb->get_results($wpdb->prepare("SELECT id,kind,en,vi,who,gd,std,q FROM $t WHERE g=%s AND id>%d AND ok=1 ORDER BY id LIMIT 10000", $g, $since), ARRAY_N);
        $last = $since; $lines = array();
        foreach ((array) $rows as $r) { $last = (int) $r[0]; $lines[] = array($r[1], $r[2], $r[3], $r[4], $r[5], (int) $r[6], (int) $r[7] >= 3 ? 1 : 0); }   // 7th: locked by the shop (06/12/2026)
        $out = array('lines' => $lines, 'last' => $last, 'more' => count($lines) === 10000);
        if ($since === 0) $out['total'] = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM $t WHERE g=%s AND ok=1", $g));
        return $out;
    }
    function hgs_tm_games() {
        global $wpdb;
        $c = get_transient('hgs_tm_games2');
        if ($c !== false) return $c;
        $t = hgs_tm_table();
        $rows = $wpdb->get_results("SELECT g, MAX(gn) AS gn, COUNT(*) AS n FROM $t WHERE kind='s' AND g NOT LIKE 'zz %' GROUP BY g", ARRAY_A);
        $m = array();
        foreach ((array) $rows as $r) $m[$r['g']] = array('g' => $r['g'], 'name' => $r['gn'], 'n' => (int) $r['n']);
        // 19/12/2026: + the shop's locked lines, kept only on Cloudflare (kho-dich-chung-d1.php)
        if (function_exists('hgs_tm_gc_map')) foreach (hgs_tm_gc_map() as $g0 => $x) {
            if (strpos($g0, 'zz ') === 0) continue;
            if (!isset($m[$g0])) $m[$g0] = array('g' => $g0, 'name' => $x['gn'], 'n' => 0);
            $m[$g0]['n'] += $x['s']; if ($x['gn'] !== '') $m[$g0]['name'] = $x['gn'];
        }
        usort($m, function ($a, $b) { return $b['n'] - $a['n']; });
        $out = array_slice(array_values($m), 0, 60);
        set_transient('hgs_tm_games2', $out, 600);
        return $out;
    }
}
add_action('rest_api_init', function () {
    register_rest_route('hgs-sub/v1', '/tm/add', array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => 'hgs_tm_add'));
    register_rest_route('hgs-sub/v1', '/tm/pack', array('methods' => 'GET', 'permission_callback' => '__return_true', 'callback' => 'hgs_tm_pack'));
    register_rest_route('hgs-sub/v1', '/tm/games', array('methods' => 'GET', 'permission_callback' => '__return_true', 'callback' => 'hgs_tm_games'));
});

// Hong Sub: cau nay cua game nao (may dang chon nham game, 06/12/2026). Chi tra ten game, khong tra cau dich.
if (!function_exists('hgs_tm_which')) {
    function hgs_tm_which($req) {
        global $wpdb; $t = hgs_tm_table();
        $ls = $req->get_param('lines'); if (!is_array($ls)) return array('games' => array());
        $ip = isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : '';
        $rk = 'hgs_tm_wh_' . md5($ip); $used = (int) get_transient($rk);
        if ($used > 60) return array('games' => array());
        set_transient($rk, $used + 1, HOUR_IN_SECONDS);
        $games = hgs_tm_games(); $keys = array(); $names = array();
        foreach ((array) $games as $gm) $names[$gm['g']] = $gm['name'];
        foreach (array_slice($ls, 0, 6) as $en) {
            $nm = hgs_tm_norm(hgs_tm_clean(is_string($en) ? $en : '', 500)); if (mb_strlen($nm) < 12) continue;
            foreach ((array) $games as $gm) $keys[sha1($gm['g'] . '|s|' . $nm)] = $gm['g'];
        }
        if (!$keys) return array('games' => array());
        $in = implode(',', array_fill(0, count($keys), '%s'));
        $rows = $wpdb->get_results($wpdb->prepare("SELECT k,q FROM $t WHERE ok=1 AND k IN ($in)", array_keys($keys)), ARRAY_N);
        $hit = array(); $lk = array();
        foreach ((array) $rows as $r) { $g = $keys[$r[0]]; $hit[$g] = isset($hit[$g]) ? $hit[$g] + 1 : 1; $lk[$g] = (isset($lk[$g]) ? $lk[$g] : 0) + ((int) $r[1] >= 3 ? 1 : 0); }
        $out = array();
        foreach ($hit as $g => $n) $out[] = array('g' => $g, 'name' => $names[$g], 'hits' => $n, 'lk' => $lk[$g]);
        // lines the shop locked in a game count first: a line some player translated with the wrong game chosen also sits in that game
        usort($out, function ($a, $b) { return ($b['lk'] - $a['lk']) ?: ($b['hits'] - $a['hits']); });
        return array('games' => $out);
    }
}
add_action('rest_api_init', function () {
    register_rest_route('hgs-sub/v1', '/tm/which', array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => 'hgs_tm_which'));
});

// Hong Sub: xoa kho cu cua mot game, chi giu cau shop da nap (q>=3); all=1 xoa ca kho. Sao luu vao bang hgs_tm_bak truoc.
// Chi quan tri vien. 08/12/2026 (chu shop: kho GTA VI chi giu ban dich cua shop)
if (!function_exists('hgs_tm_purge')) {
    function hgs_tm_purge($req) {
        global $wpdb; $t = hgs_tm_table(); $b = $wpdb->prefix . 'hgs_tm_bak';
        $g = hgs_tm_game((string) $req->get_param('game')); $all = (string) $req->get_param('all') === '1';
        if (strlen($g) < 2) return new WP_Error('bad', 'thieu ten game', array('status' => 400));
        $wpdb->query("CREATE TABLE IF NOT EXISTS $b LIKE $t");
        $cond = $all ? '' : ' AND q<3';
        $bk = $wpdb->query($wpdb->prepare("INSERT IGNORE INTO $b SELECT * FROM $t WHERE g=%s" . $cond, $g));
        if ($bk === false) return new WP_Error('bak', 'chua sao luu duoc, khong xoa', array('status' => 500));
        $n = $wpdb->query($wpdb->prepare("DELETE FROM $t WHERE g=%s" . $cond, $g));
        // 19/12/2026: all=1 also empties the game's locked lines on Cloudflare (kho-dich-chung-d1.php)
        if ($all && function_exists('hgs_d1')) { $d1 = hgs_d1('purge', array('g' => $g), 40); if (!is_wp_error($d1)) { $n += (int) $d1['deleted']; $wpdb->query($wpdb->prepare("UPDATE " . hgs_tm_gc_table() . " SET s=0 WHERE g=%s", $g)); } }
        delete_transient('hgs_tm_games2');
        return array('ok' => true, 'game' => $g, 'backed_up' => (int) $bk, 'deleted' => (int) $n,
                     'left' => (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM $t WHERE g=%s", $g)));
    }
}
add_action('rest_api_init', function () {
    register_rest_route('hgs-sub/v1', '/tm/purge', array('methods' => 'POST', 'callback' => 'hgs_tm_purge',
        'permission_callback' => function () { return current_user_can('manage_options'); }));
});

// Hong Sub: tra lai cac cau da xoa bang /tm/purge (lay tu bang hgs_tm_bak). Cau nao kho hien co roi thi giu cau hien co.
// Chi quan tri vien. 08/12/2026 (chu shop yeu cau lay lai kho cu GTA VI)
if (!function_exists('hgs_tm_restore')) {
    function hgs_tm_restore($req) {
        global $wpdb; $t = hgs_tm_table(); $b = $wpdb->prefix . 'hgs_tm_bak';
        $g = hgs_tm_game((string) $req->get_param('game'));
        if (strlen($g) < 2) return new WP_Error('bad', 'thieu ten game', array('status' => 400));
        if (!$wpdb->get_var($wpdb->prepare("SHOW TABLES LIKE %s", $b))) return new WP_Error('nobak', 'khong co ban sao luu', array('status' => 404));
        $in = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM $b WHERE g=%s", $g));
        $n = $wpdb->query($wpdb->prepare("INSERT IGNORE INTO $t SELECT * FROM $b WHERE g=%s", $g));
        delete_transient('hgs_tm_games2');
        return array('ok' => true, 'game' => $g, 'in_backup' => $in, 'restored' => (int) $n,
                     'now' => (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM $t WHERE g=%s", $g)));
    }
}
add_action('rest_api_init', function () {
    register_rest_route('hgs-sub/v1', '/tm/restore', array('methods' => 'POST', 'callback' => 'hgs_tm_restore',
        'permission_callback' => function () { return current_user_can('manage_options'); }));
});

// Hong Sub: nap ban dich co san (vd ban Viet hoa cua mot game) vao kho dich chung. Chi quan tri vien.
if (!function_exists('hgs_tm_import')) {
    function hgs_tm_markall($req) {
    global $wpdb; $t = hgs_tm_table();
    $g   = hgs_tm_game((string) $req->get_param('game'));
    $std = $req->get_param('std') === '0' ? 0 : 1;
    if ($g === '') return new WP_Error('bad', 'thieu ten game', array('status' => 400));
    $n = $wpdb->query($wpdb->prepare("UPDATE $t SET std=%d WHERE g=%s AND kind='s' AND q<=2 AND std<>%d", $std, $g, $std));
    return array('ok' => true, 'game' => $g, 'std' => $std, 'updated' => (int) $n,
                 'now' => (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM $t WHERE g=%s AND kind='s' AND std=1", $g)));
}
function hgs_tm_import($req) {
        global $wpdb;
        $t  = hgs_tm_table();
        $gn = hgs_tm_clean($req->get_param('game'), 120);
        $g  = hgs_tm_game($gn);
        $items = $req->get_param('items');
        if (strlen($g) < 2 || !is_array($items)) return new WP_Error('bad', 'bad request', array('status' => 400));
        $now = current_time('mysql', 1);
        $ok = 0;
        foreach (array_slice($items, 0, 1000) as $it) {
            if (!is_array($it)) continue;
            $en = hgs_tm_clean(isset($it['en']) ? $it['en'] : '', 500);
            $vi = hgs_tm_clean(isset($it['vi']) ? $it['vi'] : '', 800);
            $nm = hgs_tm_norm($en);
            if (mb_strlen($nm) < 2 || $vi === '') continue;
            $kind = (isset($it['kind']) && $it['kind'] === 'z') ? 'z' : 's';
            $k = sha1($g . '|' . $kind . '|' . $nm);
            $wpdb->query($wpdb->prepare(
                "INSERT INTO $t (g,gn,k,kind,en,vi,who,gd,q,std,n,t,ok,dv) VALUES (%s,%s,%s,%s,%s,%s,'','',3,1,1,%s,1,'')
                 ON DUPLICATE KEY UPDATE en=VALUES(en), vi=VALUES(vi), q=3, std=1, ok=1, dv='', n=n+1",
                $g, $gn, $k, $kind, $en, $vi, $now));
            $ok++;
        }
        delete_transient('hgs_tm_games2');
        return array('ok' => true, 'saved' => $ok);
    }
}
add_action('rest_api_init', function () {
    register_rest_route('hgs-sub/v1', '/tm/import', array('methods' => 'POST', 'callback' => 'hgs_tm_import',
        'permission_callback' => function () { return current_user_can('manage_options'); }));

    // Danh dau ca kho cua mot game la "dich theo cai dat goc cua game" (std=1), sau khi cong cu "Dich lai toan bo"
    // da duyet het cau thoai cua game do theo luat hien tai. Chi cau thoai (kind='s'), khong dung toi chu tren man
    // hinh (kind='z') va khong dung toi cau nhap san (q=3). Chi quan tri vien chay duoc. Bo dau: std=0.
    register_rest_route('hgs-sub/v1', '/tm/markall', array('methods' => 'POST', 'callback' => 'hgs_tm_markall',
        'permission_callback' => function () { return current_user_can('manage_options'); }));
});

// Hong Sub: duyet cau de xuat cho cac cau da khoa trong kho dich chung (Cong cu > Kho dich - duyet cau). 06/12/2026
// Cau do chu shop nap vao (q=3) khong bi ai thay. Ban dich khac cua may nguoi choi/AI chi nam o day cho toi khi duyet.
add_action('admin_menu', function () {
    add_management_page('Kho dịch – duyệt câu', 'Kho dịch – duyệt câu', 'manage_options', 'hgs-tm-prop', 'hgs_tm_prop_page');
});
add_action('admin_post_hgs_tm_prop', function () {
    if (!current_user_can('manage_options')) wp_die('no');
    check_admin_referer('hgs_tm_prop');
    global $wpdb; hgs_tm_table();
    $t = $wpdb->prefix . 'hgs_tm'; $p = $wpdb->prefix . 'hgs_tm_prop';
    $id = (int) (isset($_POST['id']) ? $_POST['id'] : 0); $act = isset($_POST['act']) ? $_POST['act'] : '';
    $row = $wpdb->get_row($wpdb->prepare("SELECT * FROM $p WHERE id=%d", $id), ARRAY_A);
    if ($row && $act === 'ok') {
        $vi = isset($_POST['vi']) ? hgs_tm_clean(wp_unslash($_POST['vi']), 800) : $row['vi_new'];
        if ($vi !== '') $wpdb->query($wpdb->prepare("UPDATE $t SET vi=%s, std=1 WHERE k=%s", $vi, $row['k']));
        $wpdb->query($wpdb->prepare("DELETE FROM $p WHERE k=%s", $row['k']));
    } elseif ($row && $act === 'no') {
        $wpdb->query($wpdb->prepare("DELETE FROM $p WHERE id=%d", $id));
    }
    wp_safe_redirect(admin_url('tools.php?page=hgs-tm-prop')); exit;
});
if (!function_exists('hgs_tm_prop_page')) {
function hgs_tm_prop_page() {
    if (!current_user_can('manage_options')) return;
    global $wpdb; hgs_tm_table();
    $p = $wpdb->prefix . 'hgs_tm_prop';
    $rows = $wpdb->get_results("SELECT * FROM $p ORDER BY n DESC, id DESC LIMIT 200", ARRAY_A);
    $all = (int) $wpdb->get_var("SELECT COUNT(*) FROM $p");
    echo '<div class="wrap"><h1>Kho dịch chung – câu đề xuất chờ duyệt</h1>';
    echo '<p>Các câu shop đã nạp vào kho được khóa: máy người chơi và AI không thay được. Khi có bản dịch khác cho một câu đã khóa, bản đó nằm ở đây chờ bạn duyệt. Đang có <b>' . $all . '</b> đề xuất (hiện 200 đề xuất được gửi nhiều nhất).</p>';
    if (!$rows) { echo '<p><i>Chưa có đề xuất nào.</i></p></div>'; return; }
    echo '<table class="widefat striped"><thead><tr><th>Game</th><th>Tiếng Anh</th><th>Đang dùng (đã khóa)</th><th>Đề xuất (sửa được trước khi duyệt)</th><th>Lần</th><th></th></tr></thead><tbody>';
    foreach ($rows as $r) {
        $f = '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '">' . wp_nonce_field('hgs_tm_prop', '_wpnonce', true, false)
           . '<input type="hidden" name="action" value="hgs_tm_prop"><input type="hidden" name="id" value="' . (int) $r['id'] . '">';
        echo '<tr><td>' . esc_html($r['g']) . '</td><td>' . esc_html($r['en']) . '</td><td>' . esc_html($r['vi_old']) . '</td><td>' . $f
           . '<textarea name="vi" rows="2" style="width:100%">' . esc_textarea($r['vi_new']) . '</textarea></td><td>' . (int) $r['n'] . '</td><td style="white-space:nowrap">'
           . '<button class="button button-primary" name="act" value="ok">Duyệt</button> <button class="button" name="act" value="no">Bỏ</button></form></td></tr>';
    }
    echo '</tbody></table></div>';
}
}

// Hong Sub: cau bi thay trong kho dich chung (Hong Sub VIP > Cau bi thay). 16/12/2026, shop owner: "ok sua di".
// Each time the Vietnamese of a line already in the store was replaced (VIP device, 3 devices on 3 networks, q1 -> q2,
// screen labels), the old one is kept in hgs_tm_hist; "Khoi phuc" puts it back (and is recorded too). Only admins.
add_action('admin_menu', function () {
    add_submenu_page('hgs-vip', 'Câu bị thay', 'Câu bị thay', 'manage_options', 'hgs-tm-hist', 'hgs_tm_hist_page');
}, 21);
add_action('admin_post_hgs_tm_hist', function () {
    if (!current_user_can('manage_options')) wp_die('no');
    check_admin_referer('hgs_tm_hist');
    global $wpdb; $t = hgs_tm_table(); $hh = $wpdb->prefix . 'hgs_tm_hist';
    $id = (int) (isset($_POST['id']) ? $_POST['id'] : 0);
    $h = $wpdb->get_row($wpdb->prepare("SELECT * FROM $hh WHERE id=%d", $id), ARRAY_A);
    $cur = $h ? $wpdb->get_row($wpdb->prepare("SELECT id,q,vi FROM $t WHERE k=%s", $h['k']), ARRAY_A) : null;
    if (!$h) $msg = 'Không tìm thấy lần thay này.';
    elseif (!$cur) $msg = 'Câu này không còn trong kho.';
    elseif ((int) $cur['q'] >= 3) $msg = 'Câu này shop đã khóa, không khôi phục bản cũ.';
    elseif ($cur['vi'] === $h['vi_old']) $msg = 'Câu đang dùng đúng bản cũ rồi.';
    else {
        $wpdb->query($wpdb->prepare("UPDATE $t SET vi=%s WHERE id=%d", $h['vi_old'], $cur['id']));
        hgs_tm_hist_add($h['k'], $h['g'], $h['en'], $cur['vi'], $h['vi_old'], 'shop', 'restore', current_time('mysql', 1), '');
        $msg = 'Đã khôi phục câu cũ.';
    }
    wp_safe_redirect(add_query_arg(array('page' => 'hgs-tm-hist', 'msg' => rawurlencode($msg)), admin_url('admin.php'))); exit;
});
if (!function_exists('hgs_tm_hist_page')) {
function hgs_tm_hist_page() {
    if (!current_user_can('manage_options')) return;
    global $wpdb; hgs_tm_table();
    $hh = $wpdb->prefix . 'hgs_tm_hist';
    $rows = (array) $wpdb->get_results("SELECT * FROM $hh ORDER BY id DESC LIMIT 200", ARRAY_A);
    $how = array('vip' => 'Máy VIP sửa', 'votes' => '3 máy, 3 mạng cùng sửa', 'q1q2' => 'Câu máy dịch, AI dịch lại',
        'label-vip' => 'Chữ trên màn hình: máy VIP sửa', 'label-votes' => 'Chữ trên màn hình: 3 máy, 3 mạng cùng sửa', 'label-q1' => 'Chữ trên màn hình: câu máy dịch, AI dịch lại',
        'restore' => 'Shop khôi phục');
    echo '<div class="wrap"><h1>Kho dịch chung – câu bị thay</h1>';
    if (!empty($_GET['msg'])) echo '<div class="notice notice-info"><p>' . esc_html(wp_unslash(rawurldecode($_GET['msg']))) . '</p></div>';
    echo '<p>Câu đã có trong kho chỉ bị thay khi máy gửi là máy VIP, khi 3 máy ở 3 mạng khác nhau cùng gửi một bản sửa trong 7 ngày, hoặc khi câu máy dịch được AI dịch lại. Mỗi lần thay, bản cũ được giữ ở đây; bấm <b>Khôi phục</b> để đưa bản cũ trở lại. Hiện 200 lần thay gần nhất.</p>';
    if (!$rows) { echo '<p><i>Chưa có câu nào bị thay.</i></p></div>'; return; }
    echo '<table class="widefat striped"><thead><tr><th>Lúc</th><th>Game</th><th>Tiếng Anh</th><th>Câu cũ</th><th>Câu mới</th><th>Cách thay</th><th>Máy / mạng</th><th></th></tr></thead><tbody>';
    foreach ($rows as $r) {
        echo '<tr><td>' . esc_html(wp_date('H:i d/m/Y', strtotime($r['t'] . ' UTC'), new DateTimeZone('Asia/Ho_Chi_Minh'))) . '</td><td>' . esc_html($r['g']) . '</td><td>' . esc_html($r['en']) . '</td><td>' . esc_html($r['vi_old']) . '</td><td>' . esc_html($r['vi_new'])
           . '</td><td>' . esc_html(isset($how[$r['why']]) ? $how[$r['why']] : $r['why']) . '</td><td><code>' . esc_html($r['who']) . '</code><br>' . esc_html($r['net']) . '</td><td>'
           . '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '">' . wp_nonce_field('hgs_tm_hist', '_wpnonce', true, false)
           . '<input type="hidden" name="action" value="hgs_tm_hist"><input type="hidden" name="id" value="' . (int) $r['id'] . '"><button class="button">Khôi phục</button></form></td></tr>';
    }
    echo '</tbody></table></div>';
}
}

// Hong Sub: duong dan ngan de go tren TV (Downloader tren Android TV, trinh duyet TV)
add_action('template_redirect', function () {
    $p = trim(strtolower(parse_url(isset($_SERVER['REQUEST_URI']) ? $_SERVER['REQUEST_URI'] : '', PHP_URL_PATH)), '/');
    $rel = 'https://github.com/nvhnhi96-ui/hong-sub-tv/releases/latest/download/';
    $go = array(
        'tv'      => $rel . 'hong-sub-tv.apk',
        'tvapp'   => $rel . 'hong-sub-tv.apk',
        'samsung' => $rel . 'hong-sub-samsung.wgt',
        'tvweb'   => home_url('/lg'),
    );
    if (isset($go[$p])) { wp_redirect($go[$p], 302); exit; }
}, 0);
