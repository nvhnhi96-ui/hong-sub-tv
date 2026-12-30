"""30/12/2026 (owner: "1 nhân vật sử dụng nhiều giọng đọc, nhân vật nữ có cả giọng đọc nam ... 2 nhân vật chính cũng có giọng khác").
Read only. For every row of tl (GTA VI), which clip the 1.0.846 app plays and in which voice, against the voice the row's
character should have (tlord27: the 27/12 casting table, one voice per character; guessed lines the 27/12 rule).
  1. the clips' voices: the metadata 'who' the store keeps with each clip (Cloudflare API, list keys, read only)
  2. the app's choice (pc/web.html vkFind): role clip (w:<first name>, e:<English key>) when the roles list is found,
     then the row's own wording; no clip: the device voice
  3. a sample of Jason / Lucia / side-character rows: sha256 of the clip in the store (KV value, not the cache), so the
     clip a player's device gets can be compared with it (public: hashes, voice names, counts; no text)
Outputs: counts in the log; out/diag30.json (public); enc/ (encrypted: rows with text, for a listening file)."""
import os, re, sys, json, gzip, time, hashlib, random, urllib.request, urllib.parse
from collections import Counter, defaultdict
D = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D)
import build, doan30
GAME = 'grand theft auto vi'
ACC = '2f783c1080588436ffe258d6c47dc616'
MALE = {'giahuy', 'huuduc', 'tiendat', 'quangminh', 'huuduc_tram', 'tiendat_tre'}

def cf(path, raw=False):
    t = os.environ['CF_TOKEN']
    for k in range(6):
        try:
            r = urllib.request.urlopen(urllib.request.Request('https://api.cloudflare.com/client/v4' + path, headers={'Authorization': 'Bearer ' + t}), timeout=60)
            b = r.read(); return b if raw else json.loads(b)
        except urllib.error.HTTPError as e:
            if e.code in (401, 403, 404): print('CF', path.split('?')[0][-60:], e.code, e.read()[:300]); raise
        except Exception as e: print('  retry', str(e)[:80])
        time.sleep(3 + 5 * k)
    raise RuntimeError('cf ' + path)

def gender(v): return 'm' if v in MALE else ('f' if v else '?')
def rname(w):
    import unicodedata
    s = unicodedata.normalize('NFKD', w or ''); s = re.sub(r'[\u0300-\u036f]', '', s).replace('đ', 'd').replace('Đ', 'd').lower()
    s = re.sub(r'[^a-z0-9]+', ' ', s).strip(); return s.split(' ')[0] if s else ''
def trkey(en): return ''.join(c for c in (en or '').lower() if c.isalnum())

def main():
    out = {}
    # 1. clips' voices
    ns = cf('/accounts/%s/storage/kv/namespaces?per_page=100' % ACC)['result']
    print('KV namespaces', [n['title'] for n in ns])
    vn = [n for n in ns if 'voice' in n['title'].lower()]
    if len(vn) != 1: raise SystemExit('voice namespace not found')
    NS = vn[0]['id']; who = {}; cur = ''; pre = 'a:' + GAME + ':'
    while True:
        j = cf('/accounts/%s/storage/kv/namespaces/%s/keys?limit=1000&prefix=%s%s' % (ACC, NS, urllib.parse.quote(pre), '&cursor=' + cur if cur else ''))
        for k in j['result']:
            m = k.get('metadata') or {}; who[k['name'][len(pre):]] = (m.get('who') or '', m.get('by') or '')
        cur = (j.get('result_info') or {}).get('cursor') or ''
        if not cur: break
    print('CLIPS', len(who), json.dumps(Counter(w for w, b in who.values()).most_common(30)))
    out['clips by who'] = dict(Counter(w for w, b in who.values()))
    # the roles list the app asks for
    g = json.loads(build.get(build.STORE + '/g?game=' + urllib.parse.quote(GAME) + '&t=%d' % time.time()))
    hv = build.lhash('#vai|%s' % g.get('at')); roles_ok = hv in who
    print('ROLES LIST at', g.get('at'), 'present' if roles_ok else 'MISSING (the app finds no role clip)')
    idx = json.load(gzip.open(os.path.join(D, 'vai27idx.json.gz')))['r']
    out['roles list present'] = roles_ok; out['roles list wordings'] = len(idx)
    # 2. rows
    f = gzip.open(os.path.join(D, 'tlord27.bin.gz'), 'rb'); hd = json.loads(f.readline()); m = f.read()
    vo = lambda o: hd['v'][m[2 * (o - 1)]]
    T = doan30.lines(True); print('tl rows', len(T))
    st = defaultdict(Counter); per = defaultdict(Counter); samp = defaultdict(list); rows = []
    for o, en, vi, w, gd in T:
        if not (1 <= o <= hd['n']): continue
        vi = build.norm(vi)
        if len(vi) < 2: continue
        v = vo(o); w = (w or '').strip()
        if v != 'quangminh': want = v; grp = 'Jason' if w == 'Jason Duval' else 'Lucia' if w == 'Lucia Caminos' else 'named side'
        elif w == 'Jason Duval': want, grp = 'giahuy', 'Jason guessed'
        elif w == 'Lucia Caminos': want, grp = 'baotrang', 'Lucia guessed'
        else: want, grp = 'quangminh', 'guessed other'
        h = build.lhash(vi); rk = []
        if h in idx:
            for k in ('w:' + rname(w), 'e:' + trkey(en)):
                if k.endswith(':'): continue
                rh = build.lhash(vi + '\u241f' + k)
                if rh[:8] in idx[h] and rh in who: rk.append(rh)
        for mode in ('now', 'roles list back'):
            c = (rk[0] if rk and (mode != 'now' or roles_ok) else None) or (h if h in who else None)
            pv = who[c][0] if c else 'DEVICE VOICE'
            s = st[mode + ' | ' + grp]; s['rows'] += 1
            if pv == 'DEVICE VOICE': s['no clip: device voice'] += 1
            elif pv == want: s['right voice'] += 1
            elif gender(pv) == gender(want): s['other voice, same gender'] += 1
            elif pv in ('', 'M', 'F', 'J', 'L', 'U'): s['old 16-20/12 clip (' + (pv or '?') + ')'] += 1
            else: s['other gender'] += 1
            if mode == 'now': per[w][pv] += 1
        rows.append((o, grp, w, want, h, (rk[0] if rk else ''), en, vi))
    for k in sorted(st): print('APP', k, json.dumps(dict(st[k]), ensure_ascii=False))
    out['app'] = {k: dict(v) for k, v in st.items()}
    # one character, how many voices (now)
    top = sorted(per.items(), key=lambda x: -sum(x[1].values()))
    multi = [(w, dict(c.most_common(6)), sum(c.values())) for w, c in top if len([x for x in c if x != 'DEVICE VOICE']) > 1]
    print('CHARACTERS', len(per), 'with 2+ clip voices', len(multi))
    for w, c, n in multi[:25]: print('  CHAR', w, n, json.dumps(c, ensure_ascii=False))
    out['characters'] = len(per); out['characters 2+ voices'] = len(multi); out['top'] = multi[:40]
    # 3. sample: sha of the store's clip (KV value), to compare with what a device is served
    random.seed(301); S = []
    for grp, n in (('Jason', 40), ('Lucia', 40), ('named side', 40)):
        rs = [r for r in rows if r[1] == grp and r[4] in who]
        S += random.sample(rs, min(n, len(rs)))
    sm = []
    for r in S:
        b = cf('/accounts/%s/storage/kv/namespaces/%s/values/%s' % (ACC, NS, urllib.parse.quote(pre + r[4], safe='')), raw=True)
        sm.append({'o': r[0], 'grp': r[1], 'want': r[3], 'h': r[4], 'who': who[r[4]][0], 'sha': hashlib.sha256(b).hexdigest()[:16], 'n': len(b)})
    out['sample'] = sm
    print('SAMPLE', json.dumps(Counter((s['grp'], s['who'] == s['want']) for s in sm).most_common(), ensure_ascii=False))
    os.makedirs('out', exist_ok=True); json.dump(out, open('out/diag30.json', 'w'), ensure_ascii=False)
    with gzip.open('/tmp/rows30.tsv.gz', 'wt') as fo:
        for r in rows:
            if r[1] in ('Jason', 'Lucia', 'named side'): fo.write('\t'.join(map(str, r)) + '\n')
    json.dump(sm, open('/tmp/sample30.json', 'w'))
    import build27; build27.encrypt(['/tmp/rows30.tsv.gz', '/tmp/sample30.json'], 'enc', 'key')

if __name__ == '__main__': main()
