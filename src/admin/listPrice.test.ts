import { describe, expect, test } from 'vitest';
import { hasPhoto, readPrice } from './listPrice';
import { products } from '../catalog/demo';

describe('the price typed in the product list (UX review 3)', () => {
  test('a price above 0 is taken; commas and ฿ allowed', () => {
    expect(readPrice('230')).toBe(230);
    expect(readPrice('1,290')).toBe(1290);
    expect(readPrice('฿499')).toBe(499);
  });

  test('blank, 0, negative or words: not taken (the old price stays)', () => {
    for (const s of ['', ' ', '0', '-50', 'abc']) expect(readPrice(s), s).toBeNull();
  });
});

describe('which products still need a photo (UX review 4)', () => {
  test('a demo tile with material pictures has one; a tile with neither pictures nor photos has not', () => {
    expect(hasPhoto(products[0], [])).toBe(true);
    expect(hasPhoto({ ...products[0], maps: undefined }, [null, null])).toBe(false);
    expect(hasPhoto({ ...products[0], maps: undefined }, [null, 'a.jpg'])).toBe(true);
  });
});
