<?php
// Fix 3 (16/12/2026): /vip/ask (and the light file hgs-vip.php) must not let prompt text alone decide the quota.

define('HGS_T_EXEMPT', "You check lines kept in a shared store, each with the Vietnamese translation.\nExisting Vietnamese: <<<Xin chào>>>\nEnglish: Hello");
function hgs_t_free_cap() { return defined('HGS_VIP_FREE_DAY') ? HGS_VIP_FREE_DAY : 1500; }
function hgs_t_vip_code($extra = array()) {
    global $wpdb;
    update_option('hgs_vip_claude_key', 'sk-test-key');
    $t = hgs_vip_table();
    $wpdb->insert($t, array_merge(array('code' => 'HSV-TEST-AAAA', 'dev' => 'dvipcode000000000001', 'days' => 30, 'created' => gmdate('Y-m-d H:i:s'),
        'activated' => gmdate('Y-m-d H:i:s'), 'expires' => gmdate('Y-m-d H:i:s', time() + 10 * DAY_IN_SECONDS)), $extra));
    $GLOBALS['hgs_test_http'] = function ($url, $args) {
        return array('response' => array('code' => 200), 'body' => json_encode(array('content' => array(array('type' => 'text', 'text' => '{"vi":"Xin chào"}')),
            'usage' => array('input_tokens' => 100, 'output_tokens' => 10))));
    };
    return $wpdb->get_row("SELECT * FROM $t WHERE code='HSV-TEST-AAAA'");
}
function hgs_t_vip_use($nday, $nd, $nq = 0) {
    global $wpdb;
    $today = hgs_vn_day();
    $wpdb->query($wpdb->prepare("UPDATE {$wpdb->prefix}hgs_vip SET day=%s, nday=%d, nd=%d, mon=%s, nmon=%d, nq=%d WHERE code='HSV-TEST-AAAA'", $today, $nday, $nd, substr($today, 0, 7), $nd, $nq));
}
function hgs_t_vip_row() { global $wpdb; return $wpdb->get_row("SELECT * FROM {$wpdb->prefix}hgs_vip WHERE code='HSV-TEST-AAAA'"); }
function hgs_t_vip_ask($prompt) {
    return hgs_call('POST', '/hgs-sub/v1/vip/ask', array('code' => 'HSV-TEST-AAAA', 'dev' => 'dvipcode000000000001', 'prompt' => $prompt), '198.51.100.30');
}

hgs_test('vip: an ordinary line is counted and answered as before', function () {
    hgs_t_vip_code(); hgs_t_vip_use(10, 10);
    list($st, $d) = hgs_t_vip_ask('Translate: Hello');
    hgs_eq(200, $st, 'status'); hgs_eq(true, $d['ok'], 'ok'); hgs_eq(array('vi' => 'Xin chào'), $d['data'], 'data'); hgs_eq(null, $d['left'], 'left');
    $r = hgs_t_vip_row(); hgs_eq('11', $r->nday, 'nday +1'); hgs_eq('11', $r->nd, 'nd +1');
}, 'hong-sub-vip.php');

hgs_test('vip: a shared-library re-check under the daily free cap stays free', function () {
    hgs_t_vip_code(); hgs_t_vip_use(10, 10);
    list($st, $d) = hgs_t_vip_ask(HGS_T_EXEMPT);
    hgs_eq(200, $st, 'status');
    $r = hgs_t_vip_row(); hgs_eq('11', $r->nday, 'nday +1'); hgs_eq('10', $r->nd, 'nd unchanged (free)');
}, 'hong-sub-vip.php');

hgs_test('vip: re-check prompts past the daily free cap count normally', function () {
    hgs_t_vip_code(); hgs_t_vip_use(hgs_t_free_cap() + 5, 5);
    list($st, $d) = hgs_t_vip_ask(HGS_T_EXEMPT);
    hgs_eq(200, $st, 'status');
    $r = hgs_t_vip_row(); hgs_eq('6', $r->nd, 'counted against the plan');
}, 'hong-sub-vip.php');

hgs_test('vip: the phrase no longer gets past the soft limit once free calls are used up', function () {
    hgs_t_vip_code(); hgs_t_vip_use(HGS_VIP_SOFT_DAY + hgs_t_free_cap(), HGS_VIP_SOFT_DAY);
    $GLOBALS['hgs_test_http_calls'] = array();
    list($st, $d) = hgs_t_vip_ask(HGS_T_EXEMPT);
    hgs_eq(429, $st, 'status'); hgs_eq('vip_limit', $d['code'], 'code'); hgs_eq('Máy chủ VIP đang cao điểm, bản dịch có thể chậm hơn một chút.', $d['message'], 'same soft message');
    hgs_eq(0, count($GLOBALS['hgs_test_http_calls']), 'AI not called');
}, 'hong-sub-vip.php');

hgs_test('vip: hard daily cap HGS_VIP_PER_DAY on every call of a code', function () {
    hgs_t_vip_code(); hgs_t_vip_use(HGS_VIP_PER_DAY, 0);
    $GLOBALS['hgs_test_http_calls'] = array();
    list($st, $d) = hgs_t_vip_ask(HGS_T_EXEMPT);
    hgs_eq(429, $st, 'status'); hgs_eq('vip_limit', $d['code'], 'code');
    hgs_eq(0, count($GLOBALS['hgs_test_http_calls']), 'AI not called');
    // yesterday's numbers do not count today
    global $wpdb; $wpdb->query("UPDATE {$wpdb->prefix}hgs_vip SET day='2000-01-01' WHERE code='HSV-TEST-AAAA'");
    list($st) = hgs_t_vip_ask(HGS_T_EXEMPT); hgs_eq(200, $st, 'new day: allowed');
}, 'hong-sub-vip.php');

hgs_test('vip: a line-pack code pays for re-checks past the free cap', function () {
    hgs_t_vip_code(array('quota' => 100, 'expires' => null)); hgs_t_vip_use(hgs_t_free_cap(), 0, 0);
    list($st, $d) = hgs_t_vip_ask(HGS_T_EXEMPT);
    hgs_eq(200, $st, 'status'); hgs_eq(99, $d['left'], 'left'); hgs_eq('1', hgs_t_vip_row()->nq, 'nq +1');
}, 'hong-sub-vip.php');

// the light file (hgs-vip.php, written by the snippet from its HGSVIPLITE text) run for real under php -S
function hgs_t_free_port() { $s = stream_socket_server('tcp://127.0.0.1:0'); $n = stream_socket_get_name($s, false); fclose($s); return (int) substr($n, strrpos($n, ':') + 1); }
function hgs_t_serve($dir, $port) {
    $p = proc_open(array(PHP_BINARY, '-S', '127.0.0.1:' . $port, '-t', $dir), array(0 => array('file', '/dev/null', 'r'), 1 => array('file', '/dev/null', 'w'), 2 => array('file', '/dev/null', 'w')), $pipes);
    for ($i = 0; $i < 50; $i++) { $c = @fsockopen('127.0.0.1', $port); if ($c) { fclose($c); break; } usleep(100000); }
    return $p;
}
function hgs_t_post($url, $data) {
    $ctx = stream_context_create(array('http' => array('method' => 'POST', 'header' => "Content-Type: application/json\r\n", 'content' => json_encode($data), 'ignore_errors' => true, 'timeout' => 20)));
    $body = @file_get_contents($url, false, $ctx);
    $st = 0; foreach ((array) $http_response_header as $h) if (preg_match('#^HTTP/\S+ (\d+)#', $h, $m)) $st = (int) $m[1];
    return array($st, json_decode((string) $body, true));
}
hgs_test('vip: the light file hgs-vip.php keeps the same caps', function () {
    $src = file_get_contents($GLOBALS['HGS_WP'] . '/hong-sub-vip.php');
    hgs_assert(preg_match("/<<<'HGSVIPLITE'\n(.*?)\nHGSVIPLITE;/s", $src, $m) === 1, 'light file text found');
    $dir = sys_get_temp_dir() . '/hgs-lite-' . getmypid(); $ai = $dir . '-ai';
    @mkdir($dir); @mkdir($ai);
    file_put_contents($dir . '/hgs-vip.php', $m[1] . "\n");
    $aport = hgs_t_free_port(); $port = hgs_t_free_port();
    file_put_contents($dir . '/wp-load.php', "<?php\ndefine('HGS_VIP_API', 'http://127.0.0.1:$aport/ai.php');\nrequire " . var_export(__DIR__ . '/stub.php', true) . ";\nhgs_test_db_connect();\n");
    file_put_contents($ai . '/ai.php', '<?php header("Content-Type: application/json"); echo json_encode(array("content" => array(array("type" => "text", "text" => "{\"vi\":\"Xin chào\"}")), "usage" => array("input_tokens" => 5, "output_tokens" => 2)));');
    hgs_t_vip_code();
    $p1 = hgs_t_serve($ai, $aport); $p2 = hgs_t_serve($dir, $port);
    try {
        $ask = function ($prompt) use ($port) { return hgs_t_post("http://127.0.0.1:$port/hgs-vip.php", array('code' => 'HSV-TEST-AAAA', 'dev' => 'dvipcode000000000001', 'prompt' => $prompt)); };
        hgs_t_vip_use(10, 10);
        list($st, $d) = $ask(HGS_T_EXEMPT);
        hgs_eq(200, $st, 'light: status (got ' . json_encode($d) . ')'); hgs_eq(1, $d['lite'], 'answered by the light file');
        hgs_eq('10', hgs_t_vip_row()->nd, 'light: free under the cap');
        hgs_t_vip_use(hgs_t_free_cap() + 5, 5);
        list($st) = $ask(HGS_T_EXEMPT);
        hgs_eq(200, $st, 'light: status'); hgs_eq('6', hgs_t_vip_row()->nd, 'light: counted past the free cap');
        hgs_t_vip_use(HGS_VIP_PER_DAY, 0);
        list($st, $d) = $ask('Translate: Hello');
        hgs_eq(429, $st, 'light: hard daily cap'); hgs_eq('vip_limit', $d['code'], 'light: code');
    } finally {
        proc_terminate($p1); proc_terminate($p2); proc_close($p1); proc_close($p2);
        foreach (array($dir, $ai) as $d) { array_map('unlink', glob($d . '/*')); @rmdir($d); }
    }
}, 'hong-sub-vip.php');
