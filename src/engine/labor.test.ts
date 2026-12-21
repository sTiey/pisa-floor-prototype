import { describe, expect, test } from 'vitest';
import { estimateLabor, LABOR_RATES, LABOR_SIZES } from './labor';

const base = {
  areaM2: 12,
  perimeterM: 14,
  skirtingM: 0,
  tile: { lengthMm: 600, widthMm: 600 },
  rectified: true,
  pattern: 'straight' as const,
  angleDeg: 0,
  floor: 'flat' as const,
  wet: false,
};
const ids = (l: ReturnType<typeof estimateLabor>) => l.map((x) => x.id);

describe('estimateLabor', () => {
  test('a flat floor gets laying and grouting only', () => {
    const l = estimateLabor(base);
    expect(ids(l)).toEqual(['lay', 'grouting']);
    expect(l[0].rateThb).toBe(LABOR_RATES.layPorcelain.thb);
    expect(l[0].costThb).toBe(12 * LABOR_RATES.layPorcelain.thb);
  });

  test('an uneven floor adds a sand-cement bed', () => {
    expect(ids(estimateLabor({ ...base, floor: 'uneven' }))).toContain('screed');
  });

  test('removing old tiles adds removal and a new bed', () => {
    const i = ids(estimateLabor({ ...base, floor: 'remove' }));
    expect(i).toContain('remove');
    expect(i).toContain('screed');
  });

  test('laying over old tiles adds neither', () => {
    const i = ids(estimateLabor({ ...base, floor: 'overlay' }));
    expect(i).not.toContain('remove');
    expect(i).not.toContain('screed');
  });

  test('a wet room waterproofs the floor plus 30 cm up the walls', () => {
    const l = estimateLabor({ ...base, wet: true });
    const wp = l.find((x) => x.id === 'waterproof')!;
    expect(wp.qty).toBeCloseTo(12 + 14 * 0.3, 9);
    expect(l.find((x) => x.id === 'waterproofMaterial')!.qty).toBeCloseTo(16.2, 9);
  });

  test('herringbone and diagonal laying cost more', () => {
    expect(ids(estimateLabor({ ...base, pattern: 'herringbone', tile: { lengthMm: 1200, widthMm: 200 } }))).toContain('herringbone');
    const d = estimateLabor({ ...base, angleDeg: 45 }).find((x) => x.id === 'diagonal')!;
    expect(d.costThb).toBeCloseTo(12 * LABOR_RATES.layPorcelain.thb * (LABOR_RATES.diagonal.thb / 100), 9);
  });

  test('a 60x120 tile adds the large-tile rate', () => {
    expect(ids(estimateLabor({ ...base, tile: { lengthMm: 1200, widthMm: 600 } }))).toContain('layLarge');
    expect(ids(estimateLabor({ ...base, tile: { lengthMm: 800, widthMm: 800 } }))).toContain('layLarge');
  });

  test('a long narrow plank is not a large tile, nor is 60x60 (Tai 2026-12-09: a 15x90 wood plank was charged it)', () => {
    expect(ids(estimateLabor({ ...base, tile: { lengthMm: 900, widthMm: 150 } }))).not.toContain('layLarge');
    expect(ids(estimateLabor({ ...base, tile: { lengthMm: 1200, widthMm: 200 } }))).not.toContain('layLarge');
    expect(ids(estimateLabor({ ...base, tile: { lengthMm: 600, widthMm: 600 } }))).not.toContain('layLarge');
  });

  test('small and pressed ceramic tiles use their own laying rate', () => {
    expect(estimateLabor({ ...base, tile: { lengthMm: 300, widthMm: 300 } })[0].rateThb).toBe(LABOR_RATES.layPorcelainSmall.thb);
    expect(estimateLabor({ ...base, rectified: false, tile: { lengthMm: 400, widthMm: 400 } })[0].rateThb).toBe(LABOR_RATES.layCeramic.thb);
  });

  test('skirting is priced per metre', () => {
    const s = estimateLabor({ ...base, skirtingM: 13.2 }).find((x) => x.id === 'skirting')!;
    expect(s.qty).toBe(13.2);
    expect(s.costThb).toBeCloseTo(13.2 * LABOR_RATES.skirting.thb, 9);
  });
});

describe('tile sizes and the upturn come in as parameters (design settings)', () => {
  const tile400 = { ...base, tile: { lengthMm: 400, widthMm: 400 } };
  test('a 40 cm tile is a big one by default, a small one when small reaches 40 cm', () => {
    expect(estimateLabor(tile400)[0].rateThb).toBe(LABOR_RATES.layPorcelain.thb);
    expect(estimateLabor(tile400, LABOR_RATES, { ...LABOR_SIZES, smallMaxMm: 400 })[0].rateThb).toBe(LABOR_RATES.layPorcelainSmall.thb);
  });

  test('60 x 120 is large by default, not when large starts at 80 cm', () => {
    const t = { ...base, tile: { lengthMm: 1200, widthMm: 600 } };
    expect(ids(estimateLabor(t))).toContain('layLarge');
    expect(ids(estimateLabor(t, LABOR_RATES, { ...LABOR_SIZES, largeShortMinMm: 800 }))).not.toContain('layLarge');
  });

  test('waterproofing runs up the walls by the upturn set', () => {
    const wet = { ...base, areaM2: 10, perimeterM: 10, wet: true };
    expect(estimateLabor(wet).find((l) => l.id === 'waterproof')!.qty).toBeCloseTo(13);
    expect(estimateLabor(wet, LABOR_RATES, { ...LABOR_SIZES, upturnMm: 600 }).find((l) => l.id === 'waterproof')!.qty).toBeCloseTo(16);
  });
});
