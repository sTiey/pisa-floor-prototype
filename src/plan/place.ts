import type { Pt } from '../engine/types';
import { adjacency, cleanOpenings } from './adjacency';
import { edgeGeom } from './poly';
import { newId, type Opening, type Plan } from './types';

/*
 * Putting extras on the plan (Tai 2026-12-10: the extras step, not tied to a room picked first): a door
 * goes on the wall nearest the tap, centred where the finger came down, on whichever room's side it is.
 * No DOM.
 */

/** A door's width when it goes in (cm 80, Tai 2026-12-04); narrower if the wall is. */
export const DOOR_MM = 800;
/** A wall shorter than this takes no door. */
export const MIN_DOOR_WALL_MM = 600;

export interface WallHit {
  roomId: string;
  edge: number;
  /** Along the edge from its start (mm). */
  at: number;
  /** From the tap to the edge (mm). */
  dist: number;
}

/** The room edge (outline, any room) nearest a plan point within `tolMm`, long enough for a door; none: null. */
export function wallNear(plan: Plan, p: Pt, tolMm: number): WallHit | null {
  let best: WallHit | null = null;
  for (const r of plan.rooms)
    r.poly.forEach((_, i) => {
      const e = edgeGeom(r.poly, i);
      if (e.len < MIN_DOOR_WALL_MM) return;
      const s = Math.max(0, Math.min(e.len, (p.x - e.a.x) * e.t.x + (p.y - e.a.y) * e.t.y));
      const q = { x: e.a.x + e.t.x * s, y: e.a.y + e.t.y * s };
      const dist = Math.hypot(p.x - q.x, p.y - q.y);
      // a shared wall is two edges a wall's width apart: the one on the tap's side of the wall wins (the nearer)
      if (dist <= tolMm && (!best || dist < best.dist)) best = { roomId: r.id, edge: i, at: s, dist };
    });
  return best;
}

/** Every room edge a door could go on (for drawing where a tap would put it). */
export function doorWalls(plan: Plan): { a: Pt; b: Pt }[] {
  return plan.rooms.flatMap((r) => r.poly.flatMap((_, i) => {
    const e = edgeGeom(r.poly, i);
    return e.len >= MIN_DOOR_WALL_MM ? [{ a: e.a, b: e.b }] : [];
  }));
}

/**
 * A door (or open gap) on a room's edge centred at `at` mm along it, kept within the stretch it can use (the
 * wall shared with the room beyond, or the whole edge to the outside). The new opening's id with the plan.
 */
export function openingOn(plan: Plan, roomId: string, edge: number, kind: Opening['kind'], at?: number): { plan: Plan; id: string } | null {
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room) return null;
  const g = edgeGeom(room.poly, edge);
  const shared = adjacency(plan)
    .flatMap((s) =>
      s.a.room === roomId && s.a.edge === edge ? [{ from: s.a.from, to: s.a.to, other: s.b.room }] : s.b.room === roomId && s.b.edge === edge ? [{ from: s.b.from, to: s.b.to, other: s.a.room }] : [],
    )
    .sort((p, q) => q.to - q.from - (p.to - p.from))[0];
  const [lo, hi] = shared ? [shared.from, shared.to] : [0, g.len];
  const len = hi - lo;
  if (len <= 0) return null;
  // an open gap between rooms opens the whole shared wall; to the outside, a wide opening
  const w = kind === 'open' ? (shared ? len : Math.min(len, 1800)) : Math.min(DOOR_MM, len);
  const centre = at === undefined ? lo + len / 2 : at;
  const offsetMm = Math.max(lo, Math.min(hi - w, centre - w / 2));
  const o: Opening = { id: newId(), kind, roomA: roomId, edgeA: edge, offsetMm, widthMm: w, ...(shared ? { roomB: shared.other } : {}) };
  const next = cleanOpenings({ ...plan, openings: [...plan.openings, o] });
  return next.openings.some((x) => x.id === o.id) ? { plan: next, id: o.id } : null;
}
