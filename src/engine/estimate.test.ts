import { describe, expect, test } from 'vitest';
import { demoCatalog, products } from '../catalog/demo';
import type { QuoteContext } from './estimate';
import { quoteFromArea, quoteFromLayout } from './estimate';
import { buildRegion } from './region';
import { rectRoom } from './geometry';
import { layoutRoom } from './layout';

describe('three-part quote', () => {
  const brand: QuoteContext = { formula: demoCatalog.formulas.ceramic, supplies: demoCatalog.supplies, vatIncluded: true };
  const product = products.find((p) => p.id === 'c-light-grey-6060')!; // 60x60, 4 per box, 1.44 m2, 247/box
  const flat = { floor: 'flat' as const, wet: false };
  const opts = { jointMm: 0, sparePercent: 5, pattern: 'straight' as const, angleDeg: 0 };
  const lay = (region: ReturnType<typeof buildRegion>) =>
    layoutRoom(region, { tile: product.tile, jointMm: 0, pattern: 'straight', angleDeg: 0, start: 'corner' });

  test('3.0 x 2.4 m still needs 6 boxes', () => {
    const r = buildRegion(rectRoom(3000, 2400), [], []);
    const q = quoteFromLayout(r, lay(r), product, brand, flat, opts);
    expect(q.boxes).toBe(6);
    expect(q.byLayout).toBe(true);
    expect(q.materials[0].costThb).toBe(6 * 247);
  });

  test('an uneven floor has no adhesive line (the sand-cement bed is in the labour)', () => {
    const r = buildRegion(rectRoom(3000, 2400), [], []);
    const q = quoteFromLayout(r, lay(r), product, brand, { floor: 'uneven', wet: false }, opts);
    expect(q.supplies.map((s) => s.id)).not.toContain('adhesive');
    expect(q.labor.map((s) => s.id)).toContain('screed');
  });

  test('skirting strips = ceil(skirting / 2400) and a door to another floor needs a transition strip', () => {
    const r = buildRegion(rectRoom(3000, 2400), [], [{ id: 'd', edge: 0, offsetMm: 500, widthMm: 800, otherFloor: true }]);
    const q = quoteFromLayout(r, lay(r), product, brand, flat, opts);
    expect(q.supplies.find((s) => s.id === 'skirting')!.qty).toBe(Math.ceil((10800 - 800) / 2400));
    expect(q.supplies.find((s) => s.id === 'transition')!.qty).toBe(1);
  });

  test('area mode: 20 m2 of 60x60 straight with 5% spare = 17 boxes', () => {
    const q = quoteFromArea(20, 18, product, brand, flat, { ...opts, jointMm: 2 });
    expect(q.byLayout).toBe(false);
    expect(q.boxes).toBe(Math.ceil((20 * 1.1 * 1.05) / 1.44));
    expect(q.boxes).toBe(17);
  });

  test('totals add up', () => {
    const r = buildRegion(rectRoom(4000, 3000), [], []);
    const q = quoteFromLayout(r, lay(r), product, brand, { floor: 'remove', wet: true }, { ...opts, jointMm: 2 });
    const sum = (l: { costThb: number }[]) => l.reduce((s, x) => s + x.costThb, 0);
    expect(q.totals.materials).toBeCloseTo(sum(q.materials), 9);
    expect(q.totals.supplies).toBeCloseTo(sum(q.supplies), 9);
    expect(q.totals.labor).toBeCloseTo(sum(q.labor), 9);
    expect(q.totals.all).toBeCloseTo(q.totals.materials + q.totals.supplies + q.totals.labor, 9);
  });
});

test('area mode: herringbone gets its own waste only, whatever its angle', () => {
  const brand: QuoteContext = { formula: demoCatalog.formulas.ceramic, supplies: demoCatalog.supplies, vatIncluded: true };
  const plank = products.find((p) => p.id === 'b-walnut-20120')!; // 1.2 m2 per box
  const o = { jointMm: 2, sparePercent: 5, pattern: 'herringbone' as const };
  const site = { floor: 'flat' as const, wet: false };
  const want = Math.ceil((20 * 1.18 * 1.05) / 1.2);
  for (const angleDeg of [0, 45, -45]) expect(quoteFromArea(20, 18, plank, brand, site, { ...o, angleDeg }).boxes).toBe(want);
});
