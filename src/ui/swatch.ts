import { useEffect, useState } from 'react';
import type { Product } from '../catalog/types';
import { drawSwatch } from './swatchDraw';

const cache = new Map<string, string>();
const pending = new Map<string, ((url: string) => void)[]>();
let worker: Worker | null | undefined;

/** The swatch's picture if it is ready (a real material image always is). */
export function swatchUrl(p: Product): string | null {
  return p.maps?.color ?? cache.get(p.id) ?? null;
}

/**
 * Draws a product's swatch away from the page, in a worker: drawing a tile face pixel by pixel takes
 * long enough to stall a phone (seconds for the whole shop), and in a worker the page never waits.
 * Where workers cannot draw (no OffscreenCanvas), it draws on the page, after the next paint.
 */
function requestSwatch(p: Product, done: (url: string) => void) {
  const waiting = pending.get(p.id);
  if (waiting) return void waiting.push(done);
  pending.set(p.id, [done]);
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
  if (worker) worker.postMessage(p.id);
  else setTimeout(() => finish(p.id, (drawSwatch(p) as HTMLCanvasElement).toDataURL('image/jpeg', 0.85)), 0);
}

function finish(id: string, url: string) {
  cache.set(id, url);
  for (const f of pending.get(id) ?? []) f(url);
  pending.delete(id);
}

/** A product's swatch picture: null until drawn, so a list shows at once and fills in. */
export function useSwatch(p: Product | undefined): string | null {
  const [state, setState] = useState<{ id?: string; url: string | null }>(() => ({ id: p?.id, url: p ? swatchUrl(p) : null }));
  const url = state.id === p?.id ? state.url : p ? swatchUrl(p) : null;
  useEffect(() => {
    if (!p || swatchUrl(p)) return;
    let live = true;
    requestSwatch(p, (u) => live && setState({ id: p.id, url: u }));
    return () => {
      live = false;
    };
  }, [p]);
  return url;
}
