import { describe, expect, test } from 'vitest';
import { canSave, emptyInput, fieldIssues, suggestM2, toInput, changeKind } from './productForm';
import { products } from '../catalog/demo';

const tile = { ...emptyInput('ceramic'), code: 'A1', name: 'ทดสอบ', brandName: 'ร้าน', priceThb: 300, lengthMm: 600, widthMm: 600, thicknessMm: 9, pcsPerBox: 4, m2PerBox: 1.44 };

describe('the shop\'s own product form', () => {
  test('m2 per box worked out from pieces and size', () => {
    expect(suggestM2({ ...tile, lengthMm: 600, widthMm: 600, pcsPerBox: 4 })).toBe(1.44);
    expect(suggestM2({ ...tile, lengthMm: 1200, widthMm: 200, pcsPerBox: 5 })).toBe(1.2);
    expect(suggestM2({ ...tile, pcsPerBox: 0 })).toBeNull();
  });

  test('a problem is shown at the field it is about', () => {
    expect(fieldIssues({ ...tile, m2PerBox: 1.5 })).toEqual({ m2PerBox: 'm2-per-box-mismatch' });
    expect(fieldIssues({ ...tile, lengthMm: 200, widthMm: 1200 })).toMatchObject({ widthMm: 'width-over-length' });
    expect(fieldIssues(tile)).toEqual({});
  });

  test('a new form asks for code, name and price first', () => {
    const f = fieldIssues(emptyInput('ceramic'));
    expect(Object.keys(f)).toEqual(expect.arrayContaining(['code', 'name', 'priceThb']));
  });

  test('a new product has no made-up figures: a shop that types only a code, a name and a price saves no false size (UX review 2026-12-14)', () => {
    const e = emptyInput('ceramic');
    expect([e.lengthMm, e.widthMm, e.thicknessMm, e.pcsPerBox, e.m2PerBox, e.priceThb]).toEqual([0, 0, 0, 0, 0, 0]);
    expect(e.rectified).toBe(false);
    expect(Object.keys(fieldIssues(e))).toEqual(expect.arrayContaining(['lengthMm', 'pcsPerBox']));
  });

  test('a draft needs at least its code and name (no nameless product is made)', () => {
    expect(canSave(emptyInput('ceramic'))).toBe(false);
    expect(canSave({ ...emptyInput('ceramic'), code: 'A1' })).toBe(false);
    expect(canSave({ ...emptyInput('ceramic'), code: 'A1', name: 'ทดสอบ' })).toBe(true);
    expect(canSave({ ...emptyInput('ceramic'), code: ' ', name: 'ทดสอบ' })).toBe(false);
  });

  test('a wall tile type makes a wall product', () => {
    expect(emptyInput('wall-ceramic').usedOn).toBe('wall');
  });

  test('a product back into the form keeps every value', () => {
    const p = products[0];
    expect(toInput(p, 'แบรนด์ A')).toMatchObject({ code: p.code, name: p.name, brandName: 'แบรนด์ A', lengthMm: p.tile.lengthMm, priceThb: p.priceThb, jointMm: p.recommendedJointMm });
  });
});

describe('a product turned to another kind of material (review 2026-12-19)', () => {
  const floor = { ...emptyInput('ceramic'), code: 'A', name: 'ก', lengthMm: 600, widthMm: 300, thicknessMm: 9, pcsPerBox: 8, m2PerBox: 1.44, priceThb: 400, faces: 3 };
  test('a floor tile and a wall tile have the same figures: none is lost', () => {
    expect(changeKind(floor, 'wall-ceramic')).toEqual({ ...floor, materialType: 'wall-ceramic', usedOn: 'wall' });
  });
  test('a board keeps its size; a wallpaper starts empty; going back finds what was there', () => {
    expect(changeKind(floor, 'wall-sheet')).toMatchObject({ lengthMm: 600, widthMm: 300, thicknessMm: 9, pack: 'sheet', priceThb: 400 });
    const roll = changeKind(floor, 'wall-roll');
    expect(roll).toMatchObject({ code: 'A', name: 'ก', priceThb: 400, lengthMm: 0, widthMm: 0 });
    expect(changeKind({ ...roll, priceThb: 500 }, 'ceramic', floor)).toEqual({ ...floor, priceThb: 500 });
  });
});

describe('what keeps a wall finish off sale (review 2026-12-19)', () => {
  const sell = { code: 'A', name: 'ก', priceThb: 400 };
  test('a paint whose colour nobody picked', () => {
    const paint = { ...emptyInput('wall-coat'), ...sell, m2PerBox: 30 };
    expect(fieldIssues(paint)).toEqual({ texture: 'no-color' });
    expect(fieldIssues({ ...paint, texture: { kind: 'cement', base: '#a7b19a', spread: 0 } })).toEqual({});
  });
  test('a slat with no thickness, or with only one of its two rib figures', () => {
    const slat = { ...emptyInput('wall-slat'), ...sell, lengthMm: 2800, widthMm: 160, thicknessMm: 20, pcsPerBox: 3 };
    expect(fieldIssues(slat)).toEqual({});
    expect(fieldIssues({ ...slat, thicknessMm: 0 })).toEqual({ thicknessMm: 'bad-thickness' });
    expect(fieldIssues({ ...slat, relief: { kind: 'ribs', count: 5, gapMm: 0, baseMm: 0 } })).toEqual({ relief: 'no-gap' });
    expect(fieldIssues({ ...slat, relief: { kind: 'ribs', count: 0, gapMm: 12, baseMm: 0 } })).toEqual({ relief: 'no-ribs' });
  });
  test('a roll typed in millimetres where centimetres are asked', () => {
    expect(fieldIssues({ ...emptyInput('wall-roll'), ...sell, lengthMm: 10000, widthMm: 5300 })).toEqual({ widthMm: 'odd-roll' });
  });
});
