"""31/12/2026: does each clip SOUND like a man or a woman, as its label says? Read only. A speech gender model
(wav2vec2, alefiury/wav2vec2-large-xlsr-53-gender-recognition-librispeech) and the pitch, on N clips per voice of the
27/12 writing records (named27 plain clips, vai27 role clips). Public: hashes, voice names, numbers."""
import os, sys, json, gzip, random, subprocess, tempfile, time
from collections import Counter, defaultdict
D = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D)
import doan30
MALE = {'giahuy', 'huuduc', 'tiendat', 'quangminh', 'huuduc_tram', 'tiendat_tre'}

def wav16(b):
    import soundfile as sf
    with tempfile.TemporaryDirectory() as td:
        open(td + '/a.mp3', 'wb').write(b)
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', td + '/a.mp3', '-ac', '1', '-ar', '16000', td + '/a.wav'], check=True)
        w, sr = sf.read(td + '/a.wav', dtype='float32')
    return w

def main():
    import torch, numpy as np, librosa
    from transformers import AutoFeatureExtractor, AutoModelForAudioClassification
    M = 'alefiury/wav2vec2-large-xlsr-53-gender-recognition-librispeech'
    fe = AutoFeatureExtractor.from_pretrained(M); mod = AutoModelForAudioClassification.from_pretrained(M).eval()
    lab = {int(k): v.lower() for k, v in mod.config.id2label.items()}; fi = [k for k, v in lab.items() if v.startswith('f')][0]
    print('labels', lab)
    N = int(os.environ.get('PER', '60'))
    by = defaultdict(list)
    for l in gzip.open(os.path.join(D, 'named27.tsv.gz'), 'rt'):
        p = l.rstrip('\n').split('\t'); by[('plain', p[1])].append(p[0])
    for l in gzip.open(os.path.join(D, 'vai27.tsv.gz'), 'rt'):
        p = l.rstrip('\n').split('\t')
        if len(p) >= 4 and len(p[3]) == 16: by[('role', p[1])].append(p[3])
    random.seed(32); st = Counter(); out = {}; t0 = time.time(); bad = []
    for (kind, v), hs in sorted(by.items()):
        ps = []
        for h in random.sample(hs, min(N, len(hs))):
            b = doan30.fetch(h)
            if not b: st[kind + ' no clip'] += 1; continue
            w = wav16(b)
            if len(w) < 16000 * 0.4: st[kind + ' too short'] += 1; continue
            x = fe(w, sampling_rate=16000, return_tensors='pt')
            with torch.no_grad(): pf = float(torch.softmax(mod(**x).logits, -1)[0, fi])
            f, vf, _ = librosa.pyin(w, fmin=60, fmax=420, sr=16000, frame_length=1024); f = f[vf]; f = f[~np.isnan(f)]
            ps.append((pf, float(np.median(f)) if len(f) else 0, h))
        m = v in MALE
        wrong = [x for x in ps if (x[0] > 0.5) == m]
        sure = [x for x in wrong if (x[0] > 0.9) == m or (x[0] < 0.1) == m]
        out[kind + ' ' + v] = {'n': len(ps), 'heard other gender': len(wrong), 'of them sure (p>0.9)': len(sure),
                               'wrong': [[x[2], round(x[0], 2), round(x[1])] for x in wrong]}
        st[kind + ' clips'] += len(ps); st[kind + ' heard other gender'] += len(wrong); st[kind + ' sure'] += len(sure)
        print('CHK32', kind, v, len(ps), 'other gender', len(wrong), 'sure', len(sure), round(time.time() - t0), 's')
    print('CHECK32', json.dumps(st))
    for k, o in out.items(): print('WRONG32', k, json.dumps(o['wrong']))
    os.makedirs('out31', exist_ok=True); json.dump(out, open('out31/check32.json', 'w'), indent=1)

if __name__ == '__main__': main()
