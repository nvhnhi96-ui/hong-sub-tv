// Hong Sub: xoa cau cu (nguoi choi/AI gop, q<3) trung loi thoai voi cau shop da khoa, chi quan tri vien. 07/12/2026
// Nhan danh sach cau tieng Anh (dung nhu trong kho), tinh lai khoa, chi xoa dong q<3 (khong bao gio dung cau shop).
add_action('rest_api_init', function () {
  register_rest_route('hgs-sub/v1', '/tm/purge-old', array('methods' => 'POST',
    'permission_callback' => function () { return current_user_can('manage_options'); },
    'callback' => function ($req) {
      global $wpdb;
      if (!function_exists('hgs_tm_game') || !function_exists('hgs_tm_norm')) return new WP_Error('bad', 'thieu kho dich chung', array('status' => 500));
      $t = $wpdb->prefix . 'hgs_tm';
      $g = hgs_tm_game($req->get_param('game'));
      $items = $req->get_param('items');
      if (strlen($g) < 2 || !is_array($items)) return new WP_Error('bad', 'bad request', array('status' => 400));
      $ks = array();
      foreach (array_slice($items, 0, 3000) as $it) {
        if (!is_array($it)) continue;
        $kind = (isset($it['kind']) && $it['kind'] === 'z') ? 'z' : 's';
        $nm = hgs_tm_norm(isset($it['en']) ? $it['en'] : '');
        if (mb_strlen($nm) < 2) continue;
        $ks[] = sha1($g . '|' . $kind . '|' . $nm);
      }
      $found = 0; $del = 0;
      foreach (array_chunk($ks, 500) as $c) {
        $in = implode(',', array_fill(0, count($c), '%s'));
        $found += (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM $t WHERE g=%s AND q<3 AND k IN ($in)", array_merge(array($g), $c)));
        if ($req->get_param('really')) $del += (int) $wpdb->query($wpdb->prepare("DELETE FROM $t WHERE g=%s AND q<3 AND k IN ($in)", array_merge(array($g), $c)));
      }
      if ($del) delete_transient('hgs_tm_games2');
      return array('ok' => true, 'sent' => count($ks), 'found' => $found, 'deleted' => $del);
    }));
});
