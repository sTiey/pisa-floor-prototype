import type { PlacedBalcony } from './design';

/*
 * The floor under a Pisa balcony rail: worked out from the rail (spec 2026-12-19 stair-balcony §6). Its own frame, mm:
 * x along the house's wall (left to right for one looking out), y out from it, the wall at y = 0. Posts stand 70 mm in
 * from the floor's edge; a run's end is 70 mm short of the middle of its post (vendor/railSystem/balcony.mjs, oe).
 */

const IN = 70;

export interface BalconyFloor {
  /** Along the house, and out from it. */
  w: number;
  d: number;
  /** Where the calculators' own origin lies (their x along the front, their z back to the house). */
  origin: { x: number; y: number };
  /** Sides, or parts of them, with no rail: a wall closes them (from the house out: y0..y1). */
  walls: { side: 'left' | 'right'; y0: number; y1: number }[];
  /** The main posts that stand on it. */
  posts: { x: number; y: number }[];
}

/** Posts on a balcony: the design's, else one at each end and corner (the calculators count corners first). */
export const pillarsOf = (p: Pick<PlacedBalcony, 'shape' | 'look'>): number => p.look.pillarCount ?? (p.shape === 'STRAIGHT' ? 2 : p.shape === 'L_SHAPE' ? 3 : 4);

export function balconyFloor(p: PlacedBalcony): BalconyFloor {
  const [a, b = 0, c = 0] = p.lengths.map((l) => l * 10);
  const n = pillarsOf(p) - (p.shape === 'STRAIGHT' ? 0 : p.shape === 'L_SHAPE' ? 1 : 2);
  // what an end takes past its run: its post and the floor past that; with no post it dies into the wall
  const first = n >= 1 ? 2 * IN : 0, last = n >= 2 ? 2 * IN : 0;
  let f: BalconyFloor;
  if (p.shape === 'STRAIGHT') {
    const w = first + a + last, d = p.depthMm, y = d - IN;
    f = { w, d, origin: { x: first + a / 2, y }, walls: [{ side: 'left', y0: 0, y1: d }, { side: 'right', y0: 0, y1: d }], posts: [...(first ? [{ x: IN, y }] : []), ...(last ? [{ x: w - IN, y }] : [])] };
  } else if (p.shape === 'L_SHAPE') {
    const w = first + a + 2 * IN, d = 2 * IN + b + last, y = d - IN;
    f = { w, d, origin: { x: w - IN, y }, walls: [{ side: 'left', y0: 0, y1: d }], posts: [...(first ? [{ x: IN, y }] : []), { x: w - IN, y }, ...(last ? [{ x: w - IN, y: IN }] : [])] };
  } else {
    const w = b + 4 * IN, dl = 2 * IN + a + first, dr = 2 * IN + c + last, d = Math.max(dl, dr), y = d - IN;
    f = {
      w, d, origin: { x: w / 2, y },
      walls: [...(d - dl > 1 ? [{ side: 'left' as const, y0: 0, y1: d - dl }] : []), ...(d - dr > 1 ? [{ side: 'right' as const, y0: 0, y1: d - dr }] : [])],
      posts: [...(first ? [{ x: IN, y: d - dl + IN }] : []), { x: IN, y }, { x: w - IN, y }, ...(last ? [{ x: w - IN, y: d - dr + IN }] : [])],
    };
  }
  if (!p.mirrored) return f;
  return { ...f, origin: { ...f.origin, x: f.w - f.origin.x }, walls: f.walls.map((q) => ({ ...q, side: q.side === 'left' ? 'right' : 'left' })), posts: f.posts.map((q) => ({ ...q, x: f.w - q.x })) };
}

/** The runs along each side of the floor, for the numbers on the plan: which length it is, and its ends (its own frame). */
export function balconyRuns(p: PlacedBalcony): { run: number; a: { x: number; y: number }; b: { x: number; y: number } }[] {
  const f = balconyFloor(p), m = (x: number) => (p.mirrored ? f.w - x : x);
  const front = (run: number) => ({ run, a: { x: 0, y: f.d }, b: { x: f.w, y: f.d } });
  const side = (run: number, x: number) => ({ run, a: { x: m(x), y: 0 }, b: { x: m(x), y: f.d } });
  return p.shape === 'STRAIGHT' ? [front(0)] : p.shape === 'L_SHAPE' ? [front(0), side(1, f.w)] : [side(0, 0), front(1), side(2, f.w)];
}
