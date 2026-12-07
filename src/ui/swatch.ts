import type { Product } from '../catalog/types';
import { faceMaps } from '../render/textures';

const cache = new Map<string, string>();

/** A small piece of floor (a few tiles with joints) so the card shows how the product reads when laid. */
export function swatchUrl(p: Product): string {
  if (p.maps) return p.maps.color; // the real material image itself
  const hit = cache.get(p.id);
  if (hit) return hit;
  const w = 320, h = 240;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c9c6bf';
  ctx.fillRect(0, 0, w, h);
  const L = p.tile.lengthMm, W = p.tile.widthMm;
  const rows = L / W >= 3 ? 4 : L / W >= 1.5 ? 2.5 : 1.6;
  const s = h / (W * rows);
  const tl = L * s, tw = W * s, gap = 2;
  let k = 0;
  for (let r = 0; r * tw < h + tw; r++) {
    const shift = L / W >= 3 ? ((r * 0.37) % 1) * tl : L / W >= 1.5 ? (r % 2) * (tl / 2) : 0;
    for (let x = -shift; x < w; x += tl) {
      ctx.drawImage(faceMaps(p, k++ % p.faces).color, x + gap / 2, r * tw + gap / 2, tl - gap, tw - gap);
    }
  }
  const url = c.toDataURL('image/jpeg', 0.85);
  cache.set(p.id, url);
  return url;
}
