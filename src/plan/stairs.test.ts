import { describe, expect, test } from 'vitest';
import { products } from '../catalog/demo';
import { polygonArea } from '../engine/geometry';
import { layoutRoom } from '../engine/layout';
import { defaultStair, stairPlan } from '../engine/stair';
import type { Obstacle } from '../engine/types';
import { T } from '../text';
import { floorGroups } from './floors';
import { planQuote } from './quote';
import { layStairSteps, stairFinish, stairFloors, stairStatus } from './stairs';
import { box, defaultFinish, newPlan, newRoom, type Plan } from './types';

const wood = products.find((p) => p.id === 'b-walnut-20120')!;
const stone = products.find((p) => p.look === 'stone')!;
const spec = defaultStair();
const st = stairPlan(spec);
const stair = (finish?: Obstacle['finish']): Obstacle => ({ id: 's1', kind: 'stair', x: 500, y: 0, w: st.w, d: st.d, tiledUnder: false, stair: spec, ...(finish !== undefined ? { finish } : {}) });

/** A 4 x 3 m room tiled (or not) with a U stair in it. */
const withStair = (roomTiled: boolean, finish?: Obstacle['finish']): Plan => {
  const room = { ...newRoom(1, box(0, 0, 4000, 3000), roomTiled ? defaultFinish() : null), obstacles: [stair(finish)] };
  return { ...newPlan(), rooms: [room] };
};

const quoteOf = (p: Plan) => {
  const floors = floorGroups(p).map((group) => {
    const f = group.finish;
    const tile = (products.find((x) => x.id === f.productId) ?? wood).tile;
    return { group, angleDeg: 0, layout: layoutRoom(group.region, { tile, jointMm: f.jointMm, pattern: f.pattern, angleDeg: 0, start: f.start, seed: 11 }) };
  });
  const stairs = stairFloors(p).map((floor) => ({ floor, layouts: layStairSteps(floor, (products.find((x) => x.id === floor.finish.productId) ?? wood).tile) }));
  return planQuote(p, floors, stairs);
};

describe('a stair tiled', () => {
  test('its tile: its own, else its room’s; null: not tiled', () => {
    const own = { ...defaultFinish(), productId: stone.id };
    expect(stairFinish({ finish: defaultFinish() }, {})).toEqual(defaultFinish());
    expect(stairFinish({ finish: defaultFinish() }, { finish: own })).toBe(own);
    expect(stairFinish({ finish: defaultFinish() }, { finish: null })).toBeNull();
    expect(stairStatus({ finish: null }, {})).toBe('open');
    expect(stairStatus({ finish: null, noTile: true }, {})).toBe('bare');
    expect(stairStatus({ finish: defaultFinish() }, { finish: null })).toBe('bare');
    expect(stairStatus({ finish: null }, { finish: own })).toBe('tiled');
  });

  test('every tread and landing is a floor of its own, its tiles running along it, none off it', () => {
    const [sf] = stairFloors(withStair(true));
    expect(sf.steps).toHaveLength(st.steps.length); // 7 treads, the landing, 7 treads
    const stepsArea = st.steps.reduce((t, s) => t + (s.x1 - s.x0) * (s.y1 - s.y0), 0);
    // (the clipping library rounds coordinates: a few mm² over the stair)
    expect(Math.abs(sf.steps.reduce((t, s) => t + s.region.areaMm2, 0) - stepsArea)).toBeLessThan(stepsArea * 1e-5);
    sf.steps.forEach((s, k) => expect(s.baseMm).toBeCloseTo(st.steps[k].top - st.boardMm, 6));
    layStairSteps(sf, wood.tile).forEach((l, k) => {
      const r = sf.steps[k].region;
      const xs = r.outer.map((q) => q.x), ys = r.outer.map((q) => q.y);
      for (const pc of l.pieces)
        for (const q of pc.poly) {
          expect(q.x).toBeGreaterThanOrEqual(Math.min(...xs) - 0.01);
          expect(q.x).toBeLessThanOrEqual(Math.max(...xs) + 0.01);
          expect(q.y).toBeGreaterThanOrEqual(Math.min(...ys) - 0.01);
          expect(q.y).toBeLessThanOrEqual(Math.max(...ys) + 0.01);
        }
      // covered but for the joints
      const laid = l.pieces.reduce((t, pc) => t + polygonArea(pc.poly), 0);
      expect(laid).toBeLessThanOrEqual(r.areaMm2 + 1);
      expect(laid).toBeGreaterThan(r.areaMm2 * 0.95);
    });
  });

  test('a room not tiled and a stair with no tile of its own: nothing laid on it', () => {
    expect(stairFloors(withStair(false))).toEqual([]);
    expect(stairFloors(withStair(true, null))).toEqual([]);
  });

  test('in the quote: its own line after its room, its tiles bought with the room’s when the same', () => {
    const plain = quoteOf(withStair(true, null));
    const p = withStair(true);
    const same = quoteOf(p);
    const line = same.rooms.find((r) => r.roomId === 'stair:s1')!;
    expect(plain.rooms).toHaveLength(1);
    expect(same.rooms.map((r) => r.roomId)).toEqual([p.rooms[0].id, 'stair:s1']);
    expect(line.stairIn).toBe(p.rooms[0].id);
    expect(line.name).toBe(T.stairIn(same.rooms[0].name));
    expect(line.areaM2).toBeCloseTo(stairFloors(withStair(true))[0].steps.reduce((t, s) => t + s.region.areaMm2, 0) / 1e6, 6);
    expect(line.labor.map((l) => l.id)).toContain('lay');
    expect(same.materials).toHaveLength(1);
    expect(same.boxesByProduct[wood.id]).toBeGreaterThan(plain.boxesByProduct[wood.id]);
    expect(same.totals.all).toBeGreaterThan(plain.totals.all);
    // a stone of its own: bought as a product of its own
    const own = quoteOf(withStair(true, { ...defaultFinish(), productId: stone.id, pattern: 'straight' }));
    expect(own.materials.map((m) => m.productId).sort()).toEqual([wood.id, stone.id].sort());
  });

  test('a stair of its own tile in a room not tiled is still priced', () => {
    const q = quoteOf(withStair(false, { ...defaultFinish(), productId: stone.id, pattern: 'straight' }));
    expect(q.rooms.find((r) => r.roomId === 'stair:s1')?.areaM2).toBeGreaterThan(0);
    expect(q.totals.all).toBeGreaterThan(0);
  });
});
