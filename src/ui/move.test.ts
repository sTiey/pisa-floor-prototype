import { describe, expect, it } from 'vitest';
import type { Obstacle } from '../engine/types';
import { moveWithin } from './move';

const col: Obstacle = { id: 'c', kind: 'column', x: 1000, y: 1000, w: 400, d: 400, tiledUnder: false };
const box = { minX: 0, maxX: 4200, minY: 0, maxY: 3400 };

describe('moveWithin', () => {
  it('moves by the drag and snaps to whole centimetres', () => {
    expect(moveWithin(col, 1234.4, 987.6, box)).toMatchObject({ x: 1230, y: 990 });
  });

  it('stops at the walls of the room', () => {
    expect(moveWithin(col, -500, 9000, box)).toMatchObject({ x: 0, y: 3000 });
  });
});
