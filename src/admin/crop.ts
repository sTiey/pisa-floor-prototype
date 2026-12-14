import type { TileSize } from '../engine/types';

/** A part of a photo, in its own pixels. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The largest crop with the tile's shape (long side along the photo's width) in the middle of the photo. */
export function fitCrop(imgW: number, imgH: number, tile: TileSize): Rect {
  const ratio = Math.max(tile.lengthMm, tile.widthMm) / Math.min(tile.lengthMm, tile.widthMm);
  let w = imgW, h = Math.round(imgW / ratio);
  if (h > imgH) (h = imgH), (w = Math.round(imgH * ratio));
  return { x: Math.round((imgW - w) / 2), y: Math.round((imgH - h) / 2), w, h };
}

/** A crop kept inside the photo: shrunk to fit (same shape) and moved back in. */
export function clampCrop(r: Rect, imgW: number, imgH: number): Rect {
  const k = Math.min(1, imgW / r.w, imgH / r.h);
  const w = Math.round(r.w * k), h = Math.round(r.h * k);
  return { x: Math.round(Math.min(Math.max(0, r.x), imgW - w)), y: Math.round(Math.min(Math.max(0, r.y), imgH - h)), w, h };
}

/** The saved picture's size: at most `maxPx` on its long side, never larger than the crop. */
export function outputSize(r: Rect, maxPx = 2048): { w: number; h: number } {
  const k = Math.min(1, maxPx / Math.max(r.w, r.h));
  return { w: Math.round(r.w * k), h: Math.round(r.h * k) };
}

/** The crop as a JPEG (a phone photo of 12 MP comes out at most 2048 px). */
export async function cropToJpeg(src: ImageBitmap, r: Rect, maxPx = 2048): Promise<Blob> {
  const { w, h } = outputSize(r, maxPx);
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  c.getContext('2d')!.drawImage(src, r.x, r.y, r.w, r.h, 0, 0, w, h);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('jpeg'))), 'image/jpeg', 0.9));
}
