/*
 * The pieces of an edge's joystick (EdgeGrip), laid out flat on the floor by the edge (Tai 2026-12-10: "like
 * the arrows that stay where they are", not turned to face the screen). Pure: positions are in the floor
 * patch's own px (EdgeGrip lays that patch on the floor in perspective), the edge's outer line at 0,0.
 * The arrow sits off the wall; the tools that work on the wall on its sides; adding a room past its outer end;
 * each tool the same gap from the arrowhead pointing at it.
 */
import type { Pt } from '../engine/types';

/** A tool's size when not measured yet: a capsule, its icon before its word (Tai 2026-12-10: one piece). */
export const TOOL = { w: 96, h: 44 };
/** The arrow's reach from its middle (px): the big heads, the ways the edge moves; the small, to the sides. */
export const REACH_BIG = 29;
export const REACH_SMALL = 17;
/** From each arrowhead's tip to the tool it points at: the same on every side (Tai: even, balanced). */
export const GAP = 10;
/** The arrow's length along the way the edge moves (its finger area, px). */
export const KNOB_L = 76;
/** From the edge's outer line (past its wall) to the arrow's finger area. */
export const OFF_WALL = 14;
/**
 * The same for a way out across the screen (a side edge): the arrow closer in (Tai 2026-12-12: on a phone there was
 * too little room beside it to drag), its finger area just off the line. Its tools above and below keep their own
 * inner side SIDE_CLEAR off the line, so they do not cover the room.
 */
export const OFF_WALL_SIDE = 2;
export const SIDE_CLEAR = 4;
/** A side edge's joystick arrow drawn this far back toward the wall inside its finger area (Tai 2026-12-12: closer). */
export const NEAR_PX = 26;
/**
 * Where a side edge's dot is, px past the edge's outer line: the joystick's, and the black arrow's before it is pressed
 * (Tai 2026-12-12: "before and after the press, the same place by the wall").
 */
export const SIDE_DOT_PX = OFF_WALL_SIDE + KNOB_L / 2 - NEAR_PX;

/**
 * A side edge dragged by a finger on a phone goes this many times as far as the finger (Tai 2026-12-12: "move the
 * finger a little and it goes further"; not by how fast: "slowly, it is exact anyway"). A phone is narrow across.
 */
export const SIDE_GAIN = 2;

export interface GripLayout {
  /** The arrow's middle. */
  knob: Pt;
  /** The tools' middles: the side ones in order, then the one past the outer end. */
  tools: Pt[];
}

export function layoutGrip(o: {
  /** The way out (one of the patch's four ways), and along the wall toward the first side tool. */
  q: Pt;
  e: Pt;
  sides: number;
  tip: boolean;
  /** Each tool's size (the side ones, then the one past the end); unmeasured, TOOL. */
  sizes?: { w: number; h: number }[];
}): GripLayout {
  const { q, e } = o;
  const off = (q.x ? OFF_WALL_SIDE : OFF_WALL) + KNOB_L / 2;
  const knob = { x: q.x * off, y: q.y * off };
  const size = (i: number) => o.sizes?.[i] ?? TOOL;
  // half a tool's reach along a way: its near side is GAP from the arrowhead pointing at it
  const half = (i: number, w: Pt) => (Math.abs(w.x) * size(i).w + Math.abs(w.y) * size(i).h) / 2;
  const tools: Pt[] = [];
  for (let i = 0; i < o.sides; i++) {
    const k = (REACH_SMALL + GAP + half(i, e)) * (i === 0 ? 1 : -1);
    // out from the line: the knob's, or (a side edge) far enough that the tool's inner side clears the line
    const o2 = q.x ? Math.max(off, size(i).w / 2 + SIDE_CLEAR) : off;
    tools.push({ x: q.x * o2 + e.x * k, y: q.y * o2 + e.y * k });
  }
  if (o.tip) {
    const far = REACH_BIG + GAP + half(o.sides, q);
    tools.push({ x: knob.x + q.x * far, y: knob.y + q.y * far });
  }
  return { knob, tools };
}

/**
 * The CSS matrix3d that lays a patch's px (x right, y down, from its 0,0) onto the screen where four of its
 * points land: `at(x, y)` gives a patch point's place on screen. A plane seen in perspective is exactly such
 * a projective map (from the unit square to a quad, Heckbert 1989).
 */
export function planeMatrix(at: (x: number, y: number) => Pt, S = 200): string | null {
  const [p0, p1, p2, p3] = [at(0, 0), at(S, 0), at(S, S), at(0, S)];
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dx3 = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, dy3 = p0.y - p1.y + p2.y - p3.y;
  const den = dx1 * dy2 - dx2 * dy1;
  if (!Number.isFinite(den) || Math.abs(den) < 1e-9) return null;
  const g = (dx3 * dy2 - dx2 * dy3) / den, h = (dx1 * dy3 - dx3 * dy1) / den;
  const a = p1.x - p0.x + g * p1.x, b = p3.x - p0.x + h * p3.x, c = p0.x;
  const d = p1.y - p0.y + g * p1.y, e = p3.y - p0.y + h * p3.y, f = p0.y;
  const m = [a / S, d / S, 0, g / S, b / S, e / S, 0, h / S, 0, 0, 1, 0, c, f, 0, 1];
  return m.every(Number.isFinite) ? `matrix3d(${m.map((v) => +v.toPrecision(8)).join(',')})` : null;
}
