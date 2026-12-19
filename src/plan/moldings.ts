import { ceilingOf, type Plan } from './types';
import type { WallFace } from './walls';

/*
 * Mouldings put on over a wall's finish (Tai 2026-12-19): picture-frame panels, a rail at chair height, a cornice
 * at the ceiling. Worked out on the wall seen flat (plan/walls.ts: x from its left end, y up, mm).
 *
 * It has to look designed on every wall, not only fit it (Tai: "balanced and in proportion, always"), so it is set
 * out as a joiner draws panelling, and moldings.test.ts holds these on thousands of walls:
 *  1. one margin everywhere: between frames, to corners, doors, windows, the skirting and the ceiling;
 *  2. columns: a frame over the rail stands on one the same width under it;
 *  3. a door or window is a column of its own: a frame over it (and under a window) as wide as it is, so nothing
 *     is left bare;
 *  4. the rail about a third of the way up, or on a window's sill when that is near, so the two make one line;
 *  5. frames upright where the wall lets them, and near one size along the whole wall;
 *  6. a wall the other way round gets the same mouldings the other way round.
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
export const RAIL_MM = 45;
export const CORNICE_MM = 70;
/** The one margin. */
export const MARGIN_MM = 110;
const M = MARGIN_MM;
const SKIRTING_MM = 80;
/** No frame narrower or lower than these: a pier or a strip that small stays plain. */
export const LEAST_W = 280, LEAST_H = 170;
/** A column's width to its upper frame's height: an upright panel, a little fuller than the golden ratio. */
const SLIM = 0.56;

/** Where the rail's foot is: 0.35 of the room's height, or right under the sill of a window near that. */
export function railAt(face: WallFace, H: number): number {
  const usual = Math.round(0.35 * H);
  const sills = face.cuts.filter((c) => c.y0 > 1).map((c) => c.y0 - RAIL_MM).filter((y) => Math.abs(y - usual) <= 160);
  return sills.length ? sills.reduce((a, b) => (Math.abs(b - usual) < Math.abs(a - usual) ? b : a)) : usual;
}

/** The stretches of the wall with nothing cut out of it between two heights. */
function clear(face: WallFace, y0: number, y1: number): [number, number][] {
  const out: [number, number][] = [];
  let at = 0;
  for (const c of face.cuts.filter((c) => c.y1 > y0 + 0.5 && c.y0 < y1 - 0.5).sort((a, b) => a.x0 - b.x0)) {
    if (c.x0 - at > 1) out.push([at, c.x0]);
    at = Math.max(at, c.x1);
  }
  if (face.len - at > 1) out.push([at, face.len]);
  return out;
}

/** A part of the wall's width set out in columns of one width: plain wall, or a door or window (`cut`: the heights it takes). */
interface Bay {
  x: number;
  w: number;
  cut: [number, number] | null;
}

function baysOf(face: WallFace, H: number): Bay[] {
  // openings over one another, or so close that nothing fits between, are one bay
  const groups: { x0: number; x1: number; y0: number; y1: number }[] = [];
  for (const c of [...face.cuts].sort((a, b) => a.x0 - b.x0)) {
    const g = groups[groups.length - 1];
    if (g && c.x0 < g.x1 + 1) Object.assign(g, { x1: Math.max(g.x1, c.x1), y0: Math.min(g.y0, c.y0), y1: Math.max(g.y1, c.y1) });
    else groups.push({ ...c });
  }
  const out: Bay[] = [];
  let at = 0;
  const plain = (x0: number, x1: number) => {
    const w = x1 - x0 - 2 * M;
    if (w >= LEAST_W) out.push({ x: x0 + M, w, cut: null });
  };
  for (const [i, g] of groups.entries()) {
    plain(at, g.x0);
    // one standing in the corner, or closer than the margin to the next, gives way: two alike (two
    // doors, two windows) have their panels side by side and give half each, else all of it, to the opening itself
    const alike = (a: (typeof groups)[number], b: (typeof groups)[number]) => a.y0 < 1 === b.y0 < 1 && Math.max(a.y1, b.y1) <= H - 2 * M - LEAST_H;
    const give = (gap: number, to: (typeof groups)[number] | undefined) => (to ? Math.max(0, M - gap) * (alike(g, to) ? 0.5 : 1) : 0);
    const before = groups[i - 1], after = groups[i + 1];
    const x0 = Math.max(g.x0 + give(g.x0 - before?.x1, before), M), x1 = Math.min(g.x1 - give(after?.x0 - g.x1, after), face.len - M);
    if (x1 - x0 >= LEAST_W) out.push({ x: x0, w: x1 - x0, cut: [g.y0, g.y1] });
    at = g.x1;
  }
  plain(at, face.len);
  return out;
}

const countIn = (w: number, aim: number) => Math.max(1, Math.round((w + M) / (aim + M)));
const widthOf = (w: number, n: number) => (w - (n - 1) * M) / n;

/**
 * How many columns each bay has: the aim near `want` that brings all the wall's columns closest to one width.
 * Worked out together: bay by bay, two sides of a door a centimetre apart came out as two frames and one.
 */
function columns(bays: Bay[], want: number): number[] {
  let best = { score: Infinity, n: bays.map(() => 1) };
  for (let aim = 0.6 * want; aim <= 1.45 * want; aim += want / 60) {
    const n = bays.map((b) => countIn(b.w, aim)), w = bays.map((b, i) => widthOf(b.w, n[i]));
    const total = bays.reduce((s, b) => s + b.w, 0);
    const mean = w.reduce((s, x, i) => s + x * bays[i].w, 0) / total;
    // uneven widths count by how much of the wall they take; off the upright proportion counts too
    const uneven = w.reduce((s, x, i) => s + Math.abs(x / mean - 1) * bays[i].w, 0) / total;
    const score = uneven + 0.6 * Math.abs(Math.log(mean / want));
    if (score < best.score - 1e-9) best = { score, n };
  }
  return best.n;
}

export function mouldingOf(style: MouldStyle, face: WallFace, plan: Pick<Plan, 'ceilingMm'>): Moulding {
  const H = ceilingOf(plan);
  const run = (y: number, high: number): Rect[] => clear(face, y, y + high).map(([a, b]) => ({ x: a, y, w: b - a, h: high }));
  if (style === 'cornice') return { frames: [], rails: run(H - CORNICE_MM, CORNICE_MM) };
  const at = railAt(face, H);
  const lower: [number, number] = [SKIRTING_MM + M, at - M], upper: [number, number] = [at + RAIL_MM + M, H - M];
  const zones = style === 'full' ? [lower, upper] : [lower];
  const bays = baysOf(face, H);
  const n = columns(bays, SLIM * (H - M - (Math.round(0.35 * H) + RAIL_MM + M)));
  // doors a hand apart in height: the panels over them start on one line, all of them or none
  const headOf = (top: number) => Math.max(...bays.flatMap((b) => (b.cut && Math.abs(b.cut[1] - top) <= 100 ? [b.cut[1]] : [])));
  const frames = bays.flatMap((b, i) => {
    const w = widthOf(b.w, n[i]);
    const heights = zones.flatMap(([z0, z1]): [number, number][] => {
      if (!b.cut || b.cut[1] <= z0 - M || b.cut[0] >= z1 + M) return [[z0, z1]];
      // what the door or window leaves of it, over and under
      return [[z0, Math.min(z1, b.cut[0] - M)], [Math.max(z0, headOf(b.cut[1]) + M), z1]];
    });
    return heights.filter(([y0, y1]) => y1 - y0 >= LEAST_H).flatMap(([y0, y1]) => Array.from({ length: n[i] }, (_, k): Rect => ({ x: b.x + k * (w + M), y: y0, w, h: y1 - y0 })));
  });
  return { frames, rails: run(at, RAIL_MM) };
}
