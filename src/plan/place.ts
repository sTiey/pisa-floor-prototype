import type { Pt } from '../engine/types';
import { adjacency, cleanOpenings } from './adjacency';
import { edgeGeom } from './poly';
import { isBalcony } from './balcony';
import { newId, WINDOW_SASH_MM, type Opening, type Plan } from './types';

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

/** A room's outer stretches of wall (no room beyond them), as spans along each edge (mm from its start). */
function outerSpans(plan: Plan, roomId: string, edge: number): [number, number][] {
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room) return [];
  const len = edgeGeom(room.poly, edge).len;
  const shared = adjacency(plan)
    .flatMap((s) => (s.a.room === roomId && s.a.edge === edge ? [[s.a.from, s.a.to]] : s.b.room === roomId && s.b.edge === edge ? [[s.b.from, s.b.to]] : []))
    .sort((p, q) => p[0] - q[0]);
  const out: [number, number][] = [];
  let at = 0;
  for (const [a, b] of shared) {
    if (a > at) out.push([at, a]);
    at = Math.max(at, b);
  }
  if (len > at) out.push([at, len]);
  return out;
}

/**
 * Every outer wall a window could go on (Tai 2026-12-11: Pisa's window, outer walls only; not a balcony's),
 * with room for a sash beside the doors and windows already in it (for drawing where a tap would put it).
 */
export function windowWalls(plan: Plan): { a: Pt; b: Pt }[] {
  return plan.rooms.flatMap((r) =>
    isBalcony(r)
      ? []
      : r.poly.flatMap((_, i) =>
          freeSpans(plan, r.id, i).map(([s0, s1]) => {
            const e = edgeGeom(r.poly, i);
            return { a: { x: e.a.x + e.t.x * s0, y: e.a.y + e.t.y * s0 }, b: { x: e.a.x + e.t.x * s1, y: e.a.y + e.t.y * s1 } };
          }),
        ),
  );
}

/** The outer spans of an edge less its doors and windows, those a sash fits in. */
function freeSpans(plan: Plan, roomId: string, edge: number): [number, number][] {
  const taken = plan.openings.filter((o) => o.roomA === roomId && o.edgeA === edge).map((o) => [o.offsetMm, o.offsetMm + o.widthMm] as const);
  return outerSpans(plan, roomId, edge)
    .flatMap(([a, b]) => {
      let parts: [number, number][] = [[a, b]];
      for (const [t0, t1] of taken) parts = parts.flatMap(([p, q]): [number, number][] => (t1 <= p || t0 >= q ? [[p, q]] : [[p, Math.min(q, t0)], [Math.max(p, t1), q]]));
      return parts;
    })
    .filter(([a, b]) => b - a >= WINDOW_SASH_MM);
}

/**
 * Pisa's window on a room's outer wall, centred at `at` mm along the edge as near as it fits: two sashes, or one
 * where two do not fit (more: the window's card). Its id with the plan; no room for one: null.
 */
export function windowOn(plan: Plan, roomId: string, edge: number, at: number): { plan: Plan; id: string } | null {
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room || isBalcony(room)) return null;
  const spans = freeSpans(plan, roomId, edge);
  const near = spans.sort((p, q) => Math.max(0, p[0] - at, at - p[1]) - Math.max(0, q[0] - at, at - q[1]))[0];
  if (!near) return null;
  const sashes = near[1] - near[0] >= 2 * WINDOW_SASH_MM ? 2 : 1;
  const w = sashes * WINDOW_SASH_MM;
  const offsetMm = Math.round(Math.max(near[0], Math.min(near[1] - w, at - w / 2)));
  const o: Opening = { id: newId(), kind: 'window', sashes, roomA: roomId, edgeA: edge, offsetMm, widthMm: w };
  const next = cleanOpenings({ ...plan, openings: [...plan.openings, o] });
  return next.openings.some((x) => x.id === o.id) ? { plan: next, id: o.id } : null;
}

/** A window one sash wider (k = 1) or narrower (-1), growing to whichever side has room; null when it cannot. */
export function resizeWindow(plan: Plan, id: string, k: 1 | -1): Plan | null {
  const o = plan.openings.find((x) => x.id === id);
  if (!o || o.kind !== 'window') return null;
  const n = (o.sashes ?? 1) + k;
  if (n < 1) return null;
  const w = n * WINDOW_SASH_MM;
  // its own place given back, then the span it stands in
  const others = { ...plan, openings: plan.openings.filter((x) => x.id !== id) };
  const span = freeSpans(others, o.roomA, o.edgeA).find(([a, b]) => o.offsetMm >= a - 0.5 && o.offsetMm + o.widthMm <= b + 0.5);
  if (!span || span[1] - span[0] < w) return null;
  const mid = o.offsetMm + o.widthMm / 2;
  const offsetMm = Math.round(Math.max(span[0], Math.min(span[1] - w, mid - w / 2)));
  const next = cleanOpenings({ ...plan, openings: plan.openings.map((x) => (x.id === id ? { ...x, sashes: n, widthMm: w, offsetMm } : x)) });
  return next.openings.some((x) => x.id === id && x.sashes === n) ? next : null;
}
