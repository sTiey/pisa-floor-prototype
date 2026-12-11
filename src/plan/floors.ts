import { difference, FillRule, intersect, union } from 'clipper2-ts';
import { signedArea } from '../engine/geometry';
import { buildRegion, fromClip, obstaclePath, splitPinches, tidy, toClip } from '../engine/region';
import type { FloorRegion, Layout, Piece, Polygon, Pt } from '../engine/types';
import type { Finish } from '../project/model';
import { edgeGeom } from './poly';
import type { Opening, Plan, PlanRoom } from './types';

/*
 * The floors to lay: rooms with the same finish joined by an opening are one floor, laid in one go so
 * the pattern runs on through the doorway. The pieces are then shared back out to the rooms for the quote.
 */

export interface FloorGroup {
  /** Stable while the same rooms make up the floor. */
  key: string;
  roomIds: string[];
  finish: Finish;
  region: FloorRegion;
}

/** Same floor look: product, pattern, direction, start, joint and grout colour. The spare % is a count, not a look. */
export const sameFinish = (a: Finish | null, b: Finish | null) =>
  !!a && !!b && (['productId', 'pattern', 'dir', 'start', 'jointMm', 'groutId'] as const).every((k) => a[k] === b[k]);

const ringLengthMm = (p: Polygon) => p.reduce((s, q, i) => s + Math.hypot(p[(i + 1) % p.length].x - q.x, p[(i + 1) % p.length].y - q.y), 0);
const ccw = (p: Polygon) => (signedArea(p) < 0 ? [...p].reverse() : p);
const roomOf = (plan: Plan, id: string | undefined) => plan.rooms.find((r) => r.id === id);

/** A band across the opening from u0 to u1 mm out from room A's edge (negative = into room A). */
function band(plan: Plan, o: Opening, u0: number, u1: number): Polygon | null {
  const A = roomOf(plan, o.roomA);
  if (!A) return null;
  const e = edgeGeom(A.poly, o.edgeA);
  const s = { x: e.a.x + e.t.x * o.offsetMm, y: e.a.y + e.t.y * o.offsetMm };
  const t = { x: s.x + e.t.x * o.widthMm, y: s.y + e.t.y * o.widthMm };
  const at = (p: Pt, u: number) => ({ x: p.x + e.normal.x * u, y: p.y + e.normal.y * u });
  return ccw([at(s, u0), at(t, u0), at(t, u1), at(s, u1)]);
}

/** The openings one walks through (doors, open gaps): a window is none of the floor's business. */
const ways = (plan: Plan) => plan.openings.filter((o) => o.kind !== 'window');

/** Openings that need a transition strip: one side tiled, the other side another floor, bare, or outside. */
export function transitions(plan: Plan): { openingId: string; widthMm: number }[] {
  return ways(plan)
    .filter((o) => {
      const A = roomOf(plan, o.roomA), B = roomOf(plan, o.roomB);
      const aT = !!A?.finish, bT = !!B?.finish;
      if (!aT && !bT) return false;
      return !(B && sameFinish(A!.finish, B.finish));
    })
    .map((o) => ({ openingId: o.id, widthMm: o.widthMm }));
}

/** Skirting along a room's walls: its outline less doorways and less cabinet or bath sides against a wall. */
export function roomSkirtingMm(plan: Plan, roomId: string): number {
  const r = roomOf(plan, roomId);
  // a wet room (a bathroom) has its walls tiled: no skirting, nor its fitting (Tai 2026-12-09)
  if (!r || r.site.wet) return 0;
  const doors = ways(plan).filter((o) => o.roomA === roomId || o.roomB === roomId).reduce((s, o) => s + o.widthMm, 0);
  // round a hole the skirting runs along its walls as well
  const round = (r.holes ?? []).reduce((s, h) => s + ringLengthMm(h), 0);
  return Math.max(0, buildRegion(r.poly, r.obstacles, []).skirtingMm + round - doors);
}

export function floorGroups(plan: Plan): FloorGroup[] {
  const tiled = plan.rooms.filter((r) => r.finish);
  const parent = new Map(tiled.map((r) => [r.id, r.id]));
  const find = (id: string): string => (parent.get(id) === id ? id : find(parent.get(id)!));
  for (const o of ways(plan)) {
    const A = roomOf(plan, o.roomA), B = roomOf(plan, o.roomB);
    if (A && B && A.finish && B.finish && sameFinish(A.finish, B.finish)) parent.set(find(A.id), find(B.id));
  }
  const groups = new Map<string, PlanRoom[]>();
  for (const r of tiled) groups.set(find(r.id), [...(groups.get(find(r.id)) ?? []), r]);
  const strips = transitions(plan);
  const { inner, outer } = plan.wallMm;
  return [...groups.values()].map((rooms) => {
    const ids = new Set(rooms.map((r) => r.id));
    const bands: Polygon[] = [];
    let transitionCount = 0, transitionMm = 0;
    for (const o of ways(plan)) {
      const inA = ids.has(o.roomA), inB = o.roomB !== undefined && ids.has(o.roomB);
      if (!inA && !inB) continue;
      // through the wall to the other room of this floor; else to the middle of the wall
      const b = inA && inB ? band(plan, o, -1, inner + 1) : inA ? band(plan, o, -1, (o.roomB ? inner : outer) / 2) : band(plan, o, inner / 2, inner + 1);
      if (b) bands.push(b);
      const strip = strips.find((s) => s.openingId === o.id);
      // a strip is counted with the floor of room A when room A is tiled, otherwise with room B's
      if (strip && (inA || !roomOf(plan, o.roomA)?.finish)) {
        transitionCount++;
        transitionMm += strip.widthMm;
      }
    }
    // a room's columns and cabinets cut only its own floor, even where one pokes through a wall
    const cuts = rooms.flatMap((r) =>
      r.obstacles
        .filter((o) => !o.tiledUnder && o.w > 0 && o.d > 0)
        .flatMap((o) => intersect([toClip(ccw(obstaclePath(o)))], [toClip(ccw(r.poly))], FillRule.NonZero))
        .concat((r.holes ?? []).map((h) => toClip(ccw(h)))),
    );
    const base = union([...rooms.map((r) => ccw(r.poly)), ...bands].map(toClip), [], FillRule.NonZero);
    const res = (cuts.length ? difference(base, cuts, FillRule.NonZero) : base).map(fromClip).flatMap((p) => splitPinches(p));
    const outers = res.filter((p) => signedArea(p) > 0).sort((p, q) => signedArea(q) - signedArea(p));
    const region: FloorRegion = {
      outer: outers.length ? tidy(outers[0]) : [],
      holes: res.filter((p) => signedArea(p) < 0).map((p) => tidy([...p].reverse())),
      islands: outers.slice(1).map((p) => tidy(p)),
      areaMm2: res.reduce((s, p) => s + signedArea(p), 0),
      perimeterMm: rooms.reduce((s, r) => s + buildRegion(r.poly, [], []).perimeterMm + (r.holes ?? []).reduce((t, h) => t + ringLengthMm(h), 0), 0),
      skirtingMm: rooms.reduce((s, r) => s + roomSkirtingMm(plan, r.id), 0),
      transitions: transitionCount,
      transitionMm,
    };
    // one floor, one spare: the most any of its rooms asks for
    const finish = { ...rooms[0].finish!, sparePercent: Math.max(...rooms.map((r) => r.finish!.sparePercent)) };
    return { key: [...ids].sort().join('+'), roomIds: rooms.map((r) => r.id), finish, region };
  });
}

const overlapArea = (polys: Polygon[], room: Polygon) =>
  intersect(polys.map((p) => toClip(ccw(p))), [toClip(ccw(room))], FillRule.NonZero)
    .map(fromClip)
    .reduce((s, p) => s + signedArea(p), 0);

function distanceTo(q: Pt, poly: Polygon): number {
  let best = Infinity;
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length];
    const dx = b.x - a.x, dy = b.y - a.y;
    const L2 = dx * dx + dy * dy || 1;
    const s = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / L2));
    best = Math.min(best, Math.hypot(a.x + dx * s - q.x, a.y + dy * s - q.y));
  });
  return best;
}

const inside = (q: Pt, poly: Polygon) => {
  // strictly inside, by ray casting; points on the outline count as outside here
  if (distanceTo(q, poly) < 0.01) return false;
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > q.y !== b.y > q.y && q.x < ((b.x - a.x) * (q.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
};

/**
 * Each piece of a floor goes to the room holding most of it (a piece in a doorway, inside no room,
 * to the nearest room). The rooms' areas add up to the floor's.
 */
export function roomShares(group: FloorGroup, layout: Layout, plan: Plan): Map<string, { areaMm2: number; pieces: Piece[] }> {
  const rooms = group.roomIds.map((id) => roomOf(plan, id)).filter((r): r is PlanRoom => !!r);
  const out = new Map(rooms.map((r) => [r.id, { areaMm2: 0, pieces: [] as Piece[] }]));
  if (!rooms.length) return out;
  for (const pc of layout.pieces) {
    const polys = [pc.poly, ...(pc.extra ?? [])];
    const c = { x: pc.cx, y: pc.cy };
    let owner = rooms.find((r) => polys.every((p) => p.every((q) => inside(q, r.poly))));
    if (!owner) {
      const areas = rooms.map((r) => overlapArea(polys, r.poly));
      const k = areas.indexOf(Math.max(...areas));
      owner = areas[k] > 1 ? rooms[k] : rooms.reduce((m, r) => (distanceTo(c, r.poly) < distanceTo(c, m.poly) ? r : m), rooms[0]);
    }
    const share = out.get(owner.id)!;
    share.areaMm2 += pc.areaMm2;
    share.pieces.push(pc);
  }
  return out;
}
