#!/usr/bin/env python3
"""honggame.store/hong-sub: the content of the WordPress page that carries the Hóng Sub web app.

Paste only the artifact webpage-<commit> of a green run of .github/workflows/test.yml (Actions › Tests) for that commit.
GitHub Actions does NOT publish this page. After a change to pc/shell.html, pc/web.html or pc/desk.js is on main,
build the content here and save it as the content of page 13959 (template page-blank.php), for example from a browser
signed in to WP admin:  POST /wp-json/wp/v2/pages/13959  {"content": <this file>}  with the X-WP-Nonce header.
Try it first on a draft page with the same template (?page_id=<draft>&preview=true), then save the real page.

The page is one "wp:html" block:
  the font link, one <style> (the web page's styles, the app layout's styles, the "giao diện gọn" styles, then
  pc/web-onsite.css: how the app sits inside the shop's theme), the app's markup (class "hs hs-app", an <h1> for
  search engines, the page title as <h2>), the guide under the app (from pc/web.html, in <div class="hs-gw">), and
  ONE script file given as a data: address (the engine's scripts and pc/desk.js joined): an inline script this long
  made the site's firewall drop the page, and the site's cache plugin must not touch it (data-no-optimize).
No empty lines anywhere (WordPress would put <p> there) and no "html,body{...}" rules (they are for the app's own window).

10/12/2026: checked against the page as it was live (made from commit c2d3e34): styles, markup and script came out the same,
letter for letter; the guide differed by one empty line.

Usage: python3 tools/build_webpage.py [out.txt]      (prints the SHA-256 of what it wrote)"""
import base64, hashlib, pathlib, re, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
shell = (ROOT / 'pc' / 'shell.html').read_text(encoding='utf-8')
web = (ROOT / 'pc' / 'web.html').read_text(encoding='utf-8')
desk = (ROOT / 'pc' / 'desk.js').read_text(encoding='utf-8')
onsite = (ROOT / 'pc' / 'web-onsite.css').read_text(encoding='utf-8')


def between(s, a, b, start=0):
    i = s.index(a, start) + len(a)
    return s[i:s.index(b, i)]


def no_blank(s):
    return '\n'.join(l for l in s.split('\n') if l != '')


web_css = between(web, '<style>', '</style>')
shell_css = between(shell, '<style>', '</style>', shell.index('/*WEBCSS*/'))
look = '\n' + between(shell, '<style id="hsLook">', '</style>') if '<style id="hsLook">' in shell else ''
css = '\n'.join(l for l in (web_css + '\n' + shell_css + look).split('\n') if l != '' and not l.startswith('html,body{'))

body = shell[shell.index('<div class="hs" id="hs">'):shell.index('<!--ENGINE-->')]
if body.count('<h1 id="dkTitle">') != 1:
    sys.exit('tools/build_webpage.py: the page title (<h1 id="dkTitle">) is not where it was: look at pc/shell.html')
body = body.replace('<div class="hs" id="hs">', '<div class="hs hs-app" id="hs">\n  <h1 class="hs-sr">Hóng Sub: dịch phụ đề game sang tiếng Việt</h1>', 1)
body = re.sub(r'<h1 id="dkTitle">([\s\S]*?)</h1>', r'<h2 id="dkTitle">\1</h2>', body, count=1)
body = no_blank(body) + '\n'

g0 = web.index('<section class="hs-guide"')
guide = '<div class="hs-gw">' + no_blank(web[g0:web.index('</section>', g0) + 10]) + '</div>\n'

engine = re.findall(r'<script>([\s\S]*?)</script>', web)
js = '\n;\n'.join(engine) + '\n;\n' + desk

page = ('<!-- wp:html -->\n'
        '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800&display=swap">\n'
        '<style>\n' + css + '\n' + onsite + '</style>\n' + body + guide
        + '<script data-no-optimize="1" data-no-defer="1" data-cfasync="false" src="data:text/javascript;charset=utf-8;base64,'
        + base64.b64encode(js.encode('utf-8')).decode() + '"></script>\n<!-- /wp:html -->')
for bad in ('\n\n', '</script>\n<script', '<body'):
    if bad in page.split('base64,')[0]:
        sys.exit('tools/build_webpage.py: unexpected %r in the page' % bad)
out = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'wp' / 'hong-sub-page.txt'
out.write_text(page, encoding='utf-8')
print(out, len(page), hashlib.sha256(page.encode('utf-8')).hexdigest())
