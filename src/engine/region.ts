import { FillRule, union } from 'clipper2-ts';
import { signedArea } from './geometry';
import type { Polygon, Pt } from './types';

/** A rectangle of floor: lower-left corner and size, mm. */
export interface Part {
  x: number;
  y: number;
  w: number;
  d: number;
}

export type Template = 'rect' | 'L' | 'U' | 'T';

/**
 * w, d: the overall room. a, b by template:
 * L = cut-out at the far-right corner (width a, depth b) · U = notch centred in the far wall (a wide, b deep)
 * T = stem width a (centred), depth b of the bar across the far wall.
 */
export interface TemplateDims {
  w: number;
  d: number;
  a: number;
  b: number;
}

const MIN_MM = 300; // the smallest piece of room left after a cut-out
const SCALE = 100; // clipper works on integers: 0.01 mm

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));

export function templateParts(t: Template, dims: TemplateDims): Part[] {
  const w = Math.max(dims.w, MIN_MM * 2);
  const d = Math.max(dims.d, MIN_MM * 2);
  if (t === 'rect') return [{ x: 0, y: 0, w, d }];
  if (t === 'L') {
    const a = clamp(dims.a, 0, w - MIN_MM);
    const b = clamp(dims.b, 0, d - MIN_MM);
    return [{ x: 0, y: 0, w, d: d - b }, { x: 0, y: d - b, w: w - a, d: b }];
  }
  if (t === 'U') {
    const a = clamp(dims.a, 0, w - MIN_MM * 2);
    const b = clamp(dims.b, 0, d - MIN_MM);
    const arm = (w - a) / 2;
    return [
      { x: 0, y: 0, w, d: d - b },
      { x: 0, y: d - b, w: arm, d: b },
      { x: w - arm, y: d - b, w: arm, d: b },
    ];
  }
  const a = clamp(dims.a, MIN_MM, w);
  const b = clamp(dims.b, MIN_MM, d - MIN_MM);
  return [
    { x: (w - a) / 2, y: 0, w: a, d: d - b },
    { x: 0, y: d - b, w, d: b },
  ];
}

/** Drops repeated points and points in the middle of a straight run. */
export function tidy(p: Polygon, eps = 0.01): Polygon {
  let out = p.filter((q, i) => {
    const n = p[(i + 1) % p.length];
    return Math.hypot(n.x - q.x, n.y - q.y) > eps;
  });
  let changed = true;
  while (changed && out.length > 3) {
    changed = false;
    for (let i = 0; i < out.length; i++) {
      const a = out[(i - 1 + out.length) % out.length], b = out[i], c = out[(i + 1) % out.length];
      const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
      if (Math.abs(cross) <= eps * Math.hypot(c.x - a.x, c.y - a.y)) {
        out = out.filter((_, j) => j !== i);
        changed = true;
        break;
      }
    }
  }
  return out;
}

export const toClip = (p: Polygon) => p.map((q) => ({ x: Math.round(q.x * SCALE), y: Math.round(q.y * SCALE) }));
export const fromClip = (p: { x: number; y: number }[]): Polygon => p.map((q) => ({ x: q.x / SCALE, y: q.y / SCALE }));

const rectPath = (r: Part): Pt[] => [
  { x: r.x, y: r.y },
  { x: r.x + r.w, y: r.y },
  { x: r.x + r.w, y: r.y + r.d },
  { x: r.x, y: r.y + r.d },
];

export function unionParts(parts: Part[]): { outer: Polygon } | { error: 'disjoint' | 'empty' } {
  const live = parts.filter((p) => p.w > 0 && p.d > 0);
  if (!live.length) return { error: 'empty' };
  const res = union(live.map((p) => toClip(rectPath(p))), [], FillRule.NonZero).map(fromClip);
  const outers = res.filter((p) => signedArea(p) > 0);
  if (outers.length === 0) return { error: 'empty' };
  if (outers.length > 1) return { error: 'disjoint' };
  return { outer: tidy(outers[0]) };
}

/** One wall of a measured room: its length and how far the next wall turns left at its end (90 = square corner). */
export interface Wall {
  lengthMm: number;
  turnDeg: number;
}

export function wallsOf(poly: Polygon): Wall[] {
  const n = poly.length;
  return poly.map((a, i) => {
    const b = poly[(i + 1) % n];
    const c = poly[(i + 2) % n];
    const ux = b.x - a.x, uy = b.y - a.y, vx = c.x - b.x, vy = c.y - b.y;
    return {
      lengthMm: Math.hypot(ux, uy),
      turnDeg: (Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy) * 180) / Math.PI,
    };
  });
}

/** Walk the walls from (0,0) heading +x. gapMm is how far the walk ends from where it started. */
export function polygonFromWalls(walls: Wall[]): { poly: Polygon; gapMm: number } {
  const pts: Pt[] = [{ x: 0, y: 0 }];
  let x = 0, y = 0, heading = 0;
  for (const w of walls) {
    x += Math.cos((heading * Math.PI) / 180) * w.lengthMm;
    y += Math.sin((heading * Math.PI) / 180) * w.lengthMm;
    pts.push({ x, y });
    heading += w.turnDeg;
  }
  const end = pts.pop()!;
  return { poly: pts, gapMm: Math.hypot(end.x, end.y) };
}

/**
 * A four-wall room from its walls A B C D (counter-clockwise) and the diagonal from the start of A
 * to the start of C: two triangles, each fixed by its three sides.
 */
export function quadFromSides(s: [number, number, number, number], diagonalMm: number): Polygon | { error: 'impossible' } {
  const [A, B, C, D] = s;
  const g = diagonalMm;
  const fits = (p: number, q: number, r: number) => p > 0 && q > 0 && r > 0 && p + q > r && p + r > q && q + r > p;
  if (!fits(A, B, g) || !fits(g, C, D)) return { error: 'impossible' };
  const x2 = (A * A + g * g - B * B) / (2 * A);
  const p2 = { x: x2, y: Math.sqrt(Math.max(0, g * g - x2 * x2)) };
  const u = { x: p2.x / g, y: p2.y / g };
  const t = (g * g + D * D - C * C) / (2 * g);
  const h = Math.sqrt(Math.max(0, D * D - t * t));
  return [{ x: 0, y: 0 }, { x: A, y: 0 }, p2, { x: u.x * t - u.y * h, y: u.y * t + u.x * h }];
}

/** For a four-wall room: how much the opposite walls disagree (0 for other shapes). */
export function oppositeMismatchMm(poly: Polygon): number {
  if (poly.length !== 4) return 0;
  const len = wallsOf(poly).map((w) => w.lengthMm);
  return Math.max(Math.abs(len[0] - len[2]), Math.abs(len[1] - len[3]));
}
