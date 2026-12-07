import { describe, expect, it } from 'vitest';
import { surfaceUV } from './surfaceUV';

const plank = { lengthMm: 1200, widthMm: 200 };
const SIZE = 1500; // one image covers 1.5 m of real floor

describe('surfaceUV (where a point of a tile reads the material image)', () => {
  it('runs the grain along the tile: moving along its length changes u only', () => {
    const a = surfaceUV({ x: -300, y: 0 }, plank, SIZE, 5);
    const b = surfaceUV({ x: 300, y: 0 }, plank, SIZE, 5);
    expect(b[1]).toBeCloseTo(a[1], 9);
    expect(Math.abs(b[0] - a[0])).toBeCloseTo(600 / SIZE, 9);
  });

  it('keeps the real size: across the width spans 200/1500 of the image', () => {
    const a = surfaceUV({ x: 0, y: -100 }, plank, SIZE, 5);
    const b = surfaceUV({ x: 0, y: 100 }, plank, SIZE, 5);
    expect(Math.abs(b[1] - a[1])).toBeCloseTo(200 / SIZE, 9);
    expect(b[0]).toBeCloseTo(a[0], 9);
  });

  it('gives each tile its own part of the image', () => {
    const seen = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((k) => surfaceUV({ x: 0, y: 0 }, plank, SIZE, k).map((v) => v.toFixed(3)).join()));
    expect(seen.size).toBe(8);
  });

  it('is the same for the same tile every time (the floor does not flicker on redraw)', () => {
    expect(surfaceUV({ x: 10, y: 20 }, plank, SIZE, 42)).toEqual(surfaceUV({ x: 10, y: 20 }, plank, SIZE, 42));
  });
});
