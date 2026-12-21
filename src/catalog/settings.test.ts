import { describe, expect, test } from 'vitest';
import { MATERIAL_TYPES, type FormulaSet } from './formula';
import { changedFields, checkFormula, checkPlatform, defaultsOf, mergeFormula, PLATFORM_DEFAULTS, validUntil, type EditableFormula } from './settings';

const stored = (id: string): FormulaSet => MATERIAL_TYPES.find((t) => t.id === id)!.formula;
const edit = (id: string, change: (f: EditableFormula) => void): EditableFormula => {
  const f = structuredClone(defaultsOf(id));
  change(f);
  return f;
};
const refused = (id: string, change: (f: EditableFormula) => void) => expect(checkFormula(edit(id, change), stored(id))).not.toBeNull();

describe('checkFormula: what SP may set', () => {
  test('every kind as it comes passes', () => {
    for (const t of MATERIAL_TYPES) expect(checkFormula(defaultsOf(t.id), t.formula)).toBeNull();
  });

  test('numbers out of range are refused', () => {
    refused('ceramic', (f) => (f.sparePercent = 31));
    refused('ceramic', (f) => (f.adhesive[0].kg = 0.4));
    refused('ceramic', (f) => (f.groutFactor = 3.1));
    refused('ceramic', (f) => (f.sizes.upturnMm = -1));
    refused('ceramic', (f) => (f.labor.diagonal.thb = 101));
    refused('ceramic', (f) => (f.labor.layCeramic.thb = 100_001));
    refused('wall-slat', (f) => (f.work!.slat!.thb = 5001));
    refused('wall-roll', (f) => (f.work!.paperFew!.thb = 50_001));
    refused('wall-coat', (f) => (f.coats = 0));
    refused('wall-coat', (f) => (f.coats = 1.5));
  });

  test('numbers out of order are refused', () => {
    refused('ceramic', (f) => (f.adhesive = [{ upToMm: 600, kg: 3 }, { upToMm: 300, kg: 4 }, { upToMm: null, kg: 5 }]));
    refused('ceramic', (f) => (f.adhesive = [{ upToMm: 300, kg: 3 }, { upToMm: null, kg: 5 }]));
    refused('ceramic', (f) => (f.adhesive[2].upToMm = 900));
    refused('ceramic', (f) => (f.sizes.smallMaxMm = 700));
    refused('wall-roll', (f) => (f.paperTiers = [10, 5]));
    refused('wall-roll', (f) => (f.paperTiers = [5.5, 10]));
  });

  test('a field the kind does not have cannot be added, nor one it has taken away', () => {
    refused('ceramic', (f) => (f.coats = 2));
    refused('ceramic', (f) => (f.work = { slat: stored('wall-slat').work!.slat! }));
    refused('wall-coat', (f) => delete f.coats);
    refused('ceramic', (f) => delete (f.labor as Partial<typeof f.labor>).skirting);
  });

  test('a rate keeps its unit, a source is said in 1–200 letters, a date is a date', () => {
    refused('ceramic', (f) => (f.labor.layLarge.unit = 'm'));
    refused('ceramic', (f) => (f.labor.layLarge.source = ''));
    refused('ceramic', (f) => (f.labor.layLarge.source = 'x'.repeat(201)));
    refused('ceramic', (f) => (f.labor.layLarge.seen = '21/12/2026'));
  });
});

describe('checkPlatform', () => {
  test('a quote holds 1 to 90 whole days', () => {
    expect(checkPlatform(PLATFORM_DEFAULTS)).toBeNull();
    expect(checkPlatform({ quoteValidDays: 30 })).toBeNull();
    for (const d of [0, 91, 7.5]) expect(checkPlatform({ quoteValidDays: d })).not.toBeNull();
  });
});

describe('mergeFormula', () => {
  test('waste by pattern stays as stored, even when a request slips one in', () => {
    const sneaky = { ...defaultsOf('ceramic'), wastePercent: { straight: 99 } } as EditableFormula;
    expect(mergeFormula(stored('ceramic'), sneaky, '2026-12-21').wastePercent).toEqual(stored('ceramic').wastePercent);
  });

  test('the grout date moves only when the grout factor does; a changed rate is dated today', () => {
    const was = stored('ceramic');
    expect(mergeFormula(was, defaultsOf('ceramic'), '2026-12-21').edited).toBeUndefined();
    const m = mergeFormula(was, edit('ceramic', (f) => {
      f.groutFactor = 2;
      f.labor.layCeramic.thb = 350;
    }), '2026-12-21');
    expect(m.edited).toEqual({ grout: '2026-12-21' });
    expect(m.labor.layCeramic.seen).toBe('2026-12-21');
    expect(m.labor.layPorcelain.seen).toBe(was.labor.layPorcelain.seen);
  });

  test('a floor rate SP changes leaves the wall tiles\' rate where it was', () => {
    const floor = mergeFormula(stored('ceramic'), edit('ceramic', (f) => (f.labor.layCeramic.thb = 350)), '2026-12-21');
    expect(floor.labor.layCeramic.thb).toBe(350);
    expect(stored('wall-ceramic').labor.layCeramic.thb).toBe(400);
  });
});

describe('changedFields: one history row a value', () => {
  test('the middle adhesive band 4 → 4.5 is one row', () => {
    const before = { types: { ceramic: defaultsOf('ceramic') }, platform: PLATFORM_DEFAULTS };
    const after = { types: { ceramic: edit('ceramic', (f) => (f.adhesive[1].kg = 4.5)) }, platform: PLATFORM_DEFAULTS };
    expect(changedFields(before, after)).toEqual([{ entityId: 'ceramic', field: 'adhesive.1.kg', before: '4', after: '4.5' }]);
  });

  test('nothing changed, nothing logged; the platform logs under its own name', () => {
    const s = { types: { ceramic: defaultsOf('ceramic') }, platform: PLATFORM_DEFAULTS };
    expect(changedFields(s, s)).toEqual([]);
    expect(changedFields(s, { ...s, platform: { quoteValidDays: 14 } })).toEqual([{ entityId: 'platform', field: 'quoteValidDays', before: '7', after: '14' }]);
  });
});

describe('validUntil', () => {
  test('a quote made today holds the days set', () => {
    const today = new Date(2026, 11, 21);
    expect(validUntil(today, 7).getDate()).toBe(28);
    expect(validUntil(today, 14).getMonth()).toBe(0);
  });
});
