import { describe, expect, test } from 'vitest';
import { polygonArea, signedArea } from './geometry';
import { templateParts, unionParts } from './region';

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
