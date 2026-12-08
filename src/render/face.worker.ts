import { products } from '../catalog/demo';
import { facePixels } from './textures';

/** Draws full-size tile faces off the page: gets a product id and face, sends back its pixels. */
self.onmessage = (e: MessageEvent<{ id: string; face: number }>) => {
  const p = products.find((q) => q.id === e.data.id);
  if (!p) return;
  const px = facePixels(p, e.data.face);
  self.postMessage({ id: p.id, face: e.data.face, px }, { transfer: [px.color.buffer, px.normal.buffer] });
};
