"""YouTube subtitles (.srt) timed from the actual narration audio.

Finds each sentence inside build/vo/<KEY>.wav (by the silences the narration script inserted),
offsets it by its place in timeline.VO, merges very short lines, splits long ones at a comma,
wraps to two lines of ~42 characters. Output: <Title>.en.srt in the project folder.
"""
import json, os
import numpy as np, soundfile as sf
from common import BUILD, PROJECT, srt_time
from common import load_timeline
T = load_timeline()

LINES = json.load(open(os.path.join(PROJECT, 'narration.json')))['lines']

def speech_runs(a, sr, min_gap):
    hop = int(.01 * sr); e = np.array([np.abs(a[i:i + hop]).max() for i in range(0, len(a), hop)])
    runs = []; start = None; last = None
    for i, v in enumerate(e > 0.012):
        if v:
            if start is None: start = i
            elif (i - last) * .01 > min_gap: runs.append((start * .01, (last + 1) * .01)); start = i
            last = i
    runs.append((start * .01, (last + 1) * .01)); return runs

cues = []
for key, t0 in T.VO:
    a, sr = sf.read(os.path.join(BUILD, 'vo', f'{key}.wav'), dtype='float32'); sents = LINES[key]
    runs = speech_runs(a, sr, 0.33)
    while len(runs) > len(sents):                         # merge across the smallest gaps
        g = [runs[i + 1][0] - runs[i][1] for i in range(len(runs) - 1)]
        i = int(np.argmin(g)); runs[i:i + 2] = [(runs[i][0], runs[i + 1][1])]
    if len(runs) < len(sents):                            # fallback: spread by text length
        tot = sum(len(s) for s, _ in sents); pos = runs[0][0]; span = runs[-1][1] - runs[0][0]; runs = []
        for s, _ in sents: d = span * len(s) / tot; runs.append((pos, pos + d)); pos += d
    for (s, e), (txt, _) in zip(runs, sents):
        cues.append([t0 + s - 0.05, t0 + e + 0.25, txt])

merged = []
for c in cues:
    if merged and (c[1] - c[0] < 1.4 or merged[-1][1] - merged[-1][0] < 1.4) and c[0] - merged[-1][1] < 0.9 \
            and len(merged[-1][2]) + len(c[2]) < 70:
        merged[-1] = [merged[-1][0], c[1], merged[-1][2] + ' ' + c[2]]
    else:
        merged.append(c)
out = []
for st, en, tx in merged:
    if len(tx) > 84 and ',' in tx:
        k = min([i for i, ch in enumerate(tx) if ch == ','], key=lambda i: abs(i - len(tx) / 2)) + 1
        a, b = tx[:k].strip(), tx[k:].strip(); mid = st + (en - st) * len(a) / len(tx)
        out += [[st, mid, a], [mid + 0.05, en, b]]
    else:
        out.append([st, en, tx])
for i in range(len(out) - 1):
    out[i][1] = min(max(out[i][1], out[i][0] + 1.2), out[i + 1][0] - 0.05)

def wrap(t, n=42):
    if len(t) <= n: return t
    w = t.split()
    return min((max(len(' '.join(w[:k])), len(' '.join(w[k:]))), ' '.join(w[:k]) + '\n' + ' '.join(w[k:])) for k in range(1, len(w)))[1]

title = getattr(T, 'TITLE', 'Film'); fn = os.path.join(PROJECT, title.replace(' ', '_') + '.en.srt')
with open(fn, 'w') as f:
    i = 1
    tc = getattr(T, 'SUBTITLE_TITLE_CARD', None)          # e.g. (0.9, 4.6) shows the title as cue 1
    if tc: f.write(f'1\n{srt_time(tc[0])} --> {srt_time(tc[1])}\n{title.upper()}\n\n'); i = 2
    for s, e, t in out:
        f.write(f'{i}\n{srt_time(s)} --> {srt_time(e)}\n{wrap(t)}\n\n'); i += 1
print(fn, f'({i - 1} cues)')
