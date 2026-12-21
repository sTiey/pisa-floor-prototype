import { describe, expect, test } from 'vitest';
import { LABOR_RATES, type LaborKey } from '../engine/labor';
import { demoCatalog } from '../catalog/demo';
import { MATERIAL_TYPES } from '../catalog/formula';
import { T } from '../text';
import { coverChange, LABOR_GROUPS, laborKeysOf, LAY_GRID, layKeyOf, lengthChange, moneyChange, nameChange, rateChange, removeAccessory, removeWallSupply, rowsFor, setAccessory, setRate, setSpare, setWallSupply, setWork, sizeChange, sizeClash, suppliesFor, supplyPriceChange, whenOf, workLabelOf, workRowsFor, workWhenOf } from './formulaForm';

const ceramic = MATERIAL_TYPES.find((t) => t.id === 'ceramic')!;

describe('the shop\'s rates on top of the platform\'s', () => {
  test('every labour line of the type is a row, with its default and source', () => {
    const rows = rowsFor(ceramic);
    expect(rows.map((r) => r.key).sort()).toEqual(Object.keys(LABOR_RATES).sort());
    const lay = rows.find((r) => r.key === 'layPorcelain')!;
    expect(lay.base.thb).toBe(425);
    expect(lay.value).toBeUndefined();
  });

  test('the four laying rates say which tiles they are for', () => {
    const labels = rowsFor(ceramic).filter((r) => LAY_GRID.some((g) => g.small === r.key || g.big === r.key)).map((r) => r.label);
    expect(labels).toHaveLength(4);
    expect(new Set(labels).size).toBe(4);
    expect(labels).toContain('ค่าปูกระเบื้อง เซรามิก แผ่นยาวไม่เกิน 30 ซม.');
  });

  test('a shop value set, then taken back to the default', () => {
    const o = setRate(undefined, 'layPorcelain', 500, '2026-12-14');
    expect(o).toEqual({ labor: { layPorcelain: 500 }, seen: '2026-12-14' });
    expect(rowsFor(ceramic, o).find((r) => r.key === 'layPorcelain')!.value).toBe(500);
    expect(setRate(o, 'layPorcelain', undefined, '2026-12-14').labor).toEqual({});
  });

  test('the shop\'s spare %', () => {
    expect(setSpare(undefined, 8).sparePercent).toBe(8);
    expect(setSpare({ sparePercent: 8 }, undefined).sparePercent).toBeUndefined();
  });
});

describe('the page lays every labour line out once', () => {
  test('the laying grid and the groups hold each labour line exactly once', () => {
    const placed = [...LAY_GRID.flatMap((r) => [r.small, r.big]), ...LABOR_GROUPS.flatMap((g) => g.keys)];
    expect([...placed].sort()).toEqual(Object.keys(LABOR_RATES).sort());
    expect(new Set(placed).size).toBe(placed.length);
  });

  test('the grid: ceramic and porcelain, a tile up to 30 cm long and a longer one', () => {
    expect(LAY_GRID).toEqual([
      { row: 'ceramic', small: 'layCeramicSmall', big: 'layCeramic' },
      { row: 'porcelain', small: 'layPorcelainSmall', big: 'layPorcelain' },
    ]);
  });

  test('a tile is charged the laying rate of its cell', () => {
    expect(layKeyOf({ lengthMm: 300 }, false)).toBe('layCeramicSmall');
    expect(layKeyOf({ lengthMm: 600 }, false)).toBe('layCeramic');
    expect(layKeyOf({ lengthMm: 300 }, true)).toBe('layPorcelainSmall');
    expect(layKeyOf({ lengthMm: 1200 }, true)).toBe('layPorcelain');
  });

  test('every line outside the grid says when the quote charges it', () => {
    for (const k of LABOR_GROUPS.flatMap((g) => g.keys) as LaborKey[]) expect(whenOf(k, MATERIAL_TYPES[0].formula), k).toBeTruthy();
    expect(whenOf('waterproof', { ...MATERIAL_TYPES[0].formula, sizes: { ...MATERIAL_TYPES[0].formula.sizes, upturnMm: 500 } })).toContain('50 ซม.');
  });
});

describe('typing a rate', () => {
  test('a number different from what the field opened with is saved', () => {
    expect(rateChange('350', '325', false)).toEqual({ kind: 'save', value: 350 });
    expect(rateChange(' 1,250 ', '325', true)).toEqual({ kind: 'save', value: 1250 });
  });

  test('0 is a rate (the shop does not charge the line)', () => {
    expect(rateChange('0', '75', false)).toEqual({ kind: 'save', value: 0 });
  });

  test('the same number again saves nothing', () => {
    expect(rateChange('325', '325', false)).toEqual({ kind: 'none' });
  });

  test('blank takes the shop\'s own rate back to the standard one; blank on a standard rate does nothing', () => {
    expect(rateChange('', '350', true)).toEqual({ kind: 'save', value: null });
    expect(rateChange('  ', '325', false)).toEqual({ kind: 'none' });
  });

  test('below 0, above the cap, or not a number is refused', () => {
    expect(rateChange('-5', '325', false).kind).toBe('bad');
    expect(rateChange('abc', '325', false).kind).toBe('bad');
    expect(rateChange('101', '15', false, 100).kind).toBe('bad');
    expect(rateChange('31', '5', false, 30).kind).toBe('bad');
    expect(rateChange('30', '5', false, 30)).toEqual({ kind: 'save', value: 30 });
  });
});

describe('typing an amount where 0 means none (minimum labour, delivery)', () => {
  test('blank or 0 is none', () => {
    expect(moneyChange('', '300')).toEqual({ kind: 'save', value: 0 });
    expect(moneyChange('0', '300')).toEqual({ kind: 'save', value: 0 });
  });
  test('a field opened on none, left blank, saves nothing', () => {
    expect(moneyChange('', '')).toEqual({ kind: 'none' });
  });
  test('an amount is saved; below 0 or not a number is refused', () => {
    expect(moneyChange('2,500', '')).toEqual({ kind: 'save', value: 2500 });
    expect(moneyChange('-1', '').kind).toBe('bad');
    expect(moneyChange('x', '').kind).toBe('bad');
  });
});

describe('a supply\'s name and size', () => {
  test('a name is kept trimmed; blank is refused', () => {
    expect(nameChange('  กาวซีเมนต์ ตราช้าง ', 'กาว')).toEqual({ kind: 'save', value: 'กาวซีเมนต์ ตราช้าง' });
    expect(nameChange('', 'กาว').kind).toBe('bad');
    expect(nameChange('กาว', 'กาว')).toEqual({ kind: 'none' });
  });

  test('a bag size in kg: above 0, up to 100', () => {
    expect(sizeChange('25', '20')).toEqual({ kind: 'save', value: 25 });
    expect(sizeChange('0', '20').kind).toBe('bad');
    expect(sizeChange('120', '20').kind).toBe('bad');
  });

  test('a strip\'s length typed in metres is kept in millimetres; 0.3 to 6 m', () => {
    expect(lengthChange('2.4', '2.4')).toEqual({ kind: 'none' });
    expect(lengthChange('3', '2.4')).toEqual({ kind: 'save', value: 3000 });
    expect(lengthChange('2.45', '2.4')).toEqual({ kind: 'save', value: 2450 });
    expect(lengthChange('0.2', '2.4').kind).toBe('bad');
    expect(lengthChange('7', '2.4').kind).toBe('bad');
  });

  test('one supply changed, the others kept, in the quote\'s order', () => {
    const list = [
      { kind: 'grout' as const, name: 'ยาแนว', unit: 'kg' as const, priceThb: 60 },
      { kind: 'adhesive' as const, name: 'กาว', unit: 'bag' as const, bagKg: 20, priceThb: 250 },
    ];
    const next = setAccessory({ accessories: list, groutColors: [] }, 'grout', { priceThb: 70 });
    expect(next.accessories.map((a) => [a.kind, a.priceThb])).toEqual([
      ['adhesive', 250],
      ['grout', 70],
    ]);
    // a supply the shop had none of starts from its name and unit
    const added = setAccessory({ accessories: list, groutColors: [] }, 'skirting', { priceThb: 120 });
    expect(added.accessories.find((a) => a.kind === 'skirting')).toMatchObject({ unit: 'piece', lengthMm: 2400, priceThb: 120 });
  });
});

describe('selling a supply or not', () => {
  test('a price above 0 sells it; blank on one sold stops selling it (null); blank on one not sold does nothing', () => {
    expect(supplyPriceChange('250', '')).toEqual({ kind: 'save', value: 250 });
    expect(supplyPriceChange('', '250')).toEqual({ kind: 'save', value: null });
    expect(supplyPriceChange('', '')).toEqual({ kind: 'none' });
    expect(supplyPriceChange('0', '250').kind).toBe('bad');
    expect(supplyPriceChange('-3', '250').kind).toBe('bad');
  });

  test('stopping one takes it out of the quote, the others stay', () => {
    const s = { accessories: [{ kind: 'grout' as const, name: 'ยาแนว', unit: 'kg' as const, priceThb: 60 }, { kind: 'transition' as const, name: 'ตัวจบ', unit: 'piece' as const, lengthMm: 2400, priceThb: 149 }], groutColors: [] };
    expect(removeAccessory(s, 'transition').accessories.map((a) => a.kind)).toEqual(['grout']);
  });
});

describe('a supply\'s name that says another size than it is', () => {
  test('a bag named 20 kg set to 5 kg is caught; the same size, or a name with no size, is not', () => {
    expect(sizeClash({ kind: 'adhesive', name: 'กาวซีเมนต์ 20 กก.', unit: 'bag', bagKg: 5, priceThb: 1 })).toBe('20 กก.');
    expect(sizeClash({ kind: 'adhesive', name: 'กาวซีเมนต์ 20 กก.', unit: 'bag', bagKg: 20, priceThb: 1 })).toBeNull();
    expect(sizeClash({ kind: 'adhesive', name: 'จระเข้ เงิน', unit: 'bag', bagKg: 25, priceThb: 1 })).toBeNull();
  });
  test('a strip named 2.4 m set to 3 m is caught', () => {
    expect(sizeClash({ kind: 'skirting', name: 'บัวพื้น ยาว 2.4 ม.', unit: 'piece', lengthMm: 3000, priceThb: 1 })).toBe('2.4 ม.');
    expect(sizeClash({ kind: 'skirting', name: 'บัวพื้น ยาว 2.4 ม.', unit: 'piece', lengthMm: 2400, priceThb: 1 })).toBeNull();
  });
});

describe('wall finishes on the page (2026-12-19)', () => {
  const type = (id: string) => MATERIAL_TYPES.find((t) => t.id === id)!;
  test('every kind has a rate with words for it, or the tiles\' own', () => {
    for (const t of MATERIAL_TYPES.filter((x) => x.formula.work)) {
      const rows = workRowsFor(t);
      expect(rows.length).toBeGreaterThan(0);
      for (const r of rows) expect([r.label, workWhenOf(r.key, t.formula), T.admin.formulas.perUnit[r.unit]].every(Boolean), r.key).toBe(true);
    }
    expect(laborKeysOf('always', 'wall-ceramic')).toEqual(['grouting']);
    expect(laborKeysOf('special', 'wall-ceramic')).not.toContain('waterproof');
  });
  test('a rate of the shop\'s own, and back', () => {
    const own = setWork(undefined, 'slat', 350, '2026-12-19');
    expect(workRowsFor(type('wall-slat'), own)[0].value).toBe(350);
    expect(workRowsFor(type('wall-slat'), setWork(own, 'slat', undefined, '2026-12-19'))[0].value).toBeUndefined();
  });
  test('what is sold with each kind; one changed is the shop\'s own figure, one taken off leaves the quote', () => {
    expect(suppliesFor('wall-sheet')).toEqual({ tiles: [], walls: ['panel-glue'], groutColors: false });
    const s = demoCatalog.supplies;
    const dearer = setWallSupply(s, 'primer', { priceThb: 400 });
    expect(dearer.walls!.find((w) => w.kind === 'primer')).toMatchObject({ priceThb: 400, covers: 30, source: T.admin.formulas.ownFigure });
    expect(removeWallSupply(dearer, 'primer').walls!.map((w) => w.kind)).toEqual(['corner', 'panel-glue']);
    expect(coverChange('0', '30')).toEqual({ kind: 'bad' });
    expect(coverChange('25', '30')).toEqual({ kind: 'save', value: 25 });
  });
});

test('wallpaper rows name the roll tiers the set has', () => {
  const roll = MATERIAL_TYPES.find((t) => t.id === 'wall-roll')!;
  expect(workRowsFor(roll).map((r) => r.label)).toEqual(['ติดวอลเปเปอร์ 1–5 ม้วน', 'ติดวอลเปเปอร์ 6–10 ม้วน', 'ติดวอลเปเปอร์เกิน 10 ม้วน']);
  const set = { ...roll, formula: { ...roll.formula, paperTiers: [4, 12] as [number, number] } };
  expect(workRowsFor(set).map((r) => r.label)).toEqual(['ติดวอลเปเปอร์ 1–4 ม้วน', 'ติดวอลเปเปอร์ 5–12 ม้วน', 'ติดวอลเปเปอร์เกิน 12 ม้วน']);
  expect(workLabelOf('paperSome', set.formula)).toBe('ติดวอลเปเปอร์ 5–12 ม้วน');
});

test('the large-tile line names the sizes the set has (review 2026-12-21)', () => {
  const f = MATERIAL_TYPES[0].formula;
  expect(whenOf('layLarge', f)).toContain('60 ซม.');
  const set = { ...f, sizes: { ...f.sizes, largeShortMinMm: 800, largeLongOverMm: 900 } };
  expect(whenOf('layLarge', set)).toContain('80 ซม.');
  expect(whenOf('layLarge', set)).toContain('90 ซม.');
});
