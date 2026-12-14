import { describe, expect, test } from 'vitest';
import type { ListingRow } from '../catalog/backoffice';
import { demoCatalog } from '../catalog/demo';
import { kindsOf, listView, markDrawn, tabsOf } from './productList';

const p0 = demoCatalog.products[0];
const row = (id: string, over: Partial<ListingRow> & { name?: string; type?: string; photo?: boolean } = {}): ListingRow =>
  ({
    listingId: id,
    source: 'library',
    status: 'live',
    stock: 'in',
    issues: [],
    brandName: 'KASSA',
    faceFiles: over.photo ? ['a.jpg'] : [],
    sparePercent: null,
    ...over,
    product: { ...p0, id, code: id.toUpperCase(), name: over.name ?? `tile ${id}`, materialType: over.type ?? 'ceramic', faceImages: undefined, cardImage: undefined, maps: undefined },
  }) as ListingRow;

const rows = [
  row('a', { photo: true }),
  row('b'),
  row('c', { status: 'draft' }),
  row('d', { status: 'stopped', name: 'Travertino Sand' }),
  row('e', { type: 'wall-ceramic', photo: true }),
];

describe('the tabs over the product list: each says how many it holds (Renewright "All 600 | Pending 3")', () => {
  test('every product, then by state, then those still without a photo', () => {
    expect(tabsOf(rows)).toEqual([
      { id: 'all', count: 5 },
      { id: 'live', count: 3 },
      { id: 'draft', count: 1 },
      { id: 'stopped', count: 1 },
      { id: 'noPhoto', count: 3 },
    ]);
  });

  test('a tab that adds nothing is left out (empty, or the same as "all"), except "all" and the one open now', () => {
    const live = [row('a', { photo: true }), row('b')];
    expect(tabsOf(live).map((t) => t.id)).toEqual(['all', 'noPhoto']);
    expect(tabsOf(live, 'draft').map((t) => t.id)).toEqual(['all', 'draft', 'noPhoto']);
    expect(tabsOf(live, 'live').map((t) => t.id)).toEqual(['all', 'live', 'noPhoto']);
  });

  test('the kinds of material the shop has (a filter with one kind filters nothing)', () => {
    expect(kindsOf(rows)).toEqual(['ceramic', 'wall-ceramic']);
    expect(kindsOf([row('a'), row('b')])).toEqual(['ceramic']);
  });

  test('a mark on a drawn card only when some are photos (all drawn: one line says so instead)', () => {
    expect(markDrawn(rows)).toBe(true);
    expect(markDrawn([row('a'), row('b')])).toBe(false);
    expect(markDrawn([row('a', { photo: true })])).toBe(false);
  });
});

describe('what the list shows', () => {
  test('a tab', () => {
    expect(listView(rows, { tab: 'live', text: '', type: '' }).map((r) => r.listingId)).toEqual(['a', 'b', 'e']);
    expect(listView(rows, { tab: 'noPhoto', text: '', type: '' }).map((r) => r.listingId)).toEqual(['b', 'c', 'd']);
  });

  test('a word: name, code or brand, any case', () => {
    expect(listView(rows, { tab: 'all', text: 'travertino', type: '' }).map((r) => r.listingId)).toEqual(['d']);
    expect(listView(rows, { tab: 'all', text: 'B', type: '' }).map((r) => r.listingId)).toEqual(['b']);
    expect(listView(rows, { tab: 'all', text: 'kassa', type: '' })).toHaveLength(5);
  });

  test('a kind of material, with a tab', () => {
    expect(listView(rows, { tab: 'live', text: '', type: 'wall-ceramic' }).map((r) => r.listingId)).toEqual(['e']);
  });

  test('things to do first: drafts, then products on sale without a photo, then the rest on sale, stopped last', () => {
    expect(listView(rows, { tab: 'all', text: '', type: '', order: 'todo' }).map((r) => r.listingId)).toEqual(['c', 'b', 'a', 'e', 'd']);
  });
});
