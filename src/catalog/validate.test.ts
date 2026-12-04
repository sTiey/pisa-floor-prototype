import { describe, expect, test } from 'vitest';
import { brands, products } from './demo';
import { validateProduct } from './validate';

describe('validateProduct', () => {
  test('every demo product passes', () => {
    for (const p of products) expect(validateProduct(p, brands), p.id).toEqual([]);
  });

  test('flags m2 per box that does not match pieces x size', () => {
    // a retailer field that is really "pieces per m2"
    const bad = { ...products[0], m2PerBox: 2.67 };
    expect(validateProduct(bad, brands)).toContain('m2-per-box-mismatch');
  });

  test('flags a product whose brand is not signed up', () => {
    expect(validateProduct({ ...products[0], brandId: 'nobody' }, brands)).toContain('unknown-brand');
  });

  test('flags width larger than length', () => {
    const bad = { ...products[0], tile: { lengthMm: 200, widthMm: 1200 } };
    expect(validateProduct(bad, brands)).toContain('width-over-length');
  });
});

describe('validateProduct: rules', () => {
  test('flags spare outside 0-30', () => {
    expect(validateProduct({ ...products[0], rules: { sparePercent: 40 } }, brands)).toContain('bad-spare');
  });

  test('flags a pattern the tile cannot do', () => {
    const square = products.find((p) => p.tile.lengthMm === p.tile.widthMm)!;
    expect(validateProduct({ ...square, rules: { patterns: ['herringbone'] } }, brands)).toContain('pattern-not-possible');
  });
});
