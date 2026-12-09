import { describe, expect, test } from 'vitest';
import { T } from '../text';
import { addRoom, removeRoom } from './adjacency';
import { presetRoom, renumberRoom, roomNumbers, tidyNames } from './names';
import { loadPlan } from './storage';
import { newPlan, type Plan, type RoomPreset } from './types';

/*
 * Room names, one rule (Tai 2026-12-09, the table of cases): a kind with one room has no number; with
 * more, they are numbered 1, 2, 3 with no gaps, the one named first the lowest. Rooms not yet named
 * (ห้อง 1, ห้อง 2…) are numbered the same way, a lone one too. The numbers in the test names are the table's rows.
 */

/** A plan of n rooms ids r0…, all named the way new rooms are, none given a ready-made name yet. */
const plan = (n: number): Plan => {
  const p = newPlan();
  return { ...p, rooms: Array.from({ length: n }, (_, i) => ({ ...p.rooms[0], id: `r${i}`, name: T.roomN(i + 1) })) };
};
const names = (p: Plan) => p.rooms.map((r) => r.name);
/** One room ids r0, the first room of a new plan (a real 4×3 box, for adding a room beside it). */
const newPlanOf = (n: number): Plan => ({ ...newPlan(), rooms: newPlan().rooms.slice(0, n).map((r, i) => ({ ...r, id: `r${i}` })) });
const pick = (p: Plan, ...steps: [string, RoomPreset][]) => steps.reduce((q, [id, k]) => presetRoom(q, id, k), p);
const bed = T.presets.bed;
const living = T.presets.living;

describe('room names', () => {
  test('1. the only bedroom is plain ห้องนอน', () => {
    expect(names(pick(plan(2), ['r0', 'bed']))).toEqual([bed, T.roomN(1)]);
  });

  test('2–3. a second bedroom numbers both, the first named 1; a third is 3', () => {
    let p = pick(plan(3), ['r0', 'bed'], ['r1', 'bed']);
    expect(names(p)).toEqual([`${bed} 1`, `${bed} 2`, T.roomN(1)]);
    p = pick(p, ['r2', 'bed']);
    expect(names(p)).toEqual([`${bed} 1`, `${bed} 2`, `${bed} 3`]);
  });

  test('the one named first keeps the lower number, wherever it sits in the plan', () => {
    expect(names(pick(plan(2), ['r1', 'bed'], ['r0', 'bed']))).toEqual([`${bed} 2`, `${bed} 1`]);
  });

  test('4. a kind left with one room drops its number (Tai: ห้องนั่งเล่น 1 became a kitchen, 2 stayed 2)', () => {
    const p = pick(plan(2), ['r0', 'living'], ['r1', 'living'], ['r0', 'kitchen']);
    expect(names(p)).toEqual([T.presets.kitchen, living]);
  });

  test('5. a kind still with two or more closes the gap, keeping their order', () => {
    const p = pick(plan(3), ['r0', 'bed'], ['r1', 'bed'], ['r2', 'bed'], ['r1', 'kitchen']);
    expect(names(p)).toEqual([`${bed} 1`, T.presets.kitchen, `${bed} 2`]);
  });

  test('6. removing a room numbers the rest the same way', () => {
    let p = pick(plan(4), ['r0', 'bed'], ['r1', 'bed'], ['r2', 'bed']);
    p = removeRoom(p, 'r0');
    expect(names(p)).toEqual([`${bed} 1`, `${bed} 2`, T.roomN(1)]);
    p = removeRoom(p, 'r1');
    expect(names(p)).toEqual([bed, T.roomN(1)]);
  });

  test('7. picking the name a room already has changes nothing, its wet switch included', () => {
    let p = pick(plan(2), ['r0', 'bed'], ['r1', 'bed']);
    p = { ...p, rooms: p.rooms.map((r) => (r.id === 'r1' ? { ...r, site: { ...r.site, wet: true } } : r)) };
    expect(presetRoom(p, 'r1', 'bed')).toBe(p);
  });

  test('9. rooms not yet named are numbered 1, 2, 3 with no gaps, even one alone (Tai 2026-12-09, way 2)', () => {
    let p = pick(plan(4), ['r1', 'kitchen']);
    expect(names(p)).toEqual([T.roomN(1), T.presets.kitchen, T.roomN(2), T.roomN(3)]);
    p = removeRoom(p, 'r0');
    expect(names(p)).toEqual([T.presets.kitchen, T.roomN(1), T.roomN(2)]);
    p = pick(p, ['r2', 'bed']);
    expect(names(p)).toEqual([T.presets.kitchen, bed, T.roomN(1)]);
  });

  test('10. a new room is numbered after the rooms not yet named', () => {
    const p = pick(newPlanOf(1), ['r0', 'bed']);
    const q = addRoom(p, 'r0', 0);
    expect(names(q)).toEqual([bed, T.roomN(1)]);
  });

  test('a room not yet named picks its number among them too', () => {
    const p = plan(3);
    expect(roomNumbers(p, 'r2')).toEqual({ label: T.room, count: 3, current: 3 });
    expect(names(renumberRoom(p, 'r2', 1))).toEqual([T.roomN(3), T.roomN(2), T.roomN(1)]);
  });

  test('11. a saved plan with two plain ห้องนอน (named before numbering) is numbered on loading', () => {
    const p = plan(2);
    const old: Plan = { ...p, rooms: p.rooms.map((r) => ({ ...r, preset: 'bed', name: bed })) };
    const loaded = loadPlan({ getItem: () => JSON.stringify(old) });
    expect(loaded && names(loaded)).toEqual([`${bed} 1`, `${bed} 2`]);
  });

  test('12. kinds no longer offered (balcony) follow the same rule', () => {
    const p = plan(2);
    const old: Plan = { ...p, rooms: p.rooms.map((r) => ({ ...r, preset: 'balcony', name: T.presets.balcony })) };
    expect(names(tidyNames(old))).toEqual([`${T.presets.balcony} 1`, `${T.presets.balcony} 2`]);
  });

  test('13. names are never repeated, whatever is picked and removed', () => {
    const kinds: RoomPreset[] = ['living', 'bed', 'kitchen', 'bath', 'multi', 'garage'];
    let seed = 7;
    const rnd = (n: number) => ((seed = (seed * 16807) % 2147483647) % n);
    let p = plan(8);
    for (let i = 0; i < 400; i++) {
      p = p.rooms.length > 2 && rnd(5) === 0 ? removeRoom(p, p.rooms[rnd(p.rooms.length)].id) : presetRoom(p, p.rooms[rnd(p.rooms.length)].id, kinds[rnd(kinds.length)]);
      expect(new Set(names(p)).size).toBe(p.rooms.length);
      const unnamed = p.rooms.filter((r) => !r.preset).map((r) => r.name).sort();
      expect(unnamed).toEqual(unnamed.map((_, j) => T.roomN(j + 1)).sort());
      // one of a kind is plain; more are 1…n
      for (const k of kinds) {
        const of = p.rooms.filter((r) => r.preset === k).map((r) => r.name).sort();
        const want = of.length === 1 ? [T.presets[k]] : of.map((_, j) => `${T.presets[k]} ${j + 1}`).sort();
        expect(of).toEqual(want);
      }
    }
  });

  test('a room picks its number: the room that had it takes the old one (Tai: the big bedroom as 1)', () => {
    let p = pick(plan(3), ['r0', 'bed'], ['r1', 'bed'], ['r2', 'bed']);
    expect(roomNumbers(p, 'r2')).toEqual({ label: bed, count: 3, current: 3 });
    p = renumberRoom(p, 'r2', 1);
    expect(names(p)).toEqual([`${bed} 3`, `${bed} 2`, `${bed} 1`]);
    expect(renumberRoom(p, 'r2', 1)).toBe(p);
    // the order holds: removing one closes the gap the new way round
    expect(names(removeRoom(p, 'r1'))).toEqual([`${bed} 2`, `${bed} 1`]);
  });

  test('one of a kind, or not named: no numbers to pick', () => {
    const p = pick(plan(2), ['r0', 'bed']);
    expect(roomNumbers(p, 'r0')).toBeNull();
    expect(roomNumbers(p, 'r1')).toBeNull();
    expect(roomNumbers(plan(1), 'r0')).toBeNull();
  });

  test('a bathroom turns the wet-room lines on; a living room off', () => {
    let p = pick(plan(1), ['r0', 'bath']);
    expect(p.rooms[0].site.wet).toBe(true);
    p = pick(p, ['r0', 'living']);
    expect(p.rooms[0].site.wet).toBe(false);
    expect(p.rooms[0].preset).toBe('living');
  });
});
