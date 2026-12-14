import type { Product } from '../catalog/types';
import { loadPhotoFace } from './photoFaceLoad';
import { facePixels } from './textures';

/** Draws full-size tile faces off the page: gets a product and a face, sends back its pixels. */
self.onmessage = async (e: MessageEvent<{ product: Product; face: number; key: string }>) => {
  const p = e.data.product;
  // a face photo from the shop when there is one, else the face drawn in code
  const px = (await loadPhotoFace(p, e.data.face)) ?? facePixels(p, e.data.face);
  self.postMessage({ key: e.data.key, px }, { transfer: [px.color.buffer, px.normal.buffer] });
};
