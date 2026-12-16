<?php
// Fix 6 (16/12/2026): coupons from Hóng Xu are bound to one customer. WooCommerce is not in the stub: a minimal WC_Coupon
// that records what the snippet set, and WC() with a cart for the checkout check.

if (!class_exists('WC_Coupon')) {
    class WC_Coupon {
        public static $saved = array();
        public $id = 0; public $props = array(); public $meta = array();
        public function __construct($id = 0) {
            if ($id && !is_numeric($id)) $id = wc_get_coupon_id_by_code($id);
            if ($id && isset(self::$saved[$id])) { $this->id = (int) $id; $this->props = self::$saved[$id]['props']; $this->meta = self::$saved[$id]['meta']; }
        }
        public function __call($n, $a) {
            if (strpos($n, 'set_') === 0) { $this->props[substr($n, 4)] = $a[0]; return null; }
            if (strpos($n, 'get_') === 0) { $k = substr($n, 4); return isset($this->props[$k]) ? $this->props[$k] : null; }
            throw new BadMethodCallException('WC_Coupon::' . $n . ' not stubbed');
        }
        public function get_usage_count() { return 0; }
        public function update_meta_data($k, $v) { $this->meta[$k] = $v; }
        public function add_meta_data($k, $v, $unique = false) { $this->meta[$k] = $v; }
        public function get_meta($k, $single = true) { return isset($this->meta[$k]) ? $this->meta[$k] : ''; }
        public function save() {
            if (!$this->id) $this->id = count(self::$saved) + 1;
            self::$saved[$this->id] = array('props' => $this->props, 'meta' => $this->meta);
            return $this->id;
        }
    }
    function wc_get_coupon_id_by_code($c) {
        foreach (WC_Coupon::$saved as $id => $x) if (isset($x['props']['code']) && strcasecmp($x['props']['code'], (string) $c) === 0) return $id;
        return 0;
    }
}
if (!function_exists('WC')) {
    function WC() { return isset($GLOBALS['hgs_t_wc']) ? $GLOBALS['hgs_t_wc'] : null; }
}
class HgsTCart { public $codes = array(); public function get_applied_coupons() { return $this->codes; } }

function hgs_t_coupon($dev, $data) {
    WC_Coupon::$saved = array();
    list($st, $d) = hgs_t_me($dev, '198.51.100.40', '/coupon', array_merge(array('opt' => 'c20'), $data));
    $c = null; if ($st === 200 && !empty($d['coupon'])) { $c = new WC_Coupon($d['coupon']); }
    return array($st, $d, $c);
}

hgs_test('coupon: single use, one customer, 30 days, restricted to the email given', function () {
    $dev = 'd0000000000000000e1'; hgs_t_me_ready($dev, 1000);
    list($st, $d, $c) = hgs_t_coupon($dev, array('email' => ' Khach@Example.com '));
    hgs_eq(200, $st, 'ok (' . json_encode($d) . ')'); hgs_assert($c !== null, 'coupon saved');
    hgs_eq(1, $c->get_usage_limit(), 'usage_limit'); hgs_eq(1, $c->get_usage_limit_per_user(), 'usage_limit_per_user');
    hgs_assert(abs((int) $c->get_date_expires() - (time() + 30 * DAY_IN_SECONDS)) < 120, 'expires in 30 days');
    hgs_eq(array('khach@example.com'), $c->get_email_restrictions(), 'email restriction');
    hgs_eq(20000, $c->get_amount(), 'amount'); hgs_eq(200000, $c->get_minimum_amount(), 'minimum order');
    hgs_eq('500', hgs_t_me_row($dev)->xu, '500 xu taken');
    hgs_assert(strpos((string) $c->get_description(), 'khach@example.com') === false, 'email not copied into the description');
}, array('hong-sub-nguoi-choi.php', 'hong-sub-nguoi-choi-2.php', 'hong-sub-dem-khach.php'));

hgs_test('coupon: with a phone number only that phone can check out', function () {
    $dev = 'd0000000000000000e2'; hgs_t_me_ready($dev, 1000);
    list($st, $d, $c) = hgs_t_coupon($dev, array('phone' => '+84 909 123 456'));
    hgs_eq(200, $st, 'ok (' . json_encode($d) . ')');
    hgs_eq('0909123456', $c->get_meta('_hgs_phone'), 'phone kept on the coupon');
    hgs_eq(1, $c->get_usage_limit_per_user(), 'usage_limit_per_user');
    $cart = new HgsTCart(); $cart->codes = array(strtolower($d['coupon'])); $GLOBALS['hgs_t_wc'] = (object) array('cart' => $cart);
    $e = new WP_Error(); do_action('woocommerce_after_checkout_validation', array('billing_phone' => '0911 111 111'), $e);
    hgs_assert($e->get_error_code() !== '', 'another phone is refused at checkout');
    $e = new WP_Error(); do_action('woocommerce_after_checkout_validation', array('billing_phone' => '0909.123.456'), $e);
    hgs_eq('', $e->get_error_code(), 'the same phone passes');
    unset($GLOBALS['hgs_t_wc']);
}, array('hong-sub-nguoi-choi.php', 'hong-sub-nguoi-choi-2.php', 'hong-sub-dem-khach.php'));

hgs_test('coupon: without email or phone still single use, one per customer, 30 days', function () {
    $dev = 'd0000000000000000e3'; hgs_t_me_ready($dev, 1000);
    list($st, $d, $c) = hgs_t_coupon($dev, array());
    hgs_eq(200, $st, 'ok'); hgs_eq(1, $c->get_usage_limit(), 'usage_limit'); hgs_eq(1, $c->get_usage_limit_per_user(), 'usage_limit_per_user');
    hgs_assert((int) $c->get_date_expires() > time() + 29 * DAY_IN_SECONDS, 'expiry');
    hgs_assert(!$c->get_email_restrictions(), 'no email restriction');
}, array('hong-sub-nguoi-choi.php', 'hong-sub-nguoi-choi-2.php', 'hong-sub-dem-khach.php'));

hgs_test('coupon: a wrong email or phone is refused and xu stay', function () {
    $dev = 'd0000000000000000e4'; hgs_t_me_ready($dev, 1000);
    list($st, $d) = hgs_t_coupon($dev, array('email' => 'khong-phai-email'));
    hgs_eq(400, $st, 'bad email refused'); hgs_eq('1000', hgs_t_me_row($dev)->xu, 'xu kept');
    list($st, $d) = hgs_t_coupon($dev, array('phone' => '12345'));
    hgs_eq(400, $st, 'bad phone refused'); hgs_eq('1000', hgs_t_me_row($dev)->xu, 'xu kept');
}, array('hong-sub-nguoi-choi.php', 'hong-sub-nguoi-choi-2.php', 'hong-sub-dem-khach.php'));

hgs_test('coupon: refused for a profile younger than 7 days', function () {
    $dev = 'd0000000000000000e5'; hgs_t_me_ready($dev, 1000); hgs_t_me_set($dev, 'created = UTC_TIMESTAMP() - INTERVAL 2 DAY');
    list($st, $d) = hgs_t_coupon($dev, array('email' => 'khach@example.com'));
    hgs_eq(409, $st, 'refused'); hgs_assert(strpos($d['message'], '7 ngày') !== false, 'says why'); hgs_eq('1000', hgs_t_me_row($dev)->xu, 'xu kept');
}, array('hong-sub-nguoi-choi.php', 'hong-sub-nguoi-choi-2.php', 'hong-sub-dem-khach.php'));
