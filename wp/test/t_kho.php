<?php
// Fix 2 (16/12/2026): kho dich chung - who may change the Vietnamese of a line other players already use.

function hgs_t_kho_add($dev, $ip, $items, $game = 'Test Game') {
    foreach ($items as $i => $it) $items[$i] = $it + array('q' => 2);
    return hgs_call('POST', '/hgs-sub/v1/tm/add', array('game' => $game, 'dev' => $dev, 'items' => $items), $ip);
}
function hgs_t_kho_line($en, $kind = 's', $game = 'Test Game') {
    global $wpdb;
    $k = sha1(hgs_tm_game($game) . '|' . $kind . '|' . hgs_tm_norm($en));
    return $wpdb->get_row($wpdb->prepare("SELECT * FROM {$wpdb->prefix}hgs_tm WHERE k=%s", $k), ARRAY_A);
}
function hgs_t_kho_hist() {
    global $wpdb;
    $rows = $wpdb->get_results("SELECT * FROM {$wpdb->prefix}hgs_tm_hist ORDER BY id", ARRAY_A);
    return is_array($rows) ? $rows : array();
}
function hgs_t_vip_dev($dev, $expires = '+10 days', $off = 0) {
    global $wpdb;
    $t = hgs_vip_table();
    $wpdb->insert($t, array('code' => 'HSV-' . strtoupper(substr(md5($dev), 0, 4)) . '-' . strtoupper(substr(md5($dev), 4, 4)), 'dev' => $dev, 'days' => 30,
        'created' => gmdate('Y-m-d H:i:s'), 'activated' => gmdate('Y-m-d H:i:s'), 'expires' => gmdate('Y-m-d H:i:s', strtotime($expires)), 'off' => $off));
}
$HGS_EN = 'Get to the boat before the storm hits the island.';

hgs_test('kho: a new line goes into the store at once', function () use ($HGS_EN) {
    list($st, $d) = hgs_t_kho_add('dplayer00000000000001', '198.51.100.7', array(array('en' => $HGS_EN, 'vi' => 'Lên thuyền trước khi bão tới đảo.')));
    hgs_eq(200, $st, 'status'); hgs_eq(1, $d['saved'], 'saved');
    $l = hgs_t_kho_line($HGS_EN);
    hgs_eq('Lên thuyền trước khi bão tới đảo.', $l['vi'], 'vi stored'); hgs_eq('2', $l['q'], 'q');
}, 'kho-dich-chung.php');

hgs_test('kho: one ordinary device cannot overwrite an existing line with fx=1', function () use ($HGS_EN) {
    hgs_t_kho_add('dplayer00000000000001', '198.51.100.7', array(array('en' => $HGS_EN, 'vi' => 'Lên thuyền trước khi bão tới đảo.', 'who' => 'Lara', 'std' => 1)));
    hgs_t_kho_add('dattacker000000000001', '192.0.2.50', array(array('en' => $HGS_EN, 'vi' => 'Câu bậy bạ', 'fx' => 1, 'std' => 0, 'who' => 'X')));
    $l = hgs_t_kho_line($HGS_EN);
    hgs_eq('Lên thuyền trước khi bão tới đảo.', $l['vi'], 'vi must stay');
    hgs_eq('2', $l['n'], 'n still counts the second sending');
    hgs_eq('1', $l['std'], 'std unchanged'); hgs_eq('Lara', $l['who'], 'who unchanged');
}, 'kho-dich-chung.php');

hgs_test('kho: 3 devices on the same /24 network do not overwrite a line', function () use ($HGS_EN) {
    hgs_t_kho_add('dplayer00000000000001', '198.51.100.7', array(array('en' => $HGS_EN, 'vi' => 'Lên thuyền trước khi bão tới đảo.')));
    foreach (array(1, 2, 3, 4) as $i) hgs_t_kho_add('dfarm0000000000000' . $i, '192.0.2.' . (10 + $i), array(array('en' => $HGS_EN, 'vi' => 'Câu bậy bạ', 'fx' => 1)));
    hgs_eq('Lên thuyền trước khi bão tới đảo.', hgs_t_kho_line($HGS_EN)['vi'], 'vi must stay');
}, 'kho-dich-chung.php');

hgs_test('kho: 3 devices on 3 networks agreeing within 7 days replace the line (recorded)', function () use ($HGS_EN) {
    global $wpdb;
    hgs_t_kho_add('dplayer00000000000001', '198.51.100.7', array(array('en' => $HGS_EN, 'vi' => 'Lên thuyền trước khi bão tới đảo.')));
    hgs_t_kho_add('dfixer00000000000001', '192.0.2.10', array(array('en' => $HGS_EN, 'vi' => 'Tới thuyền trước khi bão đổ bộ đảo.', 'fx' => 1)));
    hgs_t_kho_add('dfixer00000000000002', '203.0.113.20', array(array('en' => $HGS_EN, 'vi' => 'Tới thuyền trước khi bão đổ bộ đảo!', 'fx' => 1)));   // same text once normalised
    hgs_eq('Lên thuyền trước khi bão tới đảo.', hgs_t_kho_line($HGS_EN)['vi'], 'two votes are not enough');
    hgs_t_kho_add('dfixer00000000000003', '2001:db8:1::5', array(array('en' => $HGS_EN, 'vi' => 'tới thuyền trước khi bão đổ bộ đảo', 'fx' => 1)));
    hgs_eq('tới thuyền trước khi bão đổ bộ đảo', hgs_t_kho_line($HGS_EN)['vi'], 'third vote on a third network replaces');
    $h = hgs_t_kho_hist();
    hgs_eq(1, count($h), 'one history row'); hgs_eq('votes', $h[0]['why'], 'reason');
    hgs_eq('Lên thuyền trước khi bão tới đảo.', $h[0]['vi_old'], 'old vi kept'); hgs_eq('2001:db8:1::/48', $h[0]['net'], 'ip prefix kept');
    hgs_eq($HGS_EN, $h[0]['en'], 'en kept'); hgs_eq(hgs_tm_game('Test Game'), $h[0]['g'], 'game kept');
    // votes older than 7 days do not count
    $wpdb->query("DELETE FROM {$wpdb->prefix}hgs_tm_vote");
    hgs_t_kho_add('dfixer00000000000004', '192.0.2.10', array(array('en' => $HGS_EN, 'vi' => 'Bản khác', 'fx' => 1)));
    hgs_t_kho_add('dfixer00000000000005', '203.0.113.20', array(array('en' => $HGS_EN, 'vi' => 'Bản khác', 'fx' => 1)));
    $wpdb->query("UPDATE {$wpdb->prefix}hgs_tm_vote SET t = t - INTERVAL 8 DAY");
    hgs_t_kho_add('dfixer00000000000006', '198.18.0.1', array(array('en' => $HGS_EN, 'vi' => 'Bản khác', 'fx' => 1)));
    hgs_eq('tới thuyền trước khi bão đổ bộ đảo', hgs_t_kho_line($HGS_EN)['vi'], 'old votes expired');
}, array('kho-dich-chung.php'));

hgs_test('kho: the same device voting from 3 networks counts once', function () use ($HGS_EN) {
    hgs_t_kho_add('dplayer00000000000001', '198.51.100.7', array(array('en' => $HGS_EN, 'vi' => 'Lên thuyền trước khi bão tới đảo.')));
    foreach (array('192.0.2.10', '203.0.113.20', '198.18.0.1') as $ip) hgs_t_kho_add('dfixer00000000000001', $ip, array(array('en' => $HGS_EN, 'vi' => 'Câu khác', 'fx' => 1)));
    hgs_eq('Lên thuyền trước khi bão tới đảo.', hgs_t_kho_line($HGS_EN)['vi'], 'vi must stay');
}, 'kho-dich-chung.php');

hgs_test('kho: a VIP device may fix an existing line (recorded)', function () use ($HGS_EN) {
    hgs_t_vip_dev('dvip0000000000000001');
    hgs_t_vip_dev('dvipold0000000000001', '-2 days');   // expired: an ordinary device
    hgs_t_kho_add('dplayer00000000000001', '198.51.100.7', array(array('en' => $HGS_EN, 'vi' => 'Lên thuyền trước khi bão tới đảo.')));
    hgs_t_kho_add('dvipold0000000000001', '192.0.2.9', array(array('en' => $HGS_EN, 'vi' => 'Hết hạn sửa', 'fx' => 1)));
    hgs_eq('Lên thuyền trước khi bão tới đảo.', hgs_t_kho_line($HGS_EN)['vi'], 'expired VIP is not VIP');
    hgs_t_kho_add('dvip0000000000000001', '192.0.2.9', array(array('en' => $HGS_EN, 'vi' => 'Lên thuyền trước khi bão đổ bộ.', 'fx' => 1, 'std' => 1, 'who' => 'Lara')));
    $l = hgs_t_kho_line($HGS_EN);
    hgs_eq('Lên thuyền trước khi bão đổ bộ.', $l['vi'], 'VIP fix applied'); hgs_eq('1', $l['std'], 'std follows the fix as before');
    $h = hgs_t_kho_hist();
    hgs_eq(1, count($h), 'one history row'); hgs_eq('vip', $h[0]['why'], 'reason');
    hgs_eq(substr(md5('dvip0000000000000001'), 0, 8), $h[0]['who'], 'device hash'); hgs_eq('192.0.2.0/24', $h[0]['net'], 'net');
}, array('kho-dich-chung.php', 'hong-sub-vip.php'));

hgs_test('kho: a machine-translated line (q=1) is still upgraded by q=2, and recorded', function () use ($HGS_EN) {
    hgs_t_kho_add('dplayer00000000000001', '198.51.100.7', array(array('en' => $HGS_EN, 'vi' => 'Nhận được thuyền trước cơn bão', 'q' => 1)));
    hgs_t_kho_add('dplayer00000000000002', '192.0.2.4', array(array('en' => $HGS_EN, 'vi' => 'Lên thuyền trước khi bão tới đảo.', 'who' => 'Lara', 'gd' => 'female')));
    $l = hgs_t_kho_line($HGS_EN);
    hgs_eq('Lên thuyền trước khi bão tới đảo.', $l['vi'], 'upgraded'); hgs_eq('2', $l['q'], 'q'); hgs_eq('Lara', $l['who'], 'who'); hgs_eq('female', $l['gd'], 'gd');
    $h = hgs_t_kho_hist();
    hgs_eq(1, count($h), 'one history row'); hgs_eq('q1q2', $h[0]['why'], 'reason');
}, 'kho-dich-chung.php');

hgs_test('kho: a line locked by the shop (q>=3) only gets a proposal', function () use ($HGS_EN) {
    global $wpdb;
    $GLOBALS['hgs_test_cap'] = true;
    hgs_call('POST', '/hgs-sub/v1/tm/import', array('game' => 'Test Game', 'items' => array(array('en' => $HGS_EN, 'vi' => 'Bản của shop.'))));
    $GLOBALS['hgs_test_cap'] = false;
    hgs_t_vip_dev('dvip0000000000000001');
    hgs_t_kho_add('dvip0000000000000001', '192.0.2.9', array(array('en' => $HGS_EN, 'vi' => 'VIP sửa', 'fx' => 1)));
    $l = hgs_t_kho_line($HGS_EN);
    hgs_eq('Bản của shop.', $l['vi'], 'locked line kept'); hgs_eq('2', $l['n'], 'n counted');
    hgs_eq('1', (string) $wpdb->get_var("SELECT COUNT(*) FROM {$wpdb->prefix}hgs_tm_prop"), 'proposal stored');
}, array('kho-dich-chung.php', 'hong-sub-vip.php'));

hgs_test('kho: a shared screen label (ok=1) is not overwritten by one device with fx=1, a VIP may', function () {
    $en = 'Give Up';
    hgs_t_kho_add('dlabel00000000000001', '198.51.100.7', array(array('en' => $en, 'vi' => 'Bỏ cuộc', 'kind' => 'z')));
    hgs_t_kho_add('dlabel00000000000002', '192.0.2.4', array(array('en' => $en, 'vi' => 'Bỏ cuộc', 'kind' => 'z')));
    $l = hgs_t_kho_line($en, 'z'); hgs_eq('1', $l['ok'], 'shared after 2 machines'); hgs_eq('Bỏ cuộc', $l['vi'], 'vi');
    hgs_t_kho_add('dattacker000000000001', '203.0.113.5', array(array('en' => $en, 'vi' => 'Đầu hàng đi', 'kind' => 'z', 'fx' => 1)));
    hgs_eq('Bỏ cuộc', hgs_t_kho_line($en, 'z')['vi'], 'one device cannot change a shared label');
    hgs_t_vip_dev('dvip0000000000000001');
    hgs_t_kho_add('dvip0000000000000001', '203.0.113.6', array(array('en' => $en, 'vi' => 'Từ bỏ', 'kind' => 'z', 'fx' => 1)));
    hgs_eq('Từ bỏ', hgs_t_kho_line($en, 'z')['vi'], 'VIP fix applied');
    $h = hgs_t_kho_hist(); hgs_eq(1, count($h), 'one history row'); hgs_eq('label-vip', $h[0]['why'], 'reason');
}, array('kho-dich-chung.php', 'hong-sub-vip.php'));

hgs_test('kho: through the Cloudflare inbox each item counts with its own player IP and dev', function () use ($HGS_EN) {
    hgs_t_kho_add('dplayer00000000000001', '198.51.100.7', array(array('en' => $HGS_EN, 'vi' => 'Lên thuyền trước khi bão tới đảo.')));
    $items = array();
    foreach (array(array('dfixer00000000000001', '192.0.2.10'), array('dfixer00000000000002', '203.0.113.20'), array('dfixer00000000000003', '198.18.0.1')) as $x)
        $items[] = array('kind' => 'tm/add', 'ip' => $x[1], 'body' => json_encode(array('game' => 'Test Game', 'dev' => $x[0], 'items' => array(array('en' => $HGS_EN, 'vi' => 'Tới thuyền đi', 'q' => 2, 'fx' => 1)))));
    list($st, $d) = hgs_call('POST', '/hgs-sub/v1/cf/inbox', array('items' => $items), '104.16.0.1', array('x-hgs-key' => 'KHOA_BI_MAT'));
    hgs_eq(200, $st, 'inbox status'); hgs_eq(3, $d['filed'], 'filed');
    hgs_eq('Tới thuyền đi', hgs_t_kho_line($HGS_EN)['vi'], 'replaced by 3 players on 3 networks');
    hgs_eq('104.16.0.1', $_SERVER['REMOTE_ADDR'], 'REMOTE_ADDR restored');
    // the same three items all from one player network do not
    $items2 = array();
    foreach (array(1, 2, 3) as $i) $items2[] = array('kind' => 'tm/add', 'ip' => '192.0.2.' . $i, 'body' => json_encode(array('game' => 'Test Game', 'dev' => 'dother0000000000000' . $i, 'items' => array(array('en' => $HGS_EN, 'vi' => 'Lại khác', 'q' => 2, 'fx' => 1)))));
    hgs_call('POST', '/hgs-sub/v1/cf/inbox', array('items' => $items2), '104.16.0.1', array('x-hgs-key' => 'KHOA_BI_MAT'));
    hgs_eq('Tới thuyền đi', hgs_t_kho_line($HGS_EN)['vi'], 'one network is one vote');
}, array('kho-dich-chung.php', 'hong-sub-cf-inbox.php'));

hgs_test('kho: admin page "Câu bị thay" lists replacements and restores the old line', function () use ($HGS_EN) {
    hgs_t_vip_dev('dvip0000000000000001');
    hgs_t_kho_add('dplayer00000000000001', '198.51.100.7', array(array('en' => $HGS_EN, 'vi' => 'Lên thuyền trước khi bão tới đảo.')));
    hgs_t_kho_add('dvip0000000000000001', '192.0.2.9', array(array('en' => $HGS_EN, 'vi' => 'Bản VIP', 'fx' => 1)));
    hgs_test_admin_init();
    hgs_assert(isset($GLOBALS['hgs_test_pages']['hgs-tm-hist']), 'submenu page hgs-tm-hist exists');
    hgs_eq('hgs-vip', $GLOBALS['hgs_test_pages']['hgs-tm-hist']['parent'], 'under Hóng Sub VIP');
    hgs_eq('Câu bị thay', $GLOBALS['hgs_test_pages']['hgs-tm-hist']['title'], 'title');
    $GLOBALS['hgs_test_cap'] = true;
    $html = hgs_test_render_page('hgs-tm-hist');
    hgs_assert(strpos($html, 'Khôi phục') !== false && strpos($html, 'Bản VIP') !== false, 'page lists the row with a restore button');
    $h = hgs_t_kho_hist();
    // no nonce: refused
    $refused = false; try { hgs_test_admin_post('hgs_tm_hist', array('id' => $h[0]['id'])); } catch (HgsTestExit $e) { $refused = true; }
    hgs_assert($refused, 'no nonce is refused');
    // not an admin: refused
    $GLOBALS['hgs_test_cap'] = false; $refused = false;
    try { hgs_test_admin_post('hgs_tm_hist', array('id' => $h[0]['id'], '_wpnonce' => wp_create_nonce('hgs_tm_hist'))); } catch (HgsTestExit $e) { $refused = true; }
    hgs_assert($refused, 'non-admin is refused'); hgs_eq('Bản VIP', hgs_t_kho_line($HGS_EN)['vi'], 'nothing restored yet');
    $GLOBALS['hgs_test_cap'] = true;
    $to = hgs_test_admin_post('hgs_tm_hist', array('id' => $h[0]['id'], '_wpnonce' => wp_create_nonce('hgs_tm_hist')));
    hgs_assert($to && strpos($to, 'page=hgs-tm-hist') !== false, 'redirects back to the page');
    hgs_eq('Lên thuyền trước khi bão tới đảo.', hgs_t_kho_line($HGS_EN)['vi'], 'old vi restored');
    $h = hgs_t_kho_hist(); hgs_eq(2, count($h), 'restore recorded'); hgs_eq('restore', $h[1]['why'], 'reason restore');
    hgs_eq('Bản VIP', $h[1]['vi_old'], 'restore row old'); hgs_eq('Lên thuyền trước khi bão tới đảo.', $h[1]['vi_new'], 'restore row new');
}, array('kho-dich-chung.php', 'hong-sub-vip.php'));

hgs_test('kho: the snippet still works alone, without the VIP snippet', function () {
    // a fresh PHP process with only the stub and kho-dich-chung.php: no hgs_vip_table() there
    $code = '<?php require ' . var_export(__DIR__ . '/stub.php', true) . '; hgs_test_db_connect(); hgs_test_reset_db();'
        . ' hgs_test_load_snippet(' . var_export($GLOBALS['HGS_WP'] . '/kho-dich-chung.php', true) . '); hgs_test_rest_init();'
        . ' $a = function ($dev, $vi, $fx) { $r = WP_REST_Request::json("POST", "/hgs-sub/v1/tm/add", array("game" => "Solo", "dev" => $dev, "items" => array(array("en" => "Open the door now please", "vi" => $vi, "q" => 2, "fx" => $fx)))); return rest_do_request($r)->get_status(); };'
        . ' echo $a("dsolo000000000000001", "Mở cửa ra", 0), " ", $a("dsolo000000000000002", "Đóng cửa", 1), " ";'
        . ' global $wpdb; echo $wpdb->get_var("SELECT vi FROM {$wpdb->prefix}hgs_tm");';
    $f = sys_get_temp_dir() . '/hgs-solo-' . getmypid() . '.php'; file_put_contents($f, $code);
    exec(escapeshellarg(PHP_BINARY) . ' ' . escapeshellarg($f) . ' 2>&1', $out, $rc); unlink($f);
    hgs_eq(0, $rc, 'runs: ' . implode("\n", $out));
    hgs_eq('200 200 Mở cửa ra', trim(implode("\n", $out)), 'adds work, the fix from one ordinary device is not applied');
}, 'kho-dich-chung.php');
