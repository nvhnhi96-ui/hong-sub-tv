# 31/12/2026 20:34 (shop: "gỡ mã AI luôn để thêm bảng sau"): the first App Store release has no Gemini and no Groq, so no key
# is asked for anywhere (guideline 3.1.1). Run by ios/ban1.py as its last step. CUT, not hidden (2.5.19); the check at the end
# of store_page.py stops the build when any of it comes back. For the next release: take the exec line out of ban1.py and
# bring ios/ui, the policy and the notes back from the tag "truoc-khi-go-ma-ai".
# What translates now: the shop's own library, the lines kept on the iPhone, Apple's Translation framework.
# An AI's line was the only kind that went to the shared library, so nothing is contributed any more.

# ---------------------------------------------------------------- the settings of the old page
cut_el('hsKeySec')
rep('<div class="dk-card">\n              <h2>Mã Groq</h2>', '<div class="dk-card" id="b1Groq">\n              <h2>Mã Groq</h2>')
cut_el('b1Groq')
rep("(function(){ var k=load('keys',[]); $('hsKeys').value=Array.isArray(k)?k.join('\\n'):String(k||''); })();\n", '')
rep("$('hsGroq').value=load('groq',[]).join('\\n');\n", '')
re_cut(r"\$\('hsGroq'\)\.addEventListener\('change',function\(\)\{[^\n]*\n")
re_cut(r"\$\('hsKeys'\)\.addEventListener\('change',function\(\)\{[^\n]*\n")
re_cut(r"\$\('hsKeys'\)\.addEventListener\('input',keyStats\); \$\('hsGroq'\)\.addEventListener\('input',keyStats\); keyStats\(\);\n")
cut_range("  /* Mã AI: the keys are shown hidden", "  /* Phụ đề › Tốc độ dịch: 3 levels")
cut_range("setTimeout(function(){ keyNeed(); ['hsKeys','hsGroq']", "\n")
drop_fn('keyNeed')
# keys that an earlier test build kept on this iPhone are deleted
rep("S.use=load('use',{d:'',k:{}});", "try{ ['keys','groq','models','model','gmodels2','glisted','keyProj','mgone','lat','latat','nomin','webTry'].forEach(function(k){ localStorage.removeItem('hongsub.v1.'+k); }); }catch(e){}\nS.use=load('use',{d:'',k:{}});")

# ---------------------------------------------------------------- the two services
cut_range("function gKeys(){return $('hsKeys').value", "/* 16/12/2026: the library's lists")
re_cut(r"function groqKeys\(\)\{ return window\.hsGate\.ai\(\)\?groqAll\(\):\[\]; \}\nfunction groqAll\(\)\{[^\n]*\n")
cut_range("function keyMsg(cls,t){", "$('hsCheck').addEventListener('click'")
re_cut(r"\$\('hsCheck'\)\.addEventListener\('click',async function\(\)\{.*?\n\}\);\n")
cut_range("/* ---------- Groq (backup translator, OpenAI-compatible) ---------- */", "var SHAPE_SUB=")
cut_range("async function ask(prompt,b64,schema,shape,freeText){", "/* free machine translation (Google)", """async function ask(prompt,b64,schema,shape,freeText){
  if(b64||!freeText) throw new Error('không có bộ dịch cho việc này');
  var f=await freeTr(freeText); S.via='free'; return f;
}
""")
set_fn('askText', """function askText(prompt,text,schema,shape,plain){
  return (plain?gtx(text).then(function(v){ return {vi:v}; }):freeTr(text)).then(function(r){ if(!r||!String(r.vi||'').trim()) throw new Error('trống'); S.via='free'; return r; });
}""")
for _f in ('textPrompt', 'voicePrompt', 'subPrompt', 'zPrompt', 'fsPrompt', 'viPrompt'):
    set_fn(_f, 'function %s(){ return \'\'; }' % _f)
set_fn('warmNet', 'function warmNet(){}')   # it only opened connections to the two services
set_fn('keyStats', 'function keyStats(){}')
set_fn('tmFitOn', 'function tmFitOn(){ return false; }'); fold('tmFitOn', 'false', 4)
set_fn('tmShare', 'function tmShare(){ return false; }'); fold('tmShare', 'false', 1)
rep("allowFree:load('allowFree',true)", "allowFree:true")
rep("S.allowFree=S0.allowFree;", "S.allowFree=true;")
rep("S.offlineDemo=keys().length===0&&groqKeys().length===0;", "S.offlineDemo=true;")
re_cut(r"  if\(S\.offlineDemo\)\{keyMsg\([^\n]*\n")
rep("geminiOwn:function(p){ return geminiOwn(p,null,SCHEMA_SUB); },", '')
rep("badKeys:function(){ return Object.keys(S.badKey).map(function(k){ return k.slice(-4); }); },", '')
rep("if(S.model) $('hsModelTag').textContent=S.model;\n", '')
rep(",'Mã Gemini: '+gKeys().length+' mã'+', mã Groq: '+groqKeys().length+' mã (đã che)'", '')
rep(" (nhập mã Gemini để dịch hay hơn)", '')
rep("{status('err','Cần nhập mã Gemini trước'); $('hsKeys').focus(); return;}", "{status('err','Bộ đọc chữ chưa sẵn sàng, đợi vài giây rồi bấm lại'); return;}")
# looking a game up with the AI
cut_range("async function webDeepNotes(", "/* the game's own translation rules (made by the look-up")
cut_range("$('hsAiNotes').addEventListener('click',function(){", "if($('hsGpEdit')) $('hsGpEdit')")
re_cut(r"window\.hsAiNotesT=\{[^\n]*\n")
cut_el('hsAiNotes')
rep("aiNotesAuto(this.value);", '')
# where the engine asks "is there a key"
for _f in ('gKeys', 'keys', 'groqKeys', 'groqAll'):
    if re.search(r'(?<![\w$.])' + _f + r'\s*\(', _blank()): fold(_f, '[]', 1)
rep("e[4]&&window.hsGate.ai()&&", "e[4]&&false&&")
rep("  gKeys:function(){ return []; },qKeys:function(){ return []; },", '  ')
sub_js(r'(?<![\w$)\]])\[\]\.length', '0', 5)

# ---------------------------------------------------------------- what only an AI could do: reading pictures, guessing speakers, correcting lines
set_fn('whoAsk', 'function whoAsk(res,pv){ return Promise.resolve(null); }'); fold('whoOn', 'false', 1)
set_fn('tmFitAsk', "function tmFitAsk(prompt){ return Promise.reject(new Error('không có')); }")
set_fn('tmAheadAsk', 'async function tmAheadAsk(T,pick){}')
set_fn('jlAskFix', 'async function jlAskFix(j,res){}')
set_fn('sayAsk', 'function sayAsk(){}')
set_fn('zEye', 'async function zEye(z,cv,r,en,n){}')
set_fn('viRead', 'async function viRead(part){}')
set_fn('sendImage', """async function sendImage(seq){ if(!S.viWarn){ S.viWarn=true; status('warn','Bộ đọc chữ chưa sẵn sàng, app sẽ tự đọc lại sau vài giây.'); setTimeout(function(){ S.viWarn=false; },20000); } }""")
drop = lambda name, pre='async ': re_cut(re.escape(pre) + r'function ' + name + r'\(.*?\n\}\n')
drop('gemini'); drop('geminiOwn')
re_cut(r"function keyBad\(.*?\n\}\n"); re_cut(r"function keyMoney\(.*?\n\}\n"); re_cut(r"function gProj\(.*?\n\}\n"); re_cut(r"function hedged\(.*?\n\}\n"); re_cut(r"function gCall\(.*?\n\}\n")

# ---------------------------------------------------------------- the words a person reads
def words(a, b, least=1):
    global t
    if t.count(a) < least: die('ban1_ma: not found: %r' % a[:90])
    t = t.replace(a, b)
re_cut(r"groq:'Groq',", ''); re_cut(r"gemini:'Gemini',?", '')
words("Máy dịch miễn phí đang bận hoặc bị chặn, chưa dịch được câu này. Thêm mã Gemini miễn phí (Cài đặt › Mã dịch) để dịch ổn định.", "iPhone chưa dịch được câu này. Mở Cài đặt, Gói dịch tiếng Việt để xem gói đã tải chưa.")
words("Mã tạm hết lượt, đang chờ... (thêm mã Gemini ở dự án khác, hoặc mã Groq)", "Đang chờ bộ dịch của iPhone...")
words("Mã tạm hết lượt, thử lại sau ít giây.", "Chưa dịch được, thử lại sau ít giây.")
words("'mã hết lượt'", "'đang bận'", 4)
words(", hoặc nhập mã Gemini để dịch cả màn hình.", ".")
words("Không tải được bộ đọc chữ, Hóng Sub gửi ảnh cho AI đọc.", "Không tải được bộ đọc chữ.")
re_cut(r"<span id=\"hsTipKey\">Thêm .*? ở Cài đặt và chọn</span>", '<span id="hsTipKey">Chọn</span>')
words("dich:'Cài đặt › Mã AI'", "dich:'Cài đặt'")
rep("+(S.via==='groq'?' bằng Groq':'')", '')
rep(":S.via==='groq'?'Groq':(S.model||'')", ":''")
words("S.via=S.via||'gemini'", "S.via=S.via||'free'")
words("/^(gemini|groq|smart|local|free)$/", "/^free$/")
rep('tmAdd("s",en,vi,"","","gemini")', 'tmAdd("s",en,vi,"","","free")')
# the diary of the app: what is written there is what happens
for a, b in ((', không gửi AI chỉnh', ''), (', không gửi AI', ', không dịch lại'), (', không cần AI', ''), (', không tốn lượt AI', ''), (', không có mã AI để chỉnh', ''), (', không chờ AI', ''),
             ('rồi mới gửi AI', 'rồi mới dịch'), ('không khớp kho: gửi AI', 'không khớp kho: dịch'), ('chưa có trong kho, gửi AI', 'chưa có trong kho, dịch'), ('gửi AI dịch luôn', 'dịch luôn'), (' (không gửi AI)', ''),
             ('trả lời sau AI', 'trả lời sau'), ('câu này dịch bằng AI', 'câu này iPhone tự dịch')):
    if a in t: t = t.replace(a, b)
