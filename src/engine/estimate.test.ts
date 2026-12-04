import { describe, expect, test } from 'vitest';
import { estimate } from './estimate';
import { rectRoom } from './geometry';
import { layoutRoom } from './layout';
import { groutKgPerM2 } from './quantity';

const product = {
  tile: { lengthMm: 600, widthMm: 600 },
  thicknessMm: 9,
  pcsPerBox: 4,
  m2PerBox: 1.44,
  priceThb: 599,
  priceUnit: 'box' as const,
  allowRotateOffcut: true,
};
const supplies = { adhesive: { bagKg: 20, priceThb: 250 }, grout: { unitKg: 1, priceThb: 60 } };

describe('estimate', () => {
  test('3.0 x 2.4 m, 60x60 straight from the corner, 5% spare', () => {
    const room = rectRoom(3000, 2400);
    const layout = layoutRoom(room, { tile: product.tile, jointMm: 0, pattern: 'straight', angleDeg: 0, start: 'corner' });
    const e = estimate(room, layout, product, supplies, { sparePercent: 5, jointMm: 0 });
    expect(e.areaM2).toBeCloseTo(7.2, 9);
    expect(e.count.totalTiles).toBe(21);
    expect(e.boxes).toBe(6);
    expect(e.tileCostThb).toBe(6 * 599);
    // 7.2 m2 x 4 kg = 28.8 kg -> 2 bags of 20 kg
    expect(e.adhesive.units).toBe(2);
    expect(e.adhesive.costThb).toBe(500);
    expect(e.grout.units).toBe(0);
    expect(e.totalThb).toBe(6 * 599 + 500);
  });

  test('grout bags follow the Sika formula on the room area', () => {
    const room = rectRoom(4000, 3000);
    const layout = layoutRoom(room, { tile: product.tile, jointMm: 3, pattern: 'straight', angleDeg: 0, start: 'auto' });
    const e = estimate(room, layout, product, supplies, { sparePercent: 5, jointMm: 3 });
    const kg = 12 * groutKgPerM2(product.tile, 9, 3);
    expect(e.grout.kg).toBeCloseTo(kg, 9);
    expect(e.grout.units).toBe(Math.ceil(kg));
    expect(e.totalThb).toBe(e.tileCostThb + e.adhesive.costThb + e.grout.costThb);
    expect(e.costPerM2).toBeCloseTo(e.totalThb / 12, 9);
  });
});
