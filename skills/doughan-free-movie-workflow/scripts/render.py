"""Picture renderer: stills -> animated film (build/picture.mp4).

For each shot it crops the painting with an eased camera move, then warps it with the
painting's depth map (2.5D parallax: near things move more than far things), adds
fog between depth layers, light effects and particles, crossfades/flashes between
shots, titles, grade, vignette and grain.

    python3 render.py stills 4 20 45.5     # quick check frames -> build/still_*.jpg (+ build/contact.jpg)
    python3 render.py                      # full render (parallel chunks)
    python3 render.py --from 100 --to 115  # render only part of the film (build/picture_part.mp4)
"""
import sys, os, math, subprocess
import numpy as np, cv2
from multiprocessing import Pool
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from common import BUILD, font, image_path, ease
from common import load_timeline
T = load_timeline()

W, H, FPS = T.W, T.H, T.FPS
SHOTS = T.SHOTS
GRAIN_AMT = getattr(T, 'GRAIN', 0.018)       # film grain; set 0 for smaller files
PARALLAX = getattr(T, 'PARALLAX', (26.0, 0.05))  # default (lateral px, dolly) per shot

YY, XX = np.mgrid[0:H, 0:W].astype(np.float32)

# ---------- sources ----------
_cache = {}
def src(name, dim=False):
    key = (name, dim)
    if key not in _cache:
        im = Image.open(image_path(T.IMG, name)).convert('RGB')
        if dim:   # "before the light comes on": darker, cooler, highlights clipped
            a = np.asarray(im).astype(np.float32) / 255
            lum = a.mean(axis=2, keepdims=True)
            a = np.minimum(a, 0.55)
            a = a * 0.42 * np.array([0.85, 0.95, 1.15]) + lum * 0.05
            im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
        _cache[key] = im
    return _cache[key]

def rect_px(im, r):
    """(cx, cy, w) fractions of the source -> pixel crop with the output aspect ratio"""
    iw, ih = im.size; cx, cy, w = r; asp = H / W
    wpx = w * iw; hpx = wpx * asp
    if hpx > ih: hpx = ih; wpx = hpx / asp
    if wpx > iw: wpx = iw; hpx = wpx * asp
    x0 = min(max(cx * iw - wpx / 2, 0), iw - wpx)
    y0 = min(max(cy * ih - hpx / 2, 0), ih - hpx)
    return x0, y0, wpx, hpx

_dcache = {}
def depth_of(name):
    """depth map (1 = near), dilated + smoothed so foreground edges stay clean"""
    if name not in _dcache:
        p = os.path.join(BUILD, 'depth', f'{name}.npy')
        if not os.path.exists(p):
            raise SystemExit(f'missing {p}: run depth.py first')
        d = np.load(p)
        d = cv2.dilate(d, np.ones((9, 9), np.uint8))
        d = cv2.GaussianBlur(d, (0, 0), 4)
        _dcache[name] = d
    return _dcache[name]

_FOG = None
def fog_tex():
    global _FOG
    if _FOG is None:
        rng = np.random.default_rng(11); acc = np.zeros((270, 960), np.float32)
        for k, amp in ((6, 1), (12, .5), (24, .25), (48, .12)):
            g = rng.random((k, k * 4 + 1)).astype(np.float32)
            g[:, -1] = g[:, 0]                                    # wraps horizontally
            acc += amp * cv2.resize(g, (960, 270), interpolation=cv2.INTER_CUBIC)
        acc = (acc - acc.min()) / (acc.max() - acc.min())
        _FOG = np.clip((acc - .35) * 1.8, 0, 1)
    return _FOG

def seed_of(name):
    return sum(map(ord, name))          # stable across processes (unlike hash())

# ---------- one shot at time t ----------
def frame_of(shot, t):
    name, img, t0, t1, ra, rb, tin, fx = shot
    im = src(img, fx.get('dim')); arr = np.asarray(im)
    p = (t - t0) / (t1 - t0)
    u = ease(p) * 0.85 + p * 0.15
    r = tuple(a + (b - a) * u for a, b in zip(ra, rb))
    r = (r[0], r[1], r[2] * 0.95)                       # overscan so parallax never shows edges
    x0, y0, wp, hp = rect_px(im, r); s = wp / W
    # 2.5D camera: lateral drift + dolly, displacement scaled by (depth - focus)
    pan = rb[0] - ra[0]; zin = ra[2] - rb[2]
    A, D = fx.get('par', PARALLAX)
    sgn = (1 if pan >= 0 else -1) if abs(pan) > .01 else (1 if seed_of(name) % 2 else -1)
    camx = (p - 0.5) * 2 * A * sgn; camy = (p - 0.5) * A * 0.25
    dol = D * p * (1 if zin >= -0.01 else -1)
    dep = depth_of(img); df = fx.get('focus', 0.55)
    bx = x0 + s * XX; by = y0 + s * YY; rx = XX - W / 2; ry = YY - H / 2
    d = cv2.remap(dep, bx, by, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    for _ in range(2):                                   # refine depth at the displaced position
        kk = d - df
        mx = bx - s * (camx * kk + rx * dol * kk); my = by - s * (camy * kk + ry * dol * kk)
        d = cv2.remap(dep, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    a = cv2.remap(arr, mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT).astype(np.float32) / 255
    if 'fog' in fx:                                      # fog drifting between depth layers
        amt, col = fx['fog']
        tex = np.roll(fog_tex(), int(t * 9) % 960, axis=1)
        tex2 = np.roll(fog_tex()[::-1], -int(t * 5) % 960, axis=1)
        f = cv2.resize(tex * .6 + tex2 * .4, (W, H), interpolation=cv2.INTER_LINEAR)
        m = (f * amt * np.clip(1.15 - d, 0, 1) ** 1.3)[..., None]
        a = a * (1 - m) + np.array(col, np.float32) * m
    def to_screen(px, py):   # source fraction -> screen px
        iw, ih = im.size
        return ((px * iw - x0) / s, (py * ih - y0) / s)
    return apply_fx(a, shot, t, to_screen, 1 / s)

# ---------- effects ----------
def add_glow(a, x, y, rad, col, amt):
    x0, x1 = int(max(x - 3 * rad, 0)), int(min(x + 3 * rad, W))
    y0, y1 = int(max(y - 3 * rad, 0)), int(min(y + 3 * rad, H))
    if x1 <= x0 or y1 <= y0: return
    d2 = (XX[y0:y1, x0:x1] - x) ** 2 + (YY[y0:y1, x0:x1] - y) ** 2
    g = np.exp(-d2 / (2 * rad * rad))[..., None] * amt
    reg = a[y0:y1, x0:x1]
    a[y0:y1, x0:x1] = 1 - (1 - reg) * (1 - g * np.array(col, np.float32))   # screen blend

PARTICLES = {  # kind: (count, colour)
    'leaves': (26, (1.0, .78, .32)), 'embers': (40, (1.0, .65, .25)),
    'motes': (45, (1.0, .85, .5)), 'dust': (55, (1.0, .8, .55)), 'snow': (70, (.95, .97, 1.0)),
}
def particles(a, seed, t, kind):
    n, col = PARTICLES[kind]
    rng = np.random.default_rng(seed)
    px = rng.random(n); py = rng.random(n); sp = rng.uniform(.5, 1.5, n)
    ph = rng.random(n) * 6.28; sz = rng.uniform(.6, 1.4, n)
    for i in range(n):
        if kind == 'leaves':      # falling, swaying
            y = ((py[i] + t * 0.07 * sp[i]) % 1.15 - .08) * H
            x = (px[i] * W + 60 * math.sin(t * 0.9 * sp[i] + ph[i]) + t * 18) % (W + 80) - 40
            add_glow(a, x, y, 3.2 * sz[i], col, .85)
        elif kind == 'embers':    # rising sparks
            y = (1.05 - (py[i] + t * 0.10 * sp[i]) % 1.1) * H
            x = px[i] * W + 25 * math.sin(t * 1.7 * sp[i] + ph[i])
            add_glow(a, x, y, 2.2 * sz[i], col, .9 * (0.6 + 0.4 * math.sin(t * 5 + ph[i])))
        elif kind == 'motes':     # slow drifting glints
            y = (py[i] * H - t * 12 * sp[i]) % H
            x = px[i] * W + 30 * math.sin(t * 0.5 + ph[i])
            add_glow(a, x, y, 2.0 * sz[i], col, .55 * (0.5 + 0.5 * math.sin(t * 2.1 * sp[i] + ph[i])))
        elif kind == 'dust':      # dust in lamplight
            y = (py[i] * H + 8 * math.sin(t * 0.4 * sp[i] + ph[i]) - t * 4) % H
            x = (px[i] * W + t * 6 * sp[i]) % W
            add_glow(a, x, y, 1.5 * sz[i], col, .45 * (0.5 + 0.5 * math.sin(t * 3 * sp[i] + ph[i])))
        elif kind == 'snow':
            y = ((py[i] + t * 0.05 * sp[i]) % 1.1 - .05) * H
            x = (px[i] * W + 40 * math.sin(t * 0.6 * sp[i] + ph[i])) % W
            add_glow(a, x, y, 2.4 * sz[i], col, .8)

def flicker(t, k=0):
    return 0.82 + 0.10 * math.sin(t * 7.3 + k) + 0.06 * math.sin(t * 13.1 + 2 * k) + 0.04 * math.sin(t * 23.7 + k)

def apply_fx(a, shot, t, scr, zoom):
    name, img, t0, t1, ra, rb, tin, fx = shot
    a = a.copy(); lt = t - t0
    for i, (gx, gy, amt) in enumerate(fx.get('glow', [])):        # flickering lantern / candle / fire
        x, y = scr(gx, gy)
        add_glow(a, x, y, 70 * zoom, (1.0, .72, .35), .35 * amt * flicker(t, i))
        add_glow(a, x, y, 18 * zoom, (1.0, .85, .55), .35 * amt * flicker(t, i + 3))
    for kind in PARTICLES:
        if fx.get(kind):
            particles(a, seed_of(name) * 7 + PARTICLES[kind][0], lt, kind)
    if 'star' in fx:          # a bright head with a trail travelling from p0 to p1 (source fractions)
        s0, s1, (ax, ay), (bx_, by_) = fx['star']
        if s0 <= t <= s1 + 0.4:
            u = ease((t - s0) / (s1 - s0)) ** 1.6
            for k in range(14):
                uk = max(u - k * 0.018, 0)
                x, y = scr(ax + (bx_ - ax) * uk, ay + (by_ - ay) * uk)
                add_glow(a, x, y, (14 - k) * 1.6 + 4, (1.0, .82, .5), .9 * (1 - k / 14))
            x, y = scr(ax + (bx_ - ax) * u, ay + (by_ - ay) * u)
            add_glow(a, x, y, 60, (1.0, .75, .4), .7)
    if 'pulse' in fx:         # a breathing glow (orb, fire, portal)
        x, y = scr(*fx['pulse'])
        add_glow(a, x, y, 220 * zoom, (1.0, .6, .25), .45 + .25 * math.sin(lt * 2.4))
    if 'bloom' in fx:         # whole-frame warm flare at an absolute time
        b = fx['bloom']
        if t >= b - 0.3:
            amt = math.exp(-max(t - b, 0) / 1.6) * min((t - b + .3) / .3, 1)
            a = 1 - (1 - a) * (1 - amt * 0.55 * np.array([1.0, .8, .45], np.float32))
    return a

def grade(a):
    a = np.clip(a, 0, 1)
    a = a * a * (3 - 2 * a) * 0.35 + a * 0.65                     # gentle filmic S-curve
    lum = a.mean(axis=2, keepdims=True)
    return a + (lum - 0.5) * np.array([0.03, 0.0, -0.035], np.float32) + 0.018   # warm highs, cool lows

_VIG = None
def vignette():
    global _VIG
    if _VIG is None:
        d = ((XX - W / 2) / (W / 2)) ** 2 + ((YY - H / 2) / (H / 2)) ** 2
        _VIG = (1 - 0.32 * np.clip(d - 0.15, 0, 1.6) / 1.6)[..., None].astype(np.float32)
    return _VIG

_GRAIN = None
def grain(i):
    global _GRAIN
    if GRAIN_AMT <= 0: return 0.0
    if _GRAIN is None:
        rng = np.random.default_rng(7)
        _GRAIN = [rng.normal(0, GRAIN_AMT, (H // 2, W // 2, 1)).astype(np.float32).repeat(2, 0).repeat(2, 1) for _ in range(6)]
    return _GRAIN[i % 6]

# ---------- titles ----------
FONTS = {'serif': None, 'serif_italic': None, 'serif_bold': None}
def fpath(kind):
    if FONTS.get(kind) is None: FONTS[kind] = getattr(T, 'FONTS', {}).get(kind) or font(kind)
    return FONTS[kind]

def text_layer(lines):
    """lines: (text, 'serif'|'serif_italic'|'serif_bold', size_px, y_px, letter_spacing_px)"""
    im = Image.new('L', (W, H), 0); d = ImageDraw.Draw(im)
    for txt, kind, size, y, spacing in lines:
        f = ImageFont.truetype(fpath(kind), size)
        if spacing:
            widths = [d.textlength(c, font=f) for c in txt]
            x = W / 2 - (sum(widths) + spacing * (len(txt) - 1)) / 2
            for c, w in zip(txt, widths):
                d.text((x, y), c, font=f, fill=255); x += w + spacing
        else:
            d.text((W / 2 - d.textlength(txt, font=f) / 2, y), txt, font=f, fill=255)
    m = np.asarray(im).astype(np.float32) / 255
    sh = np.asarray(im.filter(ImageFilter.GaussianBlur(10))).astype(np.float32) / 255
    return m, sh

_titles = {}
def overlay_title(a, key, lines, alpha):
    if key not in _titles: _titles[key] = text_layer(lines)
    m, sh = _titles[key]
    a = a * (1 - sh[..., None] * 0.55 * alpha)
    col = np.array(getattr(T, 'TITLE_COLOUR', (1.0, .93, .80)), np.float32)
    return a * (1 - m[..., None] * alpha) + col * m[..., None] * alpha

def render_frame(i):
    t = i / FPS
    acc = None
    for k, sh in enumerate(SHOTS):
        name, img, t0, t1, ra, rb, tin, fx = sh
        nxt = SHOTS[k + 1] if k + 1 < len(SHOTS) else None
        if tin[0] == 'x':
            d = tin[1]; start = t0 - d / 2; win = ease((t - start) / d)
        else:
            start = t0; win = 1.0
        end = t1 + nxt[6][1] / 2 if (nxt is not None and nxt[6][0] == 'x') else t1
        if not (start <= t < end): continue
        f = frame_of(sh, t)
        if tin[0] == 'black': f = f * ease((t - t0) / tin[1])
        if nxt is not None and nxt[2] > t1 + 0.01:            # gap after this shot: fade to black
            f = f * (1 - ease((t - (t1 - 1.8)) / 1.8))
        if tin[0] == 'flash':
            fl = math.exp(-(t - t0) / 0.35)
            f = 1 - (1 - f) * (1 - fl * np.array([1.0, .95, .85], np.float32))
        acc = f if acc is None else acc * (1 - win) + f * win
    a = acc if acc is not None else np.zeros((H, W, 3), np.float32)
    for key, (a0, a1, lines) in getattr(T, 'TITLES', {}).items():
        if a0 - 1.5 <= t <= a1 + 1.5:
            al = ease((t - (a0 - 1.5)) / 1.5) * (1 - ease((t - a1) / 1.5))
            a = overlay_title(a, key, lines, al)
    fo = getattr(T, 'FADE_OUT', None)
    if fo and fo[0] <= t:
        a = a * (1 - ease((t - fo[0]) / (fo[1] - fo[0])))
        for key, (a0, a1, lines) in getattr(T, 'TITLES', {}).items():   # titles after the fade stay visible
            if a0 >= fo[0] and a0 - 1.5 <= t <= a1 + 1.5:
                al = ease((t - (a0 - 1.5)) / 1.5) * (1 - ease((t - a1) / 1.5))
                a = overlay_title(a, key, lines, al)
    a = grade(a) * vignette() + grain(i)
    return (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)

def render_chunk(args):
    ci, f0, f1, outdir = args
    out = os.path.join(outdir, f'chunk_{ci:02d}.mp4')
    p = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24',
                          '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'medium',
                          '-crf', '14', '-pix_fmt', 'yuv420p', out], stdin=subprocess.PIPE)
    for i in range(f0, f1):
        p.stdin.write(render_frame(i).tobytes())
    p.stdin.close(); p.wait()
    return out

if __name__ == '__main__':
    args = sys.argv[1:]
    if args and args[0] == 'stills':
        files = []
        for t in [float(x) for x in args[1:]]:
            fn = os.path.join(BUILD, f'still_{t:06.1f}.jpg')
            Image.fromarray(render_frame(int(t * FPS))).save(fn, quality=88); files.append(fn)
        cols = 4; tw = 480; th = int(tw * H / W)
        sheet = Image.new('RGB', (tw * cols, th * ((len(files) + cols - 1) // cols)))
        for i, fn in enumerate(files): sheet.paste(Image.open(fn).resize((tw, th)), ((i % cols) * tw, (i // cols) * th))
        sheet.save(os.path.join(BUILD, 'contact.jpg'), quality=85); print('build/contact.jpg')
        sys.exit()
    t_from = float(args[args.index('--from') + 1]) if '--from' in args else 0.0
    t_to = float(args[args.index('--to') + 1]) if '--to' in args else T.TOTAL
    part = '--from' in args or '--to' in args
    f0, f1 = int(t_from * FPS), int(t_to * FPS)
    workers = max(1, (os.cpu_count() or 2))
    nch = workers * 4
    outdir = os.path.join(BUILD, 'chunks'); os.makedirs(outdir, exist_ok=True)
    bounds = [(c, f0 + c * (f1 - f0) // nch, f0 + (c + 1) * (f1 - f0) // nch, outdir) for c in range(nch)]
    with Pool(workers) as pool:
        outs = pool.map(render_chunk, bounds)
    lst = os.path.join(outdir, 'chunks.txt')
    with open(lst, 'w') as f:
        for o in outs: f.write(f"file '{os.path.basename(o)}'\n")
    dest = os.path.join(BUILD, 'picture_part.mp4' if part else 'picture.mp4')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', dest], check=True)
    for o in outs: os.remove(o)
    print(dest)
