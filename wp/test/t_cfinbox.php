<?php
// hong-sub-cf-inbox.php: parses (the key's comment used to swallow the closing brace) and files batches as before.

hgs_test('cf-inbox: wrong key refused, a batch is filed through the old routes', function () {
    list($st) = hgs_call('POST', '/hgs-sub/v1/cf/inbox', array('items' => array()), '104.16.0.1', array('x-hgs-key' => 'sai'));
    hgs_eq(403, $st, 'wrong key');
    hgs_eq('KHOA_BI_MAT', hgs_cfin_key(), 'placeholder key kept');
    $items = array(array('kind' => 'ping', 'ip' => '198.51.100.9', 'body' => json_encode(array('d' => 'd00000000000000000f1', 'k' => 't', 'p' => 'win'))),
        array('kind' => 'evil', 'ip' => '1.2.3.4', 'body' => '{}'));
    list($st, $d) = hgs_call('POST', '/hgs-sub/v1/cf/inbox', array('items' => $items), '104.16.0.1', array('x-hgs-key' => 'KHOA_BI_MAT'));
    hgs_eq(200, $st, 'status'); hgs_eq(1, $d['filed'], 'filed'); hgs_eq(1, $d['skipped'], 'unknown kind skipped');
    global $wpdb;
    hgs_eq('1', (string) $wpdb->get_var("SELECT tr FROM " . hgs_use_table() . " WHERE d='d00000000000000000f1'"), 'ping filed');
}, array('hong-sub-cf-inbox.php', 'hong-sub-dem-khach.php'));
