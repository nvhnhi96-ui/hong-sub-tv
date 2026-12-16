"""Demo 16/12/2026 (owner: "làm sao để có giọng đọc hay miễn phí, rồi gửi qua github chạy 1 ngày như đợt trước"):
the same GTA VI scene read by free voices, to pick by ear the voice for the next kho lồng tiếng run, and the time each
takes per line on a GitHub machine (the whole-game run must fit in about a day).
  vn    VieNeu-TTS v3 Turbo 3.8.4 (what the kho lồng tiếng uses now; Apache-2.0)
  zt    ZeroTTS (MIT code and weights, 8 voices)
  edge  Microsoft Edge read-aloud voices HoaiMy / NamMinh (edge-tts; free but unofficial, no licence for apps)
python demo5.py vn|zt|edge   -> voicekho/demo/<file>.mp3 and voicekho/demo/timing-<engine>.json"""
import asyncio, json, os, subprocess, sys, tempfile, time
import numpy as np, soundfile as sf

here = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(here, 'demo'); os.makedirs(out, exist_ok=True)
cfg = json.load(open(os.path.join(here, 'demo5.json'), encoding='utf-8'))
scene, sample = cfg['scene'], cfg['sample']
GAP = 0.45

def mp3(pcs, sr, name):
    wp = os.path.join(tempfile.gettempdir(), 's.wav')
    sf.write(wp, np.concatenate(pcs), sr, subtype='PCM_16')
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', wp, '-ac', '1', '-ar', '44100', '-b:a', '96k', os.path.join(out, name)], check=True)
    print('written', name)

def mono(a):
    return np.asarray(a, dtype=np.float32).reshape(-1)

def run(engine, say, sr, cast, label, voices_all=None):
    """say(text, voice) -> float32 mono at sr. Times every line (model loading excluded)."""
    say(scene[0][1], cast[scene[0][0]])      # warm-up, not timed
    pcs, secs, audio = [], [], 0.0
    for who, t in scene:
        t0 = time.perf_counter(); a = mono(say(t, cast[who])); secs.append(time.perf_counter() - t0)
        audio += len(a) / sr
        pcs += [a, np.zeros(int(sr * GAP), np.float32)]
        print(f'{who:3} {cast[who]:28} {secs[-1]:6.2f}s  {t}')
    mp3(pcs, sr, label + '.mp3')
    if voices_all:                            # every voice of the engine says the same sample line
        pcs = []
        for v in voices_all:
            pcs += [mono(say(sample, v)), np.zeros(int(sr * 0.8), np.float32)]
        mp3(pcs, sr, label + ' - tung giong.mp3')
    per = sum(secs) / len(secs)
    tm = {'engine': engine, 'cast': cast, 'sec_per_line': round(per, 2), 'audio_sec_per_line': round(audio / len(scene), 2),
          # a game like GTA VI: 425,327 shop lines, 20 GitHub jobs at once (GitHub's limit)
          'gta6_hours_20_jobs': round(425327 * per / 20 / 3600, 1)}
    json.dump(tm, open(os.path.join(out, 'timing-' + engine + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('TIMING', json.dumps(tm, ensure_ascii=False))

which = sys.argv[1]
if which == 'vn':
    from vieneu import Vieneu
    tts = Vieneu(backend='onnx', precision='fp32'); sr = getattr(tts, 'sample_rate', 48000)
    cast = {'L': 'Trúc Ly', 'J': 'Đức Trí', 'T1': 'Thiện Minh', 'T2': 'Quang Sơn'}
    run('vn', lambda t, v: tts.infer(t, voice=v), sr, cast, '1 - VieNeu (dang dung)')
elif which == 'zt':
    from zerotts import ZeroTTS
    tts = ZeroTTS.from_pretrained('zeroweight-ai/ZeroTTS'); sr = tts.sample_rate
    names = tts.list_voices(); meta = {}
    for n in names:
        v = tts.load_voice(n); meta[n] = (v.gender, v.tags, v.display_name)
    print('ZeroTTS voices:', json.dumps(meta, ensure_ascii=False))
    def g(n): return ((meta[n][0] or '') + ' ' + ' '.join(meta[n][1])).lower()
    fem = [n for n in names if any(k in g(n) for k in ('female', 'nữ', 'nu'))]
    male = [n for n in names if n not in fem]
    if not fem: fem = names[:1]
    if not male: male = names
    cast = {'L': fem[0], 'J': male[0], 'T1': male[1 % len(male)], 'T2': male[2 % len(male)]}
    run('zt', lambda t, v: tts.synthesize(t, voice=v), sr, cast, '2 - ZeroTTS', names)
elif which == 'edge':
    import edge_tts
    V = {'L': ('vi-VN-HoaiMyNeural', '+0Hz'), 'J': ('vi-VN-NamMinhNeural', '+0Hz'),
         'T1': ('vi-VN-NamMinhNeural', '-12Hz'), 'T2': ('vi-VN-NamMinhNeural', '+10Hz')}
    sr = 24000
    def say(t, v):
        voice, pitch = v.split('|')
        with tempfile.TemporaryDirectory() as td:
            m, w = os.path.join(td, 'a.mp3'), os.path.join(td, 'a.wav')
            for k in range(6):                # the service sometimes closes the connection before any audio
                try: asyncio.run(edge_tts.Communicate(t, voice, pitch=pitch).save(m)); break
                except Exception as e:
                    print('  edge retry', k + 1, str(e)[:90])
                    if k == 5: raise
                    time.sleep(3 + 4 * k)
            subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', m, '-ac', '1', '-ar', str(sr), w], check=True)
            return sf.read(w, dtype='float32')[0]
    cast = {k: a + '|' + b for k, (a, b) in V.items()}
    run('edge', say, sr, cast, '3 - Edge HoaiMy NamMinh')
