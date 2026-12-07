import type { Polygon, Pt } from './types';

export function signedArea(p: Polygon): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

export function polygonArea(p: Polygon): number {
  return p.length < 3 ? 0 : Math.abs(signedArea(p));
}

/** Point inside polygon (even-odd); points on an edge count as inside. */
export function pointInPolygon(q: Pt, p: Polygon): boolean {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[i], b = p[j];
    const cross = (b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x);
    if (Math.abs(cross) <= 1e-6 * Math.hypot(b.x - a.x, b.y - a.y) && Math.min(a.x, b.x) - 1e-6 <= q.x && q.x <= Math.max(a.x, b.x) + 1e-6 && Math.min(a.y, b.y) - 1e-6 <= q.y && q.y <= Math.max(a.y, b.y) + 1e-6)
      return true;
    if (a.y > q.y !== b.y > q.y && q.x < ((b.x - a.x) * (q.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/**
 * Pieces of floor (or of a tile) with their holes: each hole goes with the smallest outline that
 * holds all its corners, not just the biggest piece. Outlines with under 3 corners are dropped.
 */
export function nestHoles(outers: Polygon[], holes: Polygon[]): { outer: Polygon; holes: Polygon[] }[] {
  const parts = outers.filter((o) => o.length >= 3 && polygonArea(o) > 0).map((outer) => ({ outer, holes: [] as Polygon[] }));
  const bySize = [...parts].sort((a, b) => polygonArea(a.outer) - polygonArea(b.outer));
  for (const h of holes) {
    if (h.length < 3) continue;
    const home = bySize.find((p) => h.every((q) => pointInPolygon(q, p.outer)));
    if (home) home.holes.push(h);
  }
  return parts;
}

export function rectRoom(widthMm: number, depthMm: number): Polygon {
  return [
    { x: 0, y: 0 },
    { x: widthMm, y: 0 },
    { x: widthMm, y: depthMm },
    { x: 0, y: depthMm },
  ];
}

/** An L-shaped room: a width x depth rectangle with its far-right corner (cutW x cutD) removed. */
export function lShapeRoom(widthMm: number, depthMm: number, cutW: number, cutD: number): Polygon {
  return [
    { x: 0, y: 0 },
    { x: widthMm, y: 0 },
    { x: widthMm, y: depthMm - cutD },
    { x: widthMm - cutW, y: depthMm - cutD },
    { x: widthMm - cutW, y: depthMm },
    { x: 0, y: depthMm },
  ];
}

export function perimeter(p: Polygon): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    s += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return s;
}

export function rotate(p: Pt, deg: number): Pt {
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
}

export function bbox(p: Polygon) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const q of p) {
    if (q.x < minX) minX = q.x;
    if (q.y < minY) minY = q.y;
    if (q.x > maxX) maxX = q.x;
    if (q.y > maxY) maxY = q.y;
  }
  return { minX, minY, maxX, maxY };
}

const cross = (a: Pt, b: Pt, p: Pt) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);

/**
 * Sutherland-Hodgman: the part of `subject` (may be concave) inside the convex polygon `clip`.
 * The area of the result is exact; a concave subject can leave zero-width bridge edges.
 */
export function clipByConvex(subject: Polygon, clip: Polygon): Polygon {
  const c = signedArea(clip) < 0 ? [...clip].reverse() : clip;
  let out = subject;
  for (let i = 0; i < c.length && out.length > 0; i++) {
    const a = c[i];
    const b = c[(i + 1) % c.length];
    const input = out;
    out = [];
    for (let j = 0; j < input.length; j++) {
      const p = input[j];
      const q = input[(j + 1) % input.length];
      const pIn = cross(a, b, p) >= 0;
      const qIn = cross(a, b, q) >= 0;
      if (pIn) out.push(p);
      if (pIn !== qIn) {
        const dp = cross(a, b, p);
        const dq = cross(a, b, q);
        const t = dp / (dp - dq);
        out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
      }
    }
  }
  return out;
}
