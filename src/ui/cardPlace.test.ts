import { expect, test } from 'vitest';
import { placeCard, roomAnchor } from './cardPlace';

const view = { W: 360, H: 780, top: 60, bottom: 120 };
const card = { w: 200, h: 110 };

test('goes on the side the arrow points out to', () => {
  expect(placeCard({ at: { x: 100, y: 300, dx: 1, dy: 0 }, card, view })).toMatchObject({ side: 'right', x: 128 });
});

test('near the right screen edge it goes above or below, sliding sideways, tail still on the arrow', () => {
  const p = placeCard({ at: { x: 330, y: 300, dx: 1, dy: 0 }, card, view })!;
  expect(['below', 'above']).toContain(p.side);
  expect(p.x).toBe(360 - 8 - 200);
  expect(p.tail).toBe(330 - p.x);
});

test('keeps the side it had while that still fits', () => {
  expect(placeCard({ at: { x: 100, y: 300, dx: 0, dy: 1 }, card, view, keep: 'right' })!.side).toBe('right');
});

test('no anchor: no card', () => {
  expect(placeCard({ at: null, card, view })).toBeNull();
});

test('a room card rides above its pin, tail on the pin, like the other cards (Tai 2026-12-08)', () => {
  const p = placeCard({ at: { x: 180, y: 400, dx: 0, dy: -1 }, card, view })!;
  expect(p).toMatchObject({ side: 'above', x: 80, y: 400 - 28 - 110 });
  expect(p.tail).toBe(100);
});

test('a room anchor is the point deepest inside the floor: inside an L, never in its notch', () => {
  // an L: 4 x 4 m less its top-right 2 x 2 m
  const L = [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 2000 }, { x: 2000, y: 2000 }, { x: 2000, y: 4000 }, { x: 0, y: 4000 }];
  const p = roomAnchor(L, []);
  expect(p.x < 2000 || p.y < 2000).toBe(true);
  expect(p.x).toBeGreaterThan(0);
  expect(p.y).toBeGreaterThan(0);
});
