// Hong Sub VIP: khach co ma VIP thi dich bang Claude (Anthropic) qua may chu honggame.store.
// Khoa Claude chi nam tren may chu (trang Quan tri > Hong Sub VIP), app chi gui ma VIP + ma may + cau can dich.
// Ma VIP: dung trong mot so ngay tinh tu lan kich hoat dau tien, gan voi mot may (go may trong trang quan tri de doi may).

if (!defined('HGS_VIP_MODEL')) define('HGS_VIP_MODEL', 'claude-haiku-5-5');
if (!defined('HGS_VIP_PER_MIN')) define('HGS_VIP_PER_MIN', 40);    // so cau toi da moi phut cho 1 ma (chong lam dung)
if (!defined('HGS_VIP_PER_DAY')) define('HGS_VIP_PER_DAY', 6000);  // so cau toi da moi ngay cho 1 ma
// 16/12/2026 (shop owner: "ok sua di"): HGS_VIP_PER_DAY was defined but never checked, and a prompt carrying one of the
// shared-store phrases was free with no limit at all (the app writes the prompt, so anyone could add the phrase).
// Now every call counts toward HGS_VIP_PER_DAY, and calls that the phrase makes free are free only up to
// HGS_VIP_FREE_DAY a day per code (never more than the code's own daily AI allowance); after that they count normally.
if (!defined('HGS_VIP_FREE_DAY')) define('HGS_VIP_FREE_DAY', 1500);
// 10/12/2026: goi VIP theo thang (1/3/6 thang) co han muc ngam, KHONG hien cho khach ("su dung hop ly"):
// chi tinh cau phai dich qua AI (cau kho dich chung / Thu vien Viet hoa khong tinh). Cham han muc: app dung ma Gemini rieng
// cua khach (neu co) hoac bao nhe "may chu VIP dang cao diem", khong bao "het luot".
if (!defined('HGS_VIP_SOFT_DAY')) define('HGS_VIP_SOFT_DAY', 1500);     // cau AI moi ngay
if (!defined('HGS_VIP_SOFT_MONTH')) define('HGS_VIP_SOFT_MONTH', 30000); // cau AI moi thang
if (!defined('HGS_VIP_TRIAL_DAY')) define('HGS_VIP_TRIAL_DAY', 400);     // ma dung thu 1 ngay: cau AI trong ngay
if (!defined('HGS_VIP_TRIAL_TIER')) define('HGS_VIP_TRIAL_TIER', 'VIP dùng thử');

if (!function_exists('hgs_vip_table')) {
    function hgs_vip_table() {
        global $wpdb;
        $t = $wpdb->prefix . 'hgs_vip';
        if (get_option('hgs_vip_db') !== '8') {
            require_once ABSPATH . 'wp-admin/includes/upgrade.php';
            $c = $wpdb->get_charset_collate();
            dbDelta("CREATE TABLE $t (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  code varchar(20) NOT NULL,
  note varchar(160) NOT NULL DEFAULT '',
  days int(10) unsigned NOT NULL DEFAULT 30,
  dev varchar(40) NOT NULL DEFAULT '',
  created datetime NOT NULL,
  activated datetime NULL DEFAULT NULL,
  expires datetime NULL DEFAULT NULL,
  off tinyint(1) unsigned NOT NULL DEFAULT 0,
  day char(10) NOT NULL DEFAULT '',
  nday int(10) unsigned NOT NULL DEFAULT 0,
  ntotal int(10) unsigned NOT NULL DEFAULT 0,
  tin bigint(20) unsigned NOT NULL DEFAULT 0,
  tout bigint(20) unsigned NOT NULL DEFAULT 0,
  last datetime NULL DEFAULT NULL,
  tier varchar(60) NOT NULL DEFAULT '',
  lim int(10) unsigned NOT NULL DEFAULT 0,
  hint tinyint(1) unsigned NOT NULL DEFAULT 1,
  cread bigint(20) unsigned NOT NULL DEFAULT 0,
  nimg int(10) unsigned NOT NULL DEFAULT 0,
  quota int(10) unsigned NOT NULL DEFAULT 0,
  nq int(10) unsigned NOT NULL DEFAULT 0,
  nd int(10) unsigned NOT NULL DEFAULT 0,
  mon char(7) NOT NULL DEFAULT '',
  nmon int(10) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY  (id),
  UNIQUE KEY code (code)
) $c;");
            $r = $wpdb->prefix . 'hgs_vip_reg';
            dbDelta("CREATE TABLE $r (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  token char(32) NOT NULL,
  name varchar(80) NOT NULL DEFAULT '',
  phone varchar(20) NOT NULL DEFAULT '',
  plan varchar(60) NOT NULL DEFAULT '',
  days int(10) unsigned NOT NULL DEFAULT 30,
  price varchar(40) NOT NULL DEFAULT '',
  note varchar(300) NOT NULL DEFAULT '',
  dev varchar(40) NOT NULL DEFAULT '',
  ip varchar(64) NOT NULL DEFAULT '',
  created datetime NOT NULL,
  status tinyint(1) unsigned NOT NULL DEFAULT 0,
  code varchar(20) NOT NULL DEFAULT '',
  PRIMARY KEY  (id),
  KEY status (status,id),
  KEY dev (dev)
) $c;");
            $o = $wpdb->prefix . 'hgs_vip_order';
            dbDelta("CREATE TABLE $o (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  token char(32) NOT NULL,
  pay varchar(12) NOT NULL,
  dev varchar(40) NOT NULL DEFAULT '',
  plan varchar(60) NOT NULL DEFAULT '',
  days int(10) unsigned NOT NULL DEFAULT 30,
  amount int(10) unsigned NOT NULL DEFAULT 0,
  phone varchar(20) NOT NULL DEFAULT '',
  ip varchar(64) NOT NULL DEFAULT '',
  created datetime NOT NULL,
  status tinyint(1) unsigned NOT NULL DEFAULT 0,
  paid datetime NULL DEFAULT NULL,
  got int(10) unsigned NOT NULL DEFAULT 0,
  ref varchar(80) NOT NULL DEFAULT '',
  lim int(10) unsigned NOT NULL DEFAULT 0,
  hint tinyint(1) unsigned NOT NULL DEFAULT 1,
  quota int(10) unsigned NOT NULL DEFAULT 0,
  code varchar(20) NOT NULL DEFAULT '',
  PRIMARY KEY  (id),
  UNIQUE KEY pay (pay),
  KEY dev (dev)
) $c;");
            // 22/11/2026: bo goi 3 thang, con 3 goi 1 thang (Co ban / Nang cao / Cao cap)
            // khach mua truoc do (ma va don cu) xep vao goi VIP Nang cao
            if (get_option('hgs_vip_db') === '4') {
                update_option('hgs_vip_plans', hgs_vip_default_plans(), false);
                $wpdb->query($wpdb->prepare("UPDATE $t SET tier=%s, lim=5000, hint=0 WHERE tier=''", 'VIP Nâng cao'));
                $wpdb->query("UPDATE $o SET lim=5000, hint=0");
            }
            update_option('hgs_vip_db', '8', false);
        }
        // 10/12/2026: goi VIP 1 / 3 / 6 thang (200k / 500k / 900k), thay 3 goi theo cau. Ma cu theo cau van giu nguyen so cau.
        if (get_option('hgs_vip_plans_v') !== '20261210') {
            update_option('hgs_vip_plans', hgs_vip_default_plans(), false);
            update_option('hgs_vip_plans_v', '20261210', false);
        }
        return $t;
    }
    function hgs_vip_key() {
        if (defined('HGS_CLAUDE_KEY') && HGS_CLAUDE_KEY) return HGS_CLAUDE_KEY;
        return (string) get_option('hgs_vip_claude_key', '');
    }
    function hgs_vip_model() {
        $m = trim((string) get_option('hgs_vip_model', ''));
        return $m !== '' ? $m : HGS_VIP_MODEL;
    }
    function hgs_vip_norm($code) {
        return substr(preg_replace('/[^A-Z0-9-]/', '', strtoupper((string) $code)), 0, 20);
    }
    function hgs_vip_new_code() {
        $a = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
        $s = '';
        for ($i = 0; $i < 8; $i++) $s .= $a[random_int(0, strlen($a) - 1)];
        return 'HSV-' . substr($s, 0, 4) . '-' . substr($s, 4);
    }
    // gio Viet Nam, du WordPress dang de mui gio nao
    function hgs_vip_date($fmt, $ts = null) {
        return wp_date($fmt, $ts === null ? time() : $ts, new DateTimeZone('Asia/Ho_Chi_Minh'));
    }
    function hgs_vip_ip() {
        return isset($_SERVER['REMOTE_ADDR']) ? (string) $_SERVER['REMOTE_ADDR'] : '';
    }
    function hgs_vip_err($code, $msg, $status) {
        return new WP_Error($code, $msg, array('status' => $status));
    }
    // kiem tra ma + may; lan dau thi gan may va bat dau tinh ngay
    function hgs_vip_auth($req) {
        global $wpdb;
        $t = hgs_vip_table();
        $ipk = 'hgs_vip_bad_' . md5(hgs_vip_ip());
        if ((int) get_transient($ipk) > 30) return hgs_vip_err('vip_limit', 'Nhập sai mã quá nhiều lần. Thử lại sau 1 giờ.', 429);
        $code = hgs_vip_norm($req->get_param('code'));
        $dev  = substr(preg_replace('/[^a-zA-Z0-9]/', '', (string) $req->get_param('dev')), 0, 40);
        if (strlen($dev) < 8) return hgs_vip_err('vip_bad', 'Thiếu mã máy.', 400);
        $row = $code !== '' ? $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE code=%s", $code)) : null;
        if (!$row) {
            set_transient($ipk, (int) get_transient($ipk) + 1, HOUR_IN_SECONDS);
            return hgs_vip_err('vip_bad', 'Mã VIP không đúng. Kiểm tra lại từng ký tự, hoặc nhắn nhóm Telegram Hóng Sub (t.me/honggamesub).', 403);
        }
        if ((int) $row->off) return hgs_vip_err('vip_off', 'Mã VIP này đã bị khóa. Nhắn nhóm Telegram Hóng Sub (t.me/honggamesub).', 403);
        $now = time();
        if ($row->dev === '') {
            $exp = gmdate('Y-m-d H:i:s', $now + max(1, (int) $row->days) * DAY_IN_SECONDS);
            $wpdb->query($wpdb->prepare("UPDATE $t SET dev=%s, activated=IFNULL(activated,%s), expires=IF(quota>0,expires,IFNULL(expires,%s)) WHERE id=%d AND dev=''",
                $dev, gmdate('Y-m-d H:i:s', $now), $exp, $row->id));
            $row = $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE id=%d", $row->id));
        }
        if ($row->dev !== $dev) return hgs_vip_err('vip_device', 'Mã VIP này đang dùng trên máy khác. Muốn đổi máy, nhắn nhóm Telegram Hóng Sub (t.me/honggamesub).', 403);
        $until = ($row->expires && empty($row->quota)) ? strtotime($row->expires . ' UTC') : 0;
        if ($until && $until < $now) return hgs_vip_err('vip_expired', 'Mã VIP đã hết hạn ngày ' . hgs_vip_date('d/m/Y', $until) . '. Gia hạn tại Hóng Game Store, hoặc nhắn nhóm Telegram Hóng Sub (t.me/honggamesub).', 403);
        $row->until = $until;
        return $row;
    }
    function hgs_vip_reg_table() {
        global $wpdb;
        hgs_vip_table();
        return $wpdb->prefix . 'hgs_vip_reg';
    }
    // cac goi VIP shop dang ban - sua o trang quan tri. lim = so cau toi da moi ngay (0 = khong gioi han),
    // hint = co "Goi y nhiem vu" (tro ly choi game), perks = quyen loi hien trong app (moi dong mot y)
    function hgs_vip_default_plans() {
        $pk = "Thư viện Việt hóa không giới hạn\nDịch bằng máy chủ riêng của shop, không cần mã Gemini\nCâu thoại hiện nhanh, dịch chuẩn xưng hô theo từng game\nTrợ lý chơi game: gợi ý nhiệm vụ, giải đố\nĐược hỗ trợ trước trong nhóm Telegram Hóng Sub\nƯu đãi khi mua game, PS Plus tại Hóng Game Store\nThanh toán tự động: quét mã QR chuyển khoản, VIP tự kích hoạt ngay";
        return array(
            // 11/12/2026 (shop: "giá gói mới này áp dụng luôn"): 1 tuần 75k, 1 tháng 150k, 1 năm 500k
            array('name' => 'VIP 1 tuần', 'days' => 7, 'price' => '75.000đ', 'lim' => 0, 'hint' => 1, 'perks' => $pk),
            array('name' => 'VIP 1 tháng', 'days' => 30, 'price' => '150.000đ', 'lim' => 0, 'hint' => 1, 'perks' => $pk),
            array('name' => 'VIP 1 năm', 'days' => 365, 'price' => '500.000đ', 'lim' => 0, 'hint' => 1, 'perks' => $pk),
        );
    }
    // han muc ngam cua ma (0 = khong co): ma theo cau va ma co gioi han ngay (goi cu) giu cach tinh cu
    function hgs_vip_soft($row) {
        if ((int) $row->quota > 0 || (int) $row->lim > 0) return array(0, 0);
        if ((string) $row->tier === HGS_VIP_TRIAL_TIER) return array(HGS_VIP_TRIAL_DAY, HGS_VIP_TRIAL_DAY);
        return array(HGS_VIP_SOFT_DAY, HGS_VIP_SOFT_MONTH);
    }
    function hgs_vip_plans() {
        $p = get_option('hgs_vip_plans', null);
        if (!is_array($p) || !$p) $p = hgs_vip_default_plans();
        $out = array();
        foreach ($p as $x) {
            if (empty($x['name']) || ((int) $x['days'] <= 0 && (empty($x['hours']) || (int) $x['hours'] <= 0) && (empty($x['cau']) || (int) $x['cau'] <= 0))) continue;
            $out[] = array('name' => (string) $x['name'], 'days' => (int) $x['days'], 'hours' => isset($x['hours']) ? max(0, (int) $x['hours']) : 0, 'price' => (string) $x['price'],
                'cau' => isset($x['cau']) ? max(0, (int) $x['cau']) : 0, 'lim' => isset($x['lim']) ? max(0, (int) $x['lim']) : 0, 'hint' => isset($x['hint']) ? ((int) $x['hint'] ? 1 : 0) : 1,
                'perks' => isset($x['perks']) ? (string) $x['perks'] : '');
        }
        return $out;
    }
    // goi theo ten (dang ky cho duyet); khong thay thi coi nhu du quyen loi
    function hgs_vip_plan_find($name) {
        foreach (hgs_vip_plans() as $x) if ($x['name'] === (string) $name) return $x;
        return array('name' => (string) $name, 'days' => 30, 'cau' => 0, 'price' => '', 'lim' => 0, 'hint' => 1, 'perks' => '');
    }
    // ten goi cua mot ma ('' = ma ban truoc 22/11/2026, du quyen loi)
    function hgs_vip_tier_name($row) {
        return (isset($row->tier) && $row->tier !== '') ? (string) $row->tier : 'VIP';
    }
    // tien API da dung cua mot ma (gia Claude Haiku 5.5, ty gia ~26.100d/USD)
    function hgs_vip_cost_html($r) {
        $usd = (int) $r->tin / 1e6 * 0.10 + (int) $r->tout / 1e6 * 0.50 + (int) $r->cread / 1e6 * 0.01;
        $vnd = $usd * 26100;
        return '<br><small>API: $' . number_format($usd, 2) . ' ≈ ' . number_format($vnd, 0, ',', '.') . 'đ' . ((int) $r->ntotal ? ' · ' . number_format($vnd / (int) $r->ntotal, 1, ',', '.') . 'đ/câu' : '') . ((int) $r->nimg ? ' · ' . (int) $r->nimg . ' câu gửi ảnh' : '') . '</small><span hidden class="hgs-raw">' . (int) $r->tin . '|' . (int) $r->tout . '|' . (int) $r->cread . '|' . (int) $r->nimg . '|' . (int) $r->ntotal . '</span>';
    }
    function hgs_vip_lim_msg($row) {
        return 'Gói ' . hgs_vip_tier_name($row) . ' dịch tối đa ' . number_format((int) $row->lim, 0, ',', '.') . ' câu mỗi ngày, hôm nay đã dùng hết. Mai dùng tiếp, hoặc nâng cấp gói VIP để dịch nhiều hơn.';
    }
    function hgs_vip_plans_api() {
        $pl = hgs_vip_plans();
        $buy = get_option('hgs_vip_autopay', '') === '1' && hgs_vip_bank();
        foreach ($pl as $i => $x) { $pl[$i]['id'] = $i; $pl[$i]['amount'] = hgs_vip_amount($x['price']); $pl[$i]['perks'] = array_values(array_filter(array_map('trim', explode("\n", $x['perks'])), 'strlen')); $pl[$i]['once'] = (mb_stripos($x['name'], 'cài') !== false || !empty($x['hours']) || !empty($x['cau']) || preg_match('/giờ|ngày|tuần|tháng/iu', $x['name'])) ? 1 : 0; }
        return array('ok' => true, 'plans' => $pl, 'pay' => (string) get_option('hgs_vip_pay', ''), 'buy' => (bool) $buy, 'trial' => get_option('hgs_vip_trial', '1') === '1' ? 1 : 0, 'combo' => hgs_combo_on() ? array_map(function ($x, $i) { return array('id' => 'c' . $i, 'name' => $x['name'], 'vip' => $x['vip'], 'days' => $x['days'], 'price' => $x['price'], 'amount' => hgs_vip_amount($x['price']), 'was' => $x['was']); }, hgs_combo_plans(), array_keys(hgs_combo_plans())) : array(), 'sw' => hgs_sw_on() ? (function () { $sp = hgs_sw_plan(); return array('name' => $sp['name'], 'days' => $sp['days'], 'price' => $sp['price'], 'amount' => hgs_vip_amount($sp['price']), 'trial' => 1); })() : null);
    }
    // 10/12/2026: dung thu VIP 1 ngay mien phi, moi may mot lan (app may tinh va trang web; dien thoai chua ban VIP)
    function hgs_vip_trial($req) {
        global $wpdb;
        $t = hgs_vip_table();
        if (get_option('hgs_vip_trial', '1') !== '1') return hgs_vip_err('vip_trial_off', 'Hiện chưa mở dùng thử VIP.', 409);
        $dev = substr(preg_replace('/[^a-zA-Z0-9]/', '', (string) $req->get_param('dev')), 0, 40);
        if (strlen($dev) < 8) return hgs_vip_err('vip_input', 'Thiếu mã máy.', 400);
        if ($wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM $t WHERE dev=%s", $dev))) return hgs_vip_err('vip_trial_used', 'Máy này đã dùng VIP (hoặc dùng thử) rồi. Chọn một gói VIP ở trên để dùng tiếp.', 409);
        $ipk = 'hgs_vip_tr_' . md5(hgs_vip_ip());
        if ((int) get_transient($ipk) >= 3) return hgs_vip_err('vip_trial_used', 'Mạng này đã dùng thử VIP nhiều lần. Chọn một gói VIP ở trên để dùng tiếp.', 429);
        $now = time(); $code = '';
        for ($try = 0; $try < 6 && $code === ''; $try++) {
            $c = hgs_vip_new_code();
            if ($wpdb->insert($t, array('code' => $c, 'note' => 'Dùng thử 1 ngày', 'days' => 1, 'dev' => $dev, 'tier' => HGS_VIP_TRIAL_TIER, 'lim' => 0, 'hint' => 1,
                'created' => gmdate('Y-m-d H:i:s', $now), 'activated' => gmdate('Y-m-d H:i:s', $now), 'expires' => gmdate('Y-m-d H:i:s', $now + DAY_IN_SECONDS)))) $code = $c;
        }
        if ($code === '') return hgs_vip_err('vip_busy', 'Chưa bật được dùng thử, thử lại sau.', 500);
        set_transient($ipk, (int) get_transient($ipk) + 1, 30 * DAY_IN_SECONDS);
        return array('ok' => true, 'code' => $code, 'until' => $now + DAY_IN_SECONDS);
    }

    // ================= GOI PHAN MEM (10/12/2026): 1 nam 200k, mo khoa dich phu de len TV (may tinh, Mac, trang web).
    // Chua mua thi van dich tren man hinh may tinh binh thuong, chi khong gui phu de len TV. Dung thu 1 ngay, moi may mot lan.
    // Dien thoai chua khoa (shop: dien thoai cho len chinh thuc). Ma dang HSP-XXXX-XXXX, gan voi mot may nhu ma VIP.
    // Khach VIP mua truoc 10/12/2026 van dich len TV nhu cu trong thoi gian VIP con dung duoc.
    if (!defined('HGS_SW_PLAN_NAME')) define('HGS_SW_PLAN_NAME', 'Gói phần mềm vĩnh viễn');
    // shop 10/12/2026: "goi phan mem chi lai 200k dung vinh vien" - so ngay >= 36500 la vinh vien (ma khong co ngay het han)
    if (!defined('HGS_SW_FOREVER')) define('HGS_SW_FOREVER', 36500);
    if (!defined('HGS_SW_OLD_VIP')) define('HGS_SW_OLD_VIP', '2026-12-10 08:00:00');   // ma VIP tao truoc moc nay (gio UTC): duoc dich len TV
    function hgs_sw_table() {
        global $wpdb;
        $t = $wpdb->prefix . 'hgs_sw';
        if (get_option('hgs_sw_db') !== '1') {
            require_once ABSPATH . 'wp-admin/includes/upgrade.php';
            $c = $wpdb->get_charset_collate();
            dbDelta("CREATE TABLE $t (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  code varchar(20) NOT NULL,
  note varchar(160) NOT NULL DEFAULT '',
  days int(10) unsigned NOT NULL DEFAULT 365,
  dev varchar(40) NOT NULL DEFAULT '',
  trial tinyint(1) unsigned NOT NULL DEFAULT 0,
  created datetime NOT NULL,
  activated datetime NULL DEFAULT NULL,
  expires datetime NULL DEFAULT NULL,
  off tinyint(1) unsigned NOT NULL DEFAULT 0,
  last datetime NULL DEFAULT NULL,
  PRIMARY KEY  (id),
  UNIQUE KEY code (code),
  KEY dev (dev)
) $c;");
            update_option('hgs_sw_db', '1', false);
            // shop 10/12/2026: dung thu 1 ngay chi danh cho Goi phan mem, bo dung thu VIP
            update_option('hgs_vip_trial', '0', false);
        }
        // shop 11/12/2026 "doi lai thanh vinh vien": ma Goi phan mem 1 nam da ban (con han hoac chua kich hoat) -> vinh vien
        if (get_option('hgs_sw_forever_mig') !== '1') {
            $wpdb->query($wpdb->prepare("UPDATE $t SET days=%d, expires=IF(activated IS NULL, expires, NULL) WHERE trial=0 AND off=0 AND days>=360 AND days<%d AND (expires IS NULL OR expires > UTC_TIMESTAMP())", HGS_SW_FOREVER, HGS_SW_FOREVER));
            update_option('hgs_sw_forever_mig', '1', false);
        }
        return $t;
    }
    function hgs_sw_plan() {
        $p = get_option('hgs_sw_plan', array());
        if (!is_array($p)) $p = array();
        if (empty($p['v2'])) $p = array('price' => isset($p['price']) ? $p['price'] : '200.000đ');   // gia cu "1 nam" -> vinh vien
        $p += array('days' => HGS_SW_FOREVER, 'price' => '200.000đ');
        return array('name' => (int) $p['days'] >= HGS_SW_FOREVER ? HGS_SW_PLAN_NAME : 'Gói phần mềm ' . (int) $p['days'] . ' ngày', 'days' => max(1, (int) $p['days']), 'price' => (string) $p['price'], 'lim' => 0, 'hint' => 0, 'cau' => 0, 'perks' => '');
    }
    function hgs_sw_is_plan($name) { return mb_stripos((string) $name, 'phần mềm') !== false && !hgs_combo_is($name); }
    // 15/12/2026 (shop: "tạo Combo gói phần mềm + gói vip"): mua chung Gói phần mềm vĩnh viễn + một gói VIP, rẻ hơn mua lẻ.
    // Ten don bat dau bang "Combo ". Shop bat/tat va sua gia o trang Hóng Sub VIP > Gói phần mềm (hgs_combo_on, hgs_combo_plans).
    // Mac dinh TAT: chua ban cho toi khi shop bat.
    function hgs_combo_is($name) { return mb_stripos((string) $name, 'Combo ') === 0; }
    function hgs_combo_on() { return get_option('hgs_combo_on', '0') === '1' && hgs_sw_on(); }
    function hgs_combo_cfg() {
        $p = get_option('hgs_combo_plans', null);
        if (!is_array($p) || !$p) $p = array(array('vip' => 'VIP 1 tháng', 'price' => '299.000đ'), array('vip' => 'VIP 1 năm', 'price' => '599.000đ'));
        return $p;
    }
    function hgs_combo_plans() {
        $out = array(); $sp = hgs_sw_plan(); $vp = hgs_vip_plans();
        foreach (hgs_combo_cfg() as $x) {
            if (empty($x['vip']) || hgs_vip_amount($x['price']) <= 0) continue;
            foreach ($vp as $v) if ($v['name'] === $x['vip'] && empty($v['cau']) && empty($v['hours'])) {
                $out[] = array('name' => 'Combo ' . $v['name'] . ' + Gói phần mềm', 'vip' => $v['name'], 'days' => (int) $v['days'], 'price' => (string) $x['price'],
                    'lim' => (int) $v['lim'], 'hint' => (int) $v['hint'], 'cau' => 0, 'perks' => '', 'was' => hgs_vip_amount($v['price']) + hgs_vip_amount($sp['price']));
                break;
            }
        }
        return $out;
    }
    // combo cua mot don da tao (goi da doi ten/gia sau do: van cap theo so ngay da ghi trong don)
    function hgs_combo_of($row) {
        foreach (hgs_combo_plans() as $x) if ($x['name'] === (string) $row->plan) return $x;
        $v = trim(preg_replace('/^Combo\s+|\s*\+\s*Gói phần mềm\s*$/u', '', (string) $row->plan));
        return array('name' => (string) $row->plan, 'vip' => $v !== '' ? $v : 'VIP', 'days' => (int) $row->days, 'lim' => (int) $row->lim, 'hint' => (int) $row->hint);
    }
    function hgs_sw_on() { return get_option('hgs_sw_on', '1') === '1'; }
    function hgs_sw_new_code() { return 'HSP-' . substr(hgs_vip_new_code(), 4); }
    function hgs_sw_dev($req) { return substr(preg_replace('/[^a-zA-Z0-9]/', '', (string) $req->get_param('dev')), 0, 40); }
    function hgs_sw_out($row, $extra = array()) {
        $until = $row->expires ? strtotime($row->expires . ' UTC') : 0;
        return array_merge(array('ok' => true, 'on' => 1, 'code' => (string) $row->code, 'until' => $until, 'trial' => (int) $row->trial ? 1 : 0), $extra);
    }
    // ma VIP cu (mua truoc 10/12/2026) cua may nay con dung: duoc dich len TV nhu luc mua
    function hgs_sw_old_vip($dev) {
        global $wpdb;
        $t = hgs_vip_table();
        $v = $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE dev=%s AND off=0 AND created < %s AND ((quota>0 AND nq<quota) OR (quota=0 AND (expires IS NULL OR expires > UTC_TIMESTAMP()))) ORDER BY id DESC LIMIT 1", $dev, HGS_SW_OLD_VIP));
        if (!$v) return null;
        return array('ok' => true, 'on' => 1, 'code' => '', 'until' => ((int) $v->quota === 0 && $v->expires) ? strtotime($v->expires . ' UTC') : 0, 'trial' => 0, 'old' => 1);
    }
    // app hoi: may nay dich len TV duoc khong. Co ma thi kiem tra ma (lan dau gan may), khong co ma thi tim theo may.
    function hgs_sw_check($req) {
        global $wpdb;
        $t = hgs_sw_table();
        $dev = hgs_sw_dev($req);
        if (strlen($dev) < 8) return hgs_vip_err('sw_bad', 'Thiếu mã máy.', 400);
        $code = hgs_vip_norm($req->get_param('code'));
        $now = time();
        if ($code !== '') {
            $ipk = 'hgs_vip_bad_' . md5(hgs_vip_ip());
            if ((int) get_transient($ipk) > 30) return hgs_vip_err('sw_bad', 'Nhập sai mã quá nhiều lần. Thử lại sau 1 giờ.', 429);
            $row = $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE code=%s", $code));
            if (!$row) { set_transient($ipk, (int) get_transient($ipk) + 1, HOUR_IN_SECONDS); return hgs_vip_err('sw_bad', 'Mã Gói phần mềm không đúng. Kiểm tra lại từng ký tự, hoặc nhắn nhóm Telegram Hóng Sub (t.me/honggamesub).', 403); }
            if ((int) $row->off) return hgs_vip_err('sw_off', 'Mã này đã bị khóa. Nhắn nhóm Telegram Hóng Sub (t.me/honggamesub).', 403);
            if ($row->dev === '') {
                $wpdb->query($wpdb->prepare("UPDATE $t SET dev=%s, activated=IFNULL(activated,%s), expires=IF(days>=%d,NULL,IFNULL(expires,%s)) WHERE id=%d AND dev=''", $dev, gmdate('Y-m-d H:i:s', $now), HGS_SW_FOREVER, gmdate('Y-m-d H:i:s', $now + max(1, (int) $row->days) * DAY_IN_SECONDS), $row->id));
                $row = $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE id=%d", $row->id));
            }
            if ($row->dev !== $dev) return hgs_vip_err('sw_device', 'Mã này đang dùng trên máy khác. Muốn đổi máy, nhắn nhóm Telegram Hóng Sub (t.me/honggamesub).', 403);
            if ($row->expires && strtotime($row->expires . ' UTC') < $now) return hgs_vip_err('sw_expired', 'Gói phần mềm đã hết hạn ngày ' . hgs_vip_date('d/m/Y', strtotime($row->expires . ' UTC')) . '. Mua tiếp trong mục Gói VIP để dịch lên TV.', 403);
            $wpdb->query($wpdb->prepare("UPDATE $t SET last=%s WHERE id=%d", gmdate('Y-m-d H:i:s', $now), $row->id));
            return hgs_sw_out($row);
        }
        $row = $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE dev=%s AND off=0 AND (expires IS NULL OR expires > UTC_TIMESTAMP()) ORDER BY expires DESC LIMIT 1", $dev));
        if ($row) return hgs_sw_out($row);
        $old = hgs_sw_old_vip($dev);
        if ($old) return $old;
        $used = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM $t WHERE dev=%s", $dev));
        return array('ok' => true, 'on' => 0, 'trialUsed' => $used ? 1 : 0);
    }
    function hgs_sw_trial($req) {
        global $wpdb;
        $t = hgs_sw_table();
        if (!hgs_sw_on()) return hgs_vip_err('sw_trial_off', 'Hiện chưa mở dùng thử.', 409);
        $dev = hgs_sw_dev($req);
        if (strlen($dev) < 8) return hgs_vip_err('vip_input', 'Thiếu mã máy.', 400);
        if ($wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM $t WHERE dev=%s", $dev))) return hgs_vip_err('sw_trial_used', 'Máy này đã dùng thử rồi. Mua Gói phần mềm 1 năm để dịch lên TV tiếp.', 409);
        $ipk = 'hgs_sw_tr_' . md5(hgs_vip_ip());
        if ((int) get_transient($ipk) >= 3) return hgs_vip_err('sw_trial_used', 'Mạng này đã dùng thử nhiều lần. Mua Gói phần mềm 1 năm để dịch lên TV tiếp.', 429);
        $now = time(); $code = '';
        for ($try = 0; $try < 6 && $code === ''; $try++) {
            $c = hgs_sw_new_code();
            if ($wpdb->insert($t, array('code' => $c, 'note' => 'Dùng thử 1 ngày', 'days' => 1, 'dev' => $dev, 'trial' => 1,
                'created' => gmdate('Y-m-d H:i:s', $now), 'activated' => gmdate('Y-m-d H:i:s', $now), 'expires' => gmdate('Y-m-d H:i:s', $now + DAY_IN_SECONDS)))) $code = $c;
        }
        if ($code === '') return hgs_vip_err('vip_busy', 'Chưa bật được dùng thử, thử lại sau.', 500);
        set_transient($ipk, (int) get_transient($ipk) + 1, 30 * DAY_IN_SECONDS);
        return array('ok' => true, 'on' => 1, 'code' => $code, 'until' => $now + DAY_IN_SECONDS, 'trial' => 1);
    }
    // don Goi phan mem da tra tien: cong them vao ma con han cua may nay, khong co thi tao ma moi
    function hgs_sw_fulfil($row, $now) {
        global $wpdb;
        $t = hgs_sw_table();
        $secs = max(1, (int) $row->days) * DAY_IN_SECONDS;
        $forever = (int) $row->days >= HGS_SW_FOREVER;
        $cur = $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE dev=%s AND off=0 AND expires > UTC_TIMESTAMP() ORDER BY expires DESC LIMIT 1", $row->dev));
        if ($cur && $forever) {
            $wpdb->query($wpdb->prepare("UPDATE $t SET days=%d, trial=0, expires=NULL WHERE id=%d", (int) $row->days, $cur->id));
            return array($cur->code, true);
        }
        if ($cur) {
            $wpdb->query($wpdb->prepare("UPDATE $t SET days=days+%d, trial=0, expires=DATE_ADD(expires, INTERVAL %d SECOND) WHERE id=%d", (int) $row->days, $secs, $cur->id));
            return array($cur->code, true);
        }
        for ($try = 0; $try < 6; $try++) {
            $c = hgs_sw_new_code();
            if ($wpdb->insert($t, array('code' => $c, 'note' => 'Mua tự động ' . $row->pay . ($row->phone ? ' ' . $row->phone : ''), 'days' => (int) $row->days, 'dev' => $row->dev, 'trial' => 0,
                'created' => gmdate('Y-m-d H:i:s', $now), 'activated' => gmdate('Y-m-d H:i:s', $now), 'expires' => $forever ? null : gmdate('Y-m-d H:i:s', $now + $secs)))) return array($c, false);
        }
        return array('', false);
    }
    // khach dang ky VIP ngay trong app: luu lai, shop goi / nhan Zalo xac nhan, bam "Cap ma" la VIP tu bat tren may khach
    function hgs_vip_register($req) {
        global $wpdb;
        $r = hgs_vip_reg_table();
        $ipk = 'hgs_vip_rg_' . md5(hgs_vip_ip());
        if ((int) get_transient($ipk) >= 6) return hgs_vip_err('vip_limit', 'Bạn đã gửi nhiều đăng ký. Shop sẽ liên hệ sớm, hoặc nhắn nhóm Telegram Hóng Sub (t.me/honggamesub).', 429);
        $name  = mb_substr(trim(sanitize_text_field((string) $req->get_param('name'))), 0, 80);
        $phone = preg_replace('/\D/', '', (string) $req->get_param('phone'));
        if (strpos($phone, '84') === 0 && strlen($phone) >= 11) $phone = '0' . substr($phone, 2);
        $note  = mb_substr(trim(sanitize_text_field((string) $req->get_param('note'))), 0, 300);
        $dev   = substr(preg_replace('/[^a-zA-Z0-9]/', '', (string) $req->get_param('dev')), 0, 40);
        $pl    = hgs_vip_plans();
        $pi    = (int) $req->get_param('plan');
        if (mb_strlen($name) < 2) return hgs_vip_err('vip_input', 'Nhập họ tên của bạn.', 400);
        if (!preg_match('/^0\d{9,10}$/', $phone)) return hgs_vip_err('vip_input', 'Số điện thoại chưa đúng (VD: 0912345678).', 400);
        if (!isset($pl[$pi])) return hgs_vip_err('vip_input', 'Chọn một gói VIP.', 400);
        if (strlen($dev) < 8) return hgs_vip_err('vip_input', 'Thiếu mã máy.', 400);
        $tok = wp_generate_password(32, false, false);
        $wpdb->insert($r, array('token' => $tok, 'name' => $name, 'phone' => $phone, 'plan' => $pl[$pi]['name'], 'days' => $pl[$pi]['days'],
            'price' => $pl[$pi]['price'], 'note' => $note, 'dev' => $dev, 'ip' => hgs_vip_ip(), 'created' => gmdate('Y-m-d H:i:s')));
        $id = (int) $wpdb->insert_id;
        if (!$id) return hgs_vip_err('vip_busy', 'Chưa gửi được đăng ký, thử lại sau.', 500);
        set_transient($ipk, (int) get_transient($ipk) + 1, HOUR_IN_SECONDS);
        $to = get_option('hgs_vip_mail', '') ?: get_option('admin_email');
        if ($to) wp_mail($to, '[Hóng Sub VIP] Đăng ký mới: ' . $name . ' - ' . $phone,
            "Khách đăng ký gói VIP Hóng Sub\n\nHọ tên: $name\nSĐT/Zalo: $phone\nGói: " . $pl[$pi]['name'] . ($pl[$pi]['price'] !== '' ? ' (' . $pl[$pi]['price'] . ')' : '') . "\nGhi chú: $note\n\nDuyệt và cấp mã: " . admin_url('admin.php?page=hgs-vip'));
        hgs_vip_zalo("📝 KHÁCH ĐĂNG KÝ VIP HÓNG SUB – CHỜ DUYỆT\n"
            . "Họ tên: " . $name . "\n"
            . "SĐT/Zalo: " . $phone . "\n"
            . "Gói: " . $pl[$pi]['name'] . ($pl[$pi]['price'] !== '' ? ' (' . $pl[$pi]['price'] . ')' : '') . "\n"
            . ($note !== '' ? "Ghi chú: " . $note . "\n" : '')
            . "Mã máy: " . $dev . "\n"
            . "→ Gọi khách, nhận tiền rồi cấp mã tại: " . admin_url('admin.php?page=hgs-vip'));
        return array('ok' => true, 'id' => $id, 'token' => $tok, 'pay' => (string) get_option('hgs_vip_pay', ''));
    }
    function hgs_vip_reg_status($req) {
        global $wpdb;
        $r = hgs_vip_reg_table();
        $t = hgs_vip_table();
        $row = $wpdb->get_row($wpdb->prepare("SELECT * FROM $r WHERE id=%d", (int) $req->get_param('id')));
        $dev = substr(preg_replace('/[^a-zA-Z0-9]/', '', (string) $req->get_param('dev')), 0, 40);
        if (!$row || !hash_equals($row->token, (string) $req->get_param('token')) || $row->dev !== $dev) return hgs_vip_err('vip_gone', 'Không tìm thấy đăng ký.', 404);
        if ((int) $row->status === 2) return array('ok' => true, 'status' => 'no');
        if ((int) $row->status !== 1 || $row->code === '') return array('ok' => true, 'status' => 'wait');
        $c = $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE code=%s", $row->code));
        return array('ok' => true, 'status' => 'done', 'code' => $row->code, 'until' => ($c && $c->expires) ? strtotime($c->expires . ' UTC') : 0);
    }
    function hgs_vip_order_table() {
        global $wpdb;
        hgs_vip_table();
        return $wpdb->prefix . 'hgs_vip_order';
    }
    // gia dang chu ("49.000d", "49k") -> so tien
    function hgs_vip_amount($price) {
        $s = strtolower((string) $price);
        $n = (int) preg_replace('/\D/', '', $s);
        if ($n > 0 && $n < 10000 && strpos($s, 'k') !== false) $n *= 1000;
        return $n >= 1000 ? $n : 0;
    }
    // ten ngan hang day du ("Ngan hang TMCP Quan doi") -> ma BIN de tao QR
    function hgs_vip_bin($bank) {
        $b = trim((string) $bank);
        if (preg_match('/^\d{6}$/', $b)) return $b;
        $s = strtolower(remove_accents($b));
        $map = array(
            'quan doi' => '970422', 'mbbank' => '970422', 'mb bank' => '970422', 'ngoai thuong' => '970436', 'vietcombank' => '970436', 'cong thuong' => '970415', 'vietinbank' => '970415',
            'dau tu va phat trien' => '970418', 'bidv' => '970418', 'nong nghiep' => '970405', 'agribank' => '970405', 'ky thuong' => '970407', 'techcombank' => '970407',
            'a chau' => '970416', 'acb' => '970416', 'thinh vuong' => '970432', 'vpbank' => '970432', 'tien phong' => '970423', 'tpbank' => '970423',
            'sai gon thuong tin' => '970403', 'sacombank' => '970403', 'quoc te' => '970441', 'vib' => '970441', 'phat trien thanh pho ho chi minh' => '970437', 'hdbank' => '970437',
            'sai gon - ha noi' => '970443', 'sai gon ha noi' => '970443', 'shb' => '970443', 'phuong dong' => '970448', 'ocb' => '970448', 'hang hai' => '970426', 'msb' => '970426',
            'xuat nhap khau' => '970431', 'eximbank' => '970431', 'dong nam a' => '970440', 'seabank' => '970440', 'loc phat' => '970449', 'lpbank' => '970449', 'buu dien lien viet' => '970449',
            'an binh' => '970425', 'abbank' => '970425', 'bac a' => '970409', 'nam a' => '970428', 'kien long' => '970452', 'viet a' => '970427', 'bao viet' => '970438', 'cake' => '546034', 'timo' => '963388',
        );
        foreach ($map as $k => $v) if (strpos($s, $k) !== false) return $v;
        $map2 = array('MB' => '970422', 'VCB' => '970436', 'CTG' => '970415', 'ICB' => '970415', 'BIDV' => '970418', 'VBA' => '970405', 'TCB' => '970407', 'ACB' => '970416', 'VPB' => '970432', 'TPB' => '970423', 'STB' => '970403');
        $u = strtoupper($b);
        return isset($map2[$u]) ? $map2[$u] : $b;
    }
    // tai khoan nhan tien: lay tu cai dat VietQR cua web (WooCommerce), hoac o trang quan tri
    function hgs_vip_bank() {
        $own = get_option('hgs_vip_bank', array());
        if (is_array($own) && !empty($own['acc']) && !empty($own['bank'])) return $own + array('src' => 'Hóng Sub VIP');
        global $wpdb;
        $cands = array('woocommerce_vietqr_accounts', 'vietqr_accounts', 'woocommerce_vietqr_settings');
        foreach ($wpdb->get_col("SELECT option_name FROM {$wpdb->options} WHERE option_name LIKE '%vietqr%' LIMIT 20") as $nm) if (!in_array($nm, $cands, true)) $cands[] = $nm;
        foreach ($cands as $nm) {
            $v = get_option($nm);
            $list = array();
            if (is_array($v)) { $list = isset($v['account_number']) ? array($v) : $v; }
            foreach ($list as $a) {
                if (!is_array($a)) continue;
                $acc = isset($a['account_number']) ? $a['account_number'] : (isset($a['vietqr_account_number']) ? $a['vietqr_account_number'] : '');
                $bank = isset($a['bank_name']) ? $a['bank_name'] : (isset($a['vietqr_bank_name']) ? $a['vietqr_bank_name'] : '');
                $name = isset($a['account_name']) ? $a['account_name'] : (isset($a['vietqr_account_name']) ? $a['vietqr_account_name'] : '');
                if ($acc !== '' && $bank !== '') return array('bank' => (string) $bank, 'acc' => preg_replace('/\s+/', '', (string) $acc), 'name' => (string) $name, 'src' => 'VietQR (' . $nm . ')');
            }
        }
        return array();
    }
    // khach bam "Mua ngay" trong app: tao don cho, tra ve ma QR (so tien + noi dung chuyen khoan dien san)
    function hgs_vip_buy($req) {
        global $wpdb;
        $o = hgs_vip_order_table();
        $ipk = 'hgs_vip_buy_' . md5(hgs_vip_ip());
        if ((int) get_transient($ipk) >= 15) return hgs_vip_err('vip_limit', 'Bạn đã tạo nhiều đơn. Thử lại sau ít phút.', 429);
        $dev = substr(preg_replace('/[^a-zA-Z0-9]/', '', (string) $req->get_param('dev')), 0, 40);
        if (strlen($dev) < 8) return hgs_vip_err('vip_input', 'Thiếu mã máy.', 400);
        $pl = hgs_vip_plans();
        $pi = (int) $req->get_param('plan');
        if ((string) $req->get_param('plan') === 'sw' && hgs_sw_on()) { hgs_sw_table(); $pi = count($pl); $pl[$pi] = hgs_sw_plan(); }   // Goi phan mem 1 nam
        if (preg_match('/^c(\d+)$/', (string) $req->get_param('plan'), $hgs_cm)) {   // Combo Goi phan mem + VIP
            $hgs_cp = hgs_combo_on() ? hgs_combo_plans() : array(); $pi = -1;
            if (isset($hgs_cp[(int) $hgs_cm[1]])) { hgs_sw_table(); $pi = count($pl); $pl[$pi] = $hgs_cp[(int) $hgs_cm[1]]; }
        }
        if (!isset($pl[$pi])) return hgs_vip_err('vip_input', 'Chọn một gói VIP.', 400);
        $amount = hgs_vip_amount($pl[$pi]['price']);
        $bank = hgs_vip_bank();
        if (!$amount || !$bank || get_option('hgs_vip_autopay', '') !== '1') return hgs_vip_err('vip_nobuy', 'Tạm thời chưa mua được, thử lại sau ít phút.', 409);
        $phone = preg_replace('/\D/', '', (string) $req->get_param('phone'));
        // goi co cai dat tron goi: shop phai goi duoc cho khach
        if (mb_stripos($pl[$pi]['name'], 'cài') !== false && strlen($phone) < 9) return hgs_vip_err('vip_input', 'Gói VIP Cài Đặt cần số điện thoại / Zalo để shop gọi hỗ trợ cài đặt. Nhập số điện thoại rồi bấm Mua ngay.', 400);
        // dang co don cho cua may nay, cung goi: dung lai (khach bam Mua nhieu lan)
        $old = $wpdb->get_row($wpdb->prepare("SELECT * FROM $o WHERE dev=%s AND status=0 AND days=%d AND amount=%d AND created > %s ORDER BY id DESC LIMIT 1",
            $dev, $pl[$pi]['days'], $amount, gmdate('Y-m-d H:i:s', time() - 20 * HOUR_IN_SECONDS)));
        if ($old) { $id = (int) $old->id; $tok = $old->token; $pay = $old->pay; }
        else {
            $id = 0;
            for ($try = 0; $try < 8 && !$id; $try++) {
                $pay = 'HSV' . random_int(100000, 999999);
                $tok = wp_generate_password(32, false, false);
                if ($wpdb->insert($o, array('token' => $tok, 'pay' => $pay, 'dev' => $dev, 'plan' => $pl[$pi]['name'], 'days' => $pl[$pi]['days'], 'amount' => $amount, 'lim' => $pl[$pi]['lim'], 'hint' => $pl[$pi]['hint'], 'quota' => isset($pl[$pi]['cau']) ? (int) $pl[$pi]['cau'] : 0,
                    'phone' => substr($phone, 0, 20), 'ip' => hgs_vip_ip(), 'created' => gmdate('Y-m-d H:i:s')))) $id = (int) $wpdb->insert_id;
            }
            if (!$id) return hgs_vip_err('vip_busy', 'Chưa tạo được đơn, thử lại sau.', 500);
            set_transient($ipk, (int) get_transient($ipk) + 1, HOUR_IN_SECONDS);
        }
        hgs_vip_zalo("🛒 ĐƠN VIP HÓNG SUB MỚI – CHỜ CHUYỂN KHOẢN\n"
            . "Gói: " . $pl[$pi]['name'] . "\n"
            . "Số tiền: " . hgs_vip_zalo_tien($amount) . "\n"
            . "SĐT khách: " . ($phone ? $phone : '(không có)') . "\n"
            . "Mã đơn: " . $pay . "\n"
            . "(Tiền vào sẽ tự bật VIP và báo tiếp. Nếu lâu không thấy báo đã thanh toán, có thể gọi khách hỏi thăm.)");
        $qr = 'https://img.vietqr.io/image/' . rawurlencode(hgs_vip_bin($bank['bank'])) . '-' . rawurlencode($bank['acc']) . '-compact2.png?amount=' . $amount . '&addInfo=' . rawurlencode($pay) . '&accountName=' . rawurlencode($bank['name']);
        return array('ok' => true, 'id' => $id, 'token' => $tok, 'pay' => $pay, 'amount' => $amount, 'plan' => $pl[$pi]['name'], 'qr' => $qr,
            'bank' => $bank['bank'], 'acc' => $bank['acc'], 'name' => $bank['name']);
    }
    function hgs_vip_order_status($req) {
        global $wpdb;
        $o = hgs_vip_order_table();
        $t = hgs_vip_table();
        $row = $wpdb->get_row($wpdb->prepare("SELECT * FROM $o WHERE id=%d", (int) $req->get_param('id')));
        $dev = substr(preg_replace('/[^a-zA-Z0-9]/', '', (string) $req->get_param('dev')), 0, 40);
        if (!$row || !hash_equals($row->token, (string) $req->get_param('token')) || $row->dev !== $dev) return hgs_vip_err('vip_gone', 'Không tìm thấy đơn.', 404);
        if ((int) $row->status === 1 && $row->code !== '' && hgs_combo_is($row->plan)) {   // combo: ma VIP + ma Goi phan mem cua may nay
            $c = $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE code=%s", $row->code));
            $s = $wpdb->get_row($wpdb->prepare("SELECT * FROM " . hgs_sw_table() . " WHERE dev=%s AND off=0 AND trial=0 ORDER BY id DESC LIMIT 1", $row->dev));
            return array('ok' => true, 'status' => 'done', 'kind' => 'combo', 'code' => $row->code, 'until' => ($c && $c->expires) ? strtotime($c->expires . ' UTC') : 0,
                'swcode' => $s ? $s->code : '', 'swuntil' => ($s && $s->expires) ? strtotime($s->expires . ' UTC') : 0);
        }
        if ((int) $row->status === 1 && $row->code !== '' && hgs_sw_is_plan($row->plan)) {
            $c = $wpdb->get_row($wpdb->prepare("SELECT * FROM " . hgs_sw_table() . " WHERE code=%s", $row->code));
            return array('ok' => true, 'status' => 'done', 'kind' => 'sw', 'code' => $row->code, 'until' => ($c && $c->expires) ? strtotime($c->expires . ' UTC') : 0);
        }
        if ((int) $row->status === 1 && $row->code !== '') {
            $c = $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE code=%s", $row->code));
            return array('ok' => true, 'status' => 'done', 'code' => $row->code, 'until' => ($c && $c->expires) ? strtotime($c->expires . ' UTC') : 0);
        }
        if ((int) $row->status === 3) return array('ok' => true, 'status' => 'short', 'got' => (int) $row->got, 'amount' => (int) $row->amount);
        // 15/12/2026: app cu hoi "da chuyen tien chua" moi 30 giay suot 3 ngay (hon 10 nghin lan/ngay vao website).
        // Ban app moi chi hoi deu trong 30 phut dau, sau do hoi 1 lan moi khi mo app (gui late=1). Don chua tra qua 30 phut
        // ma khong co late=1 (app cu) thi bao "old" de app cu thoi hoi. Don tra muon van duoc cap ma nhu cu (SePay), shop van nhan Zalo.
        $hgs_age = time() - strtotime($row->created . ' UTC');
        if ($hgs_age > 3 * DAY_IN_SECONDS || ($hgs_age > 30 * MINUTE_IN_SECONDS && !$req->get_param('late'))) return array('ok' => true, 'status' => 'old');
        return array('ok' => true, 'status' => 'wait');
    }
    // cap ma VIP cho mot don da tra tien: gan voi may da mua, bat dau tinh ngay luon
    // Bao Zalo cho don VIP Hong Sub (dung bot cua snippet "HGS - Bao don hang qua Zalo Bot")
    function hgs_vip_zalo($text) {
        if (!function_exists('hgs_zb_gui_tat_ca')) return;
        try { hgs_zb_gui_tat_ca($text); } catch (\Throwable $e) {}
    }
    function hgs_vip_zalo_tien($n) { return number_format((int) $n, 0, ',', '.') . 'đ'; }
    function hgs_vip_fulfil($row, $got, $ref) {
        global $wpdb;
        $o = hgs_vip_order_table();
        $t = hgs_vip_table();
        $now = time();
        $hgs_combo = null; $hgs_swc = '';
        if (hgs_combo_is($row->plan)) {   // Combo: bat Goi phan mem vinh vien truoc, roi cap VIP nhu don VIP thuong
            $hgs_combo = hgs_combo_of($row);
            $hgs_sr = clone $row; $hgs_sr->days = max(1, (int) hgs_sw_plan()['days']);   // shop 23/12/2026 "Combo goi Phan mem 1 nam + VIP 1 nam": Goi phan mem theo so ngay cua goi
            list($hgs_swc, ) = hgs_sw_fulfil($hgs_sr, $now);
            $row = clone $row; $row->plan = $hgs_combo['vip']; $row->lim = isset($hgs_combo['lim']) ? (int) $hgs_combo['lim'] : (int) $row->lim; $row->hint = isset($hgs_combo['hint']) ? (int) $hgs_combo['hint'] : (int) $row->hint; $row->quota = 0;
        }
        $hgs_gp = hgs_vip_plan_find($row->plan); $hgs_hrs = !empty($hgs_gp['hours']) ? (int) $hgs_gp['hours'] : 0;
        $hgs_secs = $hgs_hrs > 0 ? $hgs_hrs * HOUR_IN_SECONDS : max(1, (int) $row->days) * DAY_IN_SECONDS;
        $hgs_dur = $hgs_hrs > 0 ? $hgs_hrs . ' giờ' : (int) $row->days . ' ngày';
        if (hgs_sw_is_plan($row->plan)) { // Goi phan mem 1 nam: ma HSP rieng, khong dung toi ma VIP
list($code, $hgs_ext) = hgs_sw_fulfil($row, $now); $cur = $hgs_ext;
} elseif ((int) $row->quota > 0) { // goi theo cau: cong so cau vao ma theo cau cua may nay, khong co thi tao ma moi (khong han ngay)
$hgs_dur = number_format((int) $row->quota, 0, ',', '.') . ' câu';
$cur = $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE dev=%s AND off=0 AND quota>0 ORDER BY id DESC LIMIT 1", $row->dev));
if ($cur) {
$wpdb->query($wpdb->prepare("UPDATE $t SET quota=quota+%d, tier=%s, lim=0, hint=GREATEST(hint,%d) WHERE id=%d", (int) $row->quota, $row->plan, (int) $row->hint, $cur->id));
$code = $cur->code;
} else {
$code = '';
for ($try = 0; $try < 6 && $code === ''; $try++) {
$c = hgs_vip_new_code();
if ($wpdb->insert($t, array('code' => $c, 'note' => 'Mua tự động ' . $row->pay . ' (' . $row->plan . ')' . ($row->phone ? ' ' . $row->phone : ''), 'days' => 0, 'dev' => $row->dev, 'tier' => $row->plan, 'lim' => 0, 'hint' => (int) $row->hint, 'quota' => (int) $row->quota,
'created' => gmdate('Y-m-d H:i:s', $now), 'activated' => gmdate('Y-m-d H:i:s', $now)))) $code = $c;
}
}
} else {
// may nay dang co VIP con han: cong them ngay vao ma do
        $cur = $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE dev=%s AND off=0 AND expires > UTC_TIMESTAMP() ORDER BY expires DESC LIMIT 1", $row->dev));
        if ($cur) {
            $wpdb->query($wpdb->prepare("UPDATE $t SET days=days+%d, expires=DATE_ADD(expires, INTERVAL %d SECOND), tier=%s, lim=%d, hint=%d WHERE id=%d", $row->days, $hgs_secs, $row->plan, (int) $row->lim, (int) $row->hint, $cur->id));
            $code = $cur->code;
        } else {
            $code = '';
            for ($try = 0; $try < 6 && $code === ''; $try++) {
                $c = hgs_vip_new_code();
                if ($wpdb->insert($t, array('code' => $c, 'note' => 'Mua tự động ' . $row->pay . ' (' . $row->plan . ')' . ($row->phone ? ' ' . $row->phone : ''), 'days' => $row->days, 'dev' => $row->dev, 'tier' => $row->plan, 'lim' => (int) $row->lim, 'hint' => (int) $row->hint,
                    'created' => gmdate('Y-m-d H:i:s', $now), 'activated' => gmdate('Y-m-d H:i:s', $now), 'expires' => gmdate('Y-m-d H:i:s', $now + $hgs_secs)))) $code = $c;
            }
        }
        }
$wpdb->update($o, array('status' => 1, 'paid' => gmdate('Y-m-d H:i:s', $now), 'got' => (int) $got, 'ref' => substr((string) $ref, 0, 80), 'code' => $code), array('id' => $row->id));
        hgs_vip_zalo("💎 ĐƠN VIP HÓNG SUB – ĐÃ THANH TOÁN\n"
            . "Gói: " . ($hgs_combo ? $hgs_combo['name'] . " (VIP " . $hgs_dur . ", Gói phần mềm " . ((int) hgs_sw_plan()['days'] >= HGS_SW_FOREVER ? "vĩnh viễn" : (int) hgs_sw_plan()['days'] . " ngày") . ")" : $row->plan . " (" . $hgs_dur . ")") . "\n"
            . ($hgs_combo ? "Mã Gói phần mềm: " . ($hgs_swc !== '' ? $hgs_swc : '(chưa tạo được, kiểm tra trang Gói phần mềm)') . "\n" : "")
            . "Đã nhận: " . hgs_vip_zalo_tien($got) . "\n"
            . "SĐT khách: " . ($row->phone ? $row->phone : '(không có)') . "\n"
            . "Mã đơn: " . $row->pay . "\n"
            . "Mã VIP: " . $code . ($cur ? " (gia hạn thêm vào mã cũ)" : " (mã mới)") . "\n"
            . "Mã máy: " . $row->dev . "\n"
            . "Lúc: " . wp_date('H:i d/m/Y', null, new DateTimeZone('Asia/Ho_Chi_Minh')) . "\n"
            . (hgs_sw_is_plan($row->plan) ? "→ Gói phần mềm đã tự bật cho khách (dịch lên TV), không cần làm gì thêm." : (mb_stripos($row->plan, 'cài') !== false ? "→ VIP đã bật. Gói có CÀI ĐẶT TRỌN GÓI: gọi khách hỗ trợ cài đặt (SĐT ở trên)." : "→ VIP đã tự bật cho khách, không cần làm gì thêm.")));
        return $code;
    }
    // SePay goi vao day moi khi co tien vao tai khoan. Noi dung co "HSVxxxxxx" va du tien -> tu cap VIP.
    function hgs_vip_sepay($req) {
        global $wpdb;
        $key = (string) get_option('hgs_vip_sepay_key', '');
        $auth = (string) $req->get_header('authorization');
        if ($key === '' || stripos($auth, 'apikey ') !== 0 || !hash_equals($key, trim(substr($auth, 7)))) return new WP_REST_Response(array('success' => false, 'message' => 'unauthorized'), 401);
        $d = $req->get_json_params();
        if (!is_array($d)) $d = $req->get_params();
        update_option('hgs_vip_sepay_last', gmdate('Y-m-d H:i:s') . ' | ' . mb_substr((string) (isset($d['content']) ? $d['content'] : ''), 0, 80) . ' | ' . (int) (isset($d['transferAmount']) ? $d['transferAmount'] : 0), false);
        if (!isset($d['transferType']) || $d['transferType'] !== 'in') return array('success' => true);
        $txt = strtoupper((isset($d['code']) ? $d['code'] : '') . ' ' . (isset($d['content']) ? $d['content'] : '') . ' ' . (isset($d['description']) ? $d['description'] : ''));
        if (!preg_match('/HSV\s?(\d{6})(?!\d)/', $txt, $m)) return array('success' => true);
        $o = hgs_vip_order_table();
        $row = $wpdb->get_row($wpdb->prepare("SELECT * FROM $o WHERE pay=%s", 'HSV' . $m[1]));
        if (!$row) return array('success' => true);
        $ref = (string) (isset($d['id']) ? $d['id'] : '') . '/' . (string) (isset($d['referenceCode']) ? $d['referenceCode'] : '');
        if ((int) $row->status === 1 || ($row->ref !== '' && $row->ref === $ref)) return array('success' => true);   // da xu ly roi (SePay gui lai)
        $got = (int) $row->got + (int) (isset($d['transferAmount']) ? $d['transferAmount'] : 0);
        if ($got < (int) $row->amount) {   // chuyen thieu: ghi lai, doi chuyen them
            $wpdb->update($o, array('status' => 3, 'got' => $got, 'ref' => substr($ref, 0, 80)), array('id' => $row->id));
            hgs_vip_zalo("⚠️ ĐƠN VIP HÓNG SUB – CHUYỂN THIẾU TIỀN\n"
                . "Gói: " . $row->plan . "\n"
                . "Cần: " . hgs_vip_zalo_tien($row->amount) . " – Đã nhận: " . hgs_vip_zalo_tien($got) . "\n"
                . "SĐT khách: " . ($row->phone ? $row->phone : '(không có)') . "\n"
                . "Mã đơn: " . $row->pay . "\n"
                . "→ VIP CHƯA bật. Liên hệ khách chuyển thêm phần còn thiếu (ghi đúng nội dung " . $row->pay . ").");
            return array('success' => true);
        }
        hgs_vip_fulfil($row, $got, $ref);
        return array('success' => true);
    }
    function hgs_vip_check($req) {
        $row = hgs_vip_auth($req);
        if (is_wp_error($row)) return $row;
        $today = hgs_vip_date('Y-m-d');
        $hgs_q = isset($row->quota) ? (int) $row->quota : 0;
return array('ok' => true, 'q' => $hgs_q, 'left' => $hgs_q > 0 ? max(0, $hgs_q - (int) $row->nq) : null, 'pack' => hgs_vip_tier_name($row), 'until' => $row->until, 'days' => (int) $row->days, 'tier' => $hgs_q > 0 ? '' : hgs_vip_tier_name($row), 'lim' => (int) $row->lim,
            'hint' => (int) $row->hint ? 1 : 0, 'used' => $row->day === $today ? (int) $row->nday : 0, 'trial' => (string) $row->tier === HGS_VIP_TRIAL_TIER ? 1 : 0);
    }
    function hgs_vip_ask($req) {
        global $wpdb;
        $t = hgs_vip_table();
        $row = hgs_vip_auth($req);
        if (is_wp_error($row)) return $row;
        $key = hgs_vip_key();
        if ($key === '') return hgs_vip_err('vip_busy', 'Máy chủ VIP chưa sẵn sàng.', 503);
        // chong lam dung: so cau moi phut va moi ngay
        $mk = 'hgs_vip_m_' . $row->id . '_' . gmdate('YmdHi');
        $nm = (int) get_transient($mk);
        if ($nm >= HGS_VIP_PER_MIN) return hgs_vip_err('vip_limit', 'Dịch quá nhanh, chờ vài giây.', 429);
        set_transient($mk, $nm + 1, 120);
        $today = hgs_vip_date('Y-m-d');
        if ((int) $row->lim > 0 && $row->day === $today && (int) $row->nday >= (int) $row->lim) return hgs_vip_err('vip_limit', hgs_vip_lim_msg($row), 429);
        // 16/12/2026: hard cap on every call of a code, counted or not (same message as the plans' soft limit)
        if ($row->day === $today && (int) $row->nday >= HGS_VIP_PER_DAY) return hgs_vip_err('vip_limit', (int) $row->lim > 0 ? hgs_vip_lim_msg($row) : 'Máy chủ VIP đang cao điểm, bản dịch có thể chậm hơn một chút.', 429);
        if ($req->get_param('mode') === 'hint' && !(int) $row->hint) return array('ok' => true, 'data' => array('hint' => 'Gợi ý nhiệm vụ (trợ lý chơi game) không có trong gói VIP của mã này. Mua gói VIP mới trong mục Gói VIP để dùng.'), 'until' => $row->until);

        $prompt = trim(wp_check_invalid_utf8((string) $req->get_param('prompt')));
        $shape  = trim(wp_check_invalid_utf8((string) $req->get_param('shape')));
        $img    = (string) $req->get_param('img');
        if ($prompt === '' || mb_strlen($prompt) > 40000) return hgs_vip_err('vip_input', 'Câu gửi lên không hợp lệ.', 400);
        if (strlen($shape) > 2000) $shape = '';
$hgs_cnt = preg_match('/Existing Vietnamese:\s*<<<|Each already has a Vietnamese translation written by other players|kept in a shared store, each with the Vietnamese translation|You tell who says a subtitle line/', $prompt) ? 0 : 1; // cau kho dich chung, doan nguoi noi: khong tru vao goi theo cau
$hgs_q = isset($row->quota) ? (int) $row->quota : 0; // goi theo cau (khong han ngay): so cau da mua
$hgs_mon = hgs_vip_date('Y-m');
list($hgs_sd, $hgs_sm) = hgs_vip_soft($row);
// 16/12/2026: free (uncounted) calls today = nday - nd; past the code's free cap a re-check counts like any line
if (!$hgs_cnt && $row->day === $today && (int) $row->nday - (int) $row->nd >= ($hgs_sd > 0 ? min(HGS_VIP_FREE_DAY, $hgs_sd) : HGS_VIP_FREE_DAY)) $hgs_cnt = 1;
if ($hgs_cnt && $hgs_sd > 0 && (($row->day === $today && (int) $row->nd >= $hgs_sd) || ($row->mon === $hgs_mon && (int) $row->nmon >= $hgs_sm))) return hgs_vip_err('vip_limit', 'Máy chủ VIP đang cao điểm, bản dịch có thể chậm hơn một chút.', 429);
if ($hgs_q > 0 && (int) $row->nq >= $hgs_q) return hgs_vip_err('vip_limit', 'Gói VIP đã dùng hết ' . number_format($hgs_q, 0, ',', '.') . ' câu. Mua thêm gói câu trong mục Gói VIP, số câu được cộng dồn.', 429);
        $content = array();
        // the app puts the fixed instructions before this separator: cached by the AI, billed at a tenth on later lines
        $mk = strpos($prompt, "\n\n----------\n");
        $hgs_sep = ($mk !== false && $mk > 0) ? 1 : 0; $hgs_plen = strlen($prompt);
        if ($mk !== false && $mk > 0) {
            $content[] = array('type' => 'text', 'text' => substr($prompt, 0, $mk), 'cache_control' => array('type' => 'ephemeral'));
            $prompt = substr($prompt, $mk + strlen("\n\n----------\n"));
        }
        // khong co dau phan cach: may chu tu nhan ra phan huong dan co dinh lap lai giua cac cau de luu dem (gia 1/10)
        if (!$hgs_sep) {
            $hk = 'hgs_vip_pf_' . substr(md5(substr($prompt, 0, 80)), 0, 12); // moi loai yeu cau (dich, sua lai, kiem tra kho dich chung...) co phan huong dan rieng, dung chung cho moi khach
            $pf = (string) get_option($hk, ''); // luu trong CSDL (bo nho tam cua tep nhe khong giu duoc giua cac lan goi)
            if ($pf !== '' && strlen($prompt) > strlen($pf) && strncmp($prompt, $pf, strlen($pf)) === 0) {
                $content[] = array('type' => 'text', 'text' => $pf, 'cache_control' => array('type' => 'ephemeral'));
                $prompt = substr($prompt, strlen($pf));
                $hgs_sep = 2;
            } else {
                $prev = (string) get_option($hk . 'p', '');
                $n = min(strlen($prev), strlen($prompt));
                $i = 0;
                while ($i < $n && $prev[$i] === $prompt[$i]) $i++;
                $cut = $i > 0 ? strrpos(substr($prompt, 0, $i), "\n") : false;
                update_option($hk, ($cut !== false && $cut >= 2400) ? substr($prompt, 0, $cut + 1) : '', false);
                update_option($hk . 'p', $prompt, false);
            }
        }
        if ($img !== '') {
            if (strlen($img) > 2800000 || !preg_match('/^[A-Za-z0-9+\/=]+$/', $img)) return hgs_vip_err('vip_input', 'Ảnh gửi lên quá lớn.', 400);
            $content[] = array('type' => 'image', 'source' => array('type' => 'base64', 'media_type' => 'image/jpeg', 'data' => $img));
        }
        $content[] = array('type' => 'text', 'text' => $prompt . ($shape !== '' ? "\n\nReply with JSON only, exactly this shape: " . $shape : "\n\nReply with JSON only."));
        $body = array(
            'model'      => hgs_vip_model(),
            'max_tokens' => 1024,
            'system'     => $req->get_param('mode') === 'hint'
                ? 'You are a friendly video game guide for Vietnamese players. Look at the screenshot, work out the current quest, objective or puzzle, and help the player get past it. Follow the instructions in the message and reply with one JSON object only, no other words.'
                : 'You translate video game text into natural Vietnamese for players. Follow the instructions in the message and reply with one JSON object only, no other words.',
            'messages'   => array(array('role' => 'user', 'content' => $content)),
        );
// dich phu de: tat buoc 'suy nghi' cua Claude (mac dinh bat, lam moi cau cham them vai giay); goi y giai do van giu
if ($req->get_param('mode') !== 'hint') { $body['thinking'] = array('type' => 'disabled'); $body['output_config'] = array('effort' => 'low'); }
        $hgs_t0 = microtime(true);
$hgs_post = function ($b) use ($key) {
return wp_remote_post('https://api.anthropic.com/v1/messages', array(
'timeout' => 25,
'headers' => array('x-api-key' => $key, 'anthropic-version' => '2023-06-01', 'content-type' => 'application/json'),
'body' => wp_json_encode($b),
));
};
$r = $hgs_post($body);
// AI khong nhan kieu tat suy nghi: goi lai kieu cu
if (!is_wp_error($r) && (int) wp_remote_retrieve_response_code($r) === 400 && isset($body['thinking']) && preg_match('/thinking|effort|output_config/i', (string) wp_remote_retrieve_body($r))) {
unset($body['thinking'], $body['output_config']);
$r = $hgs_post($body);
}
        if (is_wp_error($r)) return hgs_vip_err('vip_busy', 'Máy chủ AI không trả lời, thử lại sau.', 502);
        $st = (int) wp_remote_retrieve_response_code($r);
        $j  = json_decode(wp_remote_retrieve_body($r), true);
        if ($st !== 200) {
            $em = is_array($j) && isset($j['error']['message']) ? (string) $j['error']['message'] : ('HTTP ' . $st);
            update_option('hgs_vip_last_err', gmdate('Y-m-d H:i') . ' ' . $st . ': ' . mb_substr($em, 0, 300), false);
            if (stripos($em, 'credit') !== false) return hgs_vip_err('vip_credit', 'Máy chủ VIP tạm hết lượt, shop đang xử lý.', 503);
            if ($st === 429 || $st === 529 || $st >= 500) return hgs_vip_err('vip_busy', 'AI đang bận, thử lại sau giây lát.', 503);
            return hgs_vip_err('vip_busy', 'Máy chủ VIP lỗi, shop đang xử lý.', 502);
        }
        $txt = '';
        foreach ((isset($j['content']) && is_array($j['content']) ? $j['content'] : array()) as $c) {
            if (isset($c['type']) && $c['type'] === 'text') $txt .= $c['text'];
        }
        $a = strpos($txt, '{');
        $b = strrpos($txt, '}');
        $data = ($a !== false && $b > $a) ? json_decode(substr($txt, $a, $b - $a + 1), true) : null;
        $tin  = (isset($j['usage']['input_tokens']) ? (int) $j['usage']['input_tokens'] : 0) + (int) round((isset($j['usage']['cache_creation_input_tokens']) ? (int) $j['usage']['cache_creation_input_tokens'] : 0) * 1.25);
        $tcr  = isset($j['usage']['cache_read_input_tokens']) ? (int) $j['usage']['cache_read_input_tokens'] : 0;
        $tout = isset($j['usage']['output_tokens']) ? (int) $j['usage']['output_tokens'] : 0;
        $hgs_dg = get_option('hgs_vip_diag', array());
        if (!is_array($hgs_dg)) $hgs_dg = array();
        $hgs_dg[] = array(gmdate('d/m H:i:s', time() + 7 * 3600), (int) $row->id, $hgs_sep, $hgs_plen, ($img !== '' ? 1 : 0), (isset($j['usage']['input_tokens']) ? (int) $j['usage']['input_tokens'] : 0), (isset($j['usage']['cache_creation_input_tokens']) ? (int) $j['usage']['cache_creation_input_tokens'] : 0), $tcr, $tout);
        if (count($hgs_dg) > 80) $hgs_dg = array_slice($hgs_dg, -80);
        update_option('hgs_vip_diag', $hgs_dg, false);
        $wpdb->query($wpdb->prepare(
            "UPDATE $t SET nd=IF(day=%s,nd+%d,%d), nday=IF(day=%s,nday+1,1), day=%s, nmon=IF(mon=%s,nmon+%d,%d), mon=%s, ntotal=ntotal+1, nq=nq+%d, tin=tin+%d, tout=tout+%d, cread=cread+%d, nimg=nimg+%d, last=%s WHERE id=%d",
            $today, $hgs_cnt, $hgs_cnt, $today, $today, $hgs_mon, $hgs_cnt, $hgs_cnt, $hgs_mon, ($hgs_q > 0 ? $hgs_cnt : 0), $tin, $tout, $tcr, ($img !== '' ? 1 : 0), gmdate('Y-m-d H:i:s'), $row->id));
        return array('ok' => true, 'data' => is_array($data) ? $data : null, 'until' => $row->until, 'left' => $hgs_q > 0 ? max(0, $hgs_q - (int) $row->nq - $hgs_cnt) : null, 'ms' => (int) round((microtime(true) - $hgs_t0) * 1000));
    }
}
add_action('rest_api_init', function () {
    register_rest_route('hgs-sub/v1', '/vip/check', array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => 'hgs_vip_check'));
    register_rest_route('hgs-sub/v1', '/vip/ask', array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => 'hgs_vip_ask'));
    register_rest_route('hgs-sub/v1', '/vip/plans', array('methods' => 'GET', 'permission_callback' => '__return_true', 'callback' => 'hgs_vip_plans_api'));
    register_rest_route('hgs-sub/v1', '/vip/register', array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => 'hgs_vip_register'));
    register_rest_route('hgs-sub/v1', '/vip/buy', array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => 'hgs_vip_buy'));
    register_rest_route('hgs-sub/v1', '/vip/order', array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => 'hgs_vip_order_status'));
    register_rest_route('hgs-sub/v1', '/vip/sepay', array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => 'hgs_vip_sepay'));
    register_rest_route('hgs-sub/v1', '/vip/reg', array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => 'hgs_vip_reg_status'));
    register_rest_route('hgs-sub/v1', '/vip/trial', array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => 'hgs_vip_trial'));
    register_rest_route('hgs-sub/v1', '/sw/check', array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => 'hgs_sw_check'));
    register_rest_route('hgs-sub/v1', '/sw/trial', array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => 'hgs_sw_trial'));
});

// ---------------- Trang quan tri: Hong Sub VIP ----------------
add_action('admin_menu', function () {
    global $wpdb;
    $n = 0;
    if (in_array(get_option('hgs_vip_db'), array('4', '5', '6', '7', '8'), true)) $n = (int) $wpdb->get_var("SELECT COUNT(*) FROM {$wpdb->prefix}hgs_vip_reg WHERE status=0");
    add_menu_page('Hóng Sub VIP', 'Hóng Sub VIP' . ($n ? ' <span class="awaiting-mod">' . $n . '</span>' : ''), 'manage_options', 'hgs-vip', 'hgs_vip_admin', 'dashicons-star-filled', 58);
});
add_action('admin_post_hgs_vip', function () {
    global $wpdb;
    if (!current_user_can('manage_options')) wp_die('no');
    check_admin_referer('hgs_vip');
    $t = hgs_vip_table();
    $do = isset($_POST['do']) ? sanitize_key($_POST['do']) : '';
    $id = isset($_POST['id']) ? (int) $_POST['id'] : 0;
    $msg = '';
    if ($do === 'key') {
        $k = trim(isset($_POST['key']) ? wp_unslash($_POST['key']) : '');
        if ($k !== '') { update_option('hgs_vip_claude_key', $k, false); $msg = 'Đã lưu khóa Claude.'; }
        $m = trim(isset($_POST['model']) ? sanitize_text_field(wp_unslash($_POST['model'])) : '');
        update_option('hgs_vip_model', $m, false);
        if ($msg === '') $msg = 'Đã lưu.';
    } elseif ($do === 'test') {
        $r = wp_remote_post('https://api.anthropic.com/v1/messages', array(
            'timeout' => 25,
            'headers' => array('x-api-key' => hgs_vip_key(), 'anthropic-version' => '2023-06-01', 'content-type' => 'application/json'),
            'body'    => wp_json_encode(array('model' => hgs_vip_model(), 'max_tokens' => 60,
                'messages' => array(array('role' => 'user', 'content' => 'Translate to Vietnamese, reply with the translation only: "Stay close to me."')))),
        ));
        if (is_wp_error($r)) $msg = 'Lỗi kết nối: ' . $r->get_error_message();
        else {
            $j = json_decode(wp_remote_retrieve_body($r), true);
            $msg = wp_remote_retrieve_response_code($r) === 200
                ? 'Khóa dùng được. Claude dịch: ' . (isset($j['content'][0]['text']) ? $j['content'][0]['text'] : '')
                : 'Khóa lỗi (' . wp_remote_retrieve_response_code($r) . '): ' . (isset($j['error']['message']) ? $j['error']['message'] : '');
        }
    } elseif ($do === 'plans') {
        $pl = array();
        $names = isset($_POST['pn']) ? (array) $_POST['pn'] : array();
        foreach ($names as $i => $nm) {
            $nm = mb_substr(sanitize_text_field(wp_unslash($nm)), 0, 60);
            $dd = isset($_POST['pd'][$i]) ? (int) $_POST['pd'][$i] : 0;
            $pr = isset($_POST['pp'][$i]) ? mb_substr(sanitize_text_field(wp_unslash($_POST['pp'][$i])), 0, 40) : '';
            $lm = isset($_POST['pl'][$i]) ? max(0, (int) $_POST['pl'][$i]) : 0;
            $ht = !empty($_POST['ph'][$i]) ? 1 : 0;
            $pk = isset($_POST['pk'][$i]) ? mb_substr(sanitize_textarea_field(wp_unslash($_POST['pk'][$i])), 0, 800) : '';
            $hh = isset($_POST['pg'][$i]) ? max(0, (int) $_POST['pg'][$i]) : 0;
$cq = isset($_POST['pq'][$i]) ? max(0, (int) $_POST['pq'][$i]) : 0;
            if ($nm !== '' && ($dd > 0 || $hh > 0 || $cq > 0)) $pl[] = array('name' => $nm, 'days' => $dd, 'hours' => $hh, 'cau' => $cq, 'price' => $pr, 'lim' => $lm, 'hint' => $ht, 'perks' => $pk);
        }
        update_option('hgs_vip_plans', $pl, false);
        update_option('hgs_vip_pay', mb_substr(sanitize_textarea_field(wp_unslash(isset($_POST['pay']) ? $_POST['pay'] : '')), 0, 600), false);
        update_option('hgs_vip_mail', sanitize_email(wp_unslash(isset($_POST['mail']) ? $_POST['mail'] : '')), false);
        $msg = 'Đã lưu gói và giá.';
    } elseif ($do === 'approve' && $id) {
        $r = hgs_vip_reg_table();
        $g = $wpdb->get_row($wpdb->prepare("SELECT * FROM $r WHERE id=%d", $id));
        if ($g && (int) $g->status === 0) {
            $days = max(1, min(3650, isset($_POST['days']) ? (int) $_POST['days'] : (int) $g->days));
            $gp = hgs_vip_plan_find($g->plan);
            $now = time();
            for ($try = 0; $try < 5; $try++) {
                $c = hgs_vip_new_code();
                if ($wpdb->insert($t, array('code' => $c, 'note' => $g->name . ' ' . $g->phone . ' (' . $g->plan . ')', 'days' => $days, 'dev' => $g->dev, 'tier' => $gp['name'], 'lim' => $gp['lim'], 'hint' => $gp['hint'],
                    'created' => gmdate('Y-m-d H:i:s', $now), 'activated' => gmdate('Y-m-d H:i:s', $now), 'expires' => !empty($gp['cau']) ? null : gmdate('Y-m-d H:i:s', $now + $days * DAY_IN_SECONDS), 'quota' => !empty($gp['cau']) ? (int) $gp['cau'] : 0))) {
                    $wpdb->update($r, array('status' => 1, 'code' => $c), array('id' => $id));
                    $msg = 'Đã cấp mã ' . $c . ' (' . $days . ' ngày) cho ' . $g->name . '. VIP tự bật trên máy khách trong khoảng 1 phút.';
                    break;
                }
            }
        }
    } elseif ($do === 'sepay') {
        if (!empty($_POST['newkey']) || get_option('hgs_vip_sepay_key', '') === '') update_option('hgs_vip_sepay_key', wp_generate_password(40, false, false), false);
        update_option('hgs_vip_autopay', !empty($_POST['autopay']) ? '1' : '', false);
        $b = array('bank' => sanitize_text_field(wp_unslash(isset($_POST['bk']) ? $_POST['bk'] : '')), 'acc' => preg_replace('/\s+/', '', sanitize_text_field(wp_unslash(isset($_POST['ba']) ? $_POST['ba'] : ''))), 'name' => sanitize_text_field(wp_unslash(isset($_POST['bn']) ? $_POST['bn'] : '')));
        if (!empty($_POST['bclear'])) delete_option('hgs_vip_bank');
        elseif ($b['bank'] !== '' && $b['acc'] !== '') update_option('hgs_vip_bank', $b, false);
        $msg = 'Đã lưu cài đặt thanh toán tự động.';
    } elseif ($do === 'testorder') {
        // don thu 2.000d: shop tu chuyen khoan de kiem tra SePay bao ve web va tu cap VIP
        $o = hgs_vip_order_table();
        $pay = 'HSV' . random_int(100000, 999999);
        $wpdb->insert($o, array('token' => wp_generate_password(32, false, false), 'pay' => $pay, 'dev' => 'dshoptest' . random_int(100000, 999999), 'plan' => 'ĐƠN THỬ', 'days' => 1,
            'amount' => 2000, 'phone' => '', 'ip' => hgs_vip_ip(), 'created' => gmdate('Y-m-d H:i:s')));
        set_transient('hgs_vip_testpay', $pay, 3600);
        $msg = 'Đã tạo đơn thử ' . $pay . ' (2.000đ). Quét mã QR bên dưới để chuyển thử.';
    } elseif ($do === 'paid' && $id) {
        $o = hgs_vip_order_table();
        $row = $wpdb->get_row($wpdb->prepare("SELECT * FROM $o WHERE id=%d", $id));
        if ($row && (int) $row->status !== 1) { $c = hgs_vip_fulfil($row, $row->amount, 'shop xác nhận tay'); $msg = 'Đã cấp VIP cho đơn ' . $row->pay . ' (mã ' . $c . ').'; }
    } elseif ($do === 'regdel' && $id) {
        $wpdb->delete(hgs_vip_reg_table(), array('id' => $id));
        $msg = 'Đã xóa đăng ký.';
    } elseif ($do === 'reject' && $id) {
        $wpdb->update(hgs_vip_reg_table(), array('status' => 2), array('id' => $id));
        $msg = 'Đã bỏ đăng ký này.';
    } elseif ($do === 'new') {
        $n = max(1, min(50, (int) $_POST['n']));
        $days = max(1, min(3650, (int) $_POST['days']));
        $note = mb_substr(sanitize_text_field(wp_unslash($_POST['note'])), 0, 160);
        $pls = hgs_vip_plans();
        $gp = isset($_POST['plan'], $pls[(int) $_POST['plan']]) ? $pls[(int) $_POST['plan']] : hgs_vip_plan_find('');
        $made = array();
        for ($i = 0; $i < $n; $i++) {
            for ($try = 0; $try < 5; $try++) {
                $c = hgs_vip_new_code();
                if ($wpdb->insert($t, array('code' => $c, 'note' => $note, 'days' => $days, 'tier' => $gp['name'], 'lim' => $gp['lim'], 'hint' => $gp['hint'], 'quota' => !empty($gp['cau']) ? (int) $gp['cau'] : 0, 'created' => gmdate('Y-m-d H:i:s')))) { $made[] = $c; break; }
            }
        }
        set_transient('hgs_vip_made', $made, 600);
        $msg = 'Đã tạo ' . count($made) . ' mã ' . $days . ' ngày.';
    } elseif ($id) {
        if ($do === 'unbind') { $wpdb->update($t, array('dev' => ''), array('id' => $id)); $msg = 'Đã gỡ máy: lần kích hoạt tới sẽ gắn máy mới.'; }
        if ($do === 'extend') {
            $d = max(1, min(3650, (int) $_POST['days']));
            $wpdb->query($wpdb->prepare("UPDATE $t SET days=days+%d, expires=IF(expires IS NULL,NULL,DATE_ADD(GREATEST(expires,UTC_TIMESTAMP()),INTERVAL %d DAY)) WHERE id=%d", $d, $d, $id));
            $msg = 'Đã gia hạn thêm ' . $d . ' ngày.';
        }
        if ($do === 'tier') {
            $pls = hgs_vip_plans();
            $pi = isset($_POST['plan']) ? (int) $_POST['plan'] : -1;
            if (isset($pls[$pi])) { $wpdb->update($t, array('tier' => $pls[$pi]['name'], 'lim' => $pls[$pi]['lim'], 'hint' => $pls[$pi]['hint']), array('id' => $id)); $msg = 'Đã đổi mã sang ' . $pls[$pi]['name'] . '.'; }
        }
        if ($do === 'addq') { $q = max(1, min(1000000, (int) $_POST['q'])); $wpdb->query($wpdb->prepare("UPDATE $t SET quota=quota+%d WHERE id=%d", $q, $id)); $msg = 'Đã thêm ' . number_format($q, 0, ',', '.') . ' câu vào mã (mã theo câu không tính hạn ngày).'; }
if ($do === 'lock') { $wpdb->query($wpdb->prepare("UPDATE $t SET off=1-off WHERE id=%d", $id)); $msg = 'Đã đổi trạng thái khóa.'; }
        if ($do === 'del') { $wpdb->delete($t, array('id' => $id)); $msg = 'Đã xóa mã.'; }
    }
    wp_safe_redirect(add_query_arg(array('page' => 'hgs-vip', 'msg' => rawurlencode($msg)), admin_url('admin.php')));
    exit;
});
if (!function_exists('hgs_vip_admin')) {
    function hgs_vip_admin() {
        global $wpdb;
        if (!current_user_can('manage_options')) return;
        $t = hgs_vip_table();
        $key = hgs_vip_key();
        $rows = $wpdb->get_results("SELECT * FROM $t ORDER BY id DESC LIMIT 500");
        $today = hgs_vip_date('Y-m-d');
        $sin = 0; $sout = 0; $ntoday = 0; $scr = 0;
        foreach ($rows as $r) { $sin += $r->tin; $scr += (int) $r->cread; $sout += $r->tout; if ($r->day === $today) $ntoday += $r->nday; }
        $usd = $sin / 1e6 * 0.10 + $sout / 1e6 * 0.50 + $scr / 1e6 * 0.01;   // gia Claude Haiku 5.5 (prompt duoi 100k token)
        $f = function ($do, $id, $label, $extra = '', $confirm = '') {
            return '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '" style="display:inline"' . ($confirm ? ' onsubmit="return confirm(\'' . esc_js($confirm) . '\')"' : '') . '>'
                . wp_nonce_field('hgs_vip', '_wpnonce', true, false) . '<input type="hidden" name="action" value="hgs_vip"><input type="hidden" name="do" value="' . esc_attr($do) . '"><input type="hidden" name="id" value="' . (int) $id . '">'
                . $extra . '<button class="button button-small">' . esc_html($label) . '</button></form> ';
        };
        echo '<div class="wrap"><h1>Hóng Sub VIP</h1>';
        if (!empty($_GET['msg'])) echo '<div class="notice notice-info"><p>' . esc_html(wp_unslash(rawurldecode($_GET['msg']))) . '</p></div>';
        $made = get_transient('hgs_vip_made');
        if ($made) { delete_transient('hgs_vip_made'); echo '<div class="notice notice-success"><p><b>Mã mới (sao chép gửi khách):</b></p><textarea readonly rows="' . min(12, count($made) + 1) . '" style="width:320px;font-family:monospace">' . esc_textarea(implode("\n", $made)) . '</textarea></div>'; }

        $ot = hgs_vip_order_table();
        $bank = hgs_vip_bank();
        $sk = (string) get_option('hgs_vip_sepay_key', '');
        $ap = get_option('hgs_vip_autopay', '') === '1';
        $own = get_option('hgs_vip_bank', array());
        echo '<h2>Mua VIP tự động (quét QR, SePay xác nhận tiền)</h2>';
        echo '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '" style="background:#fff;border:1px solid #dcdcde;padding:12px 16px;max-width:900px">' . wp_nonce_field('hgs_vip', '_wpnonce', true, false)
            . '<input type="hidden" name="action" value="hgs_vip"><input type="hidden" name="do" value="sepay">'
            . '<p><label><input type="checkbox" name="autopay" value="1"' . checked($ap, true, false) . '> <b>Bật mua tự động trong app</b> (khách chọn gói, quét QR, tiền vào là VIP tự bật)</label></p>'
            . '<p>Tài khoản nhận tiền: ' . ($bank ? '<b>' . esc_html($bank['bank']) . ' · …' . esc_html(substr($bank['acc'], -4)) . ' · ' . esc_html($bank['name']) . '</b> <span class="description">(lấy từ ' . esc_html($bank['src']) . ')</span>' : '<b style="color:#d63638">chưa có</b>') . '</p>'
            . '<details' . ($bank ? '' : ' open') . '><summary>Dùng tài khoản khác cho VIP</summary><p>Ngân hàng (mã, VD: VCB, MB, TCB, ACB, 970436) <input name="bk" value="' . esc_attr(isset($own['bank']) ? $own['bank'] : '') . '" style="width:120px"> Số tài khoản <input name="ba" value="" placeholder="' . (isset($own['acc']) ? '…' . esc_attr(substr($own['acc'], -4)) : '') . '" style="width:180px"> Tên chủ TK <input name="bn" value="' . esc_attr(isset($own['name']) ? $own['name'] : '') . '" style="width:200px"> <label><input type="checkbox" name="bclear" value="1"> dùng lại tài khoản VietQR của web</label></p></details>'
            . ($bank ? '<p>Mã QR thử (10.000đ, nội dung HSV000000) để kiểm tra đúng tài khoản: <br><img src="' . esc_url('https://img.vietqr.io/image/' . rawurlencode(hgs_vip_bin($bank['bank'])) . '-' . rawurlencode($bank['acc']) . '-compact2.png?amount=10000&addInfo=HSV000000&accountName=' . rawurlencode($bank['name'])) . '" alt="QR thử" style="width:180px;border:1px solid #ddd;margin-top:6px"></p>' : '')
            . '<p>Đường dẫn Webhook cho SePay: <code>' . esc_html(rest_url('hgs-sub/v1/vip/sepay')) . '</code></p>'
            . '<p>API Key cho SePay (chọn kiểu xác thực "API Key"): ' . ($sk ? '<code>' . esc_html($sk) . '</code>' : '<i>bấm Lưu để tạo</i>') . ' <label><input type="checkbox" name="newkey" value="1"> tạo key mới</label></p>'
            . '<p class="description">SePay báo gần nhất: ' . esc_html(get_option('hgs_vip_sepay_last', 'chưa có')) . '</p>'
            . '<button class="button button-primary">Lưu</button></form>';
        $tp = get_transient('hgs_vip_testpay');
        if ($tp && $bank) {
            $tr = $wpdb->get_row($wpdb->prepare("SELECT * FROM $ot WHERE pay=%s", $tp));
            echo '<div style="background:#fff;border:2px solid #ffb300;padding:12px 16px;max-width:900px;margin-top:10px"><b>Đơn thử ' . esc_html($tp) . ' · 2.000đ</b> — '
                . ($tr && (int) $tr->status === 1 ? '<b style="color:#008a20">ĐÃ NHẬN TIỀN, web đã tự cấp VIP ' . esc_html($tr->code) . '. SePay chạy đúng!</b>' : 'quét mã này bằng app ngân hàng, chuyển xong tải lại trang này sau vài giây.')
                . '<br><img src="' . esc_url('https://img.vietqr.io/image/' . rawurlencode(hgs_vip_bin($bank['bank'])) . '-' . rawurlencode($bank['acc']) . '-compact2.png?amount=2000&addInfo=' . rawurlencode($tp) . '&accountName=' . rawurlencode($bank['name'])) . '" style="width:200px;margin-top:8px"></div>';
        }
        echo '<p>' . $f('testorder', 0, 'Tạo đơn thử 2.000đ (kiểm tra SePay)') . '</p>';
        $ords = $wpdb->get_results("SELECT * FROM $ot ORDER BY id DESC LIMIT 40");
        echo '<h3>Đơn mua VIP</h3><table class="widefat striped" style="margin-bottom:18px"><thead><tr><th>Thời gian</th><th>Nội dung CK</th><th>Gói</th><th>Số tiền</th><th>SĐT</th><th>Trạng thái</th><th></th></tr></thead><tbody>';
        if (!$ords) echo '<tr><td colspan="7">Chưa có đơn nào.</td></tr>';
        foreach ($ords as $x) {
            $st = (int) $x->status === 1 ? '<span style="color:#008a20">Đã trả, VIP ' . esc_html($x->code) . '</span>' : ((int) $x->status === 3 ? '<b style="color:#d63638">Chuyển thiếu (' . number_format($x->got, 0, ',', '.') . 'đ)</b>' : 'Chờ chuyển khoản');
            echo '<tr><td>' . esc_html(hgs_vip_date('d/m H:i', strtotime($x->created . ' UTC'))) . '</td><td><code>' . esc_html($x->pay) . '</code></td><td>' . esc_html($x->plan) . '</td><td>' . number_format($x->amount, 0, ',', '.') . 'đ</td><td>' . esc_html($x->phone) . '</td><td>' . $st . '</td><td>'
                . ((int) $x->status !== 1 ? $f('paid', $x->id, 'Đã nhận tiền, cấp VIP', '', 'Xác nhận đã nhận tiền đơn ' . $x->pay . '?') : '') . '</td></tr>';
        }
        echo '</tbody></table>';
        $rt = hgs_vip_reg_table();
        $regs = $wpdb->get_results("SELECT * FROM $rt ORDER BY status=0 DESC, id DESC LIMIT 60");
        echo '<h2>Khách đăng ký VIP</h2><p class="description">Khách bấm "Đăng ký VIP" trong app sẽ hiện ở đây. Gọi / nhắn Zalo xác nhận và nhận tiền, rồi bấm <b>Cấp mã</b>: VIP tự bật trên máy khách, không cần gửi mã.</p>';
        echo '<table class="widefat striped" style="margin-bottom:18px"><thead><tr><th>Thời gian</th><th>Khách</th><th>SĐT / Zalo</th><th>Gói</th><th>Ghi chú</th><th>Trạng thái</th><th></th></tr></thead><tbody>';
        if (!$regs) echo '<tr><td colspan="7">Chưa có đăng ký nào.</td></tr>';
        foreach ($regs as $g) {
            $st = (int) $g->status === 0 ? '<b style="color:#d63638">Chờ duyệt</b>' : ((int) $g->status === 1 ? '<span style="color:#008a20">Đã cấp ' . esc_html($g->code) . '</span>' : 'Đã bỏ');
            echo '<tr><td>' . esc_html(hgs_vip_date('d/m H:i', strtotime($g->created . ' UTC'))) . '</td><td>' . esc_html($g->name) . '</td>'
                . '<td><a href="tel:' . esc_attr($g->phone) . '">' . esc_html($g->phone) . '</a> · <a href="https://zalo.me/' . esc_attr($g->phone) . '" target="_blank" rel="noopener">Zalo</a></td>'
                . '<td>' . esc_html($g->plan) . ($g->price !== '' ? ' · ' . esc_html($g->price) : '') . '</td><td>' . esc_html($g->note) . '</td><td>' . $st . '</td><td>'
                . ((int) $g->status === 0 ? $f('approve', $g->id, 'Cấp mã', '<input type="number" name="days" value="' . (int) $g->days . '" min="1" style="width:64px"> ngày ') . $f('reject', $g->id, 'Bỏ', '', 'Bỏ đăng ký của ' . $g->name . '?') : $f('regdel', $g->id, 'Xóa', '', 'Xóa đăng ký của ' . $g->name . '?'))
                . '</td></tr>';
        }
        echo '</tbody></table>';

        $pl = hgs_vip_plans();
        $npl = max(4, count($pl) + 2); while (count($pl) < $npl) $pl[] = array('name' => '', 'days' => '', 'hours' => '', 'price' => '');
        echo '<h2>Gói VIP và giá (hiện trong app)</h2><form method="post" action="' . esc_url(admin_url('admin-post.php')) . '">' . wp_nonce_field('hgs_vip', '_wpnonce', true, false)
            . '<input type="hidden" name="action" value="hgs_vip"><input type="hidden" name="do" value="plans"><table class="widefat" style="max-width:1100px"><thead><tr><th>Tên gói</th><th>Số ngày</th><th>Số giờ (gói theo giờ; 0 = tính theo ngày)</th><th>Số câu (gói theo câu, không hạn ngày)</th><th>Giá (để trống: shop báo giá qua Zalo)</th><th>Câu mỗi ngày (0 = không giới hạn)</th><th>Gợi ý nhiệm vụ</th><th>Quyền lợi hiện trong app (mỗi dòng một ý)</th></tr></thead><tbody>';
        foreach ($pl as $i => $x) {
            echo '<tr><td><input name="pn[' . $i . ']" value="' . esc_attr($x['name']) . '" placeholder="VD: 1 tháng"></td><td><input type="number" name="pd[' . $i . ']" value="' . esc_attr($x['days']) . '" style="width:80px"></td><td><input type="number" min="0" name="pg[' . $i . ']" value="' . esc_attr(!empty($x['hours']) ? $x['hours'] : '') . '" style="width:70px"></td><td><input type="number" min="0" name="pq[' . $i . ']" value="' . esc_attr(!empty($x['cau']) ? $x['cau'] : '') . '" style="width:90px"></td><td><input name="pp[' . $i . ']" value="' . esc_attr($x['price']) . '" placeholder="VD: 49.000đ"></td>'
                . '<td><input type="number" min="0" name="pl[' . $i . ']" value="' . esc_attr(isset($x['lim']) ? $x['lim'] : '') . '" style="width:90px"></td>'
                . '<td><input type="checkbox" name="ph[' . $i . ']" value="1"' . checked(!empty($x['hint']), true, false) . '></td>'
                . '<td><textarea name="pk[' . $i . ']" rows="4" style="width:100%">' . esc_textarea(isset($x['perks']) ? $x['perks'] : '') . '</textarea></td></tr>';
        }
        echo '</tbody></table><p>Hướng dẫn thanh toán hiện cho khách sau khi đăng ký (không bắt buộc):<br><textarea name="pay" rows="3" style="width:640px" placeholder="VD: Shop sẽ gọi xác nhận. Chuyển khoản: ...">' . esc_textarea(get_option('hgs_vip_pay', '')) . '</textarea></p>'
            . '<p>Email nhận báo đăng ký mới: <input type="email" name="mail" value="' . esc_attr(get_option('hgs_vip_mail', '')) . '" placeholder="' . esc_attr(get_option('admin_email')) . '" style="width:300px"></p>'
            . '<button class="button button-primary">Lưu gói và giá</button></form>';

        echo '<h2>1. Khóa Claude</h2><form method="post" action="' . esc_url(admin_url('admin-post.php')) . '">' . wp_nonce_field('hgs_vip', '_wpnonce', true, false)
            . '<input type="hidden" name="action" value="hgs_vip"><input type="hidden" name="do" value="key"><table class="form-table">'
            . '<tr><th>Khóa API (sk-ant-...)</th><td><input type="password" name="key" autocomplete="new-password" style="width:420px" placeholder="' . ($key ? 'Đã lưu, đuôi …' . esc_attr(substr($key, -4)) . ' (để trống nếu không đổi)' : 'Dán khóa tạo ở platform.claude.com') . '">'
            . (defined('HGS_CLAUDE_KEY') ? '<p class="description">Đang dùng khóa trong wp-config.php.</p>' : '') . '</td></tr>'
            . '<tr><th>Model</th><td><input name="model" value="' . esc_attr(get_option('hgs_vip_model', '')) . '" placeholder="' . esc_attr(HGS_VIP_MODEL) . '" style="width:240px"><p class="description">Để trống: ' . esc_html(HGS_VIP_MODEL) . ' (rẻ, nhanh, đọc được ảnh).</p></td></tr>'
            . '</table><button class="button button-primary">Lưu</button></form><p>' . ($key ? $f('test', 0, 'Thử khóa') : '') . '</p>';
        $le = get_option('hgs_vip_last_err', '');
        if ($le) echo '<p class="description">Lỗi gần nhất từ Claude: ' . esc_html($le) . '</p>';

        $selp = '';
        foreach (hgs_vip_plans() as $i => $x) $selp .= '<option value="' . (int) $i . '">' . esc_html($x['name']) . '</option>';
        echo '<h2>2. Tạo mã VIP</h2><form method="post" action="' . esc_url(admin_url('admin-post.php')) . '">' . wp_nonce_field('hgs_vip', '_wpnonce', true, false)
            . '<input type="hidden" name="action" value="hgs_vip"><input type="hidden" name="do" value="new">'
            . 'Gói <select name="plan">' . $selp . '</select> · Số mã <input type="number" name="n" value="1" min="1" max="50" style="width:60px"> · Số ngày <input type="number" name="days" value="30" min="1" style="width:70px"> (tính từ lúc khách kích hoạt) · Ghi chú <input name="note" placeholder="Tên / SĐT khách" style="width:220px"> '
            . '<button class="button button-primary">Tạo mã</button></form>';

        echo '<h2>3. Danh sách mã</h2><p>Hôm nay: <b>' . (int) $ntoday . '</b> câu · Tổng đã dùng ước tính: <b>$' . number_format($usd, 2) . '</b> ≈ <b>' . number_format($usd * 26100, 0, ',', '.') . 'đ</b> (' . number_format($sin) . ' token vào, ' . number_format($sout) . ' token ra)</p>';
        echo '<table class="widefat striped"><thead><tr><th>Mã</th><th>Gói / Ghi chú</th><th>Trạng thái</th><th>Máy</th><th>Câu hôm nay / tổng · tiền API</th><th>Dùng lần cuối</th><th></th></tr></thead><tbody>';
        if (!$rows) echo '<tr><td colspan="7">Chưa có mã nào.</td></tr>';
        foreach ($rows as $r) {
            $exp = $r->expires ? strtotime($r->expires . ' UTC') : 0;
            if ((int) $r->off) $s = '<span style="color:#b32d2e">Đã khóa</span>';
            elseif ((int) $r->quota > 0) $s = ((int) $r->nq >= (int) $r->quota ? '<span style="color:#b32d2e">Hết câu</span>' : '<span style="color:#008a20">Còn ' . number_format((int) $r->quota - (int) $r->nq, 0, ',', '.') . ' câu</span>') . ' / ' . number_format((int) $r->quota, 0, ',', '.') . ' câu' . (!$r->activated ? ' · chưa kích hoạt' : '');
elseif (!$r->activated) $s = 'Chưa kích hoạt (' . (int) $r->days . ' ngày)';
            elseif ($exp && $exp < time()) $s = '<span style="color:#b32d2e">Hết hạn ' . esc_html(hgs_vip_date('d/m/Y', $exp)) . '</span>';
            else $s = '<span style="color:#008a20">Còn ' . max(0, ceil(($exp - time()) / DAY_IN_SECONDS)) . ' ngày</span> (đến ' . esc_html(hgs_vip_date('d/m/Y', $exp)) . ')';
            echo '<tr><td><code>' . esc_html($r->code) . '</code></td><td><b>' . esc_html(hgs_vip_tier_name($r) === 'VIP' ? 'Gói cũ' : $r->tier) . '</b><br>' . esc_html($r->note) . '</td><td>' . $s . '</td><td>' . ($r->dev ? '…' . esc_html(substr($r->dev, -6)) : '—') . '</td>'
                . '<td>' . ($r->day === $today ? (int) $r->nday : 0) . ((int) $r->lim ? ' (tối đa ' . number_format($r->lim, 0, ',', '.') . ')' : '') . ' / ' . (int) $r->ntotal . ($r->mon === hgs_vip_date('Y-m') ? '<br><small>Câu AI hôm nay ' . ($r->day === $today ? (int) $r->nd : 0) . ' · tháng này ' . (int) $r->nmon . '</small>' : '') . hgs_vip_cost_html($r) . '</td><td>' . ($r->last ? esc_html(hgs_vip_date('d/m H:i', strtotime($r->last . ' UTC'))) : '—') . '</td><td>'
                . ($r->dev ? $f('unbind', $r->id, 'Gỡ máy') : '')
                . $f('extend', $r->id, 'Gia hạn', '<input type="number" name="days" value="30" min="1" style="width:56px"> ')
                . $f('tier', $r->id, 'Đổi gói', '<select name="plan">' . $selp . '</select> ')
                . $f('addq', $r->id, 'Thêm câu', '<input type="number" name="q" value="5000" min="1" style="width:70px"> ')
. $f('lock', $r->id, (int) $r->off ? 'Mở khóa' : 'Khóa')
                . $f('del', $r->id, 'Xóa', '', 'Xóa mã ' . $r->code . '?')
                . '</td></tr>';
        }
        echo '</tbody></table></div>';
    }
}

// Tep may chu VIP nhe /hgs-vip.php (cung viec voi /vip/ask, khong nap ca WordPress, nhanh hon khoang nua giay moi cau).
// Ghi lai tep: quan tri vien mo /wp-admin/?hgs_vipfile=install (xem: ?hgs_vipfile=status). App tu quay ve /vip/ask neu tep loi.
add_action('admin_init', function () {
if (empty($_GET['hgs_vipfile']) || !current_user_can('manage_options')) return;
$act = sanitize_key($_GET['hgs_vipfile']);
$f = untrailingslashit(ABSPATH) . '/hgs-vip.php';
$out = array('act' => $act);
if ($act === 'install') {
$code = <<<'HGSVIPLITE'
<?php
/* Hong Sub VIP, ban nhe: cung viec voi /wp-json/hgs-sub/v1/vip/ask (snippet "Hong Sub VIP - may chu goi VIP")
   nhung chi nap CSDL va tuy chon cua WordPress, khong nap giao dien va plugin: moi cau nhanh hon khoang nua giay.
   App goi day truoc; neu tep nay loi hoac chua san sang thi app quay ve duong cu. Tep nay do snippet ghi ra, sua o snippet. */
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');
$hgsv_m = isset($_SERVER['REQUEST_METHOD']) ? $_SERVER['REQUEST_METHOD'] : '';
if ($hgsv_m === 'OPTIONS') { http_response_code(204); exit; }
if (isset($_GET['ssetest'])) {   // kiem tra may chu co gui chu dan duoc khong (khong can ma VIP)
  header('Content-Type: text/event-stream; charset=utf-8'); header('X-Accel-Buffering: no'); header('Cache-Control: no-cache, no-transform');
  @ini_set('zlib.output_compression', '0'); while (ob_get_level()) @ob_end_flush();
  echo ': ' . str_repeat(' ', 4096) . "\n\n"; @flush();
  for ($i = 0; $i < 5; $i++) { echo 'data: {"i":' . $i . ',"t":' . round(microtime(true) * 1000) . "}\n\n"; @flush(); usleep(400000); }
  exit;
}

$GLOBALS['hgsv_sse'] = false;   // da bat dau gui chu dan (stream): ket qua cuoi gui thanh mot su kien
function hgsv_out($st, $a) { if (!empty($GLOBALS['hgsv_sse'])) { $a['final'] = 1; echo 'data: ' . json_encode($a, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n\n"; @flush(); exit; } http_response_code($st); echo json_encode($a, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES); exit; }
function hgsv_err($code, $msg, $st) { hgsv_out($st, array('code' => $code, 'message' => $msg, 'data' => array('status' => $st))); }
if ($hgsv_m !== 'POST') hgsv_err('vip_input', 'Chỉ nhận POST.', 405);
$hgsv_raw = file_get_contents('php://input');
if (strlen($hgsv_raw) > 3000000) hgsv_err('vip_input', 'Ảnh gửi lên quá lớn.', 400);
$in = json_decode($hgsv_raw, true);
if (!is_array($in)) hgsv_err('vip_input', 'Câu gửi lên không hợp lệ.', 400);

define('SHORTINIT', true);
require __DIR__ . '/wp-load.php';
global $wpdb;
/* the full server keeps the table up to date; the light one only works on a table it knows */
if (!isset($wpdb) || get_option('hgs_vip_db') !== '8' || !function_exists('curl_init') || !function_exists('get_transient')) hgsv_err('vip_light', 'Dùng máy chủ đầy đủ.', 503);

function hgsv_utf8($s) { $s = (string) $s; return function_exists('wp_check_invalid_utf8') ? wp_check_invalid_utf8($s) : (mb_check_encoding($s, 'UTF-8') ? $s : ''); }
function hgsv_vn($fmt, $ts) { return gmdate($fmt, $ts + 7 * 3600); }   // gio Viet Nam (khong doi gio mua he)
$per_min = 40; $per_day = 6000;   // nhu HGS_VIP_PER_MIN, HGS_VIP_PER_DAY cua snippet
$t = $wpdb->prefix . 'hgs_vip';
$hour = defined('HOUR_IN_SECONDS') ? HOUR_IN_SECONDS : 3600; $day = defined('DAY_IN_SECONDS') ? DAY_IN_SECONDS : 86400;

/* kiem tra ma + may; lan dau thi gan may va bat dau tinh ngay (nhu hgs_vip_auth) */
$ip = isset($_SERVER['REMOTE_ADDR']) ? (string) $_SERVER['REMOTE_ADDR'] : '';
$ipk = 'hgs_vip_bad_' . md5($ip);
if ((int) get_transient($ipk) > 30) hgsv_err('vip_limit', 'Nhập sai mã quá nhiều lần. Thử lại sau 1 giờ.', 429);
$code = substr(preg_replace('/[^A-Z0-9-]/', '', strtoupper(isset($in['code']) ? (string) $in['code'] : '')), 0, 20);
$dev = substr(preg_replace('/[^a-zA-Z0-9]/', '', isset($in['dev']) ? (string) $in['dev'] : ''), 0, 40);
if (strlen($dev) < 8) hgsv_err('vip_bad', 'Thiếu mã máy.', 400);
$row = $code !== '' ? $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE code=%s", $code)) : null;
if (!$row) {
  set_transient($ipk, (int) get_transient($ipk) + 1, $hour);
  hgsv_err('vip_bad', 'Mã VIP không đúng. Kiểm tra lại từng ký tự, hoặc nhắn nhóm Telegram Hóng Sub (t.me/honggamesub).', 403);
}
if ((int) $row->off) hgsv_err('vip_off', 'Mã VIP này đã bị khóa. Nhắn nhóm Telegram Hóng Sub (t.me/honggamesub).', 403);
$now = time();
if ($row->dev === '') {
  $exp = gmdate('Y-m-d H:i:s', $now + max(1, (int) $row->days) * $day);
  $wpdb->query($wpdb->prepare("UPDATE $t SET dev=%s, activated=IFNULL(activated,%s), expires=IF(quota>0,expires,IFNULL(expires,%s)) WHERE id=%d AND dev=''",
    $dev, gmdate('Y-m-d H:i:s', $now), $exp, $row->id));
  $row = $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE id=%d", $row->id));
}
if ($row->dev !== $dev) hgsv_err('vip_device', 'Mã VIP này đang dùng trên máy khác. Muốn đổi máy, nhắn nhóm Telegram Hóng Sub (t.me/honggamesub).', 403);
$until = ($row->expires && empty($row->quota)) ? strtotime($row->expires . ' UTC') : 0;
if ($until && $until < $now) hgsv_err('vip_expired', 'Mã VIP đã hết hạn ngày ' . hgsv_vn('d/m/Y', $until) . '. Gia hạn tại Hóng Game Store, hoặc nhắn nhóm Telegram Hóng Sub (t.me/honggamesub).', 403);

/* dich (nhu hgs_vip_ask) */
$key = defined('HGS_CLAUDE_KEY') && HGS_CLAUDE_KEY ? HGS_CLAUDE_KEY : (string) get_option('hgs_vip_claude_key', '');
if ($key === '') hgsv_err('vip_busy', 'Máy chủ VIP chưa sẵn sàng.', 503);
$mk = 'hgs_vip_m_' . $row->id . '_' . gmdate('YmdHi');
$nm = (int) get_transient($mk);
if ($nm >= $per_min) hgsv_err('vip_limit', 'Dịch quá nhanh, chờ vài giây.', 429);
set_transient($mk, $nm + 1, 120);
$today = hgsv_vn('Y-m-d', $now);
$lim = isset($row->lim) ? (int) $row->lim : $per_day;
if ($lim > 0 && $row->day === $today && (int) $row->nday >= $lim) hgsv_err('vip_limit', 'Gói ' . (isset($row->tier) && $row->tier !== '' ? $row->tier : 'VIP') . ' dịch tối đa ' . number_format($lim, 0, ',', '.') . ' câu mỗi ngày, hôm nay đã dùng hết. Mai dùng tiếp, hoặc nâng cấp gói VIP để dịch nhiều hơn.', 429);
// 16/12/2026: $per_day is now a hard cap on every call of a code, counted or not (as HGS_VIP_PER_DAY in the snippet)
if ($row->day === $today && (int) $row->nday >= $per_day) hgsv_err('vip_limit', $lim > 0 ? 'Gói ' . (isset($row->tier) && $row->tier !== '' ? $row->tier : 'VIP') . ' dịch tối đa ' . number_format(min($lim, $per_day), 0, ',', '.') . ' câu mỗi ngày, hôm nay đã dùng hết. Mai dùng tiếp, hoặc nâng cấp gói VIP để dịch nhiều hơn.' : 'Máy chủ VIP đang cao điểm, bản dịch có thể chậm hơn một chút.', 429);

$prompt = trim(hgsv_utf8(isset($in['prompt']) ? $in['prompt'] : ''));
$shape = trim(hgsv_utf8(isset($in['shape']) ? $in['shape'] : ''));
$img = isset($in['img']) ? (string) $in['img'] : '';
$mode = isset($in['mode']) ? (string) $in['mode'] : '';
$hgsv_want = !empty($in['stream']) && $img === '' && $mode === '';   // app xin gui chu dan: cau dau viet xong la app hien va doc truoc

if ($mode === 'hint' && isset($row->hint) && !(int) $row->hint) hgsv_out(200, array('ok' => true, 'data' => array('hint' => 'Gợi ý nhiệm vụ (trợ lý chơi game) không có trong gói VIP của mã này. Mua gói VIP mới trong mục Gói VIP để dùng.'), 'until' => $until, 'lite' => 1));
if ($prompt === '' || mb_strlen($prompt) > 40000) hgsv_err('vip_input', 'Câu gửi lên không hợp lệ.', 400);
if (strlen($shape) > 2000) $shape = '';
$hgs_cnt = preg_match('/Existing Vietnamese:\s*<<<|Each already has a Vietnamese translation written by other players|kept in a shared store, each with the Vietnamese translation|You tell who says a subtitle line/', $prompt) ? 0 : 1; // cau kho dich chung, doan nguoi noi: khong tru vao goi theo cau
$hgs_q = isset($row->quota) ? (int) $row->quota : 0; // goi theo cau (khong han ngay): so cau da mua
$hgs_mon = gmdate('Y-m', $now + 7 * 3600);
// han muc ngam cua goi theo thang (nhu hgs_vip_soft cua snippet): 1.500 cau AI / ngay, 30.000 / thang; ma dung thu 400 / ngay
$hgs_sd = 0; $hgs_sm = 0;
if ((int) $row->quota === 0 && (int) $row->lim === 0) { if ((string) $row->tier === 'VIP dùng thử') { $hgs_sd = 400; $hgs_sm = 400; } else { $hgs_sd = 1500; $hgs_sm = 30000; } }
// 16/12/2026: re-check calls are free only up to 1.500 a day per code (as HGS_VIP_FREE_DAY in the snippet), then they count
if (!$hgs_cnt && $row->day === $today && (int) $row->nday - (int) $row->nd >= ($hgs_sd > 0 ? min(1500, $hgs_sd) : 1500)) $hgs_cnt = 1;
if ($hgs_cnt && $hgs_sd > 0 && (($row->day === $today && (int) $row->nd >= $hgs_sd) || ($row->mon === $hgs_mon && (int) $row->nmon >= $hgs_sm))) hgsv_err('vip_limit', 'Máy chủ VIP đang cao điểm, bản dịch có thể chậm hơn một chút.', 429);
if ($hgs_q > 0 && (int) $row->nq >= $hgs_q) hgsv_err('vip_limit', 'Gói VIP đã dùng hết ' . number_format($hgs_q, 0, ',', '.') . ' câu. Mua thêm gói câu trong mục Gói VIP, số câu được cộng dồn.', 429);
$content = array();
$mk = strpos($prompt, "\n\n----------\n");   // fixed instructions before the separator: cached, a tenth of the price
$hgs_sep = ($mk !== false && $mk > 0) ? 1 : 0; $hgs_plen = strlen($prompt);
$hgs_lcp = -1; $hgs_lcs = -1; $hgs_snip = '';
if ($mk !== false && $mk > 0) {
  $content[] = array('type' => 'text', 'text' => substr($prompt, 0, $mk), 'cache_control' => array('type' => 'ephemeral'));
  $prompt = substr($prompt, $mk + strlen("\n\n----------\n"));
}
// khong co dau phan cach: may chu tu nhan ra phan huong dan co dinh lap lai giua cac cau de luu dem (gia 1/10)
if (!$hgs_sep) {
  $hk = 'hgs_vip_pf_' . substr(md5(substr($prompt, 0, 80)), 0, 12); // moi loai yeu cau (dich, sua lai, kiem tra kho dich chung...) co phan huong dan rieng, dung chung cho moi khach
  $pf = (string) get_option($hk, ''); // luu trong CSDL (bo nho tam cua tep nhe khong giu duoc giua cac lan goi)
  if ($pf !== '' && strlen($prompt) > strlen($pf) && strncmp($prompt, $pf, strlen($pf)) === 0) {
    $content[] = array('type' => 'text', 'text' => $pf, 'cache_control' => array('type' => 'ephemeral'));
    $prompt = substr($prompt, strlen($pf));
    $hgs_sep = 2;
  } else {
    $prev = (string) get_option($hk . 'p', '');
    $n = min(strlen($prev), strlen($prompt));
    $i = 0;
    while ($i < $n && $prev[$i] === $prompt[$i]) $i++;
    $hgs_lcp = $i; $s = 0; $lp = strlen($prev); $lq = strlen($prompt); while ($s < $n && $prev[$lp - 1 - $s] === $prompt[$lq - 1 - $s]) $s++; $hgs_lcs = $s; $hgs_snip = mb_substr(substr($prompt, max(0, $i - 60), 220), 0, 120);
    $cut = $i > 0 ? strrpos(substr($prompt, 0, $i), "\n") : false;
    update_option($hk, ($cut !== false && $cut >= 2400) ? substr($prompt, 0, $cut + 1) : '', false);
    update_option($hk . 'p', $prompt, false);
  }
}
if ($img !== '') {
  if (strlen($img) > 2800000 || !preg_match('/^[A-Za-z0-9+\/=]+$/', $img)) hgsv_err('vip_input', 'Ảnh gửi lên quá lớn.', 400);
  $content[] = array('type' => 'image', 'source' => array('type' => 'base64', 'media_type' => 'image/jpeg', 'data' => $img));
}
$content[] = array('type' => 'text', 'text' => $prompt . ($shape !== '' ? "\n\nReply with JSON only, exactly this shape: " . $shape : "\n\nReply with JSON only."));
$m = trim((string) get_option('hgs_vip_model', ''));
$body = array(
  'model' => $m !== '' ? $m : 'claude-haiku-5-5',
  'max_tokens' => 1024,
  'system' => $mode === 'hint'
    ? 'You are a friendly video game guide for Vietnamese players. Look at the screenshot, work out the current quest, objective or puzzle, and help the player get past it. Follow the instructions in the message and reply with one JSON object only, no other words.'
    : 'You translate video game text into natural Vietnamese for players. Follow the instructions in the message and reply with one JSON object only, no other words.',
  'messages' => array(array('role' => 'user', 'content' => $content)),
);
if ($mode !== 'hint') { $body['thinking'] = array('type' => 'disabled'); $body['output_config'] = array('effort' => 'low'); }   // dich phu de: khong 'suy nghi'
$t0 = microtime(true);
/* goi AI va gui chu dan ve app trong luc AI dang viet (25/11/2026: "AI dich toi dau hien va doc toi do").
   Loi tu AI (khong phai 200) thi tra ve nguyen van nhu hgsv_post, chua gui gi cho app. Xong thi tra ve nhu mot cau
   tra loi binh thuong (content + usage) de phan sau giu nguyen. */
function hgsv_post_stream($key, $b) {
  $b['stream'] = true;
  $st = 0; $raw = ''; $buf = ''; $txt = ''; $u = array(); $sent = 0; $evErr = '';
  $c = curl_init('https://api.anthropic.com/v1/messages');
  curl_setopt_array($c, array(CURLOPT_POST => true, CURLOPT_TIMEOUT => 25, CURLOPT_CONNECTTIMEOUT => 8,
    CURLOPT_HTTPHEADER => array('x-api-key: ' . $key, 'anthropic-version: 2023-06-01', 'content-type: application/json'),
    CURLOPT_POSTFIELDS => json_encode($b, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
    CURLOPT_WRITEFUNCTION => function ($ch, $data) use (&$st, &$raw, &$buf, &$txt, &$u, &$sent, &$evErr) {
      if (!$st) $st = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
      if ($st !== 200) { $raw .= $data; return strlen($data); }
      $buf .= $data;
      while (($p = strpos($buf, "\n")) !== false) {
        $ln = rtrim(substr($buf, 0, $p), "\r"); $buf = substr($buf, $p + 1);
        if (strncmp($ln, 'data:', 5) !== 0) continue;
        $e = json_decode(trim(substr($ln, 5)), true);
        if (!is_array($e) || !isset($e['type'])) continue;
        if ($e['type'] === 'message_start' && isset($e['message']['usage']) && is_array($e['message']['usage'])) $u = array_merge($u, $e['message']['usage']);
        elseif ($e['type'] === 'message_delta' && isset($e['usage']) && is_array($e['usage'])) $u = array_merge($u, $e['usage']);
        elseif ($e['type'] === 'error') $evErr = isset($e['error']['message']) ? (string) $e['error']['message'] : 'error';
        elseif ($e['type'] === 'content_block_delta' && isset($e['delta']['type']) && $e['delta']['type'] === 'text_delta') {
          $d = (string) $e['delta']['text']; $txt .= $d;
          if (!$sent) {
            $sent = 1; $GLOBALS['hgsv_sse'] = true;
            header('Content-Type: text/event-stream; charset=utf-8'); header('X-Accel-Buffering: no'); header('Cache-Control: no-cache, no-transform');
            @ini_set('zlib.output_compression', '0'); while (ob_get_level()) @ob_end_flush();
            echo ': ' . str_repeat(' ', 4096) . "\n\n";
          }
          echo 'data: ' . json_encode(array('d' => $d), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n\n"; @flush();
        }
      }
      return strlen($data);
    }));
  $ok = curl_exec($c);
  if (!$st) $st = (int) curl_getinfo($c, CURLINFO_RESPONSE_CODE);
  curl_close($c);
  if ($st !== 200) return array($ok === false && $raw === '', $st, $raw);
  if ($txt === '') return array($evErr === '' && $ok === false, $evErr !== '' ? 529 : 502, json_encode(array('error' => array('message' => $evErr !== '' ? $evErr : 'empty'))));
  return array(false, 200, json_encode(array('content' => array(array('type' => 'text', 'text' => $txt)), 'usage' => $u), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
}
function hgsv_post($key, $b) {
  $u = defined('HGS_VIP_API') ? HGS_VIP_API : 'https://api.anthropic.com/v1/messages';
  $c = curl_init($u);
  curl_setopt_array($c, array(CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 25, CURLOPT_CONNECTTIMEOUT => 8,
    CURLOPT_HTTPHEADER => array('x-api-key: ' . $key, 'anthropic-version: 2023-06-01', 'content-type: application/json'),
    CURLOPT_POSTFIELDS => json_encode($b, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)));
  $txt = curl_exec($c); $st = (int) curl_getinfo($c, CURLINFO_RESPONSE_CODE); $bad = $txt === false; curl_close($c);
  return array($bad, $st, $bad ? '' : (string) $txt);
}
list($bad, $st, $res) = $hgsv_want ? hgsv_post_stream($key, $body) : hgsv_post($key, $body);
if (!$bad && $st === 400 && preg_match('/thinking|effort|output_config/i', $res)) {   // AI khong nhan kieu tat suy nghi: goi lai kieu cu
  unset($body['thinking'], $body['output_config']);
  list($bad, $st, $res) = $hgsv_want ? hgsv_post_stream($key, $body) : hgsv_post($key, $body);
}
if ($bad) hgsv_err('vip_busy', 'Máy chủ AI không trả lời, thử lại sau.', 502);
$j = json_decode($res, true);
if ($st !== 200) {
  $em = is_array($j) && isset($j['error']['message']) ? (string) $j['error']['message'] : ('HTTP ' . $st);
  update_option('hgs_vip_last_err', gmdate('Y-m-d H:i') . ' ' . $st . ': ' . mb_substr($em, 0, 300), false);
  if (stripos($em, 'credit') !== false) hgsv_err('vip_credit', 'Máy chủ VIP tạm hết lượt, shop đang xử lý.', 503);
  if ($st === 429 || $st === 529 || $st >= 500) hgsv_err('vip_busy', 'AI đang bận, thử lại sau giây lát.', 503);
  hgsv_err('vip_busy', 'Máy chủ VIP lỗi, shop đang xử lý.', 502);
}
$txt = '';
foreach ((isset($j['content']) && is_array($j['content']) ? $j['content'] : array()) as $c) {
  if (isset($c['type']) && $c['type'] === 'text') $txt .= $c['text'];
}
$a = strpos($txt, '{');
$b = strrpos($txt, '}');
$data = ($a !== false && $b > $a) ? json_decode(substr($txt, $a, $b - $a + 1), true) : null;
$tin = (isset($j['usage']['input_tokens']) ? (int) $j['usage']['input_tokens'] : 0) + (int) round((isset($j['usage']['cache_creation_input_tokens']) ? (int) $j['usage']['cache_creation_input_tokens'] : 0) * 1.25);
$tcr = isset($j['usage']['cache_read_input_tokens']) ? (int) $j['usage']['cache_read_input_tokens'] : 0;
$tout = isset($j['usage']['output_tokens']) ? (int) $j['usage']['output_tokens'] : 0;
$hgs_dg = get_option('hgs_vip_diag', array());
if (!is_array($hgs_dg)) $hgs_dg = array();
$hgs_dg[] = array(gmdate('d/m H:i:s', time() + 7 * 3600), (int) $row->id, $hgs_sep, $hgs_plen, ($img !== '' ? 1 : 0), (isset($j['usage']['input_tokens']) ? (int) $j['usage']['input_tokens'] : 0), (isset($j['usage']['cache_creation_input_tokens']) ? (int) $j['usage']['cache_creation_input_tokens'] : 0), $tcr, $tout, $hgs_lcp, $hgs_lcs, $hgs_snip);
if (count($hgs_dg) > 80) $hgs_dg = array_slice($hgs_dg, -80);
update_option('hgs_vip_diag', $hgs_dg, false);
$wpdb->query($wpdb->prepare(
  "UPDATE $t SET nd=IF(day=%s,nd+%d,%d), nday=IF(day=%s,nday+1,1), day=%s, nmon=IF(mon=%s,nmon+%d,%d), mon=%s, ntotal=ntotal+1, nq=nq+%d, tin=tin+%d, tout=tout+%d, cread=cread+%d, nimg=nimg+%d, last=%s WHERE id=%d",
  $today, $hgs_cnt, $hgs_cnt, $today, $today, $hgs_mon, $hgs_cnt, $hgs_cnt, $hgs_mon, ($hgs_q > 0 ? $hgs_cnt : 0), $tin, $tout, $tcr, ($img !== '' ? 1 : 0), gmdate('Y-m-d H:i:s'), $row->id));
hgsv_out(200, array('ok' => true, 'data' => is_array($data) ? $data : null, 'until' => $until, 'left' => $hgs_q > 0 ? max(0, $hgs_q - (int) $row->nq - $hgs_cnt) : null, 'ms' => (int) round((microtime(true) - $t0) * 1000), 'lite' => 1));
HGSVIPLITE;
$out['ok'] = file_put_contents($f, $code . "\n") !== false;
}
$out['exists'] = file_exists($f);
$out['bytes'] = $out['exists'] ? filesize($f) : 0;
wp_send_json($out);
});


// ---------------- Goi phan mem: danh sach ma, tao ma tang / ma ban tay, gia, bat tat ----------------
add_action('admin_post_hgs_sw', function () {
    global $wpdb;
    if (!current_user_can('manage_options')) wp_die('no');
    check_admin_referer('hgs_sw');
    $t = hgs_sw_table();
    $do = isset($_POST['do']) ? sanitize_key($_POST['do']) : '';
    $id = isset($_POST['id']) ? (int) $_POST['id'] : 0;
    $msg = '';
    if ($do === 'set') {
        update_option('hgs_sw_on', !empty($_POST['on']) ? '1' : '0', false);
        update_option('hgs_sw_plan', array('v2' => 1, 'name' => HGS_SW_PLAN_NAME, 'days' => max(1, (int) $_POST['days']), 'price' => mb_substr(sanitize_text_field(wp_unslash($_POST['price'])), 0, 40)), false);
        update_option('hgs_combo_on', !empty($_POST['combo_on']) ? '1' : '0', false);
        $hgs_cc = array();
        foreach ((array) (isset($_POST['cv']) ? $_POST['cv'] : array()) as $i => $v) {
            $v = sanitize_text_field(wp_unslash($v)); $pr = isset($_POST['cp'][$i]) ? mb_substr(sanitize_text_field(wp_unslash($_POST['cp'][$i])), 0, 40) : '';
            if ($v !== '' && hgs_vip_amount($pr) > 0) $hgs_cc[] = array('vip' => $v, 'price' => $pr);
        }
        if ($hgs_cc) update_option('hgs_combo_plans', $hgs_cc, false);
        $msg = 'Đã lưu.';
    } elseif ($do === 'new') {
        $n = max(1, min(50, (int) $_POST['n'])); $days = max(1, min(HGS_SW_FOREVER, (int) $_POST['days']));
        $note = mb_substr(sanitize_text_field(wp_unslash($_POST['note'])), 0, 160); $made = array();
        for ($i = 0; $i < $n; $i++) for ($try = 0; $try < 5; $try++) { $c = hgs_sw_new_code(); if ($wpdb->insert($t, array('code' => $c, 'note' => $note, 'days' => $days, 'created' => gmdate('Y-m-d H:i:s')))) { $made[] = $c; break; } }
        set_transient('hgs_sw_made', $made, 600);
        $msg = 'Đã tạo ' . count($made) . ' mã ' . $days . ' ngày.';
    } elseif ($id && $do === 'unbind') { $wpdb->update($t, array('dev' => ''), array('id' => $id)); $msg = 'Đã gỡ máy.'; }
    elseif ($id && $do === 'extend') { $d = max(1, min(3650, (int) $_POST['days'])); $wpdb->query($wpdb->prepare("UPDATE $t SET days=days+%d, trial=0, expires=IF(expires IS NULL,NULL,DATE_ADD(GREATEST(expires,UTC_TIMESTAMP()),INTERVAL %d DAY)) WHERE id=%d", $d, $d, $id)); $msg = 'Đã gia hạn thêm ' . $d . ' ngày.'; }
    elseif ($id && $do === 'lock') { $wpdb->query($wpdb->prepare("UPDATE $t SET off=1-off WHERE id=%d", $id)); $msg = 'Đã đổi trạng thái khóa.'; }
    elseif ($id && $do === 'del') { $wpdb->delete($t, array('id' => $id)); $msg = 'Đã xóa mã.'; }
    wp_safe_redirect(add_query_arg(array('page' => 'hgs-sw', 'msg' => rawurlencode($msg)), admin_url('admin.php')));
    exit;
});
add_action('admin_menu', function () {
    add_submenu_page('hgs-vip', 'Gói phần mềm', 'Gói phần mềm', 'manage_options', 'hgs-sw', function () {
        global $wpdb;
        if (!current_user_can('manage_options')) return;
        $t = hgs_sw_table(); $sp = hgs_sw_plan();
        $f = function ($do, $id, $label, $extra = '', $confirm = '') {
            return '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '" style="display:inline"' . ($confirm ? ' onsubmit="return confirm(\'' . esc_js($confirm) . '\')"' : '') . '>'
                . wp_nonce_field('hgs_sw', '_wpnonce', true, false) . '<input type="hidden" name="action" value="hgs_sw"><input type="hidden" name="do" value="' . esc_attr($do) . '"><input type="hidden" name="id" value="' . (int) $id . '">'
                . $extra . '<button class="button button-small">' . esc_html($label) . '</button></form> ';
        };
        echo '<div class="wrap"><h1>Hóng Sub - Gói phần mềm</h1><p>Mở khóa dịch phụ đề lên TV trên máy tính (Windows, Mac) và trang web. Điện thoại chưa khóa. Khách mua tự động qua mã QR trong mục Gói VIP của app (SePay như VIP). Khách VIP mua trước 10/12/2026 vẫn dịch lên TV khi VIP còn dùng được.</p>';
        if (!empty($_GET['msg'])) echo '<div class="notice notice-info"><p>' . esc_html(wp_unslash(rawurldecode($_GET['msg']))) . '</p></div>';
        $made = get_transient('hgs_sw_made');
        if ($made) { delete_transient('hgs_sw_made'); echo '<div class="notice notice-success"><p><b>Mã mới (sao chép gửi khách):</b></p><textarea readonly rows="' . min(12, count($made) + 1) . '" style="width:320px;font-family:monospace">' . esc_textarea(implode("\n", $made)) . '</textarea></div>'; }
        echo '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '" style="background:#fff;border:1px solid #dcdcde;padding:12px 16px;max-width:900px">' . wp_nonce_field('hgs_sw', '_wpnonce', true, false)
            . '<input type="hidden" name="action" value="hgs_sw"><input type="hidden" name="do" value="set">'
            . '<p><label><input type="checkbox" name="on" value="1"' . checked(hgs_sw_on(), true, false) . '> <b>Bật Gói phần mềm</b> (bỏ chọn: ai cũng dịch lên TV miễn phí như trước)</label></p>'
            . '<p>Giá <input name="price" value="' . esc_attr($sp['price']) . '" style="width:120px"> · Số ngày <input type="number" name="days" value="' . (int) $sp['days'] . '" style="width:80px"> (36500 = vĩnh viễn)</p>'
            . (function () {
                $vp = array_filter(hgs_vip_plans(), function ($v) { return empty($v['cau']) && empty($v['hours']); }); $cc = hgs_combo_cfg(); while (count($cc) < 3) $cc[] = array('vip' => '', 'price' => '');
                $h = '<h3 style="margin:14px 0 6px">Combo Gói phần mềm + VIP</h3><p><label><input type="checkbox" name="combo_on" value="1"' . checked(get_option('hgs_combo_on', '0') === '1', true, false) . '> <b>Bán combo trong app</b> (khách mua 1 lần được cả Gói phần mềm vĩnh viễn và gói VIP)</label></p><table class="widefat" style="max-width:560px"><thead><tr><th>Gói VIP đi kèm</th><th>Giá combo</th></tr></thead><tbody>';
                foreach ($cc as $i => $x) {
                    $h .= '<tr><td><select name="cv[' . $i . ']"><option value="">(không dùng)</option>';
                    foreach ($vp as $v) $h .= '<option value="' . esc_attr($v['name']) . '"' . selected($x['vip'], $v['name'], false) . '>' . esc_html($v['name'] . ' (' . $v['price'] . ')') . '</option>';
                    $h .= '</select></td><td><input name="cp[' . $i . ']" value="' . esc_attr($x['price']) . '" placeholder="VD: 299.000đ" style="width:120px"></td></tr>';
                }
                return $h . '</tbody></table>';
            })()
            . '<p><button class="button button-primary">Lưu</button></p></form>';
        echo '<h2>Tạo mã (tặng khách, bán tay)</h2><form method="post" action="' . esc_url(admin_url('admin-post.php')) . '">' . wp_nonce_field('hgs_sw', '_wpnonce', true, false)
            . '<input type="hidden" name="action" value="hgs_sw"><input type="hidden" name="do" value="new">'
            . 'Số mã <input type="number" name="n" value="1" min="1" max="50" style="width:60px"> · Số ngày <input type="number" name="days" value="36500" min="1" style="width:80px"> (tính từ lúc khách nhập mã, 36500 = vĩnh viễn) · Ghi chú <input name="note" placeholder="Tên / SĐT khách" style="width:220px"> <button class="button button-primary">Tạo mã</button></form>';
        $rows = $wpdb->get_results("SELECT * FROM $t ORDER BY id DESC LIMIT 300");
        $nb = 0; $nt = 0; foreach ($rows as $r) { if ((!$r->expires ? $r->activated : strtotime($r->expires . ' UTC') > time()) && !(int) $r->off) { if ((int) $r->trial) $nt++; else $nb++; } }
        echo '<h2>Danh sách mã</h2><p>Đang dùng: <b>' . $nb . '</b> mã đã mua · <b>' . $nt . '</b> máy đang dùng thử</p><table class="widefat striped"><thead><tr><th>Mã</th><th>Ghi chú</th><th>Trạng thái</th><th>Máy</th><th>Dùng lần cuối</th><th></th></tr></thead><tbody>';
        if (!$rows) echo '<tr><td colspan="6">Chưa có mã nào.</td></tr>';
        foreach ($rows as $r) {
            $exp = $r->expires ? strtotime($r->expires . ' UTC') : 0;
            if ((int) $r->off) $s = '<span style="color:#b32d2e">Đã khóa</span>';
            elseif (!$r->activated) $s = 'Chưa kích hoạt (' . ((int) $r->days >= HGS_SW_FOREVER ? 'vĩnh viễn' : (int) $r->days . ' ngày') . ')';
            elseif (!$exp) $s = '<span style="color:#008a20">Vĩnh viễn</span>';
            elseif ($exp && $exp < time()) $s = '<span style="color:#b32d2e">Hết hạn ' . esc_html(hgs_vip_date('d/m/Y', $exp)) . '</span>';
            else $s = '<span style="color:#008a20">Còn ' . max(0, ceil(($exp - time()) / DAY_IN_SECONDS)) . ' ngày</span> (đến ' . esc_html(hgs_vip_date('d/m/Y', $exp)) . ')';
            echo '<tr><td><code>' . esc_html($r->code) . '</code></td><td>' . ((int) $r->trial ? '<b>Dùng thử</b> ' : '') . esc_html($r->note) . '</td><td>' . $s . '</td><td>' . ($r->dev ? '…' . esc_html(substr($r->dev, -6)) : '—') . '</td><td>' . ($r->last ? esc_html(hgs_vip_date('d/m H:i', strtotime($r->last . ' UTC'))) : '—') . '</td><td>'
                . ($r->dev ? $f('unbind', $r->id, 'Gỡ máy') : '') . $f('extend', $r->id, 'Gia hạn', '<input type="number" name="days" value="365" min="1" style="width:64px"> ')
                . $f('lock', $r->id, (int) $r->off ? 'Mở khóa' : 'Khóa') . $f('del', $r->id, 'Xóa', '', 'Xóa mã ' . $r->code . '?') . '</td></tr>';
        }
        echo '</tbody></table></div>';
    });
}, 98);

// ---------------- Theo doi luu dem (VIP) ----------------
add_action('admin_menu', function () {
    add_submenu_page('hgs-vip', 'VIP - luu dem', 'VIP - lưu đệm', 'manage_options', 'hgs-vip-cache', function () {
        global $wpdb;
        echo '<div class="wrap"><h1>Hóng Sub VIP - theo dõi lưu đệm</h1>';
        echo '<p>Kiểu: 1 = app tự tách phần cố định, 2 = máy chủ tự nhận ra phần cố định, 0 = câu này chưa lưu đệm được.</p>';
        echo '<table class="widefat striped"><tr><th>Giờ VN</th><th>id</th><th>Kiểu</th><th>Ký tự gửi</th><th>Ảnh</th><th>Token thường</th><th>Ghi đệm</th><th>Đọc đệm</th><th>Token ra</th><th>Đầu giống</th><th>Cuối giống</th><th>Đoạn khác nhau</th></tr>';
        foreach (array_reverse((array) get_option('hgs_vip_diag', array())) as $r) {
            echo '<tr><td>' . implode('</td><td>', array_map('esc_html', (array) $r)) . '</td></tr>';
        }
        echo '</table>';
        $t = $wpdb->prefix . 'hgs_vip';
        $rows = $wpdb->get_results("SELECT id, code, ntotal, tin, cread FROM $t ORDER BY id");
        echo '<h2>Theo từng mã</h2><table class="widefat striped"><tr><th>id</th><th>Mã</th><th>Câu</th><th>Token thường</th><th>Đọc đệm</th><th>% đọc đệm</th></tr>';
        foreach ((array) $rows as $x) {
            $tot = (int) $x->tin + (int) $x->cread;
            echo '<tr><td>' . (int) $x->id . '</td><td>' . esc_html($x->code) . '</td><td>' . (int) $x->ntotal . '</td><td>' . (int) $x->tin . '</td><td>' . (int) $x->cread . '</td><td>' . ($tot ? round(100 * $x->cread / $tot, 1) : 0) . '%</td></tr>';
        }
        echo '</table></div>';
    });
}, 99);