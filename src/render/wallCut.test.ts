import { describe, expect, it } from 'vitest';
import type { Polygon, Pt } from '../engine/types';
import { floorOf, hides, lookedAt } from './wallCut';

const rect = (x0: number, y0: number, x1: number, y1: number): Polygon => [
  { x: x0, y: y0 },
  { x: x1, y: y0 },
  { x: x1, y: y1 },
  { x: x0, y: y1 },
];
// two rooms side by side, a 10 cm wall between them; walls 2.6 m high
const A = rect(0, 0, 4000, 3500), B = rect(4100, 0, 8100, 3500);
const TOP = 2600;
const rooms = [
  { id: 'A', poly: A, floor: floorOf(A) },
  { id: 'B', poly: B, floor: floorOf(B) },
];
const fA = rooms[0].floor, fB = rooms[1].floor;
// the eye in front of the rooms and to the left, 8 m up
const eye: Pt = { x: -4000, y: -6000 };
const H = 8000;
const pt = (x: number, y: number): Pt => ({ x, y });

describe('which walls step down: the floor a wall hides from the eye', () => {
  it("a room's near wall hides its floor, its far wall does not", () => {
    expect(hides(pt(0, 0), pt(4000, 0), TOP, eye, H, fA)).toBe(true); // front, facing the eye
    expect(hides(pt(0, 0), pt(0, 3500), TOP, eye, H, fA)).toBe(true); // left, the eye outside it
    expect(hides(pt(0, 3500), pt(4000, 3500), TOP, eye, H, fA)).toBe(false); // back
    expect(hides(pt(4000, 0), pt(4000, 3500), TOP, eye, H, fA)).toBe(false); // right
  });

  it('the wall between two rooms hides the far one only', () => {
    expect(hides(pt(4000, 0), pt(4000, 3500), TOP, eye, H, fB)).toBe(true);
    expect(hides(pt(4100, 0), pt(4100, 3500), TOP, eye, H, fA)).toBe(false);
  });

  it('a wall well away from a room hides none of it', () => {
    expect(hides(pt(0, 3500), pt(4000, 3500), TOP, eye, H, fB)).toBe(false);
    expect(hides(pt(0, 0), pt(0, 3500), TOP, eye, H, fB)).toBe(false);
    // but the front wall of the room beside it does hide a corner of it: the sight line to (4200, 500)
    // crosses it 0.6 m up, under its top
    expect(hides(pt(0, 0), pt(4000, 0), TOP, eye, H, fB)).toBe(true);
  });

  it('an eye below the top of a wall still finds the floor behind it hidden', () => {
    expect(hides(pt(0, 0), pt(4000, 0), TOP, pt(2000, -1500), 1600, fA)).toBe(true);
    expect(hides(pt(0, 3500), pt(4000, 3500), TOP, pt(2000, -1500), 1600, fA)).toBe(false);
  });

  it('the room looked at: the one the target stands in, else the nearest', () => {
    expect(lookedAt(pt(2000, 1000), rooms)?.id).toBe('A');
    expect(lookedAt(pt(6000, 3000), rooms)?.id).toBe('B');
    expect(lookedAt(pt(9000, 1000), rooms)?.id).toBe('B');
    expect(lookedAt(pt(-500, 1000), rooms)?.id).toBe('A');
    expect(lookedAt(pt(0, 0), [])).toBeNull();
  });

  it('a hole in a room is not floor; a huge room is sampled sparsely', () => {
    const withHole = floorOf(A, [rect(1000, 1000, 3000, 2500)]);
    expect(withHole.pts.some((p) => p.x > 1000 && p.x < 3000 && p.y > 1000 && p.y < 2500)).toBe(false);
    expect(withHole.pts.length).toBeGreaterThan(0);
    const huge = floorOf(rect(0, 0, 100_000, 100_000));
    expect(huge.pts.length).toBeLessThanOrEqual(1600);
    expect(huge.pts.length).toBeGreaterThan(1000);
  });
});
