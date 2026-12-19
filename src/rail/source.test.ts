import { beforeEach, expect, test } from 'vitest';
import { BALCONY_RAILS, STAIR_RAILS, validDesign } from './design';
import { standsIn } from './parts';
import { SAMPLE_DESIGNS } from './samples';
import { listDesigns, takeReturned } from './source';

const store = (): Storage => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), clear: () => m.clear(), key: () => null, get length() { return m.size; } };
};
let session: Storage, local: Storage;
beforeEach(() => {
  session = store();
  local = store();
});
const d = { ...SAMPLE_DESIGNS[0], id: 'mine', savedAt: '2027-01-01T00:00:00.000Z' };

test('the samples: one of each shape, every kind of handrail, all with their own parts', () => {
  expect(SAMPLE_DESIGNS.every(validDesign)).toBe(true);
  expect(SAMPLE_DESIGNS.map((x) => x.shape).sort()).toEqual([...STAIR_RAILS, ...BALCONY_RAILS].sort());
  expect(new Set(SAMPLE_DESIGNS.map((x) => x.handrail))).toEqual(new Set(['H4', 'H6', 'H22', 'BL']));
  expect(SAMPLE_DESIGNS.some((x) => standsIn(x, x.itemType))).toBe(false);
});

test('back with a design: told once, what it was for with it, and it is first in the list', () => {
  session.setItem('pisa-rail:trip', JSON.stringify({ kind: 'stair', pieceId: 'o1' }));
  session.setItem('pisa-rail:back', JSON.stringify(d));
  expect(takeReturned(session, local)).toEqual({ trip: { kind: 'stair', pieceId: 'o1' }, design: d });
  expect(takeReturned(session, local)).toBeNull();
  expect(listDesigns('stair', local)[0].id).toBe('mine');
  expect(listDesigns('balcony', local).some((x) => x.id === 'mine')).toBe(false);
});

test('back empty-handed, or with something that is no design of that kind: the trip alone', () => {
  for (const back of [null, 'nonsense', JSON.stringify({ ...d, handrail: 'H99' }), JSON.stringify(SAMPLE_DESIGNS.find((x) => x.itemType === 'balcony'))]) {
    session.setItem('pisa-rail:trip', JSON.stringify({ kind: 'stair' }));
    if (back) session.setItem('pisa-rail:back', back);
    expect(takeReturned(session, local)).toEqual({ trip: { kind: 'stair' }, design: null });
  }
  expect(takeReturned(session, local)).toBeNull();
});
