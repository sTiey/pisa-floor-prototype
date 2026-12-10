import * as THREE from 'three';

/**
 * One finger (or the mouse) turning the view turns it round the floor point first touched, not round the
 * point the view happens to look at (Tai 2026-12-10: "an invisible point it turns round, not where the finger
 * is"). three's OrbitControls can only turn round its target, and moving the target to the finger would swing
 * the view round to look at it; here the camera and its target are turned together round the touched point,
 * so that point holds still on the screen while everything turns round it.
 *
 * Sideways: round the upright line through the point. Up and down: round the level line through it across
 * the screen. The target is then set back on the floor along the same line of sight (scene.ts), and a turn that
 * would tip the view past the controls' limits (down toward the floor, or past straight down) is cut short.
 */
export interface OrbitLimits {
  /** Largest angle from straight down, as OrbitControls.maxPolarAngle. */
  maxPolar: number;
  /** Smallest, a hair above straight down (past it the view flips). */
  minPolar: number;
}

const UP = new THREE.Vector3(0, 1, 0);

/** Angle of the line of sight from straight down, for a camera at `cam` looking at `target`. */
const polar = (cam: THREE.Vector3, target: THREE.Vector3) => {
  const d = cam.clone().sub(target);
  return Math.acos(THREE.MathUtils.clamp(d.y / d.length(), -1, 1));
};

/** The floor (y = 0) point on the line from `cam` through `target`, or null if that line never meets it. */
export function onFloor(cam: THREE.Vector3, target: THREE.Vector3): THREE.Vector3 | null {
  const dy = target.y - cam.y;
  if (dy > -1e-6 || cam.y <= 0) return null;
  return cam.clone().lerp(target, cam.y / -dy);
}

/**
 * Turn `cam` and `target` (both changed in place) by `yaw` round the upright line through `pivot`, then by
 * `pitch` round the level line through it: the change in the line of sight's angle from straight down
 * (positive toward the horizon). The pitch is cut to stay within `lim`. Returns the pitch actually given.
 */
export function orbitAbout(cam: THREE.Vector3, target: THREE.Vector3, pivot: THREE.Vector3, yaw: number, pitch: number, lim: OrbitLimits): number {
  for (const v of [cam, target]) v.sub(pivot).applyAxisAngle(UP, yaw).add(pivot);
  if (!pitch) return 0;
  // round the level line across the screen: square to the line of sight, flat (straight down: none to turn on)
  const look0 = target.clone().sub(cam);
  if (look0.x * look0.x + look0.z * look0.z < 1e-12) return 0;
  const tryPitch = (a: number) => {
    const look = target.clone().sub(cam);
    // the turn that tips the line of sight toward the horizon (its angle from straight down grows)
    const axis = new THREE.Vector3(-look.z, 0, look.x).normalize();
    const c = cam.clone().sub(pivot).applyAxisAngle(axis, a).add(pivot);
    const t = target.clone().sub(pivot).applyAxisAngle(axis, a).add(pivot);
    const f = onFloor(c, t);
    if (!f || c.y <= 0) return null;
    // over the top: tipped past straight down, the line of sight points the other way across the floor and
    // the view flips half round (its angle from straight down alone looks fine; Tai 2026-12-10 on the iPad,
    // near the view from above: "the camera flips back and forth")
    const after = f.clone().sub(c);
    if (after.x * look.x + after.z * look.z <= 0) return null;
    const p = polar(c, f);
    return p <= lim.maxPolar && p >= lim.minPolar ? { c, t: f } : null;
  };
  // in steps of at most a degree, so a big turn cannot hop over a forbidden stretch (past straight down) and
  // land on its far side; stop at the limit (the last step halved down to what still fits)
  const n = Math.max(1, Math.ceil(Math.abs(pitch) / (Math.PI / 180)));
  let given = 0;
  for (let i = 0; i < n; i++) {
    let a = pitch / n, got = null;
    for (let k = 0; k < 8 && !(got = tryPitch(a)); k++) a /= 2;
    if (!got) break;
    cam.copy(got.c);
    target.copy(got.t);
    given += a;
    if (Math.abs(a) < Math.abs(pitch / n)) break;
  }
  return given;
}
