import { describe, expect, test } from 'vitest';
import { products } from './demo';
import { validateProduct } from './validate';

// (the other wall finishes are the demo's only until they have a formula of their own: plan Task 7)
const ctx = { typeIds: ['ceramic', 'wall-ceramic', 'wall-slat', 'wall-sheet', 'wall-roll', 'wall-coat', 'wall-plaster'] };

describe('validateProduct', () => {
  test('every demo product passes', () => {
    for (const p of products) expect(validateProduct(p, ctx), p.id).toEqual([]);
  });

  test('flags m2 per box that does not match pieces x size', () => {
    // a retailer field that is really "pieces per m2"
    const bad = { ...products[0], m2PerBox: 2.67 };
    expect(validateProduct(bad, ctx)).toContain('m2-per-box-mismatch');
  });

  test('flags a kind of material the platform has no formula set for', () => {
    expect(validateProduct({ ...products[0], materialType: 'carpet' }, ctx)).toContain('unknown-type');
  });

  test('flags a product with no code or no name', () => {
    expect(validateProduct({ ...products[0], code: ' ' }, ctx)).toContain('no-code');
    expect(validateProduct({ ...products[0], name: '' }, ctx)).toContain('no-name');
  });

  test('flags width larger than length', () => {
    const bad = { ...products[0], tile: { lengthMm: 200, widthMm: 1200 } };
    expect(validateProduct(bad, ctx)).toContain('width-over-length');
  });
});

describe('validateProduct: rules', () => {
  test('flags spare outside 0-30', () => {
    expect(validateProduct({ ...products[0], rules: { sparePercent: 40 } }, ctx)).toContain('bad-spare');
  });

  test('flags a pattern the tile cannot do', () => {
    const square = products.find((p) => p.tile.lengthMm === p.tile.widthMm)!;
    expect(validateProduct({ ...square, rules: { patterns: ['herringbone'] } }, ctx)).toContain('pattern-not-possible');
  });
});
