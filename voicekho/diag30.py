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
    """the clips' voices are read in the browser (Cloudflare dashboard): this writes, per row, the hashes the app would ask
    for, the character (an id; Jason, Lucia by name) and the voice it should have. Public: hashes, voice names, ids."""
    idx = json.load(gzip.open(os.path.join(D, 'vai27idx.json.gz')))['r']
    f = gzip.open(os.path.join(D, 'tlord27.bin.gz'), 'rb'); hd = json.loads(f.readline()); m = f.read()
    vo = lambda o: hd['v'][m[2 * (o - 1)]]
    T = doan30.lines(True); print('tl rows', len(T))
    st = Counter(); os.makedirs('out', exist_ok=True); enc = []
    with gzip.open('out/rows.tsv.gz', 'wt') as fo:
        for o, en, vi, w, gd in T:
            if not (1 <= o <= hd['n']): continue
            vi = build.norm(vi)
            if len(vi) < 2: continue
            v = vo(o); w = (w or '').strip()
            if v != 'quangminh': want = v; grp = 'J' if w == 'Jason Duval' else 'L' if w == 'Lucia Caminos' else 'N'
            elif w == 'Jason Duval': want, grp = 'giahuy', 'j'
            elif w == 'Lucia Caminos': want, grp = 'baotrang', 'l'
            else: want, grp = 'quangminh', 'g'
            cid = 'Jason' if w == 'Jason Duval' else 'Lucia' if w == 'Lucia Caminos' else hashlib.sha256(w.encode()).hexdigest()[:8]
            g = 'f' if (gd or '').lower().startswith('n\u1eef') or (gd or '').lower() in ('nu', 'female') else 'm'
            h = build.lhash(vi); rw = re_ = ''
            if h in idx:
                st['rows in roles list'] += 1
                x = build.lhash(vi + '\u241f' + 'w:' + rname(w)) if rname(w) else ''
                if x and x[:8] in idx[h]: rw = x
                y = build.lhash(vi + '\u241f' + 'e:' + trkey(en)) if trkey(en) else ''
                if y and y[:8] in idx[h]: re_ = y
                st['  w key matches'] += bool(rw); st['  e key matches'] += bool(re_)
            st['rows ' + grp] += 1
            fo.write('\t'.join([str(o), grp, cid, g, want, h, rw, re_]) + '\n')
            if grp in 'JLN': enc.append((o, grp, w, want, h, en, vi))
    print('ROWS', json.dumps(st))
    with gzip.open('/tmp/rows30.tsv.gz', 'wt') as fo:
        for r in enc: fo.write('\t'.join(map(str, r)) + '\n')
    import build27; build27.encrypt(['/tmp/rows30.tsv.gz'], 'enc', 'key')

if __name__ == '__main__': main()
