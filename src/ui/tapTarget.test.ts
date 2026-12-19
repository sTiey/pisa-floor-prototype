import { expect, test } from 'vitest';
import { defaultStair } from '../engine/stair';
import type { Pt } from '../engine/types';
import { roomEdge } from '../plan/poly';
import { box, newPlan, type Plan, type PlanRoom } from '../plan/types';
import { EDGE_TAP_MM, tapKinds, targetId, tapTarget, type Pickers, type TapState } from './tapTarget';
import { STEP } from './steps';

/** Pickers that answer as told, whatever the finger's spot (the floor point is the one under it). */
function fake(o: Partial<{ handle: string; mark: { kind: 'dim' | 'opening'; key: string }; obstacle: string; room: string; floor: Pt; wall: { roomId: string; edge: number } }>): Pickers {
  return {
    pickHandle: () => o.handle ?? null,
    pickAnnotation: () => o.mark ?? null,
    pickObstacle: () => o.obstacle ?? null,
    pickRoom: () => o.room ?? null,
    pickWall: () => o.wall ?? null,
    floorPoint: () => o.floor ?? null,
  };
}

const plan = newPlan(); // one room, 4 x 3 m from (0, 0)
const room = plan.rooms[0];
const at = (step: number, over: Partial<TapState> = {}): TapState => ({ step, plan, room, pad: false, coach: false, ...over });
const middle = { x: 2000, y: 1500 };

test('a handle beats a length label under it', () => {
  expect(tapTarget(fake({ handle: 'e1', mark: { kind: 'dim', key: 'w0' }, floor: middle }), at(0), 0, 0)).toEqual({ kind: 'handle', key: 'e1' });
});

test('a length label beats an obstacle; a door too', () => {
  expect(tapTarget(fake({ mark: { kind: 'dim', key: 'w0' }, obstacle: 'o1', floor: middle }), at(0), 0, 0)).toEqual({ kind: 'dim', key: 'w0' });
  expect(tapTarget(fake({ mark: { kind: 'opening', key: 'd1' }, obstacle: 'o1', floor: middle }), at(0), 0, 0)).toEqual({ kind: 'opening', key: 'd1' });
});

test("an obstacle beats the picked room's edge", () => {
  expect(tapTarget(fake({ obstacle: 'o1', floor: { x: 2000, y: 50 }, room: room.id }), at(0), 0, 0)).toEqual({ kind: 'obstacle', key: 'o1' });
});

test(`near the picked room's wall is its edge; ${EDGE_TAP_MM + 10} mm in is the room`, () => {
  const t = tapTarget(fake({ floor: { x: 2000, y: EDGE_TAP_MM - 10 }, room: room.id }), at(0), 0, 0);
  expect(t.kind).toBe('edge');
  const e = roomEdge(room, (t as { index: number }).index);
  expect(Math.min(e.a.y, e.b.y)).toBe(0); // the wall along y = 0
  expect(tapTarget(fake({ floor: { x: 2000, y: EDGE_TAP_MM + 10 }, room: room.id }), at(0), 0, 0)).toEqual({ kind: 'room', key: room.id });
});

test('a stair belongs to its own step: on the plan step a tap on it is a tap on its room', () => {
  const stair = { id: 's1', kind: 'stair' as const, x: 500, y: 500, w: 1000, d: 2000, tiledUnder: false, stair: defaultStair() };
  const p: Plan = { ...plan, rooms: [{ ...room, obstacles: [stair] }] };
  const f = fake({ obstacle: 's1', floor: middle, room: room.id });
  expect(tapTarget(f, at(STEP.plan, { plan: p }), 0, 0)).toEqual({ kind: 'room', key: room.id });
  expect(tapTarget(f, at(STEP.extras, { plan: p }), 0, 0)).toEqual({ kind: 'obstacle', key: 's1' });
});

test('inside a hole, away from its edges, is the hole', () => {
  const holed: PlanRoom = { ...room, poly: box(0, 0, 6000, 6000), holes: [box(2000, 2000, 2000, 2000).reverse()] };
  const p: Plan = { ...plan, rooms: [holed] };
  expect(tapTarget(fake({ floor: { x: 3000, y: 3000 }, room: holed.id }), at(0, { plan: p, room: holed }), 0, 0)).toEqual({ kind: 'hole', index: 0 });
});

test('off the floor is nothing', () => {
  expect(tapTarget(fake({ floor: { x: 9000, y: 9000 } }), at(0), 0, 0)).toEqual({ kind: 'none' });
  expect(tapTarget(fake({}), at(0), 0, 0)).toEqual({ kind: 'none' });
});

test('the number pad open: only a handle still answers', () => {
  expect(tapTarget(fake({ mark: { kind: 'dim', key: 'w0' }, floor: middle, room: room.id }), at(0, { pad: true }), 0, 0)).toEqual({ kind: 'none' });
  expect(tapTarget(fake({ handle: 'e2', floor: middle }), at(0, { pad: true }), 0, 0)).toEqual({ kind: 'handle', key: 'e2' });
});

test('the tile step: a stair, else the room; handles and labels do not answer', () => {
  const stair = { id: 's1', kind: 'stair' as const, x: 500, y: 500, w: 1000, d: 2000, tiledUnder: false, stair: defaultStair() };
  const withStair: Plan = { ...plan, rooms: [{ ...room, obstacles: [stair] }] };
  const s = at(STEP.tile, { plan: withStair, room: withStair.rooms[0] });
  expect(tapTarget(fake({ obstacle: 's1', handle: 'e0', floor: middle, room: room.id }), s, 0, 0)).toEqual({ kind: 'stair', key: 's1' });
  expect(tapTarget(fake({ handle: 'e0', mark: { kind: 'dim', key: 'w0' }, floor: middle, room: room.id }), s, 0, 0)).toEqual({ kind: 'room', key: room.id });
});

test('the tile step: a column is not a stair, the room answers', () => {
  const col = { id: 'c1', kind: 'column' as const, x: 500, y: 500, w: 300, d: 300, tiledUnder: false };
  const withCol: Plan = { ...plan, rooms: [{ ...room, obstacles: [col] }] };
  expect(tapTarget(fake({ obstacle: 'c1', floor: middle, room: room.id }), at(STEP.tile, { plan: withCol, room: withCol.rooms[0] }), 0, 0)).toEqual({ kind: 'room', key: room.id });
});

test('the wall steps: the wall standing there, else the room; a wall answers on no other step', () => {
  const wall = { roomId: room.id, edge: 2 };
  for (const s of [STEP.wallTile, STEP.wallPattern]) {
    expect(tapTarget(fake({ wall, floor: middle, room: room.id }), at(s), 0, 0)).toEqual({ kind: 'wall', key: `${room.id}:2` });
    expect(tapTarget(fake({ handle: 'e0', floor: middle, room: room.id }), at(s), 0, 0)).toEqual({ kind: 'room', key: room.id });
  }
  for (const s of [STEP.plan, STEP.extras, STEP.tile, STEP.pattern, STEP.price]) expect(tapTarget(fake({ wall, floor: middle, room: room.id }), at(s), 0, 0).kind).not.toBe('wall');
});

test('the price step: the room', () => {
  expect(tapTarget(fake({ obstacle: 'o1', floor: middle, room: room.id }), at(STEP.price), 0, 0)).toEqual({ kind: 'room', key: room.id });
});

test("the stair and balcony step: the picked balcony's arrow, a door or what stands in a room, else the room; no edges or holes", () => {
  expect(tapTarget(fake({ handle: 'e0', floor: middle, room: room.id }), at(STEP.extras), 0, 0)).toEqual({ kind: 'handle', key: 'e0' });
  expect(tapTarget(fake({ mark: { kind: 'opening', key: 'd1' }, floor: middle, room: room.id }), at(STEP.extras), 0, 0)).toEqual({ kind: 'opening', key: 'd1' });
  expect(tapTarget(fake({ obstacle: 'o1', floor: middle, room: room.id }), at(STEP.extras), 0, 0)).toEqual({ kind: 'obstacle', key: 'o1' });
  expect(tapTarget(fake({ floor: { x: 3000, y: 50 }, room: room.id }), at(STEP.extras), 0, 0)).toEqual({ kind: 'room', key: room.id });
});

test('the first-run guide takes any touch, on the plan step', () => {
  expect(tapTarget(fake({ handle: 'e1', floor: middle }), at(0, { coach: true }), 0, 0)).toEqual({ kind: 'coach' });
  expect(tapTarget(fake({ floor: middle, room: room.id }), at(STEP.tile, { coach: true }), 0, 0)).toEqual({ kind: 'room', key: room.id });
});

test('tapKinds lists every kind tapTarget can give in a state, and only those', () => {
  const stair = { id: 's1', kind: 'stair' as const, x: 500, y: 500, w: 1000, d: 2000, tiledUnder: false, stair: defaultStair() };
  const holed: PlanRoom = { ...room, poly: box(0, 0, 6000, 6000), holes: [box(2000, 2000, 2000, 2000).reverse()], obstacles: [stair, { id: 'c1', kind: 'column' as const, x: 4500, y: 4500, w: 300, d: 300, tiledUnder: false }] };
  const p: Plan = { ...plan, rooms: [holed] };
  const answers = [
    fake({ obstacle: 'c1', floor: middle, room: room.id }),
    fake({ handle: 'e0', floor: middle, room: room.id }),
    fake({ mark: { kind: 'dim', key: 'w0' }, floor: middle }),
    fake({ mark: { kind: 'opening', key: 'd1' }, floor: middle }),
    fake({ obstacle: 's1', floor: middle, room: room.id }),
    fake({ floor: { x: 3000, y: 50 }, room: room.id }),
    fake({ floor: { x: 3000, y: 3000 }, room: room.id }),
    fake({ floor: { x: 1000, y: 1000 }, room: room.id }),
    fake({}),
  ];
  for (const step of [STEP.plan, STEP.extras, STEP.tile, STEP.price])
    for (const pad of [false, true])
      for (const coach of [false, true]) {
        const s = at(step, { plan: p, room: holed, pad, coach });
        const kinds = tapKinds(s);
        const got = new Set(answers.map((f) => tapTarget(f, s, 0, 0).kind));
        for (const k of got) expect(kinds, `step ${step} pad ${pad} coach ${coach}: ${k}`).toContain(k);
        for (const k of kinds) expect(got, `step ${step} pad ${pad} coach ${coach}: ${k} never given`).toContain(k);
      }
});

test('every target has a short id', () => {
  expect(targetId({ kind: 'coach' })).toBe('coach');
  expect(targetId({ kind: 'handle', key: 'e2' })).toBe('handle:e2');
  expect(targetId({ kind: 'dim', key: 'door:d1' })).toBe('dim:door:d1');
  expect(targetId({ kind: 'opening', key: 'd1' })).toBe('opening:d1');
  expect(targetId({ kind: 'obstacle', key: 'o1' })).toBe('obstacle:o1');
  expect(targetId({ kind: 'stair', key: 's1' })).toBe('stair:s1');
  expect(targetId({ kind: 'edge', index: 3, hole: null })).toBe('edge:3');
  expect(targetId({ kind: 'hole', index: 0 })).toBe('hole:0');
  expect(targetId({ kind: 'room', key: 'r1' })).toBe('room:r1');
  expect(targetId({ kind: 'none' })).toBe('none');
});
