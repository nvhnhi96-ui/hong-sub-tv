"""31/12/2026 (anh: "kiểm tra kỹ lại lần nữa để sửa 1 lần"). Read only: nothing is put.
One plan for every GTA VI line, and what a player hears after it, line by line, through the app's own choice of row:
  plan   per wording (hash of the Vietnamese): the plain clip's voice (named lines: their character's voice, the most
         common one; wordings of guessed lines only: the guessed rule), and a role clip for every speaker whose voice is
         another (key 'w:' + first name, as the 1.0.846 app asks; 'n:' + whole name for a later app).
  play   each line is read after 0-14 lines before it (30% of those missed by the reader), with the app's and the kho's
         rules (pc/web.html tlRow/tlAt, kho/src/tl.js tlPick/tlAfter): which row it shows, which name the voice is keyed
         by, which clip plays, in which voice, against the voice the line should have (tlord27; guessed lines: one voice).
  scenarios: names on screen (named lines) or not; app 1.0.846 or the fixed app (full-name key 'n:'; when the row's place
         is not known, no name: the wording's own clip, in the voice of whoever says it most).
Public output: counts, hashes, voice names (out31/). No text leaves the job."""
import os, sys, re, json, gzip, random, bisect, unicodedata, time
from collections import Counter, defaultdict
from multiprocessing import Pool
D = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D)
import build, doan30
MALE = {'giahuy', 'huuduc', 'tiendat', 'quangminh', 'huuduc_tram', 'tiendat_tre'}
OUT = 'out31'; SEP = '\u241f'; WIN = 60; PREV = 8; CAP = 600

def toks(w):
    s = unicodedata.normalize('NFKD', w or ''); s = re.sub(r'[\u0300-\u036f]', '', s).replace('đ', 'd').replace('Đ', 'd').lower()
    return re.sub(r'[^a-z0-9]+', ' ', s).strip().split()
def rk(w): t = toks(w); return t[0] if t else ''
def nk(w): return '_'.join(toks(w))
def ekey(en): return re.sub(r'[^0-9a-z]+', '', (en or '').lower())
def gen(v): return 'm' if v in MALE else 'f'

G = {}   # shared with the workers (fork)

def load():
    f = gzip.open(os.path.join(D, 'tlord27.bin.gz'), 'rb'); hd = json.loads(f.readline()); m = f.read()
    T = doan30.lines(True); L = doan30.lines(False)
    print('tl rows', len(T), 'l rows', len(L))
    lmap = {}
    for _id, en, vi, who, gd in L:
        vi = build.norm(vi); k = ekey(en)
        if len(vi) >= 2 and len(k) >= 2 and k not in lmap: lmap[k] = (vi, build.lhash(vi), (who or '').strip())
    R = {}
    for o, en, vi, w, gd in T:
        if not (1 <= o <= hd['n']): continue
        vi = build.norm(vi)
        if len(vi) < 2: continue
        v = hd['v'][m[2 * (o - 1)]]; e = hd['e'][m[2 * (o - 1) + 1]]; w = (w or '').strip()
        if v != 'quangminh': want = v; grp = 'J' if w == 'Jason Duval' else 'L' if w == 'Lucia Caminos' else 'N'
        elif w == 'Jason Duval': want, grp = 'giahuy', 'j'
        elif w == 'Lucia Caminos': want, grp = 'baotrang', 'l'
        else: want, grp = 'quangminh', 'g'
        R[o] = dict(o=o, k=ekey(en), vi=vi, h=build.lhash(vi), who=w, rk=rk(w), nk=nk(w), grp=grp, want=want, emo=e)
    return R, lmap

def make_plan(R):
    st = Counter()
    named27 = {}
    for l in gzip.open(os.path.join(D, 'named27.tsv.gz'), 'rt'):
        p = l.rstrip('\n').split('\t'); named27[p[0]] = p[1]
    old = json.load(gzip.open(os.path.join(D, 'vai27idx.json.gz')))['r']
    oldv = {}
    for l in gzip.open(os.path.join(D, 'vai27.tsv.gz'), 'rt'):
        p = l.rstrip('\n').split('\t')
        if len(p) >= 4 and len(p[3]) == 16: oldv[p[3]] = p[1]
    byh = defaultdict(list)
    for r in R.values(): byh[r['h']].append(r)
    plain, role1, role2, jobs = {}, {}, {}, []
    def top(rs):
        c = Counter(x['want'] for x in rs); return c.most_common(1)[0][0]
    def emo(rs, v):
        c = Counter(x['emo'] for x in rs if x['want'] == v); return c.most_common(1)[0][0] if c else rs[0]['emo']
    for h, rs in byh.items():
        named = [x for x in rs if x['grp'] in 'JLN']
        pv = (named27.get(h) or top(named)) if named else top(rs)
        plain[h] = pv; jobs.append(('plain', h, pv, emo(rs, pv), len(rs), h, ''))
        st['plain clips (wordings)'] += 1; st['  of them with named lines'] += bool(named)
        # 1.0.846 app: w:<first name>
        by = defaultdict(list)
        for x in rs: by[x['rk']].append(x)
        for k, xs in by.items():
            # named lines decide a name's voice; guessed lines of the same first name follow them
            nx = [x for x in xs if x['grp'] in 'JLN']; v = top(nx or xs)
            if v == pv or not k: continue
            hr = build.lhash(rs[0]['vi'] + SEP + 'w:' + k); role1[hr] = v
            jobs.append(('role', hr, v, emo(xs, v), len(xs), h, 'w:' + k)); st['role clips w:'] += 1
            st['  role clips w: for guessed lines'] += not nx
            if hr in oldv and oldv[hr] != v: st['  27/12 role clips voiced with another voice (redo)'] += 1
        # fixed app: n:<whole name> where w: or the plain clip gives another voice
        byn = defaultdict(list)
        for x in rs: byn[x['nk']].append(x)
        for k, xs in byn.items():
            if not k: continue
            nx = [x for x in xs if x['grp'] in 'JLN']; v = top(nx or xs)
            hr1 = build.lhash(rs[0]['vi'] + SEP + 'w:' + xs[0]['rk'])
            if role1.get(hr1, pv) == v: continue
            hr = build.lhash(rs[0]['vi'] + SEP + 'n:' + k); role2[hr] = v
            jobs.append(('role2', hr, v, emo(xs, v), len(xs), h, 'n:' + k)); st['role clips n: (fixed app)'] += 1
    # the 27/12 role clips stay (e: keys too) unless the plan voices them again
    for hr, v in oldv.items(): role1.setdefault(hr, v)
    idx1 = defaultdict(set)
    for h, ps in old.items(): idx1[h] |= set(ps)
    for j in jobs:
        if j[0] == 'role': idx1[j[5]].add(j[1][:8])
    idx2 = defaultdict(set, {h: set(s) for h, s in idx1.items()})
    for j in jobs:
        if j[0] == 'role2': idx2[j[5]].add(j[1][:8])
    st['roles list wordings (1.0.846)'] = len(idx1); st['roles list wordings (fixed app)'] = len(idx2)
    return dict(plain=plain, role1=role1, role2=role2, idx1=idx1, idx2=idx2), jobs, st

# ----------------------------------------------------------------------------------------------- the app's choice
def same_vi(C): return len({c['vi'] for c in C}) == 1

def choose(o, sp, cur, po, pk):
    """-> (row or None, places, how). kho tlPick + tlAfter; the app's own window (TL.w) is the same 'near' rule."""
    R, byk = G['R'], G['byk']; r0 = R[o]; C = byk[r0['k']]; ords = G['bko'][r0['k']]
    places = ([cur] if cur else []) + [p for p in po if p != cur]
    near = []
    for p in places[:12]:
        i = bisect.bisect_right(ords, p - 3); j = bisect.bisect_right(ords, p + WIN)
        for c in C[i:j]: near.append((c, abs(c['o'] - p)))
    s = rk(sp) if sp else ''
    if near:
        if s:
            m = [x for x in near if x[0]['rk'] == s]
            if m: near = m
        near.sort(key=lambda x: (x[1], x[0]['o'])); r = near[0][0]; return r, [r['o']], 'near'
    capped = len(C) > CAP
    at = lambda Lx: [c['o'] for c in Lx] if len(Lx) <= 12 else []
    if not capped and same_vi(C): return C[0], at(C), 'one'
    if s and not capped:
        m = [c for c in C if c['rk'] == s]
        if m and same_vi(m): return m[0], at(m), 'name'
    if pk and len(C) > 1:
        M = []
        for c in C:
            d = None
            for k in pk:
                P = G['bko'].get(k)
                if not P: continue
                i = bisect.bisect_left(P, c['o']) - 1
                if i >= 0 and c['o'] - P[i] <= PREV:
                    dd = c['o'] - P[i]; d = dd if d is None else min(d, dd)
            if d is not None: M.append((c, d))
        if M:
            d0 = min(x[1] for x in M); best = [x[0] for x in M if x[1] == d0]
            if same_vi(best): return best[0], at(best), 'after'
            if s:
                m = [c for c in best if c['rk'] == s]
                if m and same_vi(m): return m[0], at(m), 'after'
            return None, [x[0]['o'] for x in M] if len(M) <= 12 else at(C), 'none'
    return None, at(C), 'none'

def play(vi, h, who, ek, fixed):
    P = G['P']; idx = P['idx2' if fixed else 'idx1'].get(h)
    if idx:
        keys = []
        if fixed and who: keys.append(('n:' + nk(who), P['role2']))
        if who and rk(who): keys.append(('w:' + rk(who), P['role1']))
        if ek: keys.append(('e:' + ek, P['role1']))
        for k, tab in keys:
            hr = build.lhash(vi + SEP + k)
            if hr[:8] in idx and hr in tab: return tab[hr], 'role'
            if hr[:8] in idx and hr in P['role1']: return P['role1'][hr], 'role'
    v = P['plain'].get(h)
    if v: return v, 'plain'
    if h in G['lold']: return 'old', 'old'
    return 'device', 'device'

def one(args):
    o, names, fixed, seed = args
    R = G['R']; rnd = random.Random(seed * 1000003 + o); k = rnd.randint(0, 14)
    cur, po, pk = 0, [], []
    seq = [x for x in range(o - k, o) if x in R and rnd.random() >= 0.3] + [o]
    for x in seq:
        rx = R[x]; sp = rx['who'] if (names and rx['grp'] in 'JLN') else ''
        r, c, how = choose(x, sp, cur, po, pk)
        if x == o: break
        if r is not None:
            if len(c) == 1: cur, po = r['o'], []
            else:
                nr = sorted([p for p in c if cur and -3 < p - cur <= WIN], key=lambda p: abs(p - cur))
                if nr: cur, po = nr[0], []
                elif c: cur, po = 0, c[:12]
        elif c: po = c[:12]
        pk = [rx['k']] + [y for y in pk if y != rx['k']][:2]
    t = R[o]
    if r is not None:
        vi, h = r['vi'], r['h']
        if sp: who = sp
        elif not fixed: who = r['who']
        else:
            who = r['who'] if (how in ('near', 'after') or len(c) == 1) else ''   # place not known: no name, the wording's own clip
        rowok = r['o'] == o or (r['vi'] == t['vi'] and r['want'] == t['want'])
    else:
        l = G['lmap'].get(t['k'])
        if not l: return o, how, False, 'noline', 'noline'
        vi, h, lw = l; who = sp or lw; rowok = False
    v, kind = play(vi, h, who, t['k'], fixed)
    return o, how, rowok, v, kind

def run(R, names, fixed):
    with Pool(os.cpu_count() or 2) as pool:
        res = pool.map(one, [(o, names, fixed, 31) for o in R], chunksize=2000)
    st = Counter(); per = defaultdict(Counter)
    for o, how, rowok, v, kind in res:
        t = R[o]; g = t['grp']; want = t['want']
        if v in ('noline',): res_ = 'no line'
        elif v in ('old', 'device'): res_ = v
        elif v == want: res_ = 'right'
        elif gen(v) == gen(want): res_ = 'same gender, other voice'
        else: res_ = 'OTHER GENDER'
        st[g + ' ' + res_] += 1; st[g + ' rows'] += 1; st[g + ' how ' + how] += 1; st[g + ' row right'] += rowok
        if res_ != 'right': st['WRONG ' + g + ' by ' + how + (' (row right)' if rowok else ' (other row)')] += 1
        if g in 'JLN': per[t['who']][v] += 1
    ch = Counter(); worst = []
    for w, c in per.items():
        vs0 = [v for v in c if v not in ('old', 'device', 'noline')]
        if len(vs0) > 1: worst.append((sum(c.values()) - c.most_common(1)[0][1], w, dict(c.most_common(4))))
        vs = {v for v in c if v not in ('old', 'device', 'noline')}
        ch['characters'] += 1; ch['  hear 2+ voices'] += len(vs) > 1
        ch['  hear both genders'] += len({gen(v) for v in vs}) > 1
        top = c.most_common(1)[0][1]; ch['  lines off their main voice'] += sum(c.values()) - top
    worst.sort(reverse=True); print('WORST', json.dumps(worst[:15], ensure_ascii=False))
    return st, ch

def static(R):
    """the right row, the name known: the plan alone (what is left needs the app or the casting table)"""
    st = Counter(); cast = defaultdict(Counter)
    for t in R.values():
        if t['grp'] in 'JLN': cast[t['who']][t['want']] += 1
        for fixed in (0, 1):
            v, kind = play(t['vi'], t['h'], t['who'], t['k'], fixed)
            res_ = 'right' if v == t['want'] else v if v in ('old', 'device') else 'same gender' if gen(v) == gen(t['want']) else 'OTHER GENDER'
            st[('fixed ' if fixed else '846 ') + t['grp'] + ' ' + res_] += 1
    c = Counter()
    for w, vs in cast.items():
        c['characters'] += 1
        if len(vs) > 1:
            c['  cast with 2+ voices (casting table itself)'] += 1; c['    rows off main'] += sum(vs.values()) - vs.most_common(1)[0][1]
            print('CAST2', w, dict(vs))
            if len({gen(v) for v in vs}) > 1: c['    both genders'] += 1; c['      rows other gender'] += sum(n for v, n in vs.items() if gen(v) != gen(vs.most_common(1)[0][0]))
    return st, c

def main():
    t0 = time.time()
    R, lmap = load()
    P, jobs, pst = make_plan(R)
    print('PLAN31', json.dumps(pst))
    byk = defaultdict(list)
    for o in sorted(R): byk[R[o]['k']].append(R[o])
    tlh = {r['h'] for r in R.values()}
    G.update(R=R, byk=byk, bko={k: [c['o'] for c in v] for k, v in byk.items()}, lmap=lmap, P=P,
             lold={v[1] for v in lmap.values() if v[1] not in tlh})
    print('l wordings not in tl', len(G['lold']))
    st, cast = static(R); print('STATIC', json.dumps(st)); print('CAST', json.dumps(cast))
    out = {'plan': pst, 'static': st, 'cast': cast}
    for names in (0, 1):
        for fixed in (0, 1):
            nm = ('names on' if names else 'names off') + (', fixed app' if fixed else ', app 1.0.846')
            s, ch = run(R, names, fixed); out[nm] = {'rows': s, 'characters': ch}
            print('SIM', nm, json.dumps(s)); print('CHAR', nm, json.dumps(ch)); print('  t', round(time.time() - t0), 's')
    os.makedirs(OUT, exist_ok=True)
    json.dump(out, open(OUT + '/sim31.json', 'w'), indent=1)
    with gzip.open(OUT + '/plan31.tsv.gz', 'wt') as f:
        for j in jobs: f.write('\t'.join(map(str, j)) + '\n')
    for nm, idx in (('1', P['idx1']), ('2', P['idx2'])):
        with gzip.open(OUT + '/vai31idx%s.json.gz' % nm, 'wt') as f: json.dump({'r': {h: sorted(s) for h, s in idx.items()}}, f)
    print('done', round(time.time() - t0), 's')

if __name__ == '__main__': main()
