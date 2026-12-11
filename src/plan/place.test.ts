import { describe, expect, test } from 'vitest';
import { openingOn, wallNear } from './place';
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
