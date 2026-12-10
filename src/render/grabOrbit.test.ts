import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { onFloor, orbitAbout } from './grabOrbit';

const lim = { maxPolar: THREE.MathUtils.degToRad(72), minPolar: 0.01 };
const deg = (d: number) => (d * Math.PI) / 180;

/** Where `p` shows on the screen of a camera at `cam` looking at `target`. */
function onScreen(cam: THREE.Vector3, target: THREE.Vector3, p: THREE.Vector3) {
  const c = new THREE.PerspectiveCamera(45, 0.5, 0.05, 500);
  c.position.copy(cam);
  c.lookAt(target);
  c.updateMatrixWorld();
  const v = p.clone().project(c);
  return { x: v.x, y: v.y };
}

describe('orbitAbout', () => {
  const start = () => ({ cam: new THREE.Vector3(3, 6, 8), target: new THREE.Vector3(3, 0, 2) });
  const pivot = new THREE.Vector3(5, 0, 4);

  it('the touched point holds still on the screen as the view turns sideways and up/down', () => {
    for (const [yaw, pitch] of [[deg(30), 0], [deg(-50), 0], [0, deg(10)], [0, deg(-15)], [deg(20), deg(8)]]) {
      const { cam, target } = start();
      const before = onScreen(cam, target, pivot);
      orbitAbout(cam, target, pivot, yaw, pitch, lim);
      const after = onScreen(cam, target, pivot);
      expect(after.x).toBeCloseTo(before.x, 6);
      expect(after.y).toBeCloseTo(before.y, 6);
    }
  });

  it('the target stays on the floor; turning sideways keeps the height and the distance to the point', () => {
    const { cam, target } = start();
    const r0 = cam.distanceTo(pivot);
    orbitAbout(cam, target, pivot, deg(70), 0, lim);
    expect(target.y).toBeCloseTo(0, 9);
    expect(cam.y).toBeCloseTo(6, 9);
    expect(cam.distanceTo(pivot)).toBeCloseTo(r0, 9);
    orbitAbout(cam, target, pivot, 0, deg(12), lim);
    expect(target.y).toBeCloseTo(0, 9);
  });

  it('a positive pitch tips the line of sight toward the horizon', () => {
    const { cam, target } = start();
    const p0 = cam.clone().sub(target).angleTo(new THREE.Vector3(0, 1, 0));
    orbitAbout(cam, target, pivot, 0, deg(5), lim);
    const p1 = cam.clone().sub(target).angleTo(new THREE.Vector3(0, 1, 0));
    expect(p1 - p0).toBeCloseTo(deg(5), 6);
  });

  it('near the view from above, tipping on up does not flip the view over to the other side', () => {
    // nearly straight down (a degree), then pushed 5 degrees further over, in many small moves
    const target = new THREE.Vector3(2, 0, 2);
    const cam = new THREE.Vector3(2, 8, 2 + 8 * Math.tan(deg(1)));
    const side0 = cam.z - target.z;
    // as the app has it: a hair above straight down (a step of a degree can hop over so thin a stretch)
    const thin = { ...lim, minPolar: 0.001 };
    for (let i = 0; i < 20; i++) orbitAbout(cam, target, new THREE.Vector3(2.5, 0, 1.5), 0, -deg(0.8), thin);
    expect(Math.sign(cam.z - target.z)).toBe(Math.sign(side0));
    const p = cam.clone().sub(target).angleTo(new THREE.Vector3(0, 1, 0));
    expect(p).toBeGreaterThanOrEqual(thin.minPolar - 1e-9);
    expect(p).toBeLessThan(deg(1.1));
  });

  it('never past the limits: not down to the floor, not past straight down', () => {
    for (const pitch of [deg(80), deg(-80)]) {
      const { cam, target } = start();
      const given = orbitAbout(cam, target, pivot, 0, pitch, lim);
      expect(Math.abs(given)).toBeLessThan(Math.abs(pitch));
      const f = onFloor(cam, target)!;
      const d = cam.clone().sub(f);
      const p = Math.acos(d.y / d.length());
      expect(p).toBeLessThanOrEqual(lim.maxPolar + 1e-9);
      expect(p).toBeGreaterThanOrEqual(lim.minPolar - 1e-9);
      expect(cam.y).toBeGreaterThan(0);
    }
  });
});
