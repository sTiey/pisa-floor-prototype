import { describe, expect, test } from 'vitest';
import { averageHex, photoFacePixels } from './textures';

const image = (w: number, h: number, px: (x: number, y: number) => [number, number, number]) => {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [r, g, b] = px(x, y);
      out.set([r, g, b, 255], (y * w + x) * 4);
    }
  return out;
};

describe('a face photo as the floor draws it', () => {
  test('a flat grey photo: colour as it is, a flat surface (normal straight up)', () => {
    const rgba = image(8, 8, () => [128, 128, 128]);
    const f = photoFacePixels(rgba, 8, 8, 'matte');
    expect(f.w).toBe(8);
    expect([...f.color]).toEqual([...rgba]);
    for (let i = 0; i < 64; i++) {
      expect(Math.abs(f.normal[i * 4] - 128)).toBeLessThanOrEqual(1);
      expect(Math.abs(f.normal[i * 4 + 1] - 128)).toBeLessThanOrEqual(1);
      expect(f.normal[i * 4 + 2]).toBeGreaterThanOrEqual(254);
    }
  });

  test('a light half beside a dark half: the surface tilts at the edge between them', () => {
    const f = photoFacePixels(image(8, 8, (x) => (x < 4 ? [20, 20, 20] : [235, 235, 235])), 8, 8, 'structured');
    const at = (x: number, y: number) => f.normal[(y * 8 + x) * 4];
    expect(Math.abs(at(3, 4) - 128)).toBeGreaterThan(2);
    expect(Math.abs(at(0, 4) - 128)).toBeLessThanOrEqual(1);
  });

  test('its average colour, for the tile before the photo loads', () => {
    expect(averageHex(image(4, 4, () => [255, 0, 0]))).toBe('#ff0000');
    expect(averageHex(image(2, 1, (x) => (x ? [0, 0, 0] : [200, 100, 50])))).toBe('#643219');
  });
});
