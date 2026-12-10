import { describe, expect, it } from 'vitest';
import { gradeStill, STILL_GRADE } from './stillGrade';

const fill = (w: number, h: number, rgb: [number, number, number]) => {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let k = 0; k < px.length; k += 4) px.set([...rgb, 255], k);
  return px;
};
const at = (px: Uint8ClampedArray, w: number, x: number, y: number) => Array.from(px.slice((y * w + x) * 4, (y * w + x) * 4 + 4));

describe('gradeStill', () => {
  it('leaves the middle of a mid grey picture as it was, and the alpha alone', () => {
    const px = fill(41, 31, [128, 128, 128]);
    gradeStill(px, 41, 31);
    const mid = at(px, 41, 20, 15);
    for (const c of mid.slice(0, 3)) expect(Math.abs(c - 128)).toBeLessThanOrEqual(1);
    expect(mid[3]).toBe(255);
  });

  it('darkens the corners by the vignette, smoothly from the middle out', () => {
    const w = 81, h = 61;
    const px = fill(w, h, [128, 128, 128]);
    gradeStill(px, w, h);
    const corner = at(px, w, 0, 0)[0];
    expect(corner).toBeCloseTo(128 * (1 - STILL_GRADE.vignette), -0.5);
    // from the middle to the corner it only ever gets darker
    let last = 255;
    for (let i = 0; i <= 40; i++) {
      const v = at(px, w, 40 - i, Math.round(30 - (i * 30) / 40))[0];
      expect(v).toBeLessThanOrEqual(last + 1);
      last = v;
    }
  });

  it('keeps greys grey and pulls colours a little further from their grey', () => {
    const grey = fill(3, 3, [90, 90, 90]);
    gradeStill(grey, 3, 3, { ...STILL_GRADE, vignette: 0 });
    const [r, g, b] = at(grey, 3, 1, 1);
    expect(r).toBe(g);
    expect(g).toBe(b);
    const warm = fill(3, 3, [200, 150, 100]);
    gradeStill(warm, 3, 3, { ...STILL_GRADE, contrast: 0, vignette: 0 });
    const [wr, , wb] = at(warm, 3, 1, 1);
    expect(wr - wb).toBeGreaterThan(100);
  });

  it('deepens darks and lifts lights (the S-curve)', () => {
    const dark = fill(3, 3, [50, 50, 50]), light = fill(3, 3, [205, 205, 205]);
    gradeStill(dark, 3, 3, { ...STILL_GRADE, vignette: 0 });
    gradeStill(light, 3, 3, { ...STILL_GRADE, vignette: 0 });
    expect(at(dark, 3, 1, 1)[0]).toBeLessThan(50);
    expect(at(light, 3, 1, 1)[0]).toBeGreaterThan(205);
  });
});
