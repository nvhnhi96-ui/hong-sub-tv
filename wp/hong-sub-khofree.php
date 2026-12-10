<?php
// Hong Sub - Thu vien Viet hoa: vai game mien phi, con lai danh cho VIP (WPCode snippet rieng, chay CUNG snippet
// "Hong Sub VIP - may chu goi VIP"). 10/12/2026, shop: "gioi han thu vien game viet hoa khi chua len VIP ... mien phi theo
// game, chon 1 vai game mien phi".
// App hoi /vip/khofree (GET): danh sach game mien phi. Chua co VIP thi chi cac game nay lay cau dich san tu thu vien;
// game khac van dich binh thuong (ma AI / may dich mien phi), chi khong lay cau cua thu vien. iPhone: khong gioi han.
// Trang quan tri: Hong Sub VIP > Thu vien mien phi.

if (!function_exists('hgs_kho_free_games')) {
    function hgs_kho_free_games() {
        $v = get_option('hgs_kho_free', null);
        if (!is_array($v)) $v = array('007 First Light', 'Mortal Shell II');
        return array_values(array_filter(array_map('strval', $v), function ($x) { return trim($x) !== ''; }));
    }
    function hgs_kho_free_api() {
        $r = new WP_REST_Response(array('ok' => true, 'games' => hgs_kho_free_games()));
        $r->header('Cache-Control', 'no-store, max-age=0');
        $r->header('Access-Control-Allow-Origin', '*');
        return $r;
    }
}

add_action('rest_api_init', function () {
    register_rest_route('hgs-sub/v1', '/vip/khofree', array('methods' => 'GET', 'permission_callback' => '__return_true', 'callback' => 'hgs_kho_free_api'));
});

add_action('admin_menu', function () {
    add_submenu_page('hgs-vip', 'Thư viện miễn phí', 'Thư viện miễn phí', 'manage_options', 'hgs-khofree', function () {
        if (!current_user_can('manage_options')) return;
        $free = hgs_kho_free_games();
        // cac game dang co trong thu vien (danh sach /tm/games cua snippet kho dich chung), nhieu cau truoc
        $games = array();
        $res = rest_do_request(new WP_REST_Request('GET', '/hgs-sub/v1/tm/games'));
        if (!$res->is_error()) foreach ((array) $res->get_data() as $g) {
            $n = is_array($g) ? (string) ($g['name'] ?? $g['g'] ?? '') : '';
            if ($n !== '' && (int) ($g['n'] ?? 0) >= 1000) $games[$n] = (int) $g['n'];
        }
        foreach ($free as $f) if (!isset($games[$f])) $games[$f] = 0;
        echo '<div class="wrap"><h1>Thư viện Việt hóa: game miễn phí</h1>';
        if (isset($_GET['msg'])) echo '<div class="notice notice-success"><p>' . esc_html(wp_unslash($_GET['msg'])) . '</p></div>';
        echo '<p>Khách <b>chưa có VIP</b> chỉ dùng thư viện (câu dịch sẵn hiện ngay) của các game được đánh dấu dưới đây. Game khác vẫn dịch bình thường bằng mã AI hoặc máy dịch miễn phí, trong app hiện nhãn <b>VIP</b> và lời mời mua VIP. Có VIP thì dùng toàn bộ thư viện. Bản iPhone không giới hạn (chưa bán VIP).</p>';
        echo '<p>App cập nhật danh sách này khi mở và mỗi 30 phút.</p>';
        echo '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '">' . wp_nonce_field('hgs_khofree', '_wpnonce', true, false) . '<input type="hidden" name="action" value="hgs_khofree">';
        echo '<table class="widefat striped" style="max-width:640px"><thead><tr><th style="width:90px">Miễn phí</th><th>Game</th><th>Số câu trong thư viện</th></tr></thead><tbody>';
        foreach ($games as $n => $c) {
            echo '<tr><td><input type="checkbox" name="g[]" value="' . esc_attr($n) . '"' . (in_array($n, $free, true) ? ' checked' : '') . '></td><td>' . esc_html($n) . '</td><td>' . ($c ? esc_html(number_format($c, 0, ',', '.')) : '–') . '</td></tr>';
        }
        echo '</tbody></table>';
        echo '<p>Thêm game khác (mỗi dòng một tên, đúng tên như trong app):<br><textarea name="more" rows="3" style="width:100%;max-width:640px"></textarea></p>';
        echo '<p><button class="button button-primary">Lưu</button></p></form></div>';
    });
}, 21);
add_action('admin_post_hgs_khofree', function () {
    if (!current_user_can('manage_options')) wp_die('no');
    check_admin_referer('hgs_khofree');
    $g = isset($_POST['g']) && is_array($_POST['g']) ? array_map(function ($x) { return sanitize_text_field(wp_unslash($x)); }, $_POST['g']) : array();
    foreach (preg_split('/\r?\n/', (string) wp_unslash($_POST['more'] ?? '')) as $x) { $x = sanitize_text_field($x); if ($x !== '') $g[] = $x; }
    $g = array_values(array_unique(array_filter($g)));
    update_option('hgs_kho_free', $g, false);
    wp_safe_redirect(add_query_arg(array('page' => 'hgs-khofree', 'msg' => rawurlencode('Đã lưu: ' . ($g ? implode(', ', $g) : 'không game nào miễn phí'))), admin_url('admin.php')));
    exit;
});
