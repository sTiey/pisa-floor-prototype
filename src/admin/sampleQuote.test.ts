import { describe, expect, test } from 'vitest';
import { demoCatalog, products } from '../catalog/demo';
import { resolveFormula } from '../catalog/formula';
import type { ListingRow } from '../catalog/backoffice';
import { sampleProduct, sampleQuote, SAMPLE_ROOM, type Scenario } from './sampleQuote';

const product = products.find((p) => p.id === 'c-light-grey-6060')!; // 60x60, 247/box
const base = { product, formula: demoCatalog.formulas.ceramic, supplies: demoCatalog.supplies, terms: { minimumLaborThb: 0, deliveryThb: 0, freeDeliveryFromThb: 0 }, vatIncluded: true };
const ids = (s: Scenario) => {
  const q = sampleQuote({ ...base, scenario: s });
  return { labor: q.labor.map((l) => l.id), supplies: q.supplies.map((l) => l.id) };
};

describe('the formulas page\'s sample quote: one room, priced by the shop\'s values', () => {
  test('the sample room is 4 × 3 m with one door', () => {
    expect(SAMPLE_ROOM).toEqual({ widthM: 4, lengthM: 3, doorM: 0.8 });
    expect(sampleQuote({ ...base, scenario: 'normal' }).areaM2).toBe(12);
  });

  test('an ordinary job: laying, grouting and skirting; adhesive, grout, skirting and a transition strip', () => {
    expect(ids('normal')).toEqual({ labor: ['lay', 'grouting', 'skirting'], supplies: ['adhesive', 'grout', 'skirting', 'transition'] });
  });

  test('a bathroom: waterproofing, and no skirting', () => {
    const { labor, supplies } = ids('wet');
    expect(labor).toEqual(expect.arrayContaining(['waterproof', 'waterproofMaterial']));
    expect(labor).not.toContain('skirting');
    expect(supplies).not.toContain('skirting');
  });

  test('an uneven floor is laid on sand and cement (no adhesive); taking the old floor up adds removal', () => {
    expect(ids('uneven').labor).toContain('screed');
    expect(ids('uneven').supplies).not.toContain('adhesive');
    expect(ids('remove').labor).toEqual(expect.arrayContaining(['remove', 'screed']));
  });

  test('herringbone and a 45° lay add their lines', () => {
    expect(ids('herringbone').labor).toContain('herringbone');
    expect(ids('diagonal').labor).toContain('diagonal');
  });

  test('the shop\'s own laying rate prices the laying line', () => {
    // a 60 cm tile: the porcelain rate if its edges are rectified, else the ceramic one
    const key = product.rectified ? 'layPorcelain' : 'layCeramic';
    const formula = resolveFormula(base.formula, { labor: { [key]: 350 } }, 'ร้าน');
    const lay = sampleQuote({ ...base, formula, scenario: 'normal' }).labor.find((l) => l.id === 'lay')!;
    expect(lay.costThb).toBe(12 * 350);
  });

  test('the minimum labour and delivery come in as on a real quote', () => {
    const q = sampleQuote({ ...base, terms: { minimumLaborThb: 50000, deliveryThb: 300, freeDeliveryFromThb: 0 }, scenario: 'normal' });
    expect(q.labor.at(-1)!.id).toBe('minimum');
    expect(q.totals.labor).toBe(50000);
    expect(q.supplies.at(-1)).toMatchObject({ id: 'delivery', costThb: 300 });
    expect(q.totals.all).toBe(q.totals.materials + q.totals.supplies + q.totals.labor);
  });
});

test('free delivery shows as a delivery line at ฿0, not as no line', () => {
  const q = sampleQuote({ ...base, terms: { minimumLaborThb: 0, deliveryThb: 300, freeDeliveryFromThb: 100 }, scenario: 'normal' });
  expect(q.supplies.at(-1)).toMatchObject({ id: 'delivery', costThb: 0 });
  expect(q.freeDelivery).toBe(true);
});

describe('the tile the sample is laid with', () => {
  const row = (id: string, status: ListingRow['status']) => ({ product: products.find((p) => p.id === id)!, status }) as ListingRow;
  test('one on sale, nearest a 60 × 60; none of the kind = none', () => {
    const sixty = products.find((p) => p.tile.lengthMm === 600 && p.tile.widthMm === 600)!;
    const other = products.find((p) => p.tile.lengthMm !== 600 && p.materialType === sixty.materialType)!;
    expect(sampleProduct([row(other.id, 'live'), row(sixty.id, 'live')], sixty.materialType)!.id).toBe(sixty.id);
    expect(sampleProduct([row(other.id, 'live'), row(sixty.id, 'draft')], sixty.materialType)!.id).toBe(other.id);
    expect(sampleProduct([row(sixty.id, 'live')], 'wall-ceramic')).toBeNull();
  });
});
