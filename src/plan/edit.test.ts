import { describe, expect, test } from 'vitest';
import { bbox, polygonArea } from '../engine/geometry';
import { edgeInfo, moveSplit, pushEdge, pushFurthest, setEdgeLength, splitEdge } from './edit';
import { MAX_SPAN_MM, MIN_WIDTH_MM, newPlan, type Plan } from './types';
import { validRoomPoly } from './poly';

const room0 = (p: Plan) => p.rooms[0];
const id0 = (p: Plan) => p.rooms[0].id;

describe('editing one room', () => {
  test('pushing the front edge out 500 makes the box 4 x 3.5 m', () => {
    const p = newPlan();
    const q = pushEdge(p, id0(p), 0, 500);
    const b = bbox(room0(q).poly);
    expect([b.maxX - b.minX, b.maxY - b.minY]).toEqual([4000, 3500]);
    expect(room0(q).poly).toHaveLength(4);
  });

  test('a drag past what can be done stops at the limit, not where it began (Tai 2026-12-12)', () => {
    const p = newPlan();
    // pulled in 10 m: the 3 m room would be gone; it stops at its narrowest
    expect(pushEdge(p, id0(p), 0, -10_000)).toBe(p);
    const q = pushFurthest(p, id0(p), 0, -10_000);
    const b = bbox(room0(q.plan).poly);
    expect(b.maxY - b.minY).toBe(MIN_WIDTH_MM);
    expect(q.d).toBe(-(3000 - MIN_WIDTH_MM));
    // one more step is refused; within what can be done, it is plain pushEdge
    expect(pushEdge(q.plan, id0(q.plan), 0, -10)).toBe(q.plan);
    expect(pushFurthest(p, id0(p), 0, 500)).toEqual({ plan: pushEdge(p, id0(p), 0, 500), d: 500 });
  });

  test('drags snap to 1 cm', () => {
    const p = newPlan();
    const b = bbox(room0(pushEdge(p, id0(p), 1, 123)).poly);
    expect(b.maxX - b.minX).toBe(4120);
  });

  test('an edge pushed past 100 m stops at 100 m (Tai 2026-12-08: a room ran to 1.4 km)', () => {
    const p = newPlan();
    const q = pushEdge(p, id0(p), 1, 250_000);
    const b = bbox(room0(q).poly);
    expect(b.maxX - b.minX).toBe(MAX_SPAN_MM);
    // already at the limit: nothing further
    expect(pushEdge(q, id0(q), 1, 500)).toBe(q);
    // typed: the same stop
    const t = setEdgeLength(p, id0(p), 0, 150_000);
    const c = bbox(room0(t).poly);
    expect(c.maxX - c.minX).toBe(MAX_SPAN_MM);
  });

  test('a room more than 100 m across is not a valid room', () => {
    const sq = (w: number, d: number) => [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: d }, { x: 0, y: d }];
    expect(validRoomPoly(sq(MAX_SPAN_MM, 3000))).toBe(true);
    expect(validRoomPoly(sq(MAX_SPAN_MM + 10, 3000))).toBe(false);
    expect(validRoomPoly(sq(3000, MAX_SPAN_MM + 10))).toBe(false);
  });

  test('a drag that leaves the room 20 cm deep is refused', () => {
    const p = newPlan();
    expect(pushEdge(p, id0(p), 0, -2800)).toBe(p);
  });

  test('the normal of the front edge points out of the room', () => {
    const e = edgeInfo(room0(newPlan()), 0);
    expect(e.normal).toEqual({ x: 0, y: -1 });
    expect(e.len).toBe(4000);
  });

  test('split the front edge, push the right half out 28 cm: an L of 12.56 m2', () => {
    const p = newPlan();
    const s = splitEdge(p, id0(p), 0);
    expect(room0(s).poly).toHaveLength(5);
    expect(room0(s).poly[1]).toEqual({ x: 2000, y: 0 });
    const q = pushEdge(s, id0(s), 1, 280);
    expect(room0(q).poly).toHaveLength(6);
    expect(polygonArea(room0(q).poly)).toBeCloseTo(12e6 + 2000 * 280, 0);
  });

  test('pushing that half back into line merges the two halves again', () => {
    const p = newPlan();
    const s = splitEdge(p, id0(p), 0);
    const q = pushEdge(s, id0(s), 1, 280);
    const back = pushEdge(q, id0(q), 2, -280);
    expect(room0(back).poly).toHaveLength(4);
    expect(polygonArea(room0(back).poly)).toBeCloseTo(12e6, 0);
  });

  test('a split needs 30 cm each side', () => {
    const p = newPlan();
    expect(splitEdge(p, id0(p), 0, 200)).toBe(p);
  });

  test('moving a split point near the end of the edge stops 30 cm short (onto the corner, it goes)', () => {
    const p = newPlan();
    const s = splitEdge(p, id0(p), 0);
    expect(room0(moveSplit(s, id0(s), 1, 3800)).poly[1]).toEqual({ x: 3700, y: 0 });
    expect(room0(moveSplit(s, id0(s), 1, 200)).poly[1]).toEqual({ x: 300, y: 0 });
  });

  test('moveSplit on a real corner changes nothing', () => {
    const p = newPlan();
    expect(moveSplit(p, id0(p), 1, 1000)).toBe(p);
  });

  test('a door on the dragged edge moves with it', () => {
    const p: Plan = { ...newPlan() };
    p.openings = [{ id: 'd', kind: 'door', roomA: id0(p), edgeA: 0, offsetMm: 1000, widthMm: 982 }]; // to the outside: PISA_DOOR_MM
    const q = pushEdge(p, id0(p), 0, 500);
    const o = q.openings[0];
    const e = edgeInfo(room0(q), o.edgeA);
    expect(e.a.y).toBe(-500);
    expect(o.offsetMm).toBe(1000);
  });
});

describe('typing an edge length', () => {
  test('the far corner moves: front edge 4 m -> 5.2 m', () => {
    const p = newPlan();
    const q = setEdgeLength(p, id0(p), 0, 5200);
    const b = bbox(room0(q).poly);
    expect([b.maxX - b.minX, b.maxY - b.minY]).toEqual([5200, 3000]);
  });

  test('works the same on the back edge, which runs the other way', () => {
    const p = newPlan();
    const b = bbox(room0(setEdgeLength(p, id0(p), 2, 3500)).poly);
    expect(b.maxX - b.minX).toBe(3500);
  });
});
