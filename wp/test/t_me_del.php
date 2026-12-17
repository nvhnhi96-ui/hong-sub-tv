<?php
// 17/12/2026 (shop: "đợi làm nút đi"): /me/del - the player deletes the profile in the app (App Store guideline 5.1.1(v)).

// Snippets "Chat game thu", "Nguoi choi 3" and "Nguoi choi 5" are not among the snippets under test: stand-ins for the
// two functions of theirs that /me/del uses, and for their tables.
if (!function_exists('hgs_chat_admin_call')) {
    function hgs_chat_admin_call($path, $body = null) {
        $GLOBALS['hgs_t_chat_calls'][] = array($path, $body);
        return isset($GLOBALS['hgs_t_chat_answer']) ? $GLOBALS['hgs_t_chat_answer'] : array('ok' => true);
    }
}
if (!function_exists('hgs_me3_dir')) {
    function hgs_me3_dir() { $u = wp_upload_dir(); return array(rtrim($u['basedir'], '/') . '/hgs-av', rtrim($u['baseurl'], '/') . '/hgs-av'); }
}
function hgs_t_del_setup() {
    global $wpdb; $p = $wpdb->prefix;
    $GLOBALS['hgs_t_chat_calls'] = array(); unset($GLOBALS['hgs_t_chat_answer']);
    hgs_t_me('d0000000000000000f0', '192.0.2.99');   // any call: the snippets make their tables
    foreach (array("ALTER TABLE {$p}hgs_me ADD COLUMN pic varchar(80) NOT NULL DEFAULT ''", "ALTER TABLE {$p}hgs_me ADD COLUMN pid varchar(12) NOT NULL DEFAULT ''") as $q) {
        $col = strpos($q, ' pic ') ? 'pic' : 'pid';
        if (!$wpdb->get_var("SHOW COLUMNS FROM {$p}hgs_me LIKE '$col'")) $wpdb->query($q);
    }
    $wpdb->query("CREATE TABLE IF NOT EXISTS {$p}hgs_me_rep (id bigint unsigned NOT NULL AUTO_INCREMENT, pid varchar(12) NOT NULL, pic varchar(80) NOT NULL DEFAULT '', dev varchar(40) NOT NULL, at datetime NOT NULL, status tinyint unsigned NOT NULL DEFAULT 0, PRIMARY KEY (id), UNIQUE KEY one (pid,pic,dev))");
    $wpdb->query("CREATE TABLE IF NOT EXISTS {$p}hgs_me_qp (dev varchar(40) NOT NULL, per varchar(12) NOT NULL, k varchar(10) NOT NULL, at datetime NOT NULL, PRIMARY KEY (dev,per,k))");
    $wpdb->query("CREATE TABLE IF NOT EXISTS {$p}hgs_me_gift (id bigint unsigned NOT NULL AUTO_INCREMENT, fdev varchar(40) NOT NULL, tdev varchar(40) NOT NULL, at datetime NOT NULL, amt int unsigned NOT NULL DEFAULT 0, PRIMARY KEY (id))");
}
function hgs_t_del_pid($dev) { return substr(md5($dev . '|' . wp_salt('auth')), 0, 10); }
function hgs_t_del_n($table, $where) { global $wpdb; return (int) $wpdb->get_var("SELECT COUNT(*) FROM {$wpdb->prefix}$table WHERE $where"); }
// one row in every table for this device, the way the snippets write them
function hgs_t_del_fill($dev, $code) {
    global $wpdb; $p = $wpdb->prefix; $now = gmdate('Y-m-d H:i:s'); $pid = hgs_t_del_pid($dev);
    hgs_t_me_ready($dev, 5000);
    $wpdb->query($wpdb->prepare("UPDATE {$p}hgs_me SET pid=%s WHERE dev=%s", $pid, $dev));
    $wpdb->query($wpdb->prepare("INSERT INTO {$p}hgs_me_log (dev,at,amt,why) VALUES (%s,%s,10,'Điểm danh')", $dev, $now));
    $wpdb->query($wpdb->prepare("INSERT INTO {$p}hgs_me_bad (dev,at,game,en,vi,fix,status) VALUES (%s,%s,'Game','Hello','Xin chao','Xin chào',0)", $dev, $now));
    $wpdb->query($wpdb->prepare("REPLACE INTO {$p}hgs_me_wk (dev,wk,mins) VALUES (%s,'2026-W51',90)", $dev));
    $wpdb->query($wpdb->prepare("REPLACE INTO {$p}hgs_me_gm (dev,game,mins) VALUES (%s,'Game',90)", $dev));
    $wpdb->query($wpdb->prepare("REPLACE INTO {$p}hgs_me_ref (dev,code) VALUES (%s,%s)", $dev, $code));
    $wpdb->query($wpdb->prepare("INSERT INTO {$p}hgs_me_vote (dev,rnd,gid,day,xu) VALUES (%s,1,'g1','2026-12-17',0)", $dev));
    $wpdb->query($wpdb->prepare("INSERT INTO {$p}hgs_me_sugg (dev,at,name,status) VALUES (%s,%s,'Một game',0)", $dev, $now));
    $wpdb->query($wpdb->prepare("INSERT INTO {$p}hgs_me_qp (dev,per,k,at) VALUES (%s,'d20261217','q1',%s)", $dev, $now));
    $wpdb->query($wpdb->prepare("INSERT INTO {$p}hgs_me_rep (pid,pic,dev,at) VALUES (%s,'x.jpg','d00000000000000aaaa',%s)", $pid, $now));   // somebody reported this player's picture
    return $pid;
}

hgs_test('me del: nothing is deleted without sure=1', function () {
    hgs_t_del_setup(); $a = 'd0000000000000000a1'; hgs_t_del_fill($a, 'AAAAAA');
    list($st, $d) = hgs_t_me($a, '198.51.100.40', '/del');
    hgs_eq(400, $st, 'refused'); hgs_eq('me_bad', $d['code'], 'code');
    list($st) = hgs_t_me($a, '198.51.100.40', '/del', array('sure' => 'yes'));
    hgs_eq(400, $st, 'sure must be 1');
    hgs_assert(hgs_t_me_row($a) !== null, 'profile still there'); hgs_eq(1, hgs_t_del_n('hgs_me_bad', "dev='$a'"), 'its rows still there');
    hgs_eq(array(), $GLOBALS['hgs_t_chat_calls'], 'chat server not called');
    list($st) = hgs_call('POST', '/hgs-sub/v1/me/del', array('sure' => 1), '198.51.100.40');
    hgs_eq(400, $st, 'no device code');
});

hgs_test('me del: the profile and everything filed under it go, other players stay', function () {
    global $wpdb; $p = $wpdb->prefix; $now = gmdate('Y-m-d H:i:s');
    hgs_t_del_setup(); $a = 'd0000000000000000a1'; $b = 'd0000000000000000b2';
    $pa = hgs_t_del_fill($a, 'AAAAAA'); $pb = hgs_t_del_fill($b, 'BBBBBB');
    // B was invited by A; A and B gave each other xu; A reported B's picture; A has an uploaded picture
    $wpdb->query($wpdb->prepare("UPDATE {$p}hgs_me_ref SET ref_by=%s, ref_at=%s WHERE dev=%s", $a, $now, $b));
    $wpdb->query($wpdb->prepare("INSERT INTO {$p}hgs_me_gift (fdev,tdev,at,amt) VALUES (%s,%s,%s,5),(%s,%s,%s,7)", $a, $b, $now, $b, $a, $now));
    $wpdb->query($wpdb->prepare("INSERT INTO {$p}hgs_me_gift (fdev,tdev,at,amt) VALUES (%s,'d00000000000000cccc',%s,3)", $b, $now));
    $wpdb->query($wpdb->prepare("INSERT INTO {$p}hgs_me_rep (pid,pic,dev,at) VALUES (%s,'y.jpg',%s,%s)", $pb, $a, $now));
    $dir = hgs_me3_dir(); if (!is_dir($dir[0])) mkdir($dir[0], 0777, true);
    $file = $pa . '-1.jpg'; file_put_contents($dir[0] . '/' . $file, 'x'); file_put_contents($dir[0] . '/keep-b.jpg', 'x');
    hgs_t_me_set($a, "pic = '$file'"); hgs_t_me_set($b, "pic = 'keep-b.jpg'");

    list($st, $d) = hgs_t_me($a, '198.51.100.40', '/del', array('sure' => 1));
    hgs_eq(200, $st, 'deleted (' . json_encode($d) . ')'); hgs_eq(true, $d['ok'], 'ok');
    hgs_eq(array(array('/admin/purge', array('pid' => $pa))), $GLOBALS['hgs_t_chat_calls'], 'chat server told to take this player out');
    hgs_assert(hgs_t_me_row($a) === null, 'profile row gone');
    foreach (array('hgs_me_log', 'hgs_me_bad', 'hgs_me_wk', 'hgs_me_gm', 'hgs_me_ref', 'hgs_me_vote', 'hgs_me_sugg', 'hgs_me_qp') as $t) {
        hgs_eq(0, hgs_t_del_n($t, "dev='$a'"), "$t: rows of the deleted player");
        hgs_assert(hgs_t_del_n($t, "dev='$b'") >= 1, "$t: rows of the other player stay");
    }
    hgs_eq(0, hgs_t_del_n('hgs_me_gift', "fdev='$a' OR tdev='$a'"), 'gifts given and received gone');
    hgs_eq(1, hgs_t_del_n('hgs_me_gift', "fdev='$b'"), "the other player's gift to a third player stays");
    hgs_eq(0, hgs_t_del_n('hgs_me_rep', "pid='$pa' OR dev='$a'"), 'picture reports about and by the player gone');
    hgs_eq(1, hgs_t_del_n('hgs_me_rep', "pid='$pb'"), "a third player's report about the other player stays");
    hgs_assert(!file_exists($dir[0] . '/' . $file), 'uploaded picture file deleted');
    hgs_assert(file_exists($dir[0] . '/keep-b.jpg'), "the other player's picture file stays");
    $rb = $wpdb->get_row($wpdb->prepare("SELECT * FROM {$p}hgs_me_ref WHERE dev=%s", $b));
    hgs_assert($rb !== null, 'the invited player keeps the invite row'); hgs_eq('', $rb->ref_by, 'without the name of who invited');
    hgs_eq(5000, (int) hgs_t_me_row($b)->xu, "the other player's xu untouched");
    @unlink($dir[0] . '/keep-b.jpg');
});

hgs_test('me del: chat server does not answer -> nothing is deleted', function () {
    hgs_t_del_setup(); $a = 'd0000000000000000a1'; hgs_t_del_fill($a, 'AAAAAA');
    $GLOBALS['hgs_t_chat_answer'] = array('ok' => false, 'error' => 'HTTP 500');
    list($st, $d) = hgs_t_me($a, '198.51.100.40', '/del', array('sure' => 1));
    hgs_eq(503, $st, 'try again later'); hgs_eq('me_busy', $d['code'], 'code');
    hgs_assert(hgs_t_me_row($a) !== null, 'profile still there');
    hgs_eq(1, hgs_t_del_n('hgs_me_log', "dev='$a' AND why='Điểm danh'"), 'history still there');
    hgs_eq(5000, (int) hgs_t_me_row($a)->xu, 'xu still there');
    unset($GLOBALS['hgs_t_chat_answer']);
    list($st) = hgs_t_me($a, '198.51.100.40', '/del', array('sure' => 1));
    hgs_eq(200, $st, 'works once the chat server is back'); hgs_assert(hgs_t_me_row($a) === null, 'gone');
});

hgs_test('me del: a device without a profile gets ok; opening the profile again makes a new, empty one', function () {
    hgs_t_del_setup(); $a = 'd0000000000000000a1';
    list($st, $d) = hgs_t_me($a, '198.51.100.40', '/del', array('sure' => 1));
    hgs_eq(200, $st, 'ok without a profile'); hgs_assert(hgs_t_me_row($a) === null, 'and none was made');
    hgs_eq(hgs_t_del_pid($a), $GLOBALS['hgs_t_chat_calls'][0][1]['pid'], 'chat told with the code this device would have');
    hgs_t_del_fill($a, 'AAAAAA');
    hgs_t_me($a, '198.51.100.40', '/del', array('sure' => 1));
    list($st, $d) = hgs_t_me($a, '198.51.100.40');
    hgs_eq(200, $st, 'a new profile opens'); hgs_eq(0, (int) hgs_t_me_row($a)->xu, 'with no xu');
    hgs_eq(0, hgs_t_del_n('hgs_me_log', "dev='$a' AND why='Điểm danh'"), 'and no old history');
});

hgs_test('me del: an exchanged coupon keeps working, without the player on it', function () {
    global $wpdb;
    hgs_t_del_setup(); $a = 'd0000000000000000e1'; hgs_t_me_ready($a, 1000);
    list($st, $d, $c) = hgs_t_coupon($a, array('email' => 'khach@example.com'));
    hgs_eq(200, $st, 'coupon exchanged (' . json_encode($d) . ')');
    hgs_assert(strpos((string) $c->get_description(), $a) !== false, 'before: the coupon note names the device');
    list($st) = hgs_t_me($a, '198.51.100.40', '/del', array('sure' => 1));
    hgs_eq(200, $st, 'deleted');
    $c2 = new WC_Coupon($d['coupon']);
    hgs_assert($c2->id > 0, 'the coupon still exists at the shop');
    hgs_assert(strpos((string) $c2->get_description(), $a) === false, 'the note no longer names the device');
    hgs_eq(20000, $c2->get_amount(), 'same value');
    hgs_eq(0, hgs_t_del_n('hgs_me_cp', "dev='$a'"), "the app's record of it is gone");
});
