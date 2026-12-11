import { products } from '../catalog/demo';
import { SHOP_ASPECT, shopSample } from '../catalog/shopShot';
import type { FloorScene } from '../render/scene';

/** dev only: `window.__shop.shots()` — every demo tile's close-up as a JPEG data URL, for scripts/shop-shots.mjs. */
export function registerShopShots(scene: () => FloorScene | null) {
  const w = window as unknown as { __shop?: unknown };
  w.__shop = {
    ids: () => products.map((p) => p.id),
    shots: async (maxPx = 600) => scene()?.closeUps(products.map(shopSample), maxPx, SHOP_ASPECT) ?? {},
  };
  return () => delete w.__shop;
}
