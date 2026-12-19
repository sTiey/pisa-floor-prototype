import { layoutRoom } from '../engine/layout';
import { buildRegion } from '../engine/region';
import type { FloorRegion, Layout, PatternId } from '../engine/types';
import { box } from '../plan/types';
import { angleFor } from '../ui/PatternStep';
import type { EffectiveRules } from './rules';
import type { GroutColor, Look, Product } from './types';
import { wallKindOf } from './wallKinds';

/** The shop card's picture: upright, 4 wide to 5 high. */
export const SHOP_ASPECT = 4 / 5;

/** The grout a tile of each look takes until one is picked. */
export const DEFAULT_GROUT: Record<Look, string> = { wood: 'brown', stone: 'white', plain: 'light-grey' };

/** How light a colour reads, 0 to 255. */
const lightness = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
};

/**
 * The grout a wall tile takes until one is picked: its look's, unless that is as light as the tile: a wall is
 * looked at straight on, and with joints the tile's own colour its pattern could not be told (2026-12-19). Then
 * the shop's colour nearest a good step darker.
 */
export function wallGrout(p: Product, colors: GroutColor[]): string {
  const base = lightness(p.texture.kind === 'wood' ? p.texture.light : p.texture.base);
  // a board's joint is filled in its own colour
  if (wallKindOf(p) !== 'tile') return colors.reduce((a, b) => (Math.abs(lightness(b.hex) - base) < Math.abs(lightness(a.hex) - base) ? b : a)).id;
  const usual = colors.find((g) => g.id === DEFAULT_GROUT[p.look]);
  if (usual && Math.abs(lightness(usual.hex) - base) >= 30) return usual.id;
  const want = base > 90 ? base - 65 : base + 65;
  return colors.reduce((a, b) => (Math.abs(lightness(b.hex) - want) < Math.abs(lightness(a.hex) - want) ? b : a)).id;
}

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
