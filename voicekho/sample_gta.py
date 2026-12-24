# Read-only sample (24/12/2026): six GTA VI lines that lost their voice after the new Việt hóa, voiced here two ways
# so the owner can choose by ear. Nothing is uploaded to the voice store or written to the kho.
import json, os, subprocess, sys
import numpy as np, soundfile as sf
from zerotts import ZeroTTS
t = ZeroTTS.from_pretrained('zeroweight-ai/ZeroTTS', intra_op_num_threads=4); sr = t.sample_rate
L = [('F', 'kimoanh', 'Này, Jason, cháu giúp cô một việc được không?'),
     ('M', 'huuduc', 'Ờ, nhìn anh huyền thoại thật đó...'),
     ('M', 'tiendat', 'Tôi sẽ lo cái chuông báo động...'),
     ('M', 'huuduc', 'Sao dí sát tôi vậy? Mẹ nó.'),
     ('M', 'tiendat', 'Này, em có hôn anh không đấy?'),
     ('F', 'maichi', 'Tớ chỉ nói là nếu là tớ,')]
os.makedirs('out', exist_ok=True)
for name, pick in (('gta-bu-chia-giong', lambda x: x[1]), ('gta-bu-mot-giong', lambda x: 'quangminh')):
    a = []
    for x in L:
        a.append(np.asarray(t.synthesize(x[2], voice=pick(x)), dtype=np.float32).reshape(-1)); a.append(np.zeros(int(sr * 0.5), dtype=np.float32))
    sf.write('out/%s.wav' % name, np.concatenate(a), sr)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', 'out/%s.wav' % name, '-ac', '1', '-b:a', '64k', 'out/%s.mp3' % name], check=True)
    os.remove('out/%s.wav' % name); print(name, 'ok')
