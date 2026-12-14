import { describe, expect, test } from 'vitest';
import type { ShopCard } from '../catalog/backoffice';
import { distanceKm, sortShops } from './shopPick';

const BKK = { lat: 13.7563, lng: 100.5018 };
const HDY = { lat: 7.0084, lng: 100.4747 };
const shop = (id: string, name: string, at?: { lat: number; lng: number }): ShopCard => ({ id, name, address: '', features: [], types: [], ...(at ?? {}) });

describe('the shop list', () => {
  test('Bangkok to Hat Yai is about 750 km', () => {
    expect(Math.abs(distanceKm(BKK, HDY) - 750)).toBeLessThan(30);
  });

  test('nearest first when the customer\'s place is known; shops without a place last', () => {
    const list = sortShops([shop('none', 'ก'), shop('hdy', 'ข', HDY), shop('bkk', 'ค', BKK)], { lat: 7.2, lng: 100.6 });
    expect(list.map((s) => s.id)).toEqual(['hdy', 'bkk', 'none']);
  });

  test('without a place: by name, in Thai order', () => {
    const list = sortShops([shop('c', 'ร้านค'), shop('a', 'ร้านก'), shop('b', 'ร้านข')]);
    expect(list.map((s) => s.id)).toEqual(['a', 'b', 'c']);
  });
});
