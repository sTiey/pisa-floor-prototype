import { describe, expect, it } from 'vitest';
import { rectRoom } from '../engine/geometry';
import type { Door } from '../engine/types';
import { wallSpans } from './wallSpans';

const room = rectRoom(4200, 3400);
const door = (edge: number, offsetMm: number, widthMm: number): Door => ({ id: `d${edge}${offsetMm}`, edge, offsetMm, widthMm, otherFloor: false });

describe('wallSpans (solid stretches of each wall, doors cut out)', () => {
  it('a wall without doors is one stretch, its whole length', () => {
    expect(wallSpans(room, [])[0]).toEqual([{ wall: 0, from: 0, to: 4200 }]);
  });

  it('a door splits its wall into the bits on either side', () => {
    expect(wallSpans(room, [door(1, 500, 800)])[1]).toEqual([
      { wall: 1, from: 0, to: 500 },
      { wall: 1, from: 1300, to: 3400 },
    ]);
  });

  it('a door hanging past the wall end is pulled back onto the wall', () => {
    expect(wallSpans(room, [door(0, 3800, 800)])[0]).toEqual([{ wall: 0, from: 0, to: 3400 }]);
  });

  it('two doors on one wall leave three stretches', () => {
    expect(wallSpans(room, [door(2, 2000, 800), door(2, 200, 800)])[2].map((s) => [s.from, s.to])).toEqual([
      [0, 200],
      [1000, 2000],
      [2800, 4200],
    ]);
  });
});
