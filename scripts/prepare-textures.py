"""
Make the web copies of the material images Tai prepared in mat/ (ambientCG, CC0).

    python -I scripts/prepare-textures.py

Reads mat/ไม้/<set>/<set>_Color.png, _NormalGL.png, _Roughness.png and writes
public/textures/wood/<name>/color.jpg, normal.jpg, roughness.jpg (1024 px).
Displacement is not used: a floor is flat, the normal map carries the grain.
"""
import os
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SETS = {  # web name -> ambientCG set in mat/ไม้
    'oak': 'Wood050_1K-PNG',
    'walnut': 'Wood051_1K-PNG',
    'teak': 'Wood066_1K-PNG',
}


def main() -> int:
    for name, folder in SETS.items():
        src = os.path.join(ROOT, 'mat', 'ไม้', folder)
        out = os.path.join(ROOT, 'public', 'textures', 'wood', name)
        os.makedirs(out, exist_ok=True)
        jobs = [('Color', 'color.jpg', 'RGB', 85), ('NormalGL', 'normal.jpg', 'RGB', 92), ('Roughness', 'roughness.jpg', 'L', 85)]
        for suffix, target, mode, quality in jobs:
            im = Image.open(os.path.join(src, f'{folder}_{suffix}.png')).convert(mode)
            tmp = os.path.join(out, target + '.tmp')
            im.save(tmp, 'JPEG', quality=quality, subsampling=0 if suffix == 'NormalGL' else 2, optimize=True)
            os.replace(tmp, os.path.join(out, target))
            print(name, target, im.size, os.path.getsize(os.path.join(out, target)) // 1024, 'KB')
    return 0


if __name__ == '__main__':
    sys.exit(main())
