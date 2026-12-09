import { describe, expect, it } from 'vitest';
import { polygonArea } from './geometry';
import { flatSlots, layRail, midCount, panels, slopeSlots } from './rail';
import { defaultStair, solveStair, stairPlan, stepTopAt, unionOutline, validStair, type StairSpec } from './stair';

const spec = (s: Partial<StairSpec>): StairSpec => ({ ...defaultStair(), ...s });

describe('stair (ported from stair_project spec.solve / plan.layout)', () => {
  it('IBC L 2.72 m without the rail: 16 risers of 170, treads of 280, 7 + 7 (stair_project examples/stair_L.json)', () => {
    const s = solveStair(spec({ shape: 'L', standard: 'IBC', rail: false }));
    expect(s.n).toBe(16);
    expect(s.R).toBeCloseTo(170, 6);
    expect(s.G).toBeCloseTo(280, 6);
    expect(s.ks).toEqual([7, 7]);
    expect(s.ok).toBe(true);
  });

  it('TH with the Pisa rail: the pitch locked to 32.71°', () => {
    const s = solveStair(spec({ shape: 'U' }));
    expect(s.n).toBe(16);
    expect(s.angleDeg).toBeCloseTo(32.71, 2);
    expect(s.G).toBeCloseTo(170 / Math.tan((32.71 * Math.PI) / 180), 6);
    expect(s.ok).toBe(true);
  });

  it('IBC cannot reach 32.71° (tread >= 280): the nearest pitch, still within the standard', () => {
    const s = solveStair(spec({ standard: 'IBC' }));
    expect(s.G).toBeGreaterThanOrEqual(280 - 1e-6);
    expect(s.R).toBeLessThanOrEqual(178 + 1e-6);
    expect(s.angleDeg).toBeLessThan(32.71);
  });

  it('an L takes its flights and middle landing, not the top landing (the floor above)', () => {
    const p = stairPlan(spec({ shape: 'L', standard: 'IBC', rail: false }));
    expect(p.w).toBeCloseTo(2960, 6);
    expect(p.d).toBeCloseTo(2960, 6);
    expect(p.steps).toHaveLength(15); // 7 treads, the landing, 7 treads
    expect(polygonArea(p.footprint)).toBeCloseTo(1000 * 1960 + 1000 * 1000 + 1960 * 1000, 0);
    expect(p.steps.at(-1)!.top).toBeCloseTo(15 * 170, 6);
  });

  it('a U is one rectangle, its well with it', () => {
    const p = stairPlan(spec({ shape: 'U' }));
    const G = p.sol.G;
    expect(p.w).toBeCloseTo(2200, 6);
    expect(p.d).toBeCloseTo(7 * G + 1000, 6);
    expect(p.footprint).toHaveLength(4);
    expect(polygonArea(p.footprint)).toBeCloseTo(p.w * p.d, 0);
  });

  it('turned a quarter, the box turns; mirrored, the rail changes side', () => {
    const a = stairPlan(spec({ shape: 'L' })), b = stairPlan(spec({ shape: 'L', rot: 1 }));
    expect(b.w).toBeCloseTo(a.d, 6);
    expect(b.d).toBeCloseTo(a.w, 6);
    const r = stairPlan(spec({ shape: 'STRAIGHT' })), l = stairPlan(spec({ shape: 'STRAIGHT', turn: 'LEFT' }));
    expect(r.rail[0].x).toBeCloseTo(70, 6);
    expect(l.rail[0].x).toBeCloseTo(l.w - 70, 6);
  });

  it('the inner rail: a post on the first and last tread, one at each landing corner; posts stand on a step', () => {
    for (const [shape, posts] of [['STRAIGHT', 2], ['L', 3], ['U', 4]] as const) {
      const p = stairPlan(spec({ shape }));
      expect(p.rail).toHaveLength(posts);
      for (const n of p.rail) expect(stepTopAt(p, n.x, n.y)).toBeCloseTo(n.foot, 6);
      // never below 0.9 m over the step the post stands on
      for (const n of p.rail) expect(n.top - n.foot).toBeGreaterThanOrEqual(900 - 1e-6);
    }
    expect(stairPlan(spec({ shape: 'U', gapMm: 50 })).rail).toHaveLength(0);
    expect(stairPlan(spec({ rail: false })).rail).toHaveLength(0);
  });

  it('a save with a field this build does not know is not a stair', () => {
    expect(validStair(defaultStair())).toBe(true);
    expect(validStair({ ...defaultStair(), shape: 'THREE' })).toBe(false);
    expect(validStair({ ...defaultStair(), rot: 5 })).toBe(false);
    expect(validStair(null)).toBe(false);
  });

  it('unionOutline: rectangles sharing edges come out as one counter-clockwise ring', () => {
    const ring = unionOutline([
      [0, 2, 0, 1],
      [0, 1, 1, 2],
    ]);
    expect(ring).toHaveLength(6);
    expect(polygonArea(ring)).toBeCloseTo(3, 9);
  });
});

describe('Pisa rail spacing (pisa_layout e0 / v2 / In / en)', () => {
  it('slots and mid posts as the Pisa viewer counts them', () => {
    expect(flatSlots(18)).toBe(1);
    expect(flatSlots(272)).toBe(22);
    expect(slopeSlots(200)).toBe(14);
    expect(midCount(2.72, false)).toBe(2);
    expect(midCount(1.22, false)).toBe(0);
    expect(midCount(3, true)).toBe(1);
    expect(midCount(9, false)).toBe(4);
    expect(panels(22, 2)).toEqual([7, 6, 7]);
  });

  it('a 3 m balcony front: 22 slots, 2 mid posts, 20 pickets 122 mm apart, centred', () => {
    const at = (x: number) => ({ x, y: 0, foot: 0, top: 900, bottom: 110 });
    const r = layRail([at(70), at(2930)]);
    expect(r.spans[0].cm).toBe(272);
    expect(r.mids).toHaveLength(2);
    expect(r.pickets).toHaveLength(20);
    const xs = [...r.pickets.map((p) => p.x), ...r.mids.map((m) => m.x)].sort((a, b) => a - b);
    xs.slice(1).forEach((x, i) => expect(x - xs[i]).toBeCloseTo(122, 6));
    expect((xs[0] + xs.at(-1)!) / 2).toBeCloseTo(1500, 6);
  });
});
