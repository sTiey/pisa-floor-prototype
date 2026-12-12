"""The pattern deck's pictures: docs/design/pattern-flow/approved/*.jpg (Flow, Tai approved 2026-12-12) made 360 px
and brightened (Tai 2026-12-12: "brighten these a little") into public/patterns/.
Brightened with a gamma curve: the middle tones lift, white stays white (no flat gain clipping the light boards).
    uv run --no-project --with pillow python -I scripts/prepare-patterns.py
"""
import glob
import os

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'docs/design/pattern-flow/approved')
OUT = os.path.join(ROOT, 'public/patterns')
SIZE = 360
GAMMA = 0.78  # < 1 lifts the middle: a mid grey 0.5 goes to ~0.58

lut = [round(255 * (i / 255) ** GAMMA) for i in range(256)]
for path in sorted(glob.glob(os.path.join(SRC, '*.jpg'))):
    im = Image.open(path).convert('RGB').resize((SIZE, SIZE), Image.LANCZOS).point(lut * 3)
    im.save(os.path.join(OUT, os.path.basename(path)), quality=84, optimize=True, progressive=True)
    print(os.path.basename(path))
