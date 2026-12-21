import { describe, expect, test } from 'vitest';
import { defaultsOf } from '../catalog/settings';
import { T } from '../text';
import { historyValue, isDefault, labelOfField, rowsOf, sampleRolls, settingChange, valueAt, withValue } from './settingsForm';

const ids = (type: string) => rowsOf(type, defaultsOf(type)).map((r) => r.id);

describe('the rows each kind shows: only the numbers its quote uses', () => {
  test('floor tiles: spare, adhesive, grout, waterproofing upturn, tile sizes', () => {
    expect(ids('ceramic')).toEqual(['sparePercent', 'adhesive.0.kg', 'adhesive.0.upToMm', 'adhesive.1.kg', 'adhesive.1.upToMm', 'adhesive.2.kg', 'groutFactor', 'sizes.smallMaxMm', 'sizes.largeShortMinMm', 'sizes.largeLongOverMm', 'sizes.upturnMm']);
  });

  test('wall tiles: the same, no waterproofing', () => {
    expect(ids('wall-ceramic')).not.toContain('sizes.upturnMm');
    expect(ids('wall-ceramic')).toContain('adhesive.1.kg');
  });

  test('paint: spare and coats; wallpaper: spare and the roll tiers; neither has adhesive', () => {
    expect(ids('wall-coat')).toEqual(['sparePercent', 'coats']);
    expect(ids('wall-roll')).toEqual(['sparePercent', 'paperTiers.0', 'paperTiers.1']);
    expect(ids('wall-slat')).toEqual(['sparePercent']);
  });

  test('sizes are shown in cm and kept in mm', () => {
    const r = rowsOf('ceramic', defaultsOf('ceramic')).find((x) => x.id === 'sizes.smallMaxMm')!;
    expect(r.scale).toBe(10);
    expect(settingChange(r, '35', '30')).toEqual({ kind: 'save', value: 350 });
    expect(settingChange(r, '5', '30')).toEqual({ kind: 'bad' });
    expect(settingChange(r, '30', '30')).toEqual({ kind: 'none' });
    expect(settingChange(r, 'abc', '30')).toEqual({ kind: 'bad' });
  });

  test('coats take whole numbers only', () => {
    const r = rowsOf('wall-coat', defaultsOf('wall-coat')).find((x) => x.id === 'coats')!;
    expect(settingChange(r, '1.5', '2')).toEqual({ kind: 'bad' });
    expect(settingChange(r, '3', '2')).toEqual({ kind: 'save', value: 3 });
  });
});

describe('a value by its path', () => {
  test('setting one leaves the others', () => {
    const f = defaultsOf('ceramic');
    const g = withValue(f, 'adhesive.1.kg', 4.5);
    expect(valueAt(g, 'adhesive.1.kg')).toBe(4.5);
    expect(valueAt(g, 'adhesive.0.kg')).toBe(3);
    expect(valueAt(f, 'adhesive.1.kg')).toBe(4);
  });

  test('as it comes, or not', () => {
    expect(isDefault('ceramic', 'adhesive.1.kg', defaultsOf('ceramic'))).toBe(true);
    expect(isDefault('ceramic', 'adhesive.1.kg', withValue(defaultsOf('ceramic'), 'adhesive.1.kg', 4.5))).toBe(false);
  });
});

describe('the history in words', () => {
  test('a kind and what was set', () => {
    expect(labelOfField('wall-coat', 'coats')).toBe(`สีทาผนัง · ${T.admin.settings.rows.coats}`);
    expect(labelOfField('platform', 'quoteValidDays')).toBe(T.admin.settings.rows.validDays);
    expect(labelOfField('wall-slat', 'work.slat.thb')).toBe(`ระแนง · ${T.admin.formulas.work.slat}`);
    expect(labelOfField('ceramic', 'labor.layLarge.source')).toContain(T.admin.settings.source);
  });
});

describe('review 2026-12-21', () => {
  test('history says a size in cm with its unit, as the row shows it', () => {
    expect(historyValue('ceramic', 'sizes.smallMaxMm', '400')).toBe('40 ซม.');
    expect(historyValue('ceramic', 'adhesive.1.kg', '4.5')).toBe('4.5 กก./ตร.ม.');
    expect(historyValue('platform', 'quoteValidDays', '14')).toBe('14 วัน');
    expect(historyValue('ceramic', 'labor.layLarge.source', 'Thai Soung')).toBe('Thai Soung');
    expect(historyValue('ceramic', 'sizes.smallMaxMm', null)).toBe('–');
  });

  test('the wallpaper sample takes one job from each tier, wherever the tiers are', () => {
    expect(sampleRolls([5, 10])).toEqual([5, 10, 11]);
    expect(sampleRolls([10, 20])).toEqual([10, 20, 21]);
    expect(sampleRolls([10, 20]).map((n) => (n <= 10 ? 0 : n <= 20 ? 1 : 2))).toEqual([0, 1, 2]);
  });
});
