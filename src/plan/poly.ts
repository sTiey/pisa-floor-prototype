import { signedArea } from '../engine/geometry';
import type { Polygon, Pt } from '../engine/types';
import { MAX_SPAN_MM, MIN_WIDTH_MM, type PlanRoom } from './types';

/* Helpers for room outlines: counter-clockwise polygons whose edges all run along x or y. */

const EPS = 0.5;

export interface EdgeGeom {
  a: Pt;
  b: Pt;
  len: number;
  /** Unit direction a -> b. */
  t: Pt;
  /** Unit outward normal (right of the direction for a counter-clockwise outline). */
  normal: Pt;
  /** 'x' = the edge runs along x (a horizontal edge). */
  axis: 'x' | 'y';
  /** The fixed coordinate (y for a horizontal edge). */
  pos: number;
  lo: number;
  hi: number;
}

export function edgeGeom(poly: Polygon, i: number): EdgeGeom {
  const n = poly.length;
  const a = poly[((i % n) + n) % n], b = poly[(((i + 1) % n) + n) % n];
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const t = len > 0 ? { x: (b.x - a.x) / len, y: (b.y - a.y) / len } : { x: 1, y: 0 };
  const axis = Math.abs(t.x) >= Math.abs(t.y) ? 'x' : 'y';
  return {
    a, b, len, t,
    normal: { x: t.y, y: -t.x },
    axis,
    pos: axis === 'x' ? a.y : a.x,
    lo: axis === 'x' ? Math.min(a.x, b.x) : Math.min(a.y, b.y),
    hi: axis === 'x' ? Math.max(a.x, b.x) : Math.max(a.y, b.y),
  };
}

const same = (p: Pt, q: Pt) => Math.abs(p.x - q.x) < EPS && Math.abs(p.y - q.y) < EPS;
const cross = (u: Pt, v: Pt) => u.x * v.y - u.y * v.x;
const sub = (p: Pt, q: Pt) => ({ x: p.x - q.x, y: p.y - q.y });

/**
 * Removes zero-length edges. Where that leaves a point between two edges running the same way, the
 * two edges become one (two halves of a split edge dragged back into line). Other points in the
 * middle of a straight run are kept: they are splits the user made.
 */
export function dropZeroEdges(poly: Polygon): Polygon {
  let p = poly;
  for (let guard = 0; guard < 1000; guard++) {
    const n = p.length;
    const i = p.findIndex((q, k) => same(q, p[(k + 1) % n]));
    if (i < 0 || n <= 3) return p;
    p = p.filter((_, k) => k !== (i + 1) % n);
    const m = p.length, k = i % m;
    const prev = p[(k - 1 + m) % m], here = p[k], next = p[(k + 1) % m];
    const u = sub(here, prev), v = sub(next, here);
    if (Math.abs(cross(u, v)) < EPS && u.x * v.x + u.y * v.y > 0) p = p.filter((_, j) => j !== k);
  }
  return p;
}

/** Two axis-aligned segments touch or cross (closed segments). */
function segmentsMeet(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const [x1, x2] = [Math.min(a.x, b.x), Math.max(a.x, b.x)], [y1, y2] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
  const [x3, x4] = [Math.min(c.x, d.x), Math.max(c.x, d.x)], [y3, y4] = [Math.min(c.y, d.y), Math.max(c.y, d.y)];
  return x1 <= x4 + EPS && x3 <= x2 + EPS && y1 <= y4 + EPS && y3 <= y2 + EPS;
}

/** A simple counter-clockwise outline with right angles only (points in the middle of a run allowed). */
export function isSimpleOrthogonal(poly: Polygon): boolean {
  const n = poly.length;
  if (n < 4 || signedArea(poly) <= 0) return false;
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n], c = poly[(i + 2) % n];
    if (!(Number.isFinite(a.x) && Number.isFinite(a.y))) return false;
    const u = sub(b, a), v = sub(c, b);
    if (Math.hypot(u.x, u.y) < EPS) return false;
    if (Math.abs(u.x) > EPS && Math.abs(u.y) > EPS) return false; // slanted
    if (Math.abs(cross(u, v)) < EPS && u.x * v.x + u.y * v.y < 0) return false; // folds back on itself
  }
  for (let i = 0; i < n; i++)
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segmentsMeet(poly[i], poly[(i + 1) % n], poly[j], poly[(j + 1) % n])) return false;
    }
  return true;
}

/**
 * The narrowest place inside the room: the least gap between two opposite edges that face each other
 * across the floor and overlap along their length.
 */
export function narrowestMm(poly: Polygon, holes: Polygon[] = []): number {
  let least = Infinity;
  const edges = [poly, ...holes].flatMap((ring) => ring.map((_, i) => edgeGeom(ring, i)));
  const n = edges.length;
  for (let i = 0; i < n; i++) {
    const e = edges[i];
    for (let j = i + 1; j < n; j++) {
      const f = edges[j];
      if (e.axis !== f.axis) continue;
      const nE = e.axis === 'x' ? e.normal.y : e.normal.x, nF = f.axis === 'x' ? f.normal.y : f.normal.x;
      if (nE * nF >= 0) continue; // same way
      const gap = (f.pos - e.pos) * -nE; // > 0 when f lies on the floor side of e
      if (gap <= 0) continue;
      if (Math.min(e.hi, f.hi) - Math.max(e.lo, f.lo) <= EPS) continue;
      least = Math.min(least, gap);
    }
  }
  return least;
}

/** How far the outline runs along x and along y. */
export function spanMm(poly: Polygon): { x: number; y: number } {
  const xs = poly.map((p) => p.x), ys = poly.map((p) => p.y);
  return { x: Math.max(...xs) - Math.min(...xs), y: Math.max(...ys) - Math.min(...ys) };
}

const withinSpan = (poly: Polygon) => {
  const s = spanMm(poly);
  return s.x <= MAX_SPAN_MM + EPS && s.y <= MAX_SPAN_MM + EPS;
};

export const validRoomPoly = (poly: Polygon) => isSimpleOrthogonal(poly) && withinSpan(poly) && narrowestMm(poly) >= MIN_WIDTH_MM - EPS;

/* A room's floor is its outline less its holes. Its edges are counted outline first, then each hole in
 * turn, so one number names any edge of the room; doors sit on the outline, whose numbers stay put. */

export const ringsOf = (r: Pick<PlanRoom, 'poly' | 'holes'>): Polygon[] => [r.poly, ...(r.holes ?? [])];
export const edgeCount = (r: Pick<PlanRoom, 'poly' | 'holes'>) => ringsOf(r).reduce((s, q) => s + q.length, 0);

/** Which ring (0 = the outline, k = hole k-1) and which edge of it a room edge number names. */
export function ringEdge(r: Pick<PlanRoom, 'poly' | 'holes'>, i: number): { ring: number; k: number; base: number } {
  const rings = ringsOf(r);
  let base = 0;
  for (let ring = 0; ring < rings.length; ring++) {
    if (i < base + rings[ring].length) return { ring, k: i - base, base };
    base += rings[ring].length;
  }
  return { ring: 0, k: ((i % r.poly.length) + r.poly.length) % r.poly.length, base: 0 };
}

export function roomEdge(r: Pick<PlanRoom, 'poly' | 'holes'>, i: number): EdgeGeom {
  const { ring, k } = ringEdge(r, i);
  return edgeGeom(ringsOf(r)[ring], k);
}

export const roomAreaMm2 = (r: Pick<PlanRoom, 'poly' | 'holes'>) => ringsOf(r).reduce((s, q) => s + signedArea(q), 0);

/** Strictly inside an axis-aligned outline (ray cast; on the outline counts as outside). */
export function insideRing(p: Pt, ring: Polygon): boolean {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

/** A point on the room's floor: inside the outline, in none of its holes. */
export const onFloor = (p: Pt, r: Pick<PlanRoom, 'poly' | 'holes'>) => insideRing(p, r.poly) && !(r.holes ?? []).some((h) => insideRing(p, h));

/**
 * A clean room: a right-angled outline, holes that are right-angled loops inside it touching nothing,
 * and no part of the floor, or of a hole, narrower than 30 cm.
 */
export function validRoomShape(poly: Polygon, holes: Polygon[] = []): boolean {
  if (!validRoomPoly(poly)) return false;
  const rings = [poly, ...holes];
  for (const h of holes) {
    const ccwH = [...h].reverse();
    if (!validRoomPoly(ccwH)) return false;
    // a point a little inside the hole's first corner lies on the floor's outline side of nothing
    const mid = { x: (h[0].x + h[1].x) / 2, y: (h[0].y + h[1].y) / 2 };
    if (!insideRing(mid, poly)) return false;
  }
  for (let a = 0; a < rings.length; a++)
    for (let b = a + 1; b < rings.length; b++) {
      const P = rings[a], Q = rings[b];
      for (let i = 0; i < P.length; i++) for (let j = 0; j < Q.length; j++) if (segmentsMeet(P[i], P[(i + 1) % P.length], Q[j], Q[(j + 1) % Q.length])) return false;
      if (a > 0 && (insideRing(P[0], Q) || insideRing(Q[0], P))) return false; // a hole in a hole
    }
  return narrowestMm(poly, holes) >= MIN_WIDTH_MM - EPS;
}
