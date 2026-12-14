import { describe, expect, test } from 'vitest';
import { priceChange, readSpare } from './listPrice';

describe('what leaving the price field does (UX review 2026-12-14: Enter re-opened the field with the old price and saved it back)', () => {
  test('nothing typed differently: nothing saved, whatever the row says now', () => {
    expect(priceChange('587', '587')).toEqual({ kind: 'none' });
    expect(priceChange(' 587 ', '587')).toEqual({ kind: 'none' });
  });

  test('a new price above 0: saved', () => {
    expect(priceChange('599', '587')).toEqual({ kind: 'save', value: 599 });
    expect(priceChange('1,290', '587')).toEqual({ kind: 'save', value: 1290 });
  });

  test('blank, 0 or below: refused', () => {
    expect(priceChange('0', '587')).toEqual({ kind: 'bad' });
    expect(priceChange('', '587')).toEqual({ kind: 'bad' });
    expect(priceChange('-5', '587')).toEqual({ kind: 'bad' });
  });
});

describe('a spare % for one product', () => {
  test("blank: back to the shop's figure", () => {
    expect(readSpare('')).toEqual({ ok: true, value: null });
  });

  test('0 to 30: kept', () => {
    expect(readSpare('8')).toEqual({ ok: true, value: 8 });
    expect(readSpare('0')).toEqual({ ok: true, value: 0 });
    expect(readSpare('30')).toEqual({ ok: true, value: 30 });
  });

  test('above 30, below 0 or not a number: refused, never cut down quietly', () => {
    expect(readSpare('50')).toEqual({ ok: false });
    expect(readSpare('-1')).toEqual({ ok: false });
    expect(readSpare('abc')).toEqual({ ok: false });
  });
});
