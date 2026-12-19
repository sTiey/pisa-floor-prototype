import { pointInPolygon } from './geometry';
import { RAIL_INSET_MM, type RailNode } from './rail';
import type { Polygon, Pt } from './types';
import FLIGHT from '../vendor/railSystem/flight.json';
import { validPlacedStair, type PlacedStair } from '../rail/design';
import { railStairPlan } from '../rail/stairBody';

/*
 * Stairs, ported from stair_project (Tai's parametric stair system for Pisa: stair_core/spec.py `solve`
 * and plan.py `layout`, shapes STRAIGHT, L and U): the risers all equal (height / count), the count picked
 * so riser and tread pass the standard, the treads and landings laid out flight by flight.
 * With the Pisa rail on, the pitch is locked to the rail's 32.71° (tread = riser / tan 32.71°).
 *
 * Only this floor is drawn: the top landing is the floor above (its area down here stays floor), so a
 * stair on the plan is its flights and the landings between them (a U's well with them: a 20 cm shaft
 * walled by the flights is not floor anyone tiles). Millimetres. No DOM.
 */

export type StairShape = 'STRAIGHT' | 'L' | 'U';
export const STAIR_SHAPES: StairShape[] = ['STRAIGHT', 'L', 'U'];

export interface StairSpec {
  shape: StairShape;
  /** Which way an L or U turns, facing up the first flight. */
  turn: 'RIGHT' | 'LEFT';
  /** Quarter turns counter-clockwise in plan; 0: the first flight climbs towards -y. */
  rot: 0 | 1 | 2 | 3;
  widthMm: number;
  /** Floor to the floor above (the top landing's finished surface). */
  heightMm: number;
  /** Between a U's two flights. */
  gapMm: number;
  standard: 'TH' | 'IBC';
  /** The Pisa rail on the inner side (the turn's side); locks the pitch to the rail's. */
  rail: boolean;
}

/** stair_project's defaults as checked with the Pisa rail (add-on: TH, U, gap 0.2 m, 2.72 m, rail right). */
export const defaultStair = (): StairSpec => ({ shape: 'U', turn: 'RIGHT', rot: 0, widthMm: 1000, heightMm: 2720, gapMm: 200, standard: 'TH', rail: true });

const STANDARDS = {
  // IBC 1011: riser <= 178, tread >= 280, width >= 900 (36"), flight <= 3.658 m, landing >= width up to 1.219 m
  IBC: { wMin: 900, rMin: 150, rMax: 178, gMin: 280, gMax: 320, flightMax: 3658, landCap: 1219 },
  // Thai Ministerial Regulation 55 (homes): width >= 80 cm, riser <= 20 cm, tread >= 22 cm, a landing every 3 m
  TH: { wMin: 800, rMin: 100, rMax: 200, gMin: 220, gMax: 320, flightMax: 3000, landCap: null },
} as const;
const BLONDEL: [number, number] = [600, 650]; // 2R + G
const NO_NOSE_G_MIN = 280;
/** The Pisa rail's pitch. */
export const RAIL_SLOPE_DEG = 32.71;
const SHAPES: Record<StairShape, [flights: number, landings: number]> = { STRAIGHT: [1, 1], L: [2, 2], U: [2, 2] };
const TOL = 1e-3;
/** Defaults of stair_core's StairParams. */
const TARGET_RISER = 170, TREAD = 280, LAMINATE = 12, NOSING = 20;

export interface StairSolution {
  /** Risers, the top one onto the floor above included. */
  n: number;
  R: number;
  G: number;
  /** Treads in each flight. */
  ks: number[];
  W: number;
  landing: number;
  angleDeg: number;
  checks: { riser: boolean; tread: boolean; blondel: boolean; flight: boolean; width: boolean };
  ok: boolean;
}

/**
 * The going that puts the Pisa rail's posts where layoutLocal stands them (Tai 2026-12-11: "ใช้ราวบันไดเหล็กให้ถูก
 * เป็นหลัก ขั้นบันไดยืดตามทีหลัง"): the rail at its own 32.71°, seg 1 of Tai's locked calculator rising from the
 * first tread to the landing (to the last tread, straight), and the steps stretched to its run (flight.json,
 * scripts/sync-rail-system.mjs). Posts: the first tread's middle, the landing `RAIL_INSET_MM` past its edge.
 */
function railGoing(shape: StairShape, k1: number, R: number): number {
  const f = FLIGHT[shape === 'STRAIGHT' ? 'I_STAIR' : shape === 'L' ? 'L_STAIR' : 'U_STAIR'];
  const straight = shape === 'STRAIGHT';
  const rise = ((straight ? k1 - 1 : k1) * R) / 1000;
  const o = (rise - f.rise[1]) / f.rise[0];
  const run = (f.run[0] * o + f.run[1]) * 1000;
  return straight ? run / Math.max(1, k1 - 1) : (run - RAIL_INSET_MM) / (k1 - 0.5);
}

/** spec.solve: the riser count, riser and tread that pass the standard (with the rail, the pitch nearest the rail's). */
export function solveStair(spec: StairSpec): StairSolution {
  const s = STANDARDS[spec.standard];
  const [nFl, nLand] = SHAPES[spec.shape];
  const nMin = nFl + nLand;
  const W = Math.max(spec.widthMm, s.wMin);
  const H = Math.max(spec.heightMm, 50);
  const Rt = Math.min(Math.max(TARGET_RISER, s.rMin), s.rMax);
  const gFloor = NOSING > 0 ? s.gMin : Math.max(s.gMin, NO_NOSE_G_MIN);
  const gBounds = (R: number): [number, number] => [Math.max(gFloor, BLONDEL[0] - 2 * R), Math.min(s.gMax, BLONDEL[1] - 2 * R)];
  const tan = spec.rail ? Math.tan((RAIL_SLOPE_DEG * Math.PI) / 180) : 0;
  const deg = (R: number, G: number) => (Math.atan2(R, G) * 180) / Math.PI;
  const slopeErr = (c: number) => {
    const R = H / c, [lo, hi] = gBounds(R);
    return Math.abs(deg(R, Math.min(Math.max(R / tan, lo), hi)) - RAIL_SLOPE_DEG);
  };
  const n0 = Math.max(nMin, Math.round(H / Rt));
  const key = (c: number): number[] => (spec.rail ? [Math.round(slopeErr(c) * 1000) / 1000, Math.abs(H / c - Rt), c] : [Math.abs(H / c - Rt), c]);
  const order = Array.from({ length: n0 + 60 - nMin }, (_, k) => nMin + k).sort((p, q) => {
    const a = key(p), b = key(q);
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
    return 0;
  });
  let n = order.find((c) => {
    const R = H / c;
    if (R > s.rMax + TOL || R < s.rMin - TOL) return false;
    const [lo, hi] = gBounds(R);
    return lo <= hi + TOL;
  });
  n ??= n0;
  const R = H / n;
  const [lo, hi] = gBounds(R);
  const T = n - nLand;
  const ks = Array.from({ length: nFl }, (_, i) => Math.floor(T / nFl) + (i < T % nFl ? 1 : 0));
  const G = spec.rail ? railGoing(spec.shape, ks[0], R) : Math.min(Math.max(TREAD, lo), hi);
  const landing = Math.max(W, s.landCap === null ? W : Math.min(W, s.landCap));
  const over = ks.some((k) => (k + 1) * R > s.flightMax + TOL);
  const blondel = 2 * R + G;
  const checks = {
    riser: R >= s.rMin - TOL && R <= s.rMax + TOL,
    tread: G >= lo - TOL && G <= hi + TOL,
    blondel: blondel >= BLONDEL[0] - TOL && blondel <= BLONDEL[1] + TOL,
    flight: !over,
    width: W >= s.wMin - TOL,
  };
  return { n, R, G, ks, W, landing, angleDeg: deg(R, G), checks, ok: Object.values(checks).every(Boolean) };
}

/** A tread or a landing on the plan: its box, its finished top, and which way it is walked onto (its nosing's side). */
export interface StairStep {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** Finished top (the tread board's), mm above the floor. */
  top: number;
  kind: 'tread' | 'landing';
  /** Unit vector out of its front edge, towards the lower step. */
  front: Pt;
  /** A landing that is no plain box (round a corner, across a U): its outline; the box is round it. */
  poly?: Polygon;
}

export interface StairPlan {
  sol: StairSolution;
  /** Treads and landings drawn on this floor, bottom up, placed with their box's corner at the origin. */
  steps: StairStep[];
  /** The floor it takes, counter-clockwise (one ring). */
  footprint: Polygon;
  /** A U's well between its flights (x0, x1, y0, y1), the stair's own frame: inside the footprint, its bottom closed. */
  well: [number, number, number, number][];
  w: number;
  d: number;
  /** The Pisa rail on its inner side: one post per node (none if the rail is off or a U's well is too narrow). */
  rail: RailNode[];
  /** Board thickness and nosing (the board runs past the riser by this much). */
  boardMm: number;
  nosingMm: number;
}

/** The handrail's centre above the nosing line (and above a landing), the bottom rail's on a slope and on the level. */
const HAND_MM = 900, BOTTOM_SLOPE_MM = 65, BOTTOM_FLAT_MM = 110;
/** A U's well narrower than this takes no inner rail (stair_project: posts need 10 cm). */
const MIN_WELL_MM = 100;

type Rect = [number, number, number, number];

/** The outline of rectangles that make one piece (stair_core plan._union_outline): counter-clockwise, no points mid-edge. */
export function unionOutline(rects: Rect[]): Polygon {
  const r6 = (v: number) => Math.round(v * 1e6) / 1e6;
  const xs = [...new Set(rects.flatMap((r) => [r6(r[0]), r6(r[1])]))].sort((a, b) => a - b);
  const ys = [...new Set(rects.flatMap((r) => [r6(r[2]), r6(r[3])]))].sort((a, b) => a - b);
  const filled = (i: number, j: number) => {
    if (i < 0 || j < 0 || i >= xs.length - 1 || j >= ys.length - 1) return false;
    const cx = (xs[i] + xs[i + 1]) / 2, cy = (ys[j] + ys[j + 1]) / 2;
    return rects.some((r) => r[0] < cx && cx < r[1] && r[2] < cy && cy < r[3]);
  };
  const next = new Map<string, [number, number]>();
  const k = (i: number, j: number) => `${i},${j}`;
  for (let i = 0; i < xs.length - 1; i++)
    for (let j = 0; j < ys.length - 1; j++) {
      if (!filled(i, j)) continue;
      if (!filled(i, j - 1)) next.set(k(i, j), [i + 1, j]);
      if (!filled(i + 1, j)) next.set(k(i + 1, j), [i + 1, j + 1]);
      if (!filled(i, j + 1)) next.set(k(i + 1, j + 1), [i, j + 1]);
      if (!filled(i - 1, j)) next.set(k(i, j + 1), [i, j]);
    }
  if (!next.size) return [];
  const startKey = [...next.keys()].sort()[0];
  const loop: [number, number][] = [];
  let at = startKey.split(',').map(Number) as [number, number];
  for (let guard = 0; guard < 10000; guard++) {
    loop.push(at);
    at = next.get(k(...at))!;
    if (k(...at) === startKey) break;
  }
  const pts = loop.map(([i, j]) => ({ x: xs[i], y: ys[j] }));
  return pts.filter((b, m) => {
    const a = pts[(m - 1 + pts.length) % pts.length], c = pts[(m + 1) % pts.length];
    return Math.abs((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)) > 1e-6;
  });
}

/** plan.layout for STRAIGHT, L and U (no Pisa fitting offsets), in stair_core's frame: first riser's middle at the origin, climbing towards -y, turning right. */
function layoutLocal(spec: StairSpec, sol: StairSolution) {
  const { W, G, landing: D, ks, R } = sol;
  const a = -W / 2, b = W / 2;
  const S: { rect: Rect; level: number; kind: 'tread' | 'landing'; front: Pt }[] = [];
  const add = (rect: Rect, front: Pt, kind: 'tread' | 'landing') => S.push({ rect, level: S.length + 1, kind, front });
  const yNeg = (x0: number, x1: number, y: number, k: number) => {
    for (let j = 0; j < k; j++) add([x0, x1, y - (j + 1) * G, y - j * G], { x: 0, y: 1 }, 'tread');
    return y - k * G;
  };
  const yPos = (x0: number, x1: number, y: number, k: number) => {
    for (let j = 0; j < k; j++) add([x0, x1, y + j * G, y + (j + 1) * G], { x: 0, y: -1 }, 'tread');
    return y + k * G;
  };
  const xNeg = (y0: number, y1: number, x: number, k: number) => {
    for (let j = 0; j < k; j++) add([x - (j + 1) * G, x - j * G, y0, y1], { x: 1, y: 0 }, 'tread');
    return x - k * G;
  };
  const YL = yNeg(a, b, 0, ks[0]);
  const extra: Rect[] = [];
  // the inner rail, post by post: [x, y, foot, top, bottom]
  const rail: [number, number, number, number, number][] = [];
  const nose = (z0: number, s: number) => z0 + R + (s * R) / G; // the nosing line of a flight starting at height z0, s along it
  const inset = RAIL_INSET_MM;
  const treadPost = (x: number, y: number, z0: number, s: number, j: number) => rail.push([x, y, z0 + (j + 1) * R, nose(z0, s) + HAND_MM, nose(z0, s) + BOTTOM_SLOPE_MM]);
  const landingPost = (x: number, y: number, z: number) => rail.push([x, y, z, z + HAND_MM, z + BOTTOM_FLAT_MM]);
  const k1 = ks[0];
  treadPost(a + inset, -G / 2, 0, G / 2, 0);
  if (spec.shape === 'STRAIGHT') {
    // the top landing is the floor above: the flight ends at its last tread
    if (k1 > 1) treadPost(a + inset, -(k1 - 0.5) * G, 0, (k1 - 0.5) * G, k1 - 1);
    else rail.length = 0;
  } else if (spec.shape === 'L') {
    add([a, b, YL - W, YL], { x: 0, y: 1 }, 'landing');
    const zL = (k1 + 1) * R, k2 = ks[1];
    xNeg(YL - W, YL, a, k2);
    landingPost(a + inset, YL - inset, zL);
    treadPost(a - (k2 - 0.5) * G, YL - inset, zL, (k2 - 0.5) * G, k2 - 1);
  } else {
    const c0 = a - spec.gapMm - W;
    add([c0, b, YL - D, YL], { x: 0, y: 1 }, 'landing');
    const zL = (k1 + 1) * R, k2 = ks[1];
    yPos(c0, c0 + W, YL, k2);
    if (spec.gapMm > 0) extra.push([c0 + W, a, YL, 0]);
    if (spec.gapMm >= MIN_WELL_MM) {
      landingPost(a + inset, YL - inset, zL);
      landingPost(a - spec.gapMm - inset, YL - inset, zL);
      treadPost(a - spec.gapMm - inset, YL + (k2 - 0.5) * G, zL, (k2 - 0.5) * G, k2 - 1);
    } else rail.length = 0;
  }
  return { S, extra, rail: spec.rail ? rail : [] };
}

/** The stair on the plan: steps, footprint and rail, turned by `rot` and set with its box's corner at the origin. */
export function stairPlan(spec: StairSpec): StairPlan {
  const sol = solveStair(spec);
  const { S, extra, rail } = layoutLocal(spec, sol);
  const mirror = spec.turn === 'LEFT' ? -1 : 1;
  const turn = (p: Pt): Pt => {
    let q = { x: p.x * mirror, y: p.y };
    for (let k = 0; k < spec.rot; k++) q = { x: -q.y, y: q.x };
    return q;
  };
  const turnRect = (r: Rect): Rect => {
    const p = turn({ x: r[0], y: r[2] }), q = turn({ x: r[1], y: r[3] });
    return [Math.min(p.x, q.x), Math.max(p.x, q.x), Math.min(p.y, q.y), Math.max(p.y, q.y)];
  };
  const rects = [...S.map((s) => s.rect), ...extra].map(turnRect);
  const minX = Math.min(...rects.map((r) => r[0])), maxX = Math.max(...rects.map((r) => r[1]));
  const minY = Math.min(...rects.map((r) => r[2])), maxY = Math.max(...rects.map((r) => r[3]));
  const at = (p: Pt): Pt => {
    const q = turn(p);
    return { x: q.x - minX, y: q.y - minY };
  };
  const steps: StairStep[] = S.map((s) => {
    const r = turnRect(s.rect);
    const f = turn(s.front);
    return { x0: r[0] - minX, x1: r[1] - minX, y0: r[2] - minY, y1: r[3] - minY, top: s.level * sol.R, kind: s.kind, front: { x: Math.round(f.x), y: Math.round(f.y) } };
  });
  const footprint = unionOutline(rects.map((r) => [r[0] - minX, r[1] - minX, r[2] - minY, r[3] - minY]));
  // a U's well: inside the footprint (the floor around it, the light, the shading treat the stair as one
  // block), its bottom closed by render/scene.ts (Tai 2026-12-11: the bare ground showed between the flights;
  // tiled as open floor, a 20 cm slot lit as if open glowed and flickered)
  const well = extra.map(turnRect).map((r): Rect => [r[0] - minX, r[1] - minX, r[2] - minY, r[3] - minY]);
  return {
    sol,
    steps,
    footprint,
    well,
    w: maxX - minX,
    d: maxY - minY,
    rail: rail.map(([x, y, foot, top, bottom]) => ({ ...at({ x, y }), foot, top, bottom })),
    boardMm: LAMINATE,
    nosingMm: NOSING,
  };
}

const plans = new Map<string, StairPlan>();
/** A stair obstacle's plan (worked out once per spec), or null for anything else (an old box stair too). */
export function stairOf(o: { kind: string; stair?: StairSpec; rail?: PlacedStair }): StairPlan | null {
  if (o.kind !== 'stair') return null;
  // one with a Pisa rail (rail/stairBody.ts): its steps follow the rail
  const byRail = validPlacedStair(o.rail);
  if (!byRail && !validStair(o.stair)) return null;
  const key = JSON.stringify(byRail ? [o.rail!.shape, o.rail!.lengths, o.rail!.look.handrail, o.rail!.look.spec, o.rail!.look.pillarSize, o.rail!.widthMm, o.rail!.turn, o.rail!.rot] : o.stair);
  let p = plans.get(key);
  if (!p) {
    if (plans.size > 64) plans.clear();
    p = byRail ? railStairPlan(o.rail!) : stairPlan(o.stair!);
    plans.set(key, p);
  }
  return p;
}

/** The finished top of the step under a point of the plan (the stair's own frame), or null off the stair. */
export function stepTopAt(p: StairPlan, x: number, y: number): number | null {
  const s = p.steps.find((q) => x > q.x0 && x < q.x1 && y > q.y0 && y < q.y1 && (!q.poly || pointInPolygon({ x, y }, q.poly)));
  return s ? s.top : null;
}

/** A spec read back from a save: kept only if every field is one this build knows. */
export function validStair(s: unknown): s is StairSpec {
  const v = s as StairSpec;
  const num = (n: unknown) => typeof n === 'number' && Number.isFinite(n);
  return (
    !!v && STAIR_SHAPES.includes(v.shape) && (v.turn === 'RIGHT' || v.turn === 'LEFT') && [0, 1, 2, 3].includes(v.rot) &&
    num(v.widthMm) && num(v.heightMm) && num(v.gapMm) && v.heightMm >= 300 && v.heightMm <= 6000 && v.widthMm >= 500 && v.widthMm <= 3000 && v.gapMm >= 0 && v.gapMm <= 2000 &&
    (v.standard === 'TH' || v.standard === 'IBC') && typeof v.rail === 'boolean'
  );
}
