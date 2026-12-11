import { describe, expect, test } from 'vitest';
import { bbox, polygonArea } from '../engine/geometry';
import { addRoom, adjacency, overlaps, removeRoom } from './adjacency';
import { pushEdge } from './edit';
import { box, newPlan, newRoom, type Plan } from './types';

const planOf = (...polys: ReturnType<typeof box>[]): Plan => ({ ...newPlan(), rooms: polys.map((p, i) => newRoom(i + 1, p)) });
const ids = (p: Plan) => p.rooms.map((r) => r.id);
const size = (p: Plan, i: number) => {
  const b = bbox(p.rooms[i].poly);
  return [b.maxX - b.minX, b.maxY - b.minY];
};

describe('rooms side by side', () => {
  test('a room added on the right edge sits a 10 cm wall away and shares 3 m of it', () => {
    const p = newPlan();
    const q = addRoom(p, ids(p)[0], 1);
    expect(q.rooms).toHaveLength(2);
    expect(bbox(q.rooms[1].poly)).toEqual({ minX: 4100, minY: 0, maxX: 7100, maxY: 3000 });
    const sh = adjacency(q);
    expect(sh).toHaveLength(1);
    expect(sh[0].a.to - sh[0].a.from).toBe(3000);
  });

  test('dragging the shared edge 50 cm moves both rooms and keeps the wall', () => {
    const p0 = newPlan();
    const q0 = addRoom(p0, ids(p0)[0], 1);
    const q = pushEdge(q0, ids(q0)[0], 1, 500);
    expect(size(q, 0)).toEqual([4500, 3000]);
    expect(size(q, 1)).toEqual([2500, 3000]);
    expect(bbox(q.rooms[1].poly).minX).toBe(4600);
    expect(adjacency(q)).toHaveLength(1);
  });

  test('a shared-edge drag that leaves the other room 20 cm wide is refused', () => {
    const p0 = newPlan();
    const q0 = addRoom(p0, ids(p0)[0], 1);
    expect(pushEdge(q0, ids(q0)[0], 1, 2800)).toBe(q0);
  });

  test('an edge pushed towards another room stops a wall away from it', () => {
    const p = planOf(box(0, 0, 4000, 3000), box(0, -5000, 4000, 3000));
    const q = pushEdge(p, ids(p)[0], 0, 3000);
    expect(bbox(q.rooms[0].poly).minY).toBe(-1900);
    expect(overlaps(q)).toBe(false);
    expect(adjacency(q)).toHaveLength(1);
  });

  test('no room is added where there is no space', () => {
    const p = planOf(box(0, 0, 4000, 3000), box(4100, 0, 3000, 3000));
    expect(addRoom(p, ids(p)[0], 1)).toBe(p);
  });

  test('removing the middle room takes its doors away', () => {
    const p = planOf(box(0, 0, 4000, 3000), box(4100, 0, 3000, 3000), box(7200, 0, 3000, 3000));
    const [a, b, c] = ids(p);
    p.openings = [
      { id: 'o1', kind: 'door', roomA: a, edgeA: 1, offsetMm: 1000, widthMm: 800, roomB: b },
      { id: 'o2', kind: 'open', roomA: b, edgeA: 1, offsetMm: 500, widthMm: 1500, roomB: c },
      { id: 'o3', kind: 'door', roomA: a, edgeA: 0, offsetMm: 500, widthMm: 800 },
    ];
    const q = removeRoom(p, b);
    expect(q.rooms).toHaveLength(2);
    expect(q.openings.map((o) => o.id)).toEqual(['o3']);
  });

  test('the last room cannot be removed', () => {
    const p = newPlan();
    expect(removeRoom(p, ids(p)[0])).toBe(p);
  });

  test('an edge made shorter stops at the far end of a door in it; the door stays put (Tai 2026-12-07)', () => {
    const p = newPlan();
    // a door to the outside: Pisa's, 982 wide (PISA_DOOR_MM)
    p.openings = [{ id: 'd', kind: 'door', roomA: ids(p)[0], edgeA: 0, offsetMm: 2500, widthMm: 982 }];
    const q = pushEdge(p, ids(p)[0], 1, -1000);
    expect(Math.max(...q.rooms[0].poly.map((v) => v.x))).toBe(3490); // the door's far end, 3482, to the next cm
    expect(q.openings[0]).toMatchObject({ offsetMm: 2500, widthMm: 982 });
  });

  test('pulling a room away from a door between two rooms stops at the door (Tai 2026-12-07: doors never shrink or vanish)', () => {
    const p = planOf(box(0, 0, 4000, 3000), box(4100, 0, 3000, 6000));
    const [a, b] = ids(p);
    p.openings = [{ id: 'd', kind: 'door', roomA: a, edgeA: 1, offsetMm: 1000, widthMm: 800, roomB: b }];
    // pull the tall room's bottom up past the first room: it stops where the door's top end is
    const q = pushEdge(p, b, 0, -3200);
    expect(adjacency(q)).toHaveLength(1);
    expect(q.openings).toMatchObject([{ id: 'd', widthMm: 800 }]);
  });

  test('a wider room beyond gets a notch, not a moved outer wall, and pushing back restores it', () => {
    const p = planOf(box(0, 0, 4000, 3000), box(-1000, 3100, 6000, 3000));
    const [a] = ids(p);
    const up = pushEdge(p, a, 2, 500);
    expect(size(up, 0)).toEqual([4000, 3500]);
    expect(polygonArea(up.rooms[1].poly)).toBeCloseTo(18e6 - 4200 * 500, 0);
    expect(overlaps(up)).toBe(false);
    const back = pushEdge(up, a, 2, -500);
    expect(back.rooms[1].poly).toHaveLength(4);
    expect(polygonArea(back.rooms[1].poly)).toBeCloseTo(18e6, 0);
  });

  test('shrinking under a wider room grows a tab into the space', () => {
    const p = planOf(box(0, 0, 4000, 3000), box(-1000, 3100, 6000, 3000));
    const down = pushEdge(p, ids(p)[0], 2, -500);
    expect(polygonArea(down.rooms[1].poly)).toBeCloseTo(18e6 + 4000 * 500, 0);
    expect(overlaps(down)).toBe(false);
  });
});

describe('review fixes (2026-12-07)', () => {
  test('a room can be added in the inside corner of an L: the box narrows to keep a wall from the L', () => {
    const p = planOf([{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 2000 }, { x: 2000, y: 2000 }, { x: 2000, y: 3000 }, { x: 0, y: 3000 }]);
    const q = addRoom(p, ids(p)[0], 2);
    expect(q).not.toBe(p);
    expect(overlaps(q)).toBe(false);
    const r = addRoom(p, ids(p)[0], 3);
    expect(r).not.toBe(p);
    expect(overlaps(r)).toBe(false);
  });

  test('a door to the outside leads into a room added in front of it', () => {
    const p = newPlan();
    p.openings = [{ id: 'd', kind: 'door', roomA: ids(p)[0], edgeA: 1, offsetMm: 1000, widthMm: 800 }];
    const q = addRoom(p, ids(p)[0], 1);
    expect(q.openings[0].roomB).toBe(q.rooms[1].id);
  });
});
