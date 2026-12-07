import { describe, expect, it } from 'vitest';
import { rectRoom } from '../engine/geometry';
import type { Door, Obstacle } from '../engine/types';
import { doorDims, obstacleDims } from './roomDims';

const room = rectRoom(4200, 3400);
const box = { minX: 0, maxX: 4200, minY: 0, maxY: 3400 };

describe('sizes of a selected obstacle on the 3D view', () => {
  const cab: Obstacle = { id: 'k', kind: 'cabinet', x: 600, y: 300, w: 2000, d: 600, tiledUnder: false };

  it('shows width, depth and the distance to the left and front walls', () => {
    const v = Object.fromEntries(obstacleDims(cab, box).map((d) => [d.key, d.valueMm]));
    expect(v).toEqual({ ow: 2000, od: 600, ox: 600, oy: 300 });
  });

  it('a round column has one size, its diameter', () => {
    const keys = obstacleDims({ ...cab, kind: 'column-round', w: 400, d: 400 }, box).map((d) => d.key);
    expect(keys).toEqual(['ow', 'ox', 'oy']);
  });
});

describe('sizes of a selected door', () => {
  it('shows its width and how far it starts from the wall corner', () => {
    const door: Door = { id: 'd', edge: 1, offsetMm: 500, widthMm: 800, otherFloor: false };
    const dims = doorDims(door, room);
    expect(Object.fromEntries(dims.map((d) => [d.key, d.valueMm]))).toEqual({ dw: 800, doff: 500 });
    // drawn on wall 2 (x = 4200), starting 500 mm along it
    const w = dims.find((d) => d.key === 'dw')!;
    expect(w.a).toEqual({ x: 4200, y: 500 });
    expect(w.b).toEqual({ x: 4200, y: 1300 });
  });
});
