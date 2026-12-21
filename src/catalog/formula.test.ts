import { describe, expect, test } from 'vitest';
import { T } from '../text';
import { adhesiveSource, groutSource, MATERIAL_TYPES, resolveFormula } from './formula';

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

describe('the numbers SP can set (design settings)', () => {
  const ceramic = () => type('ceramic').formula;
  test('every kind carries adhesive bands, a grout factor and tile sizes', () => {
    for (const t of MATERIAL_TYPES) {
      expect(t.formula.adhesive.map((b) => b.kg)).toEqual([3, 4, 5]);
      expect(t.formula.groutFactor).toBe(1.7);
      expect(t.formula.sizes).toEqual({ smallMaxMm: 300, largeShortMinMm: 600, largeLongOverMm: 600, upturnMm: 300 });
    }
  });

  test('coats only on paint (2) and plaster (1); roll tiers only on wallpaper', () => {
    expect(MATERIAL_TYPES.filter((t) => t.formula.coats !== undefined).map((t) => [t.id, t.formula.coats])).toEqual([['wall-coat', 2], ['wall-plaster', 1]]);
    expect(MATERIAL_TYPES.filter((t) => t.formula.paperTiers).map((t) => [t.id, t.formula.paperTiers])).toEqual([['wall-roll', [5, 10]]]);
  });

  test('the adhesive line names Weber until SP sets other bands, then SP and the date', () => {
    expect(adhesiveSource(ceramic())).toBe('Weber 4–7 ตร.ม./ถุง 20 กก.');
    const set = { ...ceramic(), adhesive: [{ upToMm: 300, kg: 3.5 }, ...ceramic().adhesive.slice(1)], edited: { adhesive: '2026-12-21' } };
    expect(adhesiveSource(set)).toBe(T.spFigure('2026-12-21'));
    expect(adhesiveSource({ ...set, adhesive: ceramic().adhesive })).toBe('Weber 4–7 ตร.ม./ถุง 20 กก.');
  });

  test('the grout line names Sika until SP sets another factor', () => {
    expect(groutSource(ceramic())).toBe('Sika TDS (L+W)/(L×W)×ร่อง×หนา×1.7');
    expect(groutSource({ ...ceramic(), groutFactor: 2, edited: { grout: '2026-12-21' } })).toBe(T.spFigure('2026-12-21'));
  });
});
