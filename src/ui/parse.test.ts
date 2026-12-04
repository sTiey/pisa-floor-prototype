import { describe, expect, test } from 'vitest';
import { parseLength, parseShort } from './parse';

describe('parseLength (mm from what a person types)', () => {
  test('420 is centimetres', () => expect(parseLength('420')).toBe(4200));
  test('4.20 and 4.2 are metres', () => {
    expect(parseLength('4.20')).toBe(4200);
    expect(parseLength('4.2')).toBe(4200);
  });
  test('a Thai keyboard comma works as the decimal point', () => expect(parseLength('4,20')).toBe(4200));
  test('zero, negative and words are rejected', () => {
    expect(parseLength('0')).toBeNull();
    expect(parseLength('-5')).toBeNull();
    expect(parseLength('abc')).toBeNull();
    expect(parseLength('')).toBeNull();
  });
});

describe('parseShort (offsets and small sizes: whole numbers are cm)', () => {
  test('20 is 20 cm and 150 is 150 cm', () => {
    expect(parseShort('20')).toBe(200);
    expect(parseShort('150')).toBe(1500);
  });
  test('a decimal is metres', () => expect(parseShort('1.5')).toBe(1500));
  test('zero is allowed, negative and words are not', () => {
    expect(parseShort('0')).toBe(0);
    expect(parseShort('0.00')).toBe(0);
    expect(parseShort('-5')).toBeNull();
    expect(parseShort('abc')).toBeNull();
  });
});
