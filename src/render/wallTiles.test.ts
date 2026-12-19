import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { box, newPlan, type Plan } from '../plan/types';
import { wallFaces } from '../plan/walls';
import { polygonArea } from '../engine/geometry';
import { layoutRoom } from '../engine/layout';
import { buildRegion } from '../engine/region';
import { cutPlanes, faceMatrix, piecesOf, ribsOf } from './wallTiles';

const plan: Plan = { ...newPlan(), rooms: [{ id: 'r', name: 'r', poly: box(0, 0, 4000, 3000), obstacles: [], finish: null, site: { wet: false } }] };
const faces = wallFaces(plan, plan.rooms[0]);
/** The middle of the room, at eye height, in the world. */
const eye = new THREE.Vector3(2, 1.3, -1.5);

describe('a wall stood up from its plane', () => {
  test.each([0, 1, 2, 3])('wall %i: left end at the left as seen from the room, y up, faces into the room', (i) => {
    const f = faces[i], m = faceMatrix(f);
    const at = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z).applyMatrix4(m);
    const mid = at(f.len / 2000, 1.3);
    expect(at(0, 2).y).toBeCloseTo(2);
    // stepping out of the wall comes nearer the middle of the room
    expect(at(f.len / 2000, 1.3, 0.5).distanceTo(eye)).toBeLessThan(mid.distanceTo(eye));
    // looking from the middle at the wall, x = 0 is on the left
    const cam = new THREE.PerspectiveCamera(90, 1, 0.1, 100);
    cam.position.copy(eye);
    cam.lookAt(mid);
    cam.updateMatrixWorld();
    expect(at(0, 1.3).project(cam).x).toBeLessThan(at(f.len / 1000, 1.3).project(cam).x);
    // not turned inside out
    expect(m.determinant()).toBeCloseTo(1);
  });
});

describe('the solid pieces behind a wall', () => {
  const f = faces[0]; // along y = 0, from x = 0 to 4000; its left end seen from the room is x = 4000
  test('its own, the far side of the wall the other room built, none that is elsewhere', () => {
    expect(piecesOf(f, [{ a: { x: 0, y: 0 }, b: { x: 4200, y: 0 }, T: 0.2 }])).toEqual([{ wall: 0, x0: 0, x1: 4000 }]);
    expect(piecesOf(f, [{ a: { x: 4000, y: -100 }, b: { x: 1500, y: -100 }, T: 0.1 }, { a: { x: 0, y: 0 }, b: { x: 1500, y: 0 }, T: 0.2 }])).toEqual([
      { wall: 0, x0: 0, x1: 2500 },
      { wall: 1, x0: 2500, x1: 4000 },
    ]);
    expect(piecesOf(f, [{ a: { x: 0, y: 3000 }, b: { x: 4000, y: 3000 }, T: 0.2 }, { a: { x: 0, y: 0 }, b: { x: 0, y: 3000 }, T: 0.2 }])).toEqual([]);
  });
  test('cut off above, and at the end another piece carries on from', () => {
    const [top, end, ...rest] = cutPlanes(f, { wall: 0, x0: 0, x1: 2500 });
    expect(rest).toEqual([]);
    top.constant = 1;
    expect(top.distanceToPoint(new THREE.Vector3(1, 0.5, 0))).toBeGreaterThan(0);
    expect(top.distanceToPoint(new THREE.Vector3(1, 1.5, 0))).toBeLessThan(0);
    // x 2500 from the left end is plan x 1500: kept on the 4000 side of it
    expect(end.distanceToPoint(new THREE.Vector3(2, 1, 0))).toBeCloseTo(0.5);
    expect(end.distanceToPoint(new THREE.Vector3(1, 1, 0))).toBeCloseTo(-0.5);
  });
});

test('a slatted board: its ribs evenly spaced over the boards, cut with the board at the ceiling', () => {
  const tile = { lengthMm: 2800, widthMm: 160 };
  const l = layoutRoom(buildRegion(box(0, 0, 480, 2600), [], []), { tile, jointMm: 0, pattern: 'straight', angleDeg: 90, start: 'corner' });
  expect(l.pieces).toHaveLength(3);
  const ribs = l.pieces.flatMap((p) => ribsOf(p, tile, 4, 10));
  expect(ribs).toHaveLength(12);
  const left = ribs.map((r) => Math.min(...r.outer.map((q) => q.x))).sort((a, b) => a - b);
  left.slice(1).forEach((x, i) => expect(x - left[i]).toBeCloseTo(40, 1));
  for (const r of ribs) expect(polygonArea(r.outer)).toBeCloseTo(30 * 2600, -1);
});
