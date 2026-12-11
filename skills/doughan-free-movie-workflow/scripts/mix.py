"""Mix: places narration on the timeline, ducks the score under it, soft-limits.

Writes build/mix.wav (final mix), build/vo_track.wav and build/bed.wav (stems the Reel cutter uses).
Prints loudness per 10 s so you can see the balance without listening.
"""
import os
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve
from common import BUILD
from common import load_timeline
T = load_timeline()

SR = 44100; N = int(T.TOTAL * SR)
music, _ = sf.read(os.path.join(BUILD, 'music.wav'), dtype='float32')
sfx, _ = sf.read(os.path.join(BUILD, 'sfx.wav'), dtype='float32')
MUSIC_GAIN = getattr(T, 'MUSIC_GAIN', 0.62); SFX_GAIN = getattr(T, 'SFX_GAIN', 0.42)

vo = np.zeros(N, np.float32)
for key, t0 in T.VO:
    a, sr = sf.read(os.path.join(BUILD, 'vo', f'{key}.wav'), dtype='float32')
    if sr != SR:   # Kokoro renders at 24 kHz
        x = np.arange(int(len(a) * SR / sr)) * sr / SR
        a = np.interp(x, np.arange(len(a)), a).astype(np.float32)
    i = int(t0 * SR); vo[i:i + len(a)] += a[:max(0, N - i)]

vo = sosfilt(butter(2, 90, 'high', fs=SR, output='sos'), vo)                 # clean low end
vo = vo + 0.18 * sosfilt(butter(2, [2500, 6000], 'band', fs=SR, output='sos'), vo)   # presence
rng = np.random.default_rng(1); n = int(1.2 * SR); tt = np.arange(n) / SR
ir = rng.normal(0, 1, n) * np.exp(-tt * 6.9 / 1.2); ir /= np.sqrt((ir ** 2).sum())
vo = vo + 0.12 * fftconvolve(vo, ir)[:N]                                       # light room
vo = (vo / max(np.abs(vo).max(), 1e-6) * 0.85).astype(np.float32)

lvl = np.abs(vo); e = np.zeros(N, np.float32); cur = 0.0; step = 64
rel = np.exp(-1 / (0.6 * SR)) ** step
for i in range(0, N, step):
    v = lvl[i:i + step].max(); cur = v if v > cur else cur * rel; e[i:i + step] = cur
e = np.clip(e / 0.25, 0, 1)
duck = 1 - 0.55 * e                                                            # ~7 dB under the voice

bed = music * MUSIC_GAIN * duck[:, None] + sfx * SFX_GAIN * (1 - 0.3 * e)[:, None]
sf.write(os.path.join(BUILD, 'vo_track.wav'), vo, SR)
sf.write(os.path.join(BUILD, 'bed.wav'), bed.astype(np.float32), SR)
mix = bed + vo[:, None] * 0.95
mix = np.tanh(mix * 1.1) / np.tanh(1.1)                                        # soft limiter
sf.write(os.path.join(BUILD, 'mix.wav'), mix.astype(np.float32), SR, subtype='PCM_24')

m = mix.mean(1)
print('dBFS per 10 s:', ' '.join(f'{20 * np.log10(np.sqrt((m[int(t * SR):int((t + 5) * SR)] ** 2).mean()) + 1e-9):.0f}'
                                  for t in range(0, int(T.TOTAL) - 4, 10)))
print('build/mix.wav')
