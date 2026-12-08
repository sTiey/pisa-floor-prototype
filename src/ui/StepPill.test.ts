import { describe, expect, test } from 'vitest';
import { stepAt } from './StepPill';

describe('the step under a finger on the bar', () => {
  test('a bar 300 px wide from x = 100 in three parts', () => {
    expect(stepAt(110, 100, 300, 3)).toBe(0);
    expect(stepAt(199, 100, 300, 3)).toBe(0);
    expect(stepAt(200, 100, 300, 3)).toBe(1);
    expect(stepAt(399, 100, 300, 3)).toBe(2);
  });
  test('a finger slid past either end stays on the first or the last step', () => {
    expect(stepAt(20, 100, 300, 3)).toBe(0);
    expect(stepAt(900, 100, 300, 3)).toBe(2);
  });
  test('no width yet: the first step', () => {
    expect(stepAt(50, 0, 0, 3)).toBe(0);
  });
});
