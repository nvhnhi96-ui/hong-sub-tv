"""Hóng Sub: fill the kho lồng tiếng chung (shared voice store) for one game. Runs in GitHub Actions (voicekho.yml).

  1. download the game's kho dịch chung (the same compressed files the apps download) and keep the shop's own lines
     (locked, kind 's' = subtitles), in story order, each Vietnamese line once;
  2. ask the voice store who says each line (J Jason, L Lucia, M/F another man/woman, U unknown), 60 lines at a time
     with the lines around them;
  3. every line is voiced now with a free VieNeu voice and uploaded (owner 09/12/2026: all free voices):
     Jason Đức Trí, Lucia Trúc Ly (the scene demo of 08/12), other men / women a few voices taking turns.

  python build.py "<game key>" <start> <count> <part> <parts>
  part/parts: this job does every parts-th window starting at part (several jobs share a game).
  python build.py --dump "<game key>" <file>   download the game's lines once; the jobs then read them from KHO_FILE."""
import sys, os, json, gzip, io, time, hashlib, subprocess, unicodedata, re, urllib.request, urllib.parse, tempfile

STORE = 'https://hongsub-voice.nvhnhi96.workers.dev'
KHO = 'https://honggame.store/wp-json/hgs-sub/v1/tm/file?game='
UA = {'User-Agent': 'HongSub-voicekho/1.0'}
ELEVEN = {}                                # main characters on ElevenLabs: off, all free (09/12/2026)
MAIN = {'J': 'Đức Trí', 'L': 'Trúc Ly'}    # free VieNeu voices of Jason and Lucia (scene demo 08/12/2026)

def norm(t): return re.sub(r'\s+', ' ', unicodedata.normalize('NFC', t or '')).strip()
def lhash(t): return hashlib.sha256(norm(t).encode('utf-8')).hexdigest()[:16]

_tok = [None, 0]
def token():
    if not _tok[0] or time.time() - _tok[1] > 240:
        u = os.environ['ACTIONS_ID_TOKEN_REQUEST_URL'] + '&audience=hongsub-voice'
        r = urllib.request.Request(u, headers={'Authorization': 'bearer ' + os.environ['ACTIONS_ID_TOKEN_REQUEST_TOKEN']})
        _tok[0] = json.load(urllib.request.urlopen(r, timeout=30))['value']; _tok[1] = time.time()
    return _tok[0]

def post(path, data, ctype='application/json', extra=None, tries=4):
    body = data if isinstance(data, (bytes, bytearray)) else json.dumps(data, ensure_ascii=False).encode('utf-8')
    for k in range(tries):
        try:
            h = {'Authorization': 'Bearer ' + token(), 'Content-Type': ctype, **UA, **(extra or {})}
            return json.load(urllib.request.urlopen(urllib.request.Request(STORE + path, data=body, headers=h, method='POST'), timeout=120))
        except Exception as e:
            if k == tries - 1: raise
            print('  retry', path.split('?')[0], str(e)[:120]); time.sleep(3 + 5 * k)

def get(u, timeout=120, tries=6):
    for k in range(tries):
        try: return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=timeout).read()
        except Exception as e:
            if k == tries - 1: raise
            print('  retry download', str(e)[:100]); time.sleep(5 + 10 * k)

def kho_lines(game):
    if os.environ.get('KHO_FILE'):
        return json.load(open(os.environ['KHO_FILE'], encoding='utf-8'))
    m = json.loads(get(KHO + urllib.parse.quote(game)))
    rows = []
    for p in m.get('parts', []):
        raw = get(p['u'], 300)
        try: raw = gzip.decompress(raw)
        except OSError: pass
        rows += json.loads(raw.decode('utf-8'))
    seen, out = set(), []
    for r in rows:   # [kind, en, vi, who, gd, std, locked]
        if r[0] != 's' or not r[6]: continue
        vi = norm(r[2])
        if len(vi) < 2 or vi in seen: continue
        seen.add(vi); out.append({'en': norm(r[1]), 'vi': vi, 'who': r[3] or '', 'gd': r[4] or ''})
    return out

def main():
    if sys.argv[1] == '--dump':
        lines = kho_lines(sys.argv[2])
        if len(lines) < 100: raise SystemExit('the store gave only %d lines (store closed?)' % len(lines))
        json.dump(lines, open(sys.argv[3], 'w', encoding='utf-8'), ensure_ascii=False)
        print('kho:', len(lines), 'lines saved'); return
    global SUB
    SUB = tuple(int(v) for v in os.environ['SUB'].split('/')) if os.environ.get('SUB') else None
    game, start, count, part, parts = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5])
    lines = kho_lines(game)
    print('kho:', len(lines), 'lines of the shop for', game)
    work = lines[start:start + count] if count > 0 else lines[start:]

    from vieneu import Vieneu
    import numpy as np, soundfile as sf
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'voices'))
    from hs_voice import split_text
    tts = Vieneu(backend='onnx', precision=os.environ.get('HS_VOICE_PREC', 'fp32'))
    sr = getattr(tts, 'sample_rate', 48000)
    pv = []
    for label, vid in tts.list_preset_voices():
        meta = tts.get_preset_voice(vid) if hasattr(tts, 'get_preset_voice') else {}
        pv.append((vid, meta.get('gender', ''), meta.get('region', ''), meta.get('description', '')))
    print('VieNeu voices:', [(v[0], v[1], v[2]) for v in pv])
    names = [v[0] for v in pv]
    # other characters: a few voices taking turns by stretch of story (60 lines), so a conversation keeps its voices
    # and the city does not sound like one man; the narrator-like voice for lines nobody can tell
    pool = {'M': [n for n in ('Thiện Minh', 'Hải Đăng', 'Quang Sơn', 'Thái Sơn', 'Minh Triết') if n in names] or [v[0] for v in pv if v[1] == 'male'],
            'F': [n for n in ('Mai Anh', 'Thùy Dung', 'Ngọc Huyền') if n in names] or [v[0] for v in pv if v[1] == 'female'],
            'U': [n for n in ('Minh Đức',) if n in names] or [v[0] for v in pv if v[1] == 'male']}
    for k, v in MAIN.items():
        pool[k] = [v] if v in names else pool['M' if k == 'J' else 'F']
    print('pool:', pool)

    W = 60
    stats = {'J': 0, 'L': 0, 'M': 0, 'F': 0, 'U': 0, 'voiced': 0, 'secs': 0.0}
    t0 = time.time()
    for wi, w0 in enumerate(range(0, len(work), W)):
        if wi % parts != part: continue
        if SUB and (wi // parts) % SUB[1] != SUB[0]: continue   # a re-run split into smaller jobs (SUB="i/k")
        win = work[w0:w0 + W]
        ctx0 = max(0, start + w0 - 8)            # a few lines before, so the first lines of the window have context
        before = lines[ctx0:start + w0]
        send = [{'i': i, 'en': x['en'], 'who': x['who']} for i, x in enumerate(before + win)]
        try: lab = post('/tag', {'lines': send}).get('labels', {})
        except Exception as e: print('  tag failed:', e); lab = {}
        prem = []
        cast = {k: v[(start // W + w0 // W) % len(v)] for k, v in pool.items()}
        for j, x in enumerate(win):
            L = lab.get(str(len(before) + j), 'U')
            if L == 'U' and x['gd'] in ('male', 'female'): L = 'M' if x['gd'] == 'male' else 'F'
            stats[L] += 1
            if L in ELEVEN:
                prem.append({'h': lhash(x['vi']), 't': x['vi'], 'v': ELEVEN[L][0], 'w': ELEVEN[L][1]}); continue
            parts_ = split_text(x['vi']); audio = []
            for p in parts_:
                try: audio.append(np.asarray(tts.infer(p, voice=cast[L]), dtype=np.float32)); audio.append(np.zeros(int(sr * 0.12), dtype=np.float32))
                except Exception as e: print('  voice failed:', str(e)[:120]); audio = []; break
            if not audio: continue
            wav = np.concatenate(audio[:-1])
            with tempfile.TemporaryDirectory() as td:
                wp, mp = os.path.join(td, 'a.wav'), os.path.join(td, 'a.mp3')
                sf.write(wp, wav, sr, subtype='PCM_16')
                subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', wp, '-ac', '1', '-ar', '24000', '-b:a', '40k', mp], check=True)
                post('/put?game=' + urllib.parse.quote(game) + '&h=' + lhash(x['vi']), open(mp, 'rb').read(), 'audio/mpeg', {'x-who': L})
            stats['voiced'] += 1; stats['secs'] += len(wav) / sr
        if prem: post('/prem?game=' + urllib.parse.quote(game), prem)
        print('window', w0, 'done', json.dumps(stats), round(time.time() - t0), 's')
    post('/meta?game=' + urllib.parse.quote(game), {'n': len(lines)})
    print('DONE', json.dumps(stats))

if __name__ == '__main__':
    main()
