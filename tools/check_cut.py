#!/usr/bin/env python3
"""Something cut out of a page that the page still uses: the check run by ios/store_page.py (step 9) on every build.

16/12/2026: iPhone builds 1196-1200 reached customers with gdConfirm() cut out of the page by ios/store_page.py
("Can't find variable: gdConfirm" from the third line of the shared store), and commit 8d50040 fixed another of the
same kind (cfFirst, psGamesFetch). store_page.py step 8 only compares function declarations and their calls; this
looks at everything the full page declares and the cut page may still need:

  1. names: `function`, `var`, `let`, `const` and `class` declarations, anywhere in the scripts. A name is reported
     when the cut page has FEWER declarations of it than the full page AND MORE places that use it without a
     declaration in reach (a declaration at the top level of any script, or anywhere inside the same top-level
     block, e.g. the same (function(){ ... })()). The same count is made on the full page first, so the browser's own
     globals, names given by the native apps (window.HSIOS ...) and loose code count the same on both sides and are
     never reported. `typeof name` (a guarded use) is not a use.
  2. element ids: an id that the full page has (in its markup, or written by its scripts as id="..." / .id='...')
     and the cut page has nowhere, still looked up in the cut page as $('id').something, getElementById('id').something
     or querySelector('#id...').something, i.e. used without a check that the element is there (that throws a
     TypeError on the phone). A guarded look-up ($('id')&&..., var e=$('id'); if(e) ...) is not reported.

The scripts are read with comments removed and the text of quotes, templates and regular expressions blanked, so
names inside text or comments do not count.

Usage: python3 tools/check_cut.py <full page.html> <cut page.html> [--allow name,name] [--show]
       (a <script src="x.js"> next to the page is read too: pc/app/index.html with pc/app/desk.js)
Exit 1 and one line per problem when something is found."""
import pathlib, re, sys
from collections import Counter

IDENT = re.compile(r'[A-Za-z_$][\w$]*')
KEYWORDS = set('''break case catch class const continue debugger default delete do else export extends finally for
function if import in instanceof let new return super switch this throw try typeof var void while with yield await
async of null true false undefined arguments eval static get set'''.split())


# ---------------------------------------------------------------- the page: its scripts
def scripts(html, base=None):
    """the text of every script of the page, in order: inline ones, and <script src="local.js"> read from `base`"""
    out = []
    for m in re.finditer(r'<script\b([^>]*)>([\s\S]*?)</script\s*>', html, re.I):
        attrs, body = m.group(1), m.group(2)
        ty = re.search(r'\btype\s*=\s*["\']?([^"\'\s>]+)', attrs, re.I)
        if ty and ty.group(1).lower() not in ('text/javascript', 'module', 'application/javascript'):
            continue
        src = re.search(r'\bsrc\s*=\s*["\']([^"\']+)["\']', attrs, re.I)
        if src:
            s = src.group(1)
            if base and not re.match(r'[a-z]+:|//', s, re.I) and (base / s).is_file():
                out.append((base / s).read_text(encoding='utf-8'))
            continue
        out.append(body)
    return out


def markup_and_scripts(html):
    """(markup with every <script>/<style> inside blanked, the page)"""
    mask = re.sub(r'(<(script|style)\b[^>]*>)([\s\S]*?)(</\2\s*>)', lambda m: m.group(1) + ' ' * len(m.group(3)) + m.group(4), html, flags=re.I)
    mask = re.sub(r'<!--[\s\S]*?-->', lambda m: ' ' * len(m.group(0)), mask)
    return mask, html


# ---------------------------------------------------------------- a small JavaScript reader
def lex(js):
    """(nc, bl): the script with comments made spaces (nc) and also the inside of quotes, templates and regular
    expressions made spaces (bl). Same length and same line breaks as the script, so a place in one is a place in all."""
    n = len(js)
    nc, bl = list(js), list(js)
    i = 0
    last, word = '', ''
    stack = []      # template literals we are inside of: the brace depth of the ${ } we are in
    ident = lambda ch: ch.isalnum() or ch in '_$'

    def blank(a, b, both):
        for k in range(a, b):
            if js[k] != '\n':
                bl[k] = ' '
                if both:
                    nc[k] = ' '

    def template(i):
        """i: just after a ` (or after the } ending a ${ }): read template text to its end or the next ${"""
        j = i
        while j < n:
            c = js[j]
            if c == '\\':
                j += 2; continue
            if c == '`':
                blank(i, j, False); return j + 1, False
            if c == '$' and j + 1 < n and js[j + 1] == '{':
                blank(i, j, False); return j + 2, True
            j += 1
        blank(i, n, False)
        return n, False

    while i < n:
        c = js[i]
        two = js[i:i + 2]
        if two == '/*':
            e = js.find('*/', i + 2); e = n if e < 0 else e + 2
            blank(i, e, True); i = e; continue
        if two == '//':
            e = js.find('\n', i); e = n if e < 0 else e
            blank(i, e, True); i = e; continue
        if c in '"\'':
            j = i + 1
            while j < n and js[j] != c and js[j] != '\n':
                j += 2 if js[j] == '\\' else 1
            blank(i + 1, min(j, n), False)
            i = j + 1; last = c; word = ''; continue
        if c == '`':
            i, sub = template(i + 1)
            if sub:
                stack.append(0)
            last = '`'; word = ''; continue
        if stack and c == '{':
            stack[-1] += 1
        elif stack and c == '}':
            if stack[-1] == 0:
                stack.pop()
                i, sub = template(i + 1)
                if sub:
                    stack.append(0)
                last = '`'; word = ''; continue
            stack[-1] -= 1
        if c == '/' and (last == '' or last in '(,=:[!&|?{};+-*%<>~^' or word in ('return', 'typeof', 'case', 'in', 'of', 'delete', 'void', 'throw', 'new', 'else', 'do', 'yield', 'await')):
            j, cls = i + 1, False
            while j < n and js[j] != '\n':
                if js[j] == '\\':
                    j += 2; continue
                if js[j] == '[': cls = True
                elif js[j] == ']': cls = False
                elif js[j] == '/' and not cls: break
                j += 1
            blank(i + 1, min(j, n), False)
            i = j + 1; last = '/'; word = ''; continue
        if not c.isspace():
            word = (word + c if i and ident(js[i - 1]) else c) if ident(c) else ''
            last = c
        i += 1
    return ''.join(nc), ''.join(bl)


def blocks(bl):
    """for every place of the script, the number of the top-level { } block it is in (0: the top level itself)"""
    region, depth, cur, nb = [0] * len(bl), 0, 0, 0
    for k, c in enumerate(bl):
        if c == '{':
            if depth == 0:
                nb += 1; cur = nb
            depth += 1
        region[k] = cur if depth > 0 else 0
        if c == '}':
            depth = max(0, depth - 1)
            if depth == 0:
                cur = 0
    return region


def _close(bl, k, o, c):
    """index of the bracket closing the one opened at k"""
    d = 0
    for j in range(k, len(bl)):
        if bl[j] == o: d += 1
        elif bl[j] == c:
            d -= 1
            if d == 0:
                return j
    return len(bl)


def _names_in(s):
    return [m.group(0) for m in IDENT.finditer(s) if m.group(0) not in KEYWORDS]


def declarations(bl):
    """[(name, place, is it a parameter or a declared name)] of one script (generous: more is safer)"""
    out = []
    for m in re.finditer(r'(?<![\w$.])function\s*\*?\s*([A-Za-z_$][\w$]*)?\s*\(', bl):
        if m.group(1):
            out.append((m.group(1), m.start(1)))
        p = m.end() - 1
        q = _close(bl, p, '(', ')')
        for nm in _names_in(re.sub(r'=[^,]*', '', bl[p + 1:q])):
            out.append((nm, p + 1))
    for m in re.finditer(r'(?:[{,]|(?<![\w$])(?:get|set|async|static))\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(([^()]*)\)\s*\{', bl):
        if m.group(1) not in KEYWORDS:          # a method { name(a, b){ ... } }: its parameters
            for nm in _names_in(re.sub(r'=[^,]*', '', m.group(2))):
                out.append((nm, m.start(2)))
    for m in re.finditer(r'(?<![\w$.])class\s+([A-Za-z_$][\w$]*)', bl):
        out.append((m.group(1), m.start(1)))
    for m in re.finditer(r'(?<![\w$.])catch\s*\(([^)]*)\)', bl):
        for nm in _names_in(m.group(1)):
            out.append((nm, m.start(1)))
    for m in re.finditer(r'([A-Za-z_$][\w$]*)\s*=>', bl):
        out.append((m.group(1), m.start(1)))
    for m in re.finditer(r'\(([^()]*)\)\s*=>', bl):
        for nm in _names_in(re.sub(r'=[^,]*', '', m.group(1))):
            out.append((nm, m.start(1)))
    n = len(bl)
    for m in re.finditer(r'(?<![\w$.])(?:var|let|const)\s+', bl):
        k = m.end()
        while k < n:
            while k < n and bl[k] in ' \t\r\n':
                k += 1
            if k < n and bl[k] in '{[':                      # destructuring: every name inside counts
                e = _close(bl, k, bl[k], '}' if bl[k] == '{' else ']')
                for nm in _names_in(bl[k:e]):
                    out.append((nm, k))
                k = e + 1
            else:
                mm = IDENT.match(bl, k)
                if not mm:
                    break
                out.append((mm.group(0), k)); k = mm.end()
            while k < n and bl[k] in ' \t\r':
                k += 1
            if k < n and bl[k] == '=' and bl[k + 1:k + 2] != '=':   # skip the value, to the next "," at this level
                d, k = 0, k + 1
                while k < n:
                    c = bl[k]
                    if c in '([{': d += 1
                    elif c in ')]}':
                        if d == 0: break
                        d -= 1
                    elif d == 0 and c in ',;': break
                    elif d == 0 and c == '\n' and not re.match(r'\s*[,.+\-*/?:|&=]', bl[k + 1:k + 40]) and not re.search(r'[,(=+\-*/?:|&{\[]\s*$', bl[max(0, k - 40):k]):
                        break
                    k += 1
            if k < n and bl[k] == ',':
                k += 1; continue
            break
    return out


class Page:
    def __init__(self, html, base=None):
        self.html = html
        self.js = []          # [(nc, bl, region, {name: [places]})]
        self.glob = Counter()     # names declared at the top level of some script
        self.decl = Counter()     # every declaration of a name
        for src in scripts(html, base):
            nc, bl = lex(src)
            reg = blocks(bl)
            d = {}
            for nm, k in declarations(bl):
                d.setdefault(nm, []).append(k)
                self.decl[nm] += 1
                if reg[k] == 0:
                    self.glob[nm] += 1
            uses = {}
            for mm in re.finditer(r'(?<![\w$])(?:(?<=\.\.\.)|(?<!\.))[A-Za-z_$][\w$]*', bl):
                uses.setdefault(mm.group(0), []).append(mm.start())
            self.js.append((nc, bl, reg, d, uses))
        mask = markup_and_scripts(html)[0]
        self.ids = set(re.findall(r'\bid\s*=\s*["\']?([\w-]+)', mask))
        for nc, bl, reg, d, uses in self.js:        # ids that the scripts write themselves
            self.ids |= set(re.findall(r'\bid\s*=\s*\\?["\']([\w-]+)', nc))
            self.ids |= set(re.findall(r'\.id\s*=\s*["\']([\w-]+)["\']', nc))
            self.ids |= set(re.findall(r'setAttribute\(\s*["\']id["\']\s*,\s*["\']([\w-]+)', nc))

    def loose_uses(self, name):
        """places in the scripts that use `name` with no declaration of it in reach: [(script, place)]"""
        out = []
        for si, (nc, bl, reg, d, uses) in enumerate(self.js):
            mine = set(d.get(name, []))
            here = {reg[k] for k in mine}
            for k in uses.get(name, ()):
                end = k + len(name)
                if k in mine:
                    continue
                before = bl[max(0, k - 30):k]
                if re.search(r'(?<![\w$])typeof\s*\(?\s*$', before):
                    continue                     # guarded: typeof name
                if re.search(r'[{,]\s*$', before) and re.match(r'\s*:', bl[end:end + 10]):
                    continue                     # a key of an object { name: ... }
                if re.search(r'(?<![\w$])(?:function|class)\s*\*?\s*$', before):
                    continue
                if re.search(r'(?:[{,]|(?<![\w$])(?:get|set|async|static))\s*\*?\s*$', before) and re.match(r'\s*\([^()]*\)\s*\{', bl[end:end + 200]):
                    continue                     # a method of an object or class { name(){ ... } }
                if self.glob[name] or reg[k] in here and reg[k] != 0:
                    continue
                out.append((si, k))
        return out


def check(full_html, cut_html, allow=(), full_base=None, cut_base=None):
    """problems (lines of text): what the cut page lost that it still uses"""
    F, C = Page(full_html, full_base), Page(cut_html, cut_base)
    allow = set(allow)
    problems = []
    for name in sorted(n for n in F.decl if C.decl[n] < F.decl[n] and n not in allow and n not in KEYWORDS):
        uc = C.loose_uses(name)
        if len(uc) > len(F.loose_uses(name)):
            si, k = uc[0]
            nc = C.js[si][0]
            problems.append('%s was cut (declared %d times in the full page, %d here) but is still used here without it (%d places): ...%s...'
                            % (name, F.decl[name], C.decl[name], len(uc), nc[max(0, k - 80):k + 60].replace('\n', ' ')))
    gone = F.ids - C.ids
    seen = set()
    look = re.compile(r'''(?:(?<![\w$.])\$|getElementById|querySelector)\(\s*(["'])#?([\w-]+)[^"']*\1\s*\)(\s*(?:\.(?!\.)|\[))''')
    for si, (nc, bl, reg, d, uses) in enumerate(C.js):
        for m in look.finditer(nc):
            el = m.group(2)
            q = m.group(0)
            if q.startswith('querySelector') and not re.match(r'querySelector\(\s*["\']#', q):
                continue
            if el in gone and el not in allow and el not in seen:
                seen.add(el)
                k = m.start()
                problems.append('element #%s was cut from the page but the page still uses it without checking it is there: ...%s...'
                                % (el, nc[max(0, k - 80):k + 80].replace('\n', ' ')))
    return problems


def main(argv):
    args = [a for a in argv if not a.startswith('--')]
    allow = set()
    for a in argv:
        if a.startswith('--allow='):
            allow |= set(x for x in a[8:].split(',') if x)
    if len(args) != 2:
        print(__doc__); return 2
    fp, cp = pathlib.Path(args[0]), pathlib.Path(args[1])
    probs = check(fp.read_text(encoding='utf-8'), cp.read_text(encoding='utf-8'), allow, fp.parent, cp.parent)
    for p in probs:
        print('check_cut: ' + p)
    if probs:
        print('check_cut: %d problem(s): %s lost something it still uses' % (len(probs), cp)); return 1
    print('check_cut: OK (%s against %s)' % (cp, fp)); return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
