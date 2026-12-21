import { describe, expect, test } from 'vitest';
import { rectRoom } from './geometry';
import { layoutRoom } from './layout';
import { adhesiveKgPerM2, boxesFor, countTiles, groutKgPerM2 } from './quantity';
import type { LayoutParams } from './types';

const sq600 = { lengthMm: 600, widthMm: 600 };
const plank1200 = { lengthMm: 1200, widthMm: 200 };
const opts = { sparePercent: 0, allowRotateOffcut: true };

function params(over: Partial<LayoutParams>): LayoutParams {
  return { tile: sq600, jointMm: 0, pattern: 'straight', angleDeg: 0, start: 'corner', ...over };
}

describe('countTiles: offcut reuse', () => {
  test('two 300 mm edge pieces come from one tile', () => {
    // 1.5 x 1.2 m: 4 full + two 300x600 ends; 600 - 300 - 3 kerf = 297 still fits a 300 wall cut (5 mm hidden)
    const l = layoutRoom(rectRoom(1500, 1200), params({}));
    const c = countTiles(l, sq600, opts);
    expect(c.fullTiles).toBe(4);
    expect(c.cutPieces).toBe(2);
    expect(c.tilesForCuts).toBe(1);
    expect(c.tilesNeeded).toBe(5);
  });

  test('half-offset plank row ends pair up', () => {
    const l = layoutRoom(rectRoom(2400, 600), params({ tile: plank1200, pattern: 'offset-half' }));
    expect(countTiles(l, plank1200, opts).tilesNeeded).toBe(6);
  });

  test('a piece that needs almost a whole tile cannot reuse a small offcut', () => {
    // 1.0 x 0.6 m with 60x60: one full + one 400 mm piece; its 197 mm offcut is never used
    const l = layoutRoom(rectRoom(1000, 600), params({}));
    const c = countTiles(l, sq600, opts);
    expect(c.tilesNeeded).toBe(2);
    expect(c.reusedPieces).toBe(0);
  });

  test('spare percent rounds up to whole tiles', () => {
    const l = layoutRoom(rectRoom(3000, 2400), params({}));
    const c = countTiles(l, sq600, { ...opts, sparePercent: 5 });
    expect(c.tilesNeeded).toBe(20);
    expect(c.totalTiles).toBe(21);
    expect(c.spareTiles).toBe(1);
  });
});

describe('boxes and price', () => {
  test('23 tiles of a 4-per-box product = 6 boxes', () => {
    const b = boxesFor(23, { pcsPerBox: 4, m2PerBox: 1.44, priceThb: 599, priceUnit: 'box' });
    expect(b.boxes).toBe(6);
    expect(b.purchasedM2).toBeCloseTo(8.64, 9);
    expect(b.costThb).toBe(3594);
    expect(b.extraTiles).toBe(1);
  });

  test('price per m2 is charged on the m2 actually bought', () => {
    const b = boxesFor(8, { pcsPerBox: 4, m2PerBox: 1.44, priceThb: 400, priceUnit: 'm2' });
    expect(b.costThb).toBeCloseTo(2 * 1.44 * 400, 6);
  });
});

describe('accessories', () => {
  test('grout for 60x60x10 mm with a 3 mm joint is about 0.17 kg/m2 (Sika table)', () => {
    expect(groutKgPerM2(sq600, 10, 3)).toBeCloseTo(0.17, 2);
  });

  test('adhesive steps up with tile size', () => {
    expect(adhesiveKgPerM2({ lengthMm: 300, widthMm: 300 })).toBeLessThan(adhesiveKgPerM2(sq600));
    expect(adhesiveKgPerM2(sq600)).toBeLessThan(adhesiveKgPerM2(plank1200));
  });
});

describe('adhesive and grout numbers come in as parameters (design settings)', () => {
  test('the bands by default: 3 kg up to 30 cm, 4 up to 60, 5 beyond', () => {
    expect(adhesiveKgPerM2({ lengthMm: 300, widthMm: 300 })).toBe(3);
    expect(adhesiveKgPerM2(sq600)).toBe(4);
    expect(adhesiveKgPerM2(plank1200)).toBe(5);
  });

  test('bands SP set: an 800 mm tile falls in the middle band', () => {
    const bands = [{ upToMm: 300, kg: 2 }, { upToMm: 900, kg: 6 }, { upToMm: null, kg: 9 }];
    expect(adhesiveKgPerM2({ lengthMm: 800, widthMm: 800 }, bands)).toBe(6);
  });

  test('grout doubles when its factor does', () => {
    expect(groutKgPerM2(sq600, 9, 2, 3.4)).toBeCloseTo(2 * groutKgPerM2(sq600, 9, 2));
  });
});
