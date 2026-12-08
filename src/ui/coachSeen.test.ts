import { expect, test } from 'vitest';
import { coachSeen, markCoachSeen } from './coachSeen';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

test('not seen on a new phone; seen once marked', () => {
  const s = mem();
  expect(coachSeen(s)).toBe(false);
  markCoachSeen(s);
  expect(coachSeen(s)).toBe(true);
});

test('where storage cannot be used it counts as seen (never shown on every visit)', () => {
  const broken = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
  };
  expect(coachSeen(broken)).toBe(true);
  expect(() => markCoachSeen(broken)).not.toThrow();
});
