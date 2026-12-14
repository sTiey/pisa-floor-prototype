import type { Product } from '../catalog/types';
import { faceColor, type Canvas2D } from '../render/textures';

/** A small piece of floor (a few tiles with joints) so the card shows how the product reads when laid. */
/** `photos`: the product's face photos when it has them (they stand in for the faces drawn in code). */
export function drawSwatch(p: Product, photos?: CanvasImageSource[]): Canvas2D {
  const w = 320, h = 240;
  const c: Canvas2D = typeof document === 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  ctx.fillStyle = '#c9c6bf';
  ctx.fillRect(0, 0, w, h);
  const L = p.tile.lengthMm, W = p.tile.widthMm;
  const rows = L / W >= 3 ? 4 : L / W >= 1.5 ? 2.5 : 1.6;
  const s = h / (W * rows);
  const tl = L * s, tw = W * s, gap = 2;
  // each face drawn at twice the size it shows (sharp, not grainy), once per face, colour only
  const px = Math.ceil(tl * 2);
  const faces: CanvasImageSource[] = photos?.length ? photos : Array.from({ length: p.faces }, (_, f) => faceColor(p, f, px));
  let k = 0;
  for (let r = 0; r * tw < h + tw; r++) {
    const shift = L / W >= 3 ? ((r * 0.37) % 1) * tl : L / W >= 1.5 ? (r % 2) * (tl / 2) : 0;
    for (let x = -shift; x < w; x += tl) {
      ctx.drawImage(faces[k++ % faces.length], x + gap / 2, r * tw + gap / 2, tl - gap, tw - gap);
    }
  }
  return c;
}
