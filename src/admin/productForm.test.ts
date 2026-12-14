import { describe, expect, test } from 'vitest';
import { canSave, emptyInput, fieldIssues, suggestM2, toInput } from './productForm';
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
