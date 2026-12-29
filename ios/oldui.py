# ios/oldui.py (run by ios/store_page.py): the iPhone app draws its own pages (ios/ui); the engine still reads its settings
# from the controls of the phone page. 29/12/2026 (Apple 2.3.1, 2.5.19: nothing hidden in the app): of that page only the bare
# controls stay (check boxes, lists, sliders, number boxes, and empty boxes the engine writes its state into). Every text,
# picture, link, button face and explanation of the old pages goes, so nothing of them is in the app, shown or not
import html as _h
from html.parser import HTMLParser as _HP
_VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'}
_KEEPA = {'id', 'class', 'type', 'value', 'min', 'max', 'step', 'checked', 'selected', 'disabled', 'hidden', 'multiple', 'rows', 'maxlength', 'playsinline', 'muted', 'autoplay', 'inputmode', 'autocomplete', 'autocapitalize', 'spellcheck', 'width', 'height', 'open', 'style', 'name', 'tabindex', 'role'}


class _N:
    __slots__ = ('tag', 'at', 'kids', 'up')

    def __init__(s, tag, at, up): s.tag, s.at, s.kids, s.up = tag, at, [], up


class _P(_HP):
    def __init__(s): super().__init__(convert_charrefs=False); s.root = s.cur = _N('', [], None)
    def handle_starttag(s, tag, at):
        n = _N(tag, at, s.cur); s.cur.kids.append(n)
        if tag not in _VOID: s.cur = n
    def handle_startendtag(s, tag, at): s.cur.kids.append(_N(tag, at, s.cur))
    def handle_endtag(s, tag):
        c = s.cur
        while c.up is not None and c.tag != tag: c = c.up
        if c.up is not None: s.cur = c.up
    def handle_data(s, d): s.cur.kids.append(d)
    def handle_entityref(s, d): s.cur.kids.append('&%s;' % d)
    def handle_charref(s, d): s.cur.kids.append('&#%s;' % d)


# the parts the new pages take over as they are: the TV steps, the picture with its on-screen controller, the subtitle box
_WHOLE = {'hsTvSec', 'hsStage', 'hsSubBox'}
# boxes the engine fills with texts for the old pages: without the box it writes nothing
_DROP = {'hsPsS1B', 'hsQuick', 'dkAiSum', 'hsGfBar', 'hsFullGames', 'hsGameNow', 'hsTmState', 'hsPlayed', 'hsTmGames', 'hsMainWho', 'hsHocNote', 'hsGlossN', 'hsGlossSeeT', 'hsTvGuide', 'hsPsS3B', 'hsPsS2B', 'hsGfPager'}


def _strip(n, keep_text):
    """what is left of an element: text only inside a list's options (the new pages show those) and in the stage (the picture)"""
    at = dict(n.at); keep_text = keep_text or at.get('id') in _WHOLE; inopt = keep_text or n.tag in ('option', 'optgroup')
    if at.get('id') in _DROP and not keep_text: return ''
    if n.tag == 'svg' and not keep_text: return ''
    inner = ''.join((k if inopt else '') if isinstance(k, str) else _strip(k, keep_text or inopt) for k in n.kids)
    data = any(k.startswith('data-') for k in at)
    if n.tag in ('a', 'img') and 'id' not in at and not keep_text: return inner
    if not keep_text and not at.get('id') and not inner and n.tag not in ('input', 'select', 'textarea', 'option', 'button', 'video', 'canvas'): return ''
    if n.tag == 'button' and not at.get('id') and not data and not keep_text: return ''
    a = ''.join(' ' + k + ('' if v is None else '="%s"' % _h.escape(v, quote=True)) for k, v in n.at if k in _KEEPA or keep_text or k.startswith('data-') and k != 'data-url')
    if n.tag == 'button' and at.get('data-url') and not keep_text: return ''
    return '<%s%s>' % (n.tag, a) + ('' if n.tag in _VOID else inner + '</%s>' % n.tag)


_a = t.rindex('<', 0, t.index('id="hs"')); _d = 0; _b = _a
for _m in re.finditer(r'<(/?)div\b[^>]*>', t[_a:]):
    _d += -1 if _m.group(1) else 1
    if _d == 0: _b = _a + _m.end(); break
if _b - _a < 20000: die('oldui: the page of the phone app was not found')
_old = t[_a:_b]
for _x, _y in (('phụ đề nằm ngay trên hình. Mã TV được điền sẵn khi cài từ máy tính.', 'phụ đề nằm ngay trên hình. Mã TV được điền sẵn khi cài từ iPhone này.'),
               ('phụ đề nằm ngay trên hình. Cài từ máy tính này thì TV tự nối với máy tính, không cần gõ mã.', 'phụ đề nằm ngay trên hình. Cài từ iPhone này thì không cần gõ mã.')):
    if _old.count(_x) != 1: die('oldui: a TV text changed: ' + _x[:50])
    _old = _old.replace(_x, _y)
_p = _P(); _p.feed(_old); _p.close()
_new = ''.join(_strip(k, False) for k in _p.root.kids if not isinstance(k, str))
_ids = set(re.findall(r'\bid="([^"]+)"', t[_a:_b])); _lost = _ids - set(re.findall(r'\bid="([^"]+)"', _new))
print('oldui: the old pages %d -> %d characters, %d ids kept, %d gone' % (_b - _a, len(_new), len(_ids) - len(_lost), len(_lost)))
t = t[:_a] + _new + t[_b:]
