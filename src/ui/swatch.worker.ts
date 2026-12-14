import type { Product } from '../catalog/types';
import { loadFaceBitmap } from '../render/photoFaceLoad';
import { drawSwatch } from './swatchDraw';

/** Draws shop swatches off the page: gets a product (and its cache key), sends back a JPEG of its swatch. */
self.onmessage = async (e: MessageEvent<{ product: Product; key: string }>) => {
  const p = e.data.product;
  const photos = (await Promise.all((p.faceImages ?? []).map((_, i) => loadFaceBitmap(p, i)))).filter((b): b is ImageBitmap => !!b);
  const blob = await (drawSwatch(p, photos) as OffscreenCanvas).convertToBlob({ type: 'image/jpeg', quality: 0.85 });
  self.postMessage({ id: e.data.key, blob });
};
