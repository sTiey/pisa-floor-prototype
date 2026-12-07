import { describe, expect, it } from 'vitest';
import { press, start, valueOf } from './keypadInput';

const type = (keys: string, decimal = false, from = '420') => [...keys].reduce((s, k) => press(s, k, decimal), start(from));

describe('keypad', () => {
  it('the first key replaces the shown value, later keys append', () => {
    expect(type('35').text).toBe('35');
  });

  it('backspace right away clears the shown value', () => {
    expect(type('⌫').text).toBe('');
  });

  it('backspace after typing removes the last digit', () => {
    expect(type('356⌫').text).toBe('35');
  });

  it('ignores the decimal point when the value is whole centimetres', () => {
    expect(type('4.2').text).toBe('42');
  });

  it('takes one decimal point for areas and angles', () => {
    expect(type('12.5.', true).text).toBe('12.5');
    expect(type('.5', true).text).toBe('0.5');
  });

  it('stops at 6 characters', () => {
    expect(type('12345678').text).toBe('123456');
  });

  it('reads the typed text as a number, or null when empty', () => {
    expect(valueOf(type('87.8', true))).toBe(87.8);
    expect(valueOf(type('⌫'))).toBeNull();
  });
});
