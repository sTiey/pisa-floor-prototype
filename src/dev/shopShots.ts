import { catalog, rulesOf } from '../catalog/active';
import { SHOP_ASPECT, shopSample } from '../catalog/shopShot';
import type { FloorScene } from '../render/scene';

/** dev only: `window.__shop.shots()` — every demo tile's close-up as a JPEG data URL, for scripts/shop-shots.mjs. */
export function registerShopShots(scene: () => FloorScene | null) {
  const w = window as unknown as { __shop?: unknown };
  w.__shop = {
    ids: () => catalog().products.map((p) => p.id),
    shots: async (maxPx = 600) => scene()?.closeUps(catalog().products.map((p) => shopSample(p, rulesOf(p), catalog().supplies.groutColors)), maxPx, SHOP_ASPECT) ?? {},
  };
  return () => delete w.__shop;
}
