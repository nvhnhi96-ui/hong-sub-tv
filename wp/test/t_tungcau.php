<?php
// 19/12/2026: kho tung cau thoai - nhan vat, gioi tinh, bieu cam theo tung cau (/tm/lines).
function hgs_t_tl($items, $purge = 0, $game = 'Test Game') {
    return hgs_call('POST', '/hgs-sub/v1/tm/lines', array('game' => $game, 'items' => $items, 'purge' => $purge));
}
hgs_test('tung cau: the same English said by two speakers keeps both, each with its own speaker', function () {
    $GLOBALS['hgs_test_cap'] = true;
    list($st, $d) = hgs_t_tl(array(
        array('lid' => 'a1', 'v' => 0, 'sc' => 'm_battle', 'ord' => 1, 'en' => 'Charge!', 'vi' => 'Xung phong!', 'who' => 'Atsu', 'gd' => 'nu', 'emo' => 'hét lớn', 'gs' => 2),
        array('lid' => 'a2', 'v' => 0, 'sc' => 'm_battle', 'ord' => 2, 'en' => 'Charge!', 'vi' => 'Xung phong!', 'who' => 'Lính Ezo 1', 'gd' => 'nam', 'emo' => 'hét lớn', 'gs' => 0),
    ));
    hgs_eq(200, $st, 'status'); hgs_eq(2, $d['saved'], 'saved');
    list($st, $c) = hgs_call('GET', '/hgs-sub/v1/tm/lines-count', array('game' => 'Test Game'));
    hgs_eq(2, $c['n'], 'two lines'); hgs_eq(2, $c['who'], 'both have a speaker'); hgs_eq(1, $c['emo_doan'], 'one guessed emotion');
    list($st, $r) = hgs_call('GET', '/hgs-sub/v1/tm/lines-rows', array('game' => 'Test Game'));
    hgs_eq('Atsu', $r['rows'][0]['who'], 'first speaker'); hgs_eq('Lính Ezo 1', $r['rows'][1]['who'], 'second speaker');
    hgs_eq('nu', $r['rows'][0]['gd'], 'gender');
}, 'kho-dich-chung-tung-cau.php');
hgs_test('tung cau: loading the same line id again updates it; purge clears the game first', function () {
    $GLOBALS['hgs_test_cap'] = true;
    hgs_t_tl(array(array('lid' => 'a1', 'en' => 'Go.', 'vi' => 'Đi.', 'who' => 'X', 'gd' => 'bad')));
    hgs_t_tl(array(array('lid' => 'a1', 'en' => 'Go.', 'vi' => 'Đi đi.', 'who' => 'Y')));
    list($st, $r) = hgs_call('GET', '/hgs-sub/v1/tm/lines-rows', array('game' => 'Test Game'));
    hgs_eq(1, count($r['rows']), 'one row'); hgs_eq('Y', $r['rows'][0]['who'], 'updated'); hgs_eq('', $r['rows'][0]['gd'], 'bad gender dropped');
    list($st, $d) = hgs_t_tl(array(array('lid' => 'b1', 'en' => 'Hi.', 'vi' => 'Chào.')), 1);
    hgs_eq(1, $d['deleted'], 'purged'); hgs_eq(1, $d['saved'], 'saved after purge');
}, 'kho-dich-chung-tung-cau.php');
hgs_test('tung cau: only admins may load lines', function () {
    list($st, $d) = hgs_t_tl(array(array('lid' => 'z', 'en' => 'Hi.', 'vi' => 'Chào.')));
    hgs_assert($st === 401 || $st === 403, 'refused, got ' . $st);
}, 'kho-dich-chung-tung-cau.php');
