import { describe, expect, test } from 'vitest';
import { polygonArea, signedArea } from './geometry';
import { buildRegion, oppositeMismatchMm, polygonFromWalls, quadFromSides, splitPinches, templateParts, unionParts, wallsOf } from './region';
import { rectRoom, lShapeRoom } from './geometry';

const outerOf = (r: ReturnType<typeof unionParts>) => {
  if ('error' in r) throw new Error(r.error);
  return r.outer;
};

describe('region: rooms from rectangle parts', () => {
  test('rect 4000x3000 area = 12e6', () => {
    expect(polygonArea(outerOf(unionParts(templateParts('rect', { w: 4000, d: 3000, a: 0, b: 0 }))))).toBeCloseTo(12e6, 3);
  });

  test('L 5000x4000 a2000 b1500 area = 17e6', () => {
    expect(polygonArea(outerOf(unionParts(templateParts('L', { w: 5000, d: 4000, a: 2000, b: 1500 }))))).toBeCloseTo(17e6, 3);
  });

  test('U 6000x4000 a2000 b1500 has 8 corners and the notch removed', () => {
    const o = outerOf(unionParts(templateParts('U', { w: 6000, d: 4000, a: 2000, b: 1500 })));
    expect(polygonArea(o)).toBeCloseTo(24e6 - 3e6, 3);
    expect(o.length).toBe(8);
  });

  test('T 6000x5000 a2000 b1500 = top bar + stem', () => {
    const o = outerOf(unionParts(templateParts('T', { w: 6000, d: 5000, a: 2000, b: 1500 })));
    expect(polygonArea(o)).toBeCloseTo(6000 * 1500 + 2000 * 3500, 3);
  });

  test('added part sharing a wall unions to one polygon', () => {
    const parts = [...templateParts('rect', { w: 4000, d: 3000, a: 0, b: 0 }), { x: 4000, y: 1000, w: 1500, d: 1000 }];
    const o = outerOf(unionParts(parts));
    expect(polygonArea(o)).toBeCloseTo(13.5e6, 3);
    expect(o.length).toBe(8);
  });

  test('disjoint parts return error disjoint', () => {
    const r = unionParts([{ x: 0, y: 0, w: 1000, d: 1000 }, { x: 3000, y: 0, w: 1000, d: 1000 }]);
    expect(r).toEqual({ error: 'disjoint' });
  });

  test('no parts return error empty', () => {
    expect(unionParts([])).toEqual({ error: 'empty' });
  });

  test('outer is counter-clockwise', () => {
    expect(signedArea(outerOf(unionParts(templateParts('L', { w: 5000, d: 4000, a: 2000, b: 1500 }))))).toBeGreaterThan(0);
  });

  test('an L cut-out wider than the room is clamped, never NaN', () => {
    const a = polygonArea(outerOf(unionParts(templateParts('L', { w: 3000, d: 3000, a: 3500, b: 500 }))));
    expect(Number.isFinite(a)).toBe(true);
    expect(a).toBeCloseTo(3000 * 3000 - 2700 * 500, 3);
  });
});

describe('region: walls, angles and diagonal', () => {
  test('walls of a 4000x3000 room are four 90 degree turns', () => {
    const w = wallsOf(rectRoom(4000, 3000));
    expect(w.map((x) => Math.round(x.lengthMm))).toEqual([4000, 3000, 4000, 3000]);
    expect(w.map((x) => Math.round(x.turnDeg))).toEqual([90, 90, 90, 90]);
  });

  test('walking the walls of an L rebuilds the same room', () => {
    const L = lShapeRoom(5000, 4000, 2000, 1500);
    const r = polygonFromWalls(wallsOf(L));
    expect(polygonArea(r.poly)).toBeCloseTo(polygonArea(L), 3);
    expect(r.gapMm).toBeLessThan(0.01);
  });

  test('a last wall measured 20 mm short leaves a 20 mm gap', () => {
    const w = wallsOf(rectRoom(4000, 3000));
    w[3] = { ...w[3], lengthMm: 2980 };
    expect(polygonFromWalls(w).gapMm).toBeCloseTo(20, 6);
  });

  test('four sides plus one diagonal rebuild an out-of-square room', () => {
    const real = [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4030, y: 3000 }, { x: 0, y: 3000 }];
    const side = (i: number) => Math.hypot(real[(i + 1) % 4].x - real[i].x, real[(i + 1) % 4].y - real[i].y);
    const q = quadFromSides([side(0), side(1), side(2), side(3)], Math.hypot(4030, 3000));
    if ('error' in q) throw new Error(q.error);
    q.forEach((p, i) => {
      expect(p.x).toBeCloseTo(real[i].x, 0);
      expect(p.y).toBeCloseTo(real[i].y, 0);
      expect(Math.hypot(p.x - real[i].x, p.y - real[i].y)).toBeLessThan(0.5);
    });
  });

  test('an impossible diagonal is reported, not drawn', () => {
    expect(quadFromSides([1000, 1000, 1000, 1000], 2500)).toEqual({ error: 'impossible' });
  });

  test('opposite walls that differ show the mismatch', () => {
    const real = [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4030, y: 3000 }, { x: 0, y: 3000 }];
    expect(oppositeMismatchMm(real)).toBeCloseTo(30, 6);
    expect(oppositeMismatchMm(lShapeRoom(5000, 4000, 2000, 1500))).toBe(0);
  });
});

describe('region: obstacles, doors and skirting', () => {
  const room = rectRoom(4000, 3000);
  const col = (x: number, y: number, w = 400, d = 400, kind: 'column' | 'column-round' | 'cabinet' = 'column', tiledUnder = false) =>
    ({ id: `${kind}${x}${y}`, kind, x, y, w, d, tiledUnder });

  test('a 400x400 column inside the room is cut out', () => {
    const r = buildRegion(room, [col(1800, 1300)], []);
    expect(r.areaMm2).toBeCloseTo(12e6 - 160000, 0);
    expect(r.holes.length).toBe(1);
  });

  test('a round column takes out about pi r squared', () => {
    const r = buildRegion(room, [col(1800, 1300, 400, 400, 'column-round')], []);
    expect(Math.abs(12e6 - r.areaMm2 - Math.PI * 200 * 200) / (Math.PI * 200 * 200)).toBeLessThan(0.005);
  });

  test('a cabinet marked tiled-under takes nothing out', () => {
    expect(buildRegion(room, [col(1000, 2400, 2000, 600, 'cabinet', true)], []).areaMm2).toBeCloseTo(12e6, 0);
  });

  test('an 800 door adds its tongue and shortens the skirting', () => {
    const r = buildRegion(room, [], [{ id: 'd', edge: 0, offsetMm: 500, widthMm: 800, otherFloor: false }]);
    expect(r.areaMm2).toBeCloseTo(12e6 + 800 * 50, 0);
    expect(r.skirtingMm).toBeCloseTo(14000 - 800, 6);
    expect(r.transitions).toBe(0);
    expect(buildRegion(room, [], [{ id: 'd', edge: 0, offsetMm: 500, widthMm: 800, otherFloor: true }]).transitions).toBe(1);
  });

  test('a cabinet against the back wall shortens the skirting by its length', () => {
    const r = buildRegion(room, [col(1000, 2400, 2000, 600, 'cabinet')], []);
    expect(r.skirtingMm).toBeCloseTo(14000 - 2000, 6);
    expect(r.areaMm2).toBeCloseTo(12e6 - 1.2e6, 0);
  });

  test('a column half outside the room only takes out the inside half', () => {
    expect(buildRegion(room, [col(3800, 1300)], []).areaMm2).toBeCloseTo(12e6 - 200 * 400, 0);
  });

  test('two overlapping columns are not taken out twice', () => {
    expect(buildRegion(room, [col(1000, 1000), col(1200, 1000)], []).areaMm2).toBeCloseTo(12e6 - 600 * 400, 0);
  });

  test('a door wider than its wall or past its end is clamped onto the wall', () => {
    const wide = buildRegion(room, [], [{ id: 'd', edge: 1, offsetMm: 0, widthMm: 9000, otherFloor: false }]);
    expect(wide.skirtingMm).toBeCloseTo(14000 - 3000, 6);
    const past = buildRegion(room, [], [{ id: 'd', edge: 0, offsetMm: 3900, widthMm: 800, otherFloor: false }]);
    expect(past.areaMm2).toBeCloseTo(12e6 + 800 * 50, 0);
  });
});

test('a unioned outline starts at the front-left corner, so wall 1 is the front wall', () => {
  const r = unionParts(templateParts('L', { w: 5000, d: 4000, a: 2000, b: 1500 }));
  if ('error' in r) throw new Error();
  expect(r.outer[0]).toEqual({ x: 0, y: 0 });
  expect(r.outer[1]).toEqual({ x: 5000, y: 0 });
});

describe('region: a gap touching the outline at one corner (random room 1796, 2026-12-07)', () => {
  // clipper gave one loop passing (7400, 2100) twice: the outline with the gap folded in
  const pinched = [[0, 0], [8300, 0], [8300, 300], [9300, 300], [9300, 2100], [9500, 2100], [9500, 3900], [7400, 3900], [7400, 2100], [7900, 2100], [7900, 300], [7400, 300], [7400, 2100], [0, 2100]].map(([x, y]) => ({ x, y }));

  test('splitPinches cuts it into the outline and the clockwise gap', () => {
    const loops = splitPinches(pinched);
    expect(loops).toHaveLength(2);
    const [pos, neg] = [loops.filter((l) => signedArea(l) > 0), loops.filter((l) => signedArea(l) < 0)];
    expect(pos).toHaveLength(1);
    expect(neg).toHaveLength(1);
    expect(polygonArea(neg[0])).toBeCloseTo(500 * 1800, 3);
  });

  test('unionParts gives a clean outline and the gap as a void', () => {
    const parts = [{ x: 0, y: 0, w: 8300, d: 300 }, { x: 0, y: 300, w: 7400, d: 1800 }, { x: 7900, y: 300, w: 1400, d: 1900 }, { x: 7400, y: 2100, w: 2100, d: 1800 }];
    const u = unionParts(parts);
    if ('error' in u) throw new Error(u.error);
    const seen = new Set(u.outer.map((q) => `${q.x},${q.y}`));
    expect(seen.size).toBe(u.outer.length);
    expect(u.voids).toHaveLength(1);
  });

  test('two parts meeting only at a corner are not one room', () => {
    expect(unionParts([{ x: 0, y: 0, w: 1000, d: 1000 }, { x: 1000, y: 1000, w: 1000, d: 1000 }])).toEqual({ error: 'disjoint' });
  });
});
