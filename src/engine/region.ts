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
