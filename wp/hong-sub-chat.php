<?php
/**
 * Hong Sub - Ket ban va chat (WPCode snippet "Hong Sub - Chat game thu", PHP, everywhere)
 * Shop 13/12/2026: "có chức năng kết bạn, chat", "Làm chat trên Cloudflare".
 *
 * The chat itself runs on Cloudflare (worker hongsub-chat, chat/ in the repo). This snippet only:
 *  - POST /wp-json/hgs-sub/v1/me/chat {dev}: signs a pass for the device's player (pid, name, picture, frame, gold),
 *    valid 12 hours, with the key in option hgs_chat_key (the same key is the worker's secret KEY);
 *  - the admin page Hóng Sub VIP > Chat game thủ: reports from players, ban or unban a player from chat.
 * 15/12/2026 (shop: "tạo thêm chỗ chat chung"): the same page runs Chat chung, one room for every player: the shop's note
 * on top, turn the room off, hide a message (3 reports from players hide it by themselves), keep a player out of the room.
 * Needs snippets "Nguoi choi" and "Nguoi choi 3".
 */
function hgs_chat_boot() {
if (defined('HGS_CHAT_ON')) return; define('HGS_CHAT_ON', 1);
if (!function_exists('hgs_me_table') || !function_exists('hgs_me3_pid')) return;

function hgs_chat_key() {
    $k = (string) get_option('hgs_chat_key', '');
    if (strlen($k) < 32) { $k = wp_generate_password(40, false, false); update_option('hgs_chat_key', $k, false); }
    return $k;
}
function hgs_chat_base() { $u = (string) get_option('hgs_chat_url', ''); return $u ? rtrim($u, '/') : 'https://hongsub-chat.nvhnhi96.workers.dev'; }
function hgs_chat_b64u($s) { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }

function hgs_chat_rest(WP_REST_Request $q) {
    global $wpdb;
    $j = $q->get_json_params(); if (!is_array($j)) $j = array();
    $dev = hgs_me_dev($j); if (!$dev) return hgs_me_err('me_bad', 'Thiếu mã máy.', 400);
    if (get_option('hgs_chat_off') === '1') return hgs_me_err('chat_off', 'Chat đang tạm nghỉ, quay lại sau nhé.', 503);
    $r = hgs_me_get_row($dev, true); if (is_wp_error($r)) return $r;
    $r = $wpdb->get_row($wpdb->prepare("SELECT * FROM " . hgs_me_table() . " WHERE dev=%s", $dev));
    if (!$r) return hgs_me_err('me_bad', 'Thiếu mã máy.', 400);
    $vip = function_exists('hgs_me3_is_vip') && hgs_me3_is_vip($dev) ? 1 : 0;
    $pid = hgs_me3_pid($dev, $r->pid);
    $body = hgs_chat_b64u(wp_json_encode(array('p' => $pid, 'n' => (string) $r->name, 'a' => $r->av ? $r->av : 'pad', 'i' => hgs_me3_pic_url($r),
        'f' => hgs_me3_frame_show($r, $vip), 'g' => $vip, 'e' => time() + 12 * HOUR_IN_SECONDS)));
    $sig = hgs_chat_b64u(hash_hmac('sha256', $body, hgs_chat_key(), true));
    $base = hgs_chat_base();
    return array('ok' => true, 'pid' => $pid, 'ws' => preg_replace('#^http#', 'ws', $base) . '/ws', 't' => $body . '.' . $sig, 'max' => 500);
}
add_action('rest_api_init', function () {
    register_rest_route('hgs-sub/v1', '/me/chat', array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => 'hgs_chat_rest'));
    // the chat server asks whether a key it was given is ours (only the key's hash is sent; answer yes or no)
    register_rest_route('hgs-sub/v1', '/me/chat-link', array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => function (WP_REST_Request $q) {
        $j = $q->get_json_params(); $h = is_array($j) && isset($j['h']) ? strtolower((string) $j['h']) : '';
        return array('ok' => strlen($h) === 64 && hash_equals(hash('sha256', hgs_chat_key()), $h));
    }));
});
// give the chat server our key once (it keeps it only after checking with /me/chat-link), so nobody copies the key by hand
function hgs_chat_link() {
    $res = wp_remote_post(hgs_chat_base() . '/link', array('timeout' => 20, 'headers' => array('Content-Type' => 'application/json'), 'body' => wp_json_encode(array('key' => hgs_chat_key()))));
    if (is_wp_error($res)) return array('ok' => false, 'error' => $res->get_error_message());
    $d = json_decode(wp_remote_retrieve_body($res), true);
    return is_array($d) ? $d : array('ok' => false, 'error' => 'HTTP ' . wp_remote_retrieve_response_code($res));
}

function hgs_chat_admin_call($path, $body = null) {
    $u = hgs_chat_base() . $path . (strpos($path, '?') === false ? '?' : '&') . 'key=' . rawurlencode(hgs_chat_key());
    $a = array('timeout' => 15, 'headers' => array('Content-Type' => 'application/json'));
    $res = $body === null ? wp_remote_get($u, $a) : wp_remote_post($u, $a + array('body' => wp_json_encode($body)));
    if (is_wp_error($res)) return array('ok' => false, 'error' => $res->get_error_message());
    $d = json_decode(wp_remote_retrieve_body($res), true);
    return is_array($d) ? $d : array('ok' => false, 'error' => 'HTTP ' . wp_remote_retrieve_response_code($res));
}
add_action('admin_post_hgs_chat', function () {
    if (!current_user_can('manage_options')) wp_die('no');
    check_admin_referer('hgs_chat');
    $do = isset($_POST['do']) ? sanitize_key($_POST['do']) : '';
    $pid = isset($_POST['pid']) ? preg_replace('/[^a-f0-9]/', '', (string) $_POST['pid']) : '';
    $msg = '';
    if ($do === 'ban' || $do === 'unban') { $r = hgs_chat_admin_call('/admin/ban', array('pid' => $pid, 'on' => $do === 'ban' ? 1 : 0)); $msg = !empty($r['ok']) ? ($do === 'ban' ? 'Đã cấm chat.' : 'Đã bỏ cấm.') : 'Lỗi: ' . (isset($r['error']) ? $r['error'] : ''); }
    if ($do === 'done' || $do === 'open') { hgs_chat_admin_call('/admin/ban', array('rep' => (int) $_POST['rep'], 'st' => $do === 'done' ? 1 : 0)); $msg = 'Đã lưu.'; }
    if ($do === 'rdel' || $do === 'rback') { hgs_chat_admin_call('/admin/ban', array('rdel' => (int) $_POST['rep'], 'on' => $do === 'rdel' ? 1 : 0)); $msg = $do === 'rdel' ? 'Đã ẩn tin nhắn.' : 'Đã hiện lại tin nhắn.'; }
    if ($do === 'mute' || $do === 'unmute') { $mins = $do === 'mute' ? max(10, min(43200, (int) (isset($_POST['mins']) ? $_POST['mins'] : 1440))) : 0; hgs_chat_admin_call('/admin/ban', array('mute' => $pid, 'mins' => $mins)); $msg = $do === 'mute' ? 'Đã khóa chat chung của game thủ này.' : 'Đã mở lại chat chung cho game thủ này.'; }
    if ($do === 'roomoff' || $do === 'roomon') { hgs_chat_admin_call('/admin/ban', array('roomoff' => $do === 'roomoff' ? 1 : 0)); $msg = $do === 'roomoff' ? 'Đã tắt chat chung.' : 'Đã bật chat chung.'; }
    if ($do === 'pin') { hgs_chat_admin_call('/admin/ban', array('pin' => sanitize_textarea_field(wp_unslash(isset($_POST['pin']) ? $_POST['pin'] : '')))); $msg = 'Đã lưu lời nhắn của shop.'; }
    if ($do === 'off' || $do === 'on') { update_option('hgs_chat_off', $do === 'off' ? '1' : '0', false); $msg = $do === 'off' ? 'Đã tắt chat.' : 'Đã bật chat.'; }
    wp_safe_redirect(admin_url('admin.php?page=hgs-chat&msg=' . rawurlencode($msg))); exit;
});
add_action('admin_menu', function () {
    add_submenu_page('hgs-vip', 'Chat game thủ', 'Chat game thủ', 'manage_options', 'hgs-chat', function () {
        if (!current_user_can('manage_options')) return;
        $f = function ($do, $label, $pid = '', $rep = 0, $extra = '') {
            return '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '" style="display:inline">' . wp_nonce_field('hgs_chat', '_wpnonce', true, false)
                . '<input type="hidden" name="action" value="hgs_chat"><input type="hidden" name="do" value="' . esc_attr($do) . '"><input type="hidden" name="pid" value="' . esc_attr($pid) . '"><input type="hidden" name="rep" value="' . (int) $rep . '">' . $extra
                . '<button class="button button-small">' . esc_html($label) . '</button></form> ';
        };
        echo '<div class="wrap"><h1>Hóng Sub - Chat game thủ</h1>';
        if (!empty($_GET['msg'])) echo '<div class="notice notice-info"><p>' . esc_html(wp_unslash(rawurldecode($_GET['msg']))) . '</p></div>';
        $off = get_option('hgs_chat_off') === '1';
        echo '<p>Khách kết bạn bằng mã game thủ và chỉ nhắn được cho bạn bè. Link và số điện thoại trong tin nhắn bị che, từ tục bị thay bằng dấu *. Khách chặn và báo được người khác; báo hiện ở đây.</p>';
        echo '<p>Chat đang ' . ($off ? '<b>tắt</b> ' . $f('on', 'Bật lại') : '<b>bật</b> ' . $f('off', 'Tạm tắt chat')) . '</p>';
        $d = hgs_chat_admin_call('/admin/reports');
        if (empty($d['ok']) && isset($d['error']) && $d['error'] === 'nokey') { $l = hgs_chat_link(); $d = hgs_chat_admin_call('/admin/reports'); if (!empty($l['ok'])) echo '<div class="notice notice-success"><p>Đã kết nối máy chủ chat.</p></div>'; }
        if (empty($d['ok'])) { echo '<div class="notice notice-error"><p>Chưa kết nối được máy chủ chat: ' . esc_html(isset($d['error']) ? $d['error'] : '') . '</p></div></div>'; return; }
        $s = isset($d['stats']) ? $d['stats'] : array();
        echo '<p>' . (int) $s['users'] . ' game thủ đã mở chat, ' . (int) $s['pairs'] . ' cặp bạn bè, ' . (int) $s['msgs'] . ' tin nhắn đang lưu (tin cũ hơn 90 ngày tự xóa).</p>';
        echo '<h2>Báo cáo</h2><table class="widefat striped"><thead><tr><th>Lúc</th><th>Người bị báo</th><th>Tin nhắn</th><th>Lý do</th><th>Người báo</th><th></th></tr></thead><tbody>';
        $bans = array(); foreach ((array) $d['bans'] as $b) $bans[$b['pid']] = 1;
        foreach ((array) $d['reports'] as $r) {
            $who = $r['who'];
            echo '<tr' . ($r['st'] ? ' style="opacity:.55"' : '') . '><td>' . esc_html(wp_date('d/m H:i', (int) ($r['at'] / 1000))) . '</td><td><b>' . esc_html($who['name']) . '</b><br><small>' . esc_html($r['pid']) . '</small></td><td>' . (!empty($r['room']) ? '<small style="color:#b26200">Chat chung</small><br>' : '') . esc_html($r['x']) . '</td><td>' . esc_html($r['why']) . '</td><td>' . esc_html($r['byWho']['name']) . '</td><td>'
                . (isset($bans[$r['pid']]) ? $f('unban', 'Bỏ cấm', $r['pid']) : $f('ban', 'Cấm chat', $r['pid'])) . ($r['st'] ? $f('open', 'Mở lại', '', $r['id']) : $f('done', 'Đã xem', '', $r['id'])) . '</td></tr>';
        }
        if (empty($d['reports'])) echo '<tr><td colspan="6">Chưa có báo cáo.</td></tr>';
        echo '</tbody></table><h2>Đang bị cấm chat</h2><p>';
        foreach ((array) $d['bans'] as $b) echo esc_html($b['name']) . ' (' . esc_html($b['pid']) . ') ' . $f('unban', 'Bỏ cấm', $b['pid']) . '<br>';
        if (empty($d['bans'])) echo 'Không có ai.';
        echo '</p>';
        // ---- Chat chung
        $rm = hgs_chat_admin_call('/admin/room');
        echo '<h2 id="chat-chung">Chat chung</h2>';
        if (empty($rm['ok'])) { echo '<p>Chat chung sẽ có ở đây sau khi máy chủ chat được cập nhật bản mới.</p></div>'; return; }
        echo '<p>Phòng chat cho mọi game thủ. Link, số điện thoại và từ tục bị che như chat riêng. Mỗi người gửi tối đa 1 tin mỗi 4 giây. Tin bị 3 người báo sẽ tự ẩn. Khách chặn ai thì không thấy tin của người đó nữa.</p>';
        echo '<p>Chat chung đang ' . (!empty($rm['off']) ? '<b>tắt</b> ' . $f('roomon', 'Bật lại') : '<b>bật</b> (' . (int) $rm['n'] . ' người đang ở trong phòng) ' . $f('roomoff', 'Tạm tắt chat chung')) . '</p>';
        echo '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '">' . wp_nonce_field('hgs_chat', '_wpnonce', true, false) . '<input type="hidden" name="action" value="hgs_chat"><input type="hidden" name="do" value="pin">'
            . '<p><b>Lời nhắn của shop</b> (hiện trên đầu phòng, để trống là không hiện):<br><textarea name="pin" rows="2" maxlength="300" style="width:100%;max-width:640px">' . esc_textarea((string) $rm['pin']) . '</textarea><br><button class="button">Lưu lời nhắn</button></p></form>';
        if (!empty($rm['muted'])) { echo '<p><b>Đang bị khóa chat chung:</b><br>'; foreach ($rm['muted'] as $u) echo esc_html($u['name']) . ' (' . esc_html($u['pid']) . '), tới ' . esc_html(wp_date('d/m H:i', (int) ($u['until'] / 1000))) . ' ' . $f('unmute', 'Mở lại', $u['pid']) . '<br>'; echo '</p>'; }
        echo '<table class="widefat striped"><thead><tr><th>Lúc</th><th>Game thủ</th><th>Tin nhắn</th><th>Báo</th><th></th></tr></thead><tbody>';
        $mute = function ($pid) use ($f) { return $f('mute', 'Khóa chat chung 1 ngày', $pid, 0, '<input type="hidden" name="mins" value="1440">') . $f('mute', 'Khóa 7 ngày', $pid, 0, '<input type="hidden" name="mins" value="10080">'); };
        foreach ((array) $rm['ms'] as $m) {
            $hid = (int) $m['del'];
            echo '<tr' . ($hid ? ' style="opacity:.55"' : '') . '><td>' . esc_html(wp_date('d/m H:i', (int) ($m['at'] / 1000))) . '</td><td><b>' . esc_html($m['who']['name']) . '</b><br><small>' . esc_html($m['f']) . '</small></td><td>' . esc_html($m['x'])
                . ($hid ? '<br><small>' . ($hid === 2 ? 'Tự ẩn vì bị báo nhiều' : 'Đã ẩn') . '</small>' : '') . '</td><td>' . ((int) $m['reps'] ? (int) $m['reps'] : '') . '</td><td>'
                . ($hid ? $f('rback', 'Hiện lại', '', $m['id']) : $f('rdel', 'Ẩn tin này', '', $m['id'])) . $mute($m['f']) . (isset($bans[$m['f']]) ? '' : $f('ban', 'Cấm chat', $m['f'])) . '</td></tr>';
        }
        if (empty($rm['ms'])) echo '<tr><td colspan="5">Chưa có tin nhắn nào trong chat chung.</td></tr>';
        echo '</tbody></table></div>';
    }, 23);
}, 23);
}
if (function_exists('hgs_me3_pid')) hgs_chat_boot(); else add_action('after_setup_theme', 'hgs_chat_boot', 2);
