"""Depth maps for every image used in timeline.SHOTS, with Depth Anything V2 Small (ONNX, CPU).

Writes build/depth/<name>.npy (float, 1 = near) and a preview build/depth_sheet.jpg.
Check the sheet: people, boats, trees and arches should be bright silhouettes.
"""
import os
import numpy as np, onnxruntime as ort
from PIL import Image
from common import MODELS, BUILD, image_path
from common import load_timeline
T = load_timeline()

sess = ort.InferenceSession(os.path.join(MODELS, 'depth_anything_v2_vits.onnx'), providers=['CPUExecutionProvider'])
out = os.path.join(BUILD, 'depth'); os.makedirs(out, exist_ok=True)
names = sorted({sh[1] for sh in T.SHOTS}, key=lambda n: (len(n), n))
for name in names:
    im = Image.open(image_path(T.IMG, name)).convert('RGB'); w, h = im.size
    sc = 770 / max(w, h)
    tw, th = int(w * sc) // 14 * 14, int(h * sc) // 14 * 14
    x = np.asarray(im.resize((tw, th), Image.BICUBIC)).astype(np.float32) / 255
    x = (x - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]
    d = sess.run(None, {'image': x.transpose(2, 0, 1)[None].astype(np.float32)})[0][0]
    d = (d - np.percentile(d, 1)) / (np.percentile(d, 99.5) - np.percentile(d, 1) + 1e-6)
    d = np.asarray(Image.fromarray(np.clip(d, 0, 1).astype(np.float32)).resize((w, h), Image.BICUBIC))
    np.save(os.path.join(out, f'{name}.npy'), d.astype(np.float32))
    Image.fromarray((np.clip(d, 0, 1) * 255).astype(np.uint8)).save(os.path.join(out, f'{name}.png'))
    print(name, end=' ', flush=True)

cols = 7; tiles = [Image.open(os.path.join(out, f'{n}.png')).resize((240, 160)) for n in names]
sheet = Image.new('L', (240 * cols, 160 * ((len(tiles) + cols - 1) // cols)))
for i, t in enumerate(tiles): sheet.paste(t, ((i % cols) * 240, (i // cols) * 160))
sheet.save(os.path.join(BUILD, 'depth_sheet.jpg')); print('\nbuild/depth_sheet.jpg')
