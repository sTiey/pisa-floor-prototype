import { describe, expect, it } from 'vitest';
import { GAP, KNOB_L, layoutGrip, OFF_WALL_SIDE, planeMatrix, REACH_BIG, REACH_SMALL, SIDE_CLEAR } from './gripLayout';

const sizes = [{ w: 100, h: 44 }, { w: 84, h: 44 }, { w: 108, h: 44 }];

describe('layoutGrip', () => {
  it('puts every tool the same gap from the arrowhead pointing at it, on the arrow’s lines', () => {
    const g = layoutGrip({ q: { x: 0, y: 1 }, e: { x: -1, y: 0 }, sides: 2, tip: true, sizes });
    const [a, b, t] = g.tools;
    expect(g.knob.x - REACH_SMALL - (a.x + 50)).toBe(GAP);
    expect(b.x - 42 - (g.knob.x + REACH_SMALL)).toBe(GAP);
    expect(t.y - 22 - (g.knob.y + REACH_BIG)).toBe(GAP);
    expect([a.y, b.y, t.x]).toEqual([g.knob.y, g.knob.y, g.knob.x]);
  });

  it('lies the other way for an edge going out sideways', () => {
    const g = layoutGrip({ q: { x: -1, y: 0 }, e: { x: 0, y: -1 }, sides: 2, tip: true, sizes });
    const t = g.tools[2];
    expect(g.knob.x).toBeLessThan(0);
    expect(t.y).toBe(g.knob.y);
    expect(g.knob.x - REACH_BIG - (t.x + 54)).toBe(GAP);
  });

  it('brings a side edge’s arrow in close, its tools above and below clear of the line (Tai 2026-12-12)', () => {
    const g = layoutGrip({ q: { x: -1, y: 0 }, e: { x: 0, y: -1 }, sides: 2, tip: false, sizes });
    const [a, b] = g.tools;
    expect(g.knob.x).toBe(-(OFF_WALL_SIDE + KNOB_L / 2));
    // the tools' inner sides just off the edge's line, not over the room
    expect(a.x + 50).toBe(-SIDE_CLEAR);
    expect(b.x + 42).toBeLessThanOrEqual(-SIDE_CLEAR);
    expect(g.knob.y - REACH_SMALL - (a.y + 22)).toBe(GAP);
  });
});

describe('planeMatrix', () => {
  // a homography that sends a patch point to the screen: the matrix must send it to the same place
  const apply = (css: string, x: number, y: number) => {
    const m = css.slice(9, -1).split(',').map(Number);
    const w = m[3] * x + m[7] * y + m[15];
    return { x: (m[0] * x + m[4] * y + m[12]) / w, y: (m[1] * x + m[5] * y + m[13]) / w };
  };
  it('lays the patch where its corners land, in perspective', () => {
    const at = (x: number, y: number) => {
      const w = 1 + 0.002 * y; // further up the floor, smaller
      return { x: 120 + (x * 0.9 + y * 0.1) / w, y: 300 + (y * 0.5) / w };
    };
    const css = planeMatrix(at)!;
    for (const [x, y] of [[0, 0], [200, 0], [37, 151], [-40, 80]]) {
      const want = at(x, y), got = apply(css, x, y);
      expect(got.x).toBeCloseTo(want.x, 3);
      expect(got.y).toBeCloseTo(want.y, 3);
    }
  });
});

