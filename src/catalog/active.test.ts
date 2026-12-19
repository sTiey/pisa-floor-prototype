import { afterEach, describe, expect, test } from 'vitest';
import { catalog, pricePerBox, productOf, setCatalog } from './active';
import { demoCatalog } from './demo';

afterEach(() => setCatalog(demoCatalog));

describe('the catalogue in use', () => {
  test('starts as the sample shop', () => {
    expect(catalog().shop.id).toBe('sample');
    expect(catalog().products.length).toBe(demoCatalog.products.length);
  });

  test('another shop\'s catalogue, once set, is the one read', () => {
    const p = { ...demoCatalog.products[0], id: 'tk-1', name: 'TK tile' };
    setCatalog({ ...demoCatalog, shop: { ...demoCatalog.shop, id: 'tk' }, products: [p] });
    expect(catalog().shop.id).toBe('tk');
    expect(productOf('tk-1').name).toBe('TK tile');
  });

  test('a box of a tile sold by the m2 costs price x m2 per box', () => {
    const p = { ...demoCatalog.products[0], priceUnit: 'm2' as const, priceThb: 300, m2PerBox: 1.44 };
    expect(pricePerBox(p)).toBeCloseTo(432, 9);
  });
});
