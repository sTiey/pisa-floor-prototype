import type { Product } from '../catalog/types';
import { photoFacePixels, type FacePixels } from './textures';

/*
 * A product's face photos (Product.faceImages, the back office's uploads), loaded where the drawn faces are
 * drawn: in a worker, or on the page where workers cannot draw. A photo that will not load gives null: the
 * drawn face stands in.
 */

/** The photo of face `face` (photos repeat when there are fewer photos than faces). */
export async function loadFaceBitmap(p: Product, face: number): Promise<ImageBitmap | null> {
  const list = p.faceImages;
  if (!list?.length) return null;
  try {
    const res = await fetch(list[face % list.length]);
    if (!res.ok) return null;
    return await createImageBitmap(await res.blob());
  } catch {
    return null;
  }
}

/** A face photo as the floor's face pixels, at most `maxPx` along its long side. */
export async function loadPhotoFace(p: Product, face: number, maxPx = 1024): Promise<FacePixels | null> {
  const bmp = await loadFaceBitmap(p, face);
  if (!bmp) return null;
  const k = Math.min(1, maxPx / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
  const c = typeof document === 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  return photoFacePixels(ctx.getImageData(0, 0, w, h).data, w, h, p.finish);
}
