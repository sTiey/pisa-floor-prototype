import { describe, expect, test } from 'vitest';
import { brands, pricePerM2, products } from '../catalog/demo';
import { boxesFor, filterCount, NO_FILTER, shopList, sizeKey, sizeOptions } from './shop';

describe('the tile shop (Tai 2026-12-08: look at the tiles, a brand is one filter)', () => {
  test('the demo shop has five brands and twenty tiles', () => {
    expect(brands).toHaveLength(5);
    expect(products).toHaveLength(20);
  });

  test('no filter: every tile, cheapest first', () => {
    const list = shopList(products, NO_FILTER);
    expect(list).toHaveLength(20);
    for (let i = 1; i < list.length; i++) expect(pricePerM2(list[i])).toBeGreaterThanOrEqual(pricePerM2(list[i - 1]));
  });

  test('a look, brands and sizes narrow it; dearest first turns it round', () => {
    const list = shopList(products, { ...NO_FILTER, look: 'stone', brands: ['a', 'd'], sort: 'price-desc' });
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((p) => p.look === 'stone' && (p.brandId === 'a' || p.brandId === 'd'))).toBe(true);
    for (let i = 1; i < list.length; i++) expect(pricePerM2(list[i])).toBeLessThanOrEqual(pricePerM2(list[i - 1]));
    const sq = shopList(products, { ...NO_FILTER, sizes: ['60x60'] });
    expect(sq.every((p) => sizeKey(p) === '60x60')).toBe(true);
  });

  test('sizes on offer: each once, smallest tile first; 20 x 120 and 120 x 20 are one size', () => {
    const s = sizeOptions(products);
    expect(new Set(s).size).toBe(s.length);
    expect(s).toContain('60x60');
    expect(s).toContain('20x120');
    expect(sizeKey({ ...products[0], tile: { lengthMm: 1200, widthMm: 200 } })).toBe('20x120');
  });

  test('the filter button counts what is narrowed (look and sort do not count)', () => {
    expect(filterCount(NO_FILTER)).toBe(0);
    expect(filterCount({ ...NO_FILTER, look: 'wood', sort: 'price-desc' })).toBe(0);
    expect(filterCount({ ...NO_FILTER, brands: ['a', 'b'], sizes: ['60x60'] })).toBe(3);
  });

  test('boxes for a room: area plus spare, whole boxes', () => {
    const p = products.find((x) => x.m2PerBox === 1.44)!;
    expect(boxesFor(p, 12, 5)).toBe(Math.ceil((12 * 1.05) / 1.44));
    expect(boxesFor(p, 0, 5)).toBe(0);
  });
});
