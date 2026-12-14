import { afterEach, describe, expect, test } from 'vitest';
import { setCatalog } from '../catalog/active';
import { demoCatalog } from '../catalog/demo';
import type { ShopTerms } from '../catalog/types';
import { products } from '../catalog/demo';
import { layoutRoom } from '../engine/layout';
import { floorGroups } from './floors';
import { planQuote } from './quote';
import { box, newPlan, newRoom, type Plan } from './types';

const wood = products.find((p) => p.id === 'b-walnut-20120')!;

const twoRooms = (open: boolean): Plan => {
  const p: Plan = { ...newPlan(), rooms: [newRoom(1, box(0, 0, 4000, 3000)), newRoom(2, box(4100, 0, 3000, 3000))] };
  const [a, b] = p.rooms.map((r) => r.id);
  p.openings = open ? [{ id: 'o', kind: 'open', roomA: a, edgeA: 1, offsetMm: 1000, widthMm: 900, roomB: b }] : [];
  return p;
};

const quoteOf = (p: Plan) =>
  planQuote(
    p,
    floorGroups(p).map((group) => {
      const f = group.finish;
      const tile = (products.find((x) => x.id === f.productId) ?? wood).tile;
      return { group, angleDeg: 0, layout: layoutRoom(group.region, { tile, jointMm: f.jointMm, pattern: f.pattern, angleDeg: 0, start: f.start, seed: 11 }) };
    }),
  );

describe('one quote for the whole unit', () => {
  test('two rooms of one wood floor need no more boxes than the same rooms laid apart', () => {
    const joined = quoteOf(twoRooms(true));
    const apart = quoteOf(twoRooms(false));
    expect(joined.boxesByProduct[wood.id]).toBeGreaterThan(0);
    expect(joined.boxesByProduct[wood.id]).toBeLessThanOrEqual(apart.boxesByProduct[wood.id]);
    expect(joined.materials).toHaveLength(1);
    expect(joined.rooms).toHaveLength(2);
  });

  test('waterproofing only in the wet room', () => {
    const p = twoRooms(false);
    p.rooms[1] = { ...p.rooms[1], preset: 'bath', site: { wet: true } };
    const q = quoteOf(p);
    expect(q.rooms[0].labor.some((l) => l.id === 'waterproof')).toBe(false);
    expect(q.rooms[1].labor.some((l) => l.id === 'waterproof')).toBe(true);
  });

  test('a room not tiled has no lines', () => {
    const p = twoRooms(false);
    p.rooms[1] = { ...p.rooms[1], finish: null };
    const q = quoteOf(p);
    expect(q.rooms[1].labor).toEqual([]);
    expect(q.rooms[1].finish).toBeNull();
  });

  test('a room can keep its own floor state against the unit', () => {
    const p = { ...twoRooms(false), floorState: 'remove' as const };
    p.rooms[1] = { ...p.rooms[1], site: { floor: 'flat', wet: false } };
    const q = quoteOf(p);
    expect(q.rooms[0].labor.some((l) => l.id === 'remove')).toBe(true);
    expect(q.rooms[1].labor.some((l) => l.id === 'remove')).toBe(false);
  });

  test('totals add up', () => {
    const q = quoteOf(twoRooms(true));
    const sum = (l: { costThb: number }[]) => l.reduce((s, x) => s + x.costThb, 0);
    expect(q.totals.materials).toBeCloseTo(sum(q.materials), 6);
    expect(q.totals.labor).toBeCloseTo(sum(q.labor), 6);
    expect(q.totals.all).toBeCloseTo(q.totals.materials + q.totals.supplies + q.totals.labor, 6);
    expect(q.rooms.reduce((s, r) => s + r.areaM2, 0)).toBeCloseTo(21.09, 1);
  });
});

describe("the shop's terms on the whole quote", () => {
  const withTerms = (t: Partial<ShopTerms>) => setCatalog({ ...demoCatalog, shop: { ...demoCatalog.shop, terms: { ...demoCatalog.shop.terms, ...t } } });
  afterEach(() => setCatalog(demoCatalog));
  const base = () => quoteOf(twoRooms(true));

  test('no terms: no minimum or delivery line, the same totals', () => {
    const q = base();
    expect(q.labor.some((l) => l.id === 'minimum')).toBe(false);
    expect(q.supplies.some((l) => l.id === 'delivery')).toBe(false);
  });

  test('labour under the minimum is raised to it by one line for the job', () => {
    const plain = base();
    withTerms({ minimumLaborThb: plain.totals.labor + 2000 });
    const q = base();
    const min = q.labor.find((l) => l.id === 'minimum')!;
    expect(min).toMatchObject({ qty: 1, unit: 'job' });
    expect(min.costThb).toBeCloseTo(2000, 6);
    expect(q.totals.labor).toBeCloseTo(plain.totals.labor + 2000, 6);
    expect(q.totals.all).toBeCloseTo(plain.totals.all + 2000, 6);
  });

  test('labour over the minimum: no line', () => {
    withTerms({ minimumLaborThb: 100 });
    expect(base().labor.some((l) => l.id === 'minimum')).toBe(false);
  });

  test('delivery is charged until tiles and supplies reach the free amount', () => {
    const plain = base();
    const goods = plain.totals.materials + plain.totals.supplies;
    withTerms({ deliveryThb: 500, freeDeliveryFromThb: goods + 1 });
    const q = base();
    expect(q.supplies.find((l) => l.id === 'delivery')).toMatchObject({ qty: 1, unit: 'trip', costThb: 500 });
    expect(q.totals.supplies).toBeCloseTo(plain.totals.supplies + 500, 6);
    withTerms({ deliveryThb: 500, freeDeliveryFromThb: goods });
    expect(base().supplies.some((l) => l.id === 'delivery')).toBe(false);
    withTerms({ deliveryThb: 500, freeDeliveryFromThb: 0 });
    expect(base().supplies.some((l) => l.id === 'delivery')).toBe(true);
  });
});
