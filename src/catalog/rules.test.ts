import { describe, expect, test } from 'vitest';
import { brands, products } from './demo';
import { effectiveRules, PLATFORM_DEFAULTS } from './rules';
import type { Brand, Product } from './types';

const plainBrand: Brand = { ...brands[2], rules: undefined };
const plainProduct: Product = { ...products.find((p) => p.id === 'c-light-grey-6060')!, rules: undefined };

describe('effectiveRules', () => {
  test('product rule beats brand beats platform', () => {
    const b: Brand = { ...plainBrand, rules: { sparePercent: 6 } };
    expect(effectiveRules({ ...plainProduct, rules: { sparePercent: 7 } }, b).sparePercent).toBe(7);
    expect(effectiveRules(plainProduct, b).sparePercent).toBe(6);
    expect(effectiveRules(plainProduct, plainBrand).sparePercent).toBe(PLATFORM_DEFAULTS.sparePercent);
  });

  test('patterns intersect with what the tile allows', () => {
    const r = effectiveRules({ ...plainProduct, rules: { patterns: ['straight', 'herringbone'] } }, plainBrand);
    expect(r.patterns).toEqual(['straight']);
  });

  test('a product without rules uses platform defaults', () => {
    const r = effectiveRules(plainProduct, plainBrand);
    expect(r.sparePercent).toBe(5);
    expect(r.wastePercent.straight).toBe(10);
    expect(r.wastePercent.herringbone).toBe(18);
    expect(r.jointMm).toBe(plainProduct.recommendedJointMm);
  });

  test('an accessory on the product wins over the brand one', () => {
    const own = { kind: 'skirting' as const, name: 'own', unit: 'piece' as const, lengthMm: 1200, priceThb: 50 };
    expect(effectiveRules({ ...plainProduct, rules: { accessories: [own] } }, plainBrand).accessory('skirting')).toBe(own);
    expect(effectiveRules(plainProduct, plainBrand).accessory('skirting')?.lengthMm).toBe(2400);
  });
});
