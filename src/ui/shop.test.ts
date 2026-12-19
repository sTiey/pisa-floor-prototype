import { describe, expect, it, test } from 'vitest';
import { pricePerBox } from '../catalog/active';
import { brands, products } from '../catalog/demo';
import { boxesFor, brandLine, filterCount, lookOf, lookRows, NO_FILTER, shopList, shopLooks, sizeKey, sizeOptions } from './shop';

describe('the tile shop (Tai 2026-12-08: look at the tiles, a brand is one filter)', () => {
  test('the demo shop has five brands, twenty floor tiles, four wall tiles and the other wall finishes', () => {
    expect(brands).toHaveLength(5);
    expect(products.filter((p) => p.usedOn === 'floor')).toHaveLength(20);
    expect(products.filter((p) => p.materialType === 'wall-ceramic')).toHaveLength(4);
  });

  test('no filter: every tile, cheapest first', () => {
    const list = shopList(products, NO_FILTER);
    expect(list).toHaveLength(20);
    for (let i = 1; i < list.length; i++) expect(pricePerBox(list[i])).toBeGreaterThanOrEqual(pricePerBox(list[i - 1]));
  });

  test('a floor is offered nothing made for walls; a wall, group by group, everything', () => {
    const floor = shopLooks(products, 'floor').flatMap((look) => shopList(products, { ...NO_FILTER, look }));
    expect(floor).toHaveLength(20);
    expect(floor.every((p) => p.usedOn === 'floor')).toBe(true);
    const looks = shopLooks(products, 'wall');
    expect(looks).toEqual(['slat', 'sheet', 'roll', 'coat', 'trim', 'tile', 'floor']);
    for (const look of looks) {
      const group = shopList(products, { ...NO_FILTER, on: 'wall', look });
      expect(group.length).toBeGreaterThanOrEqual(3);
      expect(group.every((p) => lookOf(p, 'wall') === look)).toBe(true);
    }
    expect(looks.flatMap((look) => shopList(products, { ...NO_FILTER, on: 'wall', look }))).toHaveLength(products.length);
    // a shop that sells floor tiles only: a wall may still take them
    expect(shopLooks(products.filter((p) => p.usedOn === 'floor'), 'wall')).toEqual(['floor']);
  });

  test('a look, brands and sizes narrow it; dearest first turns it round', () => {
    const list = shopList(products, { ...NO_FILTER, look: 'stone', brands: ['a', 'd'], sort: 'price-desc' });
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((p) => p.look === 'stone' && (p.brandId === 'a' || p.brandId === 'd'))).toBe(true);
    for (let i = 1; i < list.length; i++) expect(pricePerBox(list[i])).toBeLessThanOrEqual(pricePerBox(list[i - 1]));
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

describe('lookRows', () => {
  const sizes = (n: number) => lookRows(Array.from({ length: n }, (_, i) => i)).map((r) => r.length);
  it('goes big, pair, big, pair', () => {
    expect(sizes(3)).toEqual([1, 2]);
    expect(sizes(9)).toEqual([1, 2, 1, 2, 1, 2]);
  });
  it('makes a lone one left at the end big, never half a pair', () => {
    expect(sizes(2)).toEqual([1, 1]);
    expect(sizes(8)).toEqual([1, 2, 1, 2, 1, 1]);
  });
  it('keeps every item once, in order', () => {
    expect(lookRows([1, 2, 3, 4, 5]).flat()).toEqual([1, 2, 3, 4, 5]);
    expect(lookRows([])).toEqual([]);
  });
});

describe('a brand page\'s line under its name (code review I8)', () => {
  test('its tagline and count; a brand with no tagline: the count alone, never "undefined"', () => {
    expect(brandLine('พรีเมียม แผ่นใหญ่', '4 ลาย')).toBe('พรีเมียม แผ่นใหญ่ · 4 ลาย');
    expect(brandLine(undefined, '12 ลาย')).toBe('12 ลาย');
    expect(brandLine('  ', '12 ลาย')).toBe('12 ลาย');
  });
});
