#!/usr/bin/env python3
"""The names of PS4 / PS5 games for the search box of the iPhone app, from Wikidata (CC0: free for any use, no permission
needed). Written by .github/workflows/game-names.yml to ios/games/wikidata.json, bundled with the app: the phone asks no
server for it. Row: [name, 1 = PS4 | 2 = PS5 | 3 = both, number of Wikipedia languages (how well known), other names].
31/12/2026: replaces, on the iPhone, the list that had been taken from Sony's store (its terms do not allow that)."""
import json, re, sys, time, unicodedata, urllib.parse, urllib.request
Q = '''SELECT ?i (SAMPLE(?l) AS ?n) (SAMPLE(?m) AS ?mul) (SUM(DISTINCT ?b) AS ?p) (SAMPLE(?s) AS ?k)
 (GROUP_CONCAT(DISTINCT ?a;separator="|") AS ?al) (GROUP_CONCAT(DISTINCT ?ty;separator=",") AS ?t) WHERE {
 VALUES (?pf ?b) { (wd:Q5014725 1) (wd:Q63184502 2) } ?i wdt:P400 ?pf ; wikibase:sitelinks ?s .
 OPTIONAL { ?i wdt:P31 ?tt . BIND(STRAFTER(STR(?tt),"entity/") AS ?ty) }
 OPTIONAL { ?i rdfs:label ?l FILTER(LANG(?l)="en") } OPTIONAL { ?i rdfs:label ?m FILTER(LANG(?m)="mul") }
 OPTIONAL { ?i skos:altLabel ?a FILTER(LANG(?a) IN ("en","mul")) } } GROUP BY ?i'''
NOT_A_GAME = {'Q1066707', 'Q209163', 'Q7058673', 'Q196600'}   # downloadable content, expansion pack, series ...
def key(s): return re.sub(r'[^a-z0-9]+', '', ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if not unicodedata.combining(c)))
def ask():
    for i in range(5):
        try:
            r = urllib.request.Request('https://query.wikidata.org/sparql', data=urllib.parse.urlencode({'query': Q}).encode(),
                headers={'Accept': 'application/sparql-results+json', 'User-Agent': 'HongSubGameNames/1.0 (https://github.com/nvhnhi96-ui/hong-sub-tv)'})
            return json.load(urllib.request.urlopen(r, timeout=120))['results']['bindings']
        except Exception as e: print('lần', i + 1, e, file=sys.stderr); time.sleep(20 * (i + 1))
    sys.exit('Wikidata: no answer')
best, drop = {}, 0
for b in ask():
    n = ' '.join((b.get('n') or b.get('mul') or {}).get('value', '').split()); k = key(n)
    ty = set(filter(None, b.get('t', {}).get('value', '').split(',')))
    if not k or re.fullmatch(r'Q\d+', n) or len(n) > 90 or (ty and ty <= NOT_A_GAME): drop += 1; continue
    al = []
    for a in b.get('al', {}).get('value', '').split('|'):
        a = ' '.join(a.split()); ka = key(a)
        if 2 < len(ka) and len(a) < 60 and ka != k and not k.startswith(ka) and ka not in map(key, al) and a.isascii(): al.append(a)
    row = [n, int(float(b['p']['value'])), int(b['k']['value']), sorted(al, key=len)[:4]]
    o = best.get(k)
    if o: row = [(o if o[2] >= row[2] else row)[0], o[1] | row[1], max(o[2], row[2]), (o[3] + row[3])[:4]]
    best[k] = row
rows = sorted(best.values(), key=lambda r: (-r[2], r[0]))
if len(rows) < 6000: sys.exit('only %d names: kept the old file' % len(rows))
for r in rows:
    if not r[3]: r.pop()
open('ios/games/wikidata.json', 'w', encoding='utf-8').write('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in rows) + '\n]\n')
print(len(rows), 'names;', drop, 'left out')
