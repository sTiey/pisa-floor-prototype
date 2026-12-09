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
