"""Third demo: one GTA VI scene all in free VieNeu voices (full quality), as the whole game would sound if every line
is made ahead: Lucia Trúc Ly, Jason Đức Trí, thugs Thiện Minh and Quang Sơn."""
import json, os, subprocess
import numpy as np, soundfile as sf
from vieneu import Vieneu
here = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(here, 'demo'); os.makedirs(out, exist_ok=True)
cfg = json.load(open(os.path.join(here, 'demo3.json'), encoding='utf-8'))
tts = Vieneu(backend='onnx', precision='fp32'); sr = getattr(tts, 'sample_rate', 48000)
pcs = []
for v, t in cfg['scene']:
    pcs.append(np.asarray(tts.infer(t, voice=v), dtype=np.float32)); pcs.append(np.zeros(int(sr * 0.45), np.float32))
sf.write('/tmp/s.wav', np.concatenate(pcs), sr, subtype='PCM_16')
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', '/tmp/s.wav', '-ac', '1', '-b:a', '96k', os.path.join(out, 'Demo canh GTA6 giong mien phi.mp3')], check=True)
print('written')
