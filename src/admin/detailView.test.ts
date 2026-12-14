import { describe, expect, test } from 'vitest';
import type { FormulaPage } from '../catalog/backoffice';
import { MATERIAL_TYPES } from '../catalog/formula';
import { shopSpare, stockText } from './detailView';

const page = (over: FormulaPage['overrides']) => ({ types: MATERIAL_TYPES, overrides: over }) as unknown as FormulaPage;

describe("a product's own page, in words", () => {
  test("the shop's spare % for the product's kind: its own figure, else the platform's", () => {
    expect(shopSpare(page({} as FormulaPage['overrides']), 'ceramic')).toBe(5);
    expect(shopSpare(page({ ceramic: { sparePercent: 8 } } as FormulaPage['overrides']), 'ceramic')).toBe(8);
    expect(shopSpare(page({} as FormulaPage['overrides']), 'wall-ceramic')).toBe(15);
  });

  test('no formulas (a staff member may not read them): no figure', () => {
    expect(shopSpare(null, 'ceramic')).toBeNull();
  });

  test('stock: in the shop, or to order within so many days', () => {
    expect(stockText('in', 0)).toBe('มีของ');
    expect(stockText('order', 7)).toBe('สั่งได้ใน 7 วัน');
    expect(stockText('order', 0)).toBe('สั่งได้');
  });
});
