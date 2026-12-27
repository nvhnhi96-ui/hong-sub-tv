# Read-only sample (27/12/2026, owner's rules for GTA VI): a ~1 minute listening clip, nothing written to the voice store
# or the kho. The repository is public, so the spec holds only hashes; the text is read from the kho by hash, and the
# clip and its line list leave this job only encrypted with voicekho/nghe27.pub.pem.
#   named speaker -> own ZeroTTS voice; guessed lines -> one voice; expression -> end mark + tempo/pitch/volume.
import os, re, sys, json, subprocess, tempfile, hashlib
import numpy as np, soundfile as sf
sys.path.insert(0, os.path.dirname(__file__)); sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'voices'))
import build
from hs_voice import split_text
from zerotts import ZeroTTS
game = 'grand theft auto vi'
D = os.path.dirname(__file__)
spec = json.load(open(os.path.join(D, 'sample27spec.json')))
K = {build.lhash(x['vi']): x for x in build.kho_lines(game)}
t = ZeroTTS.from_pretrained('zeroweight-ai/ZeroTTS', intra_op_num_threads=4); sr = t.sample_rate
for n in t.list_voices():
    v = t.load_voice(n); print('VOICE', n, v.display_name, v.gender, v.tags, v.emb.shape)
def ff(wav, filt):
    with tempfile.TemporaryDirectory() as td:
        a, b = os.path.join(td, 'a.wav'), os.path.join(td, 'b.wav'); sf.write(a, wav, sr)
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', a, '-af', filt, b], check=True)
        w, _ = sf.read(b, dtype='float32'); return w.reshape(-1)
def shift(wav, st=0.0, tempo=1.0, vol=1.0):
    f = 2 ** (st / 12.0)
    return ff(wav, 'asetrate=%d,aresample=%d,atempo=%.4f,volume=%.3f' % (int(sr * f), sr, tempo / f, vol))
# extra voices made from the shipped ones only (no real person): a pitch-shifted read of a shipped voice, cloned
SEED = 'Hôm nay trời đẹp, mình đi dạo một vòng quanh thành phố rồi ghé quán cà phê quen, ngồi nói chuyện với mấy người bạn cũ cho tới chiều.'
EXTRA = {'huuduc_tram': ('huuduc', -3.0), 'tiendat_tre': ('tiendat', 2.0), 'maichi_tram': ('maichi', -2.0)}
for name, (base, st) in EXTRA.items():
    w = shift(np.asarray(t.synthesize(SEED, voice=base), dtype=np.float32).reshape(-1), st)
    p = '/tmp/%s.wav' % name; sf.write(p, w, sr); t.clone_voice(p, name=name, tags=['tạo từ ' + base])
    print('MADE', name, 'from', base, st)
EMO = {  # end mark, semitones, tempo, volume
    'calm': ('', 0, 1.0, 1.0), 'ask': ('?', 0, 1.0, 1.0), 'warm': ('', 0.5, 1.02, 1.0),
    'angry': ('!', 0.5, 1.08, 1.6), 'excited': ('!', 1.0, 1.08, 1.2), 'scared': ('', 0.7, 1.1, 1.1),
    'slow': ('...', -1.0, 0.9, 0.85), 'whisper': ('', -0.5, 0.95, 0.4)}
def spoken(vi):
    s = re.sub(r'\[[^\]]*\]', ' ', vi)                          # stage directions like [cười] are not read
    return re.sub(r'\s+', ' ', s).strip()
def say(text, voice):
    out = []
    for p in [q for p in split_text(text) for q in build.hard_cut(p)]:
        out.append(np.asarray(t.synthesize(p, voice=voice), dtype=np.float32).reshape(-1)); out.append(np.zeros(int(sr * 0.1), np.float32))
    return np.concatenate(out[:-1])
clips, lines, gap = [], [], np.zeros(int(sr * 0.7), np.float32)
for i, s in enumerate(spec):
    x = K.get(s['h'])
    if not x: print('MISSING', i); continue
    txt = spoken(x['vi']); mark, st, tempo, vol = EMO[s['e']]
    styled = txt if (not mark or txt.endswith(mark) or (mark == '!' and txt[-1:] in '!?')) else re.sub(r'[.。]+$', '', txt) + mark
    for kind in (['plain', 'styled'] if s.get('pair') else ['styled']):
        if kind == 'plain': w = say(txt, s['v'])
        else: w = shift(say(styled, s['v']), st, tempo, vol)
        syl = len(txt.split()); dur = len(w) / sr
        flag = 'OK' if 1.2 <= syl / max(dur, 0.01) <= 8.5 else 'CHECK'
        print('CLIP', i, s['v'], s['e'], kind, 'syllables', syl, 'sec %.2f' % dur, 'rate %.1f' % (syl / dur), flag)
        clips += [w, gap]; lines.append('%d. [%s, %s, %s] %s' % (len(lines) + 1, s['v'], s['e'], 'không chỉnh' if kind == 'plain' else 'có chỉnh', x['vi']))
os.makedirs('enc', exist_ok=True)
w = np.concatenate(clips); sf.write('/tmp/n.wav', w, sr); print('TOTAL sec %.1f' % (len(w) / sr))
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', '/tmp/n.wav', '-ac', '1', '-b:a', '96k', '/tmp/n.mp3'], check=True)
open('/tmp/n.txt', 'w').write('\n'.join(lines) + '\n')
k = os.urandom(32).hex()
for f in ('n.mp3', 'n.txt'):
    subprocess.run(['openssl', 'enc', '-aes-256-cbc', '-pbkdf2', '-salt', '-pass', 'pass:' + k, '-in', '/tmp/' + f, '-out', 'enc/' + f + '.enc'], check=True)
subprocess.run(['openssl', 'pkeyutl', '-encrypt', '-pubin', '-inkey', os.path.join(D, 'nghe27.pub.pem'), '-out', 'enc/key.enc'], input=k.encode(), check=True)
print('ENCRYPTED')
