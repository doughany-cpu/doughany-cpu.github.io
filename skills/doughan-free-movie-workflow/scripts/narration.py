"""Narration with Kokoro TTS (free, offline).

Reads narration.json, writes build/vo/<KEY>.wav and build/vo/durations.json.
Each line is spoken sentence by sentence with an explicit pause after each,
which gives far better pacing than one long TTS call.

    python3 narration.py                 # all lines
    python3 narration.py --voices        # write a sample of every male/female English voice to build/vo/voices/
"""
import json, os, sys
import numpy as np, soundfile as sf
from common import MODELS, BUILD, PROJECT
from kokoro_onnx import Kokoro

cfg = json.load(open(os.path.join(PROJECT, 'narration.json')))
k = Kokoro(os.path.join(MODELS, 'kokoro-v1.0.onnx'), os.path.join(MODELS, 'voices-v1.0.bin'))
voice = cfg.get('voice', 'bm_george'); speed = cfg.get('speed', 0.86); lang = cfg.get('lang', 'en-gb')
out = os.path.join(BUILD, 'vo'); os.makedirs(out, exist_ok=True)

if '--voices' in sys.argv:
    os.makedirs(os.path.join(out, 'voices'), exist_ok=True)
    sample = cfg.get('sample', 'There is a sea no map remembers. It does not storm. It only waits.')
    for v in k.get_voices():
        if v[:2] in ('am', 'bm', 'af', 'bf'):
            a, sr = k.create(sample, voice=v, speed=speed, lang='en-us' if v[0] == 'a' else 'en-gb')
            sf.write(os.path.join(out, 'voices', v + '.wav'), a, sr)
    print('voice samples in build/vo/voices/'); sys.exit()

durs = {}; SR = 24000
for key, sents in cfg['lines'].items():
    parts = []
    for text, pause in sents:
        a, SR = k.create(text, voice=voice, speed=speed, lang=lang)
        a = np.asarray(a, dtype=np.float32)
        idx = np.where(np.abs(a) > 0.01)[0]                    # trim silence at both ends
        a = a[max(0, idx[0] - int(.03 * SR)):idx[-1] + int(.12 * SR)]
        parts += [a, np.zeros(int(pause * SR), np.float32)]
    a = np.concatenate(parts)
    sf.write(os.path.join(out, f'{key}.wav'), a, SR)
    durs[key] = round(len(a) / SR, 3)
    print(f'{key:>4}  {durs[key]:6.2f} s')
json.dump({'sr': SR, 'dur': durs}, open(os.path.join(out, 'durations.json'), 'w'), indent=1)
print('total speech', round(sum(durs.values()), 1), 's  ->  place each key in timeline.VO so it ends before the shot does')
