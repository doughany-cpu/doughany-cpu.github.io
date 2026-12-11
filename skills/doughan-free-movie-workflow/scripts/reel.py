"""Vertical Reel / Short / TikTok (1080x1920) cut from the finished 16:9 picture.

timeline.REEL = {
  'segments': [(film_in, film_out, crop_cx_start, crop_cx_end), ...],  # crop centre in master pixels (0..1920)
  'end_card': 2.6,                                                     # seconds
  'end_lines': ['THE TITLE', 'a short film', 'Full film  ·  link in bio'],
  'top_title': True,                                                   # small title for the first 3 s
}
Cut boundaries should sit in the silences between narration sentences (read them from the .srt).
Captions are burned in from the .srt (subtitles.py first). Audio: voice cut with picture, bed crossfaded,
loudness -14 LUFS for Instagram/TikTok.  Output: <Title>_Reel_9x16.mp4
"""
import os, subprocess
import numpy as np, soundfile as sf
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from common import BUILD, PROJECT, font, ease
from common import load_timeline
T = load_timeline()

W, H, FPS = 1080, 1920, T.FPS
SW, SH = T.W, T.H
CW = SH * W / H
R = T.REEL; SEG = R['segments']; END_CARD = R.get('end_card', 2.6)
TOTAL = sum(b - a for a, b, _, _ in SEG) + END_CARD
TITLE = getattr(T, 'TITLE', 'Film')
CAP_Y = R.get('caption_y', 1180)        # above Instagram's bottom buttons

def t_of(s):
    h, m, rest = s.split(':'); sec, ms = rest.split(','); return int(h) * 3600 + int(m) * 60 + int(sec) + int(ms) / 1000
cues = []
srt = os.path.join(PROJECT, TITLE.replace(' ', '_') + '.en.srt')
if os.path.exists(srt):
    for block in open(srt).read().strip().split('\n\n'):
        ls = block.split('\n'); a, b = [t_of(x.strip()) for x in ls[1].split('-->')]; tx = ' '.join(ls[2:])
        if not tx.isupper(): cues.append((a, b, tx))
reel_cues = []; rt = 0.0
for a, b, _, _ in SEG:
    for ca, cb, tx in cues:
        s0, s1 = max(ca, a), min(cb, b)
        if s1 - s0 > 0.4: reel_cues.append((rt + s0 - a, rt + s1 - a, tx))
    rt += b - a

_cap = {}
def caption_layer(txt):
    if txt not in _cap:
        im = Image.new('L', (W, 420), 0); d = ImageDraw.Draw(im); f = ImageFont.truetype(font('serif_bold'), 62)
        lines = ['']
        for w in txt.split():
            t = (lines[-1] + ' ' + w).strip()
            if d.textlength(t, font=f) <= 900: lines[-1] = t
            else: lines.append(w)
        y = 210 - len(lines) * 38
        for ln in lines: d.text(((W - d.textlength(ln, font=f)) / 2, y), ln, font=f, fill=255); y += 76
        m = np.asarray(im).astype(np.float32) / 255
        sh = np.asarray(im.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(6))).astype(np.float32) / 255
        _cap[txt] = (m, sh)
    return _cap[txt]

def draw_caption(a, t):
    for s, e, tx in reel_cues:
        if s - 0.12 <= t <= e + 0.12:
            al = min(1, (t - s + .12) / .12, (e + .12 - t) / .12); m, sh = caption_layer(tx)
            reg = a[CAP_Y:CAP_Y + 420]
            reg *= (1 - np.clip(sh * 1.4, 0, 1)[..., None] * 0.78 * al)
            reg[:] = reg * (1 - m[..., None] * al) + np.array([1, .95, .84], np.float32) * m[..., None] * al
    return a

def card(lines):
    im = Image.new('L', (W, H), 0); d = ImageDraw.Draw(im)
    for txt, kind, size, y, sp in lines:
        f = ImageFont.truetype(font(kind), size)
        if sp:
            ws = [d.textlength(c, font=f) for c in txt]; x = (W - sum(ws) - sp * (len(txt) - 1)) / 2
            for c, w in zip(txt, ws): d.text((x, y), c, font=f, fill=255); x += w + sp
        else: d.text(((W - d.textlength(txt, font=f)) / 2, y), txt, font=f, fill=255)
    return np.asarray(im).astype(np.float32) / 255
el = R.get('end_lines', [TITLE.upper(), 'a short film', 'Full film  ·  link in bio'])
END = card([(el[0], 'serif', 64, 820, 9)] + [(x, 'serif_italic', 44, 930 + 120 * i, 0) for i, x in enumerate(el[1:])])
TOP = card([(TITLE.upper(), 'serif', 50, 170, 8)])

def overlay(a, mask, al, col=(1, .93, .8)):
    sh = np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(8))).astype(np.float32) / 255
    a = a * (1 - sh[..., None] * .6 * al)
    return a * (1 - mask[..., None] * al) + np.array(col, np.float32) * mask[..., None] * al

def frames(a0, b0, c0, c1):
    n = int(round((b0 - a0) * FPS))
    p = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-ss', f'{a0:.3f}', '-i', os.path.join(BUILD, 'picture.mp4'),
                          '-frames:v', str(n), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
    for i in range(n):
        buf = p.stdout.read(SW * SH * 3)
        if len(buf) < SW * SH * 3: break
        im = Image.frombytes('RGB', (SW, SH), buf)
        cx = c0 + (c1 - c0) * ease(i / max(n - 1, 1)); x0 = min(max(cx - CW / 2, 0), SW - CW); s = CW / W
        yield np.asarray(im.transform((W, H), Image.AFFINE, (s, 0, x0, 0, s, 0), resample=Image.BICUBIC)).astype(np.float32) / 255
    p.wait()

os.makedirs(os.path.join(BUILD, 'reel'), exist_ok=True)
pic = os.path.join(BUILD, 'reel', 'picture.mp4')
out = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS),
                        '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', pic], stdin=subprocess.PIPE)
fi = 0; last = None
for a0, b0, c0, c1 in SEG:
    for f in frames(a0, b0, c0, c1):
        t = fi / FPS
        if R.get('top_title', True) and t < 3.2: f = overlay(f, TOP, ease(t / .6) * (1 - ease((t - 2.6) / .6)))
        f = draw_caption(f, t); out.stdin.write((np.clip(f, 0, 1) * 255).astype(np.uint8).tobytes()); fi += 1; last = f
bg = np.asarray(Image.fromarray((last * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(14))).astype(np.float32) / 255
for i in range(int(END_CARD * FPS)):
    u = ease(i / (0.6 * FPS)); f = overlay(last * (1 - u) + bg * 0.35 * u, END, u)
    f = f * (1 - ease((i - (END_CARD - .5) * FPS) / (.5 * FPS)))
    out.stdin.write((np.clip(f, 0, 1) * 255).astype(np.uint8).tobytes())
out.stdin.close(); out.wait()

vo, sr = sf.read(os.path.join(BUILD, 'vo_track.wav'), dtype='float32'); bed, _ = sf.read(os.path.join(BUILD, 'bed.wav'), dtype='float32')
N = int(TOTAL * sr); V = np.zeros(N, np.float32); B = np.zeros((N, 2), np.float32)
xf = int(.35 * sr); vf = int(.03 * sr); pos = 0
for k, (a0, b0, _, _) in enumerate(SEG):
    i0, i1 = int(a0 * sr), int(b0 * sr); n = i1 - i0
    v = vo[i0:i1].copy(); v[:vf] *= np.linspace(0, 1, vf); v[-vf:] *= np.linspace(1, 0, vf); V[pos:pos + n] += v[:N - pos]
    tail = int(END_CARD * sr) if k == len(SEG) - 1 else xf
    bs = bed[max(i0 - xf // 2, 0):i1 + tail].copy(); m = len(bs)
    ramp = np.ones(m, np.float32); ramp[:xf] = np.linspace(0, 1, xf); ramp[-xf:] = np.minimum(ramp[-xf:], np.linspace(1, 0, xf))
    st = max(pos - xf // 2, 0); m = min(m, N - st); B[st:st + m] += bs[:m] * ramp[:m, None]; pos += n
fade = np.ones(N, np.float32); fade[-int(1.2 * sr):] = np.linspace(1, 0, int(1.2 * sr))
mix = np.tanh((B + V[:, None] * 0.95) * fade[:, None] * 1.1) / np.tanh(1.1)
aud = os.path.join(BUILD, 'reel', 'audio.wav'); sf.write(aud, mix, sr, subtype='PCM_24')
dest = os.path.join(PROJECT, TITLE.replace(' ', '_') + '_Reel_9x16.mp4')
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', pic, '-i', aud, '-map', '0:v', '-map', '1:a', '-c:v', 'libx264',
                '-preset', 'slow', '-crf', '19', '-maxrate', '10M', '-bufsize', '20M', '-pix_fmt', 'yuv420p',
                '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
                '-movflags', '+faststart', '-shortest', dest], check=True)
print(dest, f'{TOTAL:.1f} s, {len(reel_cues)} captions')
