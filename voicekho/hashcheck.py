# Read-only (27/12/2026): the owner's new GTA VI Excel, as hashes only (the repository is public, so no text): the
# first 16 hex of SHA-256 of each different Vietnamese line, the same key the app and the voice store use.
#   kho      write kho.txt: the hashes of the live kho's GTA VI lines
#   check P N GET /a/<game>/<h> for every N-th hash from P: writes noclip-P.txt
#   merge    noclip.txt, notkho.txt (hashes only) + counts
import gzip, glob, json, os, sys, time, urllib.request, urllib.parse, urllib.error
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(__file__))
import build
game = 'grand theft auto vi'
HS = gzip.open(os.path.join(os.path.dirname(__file__), 'hashes27.txt.gz'), 'rt').read().split()
def has(h):
    u = build.STORE + '/a/' + urllib.parse.quote(game) + '/' + h
    for k in range(4):
        try: r = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'HongSub-check/1.0'}), timeout=20); r.read(64); r.close(); return 1
        except urllib.error.HTTPError as e:
            if e.code == 404: return 0
        except Exception: pass
        time.sleep(1 + 3 * k)
    return -1
a = sys.argv[1:]
if a[0] == 'kho':
    K = build.kho_lines(game); open('kho.txt', 'w').write('\n'.join(sorted({build.lhash(x['vi']) for x in K})) + '\n'); print('kho lines', len(K))
elif a[0] == 'check':
    p, n = int(a[1]), int(a[2]); mine = HS[p::n]; t0 = time.time()
    with ThreadPoolExecutor(10) as ex: R = list(ex.map(has, mine))
    bad = [h for h, r in zip(mine, R) if r < 0]
    for h in bad: R[mine.index(h)] = has(h)
    open('noclip-%d.txt' % p, 'w').write('\n'.join(h for h, r in zip(mine, R) if r == 0) + '\n')
    print('PART', p, json.dumps({'checked': len(mine), 'noclip': sum(1 for r in R if r == 0), 'err': sum(1 for r in R if r < 0), 'sec': round(time.time() - t0)}))
else:
    kho = set(open(glob.glob('**/kho.txt', recursive=True)[0]).read().split())
    nc = set(); [nc.update(open(f).read().split()) for f in glob.glob('**/noclip-*.txt', recursive=True)]
    nk = [h for h in HS if h not in kho]
    os.makedirs('out27', exist_ok=True)
    open('out27/noclip.txt', 'w').write('\n'.join(sorted(nc)) + '\n'); open('out27/notkho.txt', 'w').write('\n'.join(nk) + '\n')
    print('COUNTS', json.dumps({'file_lines': len(HS), 'kho_lines': len(kho), 'noclip': len(nc), 'notkho': len(nk), 'noclip_and_notkho': len(nc & set(nk))}))
