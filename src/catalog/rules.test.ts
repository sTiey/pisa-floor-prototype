import { describe, expect, test } from 'vitest';
import { demoCatalog, products } from './demo';
import { MATERIAL_TYPES } from './formula';
import { effectiveRules } from './rules';
import type { Product } from './types';

const ceramic = MATERIAL_TYPES.find((t) => t.id === 'ceramic')!.formula;
const supplies = demoCatalog.supplies;
const plainProduct: Product = { ...products.find((p) => p.id === 'c-light-grey-6060')!, rules: undefined };

describe('effectiveRules', () => {
  test('product rule beats the formula set', () => {
    expect(effectiveRules({ ...plainProduct, rules: { sparePercent: 8 } }, ceramic, supplies).sparePercent).toBe(8);
    expect(effectiveRules(plainProduct, { ...ceramic, sparePercent: 6 }, supplies).sparePercent).toBe(6);
    expect(effectiveRules(plainProduct, ceramic, supplies).sparePercent).toBe(5);
  });

  test('patterns intersect with what the tile allows', () => {
    const r = effectiveRules({ ...plainProduct, rules: { patterns: ['straight', 'herringbone'] } }, ceramic, supplies);
    expect(r.patterns).toEqual(['straight']);
  });

  test('a product without rules uses the formula set', () => {
    const r = effectiveRules(plainProduct, ceramic, supplies);
    expect(r.wastePercent.straight).toBe(10);
    expect(r.wastePercent.herringbone).toBe(18);
    expect(r.diagonalExtraWaste).toBe(5);
    expect(r.jointMm).toBe(plainProduct.recommendedJointMm);
  });

  test('an accessory on the product wins over the shop one', () => {
    const own = { kind: 'skirting' as const, name: 'own', unit: 'piece' as const, lengthMm: 1200, priceThb: 50 };
    expect(effectiveRules({ ...plainProduct, rules: { accessories: [own] } }, ceramic, supplies).accessory('skirting')).toBe(own);
    expect(effectiveRules(plainProduct, ceramic, supplies).accessory('skirting')?.lengthMm).toBe(2400);
  });
});
