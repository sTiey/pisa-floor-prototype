import { drawnAs } from '../catalog/kindForm';
import type { Product } from '../catalog/types';
import { loadPhotoFace } from './photoFaceLoad';
import { facePixels, type FacePixels } from './textures';

/*
 * Full-size tile faces drawn in code, made in a worker. Drawing one face pixel by pixel takes long
 * enough (a product's faces held a phone up for most of a second when it went on the floor) that the
 * page must not wait for it: the floor shows its plain colour first and the faces follow.
 */

const ready = new Map<string, FacePixels>();
const pending = new Map<string, ((px: FacePixels) => void)[]>();
// a few workers side by side: a product's faces (up to 12) come together, not one after another
let workers: Worker[] | null | undefined;
let turn = 0;
// photos in the key: a product given new photos (the back office) is a new face, not the old one kept (so is one drawn another way)
const keyOf = (p: Product, face: number) => `${p.id}#${face}#${p.faceImages?.join('|') ?? JSON.stringify([p.texture, p.tile, p.finish])}`;

/** A face's pixels if already drawn. */
export function facePixelsNow(p: Product, face: number): FacePixels | null {
  return ready.get(keyOf(p, face)) ?? null;
}

/** Calls done with a face's pixels once drawn (at once if they are). */
export function requestFacePixels(product: Product, face: number, done: (px: FacePixels) => void) {
  // a roll or a board is drawn as the piece of it that repeats (kindForm.ts), not metres of it in one picture
  const p = drawnAs(product);
  const key = keyOf(p, face);
  const hit = ready.get(key);
  if (hit) return done(hit);
  const waiting = pending.get(key);
  if (waiting) return void waiting.push(done);
  pending.set(key, [done]);
  if (workers === undefined) {
    try {
      const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
      workers =
        typeof OffscreenCanvas === 'undefined'
          ? null
          : Array.from({ length: n }, () => {
              const w = new Worker(new URL('./face.worker.ts', import.meta.url), { type: 'module' });
              w.addEventListener('message', (e: MessageEvent<{ key: string; px: FacePixels }>) => finish(e.data.key, e.data.px));
              return w;
            });
    } catch {
      workers = null;
    }
  }
  // no worker that can draw: on the page, after the next paint
  if (workers) workers[turn++ % workers.length].postMessage({ product: p, face, key });
  else setTimeout(async () => finish(key, (await loadPhotoFace(p, face)) ?? facePixels(p, face)), 0);
}

function finish(key: string, px: FacePixels) {
  ready.set(key, px);
  for (const f of pending.get(key) ?? []) f(px);
  pending.delete(key);
}
