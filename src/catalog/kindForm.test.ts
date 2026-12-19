import { describe, expect, test } from 'vitest';
import type { ProductInput } from './backoffice';
import { demoCatalog } from './demo';
import { photoShape, settle } from './kindForm';
import { inputFromProduct, productFromInput } from './productInput';
import { validateProduct } from './validate';
import { MATERIAL_TYPES } from './formula';

const typeIds = MATERIAL_TYPES.map((t) => t.id);
const typed = (over: Partial<ProductInput>): ProductInput => ({
  code: 'X', name: 'x', brandName: 'b', materialType: 'ceramic', usedOn: 'floor', look: 'plain', lengthMm: 0, widthMm: 0, thicknessMm: 0,
  pcsPerBox: 0, m2PerBox: 0, priceThb: 500, priceUnit: 'box', rectified: false, finish: 'matte', faces: 1, jointMm: 2, ...over,
});
const issues = (i: ProductInput) => validateProduct(productFromInput(i), { typeIds });

describe('what a shop types for a wall finish is enough to sell it', () => {
  test('a wallpaper: its width, its length and its price', () => {
    const p = productFromInput(typed({ materialType: 'wall-roll', lengthMm: 10000, widthMm: 530 }));
    expect(p).toMatchObject({ usedOn: 'wall', pack: 'roll', pcsPerBox: 1, m2PerBox: 5.3, recommendedJointMm: 0, faces: 1 });
    expect(validateProduct(p, { typeIds })).toEqual([]);
  });
  test('a paint: the m2 a can covers', () => {
    const p = productFromInput(typed({ materialType: 'wall-coat', m2PerBox: 35 }));
    expect(p).toMatchObject({ usedOn: 'wall', pack: 'can', m2PerBox: 35, tile: { lengthMm: 1000, widthMm: 1000 } });
    expect(validateProduct(p, { typeIds })).toEqual([]);
    expect(issues(typed({ materialType: 'wall-coat' }))).toEqual(['bad-cover']);
    // a can that covers no whole number of m2
    expect(issues(typed({ materialType: 'wall-plaster', m2PerBox: 4.5 }))).toEqual([]);
  });
  test('slats: the board, its ribs and how many in a pack; the m2 worked out, the back made its own thickness', () => {
    const i = typed({ materialType: 'wall-slat', lengthMm: 2800, widthMm: 159, thicknessMm: 21, pcsPerBox: 3, relief: { kind: 'ribs', count: 5, gapMm: 12, baseMm: 0 } });
    expect(productFromInput(i)).toMatchObject({ pack: 'pack', m2PerBox: 1.336, relief: { count: 5, gapMm: 12, baseMm: 4.2 } });
    expect(issues(i)).toEqual([]);
    expect(issues({ ...i, relief: { kind: 'ribs', count: 14, gapMm: 12, baseMm: 0 } })).toContain('bad-ribs');
  });
  test('a panel: flat, or padded with no joint', () => {
    const i = typed({ materialType: 'wall-sheet', lengthMm: 600, widthMm: 600, thicknessMm: 40, pcsPerBox: 4, pack: 'pack' });
    expect(productFromInput(i).relief).toBeUndefined();
    expect(productFromInput({ ...i, relief: { kind: 'soft', softMm: 0 } })).toMatchObject({ relief: { kind: 'soft', softMm: 16 }, recommendedJointMm: 0, m2PerBox: 1.44 });
  });
  test('a tile keeps every figure as typed, and carries nothing of a wall finish', () => {
    const i = typed({ lengthMm: 600, widthMm: 600, thicknessMm: 9, pcsPerBox: 4, m2PerBox: 1.5, pack: 'roll', relief: { kind: 'soft', softMm: 3 } });
    expect(settle(i)).toMatchObject({ m2PerBox: 1.5, rectified: false });
    expect(settle(i).pack).toBeUndefined();
    expect(issues(i)).toEqual(['m2-per-box-mismatch']);
  });
  test('every product of the sample shop goes through the form unchanged', () => {
    for (const p of demoCatalog.products) {
      const back = productFromInput(inputFromProduct(p, 'b'), p.id, p.brandId);
      expect(back).toEqual(Object.fromEntries(Object.entries(p).filter(([k]) => !['maps', 'rules'].includes(k))));
      expect(validateProduct(back, { typeIds })).toEqual([]);
    }
  });
});

test('a photo is of the part that repeats: a roll and a board by their width, a paint has none', () => {
  expect(photoShape({ materialType: 'wall-roll', tile: { lengthMm: 10000, widthMm: 530 } })).toEqual({ lengthMm: 530, widthMm: 530 });
  expect(photoShape({ materialType: 'wall-coat', tile: { lengthMm: 1000, widthMm: 1000 } })).toBeNull();
  expect(photoShape({ materialType: 'wall-ceramic', tile: { lengthMm: 600, widthMm: 300 } })).toEqual({ lengthMm: 600, widthMm: 300 });
});
