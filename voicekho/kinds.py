"""One-off check (09/12/2026): how much of a game's kho dịch chung is screen text (kind 'z': menus, tabs, labels) and
how many lines look like mission objectives. Prints counts and samples, writes nothing."""
import sys, json, gzip, re, urllib.request, urllib.parse, collections, random
G = sys.argv[1]
UA = {'User-Agent': 'HongSub-voicekho/1.0'}
def get(u): return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=300).read()
m = json.loads(get('https://honggame.store/wp-json/hgs-sub/v1/tm/file?game=' + urllib.parse.quote(G)))
rows = []
for p in m.get('parts', []):
    raw = get(p['u'])
    try: raw = gzip.decompress(raw)
    except OSError: pass
    rows += json.loads(raw.decode('utf-8'))
print('rows', len(rows))
c = collections.Counter((r[0], bool(r[6])) for r in rows); print('kind/locked', dict(c))
z = [r for r in rows if r[0] == 'z']
print('screen labels (z):', len(z), ' locked:', sum(1 for r in z if r[6]))
OBJ = re.compile(r'^(Go to|Get to|Find|Follow|Kill|Take out|Lose the|Return to|Pick up|Collect|Escape|Drive|Head to|Meet|Steal|Deliver|Enter|Reach|Wait for|Get in|Destroy|Defend|Protect|Chase|Search|Use|Hack|Rob|Evade|Leave|Climb|Park|Talk to)\b', re.I)
obj = [r for r in rows if OBJ.search(r[1] or '') and len(r[1]) < 90]
print('objective-like lines:', len(obj), ' kinds', dict(collections.Counter(r[0] for r in obj)))
MENU = ['Map', 'Brief', 'Stats', 'Settings', 'Game', 'Online', 'Friends', 'Info', 'Gallery', 'Store', 'Resume', 'Pause', 'Inventory', 'Weapons', 'Missions', 'Objectives', 'Contacts', 'Phone', 'Waypoint', 'Legend', 'Controls', 'Audio', 'Display', 'Graphics', 'Save', 'Load', 'Quit Game', 'Back', 'Select', 'Confirm']
idx = collections.defaultdict(list)
for r in rows: idx[(r[1] or '').strip().lower()].append(r)
print('common menu words in store:', {w: [(x[0], x[2]) for x in idx.get(w.lower(), [])][:2] for w in MENU})
random.seed(1)
print('--- sample z:'); [print('  ', json.dumps(r[:3], ensure_ascii=False)) for r in random.sample(z, min(40, len(z)))]
print('--- sample objectives:'); [print('  ', json.dumps(r[:3], ensure_ascii=False)) for r in random.sample(obj, min(25, len(obj)))]
