# Bản 1 cho App Store (29/12/2026). Run by ios/store_page.py (same names: t, rep, cut_js, cut_el, fold, drop_fn, ...), just
# before the styles are cleaned and the dead branches are removed.
#
# The shop's decisions of 28 and 29/12/2026: the first App Store release translates subtitles and nothing else. These parts
# are CUT from the iPhone page (never hidden, guideline 2.5.19), and the check at the end of store_page.py stops the build
# if any of them comes back:
#   A. Hồ sơ game thủ, bạn bè, chat, điểm danh, Hóng Xu, bảng xếp hạng
#   B. OpenRouter, DeepL, Google's unofficial free translator, the AI on the computer. In their place: Apple's own translator
#      on the iPhone (ios/HongSub/AppleTranslate.swift). Gemini and Groq (the person's own key) stay, as an option
#   C. playing away from home (PSN connection); the core is built without it too (HSRP_REMOTE=OFF, ios/build-rp.sh)
# To follow a newer phone page: run ios/store_page.py; every cut below stops with a message when its text has moved.


def cut_range(start, end, put=''):
    """like cut_js, but `end` only has to follow `start` (it may be in the page more than once)"""
    global t
    if t.count(start) != 1:
        die('ban1: expected 1 of %r, found %d' % (start[:90], t.count(start)))
    a = t.index(start); b = t.find(end, a + len(start))
    if b < 0:
        die('ban1: end %r not found after %r' % (end[:90], start[:60]))
    t = t[:a] + put + t[b:]


def set_fn(name, code):
    """write another body for the function `name` (declared once in a script)"""
    global t
    bl = _blank()
    ms = list(re.finditer(r'(?<![\w$.])(?:async\s+)?function\s+' + re.escape(name) + r'\s*\(', bl))
    if len(ms) != 1:
        die('ban1: expected 1 declaration of function %s, found %d' % (name, len(ms)))
    a = ms[0].start(); b = _close(bl, bl.index('{', _close(bl, ms[0].end() - 1)))
    t = t[:a] + code + t[b:]


# ---------------------------------------------------------------- A. hồ sơ, bạn bè, chat
cut_range("/* ---------- Hồ sơ game thủ: tên, ảnh đại diện, danh hiệu, điểm danh, Hóng Xu, báo câu dịch sai", "</script>")
for el in ('p-ban', 'p-hoso', 'dkBanNav', 'dkMeChip', 'hsBadBtn'):
    cut_el(el)
rep(",\n  me:{dev:function(){ return devId(); },plat:function(){ return pingPlat(); }}};", "};")

# ---------------------------------------------------------------- B. máy dịch: chỉ còn bộ dịch của Apple, Gemini, Groq
cut_range("/* ---------- OpenRouter: one key, many larger models", "var SHAPE_SUB=")
cut_range("/* ---------- free machine translation when every AI key is out: DeepL (own key, best), then Google ----------",
          "/* how many lines each key translated today */", """/* ---------- the iPhone's own translator (Apple's Translation framework, iOS 18), through the app (AppleTranslate.swift) ----------
   Runs on the phone: the text does not leave it. The language files are downloaded once by iOS (it asks the person). */
S.mtVia='apple'; S.gtxOut=0; S.gtxRest=0;
var ATR={st:'',at:0};   /* installed | supported (files not downloaded) | unsupported | old (before iOS 18) */
function appleAsk(o){
  if(!(DPS&&DPS.raw&&DPS.raw.call)) return Promise.reject(new Error('bộ dịch của iPhone chưa sẵn sàng'));
  var ask=DPS.raw.call('trans:'+JSON.stringify(o));
  if(o.op!=='prepare') ask=Promise.race([ask,new Promise(function(_,no){ setTimeout(function(){ no(new Error('bộ dịch của iPhone chậm')); },8000); })]);   /* the download waits for the person */
  return ask.then(function(r){ if(r&&r.st) ATR.st=r.st; if(!r||!r.ok) throw new Error((r&&r.err)||'bộ dịch của iPhone không trả lời'); return r; });
}
function appleState(){ return appleAsk({op:'state',from:LG()}).then(function(r){ return r.st; },function(){ return ATR.st||'old'; }); }
function appleGet(){ return appleAsk({op:'prepare',from:LG()}); }
async function gtx(text){ var v=await gtxMany([text]); if(!v[0]) throw new Error('Bộ dịch của iPhone không trả lời'); return v[0]; }
async function gtxMany(texts){
  var out=texts.map(function(){ return ''; }), ix=[], q=[];
  texts.forEach(function(x,i){ var s=String(x||'').replace(/\\s*\\n\\s*/g,' ').trim(); if(s){ ix.push(i); q.push(s); } });
  if(!q.length) return out;
  var r=await appleAsk({op:'text',from:LG(),t:q});
  (r.t||[]).forEach(function(v,k){ if(k<ix.length) out[ix[k]]=String(v||'').trim(); });
  return out;
}
""")

# the settings: only the person's own Gemini / Groq key, and it is optional
for el in ('dkAiAdv', 'hsKeyNeed', 'hsGroqNeed'):
    cut_el(el)
cut_stmt("if($('hsDeepl')){")
fold('orKeys', '[]', 8)
fold('orReady', 'false', 4)
fold('localOk', 'false', 2)
fold('orShort', "''", 1)
rep("  if(orReady()) ps.push(orAsk(prompt,SHAPE_SUB));\n", '') if "  if(orReady()) ps.push(orAsk(prompt,SHAPE_SUB));\n" in t else rep("  if(false) ps.push(orAsk(prompt,SHAPE_SUB));\n", '')
rep("  if([].length) orList(false).then(function(){},function(){});\n", '')
rep("k==='o'?orAsk(prompt,shape):k==='l'?localAsk(text):", '')
cut_range("/* ---------- AI dịch trên máy (Windows/Mac app): llama.cpp", "function preferMode(){")
rep("hasO=false, hasL=!!text&&shape===SHAPE_SUB&&false;", "hasO=false, hasL=false;")
rep("(S.mtVia==='deepl'?'DeepL':'Google dịch')", "'Bộ dịch của iPhone'")
rep("""  if(!b64&&false){
    try{ var o=await orAsk(prompt,shape); S.via='smart'; return o; }
    catch(e){ err=err&&err.cool&&!e.cool?e:(err||e); }
  }
""", '')
rep("""  var o=$('hsOr')?$('hsOr').value.split(/[\\s,]+/).filter(function(x){return x.length>20;}).length:0;
  var lo=!!(LM.st&&LM.st.ready&&LM.st.on);
""", '')
rep("o?'AI thông minh':lo?'AI trên máy':(S.allowFree?'máy dịch miễn phí':'chưa có mã'))+(o&&(k||q)?' + AI thông minh':'')+(lo&&(k||q||o)?' + AI trên máy':'')", "'bộ dịch của iPhone')")
rep("$('dkKeyBadge').hidden=!!(k||q||o);", "$('dkKeyBadge').hidden=true;")
cut_range("/* ---------- AI dịch trên máy: llama.cpp + a small Qwen model", "/* ---------- cloning a voice:")


def sub_js(pat, put, least=1):
    """regular-expression replacement inside the scripts only (comments and texts are left alone)"""
    global t
    bl = _blank(); ms = list(re.finditer('(?:' + pat + r')(?!\s*=(?!=))', bl))   # never where it is given a value
    if len(ms) < least:
        die('ban1: expected at least %d of /%s/, found %d' % (least, pat, len(ms)))
    for m in reversed(ms):
        t = t[:m.start()] + put + t[m.end():]


# ---------------------------------------------------------------- C. chơi khi không ở nhà
cut_range("  /* \"Chơi khi không ở nhà\" on the play screen", "  if(IOS) document.documentElement.classList.add('hs-phone','hs-ios');")
cut_range("/* ---------- 12/2026: playing away from home (Windows app) ----------", "/* \"Kết nối\" on one machine of the list:")
rep("  psRemoteUi();\n", '')
cut_el('hsPsRemote')
cut_range("  function psnTok(){", "  var brw=null;")
cut_range("    /* playing away from home (12/2026): the consoles on the PSN account", "    connect:function(id,o){")
cut_range("      if(o&&o.remote){", "      var h=cfg.hosts[id]; if(!h) return Promise.resolve({ok:false,err:'not registered'});\n      var res=")
rep("      if(r.refresh) cfg.psn={refresh:r.refresh,token:r.token||'',exp:+r.exp||0};   /* playing away from home (12/2026) */\n", "      delete cfg.psn; delete cfg.remote;\n")
rep("remoteOk:!!(cfg.psn&&cfg.psn.refresh),remote:cfg.remote||[],", '')
drop_fn('psRemoteFail')
rep("    if(PS.host&&PS.host.remote&&!PS.frames&&/^psn\\b/i.test(t)){ psRemoteFail(ev.str||'',t); return; }\n", '')
cut_range("  /* away from home the picture goes through the home's upload speed", "  if(!h.remote&&psWeakNow()")
rep("    if(r&&r.err==='login'){ psMsg('err','Cần đăng nhập PSN lại để chơi khi không ở nhà: bấm Đăng nhập PSN ở bước 1.'); return; }\n", '')
rep("    if(tries<2&&h.remote){ await sleepMs(2000); continue; }\n", '')
rep(",remote:h.remote||''}", '}', 2)   # 31/12/2026: also in the note of the session kept while the page is renewed (psNote)
sub_js(r"(?<![\w$.])(?:PS\.host&&)?(?:PS\.host|h)\.remote(?![\w$(])", 'false', 3)
# the page that opens anew after a long game (31/12/2026, from the customers' app): no controller through the phone and no made voice here
rep("  if(VP.on||n-PSB.pad<300000) return 'đang bấm tay cầm qua điện thoại';\n", '')
rep("  if((PS.padOn||0)!==PSB.padN){ PSB.padN=PS.padOn||0; PSB.pad=n; }\n", '')
rep("||(gAud&&!gAud.paused)||('speechSynthesis' in window&&speechSynthesis.speaking)) return 'đang đọc';", "||('speechSynthesis' in window&&speechSynthesis.speaking)) return 'đang đọc';")

# ---------------------------------------------------------------- D. giọng đọc: chỉ giọng có sẵn của iPhone (và giọng của TV)
cut_el('dkAiCard')
cut_range("/* ---------- Azure voice: key and region pasted here", "/* --- who says each line: the main character")
fold('engineUi', 'void 0', 3)
cut_range("/* \"Bộ đọc\": one tap picks the reading engine", "\n", '')
cut_range("/* ---------- kho lồng tiếng chung (9/12/2026", "/* 28/12/2026: \"Đọc ở: TV\" with a TV that cannot read", """/* the sound comes back (the app is on screen again, the call is over: MainViewController calls this) */
function soundBack(){
  try{ if(typeof PS!=='undefined'&&PS.actx&&PS.actx.state!=='running'&&PS.actx.state!=='closed'){ var r=PS.actx.resume(); if(r&&r.catch) r.catch(function(){}); } }catch(e){}
  try{ if('speechSynthesis' in window&&speechSynthesis.paused) speechSynthesis.resume(); }catch(e){}
}
window.hsSoundBack=soundBack;
document.addEventListener('visibilitychange',function(){ if(!document.hidden) soundBack(); });
""")
cut_range("/* speak() hands a line here first: true when the store's voice will read it", "function speak(t,res){")
fold('vkTvUrls', 'undefined', 1)
fold('tvClipOn', 'false', 4)
fold('voAhead', 'void 0', 1)
fold('voWarm', 'void 0', 1)
fold('tvVoiceUi', 'void 0', 1)
rep("  if(typeof vkStop==='function') vkStop();\n", '')
rep("ggStop(); }\n}\n/* the Google voice on the web page", "}\n}\n/* the Google voice on the web page")
rep("||(typeof vkPlaying==='function'&&vkPlaying())", '') if "||(typeof vkPlaying==='function'&&vkPlaying())" in t else None
cut_range("  /* kho lồng tiếng: the line's voice is already made", "  if(where==='tv'&&!clipTv) return;")
cut_range("  if(where==='tv'&&!clipTv) return;", "\n}\n", "  if(where==='tv') return;            /* the TV reads it with its own voice (said in the subtitle message) */\n  devSpeak(t,mode,g,who,null,true,src);")
rep("  var t0vk=t;                                   /* the line as shown: the kho lồng tiếng finds its voice by these words */\n", '')
cut_range("/* the Google voice on the web page: honggame.store passes it on", "/* catching up (25/11/2026)")
fold('voFix', 'void 0', 1)
cut_range("function ggWeb(t,rate,queue){", "/* voices on this device, picked by gender")
rep("+'<option value=\"gg:vi\">Google (nữ, online)</option>'", '')
rep("  var v0=mode==='gg:vi'?null:webVoice(mode,g);", "  var v0=webVoice(mode,g);")
cut_range("  if(mode==='gg:vi'||!v0||!('speechSynthesis' in window)){", "  /* every line is read in full: a new one waits", """  if(!v0||!('speechSynthesis' in window)){ if(!S.noViV||Date.now()-S.noViV>600000){ S.noViV=Date.now(); status('warn','iPhone chưa có giọng đọc tiếng Việt. Mở Cài đặt › Trợ năng › Nội dung đọc › Giọng nói › Tiếng Việt để tải.'); } return; }
""")
sub_js(r"(?<![\w$.])AIV\.ready(?![\w$])", 'false', 4)
cut_range("/* ---------- AI voices ---------- */", "/* ---------- left rail summary ---------- */")

# ---------------------------------------------------------------- E. micro, camera, chia sẻ màn hình, lời nhân vật nói
cut_el('p-loinoi')
for el in ('hsCam', 'hsCamQW'):
    cut_el(el)
cut_range("$('hsCam').addEventListener('click',", "\n")
cut_range("/* capture card or camera (PS5 -> capture card -> USB;", "/* 8/12/2026 (Nhi, iPhone 1117/1118:")
cut_range("function camAudioPlay(st){", "$('hsPick')" if False else "/* ---------- demo scene")
rep("  try{ if($('hsCamQW')) $('hsCamQW').hidden=true; }catch(e){}\n", '') if "  try{ if($('hsCamQW')) $('hsCamQW').hidden=true; }catch(e){}\n" in t else rep(" try{ if($('hsCamQW')) $('hsCamQW').hidden=true; }catch(e){}", '')
cut_range("async function voStop(){", "/* ---------- who is talking: the pitch of the voice")
sub_js(r"(?<![\w$.])VO\.node(?![\w$])", 'false', 3)
sub_js(r"(?<![\w$.])S\.cam(?![\w$])(?!\s*=(?!=))", 'false', 5)
cut_range("    'Lồng tiếng có sẵn: '+(typeof vkOn==='function'", "    'Nhật ký TV'+")
cut_range("/* settings: the look of spoken lines */", "/* the Windows/Mac app is closing:")
rep(" pickCam:function(){save('cam',''); return pickCam();},", '')
rep("    if($('hsCam')) $('hsCam').style.display='none';   /* no camera pointed at the TV (not workable) */\n", '')
rep("    if($('hsPick')) $('hsPick').style.display='none';\n", '')

# ---------------------------------------------------------------- F. phần của web, Windows, Mac: nguồn hình khác, phím tắt, cài TV từ máy tính, ảnh bìa
def cut_class(cls):
    """every element of the markup with this class"""
    global t
    n = 0
    while True:
        mask = markup_mask(t)
        m = re.search(r'<([A-Za-z][A-Za-z0-9]*)\b[^>]*\bclass="[^"]*(?<![\w-])' + re.escape(cls) + r'(?![\w-])[^"]*"[^>]*>', mask)
        if not m:
            return n
        # the PS button, the "Kết nối PS và TV" words and "find the TV / type its IP" are for the phones too: only the mark goes
        if re.search(r'id="hsPsGo"|id="dkSrcPs"|data-src="dkSrcPs"|kn-lan', m.group(0)) or t[m.end():m.end() + 10] == 'Kết nối PS':
            t = t[:m.start()] + re.sub(r'\s*(?<![\w-])' + re.escape(cls) + r'(?![\w-])', '', m.group(0)) + t[m.end():]
            continue
        tag, a = m.group(1), m.start(); depth, b = 0, -1
        for x in re.finditer(r'<(/?)%s\b[^>]*>' % tag, mask[a:], re.I):
            depth += -1 if x.group(1) else 1
            if depth == 0:
                b = a + x.end(); break
        if b < 0 or b - a > 30000:
            die('ban1: element of class %s not closed or too large: %r' % (cls, m.group(0)[:90]))
        t = t[:a] + t[b:]; n += 1


cut_class('hs-web')
cut_class('dk-only')
for el in ('hsPick', 'dkSrcSony', 'dkSrcCam', 'dkSrcWin', 'hsSrcModal', 'p-phim', 'knHelp', 'knTvBackup', 'dkLg', 'dkLgMsg', 'dkLgDone', 'dkLgAutoRow', 'dkLgWayRow',
           'dkTz', 'dkTzMsg', 'dkTzDone', 'knTzHelp', 'knAndThu', 'hsPsFw'):
    if 'id="%s"' % el in markup_mask(t):   # some went with the parts cut just above
        cut_el(el)
t = re.sub(r'\s*<button type="button" data-p="(?:phim|loinoi|hoso)"[^>]*>.*?</button>', '', t)
t = re.sub(r'<button type="button"[^>]*data-src="dkSrc(?:Sony|Cam|Win)"[^>]*>.*?</button>', '', t)
cut_range("/* ---------- capture source ---------- */", "function setStream(st,demo){", """/* the picture comes from the person's own PS5 / PS4 at home, nothing else */
async function pick(){ if(window.hsGo) hsGo('ketnoi'); return false; }
""")
cut_range("$('hsPick').addEventListener('click',", "\n")
cut_range("$('dkSrcCam').addEventListener('click',", "/* ---------- translation ---------- */")
rep("$('dkMove').addEventListener('click',function(){ D.overlay('move'); });\n", '')
rep("$('dkReset').addEventListener('click',function(){ D.overlayReset().then(function(){ D.overlaySize(ST.width); }); });\n", '')
cut_range("D.onOverlay(function(st){ $('dkOvl').checked=!st.hidden;", "\n")
rep("$('dkOvl').addEventListener('change',function(){ D.overlay('toggle'); });\n", '')
rep(" mirror('dkQOvl','dkOvl');", '')
rep("phuDeNoi:!!($('dkOvl')&&$('dkOvl').checked),", '')
rep("  if(p==='phim') keysLoad();\n", '')
rep(" else if(x==='fw') b.onclick=function(){ psFwFix(); };", '')
rep("  $('hsPsFw').onclick=function(){ psFwFix(); };\n", '')
cut_range("/* ---------- shortcuts ---------- */", "/* ---------- left rail summary ---------- */")
cut_range("/* ---------- TV LG: Hóng Sub installs its app on the TV (Developer Mode), so", "/* ---------- how to put the TV app on each kind of TV ---------- */")
cut_range("/* ---------- Mac ---------- */", "</script>")
cut_range("/* ---------- floating window (Document Picture-in-Picture) ---------- */", "/* ---------- settings ---------- */")
cut_range("async function psFwCheck(auto){", "/* --- picture --- */")
fold('psFwCheck', 'void 0', 1)
fold('pipRender', 'void 0', 5)
# the covers from PlayStation Store
cut_range("var GF_IMG=", "var GF_ARTK=null;", "var GF_ART=[];\n")
cut_range("var GF_ARTK=null;", "function psBase(n){", "function gfArt(){ return ''; }\n")
cut_range("function psArtLoad(){", "/* a picture shows only once it has loaded;")

# ---------------------------------------------------------------- G. lời chữ còn nhắc tới các phần đã gỡ
def re_cut(pat, put='', n=1):
    global t
    t, k = re.subn(pat, lambda m: put, t, flags=re.S)
    if k != n:
        die('ban1: expected %d of /%s/, found %d' % (n, pat[:80], k))


cut_range("    if(S.allowFree){ var u='https://translate.googleapis.com/", "\n")
cut_range("  if(S.allowFree&&!D) fetch('https://translate.googleapis.com/", "\n")
re_cut(r'<details class="dk-card pg-adv">\s*<summary><span><b>Nâng cao</b><small>Giọng Azure.*?</details>')
re_cut(r'<label class="hs-sw dk-sw">Lồng tiếng có sẵn.*?</label>')
re_cut(r'<p class="hs-note"[^>]*id="hsVoiceKhoNote"[^>]*>.*?</p>')
re_cut(r'<p class="hs-note"[^>]*>Các bộ đọc có trong danh sách:.*?</p>', '<p class="hs-note">Giọng tiếng Việt có sẵn của iPhone, đọc không cần mạng. Thêm giọng: Cài đặt › Trợ năng › Nội dung đọc › Giọng nói › Tiếng Việt.</p>')
cut_el('hsTvVoiceRow')
cut_el('hsEngine')
rep("giọng AI khác nhau nếu đã tải bộ giọng AI, và cao độ khác nhau", "cao độ khác nhau")
rep(" Nên đăng nhập PSN bằng tài khoản phụ.", '')
rep(" Dùng tài khoản đang có trên máy PS, nên là <b>tài khoản phụ</b>.", " Dùng tài khoản đang có trên máy PS.")
rep("Hết mã thì dùng máy dịch miễn phí (DeepL nếu có mã, Google)", "Hết mã thì dùng bộ dịch có sẵn của iPhone")
re_cut(r'<p class="hs-note">Máy dịch của Google: không cần mã.*?</p>')
rep(", và chép lời nhân vật nói nhanh, chuẩn nhất.", '.')
re_cut(r'<label class="hs-sw" hidden>Dịch lời nhân vật nói \(không cần phụ đề\).*?</label>')
rep(" mirror('dkQTalk','hsTalk');", '')
re_cut(r'<div class="dk-set"><label class="lab" for="hsPrefer">.*?</div>')
rep("+(S.via==='groq'?' bằng Groq':S.via==='smart'?' bằng AI thông minh':S.via==='local'?' bằng AI trên máy':'')", "+(S.via==='groq'?' bằng Groq':'')")
rep(",smart:'AI thông minh',local:'AI trên máy',", ',')
rep(":S.via==='local'?'AI trên máy':S.via==='smart'?'':", ':')
cut_range("  [].forEach(function(k,i){ var c=S.or.cool[k]", "\n")
rep(",hoso:'Hồ sơ game thủ',ban:'Bạn bè và tin nhắn'", '')
rep(",loinoi:'Cài đặt › Lời nhân vật nói'", '')
rep(",phim:'Cài đặt › Phím tắt'", '')
rep("Không cần Tizen Studio: Hóng Sub tự xin", "Hóng Sub tự xin")
for a in ('đang dùng máy dịch miễn phí', 'Đang dùng máy dịch miễn phí', 'chuyển sang máy dịch miễn phí', 'bằng máy dịch miễn phí', "'máy dịch miễn phí'", 'Câu do máy dịch miễn phí'):
    b = a.replace('máy dịch miễn phí', 'bộ dịch của iPhone')
    rep(a, b, t.count(a))
rep("else { var pk=$('hsPick'); if(pk) pk.click(); }", "else go('ketnoi');")
cut_range("if($('hsTvVoice')) $('hsTvVoice').addEventListener('change',", "\n")
set_fn('preferMode', "function preferMode(){ return 'fast'; }")   # the shop: the fastest, nothing to choose
cut_class('mp-ios')   # "the iPhone cannot put the app on a TV LG yet": it can (LGJ in the page), these words were never shown
rep("  if(!andr){ [].forEach.call(document.querySelectorAll('#mpLgBox .mp-ios')", "  if(false){ [].forEach.call(document.querySelectorAll('#mpLgBox .mp-ios')")
re_cut(r'<div class="lab"[^>]*>Bộ đọc</div>')

# ================================================================ việc 2 (29/12/2026): the person decides what leaves the iPhone
# ios/ui/gate.js stands before every request (first script of the page); the places below ask it early, so nothing is
# tried, waited for or announced when the answer is no.
_ui = ROOT / 'ios' / 'ui'
_h = t.index('<title>')
if '<script' in t[:_h] or '<link' in t[:_h]:
    die('ban1: something runs before <title>')
t = t[:_h] + '<script>\n' + (_ui / 'gate.js').read_text(encoding='utf-8') + '</script>\n' + t[_h:]
_e = t.rindex('</script>') + 9
t = t[:_e] + '<script>\n' + (_ui / 'ban1_ui.js').read_text(encoding='utf-8') + '</script>\n' + t[_e:]
rep("function callNat(cmd){ return new Promise(function(r){", "function callNat(cmd){ if(cmd.indexOf('http:')===0){ var hq={}; try{ hq=JSON.parse(cmd.slice(5)); }catch(e){} if(!window.hsGate.may(hq.url,hq.method,hq.body)) return Promise.resolve({ok:false,err:'Đang để Không gửi'}); }\n    return new Promise(function(r){")
# Google and Groq: only with their own switch on, and only text
rep("function keys(){ return gKeys(); }", "function keys(){ return window.hsGate.ai()?gKeys():[]; }")
rep("function groqKeys(){return $('hsGroq').value", "function groqKeys(){ return window.hsGate.ai()?groqAll():[]; }\nfunction groqAll(){return $('hsGroq').value")
rep("akWire('hsGroqList','hsGroq',groqKeys);", "akWire('hsGroqList','hsGroq',groqAll);")
rep("save('groq',groqKeys())", "save('groq',groqAll())")
rep("  var err=null;\n  if(keys().length){\n    try{ var r=await gemini(prompt,b64,schema);", "  var err=null;\n  if(keys().length&&!b64){\n    try{ var r=await gemini(prompt,null,schema);")
# Hóng Sub's servers
def first_line(fn, line):
    """put a line at the start of the function's body"""
    global t
    bl = _blank(); ms = list(re.finditer(r'(?<![\w$.])function\s+' + re.escape(fn) + r'\s*\(', bl))
    if len(ms) != 1:
        die('ban1: expected 1 declaration of function %s, found %d' % (fn, len(ms)))
    a = bl.index('{', _close(bl, ms[0].end() - 1)) + 1
    t = t[:a] + ' ' + line + t[a:]


for fn, ans in (('usePing', ''), ('autoReport', ' false'), ('tmAsk', ' Promise.resolve(false)'), ('tmMiss', ''), ('khoWait', ' 0'), ('khoWarm', ''),
                ('tmAskOther', ' Promise.resolve(null)'), ('goiKey', ' Promise.resolve(null)'), ('seeSend2', ''),
                ('tvRelayNow', " Promise.reject(new Error('đang để Không gửi: TV chỉ nối được khi chung Wi-Fi nhà'))")):
    first_line(fn, 'if(!window.hsGate.srv()%s) return%s;' % ('||S.demo' if fn in ('tmAsk', 'tmMiss', 'khoWait', 'khoWarm', 'tmAskOther', 'seeSend2') else '', ans))
first_line('nrSync', "if(!window.hsGate.srv()) return;")
# the picture in a report goes only when the person ticks it
rep('<button class="hs-btn" id="hsReport" type="button">Gửi lỗi cho shop</button>', '<label class="hs-sw dk-sw" style="width:100%">Kèm một ảnh nhỏ hình game lúc này <input type="checkbox" id="hsShotOk"></label><button class="hs-btn" id="hsReport" type="button">Gửi lỗi cho shop</button>')
rep("shot=REPORT_SHOT?reportShot():''", "shot=REPORT_SHOT&&$('hsShotOk')&&$('hsShotOk').checked?reportShot():''")
cut_range("if(REPORT_SHOT){ try{ var rn=$('hsReport')", "\n")
# read aloud on the iPhone with its own voice, on the TV with the TV's own, or both (29/12/2026, shop: "loa k có chọn đọc ở
# đâu"). A TV LG / Samsung without a Vietnamese voice fetches Google's: said in the app, and off with "Không gửi"
set_fn('speakWhere', "function speakWhere(){ var v=load('speakWhere','pc'); if(v==='pc'||!(tvIp()||tvCode().length>=4)) return 'pc'; if(S.tvType!=='android'&&!window.hsGate.srv()) return 'pc'; return v==='tv'||v==='both'?v:'pc'; }")
fold('tvVoiceSel', "'tv'", 2)
cut_range("if($('hsSpeakWhere')) $('hsSpeakWhere').addEventListener('change',", "\n")
re_cut(r'<label class="lab" for="hsSpeakWhere">.*?</select>\s*<p class="hs-note">Khi đã nối TV: chọn đọc.*?</p>')
re_cut(r'<div class="dk-set"><label class="lab" for="hsTvRead">.*?</select></div>')
re_cut(r"'<h3>Đọc ở</h3><div class=\"sm-row\">'\+opt\('pc','Điện thoại'\)\+opt\('tv','TV'\)\+opt\('both','Cả điện thoại và TV'\)\+'</div>'\+\n", "'<div class=\"sm-row\">'+opt('pc','Bật đọc')+'</div>';\n")
re_cut(r"      \(tv\?'':'<p class=\"hs-note\" style=\"margin:8px 10px 6px\">Chưa nối TV:.*?</p>'\);\n")
# Apple's translator for the page of the language files
rep("function appleGet(){", "window.hsAppleTr={state:function(){ return appleState(); },get:function(){ return appleGet(); }};\nfunction appleGet(){")
re_cut(r'<p class="hs-note">Hóng Sub tạo file ghi lại hoạt động gần nhất.*?</p>', '<p class="hs-note">Gửi cho shop đời máy, phiên bản và hoạt động gần nhất của app. Mã Gemini, Groq được che. Chỉ gửi khi bạn bấm.</p>')

# ================================================================ việc 3 (29/12/2026): the approved new look
# ios/ui/app.js draws every screen; the functions of the engine it needs are handed out here, by name
rep("steps();\n})();\n</script>", """window.hsN={ids:function(){ return devId(); },report:function(head,text){ return fetch(REPAPI,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'user',ver:reportVer().slice(0,60),head:head.slice(0,200),text:text.slice(0,4000)})}).then(function(r){ return r.ok; }).catch(function(){ return false; }); },where:function(v){ if(v){ save('speakWhere',v); if(v==='tv') stopSpeak(); if(tvIp()||tvCode().length>=4) tvSend({kind:'ctl',vi:''}).catch(function(){}); } return speakWhere(); },tvVol:function(v){ if(v) save('tvVol',v); return tvVol(); },tvHear:function(){ tvSend({vi:'Hóng Sub đọc phụ đề trên TV.',who:'Hóng Sub',speak:true}).catch(function(){}); },PS:PS,dps:function(){ return DPS; },autoRun:function(){ return psAutoRun(); },running:function(){ return PSST.running; },find:function(ip){ return psFind(ip); },login:function(){ return psLogin(); },logout:function(){ return DPS.logout().then(psRefresh); },
  refresh:function(){ return psRefresh(); },pairFail:function(h,r){ psPairFail(h,r); },tvIp:function(){ return tvIp(); },tvCode:function(){ return tvCode(); },tvUse:function(ip){ tvUse(ip); },tvOn:function(){ return S.tvOk===true||Date.now()-Math.max(S.tvSeen||0,S.tvLanSeen||0)<60000; },tvBye:function(){ zTvClearAll(); tvSend({vi:''}).catch(function(){}); },
  mute:function(on){ gameMuteSet(!!on); },safe:function(){ var e=document.createElement('i'), z; e.style.cssText='position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'; document.body.appendChild(e); z=getComputedStyle(e); z={t:parseFloat(z.paddingTop)||0,r:parseFloat(z.paddingRight)||0,b:parseFloat(z.paddingBottom)||0,l:parseFloat(z.paddingLeft)||0}; e.remove(); return z; },
  showRegion:function(){ if(S.stream) showRegion(); },zSave:zSave,zPush:function(){ zPush(); },zDelete:function(z){ zDelete(z); },zAdd:function(){ var n=S.zones.length; if(n>=ZMAX||!S.stream) return null; var used=S.zones.map(function(z){ return z.kind; }), kind=['quest','map','item','menu'].filter(function(k){ return used.indexOf(k)<0; })[0]||'other';
    var z={id:'z'+Date.now().toString(36),name:'',kind:kind,x:.06+(n%4)*.05,y:.08+(n%4)*.09,w:.34,h:.16,on:true,mode:'auto',size:'m',show:'float',hold:0,tv:true}; S.zones.push(z); zSave(); zShow(); zPush(); return z; },
  noStream:function(){ if(S.demo) S.demo=null; if(S.stream){ S.stream=null; video.srcObject=null; reg.hidden=true; $('hsEmpty').hidden=false; steps(); } },
  games:function(){ return gfList(); },colors:function(e){ return gfColors(e); },pick:function(n){ tmPickGame(n); },subStyle:function(){ return subStyleNow(); },styleSet:function(k){ subStyleSet(k); subStyleUi(); },
  gKeys:function(){ return gKeys(); },qKeys:function(){ return groqAll(); },sample:function(){ sample(); },cast:function(){ return S.cast[castKey()]||{}; },sex:function(k,g){ var c=S.cast[castKey()]; if(!c||!c[k]) return; c[k].g=g; c[k].auto=false; c[k].av=''; castVoice(c,k); save('cast',S.cast); stopSpeak(); devSpeak('Xin chào, tôi là '+c[k].n+'.','auto',g,c[k].n); }};
steps();
})();
</script>""")
rep("u.pitch=pitch||1; u.voice=v;", "u.pitch=pitch||1; u.volume=Math.max(.1,Math.min(1,(+load('voVol',100)||100)/100)); u.voice=v;", 1)
rep(" if(S.stream) setTimeout(fbMaybe,500);", "")
_e = t.rindex('</script>') + 9
t = t[:_e] + '<style>\n' + (_ui / 'app.css').read_text(encoding='utf-8') + '</style>\n<script>\n' + (_ui / 'art.js').read_text(encoding='utf-8') + (_ui / 'app.js').read_text(encoding='utf-8') + '</script>\n' + t[_e:]
# the fonts are in the app (ios/fonts, all under the SIL Open Font License or Apache 2.0): nothing is asked from Google Fonts
re_cut(r'<link rel="stylesheet" href="https://fonts\.googleapis\.com[^>]*>', '<link rel="stylesheet" href="fonts/bevn.css">')
set_fn('fontUrl', "function fontUrl(k){ var f=FONTS[k]; return f&&f.g?'fonts/'+k+'.css':''; }")
_fo = ROOT / 'ios' / 'web' / 'fonts'
_fo.mkdir(parents=True, exist_ok=True)
for _f in sorted((ROOT / 'ios' / 'fonts').iterdir()):
    (_fo / _f.name).write_bytes(_f.read_bytes())

# 29/12/2026 (shop: "gỡ 2 tính năng này"): no controller on the screen, and the console is not turned on by itself when the
# app (or the TV app) opens. It is still woken when the person presses Chơi. Cut out, not hidden
cut_range('/* ---------- 12/2026: on-screen controller ("tay cầm ảo") ----------', "function psPadStart(){")
cut_el('hsPsVpad')
cut_range("  if($('hsPsVpad')) $('hsPsVpad').addEventListener('click',", "  if($('hsPsMute')) $('hsPsMute').addEventListener('click',")
rep(",'hsPsVpad']", ']', 2)
re_cut(r" if\([^;{}]*\$\('hsPsVpad'\)\) \$\('hsPsVpad'\)\.classList\.add\('hs-off'\);")
rep(" vpAuto();", '')
rep(" vpShow(false,true);", '')
rep("  var v=VP.on&&VP.st; if(v){ b|=v.b; if(v.l2) l2=255; if(v.r2) r2=255; if(v.lx||v.ly){ lx=v.lx; ly=v.ly; } if(v.rx||v.ry){ rx=v.rx; ry=v.ry; } }\n", '')
rep("tayCamAo:{bat:!!VP.on,cham:VP.taps||0,gui:", "nutGui:{gui:")
re_cut(r"if\(typeof VP!=='undefined'&&VP\.on\) return; ")
re_cut(r'(?m)^#hsVpad\{.*?(?=#hsPsMute\.on\{)')
re_cut(r'<label[^<>]*>[^<]*<input[^<>]*id="hsPsAutoWake"[^<>]*>[^<]*</label>')
re_cut(r"\$\('hsPsAutoWake'\)\.checked=load\('psWake',true\);[^\n]*?save\('psAuto',this\.checked\); \}\);")
re_cut(r"  if\(!\$\('hsPsAutoWake'\)\|\|\$\('hsPsAutoWake'\)\.checked\)\{\n.*?\n.*?\n  \}\n")
t = re.sub(r'(?:html\.hs-mps )?#hsPsVpad[^{},]*\{[^}]*\}', '', t)
rep("máy thiếu bộ nhớ, đang tự nối lại máy PS...'", "máy thiếu bộ nhớ. Bấm Chơi để nối lại máy.'")
# 30/12/2026: the line's own row (tlLater) compares two texts with a helper of the AI voices, which are cut out here
rep("function tlLater(j,res,p){", "function tlTxt(t){ return String(t||'').normalize('NFC').replace(/\\s+/g,' ').trim(); }\nfunction tlLater(j,res,p){")
rep("v0=vkNorm(res.vi);", "v0=tlTxt(res.vi);")
rep("if(vkNorm(e.vi)!==v0)", "if(tlTxt(e.vi)!==v0)")
# 29/12/2026 21:54 (shop: "gỡ luôn"): the app sends the console no button at all, not from a controller paired with the
# iPhone either, and never wakes it: the player turns the console on and plays with the console's own controller.
# The commands are out of the core as well (HSRP_VIEW_ONLY, rp/mobile/hsrp.c)
cut_range("/* --- controller --- */\nvar PAD_BTN=", "function psPadStart(){")
drop_fn('psPadStart'); drop_fn('psPadStop')
rep("  psPadStart();\n", '')
rep(" psPadStop();", '')
rep("  document.addEventListener('keydown',function(e){psKey(e,true);},true);\n", '')
rep("  document.addEventListener('keyup',function(e){psKey(e,false);},true);\n", '')
cut_range("    wake:function(id){\n", "    connect:function(id,o){")
rep("    input:function(line){ PS.padN=(PS.padN||0)+1; if(!(ws&&ws.readyState===1)) PS.padDrop=(PS.padDrop||0)+1; else if(line!=='c 0 0 0 0 0 0 0') PS.padOn=(PS.padOn||0)+1; send(line); },", "    input:function(line){ send(line); },")
rep("stop:function(sleep){ send(sleep?'s':'q'); }", "stop:function(){ send('q'); }")
cut_range("    var st0=h.state;   /* standby: the PS5 answers", "  }\n  var q=opt?[opt.res", """    var l0=await DPS.discover(h.addr), x0=(l0||[]).filter(function(y){ return y.id===h.id; })[0];
    if(x0&&x0.state==='ready') h=x0;
    else { var nm=h.name||'Máy', wt=(x0?x0.state:h.state)==='standby'?nm+' đang nghỉ. Bấm nút PS trên tay cầm để bật máy, rồi bấm Chơi.':'Không thấy '+nm+': máy đang tắt, hoặc khác Wi-Fi với '+psDev()+'. Bấm nút PS trên tay cầm để bật máy, rồi bấm Chơi.'+psIosLan();
      PS.err='máy chưa bật'; psMsg('err',wt); status('err',wt.split('. ')[0]+'. Bật máy bằng tay cầm rồi bấm Chơi.'); tvNotice(nm+' chưa bật. Hãy bật máy bằng tay cầm.'); return; }
""")
rep(" await DPS.wake(h.id); await sleepMs(3000); }", " await sleepMs(3000); }")
re_cut(r"    if\(h\.state==='offline'\)\{ psMsg\('','Đang thử bật '[^\n]*?h\.state='standby'; \}\n")
rep("tvNotice((h.state==='ready'?'Đang kết nối ':'Đang bật ')+h.name+'...');", "tvNotice('Đang kết nối '+h.name+'...');")
re_cut(r"nutGui:\{gui:PS\.padN.*?\.checked\)\},")
re_cut(r'<label[^<>]*>[^<]*<input[^<>]*id="hsPsWatch"[^<>]*>[^<]*</label>')
re_cut(r"\$\('hsPsWatch'\)\.checked=load\('psWatch',null\)===null[^\n]*\n")
re_cut(r"\$\('hsPsWatch'\)\.addEventListener\('change',function\(\)\{ save\('psWatch',this\.checked\); \}\);\n")
re_cut(r"  if\(load\('psWatch',null\)===null\) \$\('hsPsWatch'\)\.checked=true;\n")
set_fn('micPadPoll', 'function micPadPoll(){ }')   # the mic button of a controller paired with the iPhone; the console's own mic sign on the picture still counts
for _w in ('DPS.wake', "'wake ", 'psPad', 'psKey', 'PAD_BTN', 'KEY_BTN', 'hsPsWatch', 'psWatch\'', "send(sleep"):
    if _w in t: die('ban1: %r is still in the page: ...%s' % (_w, t[max(0, t.index(_w) - 80):t.index(_w) + 60]))
for _w in ('hsVpad', 'hsPsVpad', 'hsVpDock', 'vpShow', 'vpBuild', 'hsPsAutoWake', 'psWake\''):
    if _w in t: die('ban1: %r is still in the page: ...%s' % (_w, t[max(0, t.index(_w) - 80):t.index(_w) + 60]))
rep(' Cài từ điện thoại Android hoặc máy tính thì mã TV được điền sẵn.', '')

# ================================================================ việc 4: the library holds only the games of KHO1
# (28/12/2026, shop: "cách 1"): translated by the shop itself from English, or with the translator's permission. To add
# a game: its publisher title in this list, nothing else. A game not in it is never asked of the store, and a line that
# comes back for one is dropped; it is translated like any game with no library (Apple's translation, the player's key)
KHO1 = json.loads((ROOT / 'ios' / 'kho1.json').read_text(encoding='utf-8'))['games']
_k1 = json.dumps(KHO1, ensure_ascii=False)
sub1 = re.search(r'var LIB_GAMES=\[\[.*?\]\];', t, re.S)
if not sub1: die('ban1: LIB_GAMES not found')
t = t[:sub1.start()] + 'var KHO1=' + _k1 + ', LIB_GAMES=KHO1.map(function(n){ return [n,1000]; });\n' \
    + 'function khoOk(n){ var k=akaKey(n||\'\'), p; if(!k) return false; if(!khoOk.m){ khoOk.m={}; KHO1.forEach(function(x){ khoOk.m[akaKey(x)]=1; khoOk.m[akaKey(tmGame(x))]=1; }); } return !!khoOk.m[k]; }\n' + t[sub1.end():]
_fg = re.search(r'var FULL_GAMES=\[\n.*?\n\];', t, re.S)
if not _fg: die('ban1: FULL_GAMES not found')
t = t[:_fg.start()] + 'var FULL_GAMES=[];' + t[_fg.end():]
set_fn('gfList', "function gfList(){ return KHO1.map(function(n){ return {n:n,c:1000,f:{n:n,lib:1},p:presetOf(n)}; }); }")
set_fn('gfAiLoad', "function gfAiLoad(){}")
set_fn('khoHas', "function khoHas(){ var T=S.tm; return !T||!T.g||khoOk(T.name||T.g); }")
first_line('seqLoad', "if(!khoOk(g)) return;")
first_line('tmLabels', "if(!khoOk(g)) return;")
first_line('seenLoad', "if(g&&!khoOk(g)){ SEEN={g:'',m:null,from:{},t:0}; return; }")
first_line('tmAsk', "if(S.tm&&S.tm.g&&!khoOk(S.tm.name||S.tm.g)) return Promise.resolve(false);")
first_line('tmcLoad', "S.tmc={}; return;")
rep("(d.r||[]).forEach(function(l){ tmPutLocal(", "d.r=(d.r||[]).filter(function(l){ return l[8]?khoOk(l[8]):!!g; }); (d.r||[]).forEach(function(l){ tmPutLocal(")
rep("if(!row) return null;\n      var g=typeof row[8]==='string'?row[8]:'';", "if(!row||!khoOk(row[8])) return null;\n      var g=typeof row[8]==='string'?row[8]:'';")
first_line('khoWarm', "if(S.tm&&S.tm.g&&!khoOk(S.tm.name||S.tm.g)) return;")
# 29/12/2026 12:14 (shop, GTA VI's settings on the iPhone: "vẫn còn đè"): the Vietnamese of a tab ran over the next tab. The
# first tab, with the L1 button beside it, was taken for a button hint and grew by that rule; a tab whose own frame is not
# seen had no limit. In a bar of tabs each one now keeps to its own part: up to half way to the words of the tabs beside it
rep("  var tbF=it.tab&&!it.hint&&!it.hbar&&!it.inPh&&G.length===1?fsTabFrame(it):null;", """  var tbS=it.tab&&!it.inPh&&G.length===1?fsTabSlot(it,list):null; if(tbS&&(it.hint||it.hbar)){ delete it.hint; delete it.hbar; delete it.hcl; it.al='c'; }
  var tbF=it.tab&&!it.hint&&!it.hbar&&!it.inPh&&G.length===1?fsTabFrame(it):null; if(tbS){ var gS=G[0], eL=tbS.x, eR=tbS.x+tbS.w; G[0]=gS=Object.assign({},gS,{x:eL,w:tbS.w,rx:eL,rw:tbS.w,enw:tbS.w}); tbF=tbF?{l:Math.min(tbF.l,tbS.l),r:Math.min(tbF.r,tbS.r)}:{l:tbS.l,r:tbS.r}; }""")
rep("function fsLinesHtml(it,b,font,list){", """function fsTabSlot(it,list){ var r=it.lr&&it.lr[0]||it, h=it.lh||it.h, ar=video.videoHeight/Math.max(1,video.videoWidth), cap=h*ar*0.45, l=cap, e=cap, n=0, x0=r.x, x1=r.x+r.w;
  (S.fl.items.concat(list||[])).forEach(function(o){ if(!o||o===it||o===it._o||o._o===it||!o.tab||o.inPh||o.hid||Math.abs(o.y+o.h/2-it.y-it.h/2)>h*0.5) return; var q=o.lr&&o.lr[0]||o, m=q.x+q.w/2; if(Math.abs(m-(x0+x1)/2)<r.w*0.3) return; n++; if(m<x0) l=Math.min(l,(x0-q.x-q.w)/2); else if(m>x1) e=Math.min(e,(q.x-x1)/2); });
  return n?{x:x0,w:r.w,l:Math.max(0,l),r:Math.max(0,e)}:null; }
/* rows whose English starts on one line are a list: the Vietnamese starts there too, whatever the guess said ("Độ Nhạy
   Quan Sát Dọc", "Gia Tốc Quan Sát" each in the middle of its English, the list uneven) */
function fsListLeft(it,list){ if(it.tab||it.hint||it.hbar||it.inPh) return false; var r=it.lr&&it.lr[0]||it, h=(it.lh||it.h)*video.videoHeight/Math.max(1,video.videoWidth), n=0;
  (list||S.fl.items).forEach(function(o){ if(!o||o===it||o===it._o||o.tab||o.hbar||o.inPh||String(o.en||'').indexOf('\\n')>=0) return; var q=o.lr&&o.lr[0]||o; if(Math.abs(o.y-it.y)>it.h*0.5&&Math.abs(o.y-it.y)<0.35&&Math.abs(q.x-r.x)<h*0.5&&Math.abs(q.x+q.w-r.x-r.w)>h*0.6) n++; }); return n>=2; }
function fsLinesHtml(it,b,font,list){""")
rep("it.al==='r'?'right':it.al==='c'?'center':'left', h='';", "it.al==='r'?'right':it.al==='c'&&!(G.length===1&&fsListLeft(it,list))?'center':'left', h='';")
# "Standard  1 / 4": a counter after a label is the game's, however near it stands: it was covered or written twice
rep("(g>th*0.55&&g>md*1.6||g>th*0.9)", "(/^\\d{1,3}\\s*\\/\\s*\\d{1,3}\\W*$/.test(rest.trim())||g>th*0.55&&g>md*1.6||g>th*0.9)")
# "using (R) ® to look around": the button's place is marked, the sign it was read as goes
rep("s=s.slice(0,ins[q].i)+' \\uE000'+s.slice(ins[q].i);", "s=s.slice(0,ins[q].i)+' \\uE000'+s.slice(ins[q].i).replace(/^\\s*[©®@™●○◉⊙⦿•°]+(?=\\s|$)/,'');")
# 29/12/2026 (shop: "nên làm cái lưu gửi kho chung và khai như thế"): every line translated while playing is kept on this
# iPhone (20,000 for a game, two years), also with "Không gửi" and with no game chosen. With "Đồng ý gửi" the lines an AI
# made (Gemini, Groq) go to the shared library too, for any game, as the consent page, the policy and the review notes say.
# What the library gives back is still only the games of kho1.json. Apple's own translations are kept here only, and stand
# aside when the player has a key switched on
rep("if(!tmShare()||!tmGood(en,vi,via)) return;", "if(!window.hsGate.srv()||!tmShare()||!tmGood(en,vi,via)) return;")
rep("if(!/^(gemini|groq|smart|local)$/.test(via||'')||!S.tm.g||S.tm.g.length<2||viShort(en,vi)", "if(!/^(gemini|groq|smart|local|free)$/.test(via||'')||viShort(en,vi)")
rep("var k=trKey(en); if(k.length<4) return; aikMap()[k]=[String(vi),String(who||''),String(gd||''),Date.now()];\n  if(!AIK.t) AIK.t=setTimeout(aikSave,5000);",
    "var k=trKey(en), M=aikMap(); if(k.length<4||via==='free'&&M[k]&&!M[k][4]) return; M[k]=[String(vi),String(who||''),String(gd||''),Date.now()]; if(via==='free') M[k][4]=1;\n  AIK.n=(AIK.n||0)+1; if(!AIK.t) AIK.t=setTimeout(aikSave,AIK.big?30000:5000);")
rep("function aikFind(t){ if(!S.tm.g||S.tm.g.length<2) return null; var e=aikMap()[trKey(t)]; if(!e) return null; e[3]=Date.now();",
    "function aikFind(t){ var e=S.demo?null:aikMap()[trKey(t)]; if(!e||e[4]&&window.hsGate.ai()&&(groqKeys().length||keys().length)) return null; e[3]=Date.now();")
rep("if(ks.length>3000) ks.sort(function(a,b){ return A.m[b][3]-A.m[a][3]; }).slice(3000).forEach(", "A.big=ks.length>3000; if(ks.length>20000) ks.sort(function(a,b){ return A.m[b][3]-A.m[a][3]; }).slice(20000).forEach(")
rep("var old=Date.now()-60*86400e3, n=0;", "var old=Date.now()-730*86400e3, n=0;")
rep("if(n) log('câu AI đã dịch lần trước có sẵn trên máy: '+n+' câu');", "if(n) log('câu đã dịch lần trước có sẵn trên máy: '+n+' câu');")
rep("log('AI đã dịch câu này lần trước, lấy từ máy, không gửi AI (0ms)');", "log('câu này đã dịch lần trước, lấy từ máy (0ms)');")
rep("function aikSave(){", """setInterval(function(){ try{ aikMap(); }catch(e){} },1000);   /* the kept lines of the game chosen are in memory before its first line comes */
window.hsKept={ add:tmAdd,
  all:function(f){ return kvDb().then(function(db){ return new Promise(function(ok){ if(!db) return ok(); try{ var tx=db.transaction('kv','readwrite'), q=tx.objectStore('kv').openCursor(window.IDBKeyRange.bound('aik|','aik|\\uffff')); q.onsuccess=function(){ var c=q.result; if(c){ f(c); c.continue(); } }; tx.oncomplete=tx.onerror=tx.onabort=function(){ ok(); }; }catch(e){ ok(); } }); }); },
  count:function(){ if(AIK.t){ clearTimeout(AIK.t); aikSave(); } var n=0, b=0; return this.all(function(c){ var v=String(c.value||''); b+=v.length*2; try{ n+=Object.keys(JSON.parse(v)).length; }catch(e){} }).then(function(){ return {n:n,mb:b/1048576}; }); },
  clear:function(){ if(AIK.t) clearTimeout(AIK.t); AIK={sig:'',m:{},t:0}; return this.all(function(c){ c.delete(); }); }};
function aikSave(){""")
# 29/12/2026 (seen by running Apple's reader itself on drawn screens, ios/test/vision): it gives some English labels in
# Russian letters that look the same ("Мар", "MAР"), which no list and no translation knows; and an icon beside a label it
# does not know as a digit or a letter ("8 PAUSE", "RADIO MENU •9"). The letters are put back; a lone sign before a label
# much wider than the label's own letters is the icon (a real number is as narrow as they are: "2 PLAYERS" stays); after
# a label, a dot or an open bracket with one letter or digit
rep("    var s=String(l.t||''), cut=0, wx0=null, wx1=null, ws=l.w||[];", """    var s=natLatin(String(l.t||'')), cut=0, cutE=0, wx0=null, wx1=null, ws=l.w||[];
    if(!b.rot&&ws.length>1){ var tl0=/\\s*[•·●○◦◉(\\[{]\\s*[A-Za-z0-9]?\\s*$/.exec(s), ke=ws.length-1; if(tl0&&/[A-Za-z]{2}\\s*$/.test(s.slice(0,tl0.index))){ while(ke>0&&ws[ke][0]>=tl0.index) ke--; if(ke<ws.length-1&&ws[ke][1]<=tl0.index){ ws=ws.slice(0,ke+1); s=s.slice(0,tl0.index); cutE=1; b.w=Math.max(b.h,Math.min(b.x+b.w,ws[ke][3]*W+b.h*0.12)-b.x); } } }""")
rep("      for(var k=ws.length-1;k>=0;k--){ var w2=s.slice(ws[k][0],ws[k][1]);", """      for(var k=ws.length-1;k>=0;k--){ var w2=s.slice(ws[k][0],ws[k][1]);""")
rep("async function natItems(src,W,H,fast,ico){", """var LATK={'А':'A','В':'B','Е':'E','К':'K','М':'M','Н':'H','О':'O','Р':'P','С':'C','Т':'T','У':'Y','Х':'X','І':'I','Ј':'J','Ѕ':'S','а':'a','е':'e','о':'o','р':'p','с':'c','у':'y','х':'x','і':'i','ј':'j','ѕ':'s'};
function natLatin(s){ if(vLang==='ru'||!/[\\u0400-\\u04FF]/.test(s)) return s; return s.replace(/\\S+/g,function(w){ var o=''; for(var i=0;i<w.length;i++){ var c=w[i]; if(/[\\u0400-\\u04FF]/.test(c)){ if(!LATK[c]) return w; c=LATK[c]; } o+=c; } return o; }); }
""" + (ROOT / 'ios' / 'icocut.js').read_text(encoding='utf-8') + """
if(/[?&]hstest\\b/.test(location.search)) window.__natItems=natItems;
async function natItems(src,W,H,fast,ico){""")
rep("    var tl=[l.tl[0]*W,l.tl[1]*H], tr=[l.tr[0]*W,l.tr[1]*H], bl=[l.bl[0]*W,l.bl[1]*H], br=[l.br[0]*W,l.br[1]*H];", """    l.t=natLatin(String(l.t||'')); var IC=null; try{ if(Math.abs(l.tr[1]-l.tl[1])*H<(l.bl[1]-l.tl[1])*H*0.3) IC=natIco(src,W,H,l); }catch(e){} if(IC){ var iq=IC.w[0][2], iz=IC.w[IC.w.length-1][3]; l=Object.assign({},l,{t:IC.t,w:IC.w,tl:[IC.xl!=null?iq:l.tl[0],l.tl[1]],bl:[IC.xl!=null?iq:l.bl[0],l.bl[1]],tr:[IC.xr!=null?iz:l.tr[0],l.tr[1]],br:[IC.xr!=null?iz:l.br[0],l.br[1]]}); }
    var TR=null; try{ TR=natTrim(l); }catch(e){} if(TR){ var tq=TR.w[0][2], tz=TR.w[TR.w.length-1][3]; l=Object.assign({},l,{t:TR.t,w:TR.w}); if(TR.a){ l.tl=[Math.max(tq,l.tl[0]),l.tl[1]]; l.bl=[Math.max(tq,l.bl[0]),l.bl[1]]; } if(TR.b){ l.tr=[Math.min(tz,l.tr[0]),l.tr[1]]; l.br=[Math.min(tz,l.br[0]),l.br[1]]; } }
    var tl=[l.tl[0]*W,l.tl[1]*H], tr=[l.tr[0]*W,l.tr[1]*H], bl=[l.bl[0]*W,l.bl[1]*H], br=[l.br[0]*W,l.br[1]*H];""")
rep("    if(b.w<4||b.h<4) return;\n    var s=natLatin(", "    if(IC){ if(IC.xl!=null&&b.x<IC.xl){ b.w-=IC.xl-b.x; b.x=IC.xl; } if(IC.xr!=null&&b.x+b.w>IC.xr) b.w=IC.xr-b.x; }\n    if(b.w<4||b.h<4) return;\n    var s=natLatin(")
# "+50 XP", "-20 Gold", "[Door creaks]", "(whispering)": a sign written right against the first word is the text's, no icon
rep("          if(pre&&pre!=='&'&&pre.split(/\\s+/).every(", "          if(pre&&pre!=='&'&&!/^[\"“”‘’'(\\[{+\\-–—¿¡#$<&]{1,3}$/.test(s.slice(0,ws[i][0]))&&pre.split(/\\s+/).every(")
sub_once = "function glossExact("
if t.count(sub_once) < 1: die('ban1: glossExact not found')
t = t.replace(sub_once, "window.hsEnW=function(w){ try{ return !DICT.common||LG()!=='en'?0:enWordish(String(w).toLowerCase())?1:-1; }catch(e){ return 0; } };\nwindow.hsLblKnown=function(x){ try{ return !!glossExact(x); }catch(e){ return false; } };\n" + sub_once, 1)
# a label known whole has no letter missing: its box is not stretched over the icon beside it
rep("if(k5.lx!=null&&(e5=r.x-k5.lx)>", "if(k5.lx!=null&&!(E.length===1&&window.hsLblKnown(it.en))&&(e5=r.x-k5.lx)>")

# ---------------------------------------------------------------- the old pages (29/12/2026): the code that only wrote their texts
# (ios/oldui.py takes their markup). The engine goes on calling these by name
cut_range("/* ---------- how to put the TV app on each kind of TV ---------- */", "  window.hsTvGuide=open;\n})();")
rep("  window.hsTvGuide=open;\n})();", "")
for fn in ('readyUi', 'quickUi', 'aiSum', 'fullGamesUi', 'psSteps', 'tmUi', 'tmPlayedUi', 'mainWhoUi', 'hocShow', 'mpVerInit', 'rail'):
    set_fn(fn, 'function %s(){}' % fn)
set_fn('gfBarUi', 'function gfBarUi(){}')
set_fn('fullGamesDraw', 'function fullGamesDraw(){}')
t, _n = re.subn(r"c\.innerHTML='<h2>Dùng Hóng Sub trên điện thoại</h2>'(?:[^;']|'(?:[^'\\]|\\.)*')*;", "c.innerHTML='';", t)
if _n < 1: die('ban1: the phone card was not found')

# "Không gửi" holds for the app on the TV too: every message tells it whether it may send a report by itself
rep("  o=tvBody(o); var ip=tvIp();", "  o=tvBody(o); o.nrp=(function(g){ return g&&g.srv()?0:1; })(window.hsGate); var ip=tvIp();")

# "Xem thử" (29/12/2026): the drawn scene is read and translated for real, like a game (ios/ui/app.js KEY.demo). Its lines are
# ours, not a game's: never kept, never asked for in the library, never sent
first_line('tmAdd', 'if(S.demo) return;')
for fn in ('gdVerify', 'gdCheck'): first_line(fn, 'if(S.demo) return;')
rep("""  {en:'Grab the map. We head north at dawn.',vi:'Cầm lấy bản đồ. Rạng sáng ta lên phía bắc.'}
];""", """  {en:'Grab the map. We head north at dawn.',vi:'Cầm lấy bản đồ. Rạng sáng ta lên phía bắc.'},
  {en:'Do you hear that? Someone is following us.',vi:'Anh nghe thấy không? Có ai đó đang bám theo ta.'},
  {en:'Keep your voice down and walk slowly.',vi:'Nói nhỏ thôi và đi chậm lại.'},
  {en:'The old lighthouse is just over that hill.',vi:'Ngọn hải đăng cũ ở ngay sau ngọn đồi kia.'},
  {en:'When this is over, dinner is on me.',vi:'Xong vụ này tôi mời cơm tối.'}
];""")

# words of the computer's app left in the iPhone's (29/12/2026, found by pressing every button)
rep("'Giống phụ đề trên '+(PH?'điện thoại':'máy tính')+", "'Giống phụ đề trên iPhone này'+")
rep("Đang đọc trên máy tính: chọn \"Đọc ở\" là TV hoặc cả hai để nghe trên TV.", "Đang đọc trên iPhone: chọn Trên TV hoặc cả hai để nghe trên TV.")
rep("Nên cắm dây mạng cho PS5 (hoặc cho máy tính), để ", "Nên cắm dây mạng cho PS5, để ")
rep(" mà màn hình chính có chữ <b>Android TV</b> hoặc <b>Google TV</b>, hoặc có cửa hàng <b>Google Play (CH Play)</b>, là Android TV.", " mà màn hình chính có chữ <b>Android TV</b> hoặc <b>Google TV</b> thì chọn Android TV.")
rep("Úp điện thoại xuống bàn: màn hình tắt hẳn.<br>Chạm 2 lần để mở lại.<br><br>Đừng bấm nút nguồn: khoá máy là ngừng dịch.</div>';", "'+(window.HSIOS&&HSIOS.pad?'':'Úp iPhone xuống bàn: màn hình tắt hẳn.<br>')+'Chạm 2 lần để mở lại.<br><br>Đừng bấm nút nguồn: khoá máy là ngừng dịch.</div>';")
# the light TV app (webos/lite.html) gets only the drawings: the choice goes with them too
rep("  o.snd=TV_SND; if(S.lanPc) o.pc=S.lanPc; o.mid=", "  o.snd=TV_SND; o.nrp=(function(g){ return g&&g.srv()?0:1; })(window.hsGate); if(S.lanPc) o.pc=S.lanPc; o.mid=")

# ---------------------------------------------------------------- the colours of the patch on each TV (31/12/2026, from the release 1.0.859)
# Kept: the nine pieces on the TV, the number pressed here, the colours measured for a model, all of it inside the iPhone.
# Cut out: the photograph of the TV (this app has no camera and no photo library) and the colours shared by TV model (the model
# of the TV would leave the iPhone, which the first screen "App gửi đi những gì?" does not say). The guide is a page of ios/ui/app.js
cut_range("/* ---------- the TV photographed with a phone (30/12/2026", "/* 28/12/2026 16:25 (shop, pictures 3 and 4 with 1.0.824): the patch was the whole bubble", """/* ---------- the guide: "Chỉnh màu cho TV này" (ios/ui/app.js draws it) ---------- */
function tvWzMsg(c,t){ var m=$('hsTvWzM'); if(!m) return; m.hidden=!t; m.className='hs-msg'+(c?' '+c:''); m.textContent=t||''; }
/* offered once: a TV with HDR nobody has set yet, after its first patches have been up for a while; another day again, three times at most */
function tvAskLook(){ var ui=window.hsN1; if(!ui||!ui.askMau||!S.running||S.demo||!tvMendOn()) return; var c=tvColGet(); if(!(S.fsTvN>0)||GUARD.kind==='ps'){ S.tvAskAt=0; return; } if(!S.tvAskAt){ S.tvAskAt=Date.now(); return; } if(Date.now()-S.tvAskAt<25000||c.m!=='h'||c.ow||c.pv) return;
  var A=load('tvAsk',{})||{}, k=tvColKey(), q=A[k]||{n:0,t:0}; if(q.no||q.n>=3||Date.now()-q.t<20*36e5) return; if(!ui.askMau()) return; q.n++; q.t=Date.now(); A[k]=q; save('tvAsk',A); log('hỏi chỉnh màu cho TV '+(c.n||k)+' (lần '+q.n+')'); }
setInterval(function(){ try{ tvAskLook(); }catch(e){} },5000);
""")
cut_range("function tvShAll(){", "function tvOwn(o,pre){")
rep("else if(o.sh||pre.v) return 0;" if "else if(o.sh||pre.v) return 0;" in t else "if(o.sh||pre.v) return 0;", "if(pre.v) return 0;")
cut_range("c.sh=0; if(!c.ow&&(q=tvSh(o.n))", "return c; }", '')
rep("pre=TV_PRE[String(o.n||'').toUpperCase()]||{}, q; c.ow=tvOwn(o,pre); return c; }", "pre=TV_PRE[String(o.n||'').toUpperCase()]||{}; c.ow=tvOwn(o,pre); return c; }")
cut_range("if(o.sh&&!o.ow){ var q=A[k]||{};", "\n")
cut_range(" if(o.ow) tvShPut(); }\n", "/* only a model name goes out", " }\n")
cut_range("/* only a model name goes out", "/* 30/12/2026 (shop, a photo of the BRAVIA: every patch on the violet page")
rep("clearTimeout(S.tvShT); ", '')
rep("where the colours of a TV come from, first to last: the customer's own (ow: picked, photographed or moved by hand), the ones customers with the same model picked (tvSh, asked of the store's server once a week), the ones measured", "where the colours of a TV come from, first to last: the customer's own (ow: picked or moved by hand), the ones measured")
cut_el('hsTvAsk')
cut_range('<div class="dk-set"><button type="button" class="hs-btn pri" id="hsTvWzO">', '<button class="hs-btn" id="hsTvCr"')
# 31/12/2026 (shop, a picture of the letters' settings on the TV: "chưa có phần chọn nền màu tivi"): the guide was only in the list
# above, unseen from here: the button is at the head of the colours too
rep('<div class="dk-set" id="hsTvColBox">', '<div class="dk-set"><div class="lab">Màu nền chỗ che chữ</div><button type="button" class="hs-btn pri" id="hsTvMauB" style="margin-top:6px">Chọn màu nền trên TV</button><p class="hs-note" style="margin-top:6px">Chỗ che chữ còn khác màu nền game: bấm nút này. TV hiện 9 ô màu, ô nào lẫn vào nền nhất thì bấm số đó. Lưu riêng cho từng TV.</p></div><div class="dk-set" id="hsTvColBox">')
cut_el('hsTvWz')
rep('<button class="hs-btn" id="hsTvCr"', '<div id="hsTvWzPA" hidden><button type="button" class="hs-btn pri" id="hsTvCcT">Hiện 9 ô trên TV</button><div id="hsTvCcN" class="wz-num" hidden></div><div class="hs-msg" id="hsTvWzM" role="status" hidden></div></div><button class="hs-btn" id="hsTvCr"')
re_cut(r"\n\s*\.wz-tabs\{[^\n]*\n\.wz-row\{[^\n]*\n\.wz-pic\{[^\n]*\n\.wz-pic\.mk\{[^\n]*\n\.wz-num\{[^\n]*\n\.wz-cam\{[^\n]*\n\.wz-ask\{[^\n]*\n@media[^\n]*", "", 2)
rep("bấm Thử màu trên TV lần nữa", "bấm Hiện 9 ô trên TV lần nữa")

# the TV pages (31/12/2026, as in the customers' new app): what these lines point at is somewhere else now
for _a, _b in ((" TV đang bật Developer Mode: gõ Passphrase rồi bấm Cài app lên TV.':' Mở app Hóng Sub trên TV rồi gõ Mã TV đang hiện vào ô dưới.'", " Bấm Xong bước này.':' Mở app Hóng Sub trên TV rồi gõ mã đang hiện ở mục TV.'"),
               ("'. TV đã có app: bấm Mở Hóng Sub trên TV. Chưa có: mở mục cài ở dưới, bấm Cài app lên TV.'", "'. Bấm Xong bước này.'"),
               (" thì gõ mã đang hiện trên TV vào ô dưới.'", " thì bấm Mã trên TV khác.'"),
               ("'Đã mở Hóng Sub trên TV. Gõ Mã TV đang hiện vào ô dưới nếu khác '", "'Đã mở Hóng Sub trên TV. Bấm Mã trên TV khác nếu mã trên TV khác '"),
               ("Trên remote bấm Home › Ứng dụng › Hóng Sub. TV chưa có app thì mở mục cài ở dưới.", "Trên remote bấm Home, Ứng dụng, Hóng Sub. TV chưa có app thì bấm Cách cài.")):
    rep(_a, _b)
# (tvMoreUi keeps still by itself in the new look: in the page since 31/12/2026)
# the phones never asked whether the TV is there: a TV LG / Samsung connected straight over the home network was still called
# "chưa mở Hóng Sub" unless the internet way also worked. Asked inside the home network; an Android TV only while the TV page is open
rep("steps();\n})();\n</script>", """(function run(){
  try{ var c=tvCode(), ip=tvIp();
    if(lanTv()&&DPS&&DPS.lan&&DPS.lan.seen&&c.length>=4) DPS.lan.seen(c).then(function(at){ if(at&&c===tvCode()&&at>(S.tvLanSeen||0)){ S.tvLanSeen=at; tvState(); } }).catch(function(){});
    else if(S.tvType==='android'&&ip&&TVD()&&window.hsN1&&window.hsN1.cur()==='tv') TVD().ping(ip).then(function(r){ if(ip!==tvIp()) return; if(r&&r.ok&&r.app==='hongsubtv'){ S.tvName=r.name||S.tvName; S.tvVer=String(r.ver||'old'); ertCapIn(r); tvLan(true); } else tvLan(false); }).catch(function(){});
  }catch(e){} setTimeout(run,4000); })();
steps();
})();
</script>""")
# "điện thoại" in what the engine says about the TV: here it is the iPhone (sayPad of ios/ui/app.js makes it iPad)
t, _n = re.subn(r"\((?:PH|IOS|\|\|)+\?'điện thoại':'máy tính'\)", "'iPhone'", t)
if _n < 3: die('ban1: the words for this device were not found')
rep("rồi bấm Thử trên TV.')", "rồi bấm lại nút này.')", t.count("rồi bấm Thử trên TV.')"))
first_line('mpTvMsg', "t=String(t||'').replace(/điện thoại này|điện thoại/gi,'iPhone');")
rep("bấm mic lần nữa để tắt", "tắt trong Cài đặt", t.count("bấm mic lần nữa để tắt"))
rep("Bấm mic lần nữa để tắt.", "Tắt trong Cài đặt, Dịch menu.", t.count("Bấm mic lần nữa để tắt."))

# 31/12/2026 (shop: "ô tìm kiếm ở kho game nó k còn danh sách của playstation"): the search of the library (ios/ui/app.js) also
# gives the names of the PS4 / PS5 games. What is typed is looked up on the iPhone and is not sent. Names only: no pictures,
# no mark of a translation.
# 31/12/2026, later (shop: "cái chính là khi khách ghi các chữ cái đầu để đề xuất game"): the names come with the app, from
# Wikidata (CC0, ios/games/fetch.py) and no longer from Sony's store, whose terms do not allow such a list; the first letters
# give the best known game first ("go": God of War), also by a short name ("gta 5", "tlou") and without The / Marvel's
def _games():
    from re import match as _m, sub as _sub
    import unicodedata as _u
    ky = lambda s: _sub(r'[^a-z0-9]+', '', ''.join(c for c in _u.normalize('NFD', s.lower()) if not _u.combining(c)))
    d = ROOT / 'ios' / 'games'; w = json.loads((d / 'wikidata.json').read_text(encoding='utf-8')); x = json.loads((d / 'extra.json').read_text(encoding='utf-8'))
    out, at = [], {}
    for r in [[x['rename'].get(r[0], r[0])] + r[1:3] + [(r[3] if len(r) > 3 else []) + ([r[0]] if r[0] in x['rename'] else [])] for r in w if r[0] not in x['drop'] and not _m(x['dropRe'], r[0])] + [a[:3] + [a[3] if len(a) > 3 else []] for a in x['add']]:
        k = ky(r[0])
        if k in at: o = out[at[k]]; o[1] |= r[1]; o[2] = max(o[2], r[2]); o[3] += r[3]; continue
        at[k] = len(out); out.append(r)
    if len(out) < 6000: die('ban1: the list of game names is too short: %d' % len(out))
    return json.dumps([r if r[3] else r[:3] for r in out], ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
_i = t.index("function psGamesFetch(){"); _j = t.index("\n", _i)
t = t[:_i] + "function psGamesFetch(){ return Promise.resolve({ok:true,json:function(){ return {games:" + _games() + "}; }}); }" + t[_j:]
rep("a.push({n:g[0],p:g[1]||0,k:k,w:words(g[0]),i:inits(g[0])}); });", """a.push({n:g[0],p:g[1]||0,k:k,w:words(g[0]),i:inits(g[0]),f:Math.min(g[2]||0,80),c:akaKey(String(g[0]).replace(/^(the|a|an|marvel's|tom clancy's|lego|disney's?) /i,'')),a:(g[3]||[]).map(akaKey)}); });""")
_i = t.index("  function psScore(q,qw,e){ var k=e.k;"); _j = t.index("return 0; }", _i) + len("return 0; }")
t = t[:_i] + """  function psScore(q,qw,e){ var k=e.k, f=(e.f||0)*1.5, s=0;
    if(k===q) return 1000+f; if(e.a.indexOf(q)>=0) return (q.length<4?340:900)+f;
    if(k.indexOf(q)===0||e.c.indexOf(q)===0) s=e.c===q?340:300; else if(q.length>=2&&(e.i.indexOf(q)===0||e.a.some(function(x){ return x.indexOf(q)===0; }))) s=240;
    else if(qw.length&&q.length>=2&&qw.every(function(x){ return e.w.some(function(w){ return w.indexOf(x)===0; }); })) s=200; else if(q.length>=4&&k.indexOf(q)>=0) s=100;
    return s?s+f-Math.min(k.length,60)/10:0; }""" + t[_j:]
rep("  window.hsGameSugT={show:show,", """  window.hsGameSugT={find:function(raw,no){ psLoad(); var q=akaKey(raw), qw=words(raw), seen={}, rs=[]; if(!q) return {ok:!!PS,l:[]}; (no||[]).forEach(function(n){ seen[akaKey(n)]=1; });
      PRESETS.forEach(function(p){ titlesOf(p).forEach(function(x){ var k=akaKey(x), m=p.akaOf||{}; if(!k||seen[k]) return; var s=[x].concat((p.aka||[]).filter(function(a){ return (m[a]||titlesOf(p)[0])===x; })).reduce(function(v,n){ return Math.max(v,score(q,qw,n)); },0); if(s){ seen[k]=1; rs.push({n:x,p:0,s:s>=1000?1100:s/3+40}); } }); });
      (PS||[]).forEach(function(e){ var s=psScore(q,qw,e); if(seen[e.k]){ rs.forEach(function(r){ if(!r.p&&akaKey(r.n)===e.k){ r.p=e.p; r.s=Math.max(s,r.s); } }); return; } if(s) rs.push({n:e.n,p:e.p,s:s}); });
      return {ok:!!PS,l:rs.sort(function(a,c){ return c.s-a.s; }).slice(0,12).map(function(r){ return {n:r.n,sub:r.p===3?'PS4, PS5':r.p===2?'PS5':r.p===1?'PS4':''}; })}; },show:show,""")

# 31/12/2026 (shop: "làm cái mục hỏi khách đi", guideline 2.5.2): nothing is put on a TV before the person says yes to a
# question of its own (askTv in ios/ui/app.js), and the app on a TV LG is no longer renewed by itself: that is asked too,
# never over the game on the whole screen, and "Để sau" holds for a day
rep("      save('mpLgIp',ip); b.disabled=true;\n", "      if(!b._yes){ window.hsN1.askTv('new','TV LG').then(function(y){ if(y){ b._yes=1; b.click(); } }); return; } b._yes=0;\n      save('mpLgIp',ip); b.disabled=true;\n")
_i = t.index("    var say=function(t){ mpTvMsg('samsung','',t); };"); _j = t.rindex("b.disabled=true;", 0, _i)
if _i - _j > 200 or t.count("    var say=function(t){ mpTvMsg('samsung','',t); };") != 1: die('ban1: the Samsung install has moved')
t = t[:_j] + "if(!b._yes){ window.hsN1.askTv('new','TV Samsung').then(function(y){ if(y){ b._yes=1; b.click(); } }); return; } b._yes=0; " + t[_j:]
rep("    S.mpLgUpd=true; log('app trên TV LG là bản '+r.ver+', đang cập nhật lên '+S.appVer);", """    var lt=load('mpLgLater',null); if(S.mpLgAsk||lt&&lt.v===S.appVer&&Date.now()-lt.at<864e5) return;
    S.mpLgAsk=true; window.hsN1.askTv('up','TV LG',S.appVer).then(function(y){ S.mpLgAsk=false; if(y===null) return; if(!y){ save('mpLgLater',{v:S.appVer,at:Date.now()}); return; } go9(); });
    function go9(){ S.mpLgUpd=true; log('app trên TV LG là bản '+r.ver+', đang cập nhật lên '+S.appVer);""")
rep("status(S.running?'run':'idle',x&&x.ok?'Đã cập nhật app trên TV LG':'Chưa cập nhật được app trên TV LG, vào Kết nối TV bấm Cài lại'); });\n", "status(S.running?'run':'idle',x&&x.ok?'Đã cập nhật app trên TV LG':'Chưa cập nhật được app trên TV LG, vào mục TV bấm Cài lại'); }); }\n")

# ================================================================ no AI key in this release (31/12/2026)
exec(compile((ROOT / 'ios' / 'ban1_ma.py').read_text(encoding='utf-8'), 'ios/ban1_ma.py', 'exec'), globals())
exec(compile((ROOT / 'ios' / 'ban1_sach.py').read_text(encoding='utf-8'), 'ios/ban1_sach.py', 'exec'), globals())
