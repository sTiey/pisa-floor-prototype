import { describe, expect, test } from 'vitest';
import { T } from '../text';
import { MATERIAL_TYPES, resolveFormula } from './formula';

const type = (id: string) => MATERIAL_TYPES.find((t) => t.id === id)!;

describe('formula sets per material type', () => {
  test('ceramic carries today\'s labour rates and waste', () => {
    const f = type('ceramic').formula;
    expect(f.labor.layPorcelain.thb).toBe(425);
    expect(f.sparePercent).toBe(5);
    expect(f.wastePercent.herringbone).toBe(18);
    expect(f.diagonalExtraWaste).toBe(5);
  });

  test('wall tiles: 5% spare like a floor, laying 75 dearer than on a floor', () => {
    const t = type('wall-ceramic');
    expect(t.usedOn).toBe('wall');
    expect(t.formula.sparePercent).toBe(5);
    expect(t.formula.labor.layCeramic.thb).toBe(400);
    expect(t.formula.labor.grouting.thb).toBe(type('ceramic').formula.labor.grouting.thb);
  });

  test('a shop rate replaces the default and says whose it is', () => {
    const base = type('ceramic').formula;
    const f = resolveFormula(base, { labor: { layPorcelain: 500 }, seen: '2026-12-14' }, 'TK Homebase');
    expect(f.labor.layPorcelain).toEqual({ thb: 500, unit: 'm2', source: T.shopRate('TK Homebase'), seen: '2026-12-14' });
    expect(f.labor.grouting).toEqual(base.labor.grouting);
  });

  test('a shop spare % replaces the default; no overrides = the default', () => {
    const base = type('ceramic').formula;
    expect(resolveFormula(base, { sparePercent: 8 }, 'x').sparePercent).toBe(8);
    expect(resolveFormula(base, undefined, 'x')).toEqual(base);
  });
});
