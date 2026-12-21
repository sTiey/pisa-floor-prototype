import { pointInPolygon } from '../engine/geometry';
import type { Polygon, Pt } from '../engine/types';

/*
 * Which walls step down as the view turns (Tai 2026-12-09: "the old way, smarter"). The old way dropped a
 * wall when its line, run on for ever, passed between the camera and the point it looked at: every piece
 * on one line rose and fell together, and a piece that hid a room could stand while one beside the view
 * dropped. Now each piece (walls already break where another room meets them) asks what of the floor it
 * hides from the eye: its shadow cast from the camera onto the floor. A piece steps down when that shadow
 * falls on the room the view looks at (scene.ts also drops an outer wall whose outside the camera sees);
 * the rest stand, so the other rooms keep their walls and still read as rooms. All in plan mm.
 */

/** Points spread over a room's floor: what a wall can hide of it. */
export interface Floor {
  pts: Pt[];
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Floor points every 20 cm, further apart in a big room so there are never many more than MAX_SAMPLES. */
const STEP_MM = 200;
const MAX_SAMPLES = 1500;
/** A wall hides a room when its shadow covers at least this many of the room's points (0.08 m² and up). */
const HIDES_MIN = 2;
/** An eye no higher than a wall's top sees nothing behind it: the shadow reaches this many times as far. */
const FAR = 50;

export function floorOf(poly: Polygon, holes: Polygon[] = []): Floor {
  const xs = poly.map((p) => p.x), ys = poly.map((p) => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const step = Math.max(STEP_MM, Math.sqrt(((maxX - minX) * (maxY - minY)) / MAX_SAMPLES));
  const pts: Pt[] = [];
  for (let x = minX + step / 2; x < maxX; x += step)
    for (let y = minY + step / 2; y < maxY; y += step) {
      const q = { x, y };
      if (pointInPolygon(q, poly) && !holes.some((h) => pointInPolygon(q, h))) pts.push(q);
    }
  return { pts, minX, minY, maxX, maxY };
}

/**
 * Whether a wall standing on a..b, topMm high, hides any of `floor` from an eye at `eye`, eyeH mm up: the
 * floor behind the wall out to where the sight line over its top comes down.
 */
export function hides(a: Pt, b: Pt, topMm: number, eye: Pt, eyeH: number, floor: Floor): boolean {
  const k = eyeH > topMm * 1.02 ? eyeH / (eyeH - topMm) : FAR;
  const far = (p: Pt) => ({ x: eye.x + (p.x - eye.x) * k, y: eye.y + (p.y - eye.y) * k });
  const shadow = [a, b, far(b), far(a)];
  const xs = shadow.map((p) => p.x), ys = shadow.map((p) => p.y);
  const x0 = Math.max(Math.min(...xs), floor.minX), x1 = Math.min(Math.max(...xs), floor.maxX);
  const y0 = Math.max(Math.min(...ys), floor.minY), y1 = Math.min(Math.max(...ys), floor.maxY);
  if (x0 > x1 || y0 > y1) return false;
  let n = 0;
  for (const p of floor.pts) if (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1 && pointInPolygon(p, shadow) && ++n >= HIDES_MIN) return true;
  return false;
}

/** The room the view looks at: the one its target stands in, else the one whose floor comes nearest. */
export function lookedAt<R extends { poly: Polygon; holes?: Polygon[]; floor: Floor }>(target: Pt, rooms: R[]): R | null {
  const inside = rooms.find((r) => pointInPolygon(target, r.poly) && !(r.holes ?? []).some((h) => pointInPolygon(target, h)));
  if (inside) return inside;
  let best: R | null = null, bd = Infinity;
  for (const r of rooms)
    for (const p of r.floor.pts) {
      const d = (p.x - target.x) ** 2 + (p.y - target.y) ** 2;
      if (d < bd) [bd, best] = [d, r];
    }
  return best;
}

/** The lowest a wall steps down to, and the steps it stops on (Tai 2026-12-21: down only as far as the room needs). */
export const CUT_MM = 300;
const STEP_DOWN_MM = 100;

/**
 * How high a wall on a..b (topMm whole) may stand and still hide none of `floor` from the eye: the highest 10 cm step
 * that hides nothing, never under CUT_MM. A higher wall throws a longer shadow, so the steps are searched by halves.
 */
export function clearHeight(a: Pt, b: Pt, topMm: number, eye: Pt, eyeH: number, floor: Floor): number {
  if (!hides(a, b, topMm, eye, eyeH, floor)) return topMm;
  // steps CUT_MM, CUT_MM + 100 … under the top: the highest that hides nothing
  let lo = 0, hi = Math.floor((topMm - 1 - CUT_MM) / STEP_DOWN_MM);
  if (hi < 0 || hides(a, b, CUT_MM, eye, eyeH, floor)) return CUT_MM;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (hides(a, b, CUT_MM + mid * STEP_DOWN_MM, eye, eyeH, floor)) hi = mid - 1;
    else lo = mid;
  }
  return CUT_MM + lo * STEP_DOWN_MM;
}

/** A wall's height to ease to, and since when it has been free to rise (null: not waiting). */
export interface WallGoal {
  goal: number;
  hold: { since: number } | null;
}

/** Rising needs this much more room, held this long; standing whole again needs only the hold. */
const RISE_MM = 200;
const HOLD_MS = 250;

/**
 * Down at once (a wall in the way never waits), up only when clearly free (RISE_MM more, or whole) and held for
 * HOLD_MS: turning the view back and forth across the line does not make a wall bounce (Tai 2026-12-21).
 */
export function nextGoal(s: WallGoal, wanted: number, topMm: number, now: number): WallGoal {
  if (wanted < s.goal) return { goal: wanted, hold: null };
  if (wanted === s.goal || (wanted < topMm && wanted - s.goal < RISE_MM)) return { goal: s.goal, hold: null };
  const hold = s.hold ?? { since: now };
  return now - hold.since >= HOLD_MS ? { goal: wanted, hold: null } : { goal: s.goal, hold };
}
