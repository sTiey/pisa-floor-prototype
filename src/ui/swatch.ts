import { useEffect, useState } from 'react';
import type { Product } from '../catalog/types';
import { loadFaceBitmap } from '../render/photoFaceLoad';
import { drawSwatch } from './swatchDraw';

const cache = new Map<string, string>();
// photos in the key: a product given new photos (the back office) gets a new swatch; so does one drawn another way
const keyOf = (p: Product) => `${p.id}#${p.faceImages?.join('|') ?? JSON.stringify([p.texture, p.tile, p.finish])}`;
const pending = new Map<string, ((url: string) => void)[]>();
let worker: Worker | null | undefined;

/** The swatch's picture if it is ready (a real material image always is). */
export function swatchUrl(p: Product): string | null {
  return p.maps?.color ?? cache.get(keyOf(p)) ?? null;
}

/**
 * Draws a product's swatch away from the page, in a worker: drawing a tile face pixel by pixel takes
 * long enough to stall a phone (seconds for the whole shop), and in a worker the page never waits.
 * Where workers cannot draw (no OffscreenCanvas), it draws on the page, after the next paint.
 */
function requestSwatch(p: Product, done: (url: string) => void) {
  const key = keyOf(p);
  const waiting = pending.get(key);
  if (waiting) return void waiting.push(done);
  pending.set(key, [done]);
  if (worker === undefined) {
    try {
      worker = typeof OffscreenCanvas === 'undefined' ? null : new Worker(new URL('./swatch.worker.ts', import.meta.url), { type: 'module' });
      worker?.addEventListener('message', (e: MessageEvent<{ id: string; blob: Blob }>) => {
        if (pending.has(e.data.id)) finish(e.data.id, URL.createObjectURL(e.data.blob));
      });
    } catch {
      worker = null;
    }
  }
  if (worker) worker.postMessage({ product: p, key });
  else
    setTimeout(async () => {
      const photos = (await Promise.all((p.faceImages ?? []).map((_, i) => loadFaceBitmap(p, i)))).filter((b): b is ImageBitmap => !!b);
      finish(key, (drawSwatch(p, photos) as HTMLCanvasElement).toDataURL('image/jpeg', 0.85));
    }, 0);
}

function finish(id: string, url: string) {
  cache.set(id, url);
  for (const f of pending.get(id) ?? []) f(url);
  pending.delete(id);
}

/** A product's swatch picture: null until drawn, so a list shows at once and fills in. */
export function useSwatch(p: Product | undefined): string | null {
  const key = p ? keyOf(p) : undefined;
  const [state, setState] = useState<{ id?: string; url: string | null }>(() => ({ id: key, url: p ? swatchUrl(p) : null }));
  const url = state.id === key ? state.url : p ? swatchUrl(p) : null;
  useEffect(() => {
    if (!p || swatchUrl(p)) return;
    let live = true;
    requestSwatch(p, (u) => live && setState({ id: keyOf(p), url: u }));
    return () => {
      live = false;
    };
  }, [p]);
  return url;
}
