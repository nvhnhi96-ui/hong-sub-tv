<?php
// Hong Sub - ban goi qua Google Play (WPCode snippet rieng, chay CUNG snippet "Hong Sub VIP - may chu goi VIP").
// 10/12/2026, shop: "mo ban hien tai luon". Ban tren CH Play (Android) mua Goi phan mem / VIP bang thanh toan cua Google:
// app gui "purchase token" len day -> may chu hoi thang Google (Android Publisher API, tai khoan dich vu) xem co that da tra tien
// khong -> tao don (bang don VIP, ma don HSGxxxxxxxxx) -> cap ma nhu don chuyen khoan (hgs_vip_fulfil, bao Zalo nhu cu)
// -> tra ma cho app. Cung mot giao dich goi lai nhieu lan (mat mang, mo lai app) van tra cung mot ma, khong cap them.
// Trang quan tri: Hong Sub VIP > Google Play.
// Cach xac nhan giao dich (10/12/2026): KHONG can khoa bi mat. Google Play bao moi giao dich qua "thong bao thoi gian thuc" (RTDN):
// Play Console > Thiet lap kiem tien > chu de Pub/Sub projects/api-make-451706/topics/hongsub-play, Pub/Sub day thong bao toi
// /vip/gplay-rtdn kem the OIDC do Google ky cho tai khoan dich vu hongsub-gplay@api-make-451706.iam.gserviceaccount.com;
// may chu kiem chu ky bang khoa cong khai cua Google roi ghi nhan "token nay da tra tien". Co dan file JSON tai khoan dich vu
// (khong bat buoc) thi hoi them Android Publisher API nhu cu.

if (!defined('HGS_GPLAY_PKG')) define('HGS_GPLAY_PKG', 'store.honggame.hongsub');
if (!defined('HGS_GPLAY_PUSH_SA')) define('HGS_GPLAY_PUSH_SA', 'hongsub-gplay@api-make-451706.iam.gserviceaccount.com');

if (!function_exists('hgs_gplay_products')) {
    // ma san pham tren Play Console -> goi cua shop (VIP tim theo so ngay trong danh sach goi VIP)
    function hgs_gplay_products() {
        // 15/12/2026, shop: "ok tao combo tren ch play": combo Goi phan mem + VIP (c + so ngay VIP), gia/bat-tat o trang Goi phan mem
        return array('hongsub_phanmem_1nam' => 'sw', 'hongsub_vip_1tuan' => 7, 'hongsub_vip_1thang' => 30, 'hongsub_vip_3thang' => 90, 'hongsub_vip_1nam' => 365, 'hongsub_vip_6thang' => 180,
            'hongsub_combo_1thang' => 'c30', 'hongsub_combo_1nam' => 'c365');
    }
    function hgs_gplay_b64u($s) { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }
    // the truy cap Google (1 gio), tu tai khoan dich vu
    function hgs_gplay_token() {
        $tk = get_transient('hgs_gplay_at');
        if ($tk) return $tk;
        $sa = json_decode((string) get_option('hgs_gplay_sa', ''), true);
        if (!is_array($sa) || empty($sa['client_email']) || empty($sa['private_key'])) return new WP_Error('gplay_nosa', 'Chưa dán tài khoản dịch vụ Google.');
        $now = time();
        $head = hgs_gplay_b64u(json_encode(array('alg' => 'RS256', 'typ' => 'JWT')));
        $claim = hgs_gplay_b64u(json_encode(array('iss' => $sa['client_email'], 'scope' => 'https://www.googleapis.com/auth/androidpublisher',
            'aud' => 'https://oauth2.googleapis.com/token', 'iat' => $now, 'exp' => $now + 3600)));
        $sig = '';
        if (!openssl_sign($head . '.' . $claim, $sig, $sa['private_key'], 'sha256WithRSAEncryption')) return new WP_Error('gplay_key', 'Khóa của tài khoản dịch vụ không đọc được.');
        $r = wp_remote_post('https://oauth2.googleapis.com/token', array('timeout' => 15, 'body' => array(
            'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer', 'assertion' => $head . '.' . $claim . '.' . hgs_gplay_b64u($sig))));
        if (is_wp_error($r)) return $r;
        $j = json_decode(wp_remote_retrieve_body($r), true);
        if (empty($j['access_token'])) return new WP_Error('gplay_auth', 'Google từ chối tài khoản dịch vụ: ' . (isset($j['error_description']) ? $j['error_description'] : wp_remote_retrieve_response_code($r)));
        set_transient('hgs_gplay_at', $j['access_token'], max(60, (int) (isset($j['expires_in']) ? $j['expires_in'] : 3600) - 300));
        return $j['access_token'];
    }
    function hgs_gplay_api($method, $path) {
        $tk = hgs_gplay_token();
        if (is_wp_error($tk)) return $tk;
        $u = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/' . rawurlencode(HGS_GPLAY_PKG) . $path;
        $a = array('timeout' => 15, 'headers' => array('Authorization' => 'Bearer ' . $tk));
        $r = $method === 'POST' ? wp_remote_post($u, $a + array('body' => '{}')) : wp_remote_get($u, $a);
        if (is_wp_error($r)) return $r;
        $code = (int) wp_remote_retrieve_response_code($r);
        $j = json_decode(wp_remote_retrieve_body($r), true);
        if ($code === 401) delete_transient('hgs_gplay_at');
        if ($code >= 300) return new WP_Error('gplay_api', 'Google trả lời ' . $code . (isset($j['error']['message']) ? ': ' . $j['error']['message'] : ''), array('http' => $code));
        return is_array($j) ? $j : array();
    }
    // ---- thong bao thoi gian thuc cua Google Play (qua Pub/Sub), khong can khoa bi mat ----
    function hgs_gplay_b64d($s) { return base64_decode(strtr($s, '-_', '+/') . str_repeat('=', (4 - strlen($s) % 4) % 4)); }
    function hgs_gplay_certs($refresh = false) {
        $c = $refresh ? false : get_transient('hgs_gplay_certs');
        if (is_array($c) && $c) return $c;
        $r = wp_remote_get('https://www.googleapis.com/oauth2/v1/certs', array('timeout' => 10));
        if (is_wp_error($r) || (int) wp_remote_retrieve_response_code($r) !== 200) return array();
        $c = json_decode(wp_remote_retrieve_body($r), true);
        if (!is_array($c)) return array();
        set_transient('hgs_gplay_certs', $c, HOUR_IN_SECONDS);
        return $c;
    }
    // the OIDC do Pub/Sub gui kem: chu ky Google, dung tai khoan dich vu cua shop, dung dia chi nhan, con han
    function hgs_gplay_oidc_ok($auth, $aud) {
        if (stripos($auth, 'bearer ') !== 0) return 'no bearer';
        $jwt = trim(substr($auth, 7));
        $p = explode('.', $jwt);
        if (count($p) !== 3) return 'bad jwt';
        $h = json_decode(hgs_gplay_b64d($p[0]), true); $c = json_decode(hgs_gplay_b64d($p[1]), true);
        if (!is_array($h) || !is_array($c) || ($h['alg'] ?? '') !== 'RS256' || empty($h['kid'])) return 'bad head';
        $certs = hgs_gplay_certs();
        if (!isset($certs[$h['kid']])) $certs = hgs_gplay_certs(true);
        if (!isset($certs[$h['kid']])) return 'unknown kid';
        if (openssl_verify($p[0] . '.' . $p[1], hgs_gplay_b64d($p[2]), $certs[$h['kid']], 'sha256WithRSAEncryption') !== 1) return 'bad sig';
        if (!in_array($c['iss'] ?? '', array('accounts.google.com', 'https://accounts.google.com'), true)) return 'bad iss';
        if (($c['aud'] ?? '') !== $aud) return 'bad aud';
        if ((int) ($c['exp'] ?? 0) < time() - 60) return 'expired';
        if (strtolower($c['email'] ?? '') !== strtolower(HGS_GPLAY_PUSH_SA) || empty($c['email_verified'])) return 'bad email';
        return true;
    }
    function hgs_gplay_rtdn($req) {
        $aud = rest_url('hgs-sub/v1/vip/gplay-rtdn');
        $ok = hgs_gplay_oidc_ok((string) $req->get_header('authorization'), $aud);
        if ($ok !== true) { update_option('hgs_gplay_rtdn_last', gmdate('Y-m-d H:i:s') . ' | từ chối: ' . $ok, false); return new WP_REST_Response(array('ok' => false), 401); }
        $b = $req->get_json_params();
        $d = json_decode((string) base64_decode(isset($b['message']['data']) ? $b['message']['data'] : ''), true);
        if (!is_array($d)) return array('ok' => true);
        if (!empty($d['testNotification'])) { update_option('hgs_gplay_rtdn_last', gmdate('Y-m-d H:i:s') . ' | thông báo thử từ Play Console: OK', false); return array('ok' => true); }
        if (($d['packageName'] ?? '') !== HGS_GPLAY_PKG || empty($d['oneTimeProductNotification'])) return array('ok' => true);
        $n = $d['oneTimeProductNotification'];
        $tok = (string) ($n['purchaseToken'] ?? ''); $sku = (string) ($n['sku'] ?? ''); $type = (int) ($n['notificationType'] ?? 0);
        if ($tok === '' || $sku === '') return array('ok' => true);
        // 1 = da tra tien, 2 = huy (tien chua toi / bi huy)
        set_transient('hgs_gp_n_' . sha1($tok), array('sku' => $sku, 'type' => $type, 't' => time()), 30 * DAY_IN_SECONDS);
        update_option('hgs_gplay_rtdn_last', gmdate('Y-m-d H:i:s') . ' | ' . $sku . ' | ' . ($type === 1 ? 'đã trả tiền' : ($type === 2 ? 'đã hủy' : 'loại ' . $type)), false);
        return array('ok' => true);
    }
    // giao dich nay Google da bao "da tra tien" chua (cho toi ~8 giay)
    function hgs_gplay_rtdn_state($tok, $pid) {
        for ($i = 0; $i < 9; $i++) {
            $n = get_transient('hgs_gp_n_' . sha1($tok));
            if (is_array($n)) {
                if ($n['sku'] !== $pid) return 'bad';
                if ((int) $n['type'] === 1) return 'paid';
                if ((int) $n['type'] === 2) return 'canceled';
            }
            if ($i < 8) sleep(1);
        }
        return 'wait';
    }
    // ket qua cua mot don da cap ma (giong /vip/order)
    function hgs_gplay_done($row) {
        global $wpdb;
        if (function_exists('hgs_combo_is') && hgs_combo_is($row->plan)) {   // combo: ma VIP + ma Goi phan mem cua may nay
            $c = $wpdb->get_row($wpdb->prepare("SELECT * FROM " . hgs_vip_table() . " WHERE code=%s", $row->code));
            $s = $wpdb->get_row($wpdb->prepare("SELECT * FROM " . hgs_sw_table() . " WHERE dev=%s AND off=0 AND trial=0 ORDER BY id DESC LIMIT 1", $row->dev));
            return array('ok' => true, 'status' => 'done', 'kind' => 'combo', 'code' => $row->code, 'until' => ($c && $c->expires) ? strtotime($c->expires . ' UTC') : 0,
                'swcode' => $s ? $s->code : '', 'swuntil' => ($s && $s->expires) ? strtotime($s->expires . ' UTC') : 0);
        }
        if (hgs_sw_is_plan($row->plan)) {
            $c = $wpdb->get_row($wpdb->prepare("SELECT * FROM " . hgs_sw_table() . " WHERE code=%s", $row->code));
            return array('ok' => true, 'status' => 'done', 'kind' => 'sw', 'code' => $row->code, 'until' => ($c && $c->expires) ? strtotime($c->expires . ' UTC') : 0);
        }
        $c = $wpdb->get_row($wpdb->prepare("SELECT * FROM " . hgs_vip_table() . " WHERE code=%s", $row->code));
        return array('ok' => true, 'status' => 'done', 'kind' => '', 'code' => $row->code, 'until' => ($c && $c->expires) ? strtotime($c->expires . ' UTC') : 0);
    }
    // app: {dev, product, token, order}
    function hgs_gplay_claim($req) {
        global $wpdb;
        if (!function_exists('hgs_vip_fulfil')) return new WP_Error('vip_busy', 'Máy chủ VIP chưa sẵn sàng, thử lại sau.', array('status' => 503));
        if (get_option('hgs_gplay_on', '1') !== '1') return hgs_vip_err('vip_nobuy', 'Tạm thời chưa mua được qua Google Play, thử lại sau.', 409);
        $ipk = 'hgs_gplay_' . md5(hgs_vip_ip());
        if ((int) get_transient($ipk) >= 40) return hgs_vip_err('vip_limit', 'Thử lại sau ít phút.', 429);
        set_transient($ipk, (int) get_transient($ipk) + 1, HOUR_IN_SECONDS);
        $dev = substr(preg_replace('/[^a-zA-Z0-9]/', '', (string) $req->get_param('dev')), 0, 40);
        $pid = (string) $req->get_param('product');
        $tok = (string) $req->get_param('token');
        $map = hgs_gplay_products();
        if (strlen($dev) < 8 || !isset($map[$pid]) || strlen($tok) < 20 || strlen($tok) > 1000 || !preg_match('/^[A-Za-z0-9._\-]+$/', $tok)) return hgs_vip_err('vip_input', 'Thiếu thông tin giao dịch.', 400);
        $o = hgs_vip_order_table();
        // giao dich nay da cap ma roi: tra lai dung ma do
        $tref = 'gpt:' . sha1($tok);
        $row = $wpdb->get_row($wpdb->prepare("SELECT * FROM $o WHERE ref=%s OR ref LIKE %s LIMIT 1", $tref, $wpdb->esc_like($tref) . '%'));
        if ($row && (int) $row->status === 1 && $row->code !== '') {
            if ($row->dev !== $dev) return hgs_vip_err('vip_device', 'Giao dịch này đã bật cho máy khác. Nhắn nhóm Telegram Hóng Sub (t.me/honggamesub).', 403);
            return hgs_gplay_done($row);
        }
        // hoi Google: co tai khoan dich vu (khoa JSON) thi hoi API; khong thi dua vao thong bao thoi gian thuc Google da gui
        $sa = json_decode((string) get_option('hgs_gplay_sa', ''), true);
        if (!is_array($sa) || empty($sa['private_key'])) {
            $rs = hgs_gplay_rtdn_state($tok, $pid);
            if ($rs === 'wait') return array('ok' => true, 'status' => 'wait');
            if ($rs !== 'paid') return hgs_vip_err('gplay_bad', 'Google báo giao dịch này chưa trả tiền hoặc đã hủy.', 403);
            $p = array('purchaseState' => 0, 'orderId' => (string) $req->get_param('order'), 'acknowledgementState' => 1);   // app "dung het" giao dich = bao Google da giao hang
        } else
        $p = hgs_gplay_api('GET', '/purchases/products/' . rawurlencode($pid) . '/tokens/' . rawurlencode($tok));
        if (is_wp_error($p)) {
            update_option('hgs_gplay_last', gmdate('Y-m-d H:i:s') . ' | ' . $pid . ' | ' . $p->get_error_message(), false);
            $d = $p->get_error_data();
            if (is_array($d) && isset($d['http']) && in_array($d['http'], array(400, 404, 410), true)) return hgs_vip_err('gplay_bad', 'Google không xác nhận giao dịch này.', 403);
            return hgs_vip_err('vip_busy', 'Chưa kiểm tra được với Google, Hóng Sub sẽ tự thử lại.', 503);
        }
        $st = isset($p['purchaseState']) ? (int) $p['purchaseState'] : -1;
        if ($st === 2) return array('ok' => true, 'status' => 'wait');
        if ($st !== 0) return hgs_vip_err('gplay_bad', 'Giao dịch đã bị hủy hoặc hoàn tiền.', 403);
        $acc = isset($p['obfuscatedExternalAccountId']) ? (string) $p['obfuscatedExternalAccountId'] : '';
        if ($acc !== '' && $acc !== $dev) return hgs_vip_err('vip_device', 'Giao dịch này mua cho máy khác.', 403);
        $gorder = substr(preg_replace('/[^A-Za-z0-9.\-]/', '', isset($p['orderId']) ? (string) $p['orderId'] : (string) $req->get_param('order')), 0, 30);
        $test = isset($p['purchaseType']) && (int) $p['purchaseType'] === 0;   // tai khoan thu cua Play Console
        // goi tuong ung
        if ($map[$pid] === 'sw') { hgs_sw_table(); $pl = hgs_sw_plan(); }
        elseif (is_string($map[$pid]) && $map[$pid][0] === 'c') {   // combo: tim combo dang ban co so ngay VIP nay
            $pl = null; hgs_sw_table();
            if (function_exists('hgs_combo_plans')) foreach (hgs_combo_plans() as $x) if ((int) $x['days'] === (int) substr($map[$pid], 1)) { $pl = $x; break; }
            if (!$pl) return hgs_vip_err('vip_input', 'Combo này đã đổi, nhắn nhóm Telegram Hóng Sub (t.me/honggamesub) để được bật.', 409);
        }
        else {
            $pl = null;
            foreach (hgs_vip_plans() as $x) if ((int) $x['days'] === (int) $map[$pid] && empty($x['cau']) && empty($x['hours'])) { $pl = $x; break; }
            if (!$pl) return hgs_vip_err('vip_input', 'Gói này đã đổi, nhắn nhóm Telegram Hóng Sub (t.me/honggamesub) để được bật.', 409);
        }
        $amount = hgs_vip_amount($pl['price']);
        $ref = substr($tref . ' ' . $gorder . ($test ? ' TEST' : ''), 0, 80);
        // tao don (bang don VIP, ma HSG...) roi cap ma; hai lan goi cung luc: chi mot lan tao duoc (khoa theo giao dich)
        $lock = 'hgs_gplay_lk_' . md5($tref);
        if (get_transient($lock)) return array('ok' => true, 'status' => 'wait');
        set_transient($lock, 1, 60);
        $row = $wpdb->get_row($wpdb->prepare("SELECT * FROM $o WHERE ref LIKE %s LIMIT 1", $wpdb->esc_like($tref) . '%'));
        if (!$row) {
            $id = 0;
            for ($try = 0; $try < 8 && !$id; $try++) {
                $pay = 'HSG' . random_int(100000000, 999999999);
                if ($wpdb->insert($o, array('token' => wp_generate_password(32, false, false), 'pay' => $pay, 'dev' => $dev, 'plan' => $pl['name'], 'days' => (int) $pl['days'], 'amount' => $amount,
                    'lim' => (int) $pl['lim'], 'hint' => (int) $pl['hint'], 'quota' => 0, 'phone' => '', 'ip' => hgs_vip_ip(), 'created' => gmdate('Y-m-d H:i:s'), 'ref' => $ref))) $id = (int) $wpdb->insert_id;
            }
            if (!$id) { delete_transient($lock); return hgs_vip_err('vip_busy', 'Chưa tạo được đơn, Hóng Sub sẽ tự thử lại.', 500); }
            $row = $wpdb->get_row($wpdb->prepare("SELECT * FROM $o WHERE id=%d", $id));
        }
        if ((int) $row->status !== 1 || $row->code === '') {
            hgs_vip_fulfil($row, $amount, $ref);
            $row = $wpdb->get_row($wpdb->prepare("SELECT * FROM $o WHERE id=%d", $row->id));
        }
        delete_transient($lock);
        if (!$row || $row->code === '') return hgs_vip_err('vip_busy', 'Chưa cấp được mã, Hóng Sub sẽ tự thử lại.', 500);
        // bao Google: shop da giao hang (khong bao thi 3 ngay sau Google tu hoan tien). App cung "dung het" giao dich de mua lai duoc.
        if (isset($p['acknowledgementState']) && (int) $p['acknowledgementState'] === 0) hgs_gplay_api('POST', '/purchases/products/' . rawurlencode($pid) . '/tokens/' . rawurlencode($tok) . ':acknowledge');
        update_option('hgs_gplay_last', gmdate('Y-m-d H:i:s') . ' | ' . $pid . ' | OK ' . $row->pay . ' ' . $gorder . ($test ? ' (thử)' : ''), false);
        return hgs_gplay_done($row);
    }
}

add_action('rest_api_init', function () {
    register_rest_route('hgs-sub/v1', '/vip/gplay', array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => 'hgs_gplay_claim'));
    register_rest_route('hgs-sub/v1', '/vip/gplay-rtdn', array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => 'hgs_gplay_rtdn'));
});

// ---------------- Trang quan tri: Hong Sub VIP > Google Play ----------------
add_action('admin_menu', function () {
    add_submenu_page('hgs-vip', 'Google Play', 'Google Play', 'manage_options', 'hgs-gplay', function () {
        global $wpdb;
        if (!current_user_can('manage_options')) return;
        $sa = json_decode((string) get_option('hgs_gplay_sa', ''), true);
        $email = is_array($sa) && !empty($sa['client_email']) ? $sa['client_email'] : '';
        echo '<div class="wrap"><h1>Hóng Sub: bán qua Google Play</h1>';
        if (isset($_GET['msg'])) echo '<div class="notice notice-info"><p>' . esc_html(wp_unslash($_GET['msg'])) . '</p></div>';
        echo '<p>Bản Hóng Sub trên CH Play bán Gói phần mềm và VIP bằng thanh toán của Google. Máy chủ hỏi thẳng Google xem giao dịch có thật rồi mới cấp mã (đơn có mã <b>HSG…</b> trong danh sách đơn VIP, Zalo báo như đơn chuyển khoản).</p>';
        echo '<p>Sản phẩm trên Play Console (loại "Sản phẩm một lần"): <code>hongsub_phanmem_1nam</code>, <code>hongsub_vip_1thang</code>, <code>hongsub_vip_3thang</code>, <code>hongsub_vip_1nam</code>.</p>';
        echo '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '">' . wp_nonce_field('hgs_gplay', '_wpnonce', true, false) . '<input type="hidden" name="action" value="hgs_gplay">';
        echo '<p><label><input type="checkbox" name="on" value="1"' . checked(get_option('hgs_gplay_on', '1'), '1', false) . '> Đang bán qua Google Play</label></p>';
        echo '<h2>Thông báo giao dịch từ Google Play</h2><p>Không cần khóa bí mật: Google Play báo từng giao dịch qua Pub/Sub (chủ đề <code>projects/api-make-451706/topics/hongsub-play</code>) tới <code>' . esc_html(rest_url('hgs-sub/v1/vip/gplay-rtdn')) . '</code>, máy chủ kiểm chữ ký của Google rồi mới bật gói.</p>';
        echo '<p>Thông báo gần nhất: <code>' . esc_html((string) get_option('hgs_gplay_rtdn_last', '(chưa có)')) . '</code></p>';
        echo '<h2>Tài khoản dịch vụ Google (không bắt buộc)</h2><p>' . ($email ? 'Đang dùng: <code>' . esc_html($email) . '</code>' : 'Chưa có (không sao, đang dùng thông báo ở trên).') . '</p>';
        echo '<p>Có dán file JSON của tài khoản dịch vụ thì máy chủ hỏi thêm Google qua API. Để trống nếu không đổi.</p>';
        echo '<textarea name="sa" rows="6" style="width:100%;font-family:monospace" placeholder="{&quot;type&quot;: &quot;service_account&quot;, ...}"></textarea>';
        echo '<p><button class="button button-primary" name="do" value="save">Lưu</button> <button class="button" name="do" value="test">Kiểm tra kết nối Google</button></p></form>';
        echo '<p>Lần gần nhất: <code>' . esc_html((string) get_option('hgs_gplay_last', '(chưa có)')) . '</code></p>';
        $o = $wpdb->prefix . 'hgs_vip_order';
        $rows = $wpdb->get_results("SELECT * FROM $o WHERE pay LIKE 'HSG%' ORDER BY id DESC LIMIT 30");
        echo '<h2>Đơn Google Play gần đây</h2><table class="widefat striped"><thead><tr><th>Mã đơn</th><th>Gói</th><th>Số tiền</th><th>Mã cấp</th><th>Lúc (giờ VN)</th><th>Google</th></tr></thead><tbody>';
        foreach ((array) $rows as $r) {
            $g = trim(substr((string) $r->ref, 45));
            echo '<tr><td>' . esc_html($r->pay) . '</td><td>' . esc_html($r->plan) . '</td><td>' . esc_html(hgs_vip_zalo_tien($r->amount)) . '</td><td><code>' . esc_html($r->code) . '</code></td><td>'
                . esc_html(wp_date('H:i d/m/Y', strtotime($r->created . ' UTC'), new DateTimeZone('Asia/Ho_Chi_Minh'))) . '</td><td>' . esc_html($g) . '</td></tr>';
        }
        if (!$rows) echo '<tr><td colspan="6">Chưa có đơn.</td></tr>';
        echo '</tbody></table></div>';
    });
}, 20);
add_action('admin_post_hgs_gplay', function () {
    if (!current_user_can('manage_options')) wp_die('no');
    check_admin_referer('hgs_gplay');
    update_option('hgs_gplay_on', empty($_POST['on']) ? '0' : '1', false);
    $msg = 'Đã lưu.';
    $raw = trim(wp_unslash(isset($_POST['sa']) ? (string) $_POST['sa'] : ''));
    if ($raw !== '') {
        $sa = json_decode($raw, true);
        if (!is_array($sa) || empty($sa['client_email']) || empty($sa['private_key'])) $msg = 'File JSON không đúng (cần client_email và private_key). Chưa đổi tài khoản dịch vụ.';
        else { update_option('hgs_gplay_sa', wp_json_encode(array('client_email' => $sa['client_email'], 'private_key' => $sa['private_key'])), false); delete_transient('hgs_gplay_at'); }
    }
    if (isset($_POST['do']) && $_POST['do'] === 'test') {
        delete_transient('hgs_gplay_at');
        $tk = hgs_gplay_token();
        if (is_wp_error($tk)) $msg = 'Lỗi: ' . $tk->get_error_message();
        else {
            $p = hgs_gplay_api('GET', '/purchases/products/hongsub_vip_1thang/tokens/kiemtraketnoi0000000000');
            $d = is_wp_error($p) ? $p->get_error_data() : null;
            $h = is_array($d) && isset($d['http']) ? (int) $d['http'] : 0;
            if (!is_wp_error($p) || in_array($h, array(400, 404, 410), true)) $msg = 'Kết nối Google tốt: máy chủ hỏi được Google về giao dịch.';
            elseif ($h === 401 || $h === 403) $msg = 'Đăng nhập Google được, nhưng tài khoản dịch vụ chưa được cấp quyền trong Play Console (Người dùng và quyền: "Xem dữ liệu tài chính" và "Quản lý đơn hàng"). Quyền mới có thể mất vài giờ mới có hiệu lực. (' . $p->get_error_message() . ')';
            else $msg = 'Lỗi: ' . $p->get_error_message();
        }
    }
    wp_safe_redirect(add_query_arg(array('page' => 'hgs-gplay', 'msg' => rawurlencode($msg)), admin_url('admin.php')));
    exit;
});
