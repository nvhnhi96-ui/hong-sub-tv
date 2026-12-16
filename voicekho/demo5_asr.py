# Nghe lại 3 bản demo bằng máy (Whisper) để xem giọng nào đọc đúng chữ nhất.
import json, re, sys, unicodedata, glob, os, subprocess
import numpy as np
from faster_whisper import WhisperModel
here = os.path.dirname(os.path.abspath(__file__))
scene = json.load(open(os.path.join(here, 'demo5.json'), encoding='utf-8'))['scene']
def norm(s):
    s = unicodedata.normalize('NFC', s.lower())
    s = re.sub(r'[^\w\s]', ' ', s)
    return ' '.join(s.split())
def dist(a, b):
    prev = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        cur = [i]
        for j, y in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x != y)))
        prev = cur
    return prev[-1]
ref = norm(' '.join(t for _, t in scene))
m = WhisperModel('large-v3-turbo', device='cpu', compute_type='int8')
out = {}
for f in sorted(glob.glob(os.path.join(here, 'demo', '[123] - *.mp3'))):
    if 'tung giong' in f: continue
    pcm = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], capture_output=True, check=True).stdout
    audio = np.frombuffer(pcm, np.int16).astype(np.float32) / 32768
    segs, _ = m.transcribe(audio, language='vi', beam_size=5, vad_filter=False)
    hyp = norm(' '.join(s.text for s in segs))
    rw, hw = ref.split(), hyp.split()
    out[os.path.basename(f)] = {'loi_chu_pct': round(100 * dist(rw, hw) / len(rw), 1),
                                'loi_ky_tu_pct': round(100 * dist(ref, hyp) / len(ref), 1), 'nghe_ra': hyp}
    print(os.path.basename(f), out[os.path.basename(f)], flush=True)
json.dump(out, open(os.path.join(here, 'demo', 'nghe-lai.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
