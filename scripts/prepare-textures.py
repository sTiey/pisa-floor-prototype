"""
Make the web copies of the material images Tai prepared in mat/ (ambientCG, CC0): floors and the grab arrows.

    python -I scripts/prepare-textures.py

Reads mat/<folder>/<set>/<set>_Color, _NormalGL, _Roughness (.png or .jpg) and writes
public/textures/<name>/color.jpg, normal.jpg, roughness.jpg at 1024 px (light enough for phones).
Displacement is not used: a floor is flat, the normal map carries the grain or veins.
"""
import colorsys
import os
import sys

from PIL import Image, ImageStat

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SIZE = 1024
SETS = {  # public/textures/<name> -> (folder in mat/, ambientCG set, average hue in degrees to move the colour to, or None)
    # Tai 2026-12-07: the oak read orange-pink on screen, "ปรับให้เหลืองขึ้น" -> 25 deg to 36 deg (natural oak)
    'wood/oak': ('ไม้', 'Wood050_1K-PNG', 36),
    'wood/walnut': ('ไม้', 'Wood051_1K-PNG', None),
    'wood/teak': ('ไม้', 'Wood066_1K-PNG', None),
    'stone/grey-marble': ('หินอ่อน', 'Marble012_2K-JPG', None),
    'stone/white-onyx': ('หินอ่อน', 'Onyx015_2K-JPG', None),
    # Tai 2026-12-07: the grab arrows in brushed metal, dyed Midnight in the material colour
    'metal/metal032': ('mat โมเดล', 'Metal032_1K-JPG', None),
}


def source(src: str, folder: str, suffix: str) -> str:
    for ext in ('png', 'jpg'):
        path = os.path.join(src, f'{folder}_{suffix}.{ext}')
        if os.path.exists(path):
            return path
    raise FileNotFoundError(f'{folder}_{suffix} in {src}')


def to_hue(im: Image.Image, hue_deg: float) -> Image.Image:
    """Scale R, G, B so the image's average colour gets `hue_deg`, same saturation and brightness."""
    mean = [c / 255 for c in ImageStat.Stat(im).mean]
    _, s, v = colorsys.rgb_to_hsv(*mean)
    target = colorsys.hsv_to_rgb(hue_deg / 360, s, v)
    gains = [t / m for t, m in zip(target, mean)]
    bands = [b.point(lambda x, g=g: min(255, round(x * g))) for b, g in zip(im.split(), gains)]
    return Image.merge('RGB', bands)


def main() -> int:
    for name, (kind, folder, hue) in SETS.items():
        src = os.path.join(ROOT, 'mat', kind, folder)
        out = os.path.join(ROOT, 'public', 'textures', *name.split('/'))
        os.makedirs(out, exist_ok=True)
        jobs = [('Color', 'color.jpg', 'RGB', 85), ('NormalGL', 'normal.jpg', 'RGB', 92), ('Roughness', 'roughness.jpg', 'L', 85)]
        for suffix, target, mode, quality in jobs:
            im = Image.open(source(src, folder, suffix)).convert(mode)
            if im.size != (SIZE, SIZE):
                im = im.resize((SIZE, SIZE), Image.Resampling.LANCZOS)
            if suffix == 'Color' and hue is not None:
                im = to_hue(im, hue)
            tmp = os.path.join(out, target + '.tmp')
            im.save(tmp, 'JPEG', quality=quality, subsampling=0 if suffix == 'NormalGL' else 2, optimize=True)
            os.replace(tmp, os.path.join(out, target))
            print(name, target, im.size, os.path.getsize(os.path.join(out, target)) // 1024, 'KB')
    return 0


if __name__ == '__main__':
    sys.exit(main())
