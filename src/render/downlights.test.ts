import { describe, expect, it } from 'vitest';
import { pointInPolygon } from '../engine/geometry';
import type { Polygon } from '../engine/types';
import { CLEAR_MM, downlights, floorLight, MAX_PER_ROOM, roomAt, roomLights, roomMap } from './downlights';

const box = (x: number, y: number, w: number, d: number): Polygon => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + d },
  { x, y: y + d },
];

describe('downlights', () => {
  it('a 4 x 3 m room gets 3 x 2 lights, evenly, clear of the walls', () => {
    const pts = downlights(box(0, 0, 4000, 3000));
    expect(pts).toHaveLength(6);
    for (const p of pts) {
      expect(Math.min(p.x, 4000 - p.x, p.y, 3000 - p.y)).toBeGreaterThan(600);
    }
  });

  it('a small room still gets one, a narrow one a row', () => {
    expect(downlights(box(0, 0, 600, 600))).toHaveLength(1);
    expect(downlights(box(0, 0, 1500, 2000))).toHaveLength(2);
  });

  it('an L-shaped room: every light inside, none in the notch', () => {
    const L: Polygon = [
      { x: 0, y: 0 },
      { x: 5000, y: 0 },
      { x: 5000, y: 2000 },
      { x: 2000, y: 2000 },
      { x: 2000, y: 5000 },
      { x: 0, y: 5000 },
    ];
    const pts = downlights(L);
    expect(pts.length).toBeGreaterThan(2);
    for (const p of pts) expect(pointInPolygon(p, L)).toBe(true);
  });

  it('none in a hole or by its edge', () => {
    const hole = box(1500, 1000, 1000, 1000).reverse();
    for (const p of downlights(box(0, 0, 4000, 3000), [hole])) {
      expect(pointInPolygon(p, hole)).toBe(false);
      const out = Math.max(1500 - p.x, p.x - 2500, 1000 - p.y, p.y - 2000);
      expect(out).toBeGreaterThanOrEqual(CLEAR_MM - 1);
    }
  });

  it('a huge room is capped', () => {
    expect(downlights(box(0, 0, 40000, 30000)).length).toBeLessThanOrEqual(MAX_PER_ROOM);
  });

  it('every room is lit to the same mean on its floor, whatever its size', () => {
    for (const poly of [box(0, 0, 4000, 3000), box(0, 0, 1500, 2000), box(0, 0, 9000, 6000)]) {
      const lights = roomLights(poly, [], 2.58);
      let sum = 0, n = 0;
      for (let i = 0; i < 16; i++)
        for (let j = 0; j < 16; j++) {
          const q = { x: (poly[2].x * (i + 0.5)) / 16, y: (poly[2].y * (j + 0.5)) / 16 };
          sum += lights.reduce((s, l) => s + l.strength * floorLight(q, l, 2.58), 0);
          n++;
        }
      expect(sum / n).toBeCloseTo(1, 5);
    }
  });
});

describe('roomMap', () => {
  // two rooms with a 100 mm wall between them (x 4000..4100), an outer wall 200 mm round both
  const a = box(0, 0, 4000, 3000), b = box(4100, 0, 3000, 3000);
  const map = roomMap([{ poly: a }, { poly: b }], 200, 1024, 10);

  it('inside each room: that room', () => {
    expect(roomAt(map, { x: 2000, y: 1500 })).toBe(1);
    expect(roomAt(map, { x: 5500, y: 1500 })).toBe(2);
    // right by the wall between them, each still its own
    expect(roomAt(map, { x: 3990, y: 1500 })).toBe(1);
    expect(roomAt(map, { x: 4110, y: 1500 })).toBe(2);
  });

  it('the wall between them and the outer walls belong to a room, outside them to none', () => {
    expect(roomAt(map, { x: 4050, y: 1500 })).toBeGreaterThan(0);
    expect(roomAt(map, { x: -150, y: 1500 })).toBe(1);
    expect(roomAt(map, { x: -260, y: 1500 })).toBe(0);
    expect(roomAt(map, { x: 2000, y: 3260 })).toBe(0);
  });

  it('a hole in a room is no room', () => {
    const m = roomMap([{ poly: box(0, 0, 4000, 3000), holes: [box(1500, 1000, 1000, 1000).reverse()] }], 0, 1024, 10);
    expect(roomAt(m, { x: 2000, y: 1500 })).toBe(0);
    expect(roomAt(m, { x: 500, y: 500 })).toBe(1);
  });
});
