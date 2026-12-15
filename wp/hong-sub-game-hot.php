<?php
// Hong Sub - Game hot (WPCode snippet rieng, PHP, everywhere; can snippet "Hong Sub - Nguoi choi 2").
// 15/12/2026, shop: "TOP game choi nhieu nhat tren Thu vien Viet hoa chua noi bat lam".
//   GET /wp-json/hgs-sub/v1/hot => {ok, games: [{g: ten game, n: so game thu da choi, h: tong so gio}]}
//   Lay tu bang hgs_me_gm (game thu nao choi game nao bao nhieu phut). Bo cac "Kieu chung: ..." (khong phai ten game).
//   Giu 15 phut. Khong dem so cau dich.
if (!function_exists('hgs_hot_boot')) { function hgs_hot_boot() {
    if (function_exists('hgs_hot_rest')) return;
    function hgs_hot_rest() {
        $c = get_transient('hgs_hot_games');
        if (is_array($c)) return $c;
        global $wpdb; $p = $wpdb->prefix;
        $games = array();
        if ($wpdb->get_var("SHOW TABLES LIKE '{$p}hgs_me_gm'") === "{$p}hgs_me_gm") {
            $hid = function_exists('hgs_me2_hidden') ? hgs_me2_hidden() : array();
            $hidSql = $hid ? " AND dev NOT IN ('" . implode("','", array_map('esc_sql', $hid)) . "')" : '';
            $rows = $wpdb->get_results("SELECT game, COUNT(*) n, SUM(mins) m FROM {$p}hgs_me_gm WHERE mins>=5 AND game NOT LIKE 'Kiểu chung%' $hidSql GROUP BY game ORDER BY n DESC, m DESC LIMIT 30");
            foreach ((array) $rows as $x) $games[] = array('g' => (string) $x->game, 'n' => (int) $x->n, 'h' => round(((int) $x->m) / 60, 1));
        }
        $out = array('ok' => true, 'games' => $games, 't' => time());
        set_transient('hgs_hot_games', $out, 15 * MINUTE_IN_SECONDS);
        return $out;
    }
    add_action('rest_api_init', function () {
        register_rest_route('hgs-sub/v1', '/hot', array('methods' => 'GET', 'permission_callback' => '__return_true', 'callback' => 'hgs_hot_rest'));
    });
} }
hgs_hot_boot();
