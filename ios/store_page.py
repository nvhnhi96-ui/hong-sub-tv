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

Usage: python3 ios/store_page.py [in.html] [out.html]     (after pc/sync_web.py and phone/build_app.py)"""
import pathlib, re, shutil, subprocess, sys, tempfile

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
STUB = """/* iPhone app: the shop's own translation server is not used here (ios/store_page.py) */
S.vip={code:'',ok:false,until:0}; S.vipDown=0; S.vipOut=0;
""" + dev.group(0) + """
function vipOn(){ return false; }
function vipAsk(){ var e=new Error('cool'); e.cool=true; return Promise.reject(e); }
function vipAskCall(){ return vipAsk(); }
function swLocked(){ return false; }
function swNag(){}
function vipMoney(n){ return (n||0).toString().replace(/\\B(?=(\\d{3})+(?!\\d))/g,'.')+'đ'; }
function aiPlanSub(k){ return k?'Mã AI riêng ('+gKeys().length+' mã)':'Đang dùng máy dịch miễn phí. Thêm mã AI để dịch hay hơn'; }
function aiPlanGo(){ return 'dich'; }
function khoLock(){ return false; }
function khoIsFree(){ return true; }
function khoBadge(){ return ''; }
function khoNote(){ return ''; }
function khoGo(){ return 'game'; }
function khoPlanUi(){}
function khoOpen(){}
function khoKt(){ return (window.HSIOS&&HSIOS.kk)||''; }   /* 16/12/2026: the iPhone app's ticket for the library's server */
function khoKtGet(){}
function khoGoTx(){ return ''; }
function khoAsk(){ return false; }
"""
a = t.index("(function(){ var k=load('keys',[]); $('hsKeys').value=")
t = t[:a] + STUB + t[a:]
STUBBED = {'vipOn', 'vipAsk', 'vipAskCall', 'vipMoney', 'vipDev', 'swLocked', 'swNag', 'aiPlanSub', 'aiPlanGo', 'khoLock', 'khoBadge', 'khoNote', 'khoGo', 'khoPlanUi', 'khoOpen'}

# Thư viện Việt hóa (11/12/2026): the "Miễn phí / VIP" filter, "Chưa có game? Mua tại shop" on each game and the shop's
# game packs under the library (the shop: "chỉ là Iphone không đưa mua bán lên đây gì cả"): the iPhone app sells nothing
cut_js("/* ---------- Thư viện Việt hóa: what the shop sells there", "/* ---------- end of what the shop sells on the library page ---------- */",
       """/* iPhone app: the library shows the games only, nothing is sold here (ios/store_page.py) */
function gfTierChips(){ return []; }
function readyLockHtml(){ return ''; }
function lockSkip(){ return false; }
function gfBuyHtml(){ return ''; }
function gfBuyWire(){}
function gfPlusUi(){}
""")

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
cut_js("/* ---------- Hóng Xu: đổi xu ra ngày VIP", "/* ---------- end of Hóng Xu đổi ---------- */", "function meShopUi(){}\n")
# 15/12/2026: chữ "Khách VIP" cạnh tên game thủ: iPhone không hiện
cut_js("/* ---------- chữ Khách VIP cạnh tên", "/* ---------- end of chữ Khách VIP ---------- */", "function goldTag(){ return ''; }\nfunction goldWord(){ return ''; }\n")
for el in ('p-vip', 'dkVipNav', 'dkVipChip', 'hsVipEmpty', 'hsVipNudge', 'hsVipHint', 'hsVipPromo', 'hsTmRedoRow', 'hsSwTv', 'hsPsPlus', 'hsXuShop'):
    cut_el(el)

# HTML comments about what was cut
def _html_comments(s):
    out = []
    for kind, a, b in parts(s):
        seg = s[a:b]
        if kind == 'html':
            seg = re.sub(r'<!--(?:(?!-->)[\s\S])*-->', lambda m: '' if (VIP.search(m.group(0)) or "shop's own tool" in m.group(0)) else m.group(0), seg)
        out.append(seg)
    return ''.join(out)
t = _html_comments(t)


# ---------------------------------------------------------------- 5. the styles of what was cut
CSSCUT = re.compile(r'VIP|Vip|(?<![A-Za-z])vip|\.(?:vq|vt|vn|vh|sw|cmp)-[A-Za-z]|\.cmp(?![A-Za-z0-9_-])')
CSSNOTE = re.compile(r'VIP|Vip|(?<![A-Za-z])vip|gói câu|quyền lợi')   # comments about the cut styles


def css_clean(css):
    """drop the rules (and comments) for the VIP page: a rule goes when every selector of it is about a cut part;
    a rule that also styles something else keeps its other selectors"""
    out, i, n = [], 0, len(css)
    while i < n:
        if css.startswith('/*', i):
            e = css.find('*/', i + 2); e = n if e < 0 else e + 2
            if not CSSNOTE.search(css[i:e]):
                out.append(css[i:e])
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
        if s.startswith('@media') or s.startswith('@supports'):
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
ALLOW = {'vipOn', 'vipAsk', 'vipAskCall', 'vipMoney', 'vipDev', 'vipdev', 'vip', 'vipOut', 'vipDown', 'vipFirst', 'VIPW', 'VIPMARK', 'tmVipSkip',
         'Vipers'}   # an English word in a game's glossary ("Vipers": "Rắn Lục", presets/games.json), not VIP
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
# e) news from the shop (web/notices.json, read from the internet) reaches the iPhone app only when marked "ios": true
if "(!window.HSIOS||x.ios===true)" not in t:
    problems.append('the news list (pc/desk.js) no longer keeps unmarked news away from the iPhone app')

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
_GUARDED = {'gPlay', 'gpEvt'}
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
