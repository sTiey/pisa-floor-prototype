import { describe, expect, test } from 'vitest';
import { lShapeRoom, polygonArea, rectRoom } from './geometry';
import { buildRegion } from './region';
import { allowedPatterns, layoutRoom, patternWarnings } from './layout';
import type { LayoutParams, PatternId, StartMode } from './types';

const sq600 = { lengthMm: 600, widthMm: 600 };
const plank1200 = { lengthMm: 1200, widthMm: 200 };

function params(over: Partial<LayoutParams>): LayoutParams {
  return { tile: sq600, jointMm: 0, pattern: 'straight', angleDeg: 0, start: 'corner', ...over };
}

const count = (l: ReturnType<typeof layoutRoom>) => ({
  full: l.pieces.filter((p) => p.kind === 'full').length,
  cut: l.pieces.filter((p) => p.kind === 'cut').length,
});

describe('layout: straight grid', () => {
  test('3.0 x 2.4 m with 60x60, no joint, from the corner = 20 full tiles', () => {
    expect(count(layoutRoom(rectRoom(3000, 2400), params({})))).toEqual({ full: 20, cut: 0 });
  });

  test('a 2 mm joint pushes the last column and row into cuts', () => {
    // pitch 602: 4 full columns + a 591 mm column, 3 full rows + a 593 mm row
    expect(count(layoutRoom(rectRoom(3000, 2400), params({ jointMm: 2 })))).toEqual({ full: 12, cut: 8 });
  });

  test('center start puts a joint line on the room center', () => {
    // 3.0 m wide: joints at 1500 +- 600k -> 4 full + two 300 mm cuts per row; 1.2 m deep: 2 full rows
    const l = layoutRoom(rectRoom(3000, 1200), params({ start: 'center' }));
    expect(count(l)).toEqual({ full: 8, cut: 4 });
    for (const p of l.pieces.filter((q) => q.kind === 'cut')) {
      expect(Math.min(p.needU, p.needV)).toBeCloseTo(300, 6);
    }
  });
});

describe('layout: offset rows', () => {
  test('half offset 120x20 plank in 2.4 x 0.6 m', () => {
    // rows 0 and 2: two full planks; row 1 shifted 600: one full + two 600 mm ends
    const l = layoutRoom(rectRoom(2400, 600), params({ tile: plank1200, pattern: 'offset-half' }));
    expect(count(l)).toEqual({ full: 5, cut: 2 });
    for (const p of l.pieces.filter((q) => q.kind === 'cut')) expect(p.needU).toBeCloseTo(600, 6);
  });

  test('random offset is repeatable for the same seed', () => {
    const a = layoutRoom(rectRoom(4000, 3000), params({ tile: plank1200, pattern: 'offset-random', seed: 7 }));
    const b = layoutRoom(rectRoom(4000, 3000), params({ tile: plank1200, pattern: 'offset-random', seed: 7 }));
    expect(a.pieces.map((p) => [p.cx, p.cy])).toEqual(b.pieces.map((p) => [p.cx, p.cy]));
  });

  test('random offset keeps end joints of neighbouring rows at least 200 mm apart', () => {
    const l = layoutRoom(rectRoom(6000, 4000), params({ tile: plank1200, pattern: 'offset-random', seed: 3 }));
    expect(l.rowShifts.length).toBeGreaterThan(10);
    for (let i = 1; i < l.rowShifts.length; i++) {
      const d = (((l.rowShifts[i] - l.rowShifts[i - 1]) % 1200) + 1200) % 1200;
      expect(d).toBeGreaterThanOrEqual(200 - 1e-6);
      expect(d).toBeLessThanOrEqual(1000 + 1e-6);
    }
  });
});

describe('layout: every pattern covers the room exactly when there is no joint', () => {
  const room = lShapeRoom(5200, 4100, 2300, 1700);
  const area = polygonArea(room);
  const cases: { pattern: PatternId; tile: { lengthMm: number; widthMm: number } }[] = [
    { pattern: 'straight', tile: sq600 },
    { pattern: 'offset-half', tile: { lengthMm: 600, widthMm: 300 } },
    { pattern: 'offset-third', tile: plank1200 },
    { pattern: 'offset-random', tile: plank1200 },
    { pattern: 'herringbone', tile: plank1200 },
    { pattern: 'herringbone', tile: { lengthMm: 600, widthMm: 300 } },
    { pattern: 'basketweave', tile: { lengthMm: 600, widthMm: 300 } },
  ];
  const angles = [0, 45, 90, 30];
  const starts: StartMode[] = ['corner', 'center'];
  for (const c of cases)
    for (const angleDeg of angles)
      for (const start of starts)
        test(`${c.pattern} ${c.tile.lengthMm}x${c.tile.widthMm} at ${angleDeg} deg from ${start}`, () => {
          const l = layoutRoom(room, params({ tile: c.tile, pattern: c.pattern, angleDeg, start, seed: 1 }));
          const sum = l.pieces.reduce((s, p) => s + p.areaMm2, 0);
          // cut tiles go through clipper's 0.01 mm grid (round-2 ruling: 5e-6 for clipped areas)
          expect(Math.abs(sum / area - 1)).toBeLessThan(5e-6);
          for (const p of l.pieces) expect(p.areaMm2).toBeLessThanOrEqual(c.tile.lengthMm * c.tile.widthMm * (1 + 5e-6));
        });
});

describe('layout: joints reduce covered area by the grout', () => {
  test('3 mm joint on 60x60 leaves about 1% grout', () => {
    const room = rectRoom(6020, 6020);
    const l = layoutRoom(room, params({ jointMm: 3 }));
    const covered = l.pieces.reduce((s, p) => s + p.areaMm2, 0) / polygonArea(room);
    // a 603 mm cell holds a 600 mm tile: (600/603)^2 = 0.990
    expect(covered).toBeCloseTo((600 / 603) ** 2, 2);
  });
});

describe('layout: herringbone', () => {
  test('planks lie at 0 or 90 degrees when the pattern is not rotated', () => {
    const l = layoutRoom(rectRoom(3000, 3000), params({ tile: plank1200, pattern: 'herringbone' }));
    const rots = new Set(l.pieces.map((p) => ((Math.round(p.rotDeg) % 180) + 180) % 180));
    expect([...rots].sort()).toEqual([0, 90]);
  });
});

describe('layout: auto start', () => {
  test('finds the zero-cut placement when the room is an exact multiple', () => {
    const l = layoutRoom(rectRoom(3000, 2400), params({ start: 'auto' }));
    expect(count(l)).toEqual({ full: 20, cut: 0 });
  });

  test('avoids slivers that the corner start leaves', () => {
    const room = rectRoom(3030, 2400);
    const corner = layoutRoom(room, params({}));
    expect(corner.pieces.some((p) => p.sliver)).toBe(true);
    const auto = layoutRoom(room, params({ start: 'auto' }));
    expect(auto.pieces.some((p) => p.sliver)).toBe(false);
  });
});

describe('allowed patterns and warnings', () => {
  test('square tiles cannot do herringbone, basketweave or random planks', () => {
    expect(allowedPatterns(sq600)).toEqual(['straight', 'offset-half', 'offset-third']);
  });

  test('a 20x120 plank allows herringbone and random offset', () => {
    const a = allowedPatterns(plank1200);
    expect(a).toContain('herringbone');
    expect(a).toContain('offset-random');
  });

  test('a 30x60 tile allows basketweave (two tiles make a square)', () => {
    expect(allowedPatterns({ lengthMm: 600, widthMm: 300 })).toContain('basketweave');
  });

  test('narrow planks do not: six 15 cm strips with 2 mm joints are 1 cm longer than the plank', () => {
    expect(allowedPatterns({ lengthMm: 900, widthMm: 150 })).not.toContain('basketweave');
    expect(allowedPatterns(plank1200)).not.toContain('basketweave');
  });

  test('half offset on long tiles warns (max 1/3 offset for sides over 457 mm)', () => {
    expect(patternWarnings(plank1200, 'offset-half')).toContain('offset-over-third');
    expect(patternWarnings(plank1200, 'offset-third')).toEqual([]);
    expect(patternWarnings({ lengthMm: 400, widthMm: 400 }, 'offset-half')).toEqual([]);
  });
});

describe('layout: floors with cut-outs', () => {
  const room = rectRoom(4000, 3000);
  const column = { id: 'c', kind: 'column' as const, x: 1800, y: 1300, w: 400, d: 400, tiledUnder: false };
  const region = buildRegion(room, [column], []);
  const cases: { pattern: PatternId; tile: { lengthMm: number; widthMm: number } }[] = [
    { pattern: 'straight', tile: sq600 },
    { pattern: 'offset-half', tile: { lengthMm: 600, widthMm: 300 } },
    { pattern: 'herringbone', tile: plank1200 },
    { pattern: 'basketweave', tile: { lengthMm: 600, widthMm: 300 } },
  ];
  for (const c of cases)
    for (const angleDeg of [0, 45])
      test(`${c.pattern} at ${angleDeg} deg covers the floor around a column exactly`, () => {
        const l = layoutRoom(region, params({ tile: c.tile, pattern: c.pattern, angleDeg, start: 'center', seed: 1 }));
        const sum = l.pieces.reduce((s, p) => s + p.areaMm2, 0);
        expect(sum / region.areaMm2).toBeCloseTo(1, 5); // clipper snaps to a 0.01 mm grid
      });

  test('a tile that contains a whole column gets a hole', () => {
    const r = buildRegion(rectRoom(1200, 1200), [{ ...column, x: 200, y: 200, w: 200, d: 200 }], []);
    const l = layoutRoom(r, params({}));
    const holed = l.pieces.filter((p) => p.holes?.length);
    expect(holed.length).toBe(1);
    expect(holed[0].kind).toBe('cut');
    expect(holed[0].rectCut).toBe(false);
  });

  test('an L room of about 40 m2 with two columns lays out in auto mode quickly', () => {
    const r = buildRegion(lShapeRoom(8000, 6000, 3000, 2500), [column, { ...column, id: 'c2', x: 4000, y: 1000 }], []);
    // best of 3: a busy machine (a render, a build) slows one run, slow code slows them all
    let best = Infinity;
    let l = layoutRoom(r, params({ tile: plank1200, pattern: 'offset-third', start: 'auto', jointMm: 2 }));
    for (let i = 0; i < 3; i++) {
      const t = performance.now();
      l = layoutRoom(r, params({ tile: plank1200, pattern: 'offset-third', start: 'auto', jointMm: 2 }));
      best = Math.min(best, performance.now() - t);
    }
    expect(best).toBeLessThan(120);
    expect(l.pieces.length).toBeGreaterThan(100);
  });
});

describe('layout: concave rooms', () => {
  test('a whole tile in a hooked room is just its four corners', () => {
    // the room crosses the lines of some tiles' edges four times, and clipping the room to such a tile
    // traced it with a zero-width spike that three.js drew as an extra triangle (plan fuzz seed 420)
    const hook = [
      { x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 4460 }, { x: 2270, y: 4460 }, { x: 2270, y: 1000 },
      { x: 1000, y: 1000 }, { x: 1000, y: 2090 }, { x: 2000, y: 2090 }, { x: 2000, y: 4000 }, { x: 0, y: 4000 },
    ];
    const l = layoutRoom(hook, params({ tile: { lengthMm: 400, widthMm: 400 }, jointMm: 2, pattern: 'offset-half', angleDeg: 45, start: 'center' }));
    const full = l.pieces.filter((p) => p.kind === 'full');
    expect(full.length).toBeGreaterThan(40);
    expect(full.filter((p) => p.poly.length !== 4).length).toBe(0);
  });
});
