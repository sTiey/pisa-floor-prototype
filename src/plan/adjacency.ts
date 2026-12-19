import { pointInPolygon } from '../engine/geometry';
import type { Polygon, Pt } from '../engine/types';
import { tidyNames } from './names';
import { edgeGeom, type EdgeGeom } from './poly';
import { T } from '../text';
import { box, BOX_MM, DOOR_WINDOW_MODELS, MIN_WIDTH_MM, newRoom, PISA_DOOR_MM, WET_PRESETS, WINDOW_SASH_MM, type Opening, type Plan, type RoomPreset } from './types';

/*
 * Which rooms touch, worked out from the outlines: two edges that run the same line, face each other
 * and lie one wall thickness apart share that wall where they overlap.
 */

export interface SharedSide {
  room: string;
  edge: number;
  /** Distances along the edge from its start. */
  from: number;
  to: number;
}
export interface Shared {
  a: SharedSide;
  b: SharedSide;
}

const EPS = 0.5;
export const sideOf = (e: EdgeGeom) => Math.sign(e.axis === 'x' ? e.normal.y : e.normal.x);
const startAlong = (e: EdgeGeom) => (e.axis === 'x' ? e.a.x : e.a.y);
const dirAlong = (e: EdgeGeom) => Math.sign(e.axis === 'x' ? e.t.x : e.t.y);
/** Distance from the edge's start of a coordinate along its axis. */
export const distOnEdge = (e: EdgeGeom, c: number) => (c - startAlong(e)) * dirAlong(e);
/** Coordinate along the axis of a distance from the edge's start. */
export const coordOnEdge = (e: EdgeGeom, s: number) => startAlong(e) + dirAlong(e) * s;

/** Edges f facing e across a gap of `gap` mm, with their overlap along the axis. */
export function facing(e: EdgeGeom, f: EdgeGeom, gap: number): [number, number] | null {
  if (f.axis !== e.axis || sideOf(f) !== -sideOf(e)) return null;
  if (Math.abs((f.pos - e.pos) * sideOf(e) - gap) > EPS) return null;
  const lo = Math.max(e.lo, f.lo), hi = Math.min(e.hi, f.hi);
  return hi - lo > EPS ? [lo, hi] : null;
}

export function adjacency(plan: Plan): Shared[] {
  const out: Shared[] = [];
  const gap = plan.wallMm.inner;
  plan.rooms.forEach((A, i) =>
    plan.rooms.slice(i + 1).forEach((B) =>
      A.poly.forEach((_, ea) => {
        const e = edgeGeom(A.poly, ea);
        B.poly.forEach((_, eb) => {
          const f = edgeGeom(B.poly, eb);
          const ov = facing(e, f, gap);
          if (!ov) return;
          const span = (g: EdgeGeom) => {
            const [s, t] = [distOnEdge(g, ov[0]), distOnEdge(g, ov[1])];
            return { from: Math.min(s, t), to: Math.max(s, t) };
          };
          out.push({ a: { room: A.id, edge: ea, ...span(e) }, b: { room: B.id, edge: eb, ...span(f) } });
        });
      }),
    ),
  );
  return out;
}

/** Chebyshev distance between two axis-aligned segments. */
function segGap(a: Pt, b: Pt, c: Pt, d: Pt): number {
  const dx = Math.max(0, Math.min(c.x, d.x) - Math.max(a.x, b.x), Math.min(a.x, b.x) - Math.max(c.x, d.x));
  const dy = Math.max(0, Math.min(c.y, d.y) - Math.max(a.y, b.y), Math.min(a.y, b.y) - Math.max(c.y, d.y));
  return Math.max(dx, dy);
}

/** Two rooms closer than a wall (`gap` mm), or one inside the other. */
export function tooClose(P: Polygon, Q: Polygon, gap: number): boolean {
  for (let i = 0; i < P.length; i++)
    for (let j = 0; j < Q.length; j++)
      if (segGap(P[i], P[(i + 1) % P.length], Q[j], Q[(j + 1) % Q.length]) < gap - EPS) return true;
  return pointInPolygon(P[0], Q) || pointInPolygon(Q[0], P);
}

export function overlaps(plan: Plan): boolean {
  return plan.rooms.some((A, i) => plan.rooms.slice(i + 1).some((B) => tooClose(A.poly, B.poly, plan.wallMm.inner)));
}

/**
 * How far a stretch [lo, hi] of a line at `pos`, facing `side`, can move out before it comes within a
 * wall of another room. Edges right on the far side of the wall (`skipWall`) are left out: those rooms
 * move with it.
 */
export function sweepLimit(plan: Plan, except: Set<string>, axis: 'x' | 'y', pos: number, side: number, lo: number, hi: number, skipWall: boolean): number {
  const wall = plan.wallMm.inner;
  let limit = Infinity;
  for (const R of plan.rooms) {
    if (except.has(R.id)) continue;
    R.poly.forEach((_, j) => {
      const f = edgeGeom(R.poly, j);
      if (f.axis !== axis || sideOf(f) !== -side) return;
      const g = (f.pos - pos) * side;
      if (g <= EPS || (skipWall && Math.abs(g - wall) <= EPS)) return;
      if (Math.min(f.hi, hi + wall) - Math.max(f.lo, lo - wall) <= EPS) return;
      limit = Math.min(limit, g - wall);
    });
  }
  return limit;
}

/** Puts every opening back onto its edge, and drops one between two rooms that no longer share a wall there. */
export function cleanOpenings(plan: Plan): Plan {
  const out: Opening[] = [];
  for (const o of plan.openings) {
    const A = plan.rooms.find((r) => r.id === o.roomA);
    if (!A || o.edgeA < 0 || o.edgeA >= A.poly.length) continue;
    const e = edgeGeom(A.poly, o.edgeA);
    let lo = 0, hi = e.len; // allowed stretch, as distances along the edge
    let roomB = o.roomB;
    if (roomB === undefined) {
      // a door to the outside that now faces a room (added or pushed up to it) leads into that room
      const mid = coordOnEdge(e, o.offsetMm + o.widthMm / 2);
      roomB = plan.rooms.find((R) => R.id !== A.id && R.poly.some((_, j) => {
        const ov = facing(e, edgeGeom(R.poly, j), plan.wallMm.inner);
        return !!ov && mid >= ov[0] - 0.5 && mid <= ov[1] + 0.5;
      }))?.id;
    }
    // a window is in an outer wall only: one that now faces a room goes
    if (o.kind === 'window' && roomB !== undefined) continue;
    if (roomB !== undefined) {
      const B = plan.rooms.find((r) => r.id === roomB);
      if (!B) continue;
      const mid = o.offsetMm + o.widthMm / 2;
      const miss = (r: [number, number]) => (mid < r[0] ? r[0] - mid : mid > r[1] ? mid - r[1] : 0);
      const spans = B.poly
        .map((_, j) => facing(e, edgeGeom(B.poly, j), plan.wallMm.inner))
        .filter((ov): ov is [number, number] => !!ov)
        .map((ov) => [distOnEdge(e, ov[0]), distOnEdge(e, ov[1])].sort((x, y) => x - y) as [number, number])
        .sort((p, q) => miss(p) - miss(q));
      if (!spans.length) continue;
      [lo, hi] = spans[0];
    }
    // a door to the outside is Pisa's, one size (PISA_DOOR_MM); with no wall for it, no door
    // a door out of the house: to the outside, or onto a balcony (Tai 2026-12-11: a balcony counts as a room)
    const outDoor = DOOR_WINDOW_MODELS && o.kind === 'door' && (roomB === undefined || [A, plan.rooms.find((r) => r.id === roomB)].some((r) => r?.preset === 'balcony'));
    // a door to the outside and a window come one size (their sashes): no wall long enough, none
    const fixed = outDoor ? PISA_DOOR_MM : o.kind === 'window' ? Math.max(1, o.sashes ?? 1) * WINDOW_SASH_MM : 0;
    if (fixed && hi - lo < fixed) continue;
    const w = fixed || Math.min(o.widthMm, hi - lo);
    if (w < 100) continue;
    out.push({ ...o, ...(roomB !== undefined ? { roomB } : {}), widthMm: w, offsetMm: Math.max(lo, Math.min(o.offsetMm, hi - w)) });
  }
  return { ...plan, openings: out };
}

const snap10 = (v: number) => Math.round(v / 10) * 10;

/** The number a room just added goes by until it is named. */
export const freshName = (plan: Plan) => nextName(plan);
function nextName(plan: Plan): number {
  let n = plan.rooms.length + 1;
  while (plan.rooms.some((r) => r.name === T.roomN(n))) n++;
  return n;
}

/**
 * A new room on the far side of an edge, a wall away: as wide as the edge (at most 4 m, centred on it)
 * and 3 m deep, less if another room is in the way. Nothing is added if there is no room for 30 cm.
 * `as`: a room of a kind from the start, `depth` deep (a balcony, balcony.ts).
 */
export function addRoom(plan: Plan, roomId: string, edge: number, as?: { preset: RoomPreset; depth: number }): Plan {
  const A = plan.rooms.find((r) => r.id === roomId);
  if (!A) return plan;
  const e = edgeGeom(A.poly, edge);
  const s = sideOf(e);
  const w = Math.min(e.len, BOX_MM.w);
  const mid = (e.lo + e.hi) / 2;
  let lo = snap10(mid - w / 2), hi = lo + snap10(w);
  const wall = plan.wallMm.inner;
  const near = e.pos + s * wall;
  const room = new Set([roomId]);
  const depth = Math.min(as?.depth ?? BOX_MM.d, sweepLimit(plan, room, e.axis, near, s, lo, hi, false));
  const d = Math.floor(depth / 10) * 10;
  // narrow the box to keep a wall from any room beside it (the room's own wing, in the corner of an L)
  const [d0, d1] = [Math.min(near, near + s * d), Math.max(near, near + s * d)];
  for (const R of plan.rooms)
    R.poly.forEach((_, j) => {
      const f = edgeGeom(R.poly, j);
      if (f.axis === e.axis || Math.min(f.hi, d1 + wall) - Math.max(f.lo, d0 - wall) <= 0.5) return;
      if (f.pos <= lo - wall + 0.5 || f.pos >= hi + wall - 0.5) return;
      if (sideOf(f) > 0) lo = Math.max(lo, f.pos + wall);
      else hi = Math.min(hi, f.pos - wall);
    });
  if (d < MIN_WIDTH_MM || hi - lo < MIN_WIDTH_MM) return plan;
  const far = near + s * d;
  const [c0, c1] = [Math.min(near, far), Math.max(near, far)];
  const poly = e.axis === 'x' ? box(lo, c0, hi - lo, c1 - c0) : box(c0, lo, c1 - c0, hi - lo);
  // not dressed as the room beside it: open, for the tile step to walk to (Tai 2026-12-09)
  const plain = newRoom(nextName(plan), poly, null);
  const fresh = as ? { ...plain, preset: as.preset, site: { wet: WET_PRESETS.includes(as.preset) } } : plain;
  const next = { ...plan, rooms: [...plan.rooms, fresh] };
  // numbered after the rooms not yet named (ห้อง 1, 2… with no gaps)
  return next.rooms.some((r) => r !== fresh && tooClose(r.poly, poly, plan.wallMm.inner)) ? plan : tidyNames(cleanOpenings(next), fresh.id);
}

/** Removes a room and the openings into it. The last room stays. */
export function removeRoom(plan: Plan, roomId: string): Plan {
  if (plan.rooms.length <= 1 || !plan.rooms.some((r) => r.id === roomId)) return plan;
  // a balcony with a rail goes with the room it opens off
  const hung = plan.rooms.find((r) => r.rail && plan.openings.some((o) => o.roomA === roomId && o.roomB === r.id));
  if (hung) return plan.rooms.length <= 2 ? plan : removeRoom(removeRoom(plan, hung.id), roomId);
  // the rooms of its kind left are numbered again (one left: no number)
  return tidyNames({
    ...plan,
    rooms: plan.rooms.filter((r) => r.id !== roomId),
    openings: plan.openings.filter((o) => o.roomA !== roomId && o.roomB !== roomId),
  });
}

/** The openings of one room as gaps in its own edges (for a room B, the stretch on B's edge facing A's). */
export function roomOpenings(plan: Plan, roomId: string): { opening: Opening; edge: number; offsetMm: number; widthMm: number }[] {
  const out: { opening: Opening; edge: number; offsetMm: number; widthMm: number }[] = [];
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room) return out;
  for (const o of plan.openings) {
    if (o.roomA === roomId) out.push({ opening: o, edge: o.edgeA, offsetMm: o.offsetMm, widthMm: o.widthMm });
    else if (o.roomB === roomId) {
      const A = plan.rooms.find((r) => r.id === o.roomA);
      if (!A) continue;
      const e = edgeGeom(A.poly, o.edgeA);
      const c0 = coordOnEdge(e, o.offsetMm), c1 = coordOnEdge(e, o.offsetMm + o.widthMm);
      const mid = (c0 + c1) / 2;
      room.poly.forEach((_, j) => {
        const f = edgeGeom(room.poly, j);
        const ov = facing(e, f, plan.wallMm.inner);
        if (!ov || mid < ov[0] - 0.5 || mid > ov[1] + 0.5) return;
        const s = [distOnEdge(f, c0), distOnEdge(f, c1)];
        out.push({ opening: o, edge: j, offsetMm: Math.min(...s), widthMm: o.widthMm });
      });
    }
  }
  return out;
}
