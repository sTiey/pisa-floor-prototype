import { describe, expect, it } from 'vitest';
import { exposureFor, linearOf } from './exposure';

describe('exposureFor (meter the light on the product, like a photographer)', () => {
  it('a white marble gets less exposure, so its lit part keeps its veins (measured: 0.75 fixes the stain-like shadow)', () => {
    expect(exposureFor(linearOf(205))).toBeCloseTo(0.75, 1);
  });

  it('a dark walnut gets more, but never past 1.4', () => {
    expect(exposureFor(linearOf(52))).toBe(1.4);
  });

  it('lighter floors always get less or equal exposure', () => {
    const shades = [30, 60, 100, 140, 180, 220, 250].map((v) => exposureFor(linearOf(v)));
    for (let i = 1; i < shades.length; i++) expect(shades[i]).toBeLessThanOrEqual(shades[i - 1]);
  });

  it('never goes below 0.7 even for a pure white floor', () => {
    expect(exposureFor(1)).toBeGreaterThanOrEqual(0.7);
  });
});
