<?php
// Fix 5 (16/12/2026): Hóng Xu farming - profiles per network, exchange only for real use, play minutes, invites.

function hgs_t_me($dev, $ip = '198.51.100.40', $path = '', $data = array()) {
    return hgs_call('POST', '/hgs-sub/v1/me' . $path, array_merge(array('dev' => $dev, 'p' => 'win'), $data), $ip);
}
function hgs_t_me_row($dev) { global $wpdb; return $wpdb->get_row($wpdb->prepare("SELECT * FROM {$wpdb->prefix}hgs_me WHERE dev=%s", $dev)); }
function hgs_t_me_set($dev, $sql) { global $wpdb; $wpdb->query($wpdb->prepare("UPDATE {$wpdb->prefix}hgs_me SET $sql WHERE dev=%s", $dev)); }
// the server's own record (snippet "dem khach", /ping): this device translated on $n different days, the last one today
function hgs_t_used_days($dev, $n, $tr = 1) {
    global $wpdb;
    $t = hgs_use_table();
    for ($i = 0; $i < $n; $i++) {
        $ts = time() - $i * DAY_IN_SECONDS;
        $wpdb->query($wpdb->prepare("REPLACE INTO $t (day,d,p,v,vip,o,tr,st,seen) VALUES (%s,%s,'win','1',0,1,%d,'',%s)",
            hgs_vn_day($ts), $dev, $tr, (new DateTime('@' . ($ts - 6 * HOUR_IN_SECONDS)))->setTimezone(new DateTimeZone('Asia/Ho_Chi_Minh'))->format('Y-m-d H:i:s')));
    }
}
function hgs_t_me_ready($dev, $xu = 5000) {
    hgs_t_me($dev);
    hgs_t_me_set($dev, "created = UTC_TIMESTAMP() - INTERVAL 10 DAY, xu = $xu");
    hgs_t_used_days($dev, 3);
}

hgs_test('me: one network makes at most 3 new profiles a day', function () {
    foreach (array(1, 2, 3) as $i) { list($st) = hgs_t_me('d00000000000000000' . $i, '198.51.100.40'); hgs_eq(200, $st, "profile $i"); }
    list($st, $d) = hgs_t_me('d000000000000000004', '198.51.100.40');
    hgs_eq(429, $st, '4th profile refused'); hgs_eq('me_busy', $d['code'], 'code');
    list($st) = hgs_t_me('d000000000000000001', '198.51.100.40'); hgs_eq(200, $st, 'an existing profile still opens');
    list($st) = hgs_t_me('d000000000000000005', '192.0.2.40'); hgs_eq(200, $st, 'another network still can');
}, 'hong-sub-nguoi-choi.php');

hgs_test('me: xu to VIP days refused for a profile younger than 7 days', function () {
    $dev = 'd0000000000000000a1';
    hgs_t_me_ready($dev, 1000); hgs_t_me_set($dev, 'created = UTC_TIMESTAMP() - INTERVAL 6 DAY');
    list($st, $d) = hgs_t_me($dev, '198.51.100.40', '/redeem', array('opt' => 'd1'));
    hgs_eq(409, $st, 'refused'); hgs_assert(strpos($d['message'], '7 ngày') !== false, 'says why: ' . $d['message']);
    hgs_eq('1000', hgs_t_me_row($dev)->xu, 'xu kept');
}, array('hong-sub-nguoi-choi.php', 'hong-sub-vip.php'));

hgs_test('me: xu to VIP days refused without server-seen use on 3 days', function () {
    global $wpdb;
    $dev = 'd0000000000000000a2';
    hgs_t_me($dev); hgs_t_me_set($dev, 'created = UTC_TIMESTAMP() - INTERVAL 30 DAY, xu = 1000');
    hgs_t_used_days($dev, 2);              // only 2 days with a translation
    hgs_t_used_days('d0000000000000000ff', 5);   // someone else's days do not count
    list($st, $d) = hgs_t_me($dev, '198.51.100.40', '/redeem', array('opt' => 'd1'));
    hgs_eq(409, $st, 'refused'); hgs_assert($d['message'] !== '' && strpos($d['message'], '3 ngày') !== false, 'says why: ' . $d['message']);
    hgs_eq('1000', hgs_t_me_row($dev)->xu, 'xu kept');
    // days the app was only opened (no translation) are not real use
    $wpdb->query("DELETE FROM {$wpdb->prefix}hgs_use"); hgs_t_used_days($dev, 5, 0);
    list($st) = hgs_t_me($dev, '198.51.100.40', '/redeem', array('opt' => 'd1')); hgs_eq(409, $st, 'opened-only days refused');
}, array('hong-sub-nguoi-choi.php', 'hong-sub-vip.php'));

hgs_test('me: xu to VIP days still work for a 7-day profile with real use', function () {
    $dev = 'd0000000000000000a3';
    hgs_t_me_ready($dev, 1000);
    list($st, $d) = hgs_t_me($dev, '198.51.100.40', '/redeem', array('opt' => 'd1'));
    hgs_eq(200, $st, 'ok'); hgs_assert(preg_match('/^HSV-/', $d['code']) === 1, 'VIP code given'); hgs_eq(1, $d['days'], 'days');
    hgs_eq('700', hgs_t_me_row($dev)->xu, '300 xu taken');
}, array('hong-sub-nguoi-choi.php', 'hong-sub-vip.php'));

hgs_test('me: play minutes credited per day are capped', function () {
    $dev = 'd0000000000000000b1';
    hgs_t_me($dev);
    $cap = defined('HGS_ME_PLAY_DAY') ? HGS_ME_PLAY_DAY : 480;
    hgs_assert($cap <= 480, 'daily cap at most 8 hours, is ' . $cap);
    hgs_t_me($dev, '198.51.100.40', '/play', array('min' => 360, 'games' => array('GTA VI' => 360)));
    hgs_t_me($dev, '198.51.100.40', '/play', array('min' => 360, 'games' => array('GTA VI' => 360)));
    hgs_t_me($dev, '198.51.100.40', '/play', array('min' => 360, 'games' => array('GTA VI' => 360)));
    $r = hgs_t_me_row($dev);
    hgs_eq((string) $cap, $r->mins, 'minutes credited today'); hgs_eq((string) $cap, $r->pmin, 'pmin');
    hgs_eq('30', $r->pxu, 'xu for play still capped at 30');
}, 'hong-sub-nguoi-choi.php');

hgs_test('me: play minutes never more than the server saw the app open today', function () {
    global $wpdb;
    $dev = 'd0000000000000000b2';
    hgs_t_me($dev);
    // the app's first ping today was filed 30 minutes ago (snippet "dem khach")
    $seen = (new DateTime('@' . (time() - 30 * MINUTE_IN_SECONDS)))->setTimezone(new DateTimeZone('Asia/Ho_Chi_Minh'))->format('Y-m-d H:i:s');
    $wpdb->query($wpdb->prepare("INSERT INTO " . hgs_use_table() . " (day,d,p,v,vip,o,tr,st,seen) VALUES (%s,%s,'win','1',0,1,1,'',%s)", hgs_vn_day(), $dev, $seen));
    list($st, $d) = hgs_t_me($dev, '198.51.100.40', '/play', array('min' => 120, 'games' => array('GTA VI' => 120)));
    hgs_eq(200, $st, 'ok');
    $m = (int) hgs_t_me_row($dev)->mins;
    hgs_assert($m >= 30 && $m <= 36, 'credited about the 30 minutes seen, got ' . $m);
    list($st, $d) = hgs_t_me($dev, '198.51.100.40', '/play', array('min' => 60));
    hgs_assert((int) hgs_t_me_row($dev)->mins <= 36, 'a second report adds nothing past what was seen');
}, array('hong-sub-nguoi-choi.php', 'hong-sub-dem-khach.php'));

hgs_test('me: invite +100 only once the friend really used the app', function () {
    $a = 'd0000000000000000c1'; $b = 'd0000000000000000c2';
    list($st, $da) = hgs_t_me($a, '198.51.100.41');
    $code = $da['ref']['code']; hgs_assert(strlen($code) === 6, 'invite code');
    hgs_t_me($b, '192.0.2.41');
    list($st, $d) = hgs_t_me($b, '192.0.2.41', '/ref', array('code' => $code)); hgs_eq(200, $st, 'friend enters the code');
    $xa = (int) hgs_t_me_row($a)->xu;
    hgs_t_me($b, '192.0.2.41', '/play', array('min' => 61, 'games' => array('GTA VI' => 61)));
    hgs_eq($xa, (int) hgs_t_me_row($a)->xu, 'no +100 for 60 minutes the app reported alone');
    hgs_t_used_days($b, 3);
    hgs_t_me($b, '192.0.2.41', '/play', array('min' => 1));
    hgs_eq($xa + HGS_ME_REF_GET, (int) hgs_t_me_row($a)->xu, '+100 once the server saw 3 days of use');
    hgs_t_me($b, '192.0.2.41', '/play', array('min' => 1));
    hgs_eq($xa + HGS_ME_REF_GET, (int) hgs_t_me_row($a)->xu, 'paid once');
}, array('hong-sub-nguoi-choi.php', 'hong-sub-nguoi-choi-2.php', 'hong-sub-dem-khach.php'));
