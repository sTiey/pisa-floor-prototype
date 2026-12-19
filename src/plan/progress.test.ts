import { describe, expect, test } from 'vitest';
import { addRoom } from './adjacency';
import { keepLook } from './look';
import { canPrice, leftRooms, nextLeftRoom, nextOpenRoom, nextUnsetRoom, openRooms, patternKept, roomStatus, tilesDone, unsetRooms, unsetWalls, wallSets } from './progress';
import { loadPlan } from './storage';
import { box, defaultFinish, newPlan, type Plan, type PlanRoom } from './types';

/*
 * The tile step walks every room before the price (Tai 2026-12-09): each room ends tiled (tile and
 * pattern set) or "not tiled"; a room with no tile is open, one whose pattern is not set yet is unset,
 * and the price waits for none to be left and one tiled.
 */

const room = (id: string, x: number, extra: Partial<PlanRoom> = {}): PlanRoom => ({ ...newPlan().rooms[0], id, poly: box(x, 0, 3000, 3000), finish: null, ...extra });
const plan = (...rooms: PlanRoom[]): Plan => ({ ...newPlan(), rooms });
const tiled = { finish: { ...defaultFinish(), patternSet: true } };
const unset = { finish: defaultFinish() };
const bare = { noTile: true };

describe('every room before the price', () => {
  test('four states: tiled, tile without its pattern set, not tiled, open', () => {
    expect(roomStatus(room('a', 0, tiled))).toBe('tiled');
    expect(roomStatus(room('a', 0, unset))).toBe('unset');
    expect(roomStatus(room('a', 0, bare))).toBe('bare');
    expect(roomStatus(room('a', 0))).toBe('open');
  });

  test('a tile alone is not enough: the price waits for its pattern', () => {
    const p = plan(room('a', 0, unset), room('b', 3100, tiled));
    expect(canPrice(p)).toBe(false);
    expect(unsetRooms(p).map((r) => r.id)).toEqual(['a']);
    expect(openRooms(p)).toEqual([]);
    expect(leftRooms(p).map((r) => r.id)).toEqual(['a']);
  });

  test('the pattern counts as set: a tile allowing one pattern only, or a set pattern the new tile keeps', () => {
    const set = { ...defaultFinish(), pattern: 'straight' as const, patternSet: true };
    expect(patternKept(null, ['straight'], 'straight')).toBe(true);
    expect(patternKept(null, ['straight', 'offset-half'], 'straight')).toBe(false);
    expect(patternKept(set, ['straight', 'offset-half'], 'straight')).toBe(true);
    expect(patternKept(set, ['offset-third', 'herringbone'], 'offset-third')).toBe(false);
    expect(patternKept({ ...set, patternSet: false }, ['straight', 'offset-half'], 'straight')).toBe(false);
  });

  test('the price waits while a room is open', () => {
    const p = plan(room('a', 0, tiled), room('b', 3100));
    expect(openRooms(p).map((r) => r.id)).toEqual(['b']);
    expect(canPrice(p)).toBe(false);
  });

  test('every room tiled or not tiled, one tiled: the price may be shown', () => {
    expect(canPrice(plan(room('a', 0, tiled), room('b', 3100, bare)))).toBe(true);
  });

  test('every room not tiled: nothing to price', () => {
    expect(canPrice(plan(room('a', 0, bare), room('b', 3100, bare)))).toBe(false);
  });

  test('the next room is the nearest one left, not this one; this one if it is the only one left', () => {
    const p = plan(room('a', 0), room('b', 3100, tiled), room('c', 6200), room('d', 9300));
    expect(nextLeftRoom(p, 'b')).toBe('a');
    expect(nextLeftRoom(p, 'c')).toBe('d');
    expect(nextLeftRoom(p, 'a')).toBe('c');
    expect(nextLeftRoom(plan(room('a', 0), room('b', 3100, tiled)), 'a')).toBe('a');
    expect(nextLeftRoom(plan(room('a', 0, tiled)), 'a')).toBeNull();
    // a room with its tile but not its pattern is still left
    expect(nextLeftRoom(plan(room('a', 0, tiled), room('b', 3100, unset)), 'a')).toBe('b');
  });

  test('a room added on the plan step is open, not dressed as the room beside it', () => {
    const p = { ...newPlan(), rooms: [{ ...newPlan().rooms[0], finish: defaultFinish() }] };
    const q = addRoom(p, p.rooms[0].id, 0);
    expect(q.rooms).toHaveLength(2);
    expect(roomStatus(q.rooms[1])).toBe('open');
  });

  test('"not tiled" is a later-step choice: an undo on the plan step keeps it', () => {
    const before = plan(room('a', 0), room('b', 3100));
    const now = { ...before, rooms: before.rooms.map((r) => (r.id === 'a' ? { ...r, noTile: true } : r)) };
    expect(roomStatus(keepLook(before, now).rooms[0])).toBe('bare');
  });

  test('a saved room with no tile is open (it cannot be told from one never chosen); "not tiled" is kept', () => {
    const p = plan(room('a', 0), room('b', 3100, bare));
    const loaded = loadPlan({ getItem: () => JSON.stringify(p) })!;
    expect(loaded.rooms.map(roomStatus)).toEqual(['open', 'bare']);
  });

  test('a room saved before patterns were set has its pattern unset; one set stays set', () => {
    const p = plan(room('a', 0, unset), room('b', 3100, tiled));
    const loaded = loadPlan({ getItem: () => JSON.stringify(p) })!;
    expect(loaded.rooms.map(roomStatus)).toEqual(['unset', 'tiled']);
  });

  test('setting the pattern is a later-step choice: an undo on the plan step keeps it', () => {
    const before = plan(room('a', 0, unset));
    const now = { ...before, rooms: before.rooms.map((r) => ({ ...r, finish: { ...r.finish!, patternSet: true } })) };
    expect(roomStatus(keepLook(before, now).rooms[0])).toBe('tiled');
  });
});

describe('tile step, then pattern step (Tai 2026-12-10)', () => {
  test('tiles done: every room tiled or bare; its pattern does not matter yet', () => {
    expect(tilesDone(plan(room('a', 0, unset), room('b', 3100, bare)))).toBe(true);
    expect(tilesDone(plan(room('a', 0, unset), room('b', 3100)))).toBe(false);
    // no floor tiled at all: on to the walls (Tai 2026-12-19)
    expect(tilesDone(plan(room('a', 0, bare), room('b', 3100, bare)))).toBe(true);
  });
  test('the next room for each step looks only at what that step chooses', () => {
    const p = plan(room('a', 0, unset), room('b', 3100), room('c', 6200, unset), room('d', 9300, tiled));
    expect(nextOpenRoom(p, 'a')).toBe('b');
    expect(nextUnsetRoom(p, 'b')).toBe('a');
    expect(nextUnsetRoom(p, 'a')).toBe('c');
    expect(nextOpenRoom(plan(room('a', 0, unset)), 'a')).toBeNull();
  });
});

describe('tiled walls (Tai 2026-12-19)', () => {
  const wall = (edge: number, set: boolean, productId = 'w') => ({ edge, fromMm: 0, toMm: null, finish: { ...defaultFinish(), productId, patternSet: set } });
  const walled = (r: PlanRoom, ...walls: ReturnType<typeof wall>[]): PlanRoom => ({ ...r, walls });
  test('walls with one tile in one room are one set; another tile or another room, another set', () => {
    const p = plan(walled(room('a', 0, tiled), wall(0, true), wall(1, true), wall(2, true, 'x')), walled(room('b', 3100, tiled), wall(0, true)));
    expect(wallSets(p)).toEqual([{ roomId: 'a', edges: [0, 1], set: true }, { roomId: 'a', edges: [2], set: true }, { roomId: 'b', edges: [0], set: true }]);
  });
  test('the price waits for the pattern of every tiled wall, and for nothing on a painted one', () => {
    const p = plan(walled(room('a', 0, tiled), wall(0, true), wall(2, false, 'x')));
    expect(unsetWalls(p)).toEqual([{ roomId: 'a', edges: [2], set: false }]);
    expect(canPrice(p)).toBe(false);
    expect(canPrice(plan(walled(room('a', 0, tiled), wall(0, true))))).toBe(true);
  });
  test('walls alone can be priced: no floor tiled', () => {
    expect(canPrice(plan(walled(room('a', 0, bare), wall(0, true))))).toBe(true);
    expect(canPrice(plan(room('a', 0, bare)))).toBe(false);
  });
});
