import { ceilingOf, type Plan } from './types';
import type { WallFace } from './walls';

/*
 * Mouldings put on over a wall's finish (Tai 2026-12-19): picture-frame panels, a rail at chair height, a cornice
 * at the ceiling. Worked out on the wall seen flat (plan/walls.ts: x from its left end, y up, mm), clear of its
 * doors and windows.
 */

/** half: a rail with frames under it · full: frames over the rail too · cornice: a moulding along the ceiling. */
export type MouldStyle = 'half' | 'full' | 'cornice';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Moulding {
  /** Frames: each a ring FRAME_MM wide just inside its rectangle. */
  frames: Rect[];
  /** Straight runs. */
  rails: Rect[];
}

export const FRAME_MM = 28;
export const RAIL = { at: 920, high: 45 } as const;
export const CORNICE_MM = 70;
/** Between frames, and from a frame to a corner, a door or a window. */
const GAP = 110;
/** A frame is about this wide, and never narrower than the second. */
const FRAME_W = 820, LEAST_W = 260;
/** The skirting stands under the lower frames. */
const FOOT = 190;

/** The stretches of the wall with nothing cut out of it between two heights, each cut kept `clear` away from. */
export function clearSpans(face: WallFace, y0: number, y1: number, clear: number): [number, number][] {
  const out: [number, number][] = [];
  let at = 0;
  for (const c of face.cuts.filter((c) => c.y1 > y0 && c.y0 < y1).sort((a, b) => a.x0 - b.x0)) {
    if (c.x0 - clear > at) out.push([at, c.x0 - clear]);
    at = Math.max(at, c.x1 + clear);
  }
  if (face.len > at) out.push([at, face.len]);
  return out;
}

/** A stretch frames may fill, kept off the corners (one that ends at a door or window already is). */
const roomFor = (face: WallFace, [a, b]: [number, number]): [number, number] => [a + (a < 1 ? GAP : 0), b - (b > face.len - 1 ? GAP : 0)];
const countIn = (room: number, w: number) => Math.max(1, Math.round((room + GAP) / (w + GAP)));
const widthOf = (room: number, n: number) => (room - (n - 1) * GAP) / n;

/**
 * How wide the wall's frames aim to be: the width near FRAME_W that brings every stretch's frames closest to one
 * size. Rounded stretch by stretch, two sides of a door a centimetre apart came out as two frames and one (Tai's
 * picture, 2026-12-19).
 */
function aimFor(rooms: number[]): number {
  let best = { w: FRAME_W, score: Infinity };
  for (let w = 460; w <= 1000; w += 10) {
    const all = rooms.map((r) => widthOf(r, countIn(r, w)));
    const least = Math.min(...all), most = Math.max(...all);
    const score = (most - least) / most + (0.5 * Math.abs((least + most) / 2 - FRAME_W)) / FRAME_W;
    if (score < best.score - 1e-9) best = { w, score };
  }
  return best.w;
}

export function mouldingOf(style: MouldStyle, face: WallFace, plan: Pick<Plan, 'ceilingMm'>): Moulding {
  const H = ceilingOf(plan);
  const rail = (y: number, high: number): Rect[] => clearSpans(face, y, y + high, 0).filter(([a, b]) => b - a > 1).map(([a, b]) => ({ x: a, y, w: b - a, h: high }));
  if (style === 'cornice') return { frames: [], rails: rail(H - CORNICE_MM, CORNICE_MM) };
  const bands = [[FOOT, RAIL.at - GAP], ...(style === 'full' ? [[RAIL.at + RAIL.high + GAP, H - GAP - 40]] : [])].filter(([y0, y1]) => y1 - y0 >= LEAST_W);
  const spans = bands.flatMap(([y0, y1]) => clearSpans(face, y0, y1, GAP).map((s) => ({ y: y0, h: y1 - y0, at: roomFor(face, s) }))).filter(({ at: [a, b] }) => b - a >= LEAST_W);
  // one width to aim at for the whole wall, above the rail and below
  const aim = spans.length ? aimFor(spans.map(({ at: [a, b] }) => b - a)) : FRAME_W;
  const frames = spans.flatMap(({ y, h, at: [a, b] }) => {
    const n = countIn(b - a, aim), w = widthOf(b - a, n);
    return Array.from({ length: n }, (_, i): Rect => ({ x: a + i * (w + GAP), y, w, h }));
  });
  return { frames, rails: rail(RAIL.at, RAIL.high) };
}
