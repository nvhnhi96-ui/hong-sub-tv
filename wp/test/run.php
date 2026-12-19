<?php
// Hong Sub - test runner for the WPCode snippets in wp/ (16/12/2026).
//   php wp/test/run.php            all tests (wp/test/t_*.php)
//   php wp/test/run.php kho        only tests whose name contains "kho"
// Database: see wp/test/README.md (HGS_DB_* env). HGS_WP_DIR: load the snippets from another folder (e.g. an older copy).
// Prints one PASS/FAIL line per test and exits 1 if any test (or loading a snippet) failed.

error_reporting(E_ALL);
ini_set('display_errors', 'stderr');
date_default_timezone_set('UTC');   // WordPress runs PHP in UTC whatever the site's time zone

$HGS_WP = rtrim(getenv('HGS_WP_DIR') ?: dirname(__DIR__), '/');
$HGS_FILTER = isset($argv[1]) ? (string) $argv[1] : '';

require __DIR__ . '/stub.php';
hgs_test_db_connect();
hgs_test_reset_db();

// the snippets under test, in the order WPCode runs them on the site (VIP first: others call hgs_vip_table)
$HGS_SNIPPETS = array(
    'hong-sub-vip.php',
    'hong-sub-dem-khach.php',
    'kho-dich-chung.php',
    'hong-sub-cf-inbox.php',
    'hong-sub-nguoi-choi.php',
    'hong-sub-nguoi-choi-2.php',
    'kho-dich-chung-tung-cau.php',
);

$HGS_RESULTS = array('pass' => 0, 'fail' => 0);
function hgs_report($ok, $name, $why = '') {
    global $HGS_RESULTS;
    $HGS_RESULTS[$ok ? 'pass' : 'fail']++;
    echo ($ok ? 'PASS ' : 'FAIL ') . $name . ($ok || $why === '' ? '' : "\n     " . str_replace("\n", "\n     ", $why)) . "\n";
}

// a snippet that does not even parse is a failure of its own (WPCode would switch it off on the site)
$HGS_LOADED = array();
foreach ($HGS_SNIPPETS as $f) {
    $path = $HGS_WP . '/' . $f;
    $code = (string) @file_get_contents($path);
    if (strncmp(ltrim($code), '<?php', 5) !== 0) $code = '<?php ' . $code;
    $tmp = sys_get_temp_dir() . '/hgs-lint-' . md5($path) . '.php';
    file_put_contents($tmp, $code);
    exec(escapeshellarg(PHP_BINARY) . ' -l ' . escapeshellarg($tmp) . ' 2>&1', $out, $rc);
    if ($rc !== 0) { hgs_report(false, "load $f (php -l)", implode("\n", array_slice($out, 0, 2))); $out = array(); continue; }
    $out = array();
    try { hgs_test_load_snippet($path); $HGS_LOADED[$f] = 1; hgs_report(true, "load $f"); }
    catch (Throwable $e) { hgs_report(false, "load $f", get_class($e) . ': ' . $e->getMessage()); }
}
hgs_test_rest_init();

// ---------------------------------------------------------------- test helpers
$HGS_TESTS = array();
function hgs_test($name, $fn, $needs = array()) { $GLOBALS['HGS_TESTS'][] = array($name, $fn, (array) $needs); }
class HgsAssert extends Exception {}
function hgs_assert($cond, $msg) { if (!$cond) throw new HgsAssert($msg); }
function hgs_eq($want, $got, $msg) {
    if ($want !== $got) throw new HgsAssert($msg . "\n  want: " . var_export($want, true) . "\n  got:  " . var_export($got, true));
}
// call a REST route the way the app does (JSON body), from an IP address; returns array(status, data)
function hgs_call($method, $route, $data = array(), $ip = null, $headers = array()) {
    if ($ip !== null) $_SERVER['REMOTE_ADDR'] = $ip;
    $r = WP_REST_Request::json($method, $route, $data);
    foreach ($headers as $k => $v) $r->set_header($k, $v);
    $res = rest_do_request($r);
    return array($res->get_status(), $res->get_data());
}
function hgs_vn_day($ts = null) { $d = new DateTime('@' . ($ts === null ? time() : $ts)); $d->setTimezone(new DateTimeZone('Asia/Ho_Chi_Minh')); return $d->format('Y-m-d'); }

foreach (glob(__DIR__ . '/t_*.php') as $tf) require $tf;

foreach ($HGS_TESTS as $t) {
    list($name, $fn, $needs) = $t;
    if ($HGS_FILTER !== '' && stripos($name, $HGS_FILTER) === false) continue;
    $miss = array_diff($needs, array_keys($HGS_LOADED));
    if ($miss) { hgs_report(false, $name, 'snippet not loaded: ' . implode(', ', $miss)); continue; }
    hgs_test_reset_db();
    hgs_test_rest_init();
    ob_start();
    try { $fn(); ob_end_clean(); hgs_report(true, $name); }
    catch (Throwable $e) {
        $o = ob_get_clean();
        $where = $e instanceof HgsAssert ? '' : ' (' . basename($e->getFile()) . ':' . $e->getLine() . ')';
        hgs_report(false, $name, ($e instanceof HgsAssert ? '' : get_class($e) . ': ') . $e->getMessage() . $where . ($o !== '' && !($e instanceof HgsAssert) ? "\n  output: " . substr($o, 0, 300) : ''));
    }
}
echo "\n" . $HGS_RESULTS['pass'] . ' passed, ' . $HGS_RESULTS['fail'] . " failed\n";
exit($HGS_RESULTS['fail'] ? 1 : 0);
