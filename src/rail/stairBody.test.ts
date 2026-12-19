import { describe, expect, test } from 'vitest';
import { buildSet } from '../vendor/railSystem/stair.mjs';
import { pointInPolygon, polygonArea } from '../engine/geometry';
import type { Polygon } from '../engine/types';
import { HANDRAILS, runsOf, STAIR_RAILS, STANDARD_LOOK, startLengths, type PlacedStair, type StairRailShape } from './design';
import { OPEN_WELL_MM, postsOf, railStairPlan } from './stairBody';

const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const stair = (shape: StairRailShape, over: Partial<PlacedStair> = {}): PlacedStair => ({ shape, lengths: startLengths(shape), look: STANDARD_LOOK, widthMm: 1000, turn: 'RIGHT', rot: 0, ...over });
const rails = Object.entries(HANDRAILS).flatMap(([handrail, s]) => s.map((spec) => ({ handrail, spec })));
const polyOf = (s: { x0: number; x1: number; y0: number; y1: number; poly?: Polygon }): Polygon => s.poly ?? [{ x: s.x0, y: s.y0 }, { x: s.x1, y: s.y0 }, { x: s.x1, y: s.y1 }, { x: s.x0, y: s.y1 }];
const quiet = <T,>(f: () => T): T => { const l = console.log; console.log = () => {}; try { return f(); } finally { console.log = l; } };

describe('the posts', () => {
  test("the table gives where Tai's calculator stands them, to a millimetre, at any length", () => {
    const r = rng(5);
    for (let i = 0; i < 120; i++) {
      const shape = STAIR_RAILS[i % 5], look = { ...STANDARD_LOOK, ...rails[Math.floor(r() * rails.length)], pillarSize: r() < 0.5 ? ('2' as const) : ('3' as const) };
      const lengths = Array.from({ length: runsOf(shape) }, () => Math.round(10 + r() * 590));
      const parts = quiet(() => buildSet({ name: 't', handrail: look.handrail, spec: look.spec, pillar: look.pillarSize, shape, segments: lengths.map((l) => l / 100), slope: 32.71, patterns: [{ id: 'KN-003RD' }] }));
      const at = parts.flatMap((s) => s.parts).filter((p) => /^post_/.test(p.pieceId)).map((p) => p.pos);
      postsOf(shape, look, lengths).forEach((q, k) => [q.u, q.z, q.v].forEach((v, a) => expect(Math.abs(v - 1000 * (at[k][a] - at[0][a]))).toBeLessThan(1)));
    }
  });
});

describe('the steps under the rail, five shapes at any size', () => {
  const r = rng(11);
  const cases = Array.from({ length: 400 }, (_, i) => {
    const shape = STAIR_RAILS[i % 5];
    const short = r() < 0.15;
    return stair(shape, {
      lengths: i < 5 ? startLengths(shape) : Array.from({ length: runsOf(shape) }, (_, k) => Math.round(k === 1 && shape !== 'L_STAIR' ? (short ? 10 + r() * 20 : 14 + r() * 300) : 60 + r() * 500)),
      look: { ...STANDARD_LOOK, ...rails[Math.floor(r() * rails.length)], pillarSize: r() < 0.5 ? '2' : '3' },
      widthMm: 800 + Math.round(r() * 1200), turn: r() < 0.5 ? 'LEFT' : 'RIGHT', rot: Math.floor(r() * 4) as 0 | 1 | 2 | 3,
    });
  });
  const say = (p: PlacedStair) => JSON.stringify({ ...p, look: `${p.look.handrail}|${p.look.spec}|${p.look.pillarSize}` });

  test('every main post stands on a step, its foot within 3 cm of the step', () => {
    for (const p of cases) {
      const s = railStairPlan(p);
      for (const n of s.rail) {
        const on = s.steps.filter((q) => pointInPolygon({ x: n.x, y: n.y }, polyOf(q)));
        expect(on, say(p)).toHaveLength(1);
        expect(Math.abs(on[0].top - n.foot), say(p)).toBeLessThan(30);
      }
    }
  });
  test('each step up is a riser: never over 20 cm, the same within a flight; the last is the floor above', () => {
    for (const p of cases) {
      const s = railStairPlan(p);
      let z = 0;
      for (const q of s.steps) {
        expect(q.top - z, say(p)).toBeGreaterThan(q.kind === 'landing' && z > 0 ? -1 : 20);
        expect(q.top - z, say(p)).toBeLessThanOrEqual(200.5);
        z = q.top;
      }
      expect(z).toBeCloseTo(s.heightMm, 6);
    }
  });
  test('the steps lie side by side: none over another, and with the closed wells they are the footprint', () => {
    for (const p of cases) {
      const s = railStairPlan(p);
      const sum = s.steps.reduce((t, q) => t + polygonArea(polyOf(q)), 0) + s.well.reduce((t, [x0, x1, y0, y1]) => t + (x1 - x0) * (y1 - y0), 0);
      expect(Math.abs(sum - polygonArea(s.footprint)) / sum, say(p)).toBeLessThan(0.002);
      const xs = s.footprint.map((q) => q.x), ys = s.footprint.map((q) => q.y);
      for (const [v, want] of [[Math.min(...xs), 0], [Math.min(...ys), 0], [Math.max(...xs), s.w], [Math.max(...ys), s.d]]) expect(v).toBeCloseTo(want, 3);
    }
  });
  test('a wide middle is floor of the room, a narrow one closed, one too short for a well none', () => {
    const wells = (cm: number) => railStairPlan(stair('U_STAIR', { lengths: [250, cm, 250] })).well.length;
    expect([10, 34, OPEN_WELL_MM / 10 + 40].map(wells)).toEqual([0, 1, 0]);
  });
  test("U with a split landing: the two halves as far apart as the rail's posts", () => {
    const s = railStairPlan(stair('U_STEP')), l = s.steps.filter((q) => q.kind === 'landing');
    expect(l).toHaveLength(2);
    expect(l[1].top - l[0].top).toBeCloseTo(s.rail[2].foot - s.rail[1].foot, 6);
  });
});
