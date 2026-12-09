"""
Make the web copies of the material images in mat/ (ambientCG, CC0): the tiles and the bare screed.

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
# A matte or structured product drawn from a polished stone's images shone like a mirror (the scene multiplies the
# roughness image by the finish's value): those sets' roughness is moved to this average, its variation kept.
MATTE = 182
SETS = {  # public/textures/<name> -> (folder in mat/, ambientCG set, None, an average hue in degrees, or an average '#rrggbb' to move the colour to)
    # Tai 2026-12-07: the oak read orange-pink on screen, "ปรับให้เหลืองขึ้น" -> 25 deg to 36 deg (natural oak)
    'wood/oak': ('ไม้', 'Wood050_1K-PNG', 36),
    'wood/walnut': ('ไม้', 'Wood051_1K-PNG', None),
    'wood/teak': ('ไม้', 'Wood066_1K-PNG', None),
    'stone/grey-marble': ('หินอ่อน', 'Marble012_2K-JPG', None),
    'stone/white-onyx': ('หินอ่อน', 'Onyx015_2K-JPG', None),
    # Tai 2026-12-09: real maps for every product (a 4th value: the roughness image's average, see MATTE), the closest ambientCG look; colours moved to the product's
    'stone/gold-vein': ('หินอ่อน', 'Marble014_2K-JPG', '#e9e2d6'),  # cream with gold veins, lightened
    'stone/black-vein': ('หินอ่อน', 'Marble016_2K-JPG', None),
    'stone/cream-marble': ('หินอ่อน', 'Marble004_2K-JPG', None, MATTE),
    'stone/travertine': ('หินอ่อน', 'Travertine009_2K-JPG', None, MATTE),
    'stone/white-grey-vein': ('หินอ่อน', 'Marble019_2K-JPG', None),
    'stone/grey-stone': ('หินอ่อน', 'Marble018_2K-JPG', '#aeaca6', MATTE),
    'plain/terrazzo': ('กระเบื้อง', 'Terrazzo002_2K-JPG', None, MATTE),
    'plain/warm-cement': ('กระเบื้อง', 'Concrete016_2K-JPG', '#a8a39b', MATTE),
    # one near-plain porcelain (Marble025) dyed to each plain colour; the anti-slip one from a grainier face
    'plain/light-grey': ('กระเบื้อง', 'Marble025_2K-JPG', '#c4c3bf', MATTE),
    'plain/cream': ('กระเบื้อง', 'Marble025_2K-JPG', '#ddd3c2', MATTE),
    'plain/misty-grey': ('กระเบื้อง', 'Marble025_2K-JPG', '#b7b6b1', MATTE),
    'plain/mid-grey': ('กระเบื้อง', 'Marble025_2K-JPG', '#8d8c88', MATTE),
    'plain/white-cream': ('กระเบื้อง', 'Marble025_2K-JPG', '#ece5d6', MATTE),
    'plain/white': ('กระเบื้อง', 'Marble025_2K-JPG', '#e8e5de', MATTE),
    'plain/beige-r11': ('กระเบื้อง', 'Concrete006_2K-JPG', '#d6c7ad', MATTE),
    # the screed of a bare room and under the tiles (was a plain #77746e)
    'screed/concrete': ('ปูน', 'Concrete024_2K-JPG', '#77746e'),
    # Tai 2026-12-09: grout with a sand face (dyed near white: the scene multiplies it by the grout colour
    # picked). The walls are painted plaster: a flat paint colour over the screed's relief, no image of their own
    'grout/sand': ('กระเบื้อง', 'Concrete006_2K-JPG', '#f4f4f4'),
}


# sets whose relief is another set's (same source images): only their colour is written
COLOUR_ONLY: set[str] = set()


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


def to_rgb(im: Image.Image, hex_: str) -> Image.Image:
    """Scale R, G, B so the image's average colour becomes `hex_` (its pattern kept, contrast scaled with it)."""
    target = [int(hex_[i:i + 2], 16) for i in (1, 3, 5)]
    gains = [t / m for t, m in zip(target, ImageStat.Stat(im).mean)]
    bands = [b.point(lambda x, g=g: min(255, round(x * g))) for b, g in zip(im.split(), gains)]
    return Image.merge('RGB', bands)


def main() -> int:
    for name, (kind, folder, hue, *rough) in SETS.items():
        src = os.path.join(ROOT, 'mat', kind, folder)
        out = os.path.join(ROOT, 'public', 'textures', *name.split('/'))
        os.makedirs(out, exist_ok=True)
        jobs = [('Color', 'color.jpg', 'RGB', 85), ('NormalGL', 'normal.jpg', 'RGB', 92), ('Roughness', 'roughness.jpg', 'L', 85)]
        if name in COLOUR_ONLY:
            jobs = jobs[:1]
        for suffix, target, mode, quality in jobs:
            im = Image.open(source(src, folder, suffix)).convert(mode)
            if im.size != (SIZE, SIZE):
                im = im.resize((SIZE, SIZE), Image.Resampling.LANCZOS)
            if suffix == 'Color' and isinstance(hue, str):
                im = to_rgb(im, hue)
            elif suffix == 'Color' and hue is not None:
                im = to_hue(im, hue)
            if suffix == 'Roughness' and rough:
                shift = rough[0] - ImageStat.Stat(im).mean[0]
                im = im.point(lambda x: max(0, min(255, round(x + shift))))
            tmp = os.path.join(out, target + '.tmp')
            im.save(tmp, 'JPEG', quality=quality, subsampling=0 if suffix == 'NormalGL' else 2, optimize=True)
            os.replace(tmp, os.path.join(out, target))
            print(name, target, im.size, os.path.getsize(os.path.join(out, target)) // 1024, 'KB')
    return 0


if __name__ == '__main__':
    sys.exit(main())
