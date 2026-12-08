import type { Pt } from '../engine/types';
import { edgeGeom, ringsOf } from '../plan/poly';
import type { PlanRoom } from '../plan/types';
import type { Handle } from '../render/scene';

/** Where an arrow lies outside its edge: past a 20 cm outer wall, then far enough on screen to clear it. */
export const HANDLE_OUT = { mm: 200, px: 40 };
/** A hole's arrows: on the floor beside its edge, clear of the edge's own length label. */
export const HOLE_OUT = { mm: 0, px: 40 };

/** The middle of the longest stretch of an edge with no doorway in it, as a distance from the edge's start. */
export function freeMiddle(len: number, gaps: { offsetMm: number; widthMm: number }[]): number {
  let best = [0, 0], at = 0;
  for (const g of [...gaps].sort((p, q) => p.offsetMm - q.offsetMm).concat({ offsetMm: len, widthMm: 0 })) {
    if (g.offsetMm - at > best[1] - best[0]) best = [at, g.offsetMm];
    at = Math.max(at, g.offsetMm + g.widthMm);
  }
  return best[1] > best[0] ? (best[0] + best[1]) / 2 : len / 2;
}

export interface PlanHandle extends Handle {
  /** Edge index (arrow) or vertex index (split knob) in the outline the drag starts from. */
  index: number;
  /** A split knob slides along its edge, measured from this corner. */
  origin?: Pt;
  /** -1: the arrow points against the edge's normal (a hole's arrows lie on the floor, pointing away from the hole). */
  sign?: number;
}

/**
 * The grab handles of one ring of a room (`only`: 0 = its outline, k = hole k-1): an arrow outside the
 * middle of every edge (round a hole, on the floor pulling it wider), and a knob on every split point.
 * Edges are numbered outline first, then each hole.
 */
export function roomHandles(room: Pick<PlanRoom, 'poly' | 'holes'>, active: number | null, only = 0): PlanHandle[] {
  const out: PlanHandle[] = [];
  let base = 0;
  ringsOf(room).forEach((poly, ring) => {
    const n = poly.length;
    // one ring at a time: the room's outline, or the hole picked
    if (ring !== only) {
      base += n;
      return;
    }
    const edges = poly.map((_, i) => edgeGeom(poly, i));
    edges.forEach((e, i) => {
      // the middle of the edge: doors are drawn inside the room, the arrow lies outside the wall;
      // round a hole (often too small for four arrows) they lie on the floor, pulling the hole wider
      const s = e.len / 2;
      const hole = ring > 0;
      out.push({
        key: `e${base + i}`,
        kind: 'edge',
        index: base + i,
        at: { x: e.a.x + e.t.x * s, y: e.a.y + e.t.y * s },
        dir: hole ? { x: -e.normal.x, y: -e.normal.y } : e.normal,
        span: [e.a, e.b],
        out: hole ? HOLE_OUT : HANDLE_OUT,
        active: active === base + i,
        ...(hole ? { sign: -1 } : {}),
      });
    });
    poly.forEach((p, v) => {
      const prev = edges[(v - 1 + n) % n], next = edges[v];
      if (prev.axis !== next.axis || prev.t.x * next.t.x + prev.t.y * next.t.y < 0) return;
      out.push({ key: `s${base + v}`, kind: 'split', index: base + v, at: p, dir: prev.t, origin: prev.a, span: [prev.a, next.b] });
    });
    base += n;
  });
  return out;
}
