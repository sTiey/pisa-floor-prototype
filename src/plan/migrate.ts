import { signedArea } from '../engine/geometry';
import type { Polygon, Pt } from '../engine/types';
import { roomOutline, type Project } from '../project/model';
import { edgeGeom, isSimpleOrthogonal } from './poly';
import { box, newId, SNAP_MM, WALL_MM, type Opening, type Plan, type PlanRoom } from './types';

const snap = (v: number) => Math.round(v / SNAP_MM) * SNAP_MM;

function bboxBox(poly: Polygon): Polygon {
  const xs = poly.map((p) => p.x), ys = poly.map((p) => p.y);
  const x = snap(Math.min(...xs)), y = snap(Math.min(...ys));
  return box(x, y, Math.max(SNAP_MM, snap(Math.max(...xs)) - x), Math.max(SNAP_MM, snap(Math.max(...ys)) - y));
}

/** Scales run lengths so they add up to `target`, on the 10 mm grid; what rounding leaves goes on the longest run. */
function fit(runs: { len: number }[], target: number) {
  const sum = runs.reduce((s, r) => s + r.len, 0);
  if (!runs.length || sum <= 0) return;
  for (const r of runs) r.len = snap((r.len * target) / sum);
  const longest = runs.reduce((m, r) => (r.len > m.len ? r : m), runs[0]);
  longest.len += target - runs.reduce((s, r) => s + r.len, 0);
}

/**
 * The nearest outline with right angles only: each wall turned to the nearest of x / y, lengths on the
 * 10 mm grid, opposite sides evened out so the walk closes. Falls back to the bounding box.
 */
export function orthogonalize(poly: Polygon): Polygon {
  const p = signedArea(poly) < 0 ? [...poly].reverse() : poly;
  if (isSimpleOrthogonal(p)) return p;
  const runs: { dir: 'x+' | 'x-' | 'y+' | 'y-'; len: number }[] = [];
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length];
    const dx = b.x - a.x, dy = b.y - a.y;
    const dir = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'x+' : 'x-') : dy >= 0 ? 'y+' : 'y-';
    const last = runs[runs.length - 1];
    if (last?.dir === dir) last.len += Math.hypot(dx, dy);
    else runs.push({ dir, len: Math.hypot(dx, dy) });
  });
  if (runs.length > 1 && runs[0].dir === runs[runs.length - 1].dir) runs[0].len += runs.pop()!.len;
  for (const [pos, neg] of [['x+', 'x-'], ['y+', 'y-']] as const) {
    const P = runs.filter((r) => r.dir === pos), N = runs.filter((r) => r.dir === neg);
    const target = snap((P.reduce((s, r) => s + r.len, 0) + N.reduce((s, r) => s + r.len, 0)) / 2);
    fit(P, target);
    fit(N, target);
  }
  let at: Pt = { x: snap(p[0].x), y: snap(p[0].y) };
  const out: Polygon = [];
  for (const r of runs) {
    out.push(at);
    const s = r.dir.endsWith('+') ? r.len : -r.len;
    at = r.dir[0] === 'x' ? { x: at.x + s, y: at.y } : { x: at.x, y: at.y + s };
  }
  return isSimpleOrthogonal(out) ? out : bboxBox(p);
}

function nearestEdge(poly: Polygon, q: Pt): { edge: number; along: number } {
  let best = { edge: 0, along: 0, dist: Infinity };
  poly.forEach((_, i) => {
    const e = edgeGeom(poly, i);
    const s = Math.max(0, Math.min(e.len, (q.x - e.a.x) * e.t.x + (q.y - e.a.y) * e.t.y));
    const dist = Math.hypot(e.a.x + e.t.x * s - q.x, e.a.y + e.t.y * s - q.y);
    if (dist < best.dist) best = { edge: i, along: s, dist };
  });
  return best;
}

/** The single-room project of earlier builds as a one-room plan. Only the room on screen is kept (v1 showed one). */
export function fromV1(p: Project): Plan {
  const v1 = p.rooms[p.activeRoom] ?? p.rooms[0];
  let poly: Polygon;
  let old: Polygon | null = null;
  if (v1.shape.mode === 'area') {
    const side = snap(Math.sqrt(v1.shape.areaM2) * 1000);
    poly = box(0, 0, side, side);
  } else {
    const o = roomOutline(v1);
    if ('error' in o) poly = box(0, 0, 4000, 3000);
    else {
      old = signedArea(o) < 0 ? [...o].reverse() : o;
      poly = orthogonalize(old);
    }
  }
  const room: PlanRoom = { id: newId(), name: v1.name, poly, obstacles: v1.obstacles, finish: v1.finish, site: { wet: v1.site.wet } };
  const openings: Opening[] = [];
  if (old) {
    for (const d of v1.doors) {
      const e = edgeGeom(old, d.edge);
      if (!(e.len > 0)) continue;
      const w = Math.min(d.widthMm, e.len);
      const s = Math.max(0, Math.min(d.offsetMm, e.len - w)) + w / 2;
      const at = nearestEdge(poly, { x: e.a.x + e.t.x * s, y: e.a.y + e.t.y * s });
      const len = edgeGeom(poly, at.edge).len;
      const width = Math.min(w, len);
      openings.push({ id: d.id, kind: 'door', roomA: room.id, edgeA: at.edge, offsetMm: Math.max(0, Math.min(at.along - width / 2, len - width)), widthMm: width });
    }
  }
  return { version: 2, rooms: [room], openings, wallMm: { ...WALL_MM }, floorState: v1.site.floor };
}
