import { expect, test } from 'vitest';
import { areaPx, hitShares, inscribedPx, type HitMap } from './tapMetrics';

/** A w x h px screen sampled every `step` px; `at(x, y)` (px, the cell's centre) gives each cell's target. */
function map(w: number, h: number, step: number, ids: string[], at: (x: number, y: number) => number): HitMap {
  const cw = Math.ceil(w / step), ch = Math.ceil(h / step);
  const cells = new Int32Array(cw * ch);
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) cells[j * cw + i] = at(i * step + step / 2, j * step + step / 2);
  return { w, h, step, cells, ids };
}
const inRect = (x: number, y: number, x0: number, y0: number, w: number, h: number) => x >= x0 && x < x0 + w && y >= y0 && y < y0 + h;

test('a 44 px square measures 44 across', () => {
  const m = map(200, 200, 2, ['none', 'btn'], (x, y) => (inRect(x, y, 60, 60, 44, 44) ? 1 : 0));
  expect(Math.abs(inscribedPx(m, 1) - 44)).toBeLessThanOrEqual(2);
  expect(areaPx(m, 1)).toBe(44 * 44);
});

test('a 100 x 20 strip measures 20 across, its narrow way', () => {
  const m = map(200, 200, 2, ['none', 'strip'], (x, y) => (inRect(x, y, 40, 80, 100, 20) ? 1 : 0));
  expect(Math.abs(inscribedPx(m, 1) - 20)).toBeLessThanOrEqual(2);
});

test('the screen edge bounds a target that runs into it', () => {
  // a bar along the bottom, 30 px tall: a finger cannot land below the screen
  const m = map(200, 200, 2, ['none', 'bar'], (_, y) => (y >= 170 ? 1 : 0));
  expect(Math.abs(inscribedPx(m, 1) - 30)).toBeLessThanOrEqual(2);
});

test('a target never hit measures 0', () => {
  const m = map(100, 100, 2, ['none', 'gone'], () => 0);
  expect(inscribedPx(m, 1)).toBe(0);
  expect(areaPx(m, 1)).toBe(0);
});

test('two halves split at the aim give about half each', () => {
  const m = map(200, 200, 2, ['left', 'right'], (x) => (x < 100 ? 0 : 1));
  const s = hitShares(m, { x: 100, y: 100 }, 12);
  expect(s.get(0)!).toBeCloseTo(0.5, 2);
  expect(s.get(1)!).toBeCloseTo(0.5, 2);
});

test('a target far larger than the finger takes it all', () => {
  const m = map(300, 300, 2, ['none', 'big'], (x, y) => (inRect(x, y, 50, 50, 200, 200) ? 1 : 0));
  expect(hitShares(m, { x: 150, y: 150 }, 12).get(1)!).toBeGreaterThan(0.999);
});

test('a 44 px square aimed at its middle is hit most of the time, not always', () => {
  const m = map(200, 200, 2, ['none', 'btn'], (x, y) => (inRect(x, y, 78, 78, 44, 44) ? 1 : 0));
  const p = hitShares(m, { x: 100, y: 100 }, 12).get(1)!;
  // per axis P(|e| < 22) for sigma 12 is erf(22 / (12 * sqrt 2)) = 0.933; both axes: 0.87
  expect(p).toBeGreaterThan(0.85);
  expect(p).toBeLessThan(0.89);
});

test('past the screen edge counts as off', () => {
  const m = map(200, 200, 2, ['all'], () => 0);
  const s = hitShares(m, { x: 0, y: 100 }, 12);
  expect(s.get(-1)!).toBeCloseTo(0.5, 2);
  expect([...s.values()].reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
});
