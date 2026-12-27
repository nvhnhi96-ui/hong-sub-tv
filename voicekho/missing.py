# Read-only (27/12/2026, owner: "lấy file dịch chung mới của GTA 6 về làm giọng đọc"): find every line of the game's
# current kho that has NO clip in the shared voice store, so a fill-up run voices only those lines.
# Only GET requests: writes nothing to the kho or the voice store.
#   python missing.py dump  "<game>" all.json          the kho once, with counts (speaker, gender, line breaks)
#   python missing.py check all.json <part> <parts>    GET /a/<game>/<h> for every parts-th line, writes miss-<part>.json
#   python missing.py merge all.json                   lines.json = missing dialogue lines in story order (for lines_run)
import json, os, re, sys, time, glob, urllib.request, urllib.parse, urllib.error
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(__file__))
import build
PRON = re.compile(r"\b(i|i'm|i'll|i've|you|you're|we|we're|me|my|your|our|us|he|she|they|it's|don't|can't|gonna|yeah|hey|man|what|why|how|let's)\b", re.I)
def spoken(x):
    en = x['en'].strip(); w = en.split()
    if len(w) < 3 or en.isupper(): return False
    caps = sum(1 for t in w if t[:1].isupper()) / len(w)
    if caps > 0.6 and not re.search(r'[.?!,…]$', en): return False
    return bool(PRON.search(en)) or bool(re.search(r'[.?!…]["\']?$', en))
def dialogue(x): return bool(x['who']) or spoken(x)

def dump(game, out):
    raw = {'rows': 0, 'vi_breaks': 0, 'en_breaks': 0, 'same_breaks': 0}
    after = 0
    while True:          # raw rows once, only to count line breaks (the store keys a clip by the text with spaces collapsed)
        u = build.KHO_CF + '/gh/lines?n=10000&after=%d&game=%s' % (after, urllib.parse.quote(game))
        b = json.load(urllib.request.urlopen(urllib.request.Request(u, headers={'Authorization': 'Bearer ' + build.token('hongsub-kho'), **build.UA}), timeout=120))
        for _id, en, vi, who, gd in b['r']:
            raw['rows'] += 1; ve = '\n' in (vi or ''); ee = '\n' in (en or '')
            raw['vi_breaks'] += ve; raw['en_breaks'] += ee; raw['same_breaks'] += ve and ee and (vi.count('\n') == en.count('\n'))
        after = b['last']
        if not b['more']: break
    print('RAW', json.dumps(raw))
    lines = build.kho_lines(game)
    json.dump({'game': game, 'lines': lines}, open(out, 'w', encoding='utf-8'), ensure_ascii=False)
    print('KHO', json.dumps({'lines': len(lines), 'who': sum(1 for x in lines if x['who']), 'gd': sum(1 for x in lines if x['gd']),
          'spoken': sum(1 for x in lines if spoken(x)), 'dialogue': sum(1 for x in lines if dialogue(x)),
          'hint': Counter(build.hint(x) for x in lines)}))
    print('gd values:', json.dumps(Counter(x['gd'] for x in lines).most_common(10), ensure_ascii=False))
    print('speakers:', len({x['who'] for x in lines if x['who']}), json.dumps(Counter(x['who'] for x in lines if x['who']).most_common(25), ensure_ascii=False))

def has(game, vi):
    u = build.STORE + '/a/' + urllib.parse.quote(game) + '/' + build.lhash(vi)
    for k in range(4):
        try:
            r = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'HongSub-check/1.0'}), timeout=20); r.read(64); r.close(); return 1
        except urllib.error.HTTPError as e:
            if e.code == 404: return 0
        except Exception: pass
        time.sleep(1 + 3 * k)
    return -1

def check(src, part, parts):
    d = json.load(open(src, encoding='utf-8')); game, lines = d['game'], d['lines']
    idx = list(range(part, len(lines), parts)); t0 = time.time(); res = {}
    with ThreadPoolExecutor(10) as ex:
        for k, (i, v) in enumerate(zip(idx, ex.map(lambda i: has(game, lines[i]['vi']), idx))):
            res[i] = v
            if k % 5000 == 4999: print(' checked', k + 1, '/', len(idx), 'missing', sum(1 for x in res.values() if x == 0), '%.0fs' % (time.time() - t0))
    err = [i for i, v in res.items() if v < 0]
    for i in err: res[i] = has(game, lines[i]['vi'])          # one more slow try for errors
    miss = sorted(i for i, v in res.items() if v == 0); bad = sorted(i for i, v in res.items() if v < 0)
    json.dump({'miss': miss, 'err': bad}, open('miss-%d.json' % part, 'w'))
    print('PART', part, json.dumps({'checked': len(idx), 'missing': len(miss), 'errors': len(bad), 'sec': round(time.time() - t0)}))

def merge(src):
    d = json.load(open(src, encoding='utf-8')); lines = d['lines']; miss, err = [], []
    for f in glob.glob('**/miss-*.json', recursive=True):
        m = json.load(open(f)); miss += m['miss']; err += m['err']
    miss = sorted(set(miss)); M = [lines[i] for i in miss]; D = [x for x in M if dialogue(x)]
    json.dump(D, open('lines.json', 'w', encoding='utf-8'), ensure_ascii=False)
    print('MISSING', json.dumps({'kho_lines': len(lines), 'missing': len(M), 'errors': len(err), 'missing_dialogue': len(D),
          'missing_who': sum(1 for x in M if x['who']), 'missing_gd': sum(1 for x in M if x['gd']),
          'dialogue_hint': Counter(build.hint(x) for x in D)}))
    print('DIALOGUE SAMPLE:'); [print('  D|', x['who'][:20], '|', x['gd'], '|', x['en'][:80], '|', x['vi'][:80]) for x in D[::max(1, len(D) // 60)][:60]]
    O = [x for x in M if not dialogue(x)]
    print('OTHER SAMPLE:'); [print('  O|', x['en'][:80], '|', x['vi'][:80]) for x in O[::max(1, len(O) // 30)][:30]]

if __name__ == '__main__':
    a = sys.argv[1:]
    if a[0] == 'dump': dump(a[1], a[2])
    elif a[0] == 'check': check(a[1], int(a[2]), int(a[3]))
    else: merge(a[1])
