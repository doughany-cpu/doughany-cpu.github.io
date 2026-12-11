"""Score + sound design composed in code -> build/music.wav and build/sfx.wav (44.1 kHz stereo).

Everything is driven by timeline.SCORE (see templates/timeline.py):
  progressions  [(start, end, ['Dm','Bb','F','C'], seconds_per_chord), ...]   chord names: C, F#, Bb, Dm, G#m ...
  intensity     [(t, v), ...]  0 = silence, 1 = full, 1.5 = peak. Drives pad, strings, choir, drone
                (or give explicit 'pad', 'strings', 'choir', 'drone' curves to override)
  piano         [(t, v), ...]  level of the piano arpeggios
  theme         [(midi, beat_offset_s), ...] and theme_at [t, ...]  the recurring motif
  notes         [(t, midi, velocity), ...]   single held notes (an opening note that returns at the end)
  arps          [(t, [midi, ...], spacing_s), ...]  e.g. the final major arpeggio
  hits          [('riser', t, dur, gain), ('boom', t, gain), ('shimmer', t, dur, gain)]  aligned to picture moments
  ambience      {'sea': [(t, v)...], 'wind': [(t, v)...]}
"""
import os, re
import numpy as np, soundfile as sf
from scipy.signal import fftconvolve, butter, sosfilt
from common import BUILD
from common import load_timeline
T = load_timeline()

SR = 44100
N = int(T.TOTAL * SR)
rng = np.random.default_rng(3)
t_all = np.arange(N) / SR
S = T.SCORE

def mf(m): return 440.0 * 2 ** ((m - 69) / 12)
def env(points):
    if not points: return np.zeros(N, np.float32)
    ts, vs = zip(*points); return np.interp(t_all, ts, vs).astype(np.float32)

NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def chord(name):
    """'Dm' -> open voicing [root, fifth, root+12, third+12, fifth+12] around the bass clef"""
    m = re.fullmatch(r'([A-G])([#b]?)(m?)', name)
    if not m: raise SystemExit(f'bad chord name {name}')
    pc = NOTE[m.group(1)] + {'#': 1, 'b': -1, '': 0}[m.group(2)]
    root = 45 + (pc - 9) % 12                     # bass between A2 and G#3
    third = 3 if m.group(3) else 4
    return [root, root + 7, root + 12, root + 12 + third, root + 19]

PLAN = []
for start, end, seq, step in S['progressions']:
    t = start; i = 0
    while t < end - 1e-6:
        d = min(step, end - t); PLAN.append((t, d, chord(seq[i % len(seq)]))); t += d; i += 1

def tone(freq, dur, harm, att, rel, vib=0.0, det=0.0, phase=0.0):
    n = int(dur * SR); tt = np.arange(n) / SR
    f = freq * (1 + det) * (1 + vib * np.sin(2 * np.pi * 5.2 * tt + phase))
    ph = 2 * np.pi * np.cumsum(f) / SR
    y = np.zeros(n, np.float32)
    for k, a in harm:
        if freq * k < 16000: y += a * np.sin(k * ph + phase * k).astype(np.float32)
    e = np.minimum(1, tt / att) * np.minimum(1, (dur - tt) / rel)
    return y * np.clip(e, 0, 1).astype(np.float32)

def place(buf, y, t0, pan=0.0, g=1.0):
    i = int(t0 * SR)
    if i >= N or i < 0: return
    y = y[:N - i]; l = np.cos((pan + 1) * np.pi / 4); r = np.sin((pan + 1) * np.pi / 4)
    buf[i:i + len(y), 0] += y * g * l; buf[i:i + len(y), 1] += y * g * r

def choir_harm(freq):   # an "aah" vowel: harmonics weighted by formants
    out = []
    for k in range(1, 14):
        fk = freq * k
        a = np.exp(-((fk - 700) / 220) ** 2) + .7 * np.exp(-((fk - 1150) / 260) ** 2) + .25 * np.exp(-((fk - 2600) / 400) ** 2)
        out.append((k, a / k ** .3 + (0.3 if k == 1 else 0)))
    return out

PAD_H = [(1, 1), (2, .45), (3, .22), (4, .12), (5, .06)]
STR_H = [(k, 1 / k) for k in range(1, 11)]
pad = np.zeros((N, 2), np.float32); strings = np.zeros((N, 2), np.float32)
choir = np.zeros((N, 2), np.float32); drone = np.zeros((N, 2), np.float32)
for t0, d, notes in PLAN:
    dd = d + 2.5                                     # overlap for legato
    for j, m in enumerate(notes):
        for det, pan in ((-0.003, -.5), (0.003, .5)):
            place(pad, tone(mf(m), dd, PAD_H, 2.0, 2.5, det=det), t0, pan, .055)
        place(strings, tone(mf(m + 12), dd, STR_H, 2.5, 2.5, vib=.004, phase=j), t0, (j - 2) * .3, .035)
        if j >= 1:
            place(choir, tone(mf(m + 12), dd, choir_harm(mf(m + 12)), 3.0, 3.0, vib=.003, phase=j * 2), t0, (j - 2.5) * .35, .05)
    place(drone, tone(mf(notes[0] - 12), dd, [(1, 1), (2, .5), (3, .2)], 2.5, 2.5), t0, 0, .14)

def piano(m, vel=1.0, dur=5.0):
    f = mf(m); n = int(dur * SR); tt = np.arange(n) / SR; y = np.zeros(n, np.float32)
    for k in range(1, 10):
        fk = f * k * np.sqrt(1 + 0.0004 * k * k)
        if fk > 15000: break
        y += (1 / k ** 1.3) * np.exp(-tt * (0.7 + 0.45 * k)) * np.sin(2 * np.pi * fk * tt)
    y *= np.minimum(1, tt / 0.004) * np.minimum(1, (dur - tt) / 0.3)
    return y.astype(np.float32) * vel

pno = np.zeros((N, 2), np.float32)
pl = env(S.get('piano', [(0, 1), (T.TOTAL, 1)]))
for t0, d, notes in PLAN:                             # sparse arpeggios over each chord
    up = [notes[2] + 12, notes[3] + 12, notes[4] + 12, notes[3] + 12]
    k = 0; tt = t0 + 0.25
    while tt < t0 + d - 0.2:
        if rng.random() < 0.8:
            m = up[k % 4] if rng.random() < .85 else up[k % 4] + 12
            place(pno, piano(m, .16 * pl[min(int(tt * SR), N - 1)] * rng.uniform(.75, 1.0)), tt + rng.normal(0, .02), rng.uniform(-.4, .4))
        k += 1; tt += 1.5
    place(pno, piano(notes[0], .20 * pl[min(int(t0 * SR), N - 1)], 6.0), t0, -.2)
for start in S.get('theme_at', []):
    for m, dt in S.get('theme', []): place(pno, piano(m + 12, .30), start + dt, .1)
for t0, m, vel in S.get('notes', []): place(pno, piano(m, vel, 8), t0, 0)
for t0, ms, sp in S.get('arps', []):
    for j, m in enumerate(ms): place(pno, piano(m, .28, 8), t0 + j * sp, .1)

I = env(S['intensity'])
lay = {
    'pad': env(S['pad']) if 'pad' in S else np.clip(0.15 + 0.75 * I, 0, 1.4),
    'strings': env(S['strings']) if 'strings' in S else np.clip((I - 0.35) * 1.6, 0, 1.6),
    'choir': env(S['choir']) if 'choir' in S else np.clip((I - 0.6) * 1.6, 0, 1.0),
    'drone': env(S['drone']) if 'drone' in S else 0.5 + 0.5 * I,
}
music = pad * lay['pad'][:, None] + strings * lay['strings'][:, None] + choir * lay['choir'][:, None] + drone * lay['drone'][:, None] + pno

# ---------- sound design ----------
def lp(x, fc): return sosfilt(butter(2, fc, 'low', fs=SR, output='sos'), x)
def bp(x, lo, hi): return sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), x)
sfx = np.zeros((N, 2), np.float32)
noise = rng.normal(0, 1, (N, 2)).astype(np.float32)
amb = S.get('ambience', {})
if amb.get('sea'):
    sea = np.stack([lp(noise[:, c], 700) for c in range(2)], 1)
    swell = (0.55 + 0.45 * np.sin(2 * np.pi * t_all / 7.5)) * (0.7 + 0.3 * np.sin(2 * np.pi * t_all / 3.1 + 1))
    lap = np.stack([bp(noise[:, c], 1500, 5000) for c in range(2)], 1) * (np.clip(np.sin(2 * np.pi * t_all / 2.7), 0, 1) ** 6)[:, None]
    sfx += (sea * 0.60 * swell[:, None] + lap * 0.10) * env(amb['sea'])[:, None]
if amb.get('wind'):
    wind = np.stack([bp(noise[::-1, c].copy(), 300, 1400) for c in range(2)], 1) * (0.6 + 0.4 * np.sin(2 * np.pi * t_all / 5.3))[:, None]
    sfx += wind * 0.30 * env(amb['wind'])[:, None]

def boom(t0, g):
    n = int(5 * SR); tt = np.arange(n) / SR; f = 32 + 60 * np.exp(-tt * 6)
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 1.1) + lp(rng.normal(0, 1, n), 900) * np.exp(-tt * 3) * .5
    place(sfx, y.astype(np.float32), t0, 0, g)
def riser(t0, dur, g):
    n = int(dur * SR); tt = np.arange(n) / SR; x = rng.normal(0, 1, n); y = np.zeros(n)
    for i in range(0, n, 2048):
        fc = 400 + 5000 * (i / n) ** 2
        seg = bp(x[i:i + 4096], fc * .7, min(fc * 1.4, 20000))[:min(2048, n - i)]; y[i:i + len(seg)] = seg
    place(sfx, (y * (tt / dur) ** 2.2).astype(np.float32), t0, 0, g)
def shimmer(t0, dur, g):
    for _ in range(70):
        place(sfx, piano(int(rng.choice([86, 89, 93, 98, 101, 105])), rng.uniform(.3, 1), 2.5) * .5,
              t0 + rng.random() * dur, rng.uniform(-.8, .8), g)
for h in S.get('hits', []):
    {'boom': lambda h: boom(h[1], h[2]), 'riser': lambda h: riser(h[1], h[2], h[3]),
     'shimmer': lambda h: shimmer(h[1], h[2], h[3])}[h[0]](h)

def reverb(x, secs, wet):
    n = int(secs * SR); tt = np.arange(n) / SR
    ir = rng.normal(0, 1, (n, 2)) * np.exp(-tt * 6.9 / secs)[:, None]
    ir = np.stack([lp(ir[:, c], 6000) for c in range(2)], 1); ir /= np.sqrt((ir ** 2).sum(0))
    w = np.stack([fftconvolve(x[:, c], ir[:, c])[:len(x)] for c in range(2)], 1)
    return x * (1 - wet) + w * wet * 2.2

music = reverb(music, 4.0, .45); sfx = reverb(sfx, 2.5, .25)
for a, name in ((music, 'music'), (sfx, 'sfx')):
    a = a / max(1e-6, np.abs(a).max()) * 0.9
    sf.write(os.path.join(BUILD, f'{name}.wav'), a.astype(np.float32), SR)
print('build/music.wav  build/sfx.wav')
