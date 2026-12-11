import { describe, expect, it } from 'vitest';
import { polygonArea } from './geometry';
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

  it('TH with the Pisa rail: the rail stays at 32.71°, the going stretches to it (Tai 2026-12-11)', () => {
    const s = solveStair(spec({ shape: 'U' }));
    expect(s.n).toBe(16);
    // the locked U rail's first flight (flight.json) rises 7 risers from the first tread to the landing;
    // its run sets the going: its posts on the first tread's middle and 70 mm onto the landing
    const o = (7 * 0.17 - 0.075) / 0.5403871835869386;
    expect(s.G).toBeCloseTo(((0.8414164794053991 * o + 0.336) * 1000 - 70) / 6.5, 1);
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

  it('a U is one rectangle, its well with it (its bottom closed by the scene)', () => {
    const p = stairPlan(spec({ shape: 'U' }));
    const G = p.sol.G;
    expect(p.w).toBeCloseTo(2200, 6);
    expect(p.d).toBeCloseTo(7 * G + 1000, 6);
    expect(p.footprint).toHaveLength(4);
    expect(polygonArea(p.footprint)).toBeCloseTo(p.w * p.d, 0);
    expect(p.well).toHaveLength(1);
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
