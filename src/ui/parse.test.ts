import { describe, expect, test } from 'vitest';
import { parseLength } from './parse';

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
