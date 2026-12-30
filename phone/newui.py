#!/usr/bin/env python3
"""The Android app with the new look (31/12/2026, shop: "đổi giao diện trước", "dùng bảng mới nhất app để làm giao diện, cần
làm đủ cho iphone, android, ipad, Tab của android"). Run AFTER ios/store_page.py, which starts from the page without it:
   python3 pc/sync_web.py && python3 phone/build_app.py && python3 ios/store_page.py && python3 phone/newui.py
Only the look changes ("android chỉ cần làm lại thay đổi giao diện"): the engine, the customers' settings, the plans stay.
phone/ui: app.js + app.css + more.css + art.js + engine.js (also on the iPhone, ios/khach.py), plan*.{js,css}: Android only."""
import pathlib, re, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent; UI = ROOT / 'phone' / 'ui'
P = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'phone' / 'src' / 'main' / 'assets' / 'app.html'
t = P.read_text(encoding='utf-8'); rd = lambda n: (UI / n).read_text(encoding='utf-8')
if 'window.hsN={' in t: sys.exit('phone/newui.py: the page has the new look already')


def rep(a, b, n=1):
    global t
    if t.count(a) != n: sys.exit('phone/newui.py: expected %d of %r, found %d' % (n, a[:90], t.count(a)))
    t = t.replace(a, b)


t = t.replace('<title>', "<script>try{ window.hsFresh=!localStorage.length; }catch(e){}</script>\n<title>", 1)
rep("steps();\n})();\n</script>", rd('engine.js') + rd('plan_eng.js') + "steps();\n})();\n</script>")
for a, b in (("document.getElementById('hs')||document.body", "window.hsDlgs||document.body"), ("document.querySelector('.hs')||document.body", "window.hsDlgs||document.body"), ("($('hs')||document.body).appendChild(t)", "(window.hsDlgs||document.body).appendChild(t)")):
    if a not in t: sys.exit('phone/newui.py: %r is not there any more' % a)
    t = t.replace(a, b)
# the controller on the screen: the same places as on the iPhone (ios/khach.py keeps the text)
K = (ROOT / 'ios' / 'khach.py').read_text(encoding='utf-8'); a = K.index('# the virtual controller as approved'); b = K.index("# words of the computer's app", a)
n = 0
for line in K[a:b].splitlines():
    if line.startswith('rep(') and 'Úp điện thoại' not in line: exec(line); n += 1
if n < 6: sys.exit('phone/newui.py: the controller lines were not found in ios/khach.py')


# "iPhone" in the skin's own words
def say(s):
    out = []
    for l in s.split('\n'):
        if 'PAD' not in l and '/iPhone' not in l:
            l = re.sub(r"(?<=['>])iPhone|(?<=\\. )iPhone", 'Điện thoại', l); l = l.replace("IP?'Điện thoại':'điện thoại', DTH=IP?'Điện thoại'", "IP?'iPhone':'điện thoại', DTH=IP?'iPhone'").replace('iPhone', 'điện thoại')
        out.append(l)
    return '\n'.join(out)


e = t.rindex('</script>') + 9
t = t[:e] + '<style>\n' + rd('app.css') + rd('more.css') + rd('plan.css') + '</style>\n<script>\n' + rd('art.js') + rd('plan.js') + say(rd('app.js')) + '</script>\n' + t[e:]
P.write_text(t, encoding='utf-8'); print('phone/newui.py: new look in', P, len(t))
