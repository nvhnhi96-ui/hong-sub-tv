# Read-only test (27/12/2026, lần 2: chỉ giữ cách khác rõ): can the GTA VI lines carry real emotion? Same lines of Jason and Lucia read several ways,
# each measured (speed, words misheard by an independent recogniser). Nothing goes to the voice store or the kho; the spec
# holds hashes only (public repository), the text comes from the kho, the result leaves encrypted (nghe27.pub.pem).
#   A  ZeroTTS plain                      B  ZeroTTS + strong per-emotion processing (+ VieNeu laugh/sigh sound)
#   C  ZeroTTS freer sampling             D  VieNeu v3 Turbo with its [cười] [thở dài] cues (laugh/sigh lines only)
import os, re, sys, json, time, subprocess, tempfile, unicodedata
import numpy as np, soundfile as sf
sys.path.insert(0, os.path.dirname(__file__)); sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'voices'))
import build
from hs_voice import split_text
from zerotts import ZeroTTS
D = os.path.dirname(__file__); game = 'grand theft auto vi'
spec = json.load(open(os.path.join(D, 'emo27spec.json')))
K = {build.lhash(x['vi']): x for x in build.kho_lines(game)}
zt = ZeroTTS.from_pretrained('zeroweight-ai/ZeroTTS', intra_op_num_threads=4); SR = zt.sample_rate
from vieneu import Vieneu
vn = Vieneu(); VSR = getattr(vn, 'sample_rate', 48000)
print('VIENEU voices', vn.list_preset_voices()[:12], VSR)
def rs(w, a, b):
    if a == b: return w
    with tempfile.TemporaryDirectory() as td:
        p, q = td + '/a.wav', td + '/b.wav'; sf.write(p, w, a)
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', p, '-ar', str(b), '-ac', '1', q], check=True)
        return sf.read(q, dtype='float32')[0].reshape(-1)
def ff(w, filt):
    with tempfile.TemporaryDirectory() as td:
        p, q = td + '/a.wav', td + '/b.wav'; sf.write(p, w, SR)
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', p, '-af', filt, q], check=True)
        return sf.read(q, dtype='float32')[0].reshape(-1)
def pt(st, tempo):
    f = 2 ** (st / 12.0); return 'asetrate=%d,aresample=%d,atempo=%.4f' % (int(SR * f), SR, tempo / f)
WHISPER = "afftfilt=real='hypot(re,im)*cos((random(0)*2-1)*2*3.14)':imag='hypot(re,im)*sin((random(1)*2-1)*2*3.14)':win_size=512:overlap=0.75"
STRONG = {
    'angry':   pt(1.5, 1.12) + ',acompressor=threshold=-20dB:ratio=6:makeup=6,volume=1.6,alimiter=limit=0.95',
    'scared':  pt(2.0, 1.15) + ',vibrato=f=7:d=0.25,volume=1.2',
    'sad':     pt(-1.5, 0.85) + ',lowpass=f=5000,volume=0.75',
    'sigh':    pt(-1.0, 0.9) + ',volume=0.85',
    'whisper': pt(0, 0.95) + ',' + WHISPER + ',highpass=f=300,volume=0.9',
    'laugh':   pt(1.0, 1.05)}
def spoken(vi): return re.sub(r'\s+', ' ', re.sub(r'\[[^\]]*\]', ' ', vi)).strip()
def zsay(text, voice, **kw):
    out = []
    for p in [q for p in split_text(text) for q in build.hard_cut(p)]:
        out += [np.asarray(zt.synthesize(p, voice=voice, **kw), dtype=np.float32).reshape(-1), np.zeros(int(SR * 0.1), np.float32)]
    return np.concatenate(out[:-1])
REF = {}
def vref(voice):     # VieNeu takes the character's ZeroTTS voice as its reference, so the laugh/sigh is in that voice
    if voice not in REF:
        w = zsay('Hôm nay trời đẹp, mình đi dạo một vòng rồi ghé quán quen ngồi nói chuyện với bạn bè.', voice)
        p = '/tmp/ref_%s.wav' % voice; sf.write(p, w, SR); REF[voice] = p
    return REF[voice]
def vsay(text, voice):
    return rs(np.asarray(vn.infer(text, ref_audio=vref(voice)), dtype=np.float32).reshape(-1), VSR, SR)
from faster_whisper import WhisperModel
asr = WhisperModel('medium', device='cpu', compute_type='int8')
def words(s):
    s = unicodedata.normalize('NFC', s.lower()); s = re.sub(r'[^\w\s]', ' ', s); return s.split()
def wer(ref, hyp):
    r, h = words(ref), words(hyp); d = list(range(len(h) + 1))
    for i in range(1, len(r) + 1):
        prev, d[0] = d[0], i
        for j in range(1, len(h) + 1):
            cur = d[j]; d[j] = min(d[j] + 1, d[j - 1] + 1, prev + (r[i - 1] != h[j - 1])); prev = cur
    return d[len(h)] / max(len(r), 1)
def heard(w):
    p = '/tmp/h.wav'; sf.write(p, rs(w, SR, 16000), 16000)
    seg, _ = asr.transcribe(p, language='vi', beam_size=5); return ' '.join(s.text for s in seg)
def stats(w):
    import numpy as np
    fr = int(SR * 0.04); e = [float(np.sqrt(np.mean(w[i:i + fr] ** 2) + 1e-9)) for i in range(0, len(w) - fr, fr)]
    return 20 * np.log10(np.mean(e) + 1e-9)
lab = lambda t: zsay(t, 'quangminh')
gap = lambda s: np.zeros(int(SR * s), np.float32)
clips, lines, tot = [], [], {}
NAMES = {'A': 'Thường', 'B': 'Bản cảm xúc', 'C': 'Cách hai, đọc phóng khoáng', 'D': 'Cách ba, bộ giọng VieNeu có tiếng cười, thở dài'}
for i, s in enumerate(spec):
    x = K.get(s['h'])
    if not x: print('MISSING', i); continue
    txt = spoken(x['vi']); e = s['e']
    clips += [lab('Câu %d. %s.' % (i + 1, s['lab'])), gap(0.4)]; lines.append('Câu %d (%s, %s): %s' % (i + 1, 'Jason' if s['v'] == 'giahuy' else 'Lucia', s['lab'], x['vi']))
    for m in ('A', 'B'):
        if m == 'D' and e not in ('laugh', 'sigh'): continue
        t0 = time.time()
        if m == 'A': w = zsay(txt, s['v'])
        elif m == 'B':
            w = ff(zsay(txt, s['v']), STRONG[e])
            if e in ('laugh', 'sigh'): w = np.concatenate([vsay('[cười]' if e == 'laugh' else '[thở dài]', s['v']), gap(0.15), w])
        elif m == 'C': w = zsay(txt + ('!' if e == 'angry' and not txt.endswith('!') else ''), s['v'], audio_temperature=1.05, cfg_scale=2.0)
        else: w = vsay(('[cười] ' if e == 'laugh' else '[thở dài] ') + txt, s['v'])
        sec = time.time() - t0; h = heard(w); er = wer(txt, h)
        tot.setdefault(m, []).append((sec, len(w) / SR, er))
        print('CLIP', i, e, m, 'make %.1fs' % sec, 'audio %.2fs' % (len(w) / SR), 'loud %.1fdB' % stats(w), 'misheard %.0f%%' % (100 * er))
        clips += [lab(NAMES[m] + '.'), gap(0.25), w, gap(0.8)]
        lines.append('   %s: máy nghe lại sai %.0f%% chữ' % (NAMES[m], 100 * er))
    clips.append(gap(0.6))
for m, v in tot.items():
    print('METHOD', m, 'clips', len(v), 'make sec per audio sec %.2f' % (sum(a for a, b, c in v) / sum(b for a, b, c in v)), 'misheard avg %.0f%%' % (100 * sum(c for a, b, c in v) / len(v)))
w = np.concatenate(clips); sf.write('/tmp/n.wav', w, SR); print('TOTAL sec %.1f' % (len(w) / SR))
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', '/tmp/n.wav', '-ac', '1', '-b:a', '96k', '/tmp/n.mp3'], check=True)
open('/tmp/n.txt', 'w').write('\n'.join(lines) + '\n')
os.makedirs('enc', exist_ok=True); k = os.urandom(32).hex()
for f in ('n.mp3', 'n.txt'):
    subprocess.run(['openssl', 'enc', '-aes-256-cbc', '-pbkdf2', '-salt', '-pass', 'pass:' + k, '-in', '/tmp/' + f, '-out', 'enc/' + f + '.enc'], check=True)
subprocess.run(['openssl', 'pkeyutl', '-encrypt', '-pubin', '-inkey', os.path.join(D, 'nghe27.pub.pem'), '-out', 'enc/key.enc'], input=k.encode(), check=True)
print('ENCRYPTED')
