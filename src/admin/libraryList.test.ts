import { describe, expect, test } from 'vitest';
import type { LibraryRow } from '../catalog/backoffice';
import { demoCatalog } from '../catalog/demo';
import { libraryTabs, libraryView } from './libraryList';

const p0 = demoCatalog.products[0];
const row = (id: string, brandName: string, listed = false, name = `tile ${id}`, type = 'ceramic'): LibraryRow => ({
  product: { ...p0, id, code: id.toUpperCase(), name, materialType: type },
  brandName,
  listed,
});
const rows = [row('a', 'KASSA'), row('b', 'COTTO', true), row('c', 'COTTO'), row('d', 'TARA', false, 'Travertino Sand'), row('e', 'KASSA', true, 'wall tile', 'wall-ceramic')];

describe('the Library page: what the shop does not sell yet, first', () => {
  test('two tabs, each with its count', () => {
    expect(libraryTabs(rows)).toEqual([
      { id: 'new', count: 3 },
      { id: 'listed', count: 2 },
    ]);
  });

  test('a tab, a brand, a word (name or code), a kind', () => {
    expect(libraryView(rows, { tab: 'new', brand: '', text: '', type: '' }).map((r) => r.product.id)).toEqual(['a', 'c', 'd']);
    expect(libraryView(rows, { tab: 'listed', brand: '', text: '', type: '' }).map((r) => r.product.id)).toEqual(['b', 'e']);
    expect(libraryView(rows, { tab: 'new', brand: 'COTTO', text: '', type: '' }).map((r) => r.product.id)).toEqual(['c']);
    expect(libraryView(rows, { tab: 'new', brand: '', text: 'travertino', type: '' }).map((r) => r.product.id)).toEqual(['d']);
    expect(libraryView(rows, { tab: 'new', brand: '', text: 'C', type: '' }).map((r) => r.product.id)).toEqual(['c']);
    expect(libraryView(rows, { tab: 'listed', brand: '', text: '', type: 'wall-ceramic' }).map((r) => r.product.id)).toEqual(['e']);
  });
});
