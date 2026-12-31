#!/usr/bin/env python3
"""The Hóng Sub page for the iPhone app: phone/src/main/assets/app.html  ->  ios/web/index.html

WHY (9/12/2026). Apple refused build 1013 of the iPhone app under guideline 2.5.19 (hidden, dormant or undocumented
features): "the app includes banking and money transfer functionality". The iPhone app never showed any of that: the
whole "Gói VIP" page of the Windows / web version (plans, the bank QR, the account number, "waiting for the transfer")
was inside the app's page and only hidden with CSS (html.hs-ios ... display:none). Apple reads the files of an app, and a
feature that is in the app but hidden is exactly what 2.5.19 forbids. Apple's letter also says that accounts which keep
sending such builds are removed from the Developer Program.

So hiding is not enough. The iPhone app gets its own page, made here from the phone page, with these parts CUT OUT:
  - Gói VIP: the page, every way into it, buying (plans, QR, transfer details, order polling), the code box, the VIP
    server calls, the "Gợi ý nhiệm vụ" button, the styles
  - the shop's own tool "Dịch lại toàn bộ câu thoại trong kho" (shown by five taps on a heading or Ctrl+Shift+F9)
  - "nhờ shop nạp tiền OpenRouter" and the lines about paying OpenRouter
  - the always-shown line that sends people to TestFlight (an App Store build must not talk about beta testing)
and then the page is CHECKED: if a word about paying, a bank transfer or VIP is still in it, this script stops with an
error and no iPhone build is made. When the check stops a build: cut the new part out here (or leave it out of the
phone page), never loosen the check to get a build through.

The iPhone app sells nothing. The day it does, it must be with Apple's In-App Purchase, shown to App Review, and
described in the review notes (ios/appstore/metadata.json).

17/12/2026. Apple refused build 1137, made with the cuts above, under 2.5.19 once more, this time from the code alone:
"a remotely controlled notice and a VIP status mechanism linked to payment and plan purchase content". The page and
the buttons were gone, but the engine still asked vipOn() in sixteen places (answered "no" by stand-ins written here),
and the bell showed news read from the repository. Stand-ins are no longer enough: step 4b writes "false" where the
engine asks about a paid plan, a lock or selling, tells the page that the Windows and Android apps are not there, and
tools/ios_dce.cjs (terser, kept in tools/vendor) removes every branch that can no longer run. The same step cuts
what the shop could change on a phone from afar (the bell, the versions.json wall, the pinned chat note, a TV page
fetched into a hidden frame, a reader library fetched from a CDN). Step 7 g) stops the build if any of it comes back,
and step 10 stops it if a name is used whose declaration was cut. node is needed (the workflows set it up).
A NEW FEATURE OF THE PHONE PAGE THAT SELLS, LOCKS, SHOWS A PAID STATUS, OR SHOWS SOMETHING THE SHOP WRITES ON A SERVER
must be cut here before an iPhone build is made, and what the iPhone app does online must be said in the review notes.

Usage: python3 ios/store_page.py [in.html] [out.html]     (after pc/sync_web.py and phone/build_app.py)"""
import json, pathlib, re, shutil, subprocess, sys, tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
ARGS = [x for x in sys.argv[1:] if not x.startswith('--')]
SRC = pathlib.Path(ARGS[0]) if len(ARGS) > 0 else ROOT / 'phone' / 'src' / 'main' / 'assets' / 'app.html'
OUT = pathlib.Path(ARGS[1]) if len(ARGS) > 1 else ROOT / 'ios' / 'web' / 'index.html'
t = SRC.read_text(encoding='utf-8')
size0 = len(t)
T0 = t   # the phone page before anything is cut: what was cut is checked against it (step 8)

# "vip" as a word of its own or the start / inside of a name (vipOn, hsVipPay, .vip-sell, VIP), not tvIp, devIp, 'tvip'
VIP = re.compile(r'VIP|Vip|(?<![A-Za-z])vip')


def die(msg):
    sys.exit('ios/store_page.py: ' + msg)


def rep(a, b, n=1):
    """replace exactly n places, or stop: a part that moved or changed must be looked at by a person"""
    global t
    if t.count(a) != n:
        die('expected %d of %r, found %d' % (n, a[:90], t.count(a)))
    t = t.replace(a, b)


def cut_js(start, end, put=''):
    """cut from the text `start` up to (not including) the text `end`, both found exactly once"""
    global t
    if t.count(start) != 1:
        die('expected 1 of %r, found %d' % (start[:90], t.count(start)))
    a = t.index(start)
    b = t.find(end, a)
    if b < 0 or t.count(end) != 1:
        die('end %r not found once after %r' % (end[:90], start[:60]))
    out = t[a:b]
    t = t[:a] + put + t[b:]
    return out


# ---------------------------------------------------------------- the page in parts: markup, <style>, <script>
def parts(s):
    """[(kind, start, end)] with kind 'html', 'style' or 'script'; start/end are the inside of the block.
    Read in order from the top: a "<style>" written inside a script's text is not a style block."""
    out, i, n = [], 0, len(s)
    nxt = re.compile(r'<(script|style)\b[^>]*>|<!--', re.I)
    while i < n:
        m = nxt.search(s, i)
        if not m:
            out.append(('html', i, n)); break
        if m.group(0) == '<!--':
            e = s.find('-->', m.end())
            e = n if e < 0 else e + 3
            out.append(('html', i, e)); i = e
            continue
        kind = m.group(1).lower()
        e = _find_ci(s, '</' + kind, m.end())
        if e < 0:
            die('unclosed <%s>' % kind)
        out.append(('html', i, m.end()))
        out.append((kind, m.end(), e))
        i = e
    return out


def _find_ci(s, needle, start):
    m = re.compile(re.escape(needle), re.I).search(s, start)
    return m.start() if m else -1


def markup_mask(s):
    """the page with the inside of every <style> and <script> blanked: to look for tags only in real markup"""
    out = []
    for kind, a, b in parts(s):
        out.append(s[a:b] if kind == 'html' else ' ' * (b - a))
    return ''.join(out)


def cut_el(el_id):
    """cut the whole element with this id out of the markup"""
    global t
    mask = markup_mask(t)
    hits = [m.start() for m in re.finditer(r'\bid="%s"' % re.escape(el_id), mask)]
    if len(hits) != 1:
        die('expected 1 element with id %s in the markup, found %d' % (el_id, len(hits)))
    a = mask.rfind('<', 0, hits[0])
    if '>' in mask[a:hits[0]]:
        die('id %s is not inside a tag' % el_id)
    tag = re.match(r'<([A-Za-z][A-Za-z0-9]*)', mask[a:]).group(1)
    depth, b = 0, -1
    for m in re.finditer(r'<(/?)%s\b[^>]*>' % tag, mask[a:], re.I):
        depth += -1 if m.group(1) else 1
        if depth == 0:
            b = a + m.end(); break
    if b < 0:
        die('element %s is not closed' % el_id)
    chunk = t[a:b]
    if re.search(r'<(script|style)\b', chunk, re.I) or len(chunk) > 60000:
        die('element %s: unexpected content (%d chars)' % (el_id, len(chunk)))
    t = t[:a] + t[b:]
    return chunk


# ---------------------------------------------------------------- 1. the engine: no VIP
# what the rest of the engine still calls. vipDev() is only this device's random id (also used by the shared
# translation store and the daily usage count); the others answer "no VIP here"
block = cut_js("/* ---------- VIP: translation through the shop's server",
               "(function(){ var k=load('keys',[]); $('hsKeys').value=")
dev = re.search(r"^function vipDev\(\)\{.*\}$", block, re.M)
if not dev:
    die('function vipDev() not found in the VIP block')
# 17/12/2026: Apple refused build 1137 again (2.5.19): "a VIP status mechanism linked to payment and plan purchase
# content" and "a remotely controlled notice", found in the code. Until then the rest of the engine still asked
# vipOn(), khoLock(), swLocked() ... and got "no" from one-line answers written here: the questions were the mechanism
# Apple saw. No answers are written any more: step 4b writes "false" where the engine asks and tools/ios_dce.cjs
# removes the branches, so nothing in the iPhone page knows what a paid plan is.
# The one thing kept from the block is the random id of this install (the shared library's daily count, the daily
# "app opened" count, Hồ sơ game thủ). The phone page calls it vipDev() and keeps it under "vipdev" for old reasons; it is
# no status. Here it is devId(), kept under "devid".
LEGACY_DEV_KEY = False  # True: an install that has the id under the old name "vipdev" keeps it (read once, saved as
                        # "devid"), so TestFlight customers keep their Hồ sơ game thủ. Build 1211 (17/12/2026) was
                        # made with True and went to the TestFlight customers.
                        # False since 17/12/2026 (shop owner, for the build that goes back to Apple: "bỏ chữ vip đó
                        # đi"): the old name is nowhere in the page. An install that never opened build 1211 gets a
                        # new id, so it starts a new Hồ sơ game thủ.
body = re.match(r"^function vipDev\(\)\{\s*var d=load\('vipdev',''\);\s*if\(!d\)\{(.*)save\('vipdev',d\);\s*\}\s*return d;\s*\}$", dev.group(0), re.S)
if not body:
    die('function vipDev() no longer reads as: load the id, make one if there is none, save it')
STUB = ("/* iPhone app (ios/store_page.py): the random id of this install */\n"
        "function devId(){ var d=load('devid','');"
        + (" if(!d){ d=load('vipdev',''); if(d) save('devid',d); }" if LEGACY_DEV_KEY else '')
        + " if(!d){" + body.group(1) + "save('devid',d); } return d; }\n"
        "function khoKt(){ return (window.HSIOS&&HSIOS.kk)||''; }   /* the iPhone app's ticket for the library's server */\n")
a = t.index("(function(){ var k=load('keys',[]); $('hsKeys').value=")
t = t[:a] + STUB + t[a:]
STUBBED = set()   # nothing is answered by a stand-in any more (see above)

# Thư viện Việt hóa (11/12/2026): the "Miễn phí / VIP" filter, "Chưa có game? Mua tại shop" on each game and the shop's
# game packs under the library (the shop: "chỉ là Iphone không đưa mua bán lên đây gì cả"): the iPhone app sells nothing
cut_js("/* ---------- Thư viện Việt hóa: what the shop sells there", "/* ---------- end of what the shop sells on the library page ---------- */",
       '')


# the shop's own tool (re-translate a game's whole store through the VIP server), opened by a hidden gesture
cut_js("/* ---------- the shop's own tool: one pass over the dialogue lines of this game's store", "async function tmFlush(){")

# lines outside the VIP block that only made sense with VIP
rep("  var vb=$('hsVipStat'), vn=S.use.k['vserver']||0; if(vb) vb.innerHTML=vn?'<div><span>Máy chủ VIP đã dịch</span><b>'+vipMoney(vn).replace('đ','')+' câu hôm nay</b></div>':'';\n", '')
rep("Thêm mã Gemini miễn phí (Cài đặt › Mã dịch) hoặc dùng VIP để dịch ổn định.", "Thêm mã Gemini miễn phí (Cài đặt › Mã dịch) để dịch ổn định.")
rep("'VIP tạm bận, thử lại sau giây lát'", "'cool'", 2)
rep("+(S.vip&&vipOn()&&via==='gemini'?' (VIP hoặc mã riêng)':'')", '')
rep("  if(!vipShop()){ var fb=$('hsVipFeatBuy'); if(fb) fb.textContent='Nhập mã VIP để dùng'; }   /* điện thoại: VIP chỉ nhập mã, không bán trong app */", '')
rep(",vip:'Gói VIP Hóng Sub'}", '}')   # the page titles (desk.js)
rep("function keys(){ var k=gKeys(); return k.length?k:(vipOn()?['VIP']:[]); }", "function keys(){ return gKeys(); }")
rep("gemini:'Gemini/VIP'", "gemini:'Gemini'")
rep("nên cần mã Gemini hoặc gói VIP để đọc chữ từ ảnh", "nên cần mã Gemini để đọc chữ từ ảnh")
rep("+(vipOn()?' + VIP':'')", '')
rep("window.hsApi={tmRedo:function(){ return tmRedoRun(); },", "window.hsApi={")
# Gói phần mềm (10/12/2026, the shop: "đừng đem các gói vip, phần mềm lên iphone"): the iPhone app sells no plan and locks
# nothing, so the two places that ask "is the TV locked for want of the plan" go too, with their words
rep("  if(swLocked()){ swNag(); return Promise.reject(new Error('Dịch lên TV cần Gói phần mềm')); }   /* Gói phần mềm (10/12/2026) */\n", '')
rep("    .catch(function(){ if(swLocked()) return; tvFails++;", "    .catch(function(){ tvFails++;")

# ---------------------------------------------------------------- 2. nothing about paying a third party either
# "nhờ shop nạp tiền OpenRouter" (a button of the Windows app; its handler came along in desk.js)
cut_js("  if($('dkBuyZalo')) $('dkBuyZalo').addEventListener('click',function(){", "})();\n\n/* ---------- notifications:")
rep("Mã miễn phí: 50 câu mỗi ngày. Nạp 10$ một lần vào OpenRouter: 1000 câu miễn phí mỗi ngày, và dùng được DeepSeek rất rẻ (khoảng 0,05$ cho 1000 câu).",
    "Mã miễn phí của OpenRouter: 50 câu mỗi ngày.")
rep("(S.or.paid?'Tài khoản có tiền nạp: dùng model trả phí rẻ, nhanh.':'Gói miễn phí: 50 câu mỗi ngày.')",
    "(S.or.paid?'Mã này dùng được các model lớn, nhanh.':'Mã miễn phí: 50 câu mỗi ngày.')")

# ---------------------------------------------------------------- 3. the App Store build does not talk about beta testing
# the line always shown under Hỗ trợ › Phiên bản. (The note that appears only when versions.json names a newer
# TestFlight build stays: customers on TestFlight need it, and the newest build never shows it.)
rep("(IOS?'Cập nhật trong app TestFlight. Mở TestFlight › Hóng Sub, bật Tự động cập nhật để luôn có bản mới.':",
    "(IOS?'Khi có bản mới, Hóng Sub báo ở đây kèm nút mở trang cập nhật.':")

# ---------------------------------------------------------------- 4. the markup: the VIP page and every way into it
# Hồ sơ game thủ (12/12/2026): đổi Hóng Xu ra ngày VIP không có trên iPhone; điểm danh, danh hiệu, báo câu dịch sai vẫn giữ
cut_js("/* ---------- Hóng Xu: đổi xu ra quà", "/* ---------- end of Hóng Xu đổi ---------- */")
# 15/12/2026: chữ "Khách VIP" cạnh tên game thủ: iPhone không hiện
cut_js("/* ---------- chữ Khách VIP cạnh tên", "/* ---------- end of chữ Khách VIP ---------- */")
for el in ('p-vip', 'dkVipNav', 'dkVipChip', 'hsVipEmpty', 'hsVipNudge', 'hsVipHint', 'hsVipPromo', 'hsTmRedoRow', 'hsSwTv', 'hsPsPlus', 'hsXuShop', 'hsKhoPlan'):
    cut_el(el)

# HTML comments: all of them (17/12/2026). They are notes for whoever edits the phone page, about the Windows and Android
# apps, the shop's admin pages and what is sold elsewhere; none of that belongs in the iPhone app's files
def _html_comments(s):
    out = []
    for kind, a, b in parts(s):
        seg = s[a:b]
        if kind == 'html':
            seg = re.sub(r'<!--(?:(?!-->)[\s\S])*-->', '', seg)
        out.append(seg)
    return ''.join(out)
t = _html_comments(t)


# ---------------------------------------------------------------- 4b. what Apple found in build 1137, and all of its kind
# 17/12/2026, Apple on build 1137 (guideline 2.5.19 again, from the code, not from a screen): "the app may contain a
# remotely controlled notice and a VIP status mechanism linked to payment and plan purchase content". Both were true:
# the bell showed news read from web/notices.json, versions.json could put up "Cần cập nhật" on every phone, and
# the engine still asked "is this a VIP machine?" in sixteen places. The whole page was then read for everything of
# the same two kinds, and all of it goes here:
#   A. what the shop could change on a phone from afar: the bell (news, "new games", updates), the versions.json wall
#      and note, the TestFlight button, the Windows updater, the light TV app's hidden copy of a page fetched from the
#      repository, the text reader's code fetched from a CDN (the iPhone reads with Apple's own reader)
#   B. what belongs to selling or to a paid status: every question about VIP, the library's lock, the plan for the
#      TV, the Google Play payment hooks, the gold name / crown of paying customers, decorations only they have
#   C. the Windows and Android apps' own parts: the page is told those apps are not there and the code that could
#      only run with them is removed (tools/ios_dce.cjs)
# What stays reachable from the internet is content only, all of it named in the review notes
# (ios/appstore/metadata.json): the library's lines, the per-game notes, pictures, and the player pages.
import importlib.util as _ilu
_cc = _ilu.spec_from_file_location('check_cut', str(ROOT / 'tools' / 'check_cut.py'))
_lex_mod = _ilu.module_from_spec(_cc); sys.dont_write_bytecode = True; _cc.loader.exec_module(_lex_mod)


def _blank():
    """the page with, inside every script, comments and the inside of quotes / templates / regular expressions made
    spaces (same length): a place found in it is a place in the page, and only real code is found"""
    out = list(t)
    for kind, a, b in parts(t):
        if kind == 'script':
            out[a:b] = list(_lex_mod.lex(t[a:b])[1])
        else:
            out[a:b] = [' ' if c != '\n' else c for c in t[a:b]]
    return ''.join(out)


def _close(bl, i):
    """bl[i] is ( [ or {: the place just after the bracket that closes it"""
    pair = {'(': ')', '[': ']', '{': '}'}
    want, depth = [], 0
    for k in range(i, len(bl)):
        c = bl[k]
        if c in pair:
            want.append(pair[c])
        elif c in ')]}':
            if not want or want.pop() != c:
                die('brackets do not match near %r' % t[max(0, k - 60):k + 20])
            if not want:
                return k + 1
    die('no closing bracket after %r' % t[i:i + 60])


def fold(name, value, least=1):
    """write `value` in place of every call name(...) in the scripts (the declaration, if any, is left for step 9 and
    the dead-code pass). At least `least` calls must be there: a name that is gone needs a look by a person"""
    global t
    bl = _blank()
    hits = []
    for m in re.finditer(r'(?<![\w$.])' + re.escape(name) + r'\s*\(', bl):
        if re.search(r'function\s+$', bl[max(0, m.start() - 12):m.start()]):
            continue
        hits.append((m.start(), _close(bl, m.end() - 1)))
    if len(hits) < least:
        die('expected at least %d calls of %s(), found %d' % (least, name, len(hits)))
    for a, b in reversed(hits):
        t = t[:a] + value + t[b:]
    return len(hits)


def drop_fn(name):
    """take out the declaration function name(...){...} (found once, in a script)"""
    global t
    bl = _blank()
    ms = list(re.finditer(r'(?<![\w$.])function\s+' + re.escape(name) + r'\s*\(', bl))
    if len(ms) != 1:
        die('expected 1 declaration of function %s, found %d' % (name, len(ms)))
    a = ms[0].start(); b = _close(bl, bl.index('{', _close(bl, ms[0].end() - 1)))
    t = t[:a] + t[b:]


def cut_stmt(start):
    """cut the statement that begins with the text `start` (found once) and ends with the closing of its first { }"""
    global t
    if t.count(start) != 1:
        die('expected 1 of %r, found %d' % (start[:90], t.count(start)))
    a = t.index(start); bl = _blank()
    b = _close(bl, bl.index('{', a + len(start) - 1))
    t = t[:a] + t[b:]


# ---- A1. the bell: news from web/notices.json, "new games in the list", a newer build, the voices to download.
# All of it is put up from what the page reads on the internet, so on the iPhone there is no bell.
cut_js("/* ---------- notifications: new version, new games, AI voices, news from the shop ---------- */",
       "/* ---------- new version: green button in the top bar, one click to update ---------- */")
# ---- A2. the Windows app's updater ("Hóng Sub tự tải, tự cài và mở lại") and its green button
cut_js("/* ---------- new version: green button in the top bar, one click to update ---------- */",
       "/* ---------- TV LG: Hóng Sub installs its app on the TV (Developer Mode)")
for el in ('dkBell', 'dkNoti', 'dkUpdBtn', 'hsUpd'):
    cut_el(el)
rep(" var nb=$('dkNoti'); if(nb) nb.hidden=true;", '')   # the voice menu closed the bell's list when it opened
# the Windows app's "Phiên bản" card (hidden on a phone): its lines, and the sentence about updating by itself
cut_js("D.version().then(function(v){ $('dkVer').textContent='Bản '+v; $('dkVerNote').textContent=", "/* floating panel for the extra areas */", "})();\n\n")
rep("var UPDTXT='Hóng Sub tự tải, tự cài và mở lại';\n", '')
rep("  update:function(){ return Promise.resolve({}); }, updateInstall:function(){ return Promise.resolve({ok:false,err:'web'}); }\n", '')
rep("  version:function(){ return Promise.resolve('trên web'); },\n", "  version:function(){ return Promise.resolve('trên web'); }\n")

# ---- A3. versions.json: the "Cần cập nhật Hóng Sub" wall, the note of a newer TestFlight build, the TestFlight button.
# The iPhone app asks only the App Store whether a newer version is out (mpVerIos, Apple's own lookup address)
cut_js("/* ---------- which build the shop wants everyone on (7/12/2026) ----------", "function mpVerInit(){")
rep(" later(function(){ try{ verGate(); }catch(e){} },6000); tvTypeUi&&tvTypeUi();", " tvTypeUi&&tvTypeUi();")
rep("verWall:function(c,e){ return verWall(c,e); },verGate:function(){ return verGate(); },", '')
cut_js("    /* the TestFlight build first (versions.json); the App Store only when that says nothing newer */\n",
       "  if(play){ chk.textContent='Mở Google Play';",
       "    chk.addEventListener('click',function(){ chk.disabled=true; chk.textContent='Đang kiểm tra...'; mpVerSay('');\n"
       "      mpVerIos(true).then(function(v){ if(!v){ mpVerSay('Chưa kiểm tra được (mạng?). Thử lại sau.','hs-warn'); return; } mpVerIosShow(v,true); })\n"
       "      .catch(function(){ mpVerSay('Chưa kiểm tra được (mạng?). Thử lại sau.','hs-warn'); })\n"
       "      .then(function(){ chk.disabled=false; chk.textContent='Kiểm tra cập nhật'; }); });\n"
       "    later(function(){ mpVerIos(false).then(function(v){ if(v&&v.ver) mpVerIosShow(v,false); }).catch(function(){}); },8000);\n"
       "    return;\n  }\n")
# the Android half of the same function (Google Play, the app's own download) ends the function: cut to its end
cut_js("  if(play){ chk.textContent='Mở Google Play';", "/* ---------- TV Samsung: put the Hóng Sub app on the TV from the phone (Android and iPhone) ----------", "}\n")
rep("  var play=PH&&PH.store&&(function(){ try{ return PH.store()==='play'; }catch(e){ return false; } })();\n", '')
rep("(IOS?'Khi có bản mới, Hóng Sub báo ở đây kèm nút mở trang cập nhật.':play?'Bản Google Play: Google Play tự cập nhật.':'App tự xem có bản mới mỗi lần mở và tải về cho bạn; Android hỏi thì bấm Cập nhật.')",
    "'Bấm Kiểm tra cập nhật để hỏi App Store có bản mới không.'")
drop_fn('mpVerAnd')
rep("$('mpVerNote').textContent=(IOS?'App iPhone':'App Android')+' bản '", "$('mpVerNote').textContent='App iPhone bản '")

# ---- A3b. "Shop: ..." pinned at the top of the chat room, written by the shop on its admin page: a notice from afar
cut_el('rmPin')
rep("  var pin=$('rmPin'); if(pin){ pin.hidden=!RM.pin; pin.innerHTML=RM.pin?'<b>Shop:</b><span>'+esc(RM.pin)+'</span>':''; }\n", '')
rep(" RM.more=!!d.more; RM.pin=d.pin||''; RM.off=d.off?1:0;", " RM.more=!!d.more; RM.off=d.off?1:0;")
rep("  if(d.t==='rpin'){ RM.pin=d.pin||''; rmHead(); return true; }\n", "  if(d.t==='rpin') return true;\n")
rep("more:false,pin:'',off:0", "more:false,off:0")

# ---- A4. the ready drawing for the TV ("bản vẽ"): a hidden copy of the TV page lays out every line for the LG/Samsung
# TV (place, letters, colours, line breaks) so the TV shows it exactly as on the phone. On Android and the computer that
# copy is fetched from the repository at run time; code fetched after review does not belong in an App Store app, so
# here the TV page (webos/index.html of this build) is put inside the iPhone page itself, as text, and never fetched.
# Only its letter files (fonts, data, not code) still come from the repository, as the phone's own fonts come from
# Google Fonts. 20/12/2026 (shop: "IOS còn làm cái này nữa"): before this, an iPhone sent the TV only the bare lines,
# and the 1.0.393 TV page drew them the old way ("Hiện phía trên" etc. not followed on the TV)
# the copy goes in without its notes (tools/shrink_page.cjs), and with every address of a page to load (the TV's own
# loader: GitHub, jsDelivr) made empty: inside the hidden copy nothing is loaded anyway (no XHR, fetch, WebSocket)
with tempfile.TemporaryDirectory() as _td:
    _tmp = pathlib.Path(_td) / 'tv.html'
    shutil.copy(ROOT / 'webos' / 'index.html', _tmp)
    _r = subprocess.run(['node', str(ROOT / 'tools' / 'shrink_page.cjs'), str(_tmp)], capture_output=True, text=True)
    if _r.returncode:
        die('the TV page could not be shrunk for the iPhone page: ' + (_r.stderr or _r.stdout)[-400:])
    _tvpage = _tmp.read_text(encoding='utf-8')
if 'HS_VIRTUAL' not in _tvpage or len(_tvpage) > 600000:
    die('webos/index.html is not the TV page the drawing needs (HS_VIRTUAL missing, or too big)')
_tvpage = re.sub(r"https://(raw\.githubusercontent\.com|cdn\.jsdelivr\.net/gh)/nvhnhi96-ui/hong-sub-tv[^'\"\s)]*", 'about:blank', _tvpage)
_tvjs = json.dumps(_tvpage, ensure_ascii=False).replace('</', '<\\/').replace('\u2028', '\\u2028').replace('\u2029', '\\u2029')
rep("var LITE_SRC='https://raw.githubusercontent.com/nvhnhi96-ui/hong-sub-tv/main/webos/';",
    "var LITE_FONTS='https://cdn.jsdelivr.net/gh/nvhnhi96-ui/hong-sub-tv@main/webos/';\n"
    "/* the TV page of this build, inside the app (never fetched) */\nfunction liteTvPage(){ return " + _tvjs + "; }")
rep("fetch(LITE_SRC+'index.html?t='+Date.now(),{cache:'no-store'}).then(function(r){ if(!r.ok) throw new Error('HTTP '+r.status); return r.text(); }).then(function(h){",
    "Promise.resolve().then(function(){ return liteTvPage(); }).then(function(h){")
rep("var pre='<base href=\"'+LITE_SRC+'\">", "var pre='<base href=\"'+LITE_FONTS+'\">")
rep("window.WebSocket=undefined;", "window.WebSocket=undefined;window.fetch=function(){return new Promise(function(){});};")
# the hidden copy calls parent.liteHook(): pc/web.html puts it on window itself since 24/12/2026 (every page needs it)

# ---- A5. the text reader: the iPhone reads with Apple's own reader (NatOcr.swift). The other reader's program
# (onnxruntime, fetched from a CDN) is never fetched: without Apple's reader, reading fails
rep("&&window.webkit.messageHandlers.hs&&!window.HS_OCR_WASM);", "&&window.webkit.messageHandlers.hs);")
rep("    if(!window.ort) await script(ORT+'ort.wasm.min.js');\n", "    throw new Error('bộ đọc chữ của iPhone chưa sẵn sàng');\n")
cut_js("var OCR_BASE=window.HS_OCR_BASE||(D?'ocr/':PH?'https://cdn.jsdelivr.net/gh/", "function readMode(){return ($('hsRead')&&$('hsRead').value)||'local';}", "var OCR_BASE='', ORT_BASE='';\n")
cut_js("var OCR_LANG=window.HS_OCR_LANG||'https://cdn.jsdelivr.net/gh/", "/* ---------- English dictionary: letters the reader often mixes up", "var OCR_LANG='';\n")

# ---- B1. VIP: the engine no longer asks. (The block itself, the page, the buttons: steps 1 and 4.)
rep("    var vipFirst=hasG&&vipOn()&&Date.now()>=S.vipOut&&Date.now()>=S.vipDown, VIPW=2500;\n", "    var vipFirst=false, VIPW=2500;\n")
rep("typeof vipOn==='function'&&vipOn()", 'false', 1)   # 24/12/2026: the second one was in the shortening rule (fsShorten), removed
fold('vipOn', 'false', 10)
fold('tmVipSkip', 'false', 2); drop_fn('tmVipSkip')
rep(",vip:vipOn()?1:0" if False else ",vip:false?1:0", '')                       # the daily "app opened" count
rep("tiktok:'tích tóc',vip:'víp',", "tiktok:'tích tóc',")                         # how the voice says a word
rep("vac:vipAskCall,", '')                                                        # a test hook
rep("var VIPMARK='\\n\\n----------\\n';\n", '')
rep("+VIPMARK+", "+'\\n\\n----------\\n'+")
fold('vipDev', 'devId()', 5)
# ---- B2. the library's lock ("needs VIP"), the plan for the TV, what the shop sells on the library page
cut_js("  var gr=box.querySelector('[data-r=\"game\"]'), lk=gr&&gr.querySelector('.pl-lock'), lh=g&&kn?readyLockHtml(g):'';\n",
       "  document.documentElement.classList.toggle('hs-run',!!S.running);\n  quickUi();\n}\nsetInterval(function(){ try{ if(!S.stream) readyUi(); }catch(e){} },4000);")
rep("if(!r||!e.target.closest('button')||e.target.closest('.pl-lock')) return;", "if(!r||!e.target.closest('button')) return;")
for name, value, least in (('khoLock', 'false', 5), ('khoIsFree', 'true', 0), ('khoBadge', "''", 2), ('khoNote', "''", 2),
                           ('khoGoTx', "''", 4), ('khoAsk', 'false', 2), ('khoGo', "'game'", 1), ('aiPlanGo', "'dich'", 1),
                           ('lockSkip', 'false', 1), ('gfBuyHtml', "''", 1),
                           ('gfBuyWire', 'void 0', 1), ('gfPlusUi', 'void 0', 1), ('meShopUi', 'void 0', 1),
                           ('goldTag', "''", 5), ('goldWord', "''", 1), ('noSell', 'true', 2)):
    fold(name, value, least)
# reading aloud is VIP-only where VIP is sold (23/12/2026); the iPhone keeps it as before ("iPhone giữ như cũ")
for name, value, least in (('voiceLock', 'false', 2), ('voiceAsk', 'false', 2), ('voiceGate', 'false', 2), ('voiceBack', 'void 0', 0), ('voiceTold', 'void 0', 0)):
    fold(name, value, least)
fold('aiPlanSub', "(k?'Mã AI riêng ('+gKeys().length+' mã)':'Đang dùng máy dịch miễn phí. Thêm mã AI để dịch hay hơn')", 1)
drop_fn('noSell')
# the "Miễn phí / VIP" filter of the library
rep("function gfTierOk(){ return gfTierChips().length>0; }\n", '')
rep("  var tiers=gfTierChips(), gens=", "  var gens=")
rep("(tiers.length?tiers.map(function(t){ return chip(t[0],t[1],'gft',S.gfTier||'all'); }).join('')+'<span class=\"gf-sep\" aria-hidden=\"true\"></span>':'')\n    +gens.map(", "gens.map(")
rep("    if(t.dataset.gft) S.gfTier=t.dataset.gft; else if(t.dataset.gfg) S.gfGen=t.dataset.gfg;", "    if(t.dataset.gfg) S.gfGen=t.dataset.gfg;")
rep("var q=gfNorm(S.gfQ||''), tier=S.gfTier||'all', gen=S.gfGen||'all';\n    if(tier!=='all'&&!gfTierOk()) tier=S.gfTier='all';\n", "var q=gfNorm(S.gfQ||''), tier='all', gen=S.gfGen||'all';\n")   # tier: still asked further down, always 'all' here
rep("      if(tier==='free'&&!true) return false;\n      if(tier==='lock'&&true) return false;\n", '')
rep("S.gfQ||'',S.gfTier||'',S.gfGen||''", "S.gfQ||'',S.gfGen||''")
# ---- B3. Google Play payment (Android): the hooks were behind a typeof check
rep("if(typeof gpEvt==='function'&&gPlay()){", "if(false){")
# ---- B4. paying customers' gold name, crown and frame, and the decorations only they have: not shown, not offered
rep("  el.classList.toggle('gold',!!gold);\n", '')
rep(" $('meName').classList.toggle('gold',!!m.gold);", '')
rep("fr:ME.fr,gold:ME.gold};", "fr:ME.fr};")
rep("function setAv(el,id,pic,fr,gold){", "function setAv(el,id,pic,fr){ var gold=false;")
rep("return c.own||!(c.gold&&true); }", "return !c.gold; }")
rep("var fr=ME.frames||[], ns=true;", "var fr=ME.frames||[];")
rep("fr.filter(function(f){ return f.own||!(f.gold&&ns); })", "fr.filter(function(f){ return !f.gold; })")
_gold = 0
def _nogold(m):
    global _gold
    _gold += 1
    return 'false'
_bl = _blank()
for m in reversed(list(re.finditer(r'(?<![\w$.])(?:x|u|w|m|ME)\.gold\b(?!\s*=(?!=))', _bl))):
    t = t[:m.start()] + 'false' + t[m.end():]; _gold += 1
if _gold < 12:
    die('expected the gold name / crown in at least 12 places, found %d' % _gold)

# ---- C. the Windows app and the Android app are not there: which of the scripts ask
IOS_DEFS = {'window.hsDesktop': None, 'window.HSPhone': None}


def _dce(code):
    node = shutil.which('node')
    if not node:
        die('node is needed to make the iPhone page (tools/ios_dce.cjs removes the code of other platforms and of selling)')
    r = subprocess.run([node, str(ROOT / 'tools' / 'ios_dce.cjs')], input=json.dumps({'code': code, 'defs': IOS_DEFS}),
                       capture_output=True, text=True, encoding='utf-8')
    if r.returncode or not r.stdout.strip():
        die('tools/ios_dce.cjs failed: ' + (r.stderr or 'no output').strip()[-400:])
    return r.stdout


def dead_code():
    """every script of the page that is Hóng Sub's own (not the bundled libraries) through tools/ios_dce.cjs"""
    global t
    out, n = [], 0
    for kind, a, b in parts(t):
        seg = t[a:b]
        if kind == 'script' and seg.strip() and re.search(r'window\.hsApi|hsDeskApi|HSIOS', seg):
            seg = '\n' + _dce(seg) + '\n'; n += 1
        out.append(seg)
    if n < 2:
        die('expected the engine and the page scripts, found %d scripts of Hóng Sub' % n)
    t = ''.join(out)


# ---------------------------------------------------------------- 4d. bản 1 (29/12/2026): what the first App Store release leaves out
exec(compile((ROOT / 'ios' / 'ban1.py').read_text(encoding='utf-8'), 'ios/ban1.py', 'exec'), globals())


# ---------------------------------------------------------------- 5. the styles of what was cut
CSSCUT = re.compile(r'#p-hoso|#p-ban(?![\w-])|data-p="?(?:hoso|ban|phim|loinoi)|\.me-|\.dk-me|\.rm-|\.fr-|\.dk-ban|hs-meoff|#dkMeChip|#hsPick(?!2)|\.hs-quad|\.dk-clv|\.hs-bad(?![\w-])|#dkLm|#hsCam|#hsPip|\.hs-psrm|#hsPsAway'   # bản 1
                    r'|VIP|Vip|(?<![A-Za-z])vip|\.(?:vq|vt|vn|vh|sw|cmp)-[A-Za-z]|\.cmp(?![A-Za-z0-9_-])'
                    r'|\.gf-buy|\.gf-lock|\.dk-buy|\.gf-go\.lock|\.hs-btn\.lock|\.pl-lock|\.gold(?![\w-])|\.me-crown'
                    r'|\.dk-bell|\.dk-toast|\.hs-upd(?![\w-])|\.rm-pin|#dkUpdBtn|#dkBell|#dkNoti(?![\w-])|#hsUpd(?![\w-])|#rmPin|\.kho-plan')
CSSNOTE = re.compile(r'VIP|Vip|(?<![A-Za-z])vip|gói câu|quyền lợi')   # comments about the cut styles


def css_clean(css):
    """drop the rules (and comments) for the VIP page: a rule goes when every selector of it is about a cut part;
    a rule that also styles something else keeps its other selectors"""
    out, i, n = [], 0, len(css)
    while i < n:
        if css.startswith('/*', i):
            e = css.find('*/', i + 2); e = n if e < 0 else e + 2
            i = e; continue
        j = i
        while j < n and css[j] not in '{}' and not css.startswith('/*', j):
            j += 1
        if j >= n or css[j] == '}' or css.startswith('/*', j):      # stray text between rules (white space)
            out.append(css[i:j + (1 if j < n and css[j] == '}' else 0)])
            i = j + (1 if j < n and css[j] == '}' else 0)
            continue
        sel = css[i:j]
        depth, k = 1, j + 1
        while k < n and depth:
            if css.startswith('/*', k):
                e = css.find('*/', k + 2); k = n if e < 0 else e + 2; continue
            depth += 1 if css[k] == '{' else -1 if css[k] == '}' else 0
            k += 1
        body = css[j + 1:k - 1]
        s = sel.strip()
        lead = sel[:len(sel) - len(sel.lstrip())]
        if s.startswith('@media') or s.startswith('@supports') or s.startswith('@container'):   # @container: the plans page (23/12/2026)
            inner = css_clean(body)
            if inner.strip():
                out.append(sel + '{' + inner + '}')
        elif s.startswith('@'):
            if not CSSCUT.search(s):
                out.append(sel + '{' + body + '}')
        else:
            keep = [x for x in _split_sel(s) if not CSSCUT.search(x)]
            if keep:
                out.append(lead + ','.join(keep) + '{' + body + '}')
        i = k
    return ''.join(out)


def _split_sel(s):
    """selectors of a rule, split at the commas that are not inside ( ) or [ ]"""
    out, d, cur = [], 0, ''
    for ch in s:
        if ch in '([': d += 1
        elif ch in ')]': d -= 1
        if ch == ',' and d == 0:
            out.append(cur); cur = ''
        else:
            cur += ch
    out.append(cur)
    return out


def _styles(s):
    out = []
    for kind, a, b in parts(s):
        out.append(css_clean(s[a:b]) if kind == 'style' else s[a:b])
    return ''.join(out)
t = _styles(t)


# ---------------------------------------------------------------- 6. comments in the scripts that tell about VIP
def js_comments(js):
    """(start, end) of every /* */ and // comment, skipping text in quotes, templates and regular expressions"""
    out, i, n = [], 0, len(js)
    last = ''     # the last character of code (not white space): tells a division from the start of a regular expression
    word = ''     # the name or keyword that code ends with (return /x/ is a regular expression, a /x/ a division)
    ident = lambda ch: ch.isalnum() or ch in '_$'
    while i < n:
        c = js[i]
        two = js[i:i + 2]
        if two == '/*':
            e = js.find('*/', i + 2); e = n if e < 0 else e + 2
            out.append((i, e)); i = e; continue
        if two == '//':
            e = js.find('\n', i); e = n if e < 0 else e
            out.append((i, e)); i = e; continue
        if c in '"\'`':
            j = i + 1
            while j < n and js[j] != c:
                if js[j] == '\\': j += 1
                elif c != '`' and js[j] == '\n': break
                j += 1
            i = j + 1; last = c; word = ''; continue
        if c == '/' and (last == '' or last in '(,=:[!&|?{};+-*%<>~^' or word in ('return', 'typeof', 'case', 'in', 'of', 'delete', 'void', 'throw', 'new', 'else', 'do')):
            j, cls = i + 1, False
            while j < n and js[j] != '\n':
                if js[j] == '\\': j += 2; continue
                if js[j] == '[': cls = True
                elif js[j] == ']': cls = False
                elif js[j] == '/' and not cls: break
                j += 1
            i = j + 1; last = '/'; word = ''; continue
        if not c.isspace():
            word = (word + c if i and ident(js[i - 1]) else c) if ident(c) else ''
            last = c
        i += 1
    return out


def _scripts(s):
    out, gone = [], []
    for kind, a, b in parts(s):
        seg = s[a:b]
        if kind == 'script':
            keep, p = [], 0
            for ca, cb in js_comments(seg):
                cm = seg[ca:cb]
                if not VIP.search(cm):
                    continue
                # a comment, not code the finder lost its way in: it would have lines that start like code
                if re.search(r'\n\s*(?:function |var |if\(|return |\}\)?;)', cm) or len(cm) > 2500:
                    die('this does not look like a comment, not cut: ' + cm[:200].replace('\n', ' '))
                keep.append(seg[p:ca]); p = cb; gone.append(cm)
            keep.append(seg[p:])
            seg = ''.join(keep)
        out.append(seg)
    return ''.join(out), gone
t, comments_gone = _scripts(t)
if '--show' in sys.argv:
    for cm in comments_gone:
        print('  cut comment: ' + cm[:150].replace('\n', ' '))


# ---------------------------------------------------------------- 6b. the branches that can no longer run are removed
dead_code()


# ---------------------------------------------------------------- 6c. the old pages (29/12/2026)
exec(compile((ROOT / 'ios' / 'oldui.py').read_text(encoding='utf-8'), 'ios/oldui.py', 'exec'), globals())

# ---------------------------------------------------------------- 7. the check: stop if any of it is left
problems = []
# a) words about paying, a bank transfer, a top-up. Game vocabulary ("Bank": "Ngân hàng", a bank robbery in a game's
#    notes) is not that, so the bare word "ngân hàng" is not in the list: the phrases a payment screen needs are
MONEY = ['chuyển khoản', 'số tài khoản', 'chủ tài khoản', 'app ngân hàng', '>Ngân hàng<', 'mã qr', 'quét mã', 'sepay', 'vietqr',
         'thanh toán', 'mua ngay', 'mua gói', 'mua thêm', 'mua mã', 'nạp tiền', 'nạp hộ', 'tiền nạp', 'tiền vào', 'nhận tiền',
         'nhận được tiền', 'trả phí', 'gia hạn', 'nâng cấp vip', 'bank qr', 'transfer note', 'hgs-vip', '/vip/']
low = t.lower()
for w in MONEY:
    k = low.find(w.lower())
    if k >= 0:
        problems.append('still in the page: %r  ...%s...' % (w, t[max(0, k - 70):k + 90].replace('\n', ' ')))
# b) VIP: only the few names the engine still calls may be left, and no text a person could read
# 17/12/2026: no name of the VIP part is allowed any more (Apple found the "VIP status mechanism" by them in build 1137)
ALLOW = {'Vipers'}   # an English word in a game's glossary ("Vipers": "Rắn Lục", presets/games.json), not VIP
if LEGACY_DEV_KEY:
    ALLOW.add('vipdev')   # the old name of the install's random id, read once (see LEGACY_DEV_KEY)
for m in re.finditer(r'[A-Za-z0-9_$]*(?:VIP|Vip|(?<![A-Za-z])vip)[A-Za-z0-9_$-]*', t):
    w = m.group(0)
    if w not in ALLOW:
        problems.append('VIP is still in the page: %r  ...%s...' % (w, t[max(0, m.start() - 70):m.end() + 70].replace('\n', ' ')))
for m in re.finditer(r'(?<![A-Za-z0-9_$.])(vip[A-Z][A-Za-z0-9_]*)\s*\(', t):
    if m.group(1) not in STUBBED:
        problems.append('the engine calls %s(), which was cut: give it an answer in STUB' % m.group(1))
# the word "vip" on its own may only be: S.vip (the "no VIP" record), the field of the daily usage count, and the
# pronunciation list of the reading voice
for m in re.finditer(r'(?<![A-Za-z0-9_$])vip(?![A-Za-z0-9_$-])', t):
    ctx = t[max(0, m.start() - 2):m.end() + 8]
    if not (ctx.startswith('S.') or re.match(r".{2}vip:(vipOn\(\)|'víp')", ctx)):
        problems.append("the word 'vip' in an unexpected place: ...%s..." % t[max(0, m.start() - 70):m.end() + 70].replace('\n', ' '))
# c) what was cut must not be looked up or opened any more
for w in ('tmRedo', 'hsTmRedo', 'dkBuyZalo', 'data-go="vip"', 'data-p="vip"', 'Ctrl+Shift+F9', "shop's own tool", 'Công cụ của shop'):
    if w in t:
        k = t.index(w)
        problems.append('still in the page: %r  ...%s...' % (w, t[max(0, k - 70):k + 90].replace('\n', ' ')))
# c2) Gói phần mềm (the plan for sending subtitles to the TV) is not sold or named in the iPhone app
for w in ('gói phần mềm', 'data-sw=', 'hssw', '.sw-card', '.sw-tv', 'swplan', 'swtrial', 'dùng thử 1 ngày', '/sw/'):
    k = low.find(w)
    if k >= 0:
        problems.append('Gói phần mềm is still in the page: %r  ...%s...' % (w, t[max(0, k - 70):k + 90].replace('\n', ' ')))
# d) the always-shown text must not send people to TestFlight
if 'Cập nhật trong app TestFlight' in t:
    problems.append('the version note still talks about TestFlight')

# g) 17/12/2026 (Apple on build 1137): nothing the shop could change on a phone from afar, nothing of selling or of a
#    paid status, no program fetched from the internet, no part of the Windows or Android apps' updating and paying.
#    When this stops a build: take the new part out in step 4b (or keep it out of the phone page), never out of this list
GONE = [
    (r'notices\.json|versions\.json', 'a file of the repository that changes what the app shows'),
    (r'(?i)testflight|beta\.itunes', 'TestFlight'),
    (r'play\.google\.com|(?i:billing)|gpEvt|gPlay(?![\w$])|HSPhone\.gp', 'Google Play payment'),
    (r'tự tải, tự cài|updateInstall|hsUpdateNow|onUpdateProgress|UPDTXT', "the Windows app's updater"),
    (r'(?<![\w$])(?:khoLock|khoIsFree|khoBadge|khoNote|khoGoTx|khoAsk|khoPlanUi|khoOpen|khoGo|swLocked|swNag|aiPlanSub|aiPlanGo|gfTier\w*|gfBuy\w*|gfPlusUi'
     r'|readyLockHtml|lockSkip|noSell|meShopUi|goldTag|goldWord|tmVipSkip|voiceLock|voiceAsk|voiceGate)(?![\w$])', 'a question about a paid plan, a lock or selling'),
    (r'LITE_SRC|raw\.githubusercontent\.com/nvhnhi96-ui/hong-sub-tv/main/webos/', 'a page fetched from the internet and run inside the app'),
    (r'importScripts|onnxruntime|createElement\(\s*[\'"]script|HS_OCR_WASM|HS_OCR_BASE|HS_OCR_LANG', 'program code or reader files fetched from the internet'),
    (r"me-crown|classList\.toggle\(\s*'gold'|RM\.pin|rmPin|<b>Shop:</b>", "a paying customer's mark, or the shop's pinned note"),
    (r'dkBell|dkNoti(?![\w-])|dkUpdBtn', 'the bell and the update button'),
    # bản 1 (29/12/2026, ios/ban1.py): the parts the first App Store release does not have
    (r'(?i)openrouter|deepl|translate\.googleapis|client=gtx|cognitiveservices|speech\.microsoft|portal\.azure', 'a translation or voice service that is not in this release'),
    (r'psnRefresh|psnlist|Chơi khi không ở nhà|hsPsRemote', 'playing away from home'),
    (r'getUserMedia|getDisplayMedia\(|documentPictureInPicture', 'the microphone, the camera or screen sharing'),
    (r'id="p-(?:hoso|ban|loinoi|phim)"|Hóng Xu|Hồ sơ game thủ|/hgs-sub/v1/me|meFrCard', 'the player profile, friends, chat, Hóng Xu'),
    (r'hongsub-voice|dkAiGet|dkClone|dkAzCard|hsVoiceKho', 'AI voices or the made voices'),
    (r'dkLmGet|llama\.cpp|D\.llm', 'the AI on the computer'),
    (r'image\.api\.playstation', 'covers from PlayStation Store'),
    (r'(?i)generativelanguage|api\.groq|aistudio|console\.groq|hsGroq|hsKeys|(?<!")\bgemini\b(?!: Heroes)|\bgroq\b(?!.{3,5}models)|flash-lite|Mã AI|\bmã Gemini', 'the AI services and their keys (out of this release since 31/12/2026, ios/ban1_ma.py)'),
    (r't\.me/|(?i:nhóm telegram)', 'the Telegram group (31/12/2026: taken out of this release)'),
    (r'hsStyle|hsRules|hsTmShare|hsTmFit|dkFree|\"notes\":|notes:"|Return JSON|GHI_CHU|PHONG_CACH|(?i:character / pronoun notes)', 'what only an AI is told (ios/ban1_sach.py)'),
    (r'Tối thiểu \d mã|tài khoản phụ|đổi mật khẩu', 'an instruction that does not belong here (a key is optional; no second PSN account)'),
    (r'(?i)giảm giá|meCpBox|\.cp\.mine', "the shop's discount coupons (exchanged for Hóng Xu on the other platforms)"),
]
for pat, what in GONE:
    for m in re.finditer(pat, t):
        problems.append('%s is still in the page: %r  ...%s...' % (what, m.group(0), t[max(0, m.start() - 70):m.end() + 70].replace('\n', ' ')))
        break
# the mark of a paying customer ("gold") is read only to leave their own decorations out of the lists
_js = '\n'.join(t[a:b] for kind, a, b in parts(t) if kind == 'script')
for m in re.finditer(r'\.gold(?![\w$])', _js):
    c = _js
    if not re.search(r'(?<![\w$])[cf]$', c[max(0, m.start() - 2):m.start()]):
        problems.append("a paying customer's mark is still read: ...%s..." % c[max(0, m.start() - 70):m.end() + 50].replace('\n', ' '))

# f) every script still reads as JavaScript (a cut in the wrong place would break the whole page)
node = shutil.which('node')
if node:
    for n, (kind, a, b) in enumerate(parts(t)):
        if kind != 'script' or not t[a:b].strip():
            continue
        with tempfile.NamedTemporaryFile('w', suffix='.js', delete=False, encoding='utf-8') as f:
            f.write(t[a:b])
        r = subprocess.run([node, '--check', f.name], capture_output=True, text=True)
        pathlib.Path(f.name).unlink()
        if r.returncode:
            problems.append('a script no longer reads as JavaScript after the cut: ' + r.stderr.strip().split('\n')[-1][:200])
else:
    print('ios/store_page.py: node not found, scripts not syntax-checked')

# ---------------------------------------------------------------- 8. nothing still used was cut with the rest
# 16/12/2026: the cut of "the shop's own tool" (from its heading to "async function tmFlush(){") took along
# gdConfirm/gdVerify, put just before tmFlush in 1.0.698. The page still called gdConfirm: on every iPhone from build
# 1196 the shared store's lines stopped showing after the third ("Can't find variable: gdConfirm"), and nothing said so
# at build time. A function of the phone page that is gone here but still called here stops the build
def _defs(s):
    return set(re.findall(r'\bfunction\s+([A-Za-z_$][\w$]*)\s*\(', s)) | set(re.findall(r'\b(?:var|let|const)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s+)?function\b', s))
def _code_only(s):
    out, p = [], 0
    for kind, a, b in parts(s):
        if kind != 'script':
            continue
        seg = s[a:b]; keep, q = [], 0
        for ca, cb in js_comments(seg):
            keep.append(seg[q:ca]); q = cb
        keep.append(seg[q:]); out.append(''.join(keep))
    return '\n'.join(out)
# called only behind "typeof gpEvt==='function'&&" (Google Play billing), never reached here
_GUARDED = {'gPlay', 'gpEvt', 'D', 'inn', 'got',   # D, inn: local to the photograph of the TV (cut out), the letters "D&D" and a local function of icocut.js
           
            'call', 'get', 'num', 'bad', 'i', 'wait', 'g', 'gi'}   # bản 1: also names of local functions elsewhere in the page; step 10 reads them properly
_now = _code_only(t)
for name in sorted(_defs(T0) - _defs(_now) - _GUARDED):
    calls = [m for m in re.finditer(r'(?<![\w$.])' + re.escape(name) + r'\s*\(', _now)
             if not re.search(r'(?:function\s+|typeof\s+)$', _now[max(0, m.start() - 12):m.start()])]
    if calls:
        k = calls[0].start()
        problems.append('function %s() was cut with the rest but the page still calls it (%d times): ...%s...'
                        % (name, len(calls), _now[max(0, k - 80):k + 60].replace('\n', ' ')))

# ---------------------------------------------------------------- 9. the same, for every name and element id
# step 8 sees only function declarations and their calls. tools/check_cut.py also sees var/let/const/class names (used
# in any way, not only called) and element ids looked up without a check ($('x').y): anything the phone page declares
# or has that the cut took away while the iPhone page still uses it. The phone page is the Windows app's page with
# pc/desk.js inlined, so this compares against everything the desktop page has. Names given an answer in STUB are
# declared again there and so are not reported; _GUARDED are only reached behind a typeof check
sys.dont_write_bytecode = True   # nothing left behind in tools/
sys.path.insert(0, str(ROOT / 'tools'))
import check_cut
for p in check_cut.check(T0, t, allow=_GUARDED):
    problems.append('cut too much (tools/check_cut.py): ' + p)

# ---------------------------------------------------------------- 10. the same once more, by a real JavaScript reader
# 17/12/2026: while the library's "Miễn phí / VIP" filter was being taken out, `var tier` went and two uses of `tier`
# stayed. The page caught the error itself ("lỗi trang thư viện: tier is not defined") and showed an empty library;
# steps 8 and 9 said nothing (a local name, declared in other functions too) and neither did the page check in CI.
# tools/ios_dce.cjs lists the names each script uses without declaring them anywhere in reach: a name that is used so
# in the iPhone page and was not in the phone page is a use whose declaration was cut
def _free_names(page):
    free, top = set(), set()
    node = shutil.which('node')
    for kind, a, b in parts(page):
        if kind != 'script' or not page[a:b].strip():
            continue
        r = subprocess.run([node, str(ROOT / 'tools' / 'ios_dce.cjs')], input=json.dumps({'names': True, 'code': page[a:b]}),
                           capture_output=True, text=True, encoding='utf-8')
        if r.returncode:
            die('tools/ios_dce.cjs could not read a script: ' + r.stderr.strip()[-300:])
        j = json.loads(r.stdout)
        free |= set(j['free']); top |= set(j['top'])
    return free - top
for name in sorted(_free_names(t) - _free_names(T0)):
    k = re.search(r'(?<![\w$.])' + re.escape(name) + r'(?![\w$])', _code_only(t))
    problems.append('%s is used but its declaration was cut: ...%s...'
                    % (name, _code_only(t)[max(0, k.start() - 90):k.end() + 60].replace('\n', ' ') if k else ''))

if problems:
    print('ios/store_page.py: the iPhone page is NOT made. Apple refuses (and may close the developer account for) an app with\n'
          'payment or VIP parts hidden inside it. Cut these out in ios/store_page.py, do not loosen the check\n'
          '(a line about something cut "with the rest" or "cut too much": the page still needs it, so keep it out of the cut or\n'
          'give it an answer in STUB; customers got "Can\'t find variable: gdConfirm" from builds 1196-1200):', file=sys.stderr)
    for p in problems[:60]:
        print('  - ' + p, file=sys.stderr)
    if len(problems) > 60:
        print('  ... and %d more' % (len(problems) - 60), file=sys.stderr)
    sys.exit(1)

OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(t, encoding='utf-8')
print('wrote %s %d (phone page %d, cut %d, %d comments about VIP)' % (OUT, len(t), size0, size0 - len(t), len(comments_gone)))
