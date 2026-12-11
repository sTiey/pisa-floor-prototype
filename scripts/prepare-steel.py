"""
The rail's steel for the web: two ambientCG (CC0) sets Tai picked, mixed (2026-12-11: "ผสมวัสดุเหล็กเป็น 2
อันใหม่ที่ผมให้ 60% อันก่อนหน้า 40%"): Metal029 from D:\\Downloads\\steel2 60%, Metal046A from D:\\Downloads\\steel
40%. Both Metallic 1 throughout.

    python -I scripts/prepare-steel.py

Colour mixed in linear light, roughness as it is, the normals by their slopes (a plain average of two normal
images flattens both). Writes public/textures/steel/color.jpg (sRGB), roughness.jpg, normal.jpg (OpenGL) at
1024 px: images the GPU filters (mipmaps), so the surface evens out with distance instead of breaking into
pixels as a shader-made grain did (Tai 2026-12-11).
"""
import os

import numpy as np
from PIL import Image

SETS = [('D:/Downloads/steel2/Metal029_2K-JPG_{}.jpg', 0.6), ('D:/Downloads/steel/Metal046A_2K-JPG_{}.jpg', 0.4)]
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public', 'textures', 'steel')
SIZE = 1024


def load(pattern, kind, mode):
    im = Image.open(pattern.format(kind)).convert(mode).resize((SIZE, SIZE), Image.LANCZOS)
    return np.asarray(im).astype(np.float64) / 255.0


def lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


col = sum(w * lin(load(p, 'Color', 'RGB')) for p, w in SETS)
rough = sum(w * load(p, 'Roughness', 'L') for p, w in SETS)
slope = 0
for p, w in SETS:
    n = load(p, 'NormalGL', 'RGB') * 2 - 1
    slope = slope + w * n[..., :2] / np.maximum(n[..., 2:3], 1e-3)
nrm = np.dstack([slope, np.ones(slope.shape[:2])])
nrm /= np.linalg.norm(nrm, axis=2, keepdims=True)

os.makedirs(OUT, exist_ok=True)
save = lambda a, f: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(OUT, f), quality=92)
save(srgb(col), 'color.jpg')
save(rough, 'roughness.jpg')
save(nrm * 0.5 + 0.5, 'normal.jpg')
print('steel:', {'colour': round(float(col.mean()), 4), 'rough': round(float(rough.mean()), 3)})
