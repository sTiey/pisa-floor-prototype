import { describe, expect, test } from 'vitest';
import { catalog } from '../catalog/active';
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

describe('the sample of a wall finish: one wall, priced by the shop\'s values', () => {
  const by = (type: string) => products.find((p) => p.materialType === type)!;
  const of = (type: string, over: Partial<Parameters<typeof sampleQuote>[0]> = {}) => sampleQuote({ ...base, product: by(type), formula: demoCatalog.formulas[type], scenario: 'normal', ...over });

  test('each kind is put up at its own rate, with what goes with it', () => {
    const said = (type: string) => { const q = of(type); return [q.labor.map((l) => l.id), q.supplies.map((l) => l.id)]; };
    expect(said('wall-ceramic')).toEqual([['lay', 'grouting'], ['adhesive', 'grout']]);
    expect(said('wall-slat')).toEqual([['slat'], []]);
    expect(said('wall-sheet')).toEqual([['sheet'], ['panel-glue']]);
    expect(said('wall-roll')).toEqual([['paper'], []]);
    expect(said('wall-coat')).toEqual([['paint'], ['primer']]);
    expect(said('wall-plaster')).toEqual([['plaster'], []]);
    expect(of('wall-slat').areaM2).toBeCloseTo(10.4, 3);
  });

  test('tiles half way up show the strip along their top', () => {
    expect(of('wall-ceramic', { scenario: 'half' }).supplies.map((l) => l.id)).toContain('corner');
  });

  test('a rate, a supply or the terms of the shop\'s own show in it, and nothing of them stays behind', () => {
    const was = catalog();
    const formula = resolveFormula(demoCatalog.formulas['wall-roll'], { work: { paperFew: 2000 } }, '');
    expect(of('wall-roll', { formula }).totals.labor).toBe(2000);
    const q = of('wall-slat', { terms: { minimumLaborThb: 9000, deliveryThb: 500, freeDeliveryFromThb: 1 } });
    expect(q.totals.labor).toBe(9000);
    expect(q.supplies).toEqual([expect.objectContaining({ id: 'delivery', costThb: 0 })]);
    expect(q.freeDelivery).toBe(true);
    expect(catalog()).toBe(was);
  });
});

test('the design settings sample: the demo shop\'s floor tile nearest 60 × 60, and one of each wall kind', async () => {
  const { demoCatalog } = await import('../catalog/demo');
  const { nearestSample } = await import('./sampleQuote');
  const p = nearestSample(demoCatalog.products, 'ceramic')!;
  const off = (x: typeof p) => Math.abs(x.tile.lengthMm - 600) + Math.abs(x.tile.widthMm - 600);
  expect(demoCatalog.products.filter((x) => x.materialType === 'ceramic').every((x) => off(x) >= off(p))).toBe(true);
  for (const t of ['wall-ceramic', 'wall-slat', 'wall-sheet', 'wall-roll', 'wall-coat', 'wall-plaster']) expect(nearestSample(demoCatalog.products, t)?.materialType, t).toBe(t);
});
