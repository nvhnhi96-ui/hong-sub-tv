# 31/12/2026 23:17 (shop: "làm sạch phần AI còn sót", "gỡ trên app nạp này"): what the AI used to be told about each game
# (notes on the characters, ways of speaking, rules), the settings that only an AI reads, and the ways out to the Telegram
# group (the shop's phone stays: guideline 1.5 asks for a way to reach the shop). Run by ios/ban1.py after ban1_ma.py; the
# check at the end of store_page.py keeps it out.
# Kept: the names of the games, their main characters, their dictionary ("terms") and the menu words ("ui").

# ---------------------------------------------------------------- the list of games
_m = re.search(r'var PRESETS=(\[.*?\]);\n', t)
if not _m: die('ban1_sach: the list of games was not found')
_L = json.loads(_m.group(1)); _n = sum(1 for p in _L if p.get('notes'))
if _n < 100: die('ban1_sach: only %d games with notes' % _n)
for _p in _L:
    for _k in ('notes', 'rules', 'style'): _p.pop(_k, None)
t = t[:_m.start(1)] + json.dumps(_L, ensure_ascii=False).replace('</', '<\\/') + t[_m.end(1):]
rep("PRESETS=d.games; presetList(); notesRefresh();", "PRESETS=d.games.map(function(p){ var o={}; ['name','group','main','terms','ui','titles','aka','akaOf'].forEach(function(k){ if(p[k]!=null) o[k]=p[k]; }); return o; }); presetList();")

# ---------------------------------------------------------------- the settings that only an AI reads
for _id, _a, _b in (('b1Sty', '<div class="dk-set"><label class="lab" for="hsStyle">', '<div class="dk-set" id="b1Sty"><label class="lab" for="hsStyle">'),
                    ('b1Nts', '<div class="dk-set"><label class="lab" for="hsNotes">', '<div class="dk-set" id="b1Nts"><label class="lab" for="hsNotes">'),
                    ('b1Rls', '<div class="dk-set"><label class="lab" for="hsRules">', '<div class="dk-set" id="b1Rls"><label class="lab" for="hsRules">'),
                    ('b1Shr', '<label class="hs-sw" style="margin-top:14px">Góp câu tôi dịch vào kho chung ', '<label class="hs-sw" id="b1Shr">'),
                    ('b1Fit', '<label class="hs-sw" style="margin-top:12px">Chỉnh câu trong kho theo cài đặt của tôi (phong cách dịch, xưng hô, từ điển riêng) ', '<label class="hs-sw" id="b1Fit">'),
                    ('b1Fre', '<label class="hs-sw dk-sw">Hết mã thì dùng bộ dịch có sẵn của iPhone ', '<label class="hs-sw dk-sw" id="b1Fre">')):
    rep(_a, _b); cut_el(_id)
cut_el('hsRead')
re_cut(r"\(function\(\)\{ var c=\$\('hsTmShare'\);[^\n]*\n", "(function(){\n")   # the rest of this function is the library's
for _r in (r"\$\('dkFree'\)\.checked=S\.allowFree;\n", r"\$\('dkFree'\)\.addEventListener\([^\n]*\n",
           r"  setFree:function\(on\)\{[^\n]*\},\n",
           r"\(function\(\)\{ var f=\$\('hsTmFit'\);[^\n]*\n",
           r"function styleLoad\(\)\{[^\n]*\n", r"\$\('hsStyle'\)\.addEventListener\([^\n]*\n", r"\$\('hsGame'\)\.addEventListener\('change',styleLoad\);\n",
           r"if\(\$\('hsRules'\)\) \$\('hsRules'\)\.addEventListener\([^\n]*\n", r"\$\('hsGame'\)\.addEventListener\('change',rulesUi\);[^\n]*\n",
           r"\$\('hsNotes'\)\.addEventListener\('change',function\(\)\{.*?\n\}\);\n",
           r"  notesMsg\('ok','Đã điền sẵn ghi chú cho [^\n]*\n",
           r"if\(p\.style&&!STY\[castKey\(\)\]\)\{[^}]*\} styleLoad\(\);", r"notesRefresh\(\);\n(?=\$\('hsPreset'\))"):
    re_cut(_r)
rep("  $('hsNotes').value=notesFor(nm); save('hsNotes',$('hsNotes').value); S.hist=[];\n", "  S.hist=[];\n")
rep("  $('hsNotes').value=notesFor(this.value); save('hsNotes',$('hsNotes').value); S.hist=[]; styleLoad();\n", "  S.hist=[];\n")
rep(" $('hsNotes').value=load('hsNotes','');", '')
rep("$('hsRead').value='local';", '')
rep(",gopKho:!!($('hsTmShare')&&$('hsTmShare').checked)", '')
rep(",phongCach:styleKey(),luatRieng:(gameRules()||'').length+' chữ',ghiChu:($('hsNotes').value||'').length+' chữ'", '')
rep("try{ ['keys','groq',", "try{ ['hsNotes','styles','tmFit','tmShare','allowFree','fbCnt','fbAt','fbDone','keys','groq',")
cut_range("var STYLES={", '/* "Tự chọn theo game" (nothing chosen)')
set_fn('imgCool', 'function imgCool(e){ S.imgRest=Date.now()+(e&&e.noEye?60000:15000); }')
set_fn('tmSig', "function tmSig(){ return [S.tm.g,hashS(load('gloss_'+gameKey($('hsGame').value),'')),'v3'].join('|'); }")
set_fn('tmFit', 'async function tmFit(j,res){ return res; }')
set_fn('tmFitKeep', 'function tmFitKeep(){}')


def many(calls, gone):
    """fold() and drop_fn() for many names in one pass over the page"""
    global t
    bl = _blank(); ed = []
    for n, v in calls.items():
        h = [m for m in re.finditer(r'(?<![\w$.])' + n + r'\s*\(', bl) if not re.search(r'function\s+$', bl[max(0, m.start() - 12):m.start()])]
        if not h: die('ban1_sach: %s() is not called any more' % n)
        ed += [(m.start(), _close(bl, m.end() - 1), v) for m in h]
    big = []
    for n in gone:
        h = list(re.finditer(r'(?<![\w$.])(?:async\s+)?function\s+' + n + r'\s*\(', bl))
        if len(h) != 1: die('ban1_sach: %d declarations of %s' % (len(h), n))
        big.append((h[0].start(), _close(bl, bl.index('{', _close(bl, h[0].end() - 1))), ''))
    ed = [e for e in ed if not any(b[0] <= e[0] and e[1] <= b[1] for b in big)]   # a call inside a function that goes
    for i in ed:
        if any(j[0] < i[0] < j[1] for j in ed): die('ban1_sach: a call inside a call: %r' % t[i[0]:i[1]][:60])
    for x, y, v in sorted(ed + big, reverse=True): t = t[:x] + v + t[y:]


# ---------------------------------------------------------------- Telegram, "show it off" after 150 lines
cut_el('hsFbModal')
cut_range("var FB_URL='https://t.me/", "var STY=load('styles',{});")
re_cut(r"var STY=load\('styles',\{\}\);\n")
rep("'Đã gửi báo lỗi cho shop. Shop xem được ngay, không cần gửi file. Nhắn thêm mô tả lỗi trong nhóm Telegram Hóng Sub nếu cần.'", "'Đã gửi báo lỗi cho shop.'")
rep("'Chưa gửi được (mạng yếu hoặc gửi quá nhiều lần trong 1 giờ). Nội dung đã chép sẵn: dán vào nhóm Telegram Hóng Sub.'; if(!ok) setTimeout(function(){ window.open('https://t.me/honggamesub/354','_blank','noopener'); },900);", "'Chưa gửi được (mạng yếu hoặc gửi quá nhiều lần trong 1 giờ). Đợi một lát rồi gửi lại.';")
cut_range("  var nd=new Date(), pad=function(n){return ('0'+n).slice(-2);}, name='HongSub_BaoLoi_'", "});\n")
rep("Vào nhóm Telegram Hóng Sub (t.me/honggamesub) để được hướng dẫn.", "Mở app Hóng Sub trên iPhone, vào Cài đặt, Hỗ trợ, báo lỗi.")

many({'context': "''", 'styleLoad': '0', 'readMode': "'local'", 'aiRestOn': 'false', 'tmDiffers': 'false', 'tmPronOff': 'false', 'fbCount': '0'},
     ['context', 'ctxFixed', 'ctxRecent', 'notesPart', 'thinkCfg', 'styleOf', 'gameRules', 'rulesUi', 'notesFor', 'notesRefresh', 'styleKey', 'styleDef',
      'webDeepPrompt', 'readMode', 'aiRestOn', 'tmDiffers', 'tmPronOff'])

# ---------------------------------------------------------------- the last words
re_cut(r"var AIV=\{female:\['Sulafat'[^\n]*\n")   # the names of Google's AI voices
rep("'tốc độ: AI ('+(VIA_N[via2]||via2)+') sửa lại câu sau '", "'tốc độ: bộ dịch sửa lại câu sau '")
rep("'AI dịch thiếu ý hơn bản đang hiện, giữ bản đầy đủ'", "'bản dịch mới thiếu ý hơn bản đang hiện, giữ bản đầy đủ'")
rep("'AI sửa lại câu vừa hiện ('+via2+'): '", "'sửa lại câu vừa hiện: '")
# two answers of the sign-in named a button that this app calls something else
rep('hoặc bấm "Dán địa chỉ đăng nhập".', 'hoặc bấm "Mở bằng Safari".')
rep('Bấm lại "Dán địa chỉ đăng nhập".', 'Bấm "Mở bằng Safari" rồi dán lại.')
