import { describe, expect, test } from 'vitest';
import { addRoom } from './adjacency';
import { keepLook } from './look';
import { canPrice, nextOpenRoom, openRooms, roomStatus } from './progress';
import { loadPlan } from './storage';
import { box, defaultFinish, newPlan, type Plan, type PlanRoom } from './types';

/*
 * The tile step walks every room before the price (Tai 2026-12-09): each room ends tiled or "not
 * tiled"; a room with neither is still open, and the price waits for none to be open and one tiled.
 */

const room = (id: string, x: number, extra: Partial<PlanRoom> = {}): PlanRoom => ({ ...newPlan().rooms[0], id, poly: box(x, 0, 3000, 3000), finish: null, ...extra });
const plan = (...rooms: PlanRoom[]): Plan => ({ ...newPlan(), rooms });
const tiled = { finish: defaultFinish() };
const bare = { noTile: true };

describe('every room before the price', () => {
  test('three states: tiled, not tiled, open', () => {
    expect(roomStatus(room('a', 0, tiled))).toBe('tiled');
    expect(roomStatus(room('a', 0, bare))).toBe('bare');
    expect(roomStatus(room('a', 0))).toBe('open');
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

  test('the next room is the nearest open one, not this one; this one if it is the only one left', () => {
    const p = plan(room('a', 0), room('b', 3100, tiled), room('c', 6200), room('d', 9300));
    expect(nextOpenRoom(p, 'b')).toBe('a');
    expect(nextOpenRoom(p, 'c')).toBe('d');
    expect(nextOpenRoom(p, 'a')).toBe('c');
    expect(nextOpenRoom(plan(room('a', 0), room('b', 3100, tiled)), 'a')).toBe('a');
    expect(nextOpenRoom(plan(room('a', 0, tiled)), 'a')).toBeNull();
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
});
