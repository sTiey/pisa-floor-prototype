import type { ShopTerms } from '../catalog/types';

/**
 * The shop's terms on a whole job (spec 2026-12-12 §13.1): labour topped up to its minimum, and delivery charged
 * until the tiles and supplies come to its free amount. Nothing to lay or nothing bought: neither.
 */
export function jobTerms(laborThb: number, goodsThb: number, terms: ShopTerms): { minimumTopThb: number; deliveryThb: number; freeDelivery: boolean } {
  const minimumTopThb = terms.minimumLaborThb > 0 && laborThb > 0 && laborThb < terms.minimumLaborThb ? terms.minimumLaborThb - laborThb : 0;
  const charged = terms.deliveryThb > 0 && goodsThb > 0;
  const freeDelivery = charged && terms.freeDeliveryFromThb > 0 && goodsThb >= terms.freeDeliveryFromThb;
  return { minimumTopThb, deliveryThb: charged && !freeDelivery ? terms.deliveryThb : 0, freeDelivery };
}
