import { describe, expect, test } from 'vitest';
import type { Finish } from '../project/model';
import { pushEdge, splitEdge, unsplit } from './edit';
import { keepLook, onlyLook } from './look';
import { edgeGeom } from './poly';
import { keepTiles, loadPlan, savePlan } from './storage';
import { box, newPlan, WALL_MM, type Plan } from './types';
import { setWalls } from './wallEdit';

const finish = (productId: string): Finish => ({ productId, pattern: 'straight', patternSet: true, dir: 'along', start: 'auto', jointMm: 2, groutId: 'white', sparePercent: 5 });
const look = (id: string) => ({ fromMm: 0, toMm: null, finish: finish(id) });
const room: Plan = { ...newPlan(), wallMm: { ...WALL_MM }, rooms: [{ id: 'r', name: 'r', poly: box(0, 0, 4000, 3000), obstacles: [], finish: null, site: { wet: false } }] };
/** Which tile faces which way, at which line: 'y- 0: a' */
const on = (p: Plan) =>
  (p.rooms[0].walls ?? []).map((w) => {
    const e = edgeGeom(p.rooms[0].poly, w.edge);
    return `${e.normal.x ? 'x' : 'y'}${e.normal.x + e.normal.y > 0 ? '+' : '-'} ${e.pos} [${e.lo}-${e.hi}] ${w.finish.productId}`;
  });
const tiled = setWalls(setWalls(room, 'r', [0], look('a')), 'r', [1], look('b'));

describe('wall tiles', () => {
  test('put on, changed, taken off', () => {
    expect(on(tiled)).toEqual(['y- 0 [0-4000] a', 'x+ 4000 [0-3000] b']);
    expect(on(setWalls(tiled, 'r', [0], look('c')))).toEqual(['y- 0 [0-4000] c', 'x+ 4000 [0-3000] b']);
    expect(setWalls(setWalls(tiled, 'r', [0], null), 'r', [1], null).rooms[0]).toEqual(room.rooms[0]);
  });
  test('a wall moved keeps its tile', () => expect(on(pushEdge(tiled, 'r', 1, 500))).toEqual(['y- 0 [0-4500] a', 'x+ 4500 [0-3000] b']));
  test('a wall split keeps it on both halves; one half pushed out, the step between is painted unless both sides agree', () => {
    const split = splitEdge(tiled, 'r', 0);
    expect(on(split)).toEqual(['y- 0 [0-2000] a', 'y- 0 [2000-4000] a', 'x+ 4000 [0-3000] b']);
    const out = pushEdge(split, 'r', 1, 400);
    expect(on(out).filter((s) => s.includes(' a')).sort()).toEqual(['x- 2000 [-400-0] a', 'y- -400 [2000-4000] a', 'y- 0 [0-2000] a']);
    expect(on(out)).toContain('x+ 4000 [-400-3000] b');
    expect(on(unsplit(split, 'r', 1))).toEqual(on(tiled));
  });
  test('a step between two walls tiled otherwise is painted', () => {
    const split = splitEdge(tiled, 'r', 0);
    const two = setWalls(split, 'r', [1], look('c'));
    expect(on(pushEdge(two, 'r', 1, 400)).filter((s) => s.startsWith('x-'))).toEqual([]);
  });
  test("undo: today's wall tiles on the shape undone to", () => {
    const split = splitEdge(room, 'r', 0);
    const later = setWalls(pushEdge(split, 'r', 1, 400), 'r', [0, 2], look('a'));
    expect(on(keepLook(room, later))).toEqual(['y- 0 [0-4000] a']);
    expect(on(keepLook(split, tiled))).toEqual(['y- 0 [0-2000] a', 'y- 0 [2000-4000] a', 'x+ 4000 [0-3000] b']);
  });
  test('tiling a wall is a look, not an undo step', () => expect(onlyLook(room, tiled)).toBe(true));
});

describe('saving', () => {
  const store = (v: string) => ({ getItem: (k: string) => (k === 'pisa-floor:v2' ? v : null) });
  const kept = (p: Plan) => {
    let raw = '';
    savePlan({ setItem: (_k, v) => (raw = v) }, p);
    return raw;
  };
  test('comes back as it was; a plan saved before walls still opens', () => {
    expect(loadPlan(store(kept(tiled)))?.rooms[0].walls).toEqual(tiled.rooms[0].walls);
    expect(loadPlan(store(kept(room)))?.rooms[0].walls).toBeUndefined();
  });
  test('a tile the shop does not sell comes off its wall only', () => {
    const p = keepTiles({ ...tiled, rooms: tiled.rooms.map((r) => ({ ...r, finish: finish('b') })) }, (id) => id === 'b');
    expect(on(p)).toEqual(['x+ 4000 [0-3000] b']);
    expect(p.rooms[0].finish?.productId).toBe('b');
  });
  test('a save with a wall that is not there, or a silly ceiling, is refused', () => {
    const bad = { ...tiled, rooms: [{ ...tiled.rooms[0], walls: [{ ...tiled.rooms[0].walls![0], edge: 9 }] }] };
    expect(loadPlan(store(kept(bad)))).toBeNull();
    expect(loadPlan(store(kept({ ...room, ceilingMm: 50 })))).toBeNull();
  });
});
