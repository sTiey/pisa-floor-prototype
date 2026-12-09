import { describe, expect, test } from 'vitest';
import { layoutRoom } from '../engine/layout';
import { floorGroups, roomShares, roomSkirtingMm, transitions } from './floors';
import { box, defaultFinish, newPlan, newRoom, type Plan } from './types';

const twoRooms = (open = true): Plan => {
  const p: Plan = { ...newPlan(), rooms: [newRoom(1, box(0, 0, 4000, 3000)), newRoom(2, box(4100, 0, 3000, 3000))] };
  const [a, b] = p.rooms.map((r) => r.id);
  p.openings = open ? [{ id: 'o', kind: 'open', roomA: a, edgeA: 1, offsetMm: 1000, widthMm: 900, roomB: b }] : [];
  return p;
};
const params = { tile: { lengthMm: 600, widthMm: 600 }, jointMm: 2, pattern: 'straight' as const, angleDeg: 0, start: 'corner' as const, seed: 1 };

describe('floors across rooms', () => {
  test('two wood rooms joined by a 90 cm gap are one floor, the gap tiled through the wall', () => {
    const g = floorGroups(twoRooms());
    expect(g).toHaveLength(1);
    expect(g[0].roomIds).toHaveLength(2);
    expect(g[0].region.areaMm2).toBeCloseTo(12e6 + 9e6 + 900 * 100, -2);
    expect(transitions(twoRooms())).toEqual([]);
  });

  test('another tile in the second room makes two floors and one transition strip 90 cm long', () => {
    const p = twoRooms();
    p.rooms[1] = { ...p.rooms[1], finish: { ...p.rooms[1].finish!, productId: 'other' } };
    expect(floorGroups(p)).toHaveLength(2);
    expect(transitions(p)).toEqual([{ openingId: 'o', widthMm: 900 }]);
  });

  test('without an opening the same tile is still two floors', () => {
    expect(floorGroups(twoRooms(false))).toHaveLength(2);
  });

  test('a room not tiled has no floor and its doorway gets a strip', () => {
    const p = twoRooms();
    p.rooms[1] = { ...p.rooms[1], finish: null };
    const g = floorGroups(p);
    expect(g).toHaveLength(1);
    expect(g[0].roomIds).toEqual([p.rooms[0].id]);
    expect(transitions(p)).toHaveLength(1);
  });

  test('the rooms share out every piece of the floor', () => {
    const p = twoRooms();
    const [g] = floorGroups(p);
    const layout = layoutRoom(g.region, params);
    const shares = roomShares(g, layout, p);
    const total = layout.pieces.reduce((s, q) => s + q.areaMm2, 0);
    const sum = [...shares.values()].reduce((s, r) => s + r.areaMm2, 0);
    expect(sum).toBeCloseTo(total, 0);
    expect(shares.get(p.rooms[0].id)!.areaMm2).toBeGreaterThan(11.5e6);
    expect(shares.get(p.rooms[1].id)!.areaMm2).toBeGreaterThan(8.5e6);
  });

  test('skirting runs on both sides of a wall between rooms, less the doorway', () => {
    const shut = twoRooms(false);
    expect(roomSkirtingMm(shut, shut.rooms[0].id)).toBeCloseTo(14000, 3);
    expect(roomSkirtingMm(shut, shut.rooms[1].id)).toBeCloseTo(12000, 3);
    const open = twoRooms();
    expect(roomSkirtingMm(open, open.rooms[0].id)).toBeCloseTo(13100, 3);
    expect(roomSkirtingMm(open, open.rooms[1].id)).toBeCloseTo(11100, 3);
  });

  test('a wet room has no skirting: its walls are tiled (Tai 2026-12-09)', () => {
    const p = twoRooms(false);
    const wet = { ...p, rooms: p.rooms.map((r, i) => (i === 0 ? { ...r, site: { ...r.site, wet: true } } : r)) };
    expect(roomSkirtingMm(wet, wet.rooms[0].id)).toBe(0);
    expect(roomSkirtingMm(wet, wet.rooms[1].id)).toBeCloseTo(12000, 3);
  });

  test('a new plan takes the old floor as "not sure" (sand and cement) until told: the safe price (Tai 2026-12-09)', () => {
    expect(newPlan().floorState).toBe('uneven');
  });

  test('a door to the outside from a tiled room gets a strip and a tongue to the middle of the outer wall', () => {
    const p = newPlan();
    p.rooms[0].finish = defaultFinish(); // a tiled room: a new plan's room starts with none
    p.openings = [{ id: 'd', kind: 'door', roomA: p.rooms[0].id, edgeA: 0, offsetMm: 500, widthMm: 800 }];
    expect(transitions(p)).toEqual([{ openingId: 'd', widthMm: 800 }]);
    expect(floorGroups(p)[0].region.areaMm2).toBeCloseTo(12e6 + 800 * 100, -2);
  });
});

test('a different spare % does not split one floor (it is a count, not a look)', () => {
  const p = twoRooms();
  p.rooms[1] = { ...p.rooms[1], finish: { ...p.rooms[1].finish!, sparePercent: 9 } };
  const g = floorGroups(p);
  expect(g).toHaveLength(1);
  expect(g[0].finish.sparePercent).toBe(9);
  expect(transitions(p)).toEqual([]);
});
