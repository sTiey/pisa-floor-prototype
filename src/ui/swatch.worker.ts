import { products } from '../catalog/demo';
import { drawSwatch } from './swatchDraw';

/** Draws shop swatches off the page: gets a product id, sends back a JPEG of its swatch. */
self.onmessage = async (e: MessageEvent<string>) => {
  const p = products.find((q) => q.id === e.data);
  if (!p) return;
  const blob = await (drawSwatch(p) as OffscreenCanvas).convertToBlob({ type: 'image/jpeg', quality: 0.85 });
  self.postMessage({ id: p.id, blob });
};
