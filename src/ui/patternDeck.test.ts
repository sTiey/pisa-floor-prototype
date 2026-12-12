import { describe, expect, it } from 'vitest';
import { deckLand, deckLift, deckPlace, patternPic, tileShape } from './PatternStep';

describe('pattern deck', () => {
  it('puts the middle card full size and the others one smaller size, side by side with no overlap, mirrored', () => {
    expect(deckPlace(0)).toMatchObject({ x: 0, scale: 1, opacity: 1 });
    const r1 = deckPlace(1), l1 = deckPlace(-1), r2 = deckPlace(2);
    expect(l1.x).toBe(-r1.x);
    // the side cards are all one size (Tai 2026-12-12: only the middle one bigger)
    expect(r1.scale).toBe(r2.scale);
    expect(r1.scale).toBeLessThan(1);
    const mid = 96, side = mid * r1.scale;
    // a gap between the middle card and the first side card, and between side cards
    expect(r1.x - side / 2).toBeGreaterThan(mid / 2);
    expect(r2.x - side / 2).toBeGreaterThan(r1.x + side / 2);
    // three places off: gone
    expect(deckPlace(3).opacity).toBe(0);
  });

  it('picks the picture set by tile shape, falling back to the planks for a pattern a set lacks', () => {
    expect(tileShape({ lengthMm: 600, widthMm: 600 })).toBe('square');
    expect(tileShape({ lengthMm: 1200, widthMm: 200 })).toBe('plank');
    expect(tileShape({ lengthMm: 1200, widthMm: 600 })).toBe('rect');
    expect(patternPic({ lengthMm: 600, widthMm: 600 }, 'straight', 'diagonal')).toMatch(/square-diagonal\.jpg$/);
    expect(patternPic({ lengthMm: 1200, widthMm: 600 }, 'offset-third', 'along')).toMatch(/plank-offset-third\.jpg$/);
    expect(patternPic({ lengthMm: 1200, widthMm: 600 }, 'offset-half', 'along')).toMatch(/rect-offset-half\.jpg$/);
    // planks have no diagonal picture: the straight one
    expect(patternPic({ lengthMm: 1200, widthMm: 200 }, 'straight', 'diagonal')).toMatch(/plank-straight\.jpg$/);
  });

  it('lifts the middle card with the finger up to where letting go opens, then a third as much', () => {
    expect(deckLift(0)).toBe(0);
    expect(deckLift(30)).toBe(30);
    expect(deckLift(56)).toBe(56);
    expect(deckLift(86)).toBe(66);
  });

  it('lands a swipe on the nearest card, a flick one further, never past the ends (no wrapping)', () => {
    // a swipe left of one card's worth: the next one
    expect(deckLand(1, 5, -80, 0)).toBe(2);
    // a short slow swipe: stays
    expect(deckLand(1, 5, -30, 0)).toBe(1);
    // a short quick flick: one on
    expect(deckLand(1, 5, -30, -0.8)).toBe(2);
    expect(deckLand(1, 5, 30, 0.8)).toBe(0);
    // the ends hold
    expect(deckLand(0, 5, 400, 1)).toBe(0);
    expect(deckLand(4, 5, -400, -1)).toBe(4);
  });
});
