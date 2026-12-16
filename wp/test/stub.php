<?php
// Hong Sub - a small WordPress stand-in for testing the WPCode snippets in wp/ (16/12/2026).
// Just enough of WordPress to load the snippets and call their REST callbacks directly, against a real MySQL/MariaDB
// database (the snippets write SQL that only a real database runs). Not WordPress: no themes, no plugins, no HTTP.
// Database from env: HGS_DB_HOST (default localhost, unix socket), HGS_DB_USER (root), HGS_DB_PASS (''), HGS_DB_NAME (hgs_test),
// HGS_DB_PORT (3306), HGS_DB_SOCKET (optional).

if (defined('HGS_TEST_STUB')) return;
define('HGS_TEST_STUB', 1);

if (!defined('ABSPATH')) define('ABSPATH', __DIR__ . '/wpstub/');
foreach (array('MINUTE_IN_SECONDS' => 60, 'HOUR_IN_SECONDS' => 3600, 'DAY_IN_SECONDS' => 86400, 'WEEK_IN_SECONDS' => 604800,
    'MONTH_IN_SECONDS' => 2592000, 'YEAR_IN_SECONDS' => 31536000, 'OBJECT' => 'OBJECT', 'OBJECT_K' => 'OBJECT_K',
    'ARRAY_A' => 'ARRAY_A', 'ARRAY_N' => 'ARRAY_N') as $k => $v) if (!defined($k)) define($k, $v);

// ---------------------------------------------------------------- database
class wpdb {
    public $prefix = 'wp_';
    public $insert_id = 0;
    public $rows_affected = 0;
    public $num_rows = 0;
    public $last_error = '';
    public $last_query = '';
    public $last_result = array();
    public $queries = array();
    public $log = false;
    /** @var mysqli */
    public $dbh;

    public function __construct($user, $pass, $name, $host, $port = 3306, $socket = null) {
        mysqli_report(MYSQLI_REPORT_OFF);
        $this->dbh = mysqli_init();
        if (!@$this->dbh->real_connect($host, $user, $pass, null, (int) $port, $socket ?: null)) {
            throw new RuntimeException('cannot connect to MySQL: ' . mysqli_connect_error());
        }
        $this->dbh->set_charset('utf8mb4');
        $this->dbh->query('CREATE DATABASE IF NOT EXISTS `' . $this->dbh->real_escape_string($name) . '` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
        if (!$this->dbh->select_db($name)) throw new RuntimeException('cannot select database ' . $name . ': ' . $this->dbh->error);
        // the SQL modes WordPress drops (wpdb::set_sql_mode): the snippets are written for them
        $r = $this->dbh->query('SELECT @@SESSION.sql_mode');
        $modes = array_filter(explode(',', (string) $r->fetch_row()[0]));
        $modes = array_diff($modes, array('NO_ZERO_DATE', 'ONLY_FULL_GROUP_BY', 'STRICT_TRANS_TABLES', 'STRICT_ALL_TABLES', 'TRADITIONAL', 'ANSI'));
        $this->dbh->query("SET SESSION sql_mode='" . $this->dbh->real_escape_string(implode(',', $modes)) . "'");
        $this->dbh->query("SET time_zone='+00:00'");
    }
    public function get_charset_collate() { return 'DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci'; }
    public function esc_like($s) { return addcslashes((string) $s, '_%\\'); }
    public function _real_escape($s) { return $this->dbh->real_escape_string((string) $s); }
    public function prepare($query, ...$args) {
        if (count($args) === 1 && is_array($args[0])) $args = $args[0];
        $query = str_replace(array("'%s'", '"%s"'), '%s', $query);   // as WordPress does
        $i = 0; $self = $this;
        $out = preg_replace_callback('/%%|%([sdfF])/', function ($m) use (&$i, $args, $self) {
            if ($m[0] === '%%') return '%';
            $v = array_key_exists($i, $args) ? $args[$i] : null; $i++;
            if ($m[1] === 'd') return (string) (int) $v;
            if ($m[1] === 'f' || $m[1] === 'F') return sprintf('%F', (float) $v);
            return "'" . $self->_real_escape($v === null ? '' : $v) . "'";
        }, $query);
        if ($i !== count($args)) trigger_error('wpdb::prepare: ' . count($args) . ' args for ' . $i . ' placeholders in ' . $query, E_USER_NOTICE);
        return $out;
    }
    public function query($q) {
        $this->last_query = $q; $this->last_error = ''; $this->last_result = array(); $this->num_rows = 0;
        if ($this->log) $this->queries[] = $q;
        $r = $this->dbh->query($q);
        if ($r === false) {
            $this->last_error = $this->dbh->error;
            if (getenv('HGS_TEST_SQL_ECHO')) fwrite(STDERR, "SQL error: {$this->last_error}\n  in: $q\n");
            return false;
        }
        if ($r instanceof mysqli_result) {
            while ($row = $r->fetch_assoc()) $this->last_result[] = $row;
            $r->free();
            $this->num_rows = count($this->last_result);
            return $this->num_rows;
        }
        $this->rows_affected = $this->dbh->affected_rows;
        if (preg_match('/^\s*(insert|replace)\s/i', $q)) $this->insert_id = $this->dbh->insert_id;
        return $this->rows_affected;
    }
    private function shape($row, $output) {
        if ($output === ARRAY_A) return $row;
        if ($output === ARRAY_N) return array_values($row);
        return (object) $row;
    }
    public function get_results($q = null, $output = OBJECT) {
        if ($q !== null && $this->query($q) === false) return null;
        $out = array();
        foreach ($this->last_result as $row) {
            if ($output === OBJECT_K) { $out[reset($row)] = (object) $row; continue; }
            $out[] = $this->shape($row, $output);
        }
        return $out;
    }
    public function get_row($q = null, $output = OBJECT, $y = 0) {
        if ($q !== null && $this->query($q) === false) return null;
        return isset($this->last_result[$y]) ? $this->shape($this->last_result[$y], $output) : null;
    }
    public function get_var($q = null, $x = 0, $y = 0) {
        if ($q !== null && $this->query($q) === false) return null;
        if (!isset($this->last_result[$y])) return null;
        $v = array_values($this->last_result[$y]);
        return isset($v[$x]) ? $v[$x] : null;
    }
    public function get_col($q = null, $x = 0) {
        if ($q !== null && $this->query($q) === false) return array();
        $out = array();
        foreach ($this->last_result as $row) { $v = array_values($row); $out[] = isset($v[$x]) ? $v[$x] : null; }
        return $out;
    }
    private function vals($data) {
        $o = array();
        foreach ($data as $k => $v) $o['`' . $k . '`'] = $v === null ? 'NULL' : "'" . $this->_real_escape(is_bool($v) ? (int) $v : $v) . "'";
        return $o;
    }
    public function insert($table, $data, $format = null) { return $this->_ins('INSERT', $table, $data); }
    public function replace($table, $data, $format = null) { return $this->_ins('REPLACE', $table, $data); }
    private function _ins($verb, $table, $data) {
        $v = $this->vals($data);
        return $this->query("$verb INTO `$table` (" . implode(',', array_keys($v)) . ') VALUES (' . implode(',', $v) . ')');
    }
    private function where($where) {
        $w = array();
        foreach ($this->vals($where) as $k => $v) $w[] = $v === 'NULL' ? "$k IS NULL" : "$k=$v";
        return implode(' AND ', $w);
    }
    public function update($table, $data, $where, $format = null, $where_format = null) {
        $s = array(); foreach ($this->vals($data) as $k => $v) $s[] = "$k=$v";
        return $this->query("UPDATE `$table` SET " . implode(',', $s) . ' WHERE ' . $this->where($where));
    }
    public function delete($table, $where, $where_format = null) {
        return $this->query("DELETE FROM `$table` WHERE " . $this->where($where));
    }
}

function hgs_test_db_connect() {
    $host = getenv('HGS_DB_HOST') !== false && getenv('HGS_DB_HOST') !== '' ? getenv('HGS_DB_HOST') : 'localhost';
    $user = getenv('HGS_DB_USER') !== false && getenv('HGS_DB_USER') !== '' ? getenv('HGS_DB_USER') : 'root';
    $pass = getenv('HGS_DB_PASS') !== false ? getenv('HGS_DB_PASS') : '';
    $name = getenv('HGS_DB_NAME') !== false && getenv('HGS_DB_NAME') !== '' ? getenv('HGS_DB_NAME') : 'hgs_test';
    $port = getenv('HGS_DB_PORT') ? (int) getenv('HGS_DB_PORT') : 3306;
    $sock = getenv('HGS_DB_SOCKET') ? getenv('HGS_DB_SOCKET') : null;
    $GLOBALS['wpdb'] = new wpdb($user, $pass, $name, $host, $port, $sock);
    hgs_test_options_table();
    return $GLOBALS['wpdb'];
}
// options and transients live in a table, so a second PHP process (the light VIP file test) sees the same ones
function hgs_test_options_table() {
    global $wpdb;
    $wpdb->query("CREATE TABLE IF NOT EXISTS {$wpdb->prefix}options (option_name varchar(191) NOT NULL, option_value longtext NOT NULL, PRIMARY KEY (option_name)) " . $wpdb->get_charset_collate());
}
// a clean database: every table dropped, options and transients gone, filters/routes/pages kept
function hgs_test_reset_db() {
    global $wpdb;
    $wpdb->query('SET FOREIGN_KEY_CHECKS=0');
    foreach ($wpdb->get_col('SHOW TABLES') as $t) $wpdb->query("DROP TABLE IF EXISTS `$t`");
    foreach ($wpdb->get_col("SELECT TRIGGER_NAME FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()") as $tg) $wpdb->query("DROP TRIGGER IF EXISTS `$tg`");
    hgs_test_options_table();
    $GLOBALS['hgs_test_cap'] = false;
    $GLOBALS['hgs_test_http'] = null;
    $GLOBALS['hgs_test_http_calls'] = array();
    $_SERVER['REMOTE_ADDR'] = '203.0.113.10';
    $_POST = array(); $_GET = array(); $_REQUEST = array();
}

function dbDelta($sql) {
    global $wpdb;
    $out = array();
    foreach (array_filter(array_map('trim', explode(';', (string) $sql))) as $q) {
        $q = preg_replace('/^CREATE\s+TABLE\s+(?!IF\s+NOT\s+EXISTS)/i', 'CREATE TABLE IF NOT EXISTS ', $q);
        if ($wpdb->query($q) === false) $out[] = $wpdb->last_error;
    }
    return $out;
}

// ---------------------------------------------------------------- options, transients
function maybe_serialize($v) { return (is_array($v) || is_object($v) || is_bool($v) || $v === null) ? serialize($v) : $v; }
function maybe_unserialize($v) {
    if (!is_string($v)) return $v;
    if ($v === 'b:0;') return false;
    if (preg_match('/^(a|O|s|i|d|b|N):/', $v)) { $u = @unserialize($v); if ($u !== false || $v === 'b:0;') return $u; }
    return $v;
}
function get_option($name, $default = false) {
    global $wpdb;
    $r = $wpdb->get_row($wpdb->prepare("SELECT option_value FROM {$wpdb->prefix}options WHERE option_name=%s", $name), ARRAY_A);
    return $r ? maybe_unserialize($r['option_value']) : $default;
}
function update_option($name, $value, $autoload = null) {
    global $wpdb;
    $old = get_option($name, null);
    if ($old !== null && maybe_serialize($old) === maybe_serialize($value)) return false;
    return (bool) $wpdb->query($wpdb->prepare("REPLACE INTO {$wpdb->prefix}options (option_name, option_value) VALUES (%s,%s)", $name, maybe_serialize($value)));
}
function add_option($name, $value = '', $deprecated = '', $autoload = null) {
    if (get_option($name, null) !== null) return false;
    return update_option($name, $value);
}
function delete_option($name) {
    global $wpdb;
    return (bool) $wpdb->query($wpdb->prepare("DELETE FROM {$wpdb->prefix}options WHERE option_name=%s", $name));
}
function get_transient($k) {
    $to = get_option('_transient_timeout_' . $k, null);
    if ($to !== null && (int) $to < time()) { delete_transient($k); return false; }
    return get_option('_transient_' . $k, false);
}
function set_transient($k, $v, $exp = 0) {
    if ($exp) update_option('_transient_timeout_' . $k, time() + (int) $exp); else delete_option('_transient_timeout_' . $k);
    update_option('_transient_' . $k, $v);
    return true;
}
function delete_transient($k) { delete_option('_transient_timeout_' . $k); return delete_option('_transient_' . $k); }

// ---------------------------------------------------------------- hooks
$GLOBALS['wp_filter'] = isset($GLOBALS['wp_filter']) ? $GLOBALS['wp_filter'] : array();
$GLOBALS['wp_actions'] = array();
function add_filter($hook, $cb, $prio = 10, $args = 1) { $GLOBALS['wp_filter'][$hook][$prio][] = array($cb, (int) $args); return true; }
function add_action($hook, $cb, $prio = 10, $args = 1) { return add_filter($hook, $cb, $prio, $args); }
function remove_all_filters($hook) { unset($GLOBALS['wp_filter'][$hook]); }
function has_filter($hook) { return !empty($GLOBALS['wp_filter'][$hook]); }
function apply_filters($hook, $value, ...$rest) {
    if (empty($GLOBALS['wp_filter'][$hook])) return $value;
    $all = $GLOBALS['wp_filter'][$hook]; ksort($all);
    foreach ($all as $cbs) foreach ($cbs as $c) $value = call_user_func_array($c[0], array_slice(array_merge(array($value), $rest), 0, max(1, $c[1])));
    return $value;
}
function do_action($hook, ...$args) {
    $GLOBALS['wp_actions'][$hook] = (isset($GLOBALS['wp_actions'][$hook]) ? $GLOBALS['wp_actions'][$hook] : 0) + 1;
    if (empty($GLOBALS['wp_filter'][$hook])) return;
    $all = $GLOBALS['wp_filter'][$hook]; ksort($all);
    foreach ($all as $cbs) foreach ($cbs as $c) call_user_func_array($c[0], array_slice($args, 0, $c[1]));
}
function did_action($hook) { return isset($GLOBALS['wp_actions'][$hook]) ? $GLOBALS['wp_actions'][$hook] : 0; }

// ---------------------------------------------------------------- REST
class WP_Error {
    public $errors = array(); public $error_data = array();
    public function __construct($code = '', $message = '', $data = '') {
        if ($code === '') return;
        $this->errors[$code][] = $message;
        if ($data !== '') $this->error_data[$code] = $data;
    }
    public function get_error_code() { $c = array_keys($this->errors); return $c ? $c[0] : ''; }
    public function get_error_message($code = '') { if ($code === '') $code = $this->get_error_code(); return isset($this->errors[$code][0]) ? $this->errors[$code][0] : ''; }
    public function get_error_data($code = '') { if ($code === '') $code = $this->get_error_code(); return isset($this->error_data[$code]) ? $this->error_data[$code] : null; }
    public function add($code, $message, $data = '') { $this->errors[$code][] = $message; if ($data !== '') $this->error_data[$code] = $data; }
}
function is_wp_error($x) { return $x instanceof WP_Error; }

class WP_REST_Request {
    protected $method; protected $route; protected $params = array(); protected $headers = array(); protected $body = '';
    public function __construct($method = '', $route = '', $attributes = array()) { $this->method = strtoupper($method); $this->route = $route; }
    public function get_method() { return $this->method; }
    public function get_route() { return $this->route; }
    public function set_route($r) { $this->route = $r; }
    public function get_json_params() {
        $j = json_decode((string) $this->body, true);
        return is_array($j) ? $j : null;
    }
    public function get_params() { return array_merge((array) $this->get_json_params(), $this->params); }
    public function get_param($k) {
        if (array_key_exists($k, $this->params)) return $this->params[$k];
        $j = $this->get_json_params();
        return (is_array($j) && array_key_exists($k, $j)) ? $j[$k] : null;
    }
    public function set_param($k, $v) { $this->params[$k] = $v; }
    public function has_param($k) { return $this->get_param($k) !== null; }
    public function get_header($k) { $k = strtolower(str_replace('-', '_', $k)); return isset($this->headers[$k]) ? $this->headers[$k] : null; }
    public function set_header($k, $v) { $this->headers[strtolower(str_replace('-', '_', $k))] = $v; }
    public function get_headers() { return $this->headers; }
    public function get_body() { return $this->body; }
    public function set_body($b) { $this->body = (string) $b; }
    // test helper: a JSON request, as the app sends it
    public static function json($method, $route, $data) {
        $r = new WP_REST_Request($method, $route); $r->set_header('Content-Type', 'application/json'); $r->set_body(json_encode($data)); return $r;
    }
}
class WP_REST_Response {
    public $data; public $status; public $headers = array();
    public function __construct($data = null, $status = 200, $headers = array()) { $this->data = $data; $this->status = $status; $this->headers = $headers; }
    public function get_data() { return $this->data; }
    public function set_data($d) { $this->data = $d; }
    public function get_status() { return $this->status; }
    public function set_status($s) { $this->status = (int) $s; }
    public function header($k, $v, $replace = true) { $this->headers[$k] = $v; }
    public function get_headers() { return $this->headers; }
    public function is_error() { return $this->status >= 400; }
}
function rest_ensure_response($x) {
    if ($x instanceof WP_REST_Response || $x instanceof WP_Error) return $x;
    return new WP_REST_Response($x);
}
$GLOBALS['hgs_test_routes'] = array();
function register_rest_route($ns, $route, $args = array(), $override = false) {
    if (isset($args['callback']) || isset($args['methods'])) $args = array($args);
    $GLOBALS['hgs_test_routes']['/' . trim($ns, '/') . $route] = $args;
    return true;
}
function rest_url($p = '') { return 'https://example.test/wp-json/' . ltrim($p, '/'); }
function hgs_test_rest_init() { $GLOBALS['hgs_test_routes'] = array(); do_action('rest_api_init'); }
function hgs_test_error_response(WP_Error $e) {
    $d = $e->get_error_data(); $st = is_array($d) && isset($d['status']) ? (int) $d['status'] : 500;
    return new WP_REST_Response(array('code' => $e->get_error_code(), 'message' => $e->get_error_message(), 'data' => $d), $st);
}
// dispatch like WordPress's REST server: permission, the before-callbacks filter, callback, errors into responses
function rest_do_request($req) {
    if (is_string($req)) $req = new WP_REST_Request('GET', $req);
    $route = $req->get_route();
    if (!isset($GLOBALS['hgs_test_routes'][$route])) return hgs_test_error_response(new WP_Error('rest_no_route', 'No route', array('status' => 404)));
    foreach ($GLOBALS['hgs_test_routes'][$route] as $h) {
        $m = isset($h['methods']) ? $h['methods'] : 'GET';
        $ms = is_array($m) ? $m : array_map('trim', explode(',', $m));
        if (!in_array($req->get_method(), array_map('strtoupper', $ms), true)) continue;
        $pc = isset($h['permission_callback']) ? $h['permission_callback'] : '__return_true';
        $ok = call_user_func($pc, $req);
        if ($ok instanceof WP_Error) return hgs_test_error_response($ok);
        if (!$ok) return hgs_test_error_response(new WP_Error('rest_forbidden', 'Sorry', array('status' => 401)));
        $res = apply_filters('rest_request_before_callbacks', null, $h, $req);
        if ($res === null) $res = call_user_func($h['callback'], $req);
        $res = $res instanceof WP_Error ? hgs_test_error_response($res) : rest_ensure_response($res);
        return apply_filters('rest_post_dispatch', $res, null, $req);
    }
    return hgs_test_error_response(new WP_Error('rest_no_route', 'No route for method', array('status' => 404)));
}

// ---------------------------------------------------------------- HTTP out (no network in tests)
function wp_remote_post($url, $args = array()) {
    $GLOBALS['hgs_test_http_calls'][] = array('url' => $url, 'args' => $args);
    $h = isset($GLOBALS['hgs_test_http']) ? $GLOBALS['hgs_test_http'] : null;
    if (is_callable($h)) return $h($url, $args);
    return new WP_Error('http_request_failed', 'no network in tests');
}
function wp_remote_get($url, $args = array()) { return wp_remote_post($url, $args); }
function wp_remote_retrieve_response_code($r) { return is_array($r) && isset($r['response']['code']) ? $r['response']['code'] : ''; }
function wp_remote_retrieve_body($r) { return is_array($r) && isset($r['body']) ? $r['body'] : ''; }

// ---------------------------------------------------------------- formatting, escaping, misc
function __return_true() { return true; }
function __return_false() { return false; }
function wp_json_encode($d, $o = 0, $depth = 512) { return json_encode($d, $o, $depth); }
function wp_send_json($d, $st = null) { throw new HgsTestExit(json_encode($d)); }
function wp_check_invalid_utf8($s, $strip = false) { $s = (string) $s; return mb_check_encoding($s, 'UTF-8') ? $s : ''; }
function wp_strip_all_tags($s, $breaks = false) {
    $s = preg_replace('@<(script|style)[^>]*?>.*?</\\1>@si', '', (string) $s);
    $s = strip_tags($s);
    if ($breaks) $s = preg_replace('/[\r\n\t ]+/', ' ', $s);
    return trim($s);
}
function sanitize_text_field($s) {
    $s = wp_check_invalid_utf8((string) $s);
    $s = wp_strip_all_tags($s);
    $s = preg_replace('/[\r\n\t ]+/', ' ', $s);
    return trim($s);
}
function sanitize_textarea_field($s) { return trim(strip_tags(wp_check_invalid_utf8((string) $s))); }
function sanitize_key($k) { return preg_replace('/[^a-z0-9_\-]/', '', strtolower((string) $k)); }
function sanitize_email($e) { $e = trim((string) $e); return preg_replace('/[^a-zA-Z0-9.!#$%&\'*+\/=?^_`{|}~@-]/', '', $e); }
function is_email($e) { return filter_var((string) $e, FILTER_VALIDATE_EMAIL) ? $e : false; }
function wp_unslash($v) { return is_array($v) ? array_map('wp_unslash', $v) : stripslashes((string) $v); }
function esc_html($s) { return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8'); }
function esc_attr($s) { return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8'); }
function esc_textarea($s) { return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8'); }
function esc_url($s) { return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8'); }
function esc_js($s) { return addslashes((string) $s); }
function esc_sql($s) { global $wpdb; return is_array($s) ? array_map('esc_sql', $s) : $wpdb->_real_escape($s); }
function absint($n) { return abs((int) $n); }
function trailingslashit($s) { return rtrim((string) $s, '/\\') . '/'; }
function untrailingslashit($s) { return rtrim((string) $s, '/\\'); }
function checked($a, $b = true, $echo = true) { $r = ((string) $a === (string) $b) ? ' checked=\'checked\'' : ''; if ($echo) echo $r; return $r; }
function selected($a, $b = true, $echo = true) { $r = ((string) $a === (string) $b) ? ' selected=\'selected\'' : ''; if ($echo) echo $r; return $r; }
function remove_accents($s) {
    $s = str_replace(array('đ', 'Đ'), array('d', 'D'), (string) $s);
    if (class_exists('Normalizer')) $s = preg_replace('/\p{Mn}+/u', '', Normalizer::normalize($s, Normalizer::FORM_D));
    return $s;
}
function number_format_i18n($n, $d = 0) { return number_format((float) $n, $d); }
function current_time($type, $gmt = 0) {
    if ($type === 'timestamp' || $type === 'U') return time();
    return gmdate($type === 'mysql' ? 'Y-m-d H:i:s' : $type);
}
function wp_timezone() { return new DateTimeZone('UTC'); }
function wp_date($fmt, $ts = null, $tz = null) {
    $d = new DateTime('@' . ($ts === null ? time() : (int) $ts));
    $d->setTimezone($tz ?: wp_timezone());
    return $d->format($fmt);
}
function date_i18n($fmt, $ts = false, $gmt = false) { return wp_date($fmt, $ts === false ? null : $ts); }
function human_time_diff($a, $b = 0) { return abs(($b ?: time()) - $a) . ' giây'; }
function wp_salt($scheme = 'auth') { return 'hgs-test-salt-' . $scheme; }
function wp_hash($d, $scheme = 'auth') { return hash_hmac('md5', (string) $d, wp_salt($scheme)); }
function wp_generate_password($len = 12, $special = true, $extra = false) { return substr(bin2hex(random_bytes($len)), 0, $len); }
function home_url($p = '') { return 'https://example.test' . ($p === '' ? '' : '/' . ltrim($p, '/')); }
function site_url($p = '') { return home_url($p); }
function admin_url($p = '') { return 'https://example.test/wp-admin/' . ltrim($p, '/'); }
function add_query_arg($args, $url = '') {
    if (!is_array($args)) return $url;
    return $url . (strpos($url, '?') === false ? '?' : '&') . http_build_query($args);
}
function wp_upload_dir() { $d = sys_get_temp_dir() . '/hgs-test-uploads'; return array('basedir' => $d, 'baseurl' => 'https://example.test/wp-content/uploads', 'path' => $d, 'url' => ''); }
function wp_mkdir_p($d) { return is_dir($d) || mkdir($d, 0777, true); }
function is_admin() { return !empty($GLOBALS['hgs_test_is_admin']); }
function wp_doing_ajax() { return false; }

// ---------------------------------------------------------------- users, nonces, admin pages
$GLOBALS['hgs_test_cap'] = false;
function current_user_can($cap) { return !empty($GLOBALS['hgs_test_cap']); }
function is_user_logged_in() { return !empty($GLOBALS['hgs_test_cap']); }
function get_current_user_id() { return empty($GLOBALS['hgs_test_cap']) ? 0 : 1; }
function wp_create_nonce($action = -1) { return substr(md5('nonce|' . $action), 0, 10); }
function wp_verify_nonce($n, $action = -1) { return hash_equals(wp_create_nonce($action), (string) $n) ? 1 : false; }
function wp_nonce_field($action = -1, $name = '_wpnonce', $referer = true, $echo = true) {
    $h = '<input type="hidden" name="' . esc_attr($name) . '" value="' . wp_create_nonce($action) . '">';
    if ($echo) echo $h;
    return $h;
}
function check_admin_referer($action = -1, $name = '_wpnonce') {
    $n = isset($_REQUEST[$name]) ? $_REQUEST[$name] : (isset($_POST[$name]) ? $_POST[$name] : '');
    if (!wp_verify_nonce($n, $action)) throw new HgsTestExit('nonce failed');
    return 1;
}
class HgsTestExit extends Exception {}
class HgsTestRedirect extends HgsTestExit {}
function wp_die($m = '', $t = '', $a = array()) { throw new HgsTestExit('wp_die: ' . (is_string($m) ? $m : '')); }
// the snippets call exit right after a redirect: throwing here keeps the test process alive
function wp_safe_redirect($url, $status = 302) { $GLOBALS['hgs_test_redirect'] = $url; throw new HgsTestRedirect($url); }
function wp_redirect($url, $status = 302) { return wp_safe_redirect($url, $status); }
$GLOBALS['hgs_test_pages'] = array();
function add_menu_page($pt, $mt, $cap, $slug, $cb = '', $icon = '', $pos = null) { $GLOBALS['hgs_test_pages'][$slug] = array('parent' => '', 'title' => $pt, 'cb' => $cb); return $slug; }
function add_submenu_page($parent, $pt, $mt, $cap, $slug, $cb = '', $pos = null) { $GLOBALS['hgs_test_pages'][$slug] = array('parent' => $parent, 'title' => $pt, 'cb' => $cb); return $slug; }
function add_management_page($pt, $mt, $cap, $slug, $cb = '', $pos = null) { return add_submenu_page('tools.php', $pt, $mt, $cap, $slug, $cb); }
function add_options_page($pt, $mt, $cap, $slug, $cb = '', $pos = null) { return add_submenu_page('options-general.php', $pt, $mt, $cap, $slug, $cb); }
function hgs_test_admin_init() { $GLOBALS['hgs_test_pages'] = array(); do_action('admin_menu'); }
// run an admin-post.php action as WordPress would (the handler ends with a redirect)
function hgs_test_admin_post($action, $post) {
    $_POST = $post; $_REQUEST = $post; $_POST['action'] = $action;
    $GLOBALS['hgs_test_redirect'] = null;
    try { do_action('admin_post_' . $action); } catch (HgsTestRedirect $e) { return $e->getMessage(); }
    return null;
}
function hgs_test_render_page($slug) {
    if (!isset($GLOBALS['hgs_test_pages'][$slug])) return null;
    ob_start();
    try { call_user_func($GLOBALS['hgs_test_pages'][$slug]['cb']); } finally { $h = ob_get_clean(); }
    return $h;
}

// ---------------------------------------------------------------- loading a snippet
// WPCode keeps a snippet as PHP without the opening tag; some files in wp/ have it, some do not.
function hgs_test_load_snippet($file) {
    $code = file_get_contents($file);
    if ($code === false) throw new RuntimeException('no file ' . $file);
    $tmp = sys_get_temp_dir() . '/hgs-snippet-' . md5($file) . '-' . basename($file);
    if (strncmp(ltrim($code), '<?php', 5) !== 0) $code = '<?php ' . $code;   // same line: line numbers stay as in the file
    file_put_contents($tmp, $code);
    require $tmp;
}
