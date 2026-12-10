import { describe, expect, it } from 'vitest';
import { pointInPolygon } from '../engine/geometry';
import type { Polygon } from '../engine/types';
import { CLEAR_MM, downlights, floorLight, lightGrid, MAX_PER_ROOM, roomAt, roomLights, roomMap, SHINE_FAR_MM, SHINE_MAX, shineWeight, type RoomLight } from './downlights';

const box = (x: number, y: number, w: number, d: number): Polygon => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + d },
  { x, y: y + d },
];

describe('downlights', () => {
  // Tai 2026-12-10: fewer, further apart (it was 3 x 2 here)
  it('a 4 x 3 m room gets 2 lights, evenly, clear of the walls', () => {
    const pts = downlights(box(0, 0, 4000, 3000));
    expect(pts).toHaveLength(2);
    for (const p of pts) {
      expect(Math.min(p.x, 4000 - p.x, p.y, 3000 - p.y)).toBeGreaterThan(900);
    }
  });

  it('a 4 x 3.5 m room gets 2 x 2', () => {
    expect(downlights(box(0, 0, 4000, 3500))).toHaveLength(4);
  });

  it('a small room still gets one, a narrow one a row', () => {
    expect(downlights(box(0, 0, 600, 600))).toHaveLength(1);
    expect(downlights(box(0, 0, 1500, 2000))).toHaveLength(1);
    expect(downlights(box(0, 0, 1500, 4000))).toHaveLength(2);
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

describe('lightGrid', () => {
  // two rooms side by side, a 100 mm wall between; a big one (69 m², as on Tai's iPad) and a small one
  const a = box(0, 0, 9900, 7000), b = box(10000, 0, 3000, 3000);
  const H = 2.57;
  const map = roomMap([{ poly: a }, { poly: b }], 200, 512, 10);
  const lights: RoomLight[] = [
    ...roomLights(a, [], H).map((l) => ({ ...l, room: 1 })),
    ...roomLights(b, [], H).map((l) => ({ ...l, room: 2 })),
  ];
  const grid = lightGrid(map, lights, H);
  const cellOf = (q: { x: number; y: number }) => Math.floor((q.y - grid.minY) / grid.cellMm) * grid.w + Math.floor((q.x - grid.minX) / grid.cellMm);
  const mid = (i: number, j: number) => ({ x: grid.minX + (i + 0.5) * grid.cellMm, y: grid.minY + (j + 0.5) * grid.cellMm });

  it('the floor light at a cell is its own room\'s lights added up, as the shader did each pixel', () => {
    for (const [i, j] of [[5, 5], [20, 17], [40, 30], [55, 12]]) {
      const c = mid(i, j);
      const room = roomAt(map, c);
      const want = lights.filter((l) => l.room === room).reduce((s, l) => s + l.strength * floorLight(c, l, H), 0);
      expect(grid.floor[j * grid.w + i]).toBeCloseTo(want, 6);
    }
  });

  it("outside every room: no light; a room's mean floor light is 1", () => {
    expect(grid.floor[cellOf({ x: -290, y: -290 })]).toBe(0);
    let sum = 0, n = 0;
    for (let j = 0; j < grid.h; j++)
      for (let i = 0; i < grid.w; i++) {
        const c = mid(i, j);
        if (c.x < 0 || c.x > 9900 || c.y < 0 || c.y > 7000) continue;
        sum += grid.floor[j * grid.w + i];
        n++;
      }
    expect(sum / n).toBeCloseTo(1, 1);
  });

  it('a cell lists every light within reach of any point of it, nearest first (the highlight never cut short)', () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let t = 0; t < 400; t++) {
      const q = { x: -300 + rnd() * 13600, y: -300 + rnd() * 7600 };
      const at = cellOf(q);
      const listed = Array.from(grid.lists.slice(at * SHINE_MAX, at * SHINE_MAX + SHINE_MAX)).filter((k) => k >= 0);
      const want = lights.map((l, k) => ({ k, d: Math.hypot(l.x - q.x, l.y - q.y) })).filter((x) => shineWeight(x.d) > 0);
      if (listed.length < SHINE_MAX) for (const x of want) expect(listed).toContain(x.k);
      const c = mid(at % grid.w, Math.floor(at / grid.w));
      const ds = listed.map((k) => Math.hypot(lights[k].x - c.x, lights[k].y - c.y));
      expect(ds).toEqual([...ds].sort((p, r) => p - r));
    }
  });

  it('no cell needs more than it can list (the full count never drops a light that counts)', () => {
    for (let at = 0; at < grid.w * grid.h; at++) {
      if (grid.lists[at * SHINE_MAX + SHINE_MAX - 1] < 0) continue;
      const c = mid(at % grid.w, Math.floor(at / grid.w));
      const within = lights.filter((l) => Math.hypot(l.x - c.x, l.y - c.y) <= SHINE_FAR_MM + grid.cellMm).length;
      expect(within).toBeLessThanOrEqual(SHINE_MAX);
    }
  });

  it('the highlight weight: full near, none far, smooth between', () => {
    expect(shineWeight(0)).toBe(1);
    expect(shineWeight(1200)).toBe(1);
    expect(shineWeight(1600)).toBeCloseTo(0.5, 5);
    expect(shineWeight(2000)).toBe(0);
    expect(shineWeight(5000)).toBe(0);
  });

  it('a big plan stays a small grid (it is built again at every change of the plan)', () => {
    const big = box(0, 0, 100000, 100000);
    const m = roomMap([{ poly: big }], 200, 512, 10);
    const t0 = performance.now();
    const g = lightGrid(m, roomLights(big, [], H).map((l) => ({ ...l, room: 1 })), H);
    expect(Math.max(g.w, g.h)).toBeLessThanOrEqual(256);
    expect(performance.now() - t0).toBeLessThan(1500);
  });
});
