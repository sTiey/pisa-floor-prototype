"""
Make the web copies of the material images Tai prepared in mat/ (ambientCG, CC0).

    python -I scripts/prepare-textures.py

Reads mat/ไม้/<set>/<set>_Color.png, _NormalGL.png, _Roughness.png and writes
public/textures/wood/<name>/color.jpg, normal.jpg, roughness.jpg (1024 px).
Displacement is not used: a floor is flat, the normal map carries the grain.
"""
import colorsys
import os
import sys

from PIL import Image, ImageStat

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SETS = {  # web name -> (ambientCG set in mat/ไม้, average hue in degrees to move the colour to, or None)
    # Tai 2026-12-07: the oak read orange-pink on screen, "ปรับให้เหลืองขึ้น" -> 25 deg to 36 deg (natural oak)
    'oak': ('Wood050_1K-PNG', 36),
    'walnut': ('Wood051_1K-PNG', None),
    'teak': ('Wood066_1K-PNG', None),
}


def to_hue(im: Image.Image, hue_deg: float) -> Image.Image:
    """Scale R, G, B so the image's average colour gets `hue_deg`, same saturation and brightness."""
    mean = [c / 255 for c in ImageStat.Stat(im).mean]
    _, s, v = colorsys.rgb_to_hsv(*mean)
    target = colorsys.hsv_to_rgb(hue_deg / 360, s, v)
    gains = [t / m for t, m in zip(target, mean)]
    bands = [b.point(lambda x, g=g: min(255, round(x * g))) for b, g in zip(im.split(), gains)]
    return Image.merge('RGB', bands)


def main() -> int:
    for name, (folder, hue) in SETS.items():
        src = os.path.join(ROOT, 'mat', 'ไม้', folder)
        out = os.path.join(ROOT, 'public', 'textures', 'wood', name)
        os.makedirs(out, exist_ok=True)
        jobs = [('Color', 'color.jpg', 'RGB', 85), ('NormalGL', 'normal.jpg', 'RGB', 92), ('Roughness', 'roughness.jpg', 'L', 85)]
        for suffix, target, mode, quality in jobs:
            im = Image.open(os.path.join(src, f'{folder}_{suffix}.png')).convert(mode)
            if suffix == 'Color' and hue is not None:
                im = to_hue(im, hue)
            tmp = os.path.join(out, target + '.tmp')
            im.save(tmp, 'JPEG', quality=quality, subsampling=0 if suffix == 'NormalGL' else 2, optimize=True)
            os.replace(tmp, os.path.join(out, target))
            print(name, target, im.size, os.path.getsize(os.path.join(out, target)) // 1024, 'KB')
    return 0


if __name__ == '__main__':
    sys.exit(main())
