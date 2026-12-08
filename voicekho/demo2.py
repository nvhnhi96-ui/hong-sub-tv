"""Second demo (owner, 08/12/2026: "giọng phụ chưa ổn"): the same thug lines in 8 VieNeu men's voices at full quality
(fp32; the first run used the smaller int8 model), then ElevenLabs Flash (the cheap ElevenLabs) to compare."""
import json, os, subprocess, urllib.request
import numpy as np, soundfile as sf
from vieneu import Vieneu
here = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(here, 'demo'); os.makedirs(out, exist_ok=True)
cfg = json.load(open(os.path.join(here, 'demo2.json'), encoding='utf-8'))
tts = Vieneu(backend='onnx', precision='fp32'); sr = getattr(tts, 'sample_rate', 48000)
names = [v for _, v in tts.list_preset_voices()]
pcs = []
for v in cfg['voices']:
    if v not in names: print('no voice', v); continue
    for t in cfg['lines']:
        pcs.append(np.asarray(tts.infer(t, voice=v), dtype=np.float32)); pcs.append(np.zeros(int(sr * 0.35), np.float32))
    pcs.append(np.zeros(int(sr * 1.2), np.float32))
sf.write('/tmp/v.wav', np.concatenate(pcs), sr, subtype='PCM_16')
seq = ['/tmp/v.wav']
try:
    open('/tmp/f.mp3', 'wb').write(urllib.request.urlopen(cfg['flash'], timeout=60).read())
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', '/tmp/f.mp3', '-ac', '1', '-ar', str(sr), '/tmp/f.wav'], check=True); seq.append('/tmp/f.wav')
except Exception as e: print('flash miss', e)
open('/tmp/l.txt', 'w').write(''.join("file '%s'\n" % f for f in seq))
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', '/tmp/l.txt', '-ac', '1', '-b:a', '96k', os.path.join(out, 'Demo giong phu.mp3')], check=True)
print('written')
