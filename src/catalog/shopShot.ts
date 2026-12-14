import { layoutRoom } from '../engine/layout';
import { buildRegion } from '../engine/region';
import type { FloorRegion, Layout, PatternId } from '../engine/types';
import { box } from '../plan/types';
import { angleFor } from '../ui/PatternStep';
import type { EffectiveRules } from './rules';
import type { GroutColor, Look, Product } from './types';

/** The shop card's picture: upright, 4 wide to 5 high. */
export const SHOP_ASPECT = 4 / 5;

/** The grout a tile of each look takes until one is picked. */
export const DEFAULT_GROUT: Record<Look, string> = { wood: 'brown', stone: 'white', plain: 'light-grey' };

/** The pattern a tile is laid in when first picked: wood staggered by a third where it may be, else the first allowed. */
export function firstPattern(p: Product, r: EffectiveRules, current?: PatternId): PatternId {
  return current && r.patterns.includes(current) ? current : r.patterns.includes('offset-third') && p.look === 'wood' ? 'offset-third' : r.patterns[0];
}

/**
 * The shop's picture of a tile (Tai 2026-12-10: "close-in like the quote"): the quote's detail shot, on a
 * 6 x 6 m floor (the card is upright: the picture reaches further back) laid as a first pick lays it (its first pattern, the brand's joint, the look's grout).
 * Made ahead by scripts/shop-shots.mjs into public/shop/<id>.jpg, not on the customer's phone.
 */
export function shopSample(p: Product, r: EffectiveRules, groutColors: GroutColor[]): { key: string; region: FloorRegion; layout: Layout; product: Product; groutHex: string } {
  const grout = groutColors.find((g) => g.id === DEFAULT_GROUT[p.look]) ?? groutColors[0];
  const region = buildRegion(box(0, 0, 6000, 6000), [], []);
  const pattern = firstPattern(p, r);
  const layout = layoutRoom(region, { tile: p.tile, jointMm: r.jointMm, pattern, angleDeg: angleFor(pattern, 'along', true), start: 'center', seed: 11 });
  return { key: p.id, region, layout, product: p, groutHex: grout.hex };
}
