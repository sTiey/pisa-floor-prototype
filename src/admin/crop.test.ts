import { describe, expect, test } from 'vitest';
import { clampCrop, fitCrop, outputSize } from './crop';

describe('cropping a face photo to the tile', () => {
  test('a 60x60 tile from a 4032x3024 phone photo: the largest square in the middle', () => {
    expect(fitCrop(4032, 3024, { lengthMm: 600, widthMm: 600 })).toEqual({ x: 504, y: 0, w: 3024, h: 3024 });
  });

  test('a 120x20 plank: six times as long as high, lying along the photo', () => {
    const r = fitCrop(4032, 3024, { lengthMm: 1200, widthMm: 200 });
    expect(r.w / r.h).toBeCloseTo(6, 6);
    expect(r.w).toBe(4032);
  });

  test('a crop pushed off the photo is pulled back in, the same shape', () => {
    const r = clampCrop({ x: -50, y: 10, w: 1000, h: 500 }, 4032, 3024);
    expect(r).toEqual({ x: 0, y: 10, w: 1000, h: 500 });
    const big = clampCrop({ x: 100, y: 0, w: 5000, h: 2500 }, 4032, 3024);
    expect(big.w / big.h).toBeCloseTo(2, 6);
    expect(big.x + big.w).toBeLessThanOrEqual(4032);
  });

  test('saved at most 2048 on its long side, never blown up', () => {
    expect(outputSize({ x: 0, y: 0, w: 3024, h: 3024 })).toEqual({ w: 2048, h: 2048 });
    expect(outputSize({ x: 0, y: 0, w: 4032, h: 672 })).toEqual({ w: 2048, h: 341 });
    expect(outputSize({ x: 0, y: 0, w: 900, h: 600 })).toEqual({ w: 900, h: 600 });
  });
});
