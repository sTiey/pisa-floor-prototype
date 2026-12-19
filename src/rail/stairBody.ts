import { unionOutline, type StairPlan, type StairStep } from '../engine/stair';
import type { Polygon, Pt } from '../engine/types';
import type { PlacedStair, RailLook, StairRailShape } from './design';
import POSTS from './posts.json';

/*
 * The steps under a Pisa stair rail (Tai 2026-12-11: "ใช้ราวบันไดเหล็กให้ถูกเป็นหลัก ขั้นบันไดยืดตามทีหลัง"): the
 * rail at its own 32.71 degrees says where its posts stand, and the treads and landings are fitted to them, as on
 * the company's site (sp-empire-web lib/detail/stair-body.ts fitFlight, cornerLanding, uLanding, the five shapes Pisa
 * makes). The first post stands on the first tread, the last on the floor above's edge, the rest on landings; the
 * posts between stand on treads and are cut to them where they are drawn (render/pisaRailBuild.ts). Millimetres.
 */

export const PITCH = Math.tan((32.71 * Math.PI) / 180);
/** A landing's and a tread's edge this far past the middle of the posts on it. */
const EDGE = 75;
const NOSING = 20;
const BOARD = 12;
const RISER = { want: 170, max: 200 };
/** Half a post's foot plate, and what is left of the floor above past the last post. */
const PLATE = 65;
/** A well this wide or wider is floor of the room, tiled; narrower, its bottom is closed with the stair. */
export const OPEN_WELL_MM = 600;

/** The rail's main posts (mm) with the first at the origin: u along the first run, v the way it turns, z up. */
export function postsOf(shape: StairRailShape, look: RailLook, lengthsCm: number[]): { u: number; v: number; z: number }[] {
  const t = (POSTS as unknown as Record<string, Record<string, number[][][]>>)[`${look.handrail}|${look.spec}|${look.pillarSize}`]?.[shape];
  if (!t) throw new Error(`no posts for ${look.handrail} ${look.spec} ${shape}`);
  const at = (c: number[]) => 1000 * (c[0] + lengthsCm.reduce((s, l, i) => s + (c[i + 1] * l) / 100, 0));
  return [{ u: 0, v: 0, z: 0 }, ...t.map(([u, z, v]) => ({ u: at(u), v: at(v), z: at(z) }))];
}

interface Flight {
  /** Risers between its two posts' floors. */
  n: number;
  r: number;
  g: number;
  /** Along the flight: where its first tread starts, where its last riser stands. */
  x0: number;
  end: number;
}

/** As many risers as keep them near 17 cm (20 at most), slid along to leave the posts' plates well on their treads. */
function fit(L: number, H: number, rise: number, low: boolean, high: boolean): Flight {
  let n = Math.max(1, Math.round(rise / RISER.want));
  while (rise / n > RISER.max) n++;
  const r = rise / n, g = r / PITCH;
  let best = { m: -Infinity, a: 0 };
  for (let a = 0; a < g; a += 1) {
    const end = L - a + n * g;
    const m = Math.min(
      ...(low ? [g - a - Math.max(EDGE, PLATE + NOSING)] : [a - PLATE, g - NOSING - a - PLATE]),
      H - end - PLATE,
      ...(high ? [H - EDGE - end] : []),
    );
    if (m > best.m + 1e-9) best = { m, a };
  }
  const x0 = L - best.a;
  return { n, r, g, x0, end: x0 + n * g };
}

type V = [number, number];
const neg = (d: V): V => [-d[0], -d[1]];
/** A box spanned along two directions of the stair's own frame. */
const span = (d1: V, d2: V, a1: number, b1: number, a2: number, b2: number): [number, number, number, number] => {
  const us = [d1[0] * a1 + d2[0] * a2, d1[0] * b1 + d2[0] * b2], vs = [d1[1] * a1 + d2[1] * a2, d1[1] * b1 + d2[1] * b2];
  return [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
};

type Rect = [number, number, number, number];
interface LocalStep {
  rects: Rect[];
  top: number;
  kind: 'tread' | 'landing';
  front: V;
}

export interface RailStairPlan extends StairPlan {
  /** Where the rail's first post stands and which way its first run goes on the plan (a unit vector). */
  run: { at: Pt; foot: number; dir: Pt };
  /** Floor to the floor above. */
  heightMm: number;
}

/** A placed stair on the plan: steps, footprint and posts, turned and set with its box's corner at the origin. */
export function railStairPlan(p: PlacedStair): RailStairPlan {
  const W = p.widthMm, P = postsOf(p.shape, p.look, p.lengths);
  const U: V = [1, 0], Vv: V = [0, 1];
  const S: LocalStep[] = [];
  const wells: Rect[] = [];
  const dot = (q: { u: number; v: number }, d: V) => q.u * d[0] + q.v * d[1];
  const feet: number[] = [];

  /** Treads k0.. of a flight along d, its inner edge at `inner` along `side` (the side the rail is on). */
  const treads = (f: Flight, d: V, side: V, inner: number, floor: number, k0: number, k1: number) => {
    for (let k = k0; k < k1; k++) S.push({ rects: [span(d, side, f.x0 + k * f.g, f.x0 + (k + 1) * f.g, inner - W, inner)], top: floor + (k + 1) * f.r, kind: 'tread', front: neg(d) });
  };
  /** The floor above's edge: the last riser's tread, deep enough for the post on it. */
  const topStep = (f: Flight, d: V, side: V, inner: number, post: number, z: number) =>
    S.push({ rects: [span(d, side, f.end, Math.max(f.end + f.g, post + PLATE + 10), inner - W, inner)], top: z, kind: 'tread', front: neg(d) });
  /** A landing round a corner: from the flight in, out to the first tread of the flight out. */
  const corner = (q: { u: number; v: number }, fin: Flight, fout: Flight, d1: V, d2: V, z: number) => {
    const P1 = dot(q, d1), P2 = dot(q, d2), far = P1 - EDGE + W, hi = P2 + EDGE;
    const rects: Rect[] = [span(d1, d2, fin.end, far, hi - W, hi)];
    const out = fout.x0 + fout.g;
    if (out > hi + 1) rects.push(span(d1, d2, P1 - EDGE, far, hi, out));
    S.push({ rects, top: z, kind: 'landing', front: neg(d1) });
  };

  const single = p.shape === 'I_STAIR';
  const f1 = fit(0, dot(P[1], U), P[1].z, false, !single);
  // the first post stands on the first tread
  const z0 = f1.r;
  feet.push(z0);
  if (single) {
    treads(f1, U, Vv, EDGE, 0, 0, f1.n);
    topStep(f1, U, Vv, EDGE, P[1].u, z0 + P[1].z);
    feet.push(z0 + P[1].z);
  } else if (p.shape === 'L_STAIR' || p.shape === 'OPEN_WELL') {
    const dirs: V[] = p.shape === 'L_STAIR' ? [U, Vv] : [U, Vv, neg(U)];
    const flights = [f1, ...dirs.slice(1).map((d, i) => fit(dot(P[i + 1], d), dot(P[i + 2], d), P[i + 2].z - P[i + 1].z, true, i + 2 < dirs.length))];
    treads(f1, U, Vv, EDGE, 0, 0, f1.n);
    dirs.slice(1).forEach((d, i) => {
      const at = P[i + 1], z = z0 + at.z, f = flights[i + 1], last = i + 2 === dirs.length;
      // the rail runs on the inner side: the way the next turn goes
      const side = i === 0 ? neg(U) : neg(Vv), inner = dot(at, side) + EDGE;
      corner(at, flights[i], f, dirs[i], d, z);
      feet.push(z);
      treads(f, d, side, inner, z - f.r, 1, f.n);
      if (last) {
        const T = P[i + 2];
        topStep(f, d, side, inner, dot(T, d), z0 + T.z);
        feet.push(z0 + T.z);
      }
    });
    if (p.shape === 'OPEN_WELL') {
      const u1 = P[1].u - EDGE, v0 = EDGE, v1 = P[2].v - EDGE, u0 = Math.max(0, -flights[2].end);
      if (v1 - v0 > 1 && v1 - v0 < OPEN_WELL_MM && u1 - u0 > 1) wells.push([u0, u1, v0, v1]);
    }
  } else {
    const [, A, C, T] = P, split = p.shape === 'U_STEP';
    const z1 = z0 + A.z, z2 = split ? z0 + C.z : z1;
    const f3 = fit(dot(C, neg(U)), dot(T, neg(U)), z0 + T.z - z2, true, false);
    // the two flights' inner edges; a middle run too short for a well: they meet half way
    const meet = C.v - 2 * EDGE <= 0, hi = meet ? C.v / 2 : EDGE, lo = meet ? C.v / 2 : C.v - EDGE;
    const far = A.u - EDGE + W, back = A.u - EDGE, r13 = -(f3.x0 + f3.g);
    treads(f1, U, Vv, hi, 0, 0, f1.n);
    const a: Rect = [f1.end, far, hi - W, hi], c: Rect = [Math.min(r13, far - 1), far, lo, lo + W];
    if (!split) S.push({ rects: [a, ...(lo - hi > 1 ? [[back, far, hi, lo] as Rect] : []), c], top: z1, kind: 'landing', front: neg(U) });
    else {
      const x = (hi + lo) / 2;
      S.push({ rects: [a, ...(x - hi > 1 ? [[back, far, hi, x] as Rect] : [])], top: z1, kind: 'landing', front: neg(U) });
      S.push({ rects: [c, ...(lo - x > 1 ? [[back, far, x, lo] as Rect] : [])], top: z2, kind: 'landing', front: neg(Vv) });
    }
    feet.push(z1, z2);
    treads(f3, neg(U), neg(Vv), -lo, z2 - f3.r, 1, f3.n);
    topStep(f3, neg(U), neg(Vv), -lo, dot(T, neg(U)), z0 + T.z);
    feet.push(z0 + T.z);
    const gap = lo - hi, from = Math.max(f1.x0, -Math.max(f3.end + f3.g, dot(T, neg(U)) + PLATE + 10));
    if (gap > 1 && gap < OPEN_WELL_MM && back > from + 1) wells.push([from, back, hi, lo]);
  }

  // onto the plan: v goes to the right of the first run (-y) for a right turn; turned; its box's corner at the origin
  const m = p.turn === 'LEFT' ? 1 : -1;
  const turn = (u: number, v: number): Pt => {
    let q = { x: u, y: m * v };
    for (let k = 0; k < p.rot; k++) q = { x: -q.y, y: q.x };
    return q;
  };
  const turned = (r: Rect): Rect => {
    const a = turn(r[0], r[2]), b = turn(r[1], r[3]);
    return [Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.y, b.y), Math.max(a.y, b.y)];
  };
  const all = [...S.flatMap((s) => s.rects), ...wells].map(turned);
  const minX = Math.min(...all.map((r) => r[0])), maxX = Math.max(...all.map((r) => r[1])), minY = Math.min(...all.map((r) => r[2])), maxY = Math.max(...all.map((r) => r[3]));
  const shift = (r: Rect): Rect => [r[0] - minX, r[1] - minX, r[2] - minY, r[3] - minY];
  const box = (rs: Rect[]): Rect => [Math.min(...rs.map((r) => r[0])), Math.max(...rs.map((r) => r[1])), Math.min(...rs.map((r) => r[2])), Math.max(...rs.map((r) => r[3]))];
  const steps = S.map((s): StairStep => {
    const rs = s.rects.map(turned).map(shift), [x0, x1, y0, y1] = box(rs), f = turn(s.front[0], s.front[1]);
    const poly: Polygon | undefined = rs.length > 1 ? unionOutline(rs) : undefined;
    return { x0, x1, y0, y1, top: s.top, kind: s.kind, front: { x: Math.round(f.x), y: Math.round(f.y) }, ...(poly ? { poly } : {}) };
  });
  const at = (q: { u: number; v: number }) => {
    const t = turn(q.u, q.v);
    return { x: t.x - minX, y: t.y - minY };
  };
  const dir = turn(1, 0);
  const heightMm = feet[feet.length - 1];
  const n = Math.round(S.length), G = f1.g;
  return {
    sol: { n, R: f1.r, G, ks: [f1.n], W, landing: W, angleDeg: 32.71, checks: { riser: true, tread: true, blondel: true, flight: true, width: true }, ok: true },
    steps,
    footprint: unionOutline(S.flatMap((s) => s.rects).concat(wells).map(turned).map(shift)),
    well: wells.map(turned).map(shift),
    w: maxX - minX,
    d: maxY - minY,
    rail: P.map((q, i) => ({ ...at(q), foot: feet[i], top: feet[i] + 900, bottom: feet[i] + 110 })),
    boardMm: BOARD,
    nosingMm: NOSING,
    run: { at: at(P[0]), foot: z0, dir: { x: Math.round(dir.x), y: Math.round(dir.y) } },
    heightMm,
  };
}

/** The runs of a placed stair's rail, for their numbers: which length, and its two ends (in the stair's box) with the top of the rail there (mm, 900 over its foot). */
export const stairRuns = (s: Pick<StairPlan, 'rail'>): { run: number; a: Pt; b: Pt; za: number; zb: number }[] =>
  s.rail.slice(1).map((b, i) => ({ run: i, a: { x: s.rail[i].x, y: s.rail[i].y }, b: { x: b.x, y: b.y }, za: s.rail[i].top, zb: b.top }));
