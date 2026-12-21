import { describe, expect, test } from 'vitest';
import type { Person } from '../catalog/backoffice';
import { hashOf, initialOf, menuFor, parseHash, sectionOf } from './nav';

const sp: Person = { id: 'sp', name: 'SP', role: 'sp' };
const owner: Person = { id: 'o', name: 'O', role: 'owner', shopId: 'tk' };
const staff: Person = { id: 's', name: 'S', role: 'staff', shopId: 'tk' };

describe('the back office menu (what each person sees, as after a Pisa sign-in)', () => {
  test('three places in the menu: adding from the Library or a sheet is a way of adding products, not a place', () => {
    expect(menuFor(owner)).toEqual(['products', 'formulas', 'shop']);
    expect(menuFor(sp)).toEqual(['products', 'formulas', 'shop', 'settings']);
  });

  test("the design settings are SP's alone, and have an address", () => {
    expect(menuFor(owner)).not.toContain('settings');
    expect(menuFor(staff)).not.toContain('settings');
    expect(parseHash('#/settings')).toEqual({ page: 'settings' });
  });

  test('the Library and the import page belong to the products (the menu stays on products there)', () => {
    expect(sectionOf('library')).toBe('products');
    expect(sectionOf('import')).toBe('products');
    expect(sectionOf('formulas')).toBe('formulas');
    expect(sectionOf('shop')).toBe('shop');
  });

  test('shop staff do not set prices and formulas', () => {
    expect(menuFor(staff)).not.toContain('formulas');
    expect(menuFor(staff)).toContain('products');
  });
});

describe('pages in the address (#/…)', () => {
  test('a page and an item', () => {
    expect(parseHash('#/products/l-tk-1')).toEqual({ page: 'products', id: 'l-tk-1' });
    expect(parseHash('#/formulas')).toEqual({ page: 'formulas' });
  });

  test('unknown or none: the products', () => {
    expect(parseHash('#/zzz')).toEqual({ page: 'products' });
    expect(parseHash('')).toEqual({ page: 'products' });
  });

  test('round trip', () => {
    expect(parseHash(hashOf({ page: 'products', id: 'a b' }))).toEqual({ page: 'products', id: 'a b' });
  });
});

describe('the letter in a person\'s or shop\'s round mark', () => {
  test('a Thai name starts at its first consonant, not a vowel written before it', () => {
    expect(initialOf('เจ้าของ TK Homebase')).toBe('จ');
    expect(initialOf('ไท้')).toBe('ท');
    expect(initialOf('TK Homebase')).toBe('T');
    expect(initialOf('สมชาย')).toBe('ส');
  });

  test('nothing to show: a dot', () => {
    expect(initialOf('')).toBe('·');
    expect(initialOf('  ')).toBe('·');
  });
});
