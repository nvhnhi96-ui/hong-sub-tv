"""From pc/web.html: the app's reader (hsocr.js) and its text clean-up (post.js: low-confidence lines left out,
spacing, the English word fixes) so the benchmark reads exactly like the app. Usage: prep_web.py <repo> <workdir>"""
import sys, os
repo, wd = sys.argv[1], sys.argv[2]
L = open(os.path.join(repo, 'pc/web.html'), encoding='utf-8').read().split('\n')
def find(pred, start=0):
    return next(i for i in range(start, len(L)) if pred(L[i]))
s = find(lambda l: l.startswith('/* Hóng Sub: đọc chữ ngay trên máy'))
e = find(lambda l: l.strip() == '})();', find(lambda l: l.startswith('window.HsOcr={'), s))
open(os.path.join(wd, 'hsocr.js'), 'w', encoding='utf-8').write('\n'.join(L[s:e + 1]))
a = find(lambda l: l.startswith('var DICT_MORE='))
b = find(lambda l: l == '}', find(lambda l: l.startswith('function dictFix(')))
w0 = find(lambda l: l.startswith('var SHORTW='))
w1 = find(lambda l: l == '}', find(lambda l: l.startswith('function wordy(')))
words = os.path.join(repo, 'presets/words-en.txt')
pre = """var fs=require('fs');var LG=function(){return 'en';};var log=function(){};
var DICT={common:{},rare:{},fixes:0};var into=DICT.common;
fs.readFileSync(%r,'utf8').split('\\n').forEach(function(w){ if(!w) return; if(w[0]==='#'){ if(w==='#rare') into=DICT.rare; return; } into[w]=1; });
""" % words
post = """
function letters(t){ return (t.match(/[A-Za-zÀ-ÖØ-öø-ÿĀ-žẞß]/g)||[]).length; }
function appText(lines){
  var L=lines.filter(function(l){ return (l.c==null||l.c>=0.6)&&letters(l.t)>=3&&wordy(l.t)>=0.6; });
  var ls=L.map(function(l){ var t=l.t; if((t.match(/[A-Za-z,.]-(?=[A-Za-z])/g)||[]).length>=2) t=t.replace(/([A-Za-z,.])-(?=[A-Za-z])/g,'$1 ').replace(/(^|\\s)-(?=[A-Za-z])/g,'$1');
      return t.replace(/^([A-Z][\\w .'-]{0,24}):(?=[A-Za-z])/,'$1: ').replace(/([.!?,;])(?=[A-Za-z])/g,'$1 ').replace(/\\s+/g,' ').trim(); });
  DICT.fixes=0; return dictFix(ls.join(' '));
}
var f=process.argv[2], R=JSON.parse(fs.readFileSync(f,'utf8'));
Object.keys(R.items).forEach(function(k){ var it=R.items[k]; it.app=it.lines?appText(it.lines):null; });
fs.writeFileSync(f,JSON.stringify(R));
console.log('post',f,Object.keys(R.items).length);
"""
open(os.path.join(wd, 'post.js'), 'w', encoding='utf-8').write(pre + '\n'.join(L[a:b + 1]) + '\n' + '\n'.join(L[w0:w1 + 1]) + post)
print('hsocr.js and post.js written')
