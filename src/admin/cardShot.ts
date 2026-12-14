import type { EffectiveRules } from '../catalog/rules';
import { SHOP_ASPECT, shopSample } from '../catalog/shopShot';
import type { GroutColor, Product } from '../catalog/types';
import { requestFacePixels } from '../render/faces';
import type { FloorScene } from '../render/scene';

/*
 * The shop card's picture made in the uploader's browser (spec 2026-12-12 §9: the server has no GPU): the
 * same close-up the demo tiles' cards are (catalog/shopShot.ts), shot in one hidden 3D scene kept for the
 * whole session (a WebGL context each time would run out), one card at a time.
 */

let scene: Promise<FloorScene> | null = null;
let queue: Promise<unknown> = Promise.resolve();

function cardScene(): Promise<FloorScene> {
  scene ??= import('../render/scene').then(({ FloorScene }) => {
    const host = document.createElement('div');
    host.setAttribute('aria-hidden', 'true');
    Object.assign(host.style, { position: 'fixed', left: '-10000px', top: '0', width: '640px', height: '800px', pointerEvents: 'none' });
    document.body.appendChild(host);
    return new FloorScene(host);
  });
  return scene;
}

/** The card picture of a product as it is now (its face photos, else its drawn faces), as a JPEG. */
export function renderCard(p: Product, rules: EffectiveRules, grout: GroutColor[]): Promise<Blob> {
  const job = queue.then(async () => {
    const s = await cardScene();
    // every face drawn first (photos fetched and decoded in the workers), so the shot has them all
    await Promise.all(Array.from({ length: p.faces }, (_, f) => new Promise<void>((ok) => requestFacePixels(p, f, () => ok()))));
    const shots = await s.closeUps([shopSample(p, rules, grout)], 600, SHOP_ASPECT);
    const url = shots[p.id];
    if (!url) throw new Error('no shot');
    return (await fetch(url)).blob();
  });
  queue = job.catch(() => undefined);
  return job;
}
