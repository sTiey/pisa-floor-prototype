import { describe, expect, test } from 'vitest';
import { clipByConvex, lShapeRoom, polygonArea, rectRoom } from './geometry';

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
