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

/** Frames of one size side by side over a stretch, centred on it. */
function framesOver([a, b]: [number, number], y: number, h: number, ends: { left: boolean; right: boolean }): Rect[] {
  // a stretch that starts at a corner keeps off it; one that starts at a door already does
  const x0 = a + (ends.left ? GAP : 0), x1 = b - (ends.right ? GAP : 0), room = x1 - x0;
  if (room < LEAST_W || h < LEAST_W) return [];
  const n = Math.max(1, Math.round((room + GAP) / (FRAME_W + GAP)));
  const w = (room - (n - 1) * GAP) / n;
  return Array.from({ length: n }, (_, i) => ({ x: x0 + i * (w + GAP), y, w, h }));
}

export function mouldingOf(style: MouldStyle, face: WallFace, plan: Pick<Plan, 'ceilingMm'>): Moulding {
  const H = ceilingOf(plan);
  const rail = (y: number, high: number): Rect[] => clearSpans(face, y, y + high, 0).filter(([a, b]) => b - a > 1).map(([a, b]) => ({ x: a, y, w: b - a, h: high }));
  if (style === 'cornice') return { frames: [], rails: rail(H - CORNICE_MM, CORNICE_MM) };
  const band = (y0: number, y1: number) => clearSpans(face, y0, y1, GAP).flatMap((s) => framesOver(s, y0, y1 - y0, { left: s[0] < 1, right: s[1] > face.len - 1 }));
  const lower = band(FOOT, RAIL.at - GAP), upper = style === 'full' ? band(RAIL.at + RAIL.high + GAP, H - GAP - 40) : [];
  return { frames: [...lower, ...upper], rails: rail(RAIL.at, RAIL.high) };
}
