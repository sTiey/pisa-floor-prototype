import type { Product } from '../catalog/types';
import { drawnAs, seamless } from '../catalog/kindForm';
import { wallKindOf } from '../catalog/wallKinds';
import { faceColor, type Canvas2D } from '../render/textures';

/** A small piece of floor (a few tiles with joints) so the card shows how the product reads when laid. */
/** `photos`: the product's face photos when it has them (they stand in for the faces drawn in code). */
export function drawSwatch(p: Product, photos?: CanvasImageSource[]): Canvas2D {
  const w = 320, h = 240;
  const c: Canvas2D = typeof document === 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  if (wallKindOf(p) !== 'tile') {
    // a board's or a roll's photo is its width: side by side, as on the wall
    if (photos?.length && seamless(p) && wallKindOf(p) !== 'coat') {
      const s = w * 0.4, x0 = (w - s) / 2 - s, y0 = (h - s) / 2 - s;
      for (let y = y0; y < h; y += s) for (let x = x0; x < w; x += s) ctx.drawImage(photos[0], x, y, s, s);
      return c;
    }
    // else its material alone, the middle of it filling the picture
    const one = photos?.[0] ?? faceColor(drawnAs(p), 0, w * 1.5);
    const size = one as { width: number; height: number }, k = Math.max(w / size.width, h / size.height);
    // a board stands up on a wall: its grain, drawn along it, too
    if (wallKindOf(p) === 'slat' && !photos?.length) (ctx.translate(w / 2, h / 2), ctx.rotate(Math.PI / 2), ctx.scale(w / h, w / h), ctx.translate(-w / 2, -h / 2));
    ctx.drawImage(one, (w - size.width * k) / 2, (h - size.height * k) / 2, size.width * k, size.height * k);
    return c;
  }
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
