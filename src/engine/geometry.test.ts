import { describe, expect, test } from 'vitest';
import { clipByConvex, lShapeRoom, nestHoles, polygonArea, rectRoom } from './geometry';

describe('geometry', () => {
  test('area of a 3.0 x 2.4 m rectangle room', () => {
    expect(polygonArea(rectRoom(3000, 2400))).toBe(7_200_000);
  });

  test('L-shaped room area = full rect minus the cut-out corner', () => {
    // 5 x 4 m with a 2 x 1.5 m corner removed
    expect(polygonArea(lShapeRoom(5000, 4000, 2000, 1500))).toBe(20_000_000 - 3_000_000);
  });

  test('clip two overlapping squares', () => {
    const a = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
    const b = [{ x: 5, y: 5 }, { x: 15, y: 5 }, { x: 15, y: 15 }, { x: 5, y: 15 }];
    expect(polygonArea(clipByConvex(a, b))).toBeCloseTo(25, 9);
  });

  test('clip a concave L room by a convex tile', () => {
    // 20 x 20 with the top-right 10 x 10 removed
    const room = lShapeRoom(20, 20, 10, 10);
    const tile = [{ x: 5, y: 5 }, { x: 15, y: 5 }, { x: 15, y: 15 }, { x: 5, y: 15 }];
    expect(polygonArea(clipByConvex(room, tile))).toBeCloseTo(75, 9);
  });

  test('clip with no overlap is empty', () => {
    const a = rectRoom(10, 10);
    const b = [{ x: 20, y: 20 }, { x: 30, y: 20 }, { x: 30, y: 30 }, { x: 20, y: 30 }];
    expect(polygonArea(clipByConvex(a, b))).toBe(0);
  });
});

describe('nestHoles (each hole goes with the piece of floor around it)', () => {
  const sq = (x: number, y: number, s: number) => [{ x, y }, { x: x + s, y }, { x: x + s, y: y + s }, { x, y: y + s }];
  test('a hole inside the small part stays with the small part, not the biggest', () => {
    const big = sq(0, 0, 1000), small = sq(2000, 0, 400), hole = sq(2100, 100, 100);
    const parts = nestHoles([big, small], [hole]);
    expect(parts.map((p) => p.holes.length)).toEqual([0, 1]);
  });
  test('a hole touching the edge of its part at a corner still nests there', () => {
    const big = sq(0, 0, 1000), hole = sq(0, 0, 200);
    expect(nestHoles([big], [hole])[0].holes).toHaveLength(1);
  });
  test('parts too small to draw are dropped', () => {
    expect(nestHoles([[{ x: 0, y: 0 }, { x: 1, y: 0 }]], [])).toEqual([]);
  });
});
