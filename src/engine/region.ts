import { difference, FillRule, union } from 'clipper2-ts';
import { perimeter, signedArea } from './geometry';
import { stairOf } from './stair';
import type { Door, FloorRegion, Obstacle, Polygon, Pt } from './types';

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

/**
 * Clipper may return a loop that passes one corner twice: an outline with a gap folded in where the
 * gap touches it at a point, or two pieces touching at a corner. Cut such a loop into simple loops.
 */
export function splitPinches(p: Polygon, eps = 0.01): Polygon[] {
  const key = (q: Pt) => `${Math.round(q.x / eps)},${Math.round(q.y / eps)}`;
  const out: Polygon[] = [];
  const stack: Pt[] = [];
  const at = new Map<string, number>();
  for (const q of p) {
    const k = key(q);
    const i = at.get(k);
    if (i !== undefined) {
      const loop = stack.splice(i);
      for (const r of loop) at.delete(key(r));
      if (loop.length >= 3) out.push(loop);
    }
    at.set(k, stack.length);
    stack.push(q);
  }
  if (stack.length >= 3) out.push(stack);
  return out;
}

/**
 * The room's outline from its rectangles, plus `voids`: gaps the parts close all round (an added part
 * across a U's notch), kept clockwise. They are not floor; the room has walls round them.
 */
export function unionParts(parts: Part[]): { outer: Polygon; voids: Polygon[] } | { error: 'disjoint' | 'empty' } {
  const live = parts.filter((p) => p.w > 0 && p.d > 0);
  if (!live.length) return { error: 'empty' };
  const res = union(live.map((p) => toClip(rectPath(p))), [], FillRule.NonZero).map(fromClip).flatMap((p) => splitPinches(p));
  const outers = res.filter((p) => signedArea(p) > 0);
  if (outers.length === 0) return { error: 'empty' };
  if (outers.length > 1) return { error: 'disjoint' };
  const voids = res.filter((p) => signedArea(p) < 0).map((p) => tidy(p));
  const o = tidy(outers[0]);
  // start at the front-left corner (lowest y, then lowest x) so wall 1 is always the front wall
  let k = 0;
  o.forEach((q, i) => {
    if (q.y < o[k].y - 0.01 || (Math.abs(q.y - o[k].y) <= 0.01 && q.x < o[k].x)) k = i;
  });
  return { outer: [...o.slice(k), ...o.slice(0, k)], voids };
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

/** Tiles run into a doorway up to the middle of the frame: half of a 10 cm wall. */
export const DOOR_TONGUE_MM = 50;
const ROUND_SEGMENTS = 48;
const ON_WALL_MM = 5;

const ccw = (p: Polygon): Polygon => (signedArea(p) < 0 ? [...p].reverse() : p);

export function obstaclePath(o: Obstacle): Polygon {
  // a stair takes its flights and landings (an L is not its box)
  const st = stairOf(o);
  if (st) return st.footprint.map((q) => ({ x: o.x + q.x, y: o.y + q.y }));
  if (o.kind === 'column-round') {
    const r = o.w / 2, cx = o.x + r, cy = o.y + r;
    return Array.from({ length: ROUND_SEGMENTS }, (_, i) => {
      const t = (i / ROUND_SEGMENTS) * Math.PI * 2;
      return { x: cx + r * Math.cos(t), y: cy + r * Math.sin(t) };
    });
  }
  return rectPath({ x: o.x, y: o.y, w: o.w, d: o.d });
}

/** Length of cabinet and bathtub sides that sit on a wall: no skirting there. */
function lengthAgainstWalls(outer: Polygon, obstacles: Obstacle[]): number {
  let sum = 0;
  for (const o of obstacles) {
    if (o.kind !== 'cabinet' && o.kind !== 'bathtub') continue;
    const r = rectPath({ x: o.x, y: o.y, w: o.w, d: o.d });
    for (let s = 0; s < 4; s++) {
      const p = r[s], q = r[(s + 1) % 4];
      for (let e = 0; e < outer.length; e++) {
        const a = outer[e], b = outer[(e + 1) % outer.length];
        const L = Math.hypot(b.x - a.x, b.y - a.y);
        if (L === 0) continue;
        const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
        const sx = q.x - p.x, sy = q.y - p.y;
        if (Math.abs(ux * sy - uy * sx) > 1e-6 * Math.hypot(sx, sy)) continue; // not parallel
        if (Math.abs(ux * (p.y - a.y) - uy * (p.x - a.x)) > ON_WALL_MM) continue; // not on this wall
        const t1 = (p.x - a.x) * ux + (p.y - a.y) * uy, t2 = (q.x - a.x) * ux + (q.y - a.y) * uy;
        sum += Math.max(0, Math.min(Math.max(t1, t2), L) - Math.max(Math.min(t1, t2), 0));
      }
    }
  }
  return sum;
}

export function buildRegion(outer: Polygon, obstacles: Obstacle[], doors: Door[], voids: Polygon[] = []): FloorRegion {
  const n = outer.length;
  const tongues: Polygon[] = [];
  let doorLen = 0;
  let transitionMm = 0;
  for (const dr of doors) {
    const e = ((dr.edge % n) + n) % n;
    const a = outer[e], b = outer[(e + 1) % n];
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    if (!(L > 0)) continue;
    const w = clamp(dr.widthMm, 0, L);
    const off = clamp(dr.offsetMm, 0, L - w);
    const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
    const nx = uy * DOOR_TONGUE_MM, ny = -ux * DOOR_TONGUE_MM; // outward for a counter-clockwise room
    const s = { x: a.x + ux * off, y: a.y + uy * off };
    const t = { x: a.x + ux * (off + w), y: a.y + uy * (off + w) };
    if (w > 0) tongues.push([s, t, { x: t.x + nx, y: t.y + ny }, { x: s.x + nx, y: s.y + ny }]);
    doorLen += w;
    if (dr.otherFloor) transitionMm += w;
  }
  const base = union([outer, ...tongues].map(ccw).map(toClip), [], FillRule.NonZero);
  const cuts = [
    ...voids.map((v) => toClip(ccw(v))),
    ...obstacles.filter((o) => !o.tiledUnder && o.w > 0 && o.d > 0).map((o) => toClip(ccw(obstaclePath(o)))),
  ];
  const res = (cuts.length ? difference(base, cuts, FillRule.NonZero) : base).map(fromClip);
  const outers = res.filter((p) => signedArea(p) > 0).sort((p, q) => signedArea(q) - signedArea(p));
  const holes = res.filter((p) => signedArea(p) < 0).map((p) => tidy([...p].reverse()));
  return {
    outer: outers.length ? tidy(outers[0]) : [],
    holes,
    islands: outers.slice(1).map((p) => tidy(p)),
    areaMm2: res.reduce((s, p) => s + signedArea(p), 0),
    perimeterMm: perimeter(outer),
    // walls round a closed gap need skirting too
    skirtingMm: Math.max(0, perimeter(outer) + voids.reduce((t, v) => t + perimeter(v), 0) - doorLen - lengthAgainstWalls(outer, obstacles)),
    transitions: doors.filter((d) => d.otherFloor).length,
    transitionMm,
    ...(voids.length ? { voids } : {}),
  };
}
