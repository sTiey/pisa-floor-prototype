import { bbox, pointInPolygon } from '../engine/geometry';
import { obstaclePath } from '../engine/region';
import { stairOf } from '../engine/stair';
import type { Polygon, Pt } from '../engine/types';
import { balconyRails } from '../plan/balcony';
import { balconyFrame } from '../plan/rails';
import { edgeGeom } from '../plan/poly';
import type { Plan, PlanRoom } from '../plan/types';

/*
 * Where a person stands to look at a stair or a balcony in the finished room (spec 2026-12-19 stair-balcony §7):
 * the quote's picture of a rail is taken from there, not from over the house. Plan millimetres, no DOM.
 */

export interface EyeView {
  from: Pt;
  to: Pt;
  /** The picture's height (degrees), for a 4:3 picture. */
  fovDeg: number;
  /** The stair climbs through the ceiling here (its box): the ceiling is open over it. */
  shaft?: { x0: number; y0: number; x1: number; y1: number };
}

/** Nobody stands closer than this to a wall or a thing. */
export const STAND_OFF_MM = 350;

const segDist = (q: Pt, a: Pt, b: Pt) => {
  const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / L));
  return Math.hypot(a.x + dx * t - q.x, a.y + dy * t - q.y);
};
const ringDist = (q: Pt, p: Polygon) => Math.min(...p.map((a, i) => segDist(q, a, p[(i + 1) % p.length])));
/** Whether the straight look from a to b runs over a thing's footprint (its own edge aside). */
function over(a: Pt, b: Pt, p: Polygon): boolean {
  for (let k = 1; k < 40; k++) {
    const q = { x: a.x + ((b.x - a.x) * k) / 40, y: a.y + ((b.y - a.y) * k) / 40 };
    if (pointInPolygon(q, p) && ringDist(q, p) > 30) return true;
  }
  return false;
}

function standing(room: PlanRoom): Pt[] {
  const b = bbox(room.poly), things = room.obstacles.map(obstaclePath);
  const out: Pt[] = [];
  for (let x = b.minX + STAND_OFF_MM; x <= b.maxX - STAND_OFF_MM; x += 150)
    for (let y = b.minY + STAND_OFF_MM; y <= b.maxY - STAND_OFF_MM; y += 150) {
      const q = { x, y };
      if (!pointInPolygon(q, room.poly) || ringDist(q, room.poly) < STAND_OFF_MM - 1) continue;
      if ((room.holes ?? []).some((h) => pointInPolygon(q, h) || ringDist(q, h) < STAND_OFF_MM)) continue;
      if (things.some((t) => pointInPolygon(q, t) || ringDist(q, t) < STAND_OFF_MM)) continue;
      out.push(q);
    }
  return out;
}

const best = (spots: Pt[], cost: (q: Pt) => number) => spots.reduce<{ q: Pt; c: number } | null>((m, q) => {
  const c = cost(q);
  return !m || c < m.c ? { q, c } : m;
}, null)?.q;

/** A stair from the room it stands in: its rail three-quarters on, its first step in front, nothing of its own in the way. */
export function eyeOnStair(room: PlanRoom, id: string): EyeView | null {
  const o = room.obstacles.find((x) => x.id === id), st = o && stairOf(o);
  if (!o || !st) return null;
  const body = obstaclePath(o);
  const posts = st.rail.map((n) => ({ x: o.x + n.x, y: o.y + n.y }));
  const c = { x: o.x + o.w / 2, y: o.y + o.d / 2 };
  const first = st.steps[0], foot = { x: o.x + (first.x0 + first.x1) / 2, y: o.y + (first.y0 + first.y1) / 2 };
  const run = posts.length > 1 ? { x: posts[1].x - posts[0].x, y: posts[1].y - posts[0].y } : { x: -first.front.x, y: -first.front.y };
  const R = Math.hypot(run.x, run.y) || 1;
  const want = Math.max(2600, Math.hypot(o.w, o.d) * 1.05);
  const q = best(standing(room), (p) => {
    const dx = c.x - p.x, dy = c.y - p.y, d = Math.hypot(dx, dy) || 1;
    const along = (dx * run.x + dy * run.y) / (d * R); // 1: looking straight up the first flight
    const hidden = posts[0] && over(p, posts[0], body) ? 1.5 : 0;
    const behind = (p.x - foot.x) * first.front.x + (p.y - foot.y) * first.front.y < 0 ? 0.35 : 0;
    return Math.abs(d - want) / want + Math.abs(along - 0.62) + hidden + behind;
  });
  if (!q) return null;
  return { from: q, to: c, fovDeg: 58, shaft: { x0: o.x, y0: o.y, x1: o.x + o.w, y1: o.y + o.d } };
}

/** A balcony from the room it opens off: through the doorway to its front rail, the room's floor and walls round it. */
export function eyeOnBalcony(plan: Plan, id: string): EyeView | null {
  const placed = balconyFrame(plan, id);
  const n = placed ? placed.floor.posts.map(placed.at) : balconyRails(plan, id)[0]?.nodes;
  const door = plan.openings.find((x) => x.roomA === id || x.roomB === id);
  const home = plan.rooms.find((r) => r.id === (door?.roomA === id ? door.roomB : door?.roomA));
  const A = plan.rooms.find((r) => r.id === door?.roomA);
  if (!n?.length || !door || !home || !A) return null;
  const e = edgeGeom(A.poly, door.edgeA), m = door.offsetMm + door.widthMm / 2;
  const mid = { x: e.a.x + e.t.x * m, y: e.a.y + e.t.y * m };
  const c = { x: n.reduce((s, p) => s + p.x, 0) / n.length, y: n.reduce((s, p) => s + p.y, 0) / n.length };
  // out of the house through the doorway
  const out = { x: c.x - mid.x, y: c.y - mid.y }, sx = Math.abs(e.normal.x) * Math.sign(out.x || 1), sy = Math.abs(e.normal.y) * Math.sign(out.y || 1);
  const q = best(standing(home), (p) => {
    const dx = mid.x - p.x, dy = mid.y - p.y, d = Math.hypot(dx, dy) || 1;
    const on = (dx * sx + dy * sy) / d; // 1: square to the doorway
    const things = home.obstacles.some((o) => over(p, mid, obstaclePath(o))) ? 1.5 : 0;
    return Math.abs(d - 3500) / 3500 + 2 * Math.abs(on - 0.88) + things;
  });
  if (q && !home.obstacles.some((o) => over(q, mid, obstaclePath(o)))) return { from: q, to: { x: (mid.x * 2 + c.x) / 3, y: (mid.y * 2 + c.y) / 3 }, fovDeg: 54 };
  // a stair stands between every spot of the room and the balcony: seen from the doorway itself, from one side of it
  // across to the far end of the rail
  const back = door.widthMm * 0.36, at = (k: number, o: number) => ({ x: mid.x + e.t.x * k + sx * o, y: mid.y + e.t.y * k + sy * o });
  return { from: at(-back, -60), to: { x: c.x + e.t.x * back * 0.5, y: c.y + e.t.y * back * 0.5 }, fovDeg: 66 };
}
