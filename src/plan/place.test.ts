import { describe, expect, test } from 'vitest';
import { cleanOpenings } from './adjacency';
import { openingOn, resizeWindow, wallNear, windowOn, windowWalls } from './place';
import { box, newPlan, type Plan } from './types';

// two rooms side by side, 4 x 3 m and 3 x 3 m, a 100 mm wall between
const plan = (): Plan => {
  const p = newPlan();
  const r = p.rooms[0];
  return { ...p, rooms: [{ ...r, id: 'a', poly: box(0, 0, 4000, 3000) }, { ...r, id: 'b', poly: box(4100, 0, 3000, 3000), obstacles: [] }], openings: [] };
};

describe('a door where the finger comes down (Tai 2026-12-10)', () => {
  test('the nearest wall within reach, on the tap side of a shared wall', () => {
    const p = plan();
    const left = wallNear(p, { x: 3980, y: 1500 }, 200);
    const right = wallNear(p, { x: 4120, y: 1500 }, 200);
    expect(left?.roomId).toBe('a');
    expect(right?.roomId).toBe('b');
    expect(wallNear(p, { x: 2000, y: 1500 }, 200)).toBeNull();
  });
  test('centred on the tap, kept inside the wall; a shared wall joins the two rooms', () => {
    const p = plan();
    const hit = wallNear(p, { x: 3990, y: 300 }, 200)!;
    const r = openingOn(p, hit.roomId, hit.edge, 'door', hit.at)!;
    const o = r.plan.openings.find((x) => x.id === r.id)!;
    expect(o.widthMm).toBe(800);
    expect(o.roomB).toBe('b');
    expect(o.offsetMm).toBeGreaterThanOrEqual(0);
    expect(o.offsetMm + o.widthMm).toBeLessThanOrEqual(3000);
  });
});

describe("Pisa's window on an outer wall (Tai 2026-12-11)", () => {
  test('two sashes centred on the tap; never on a wall to another room', () => {
    const p = plan();
    const r = windowOn(p, 'a', 0, 2000)!;
    const o = r.plan.openings.find((x) => x.id === r.id)!;
    expect(o).toMatchObject({ kind: 'window', sashes: 2, widthMm: 1600, offsetMm: 1200 });
    expect(o.roomB).toBeUndefined();
    expect(windowOn(p, 'a', 1, 1500)).toBeNull(); // edge 1 is the wall shared with b
  });
  test('a sash more grows to the side with room, until the wall is full; then none', () => {
    let p = windowOn(plan(), 'a', 0, 3500)!.plan;
    const id = p.openings[0].id;
    expect(p.openings[0].offsetMm).toBe(2400);
    p = resizeWindow(p, id, 1)!;
    expect(p.openings[0]).toMatchObject({ sashes: 3, widthMm: 2400, offsetMm: 1600 });
    p = resizeWindow(p, id, 1)!;
    p = resizeWindow(p, id, 1)!;
    expect(p.openings[0]).toMatchObject({ sashes: 5, widthMm: 4000, offsetMm: 0 });
    expect(resizeWindow(p, id, 1)).toBeNull();
    expect(resizeWindow(p, id, -1)!.openings[0].sashes).toBe(4);
  });
  test('the walls offered leave out the doors and windows in them', () => {
    const p = windowOn(plan(), 'a', 0, 2000)!.plan;
    const spans = windowWalls(p).filter((w) => w.a.y === 0 && w.b.y === 0 && w.b.x <= 4000);
    expect(spans.map((w) => [w.a.x, w.b.x].sort((x, y) => x - y))).toEqual([[0, 1200], [2800, 4000]]);
  });
  test('a window that comes to face a room goes', () => {
    const p = plan();
    const q = cleanOpenings({ ...p, openings: [{ id: 'w', kind: 'window', sashes: 1, roomA: 'a', edgeA: 1, offsetMm: 1000, widthMm: 800 }] });
    expect(q.openings).toHaveLength(0);
  });
});
