"""Demo 15/12/2026: one emotional Jason–Lucia scene (original lines), voiced two ways to compare by ear:
  1. VietVoice-TTS (MIT): a voice per character, with the emotion of each line (angry, sad, surprised, happy...)
  2. VieNeu v3 Turbo (what Hóng Sub uses now): Jason Đức Trí, Lucia Trúc Ly, no emotion control."""
import json, os, random, subprocess, sys
import numpy as np, soundfile as sf
here = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(here, 'demo'); os.makedirs(out, exist_ok=True)
scene = json.load(open(os.path.join(here, 'demo4.json'), encoding='utf-8'))['scene']
GAP = 0.5

def mp3(pcs, sr, name):
    sf.write('/tmp/s.wav', np.concatenate(pcs), sr, subtype='PCM_16')
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', '/tmp/s.wav', '-ac', '1', '-b:a', '128k', os.path.join(out, name)], check=True)
    print('written', name)

which = sys.argv[1] if len(sys.argv) > 1 else 'all'
if which in ('all', 'vv'):
    from vietvoicetts import TTSApi, ModelConfig
    api = TTSApi(ModelConfig(random_seed=7)); eng = api.engine; meta = eng.model_session_manager.sample_metadata
    from collections import Counter
    print('samples:', Counter((m['gender'], m['area'], m['emotion']) for m in meta))
    SEX = {'J': 'male', 'L': 'female'}
    def pick(who, emo):
        # same character keeps the same accent; take the narrowest filter that has samples
        for f in ({'gender': SEX[who], 'area': 'southern', 'emotion': emo}, {'gender': SEX[who], 'emotion': emo},
                  {'gender': SEX[who], 'area': 'southern'}, {'gender': SEX[who]}):
            if any(all(m[k] == v for k, v in f.items()) for m in meta): return f
    pcs, sr = [], api.config.sample_rate
    for who, emo, t in scene:
        f = pick(who, emo); random.seed(11 if who == 'J' else 23); print(who, emo, '->', f)
        wav, _ = eng.synthesize(t, **f)
        pcs += [np.asarray(wav, np.float32).reshape(-1), np.zeros(int(sr * GAP), np.float32)]
    mp3(pcs, sr, 'Demo cam xuc GTA6 - VietVoice.mp3')
if which in ('all', 'vn'):
    from vieneu import Vieneu
    tts = Vieneu(backend='onnx', precision='fp32'); sr = getattr(tts, 'sample_rate', 48000)
    V = {'J': 'Đức Trí', 'L': 'Trúc Ly'}; pcs = []
    for who, emo, t in scene:
        pcs += [np.asarray(tts.infer(t, voice=V[who]), np.float32).reshape(-1), np.zeros(int(sr * GAP), np.float32)]
    mp3(pcs, sr, 'Demo cam xuc GTA6 - VieNeu.mp3')
