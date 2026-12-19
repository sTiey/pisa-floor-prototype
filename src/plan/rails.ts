import { difference, FillRule, intersect } from 'clipper2-ts';
import { bbox, signedArea } from '../engine/geometry';
import { fromClip, obstaclePath, toClip } from '../engine/region';
import { stairOf } from '../engine/stair';
import type { Obstacle, Polygon, Pt } from '../engine/types';
import { balconyFloor, type BalconyFloor } from '../rail/balcony';
import { BALCONY_DEPTH_RANGE_MM, RUN_CM, STAIR_WIDTH_MM, type PlacedBalcony, type PlacedStair } from '../rail/design';
import { adjacency, cleanOpenings, coordOnEdge, distOnEdge, freshName, overlaps, roomOpenings, sideOf } from './adjacency';
import { tidyNames } from './names';
import { edgeGeom, roomEdge, validRoomPoly } from './poly';
import { box, newId, newRoom, type Opening, type Plan, type PlanRoom } from './types';

/*
 * Stairs and balconies with a Pisa rail on the plan (spec 2026-12-19 stair-balcony §4, §6): placed, moved, turned and
 * given their lengths; kept as they are, or the edit refused, when the rooms round them change. The rail gives the
 * size: a stair's steps (rail/stairBody.ts), a balcony's floor (rail/balcony.ts). No DOM.
 */

const areaOf = (paths: { x: number; y: number }[][]) => paths.map(fromClip).reduce((s, p) => s + signedArea(p), 0);
const ccw = (p: Polygon) => (signedArea(p) < 0 ? [...p].reverse() : p);

// ---- stairs ----

export const railStair = (o: Pick<Obstacle, 'kind' | 'rail'>): boolean => o.kind === 'stair' && !!o.rail;

const asObstacle = (id: string, rail: PlacedStair, x: number, y: number, was?: Obstacle): Obstacle => {
  const s = stairOf({ kind: 'stair', rail })!;
  const { stair: _old, ...rest } = was ?? ({} as Obstacle);
  return { ...rest, id, kind: 'stair', x, y, w: s.w, d: s.d, tiledUnder: false, rail };
};

/** The whole stair on the room's floor, its first step open to walk onto; and over nothing else there (`things`). */
export function stairFits(room: PlanRoom, o: Obstacle, things = true): boolean {
  const path = [toClip(ccw(obstaclePath(o)))];
  const floor = areaOf(difference(path, [toClip(ccw(room.poly))], FillRule.NonZero));
  if (floor > 200) return false;
  for (const h of room.holes ?? []) if (areaOf(intersect(path, [toClip(ccw(h))], FillRule.NonZero)) > 200) return false;
  if (things) for (const q of room.obstacles) if (q.id !== o.id && areaOf(intersect(path, [toClip(ccw(obstaclePath(q)))], FillRule.NonZero)) > 200) return false;
  const s = stairOf(o)?.steps[0];
  if (!s) return true;
  const c = { x: o.x + (s.x0 + s.x1) / 2, y: o.y + (s.y0 + s.y1) / 2 }, half = Math.abs(s.front.x) * (s.x1 - s.x0) / 2 + Math.abs(s.front.y) * (s.y1 - s.y0) / 2;
  const b = bbox(room.poly), q = { x: c.x + s.front.x * (half + ENTRY_MM), y: c.y + s.front.y * (half + ENTRY_MM) };
  return q.x >= b.minX && q.x <= b.maxX && q.y >= b.minY && q.y <= b.maxY;
}
/** Room to step onto the first tread. */
const ENTRY_MM = 600;

/** The floor just inside each doorway of a room: a stair is put there only when nowhere else will do. */
const DOOR_CLEAR_MM = 700;
export const doorways = (plan: Plan, room: PlanRoom): Polygon[] =>
  roomOpenings(plan, room.id).filter((g) => g.opening.kind !== 'window').map((g) => {
    const e = roomEdge(room, g.edge), at = (s: number, d: number) => ({ x: e.a.x + e.t.x * s - e.normal.x * d, y: e.a.y + e.t.y * s - e.normal.y * d });
    return [at(g.offsetMm, 0), at(g.offsetMm + g.widthMm, 0), at(g.offsetMm + g.widthMm, DOOR_CLEAR_MM), at(g.offsetMm, DOOR_CLEAR_MM)];
  });
const blocks = (o: Obstacle, ways: Polygon[]) => ways.some((w) => areaOf(intersect([toClip(ccw(obstaclePath(o)))], [toClip(ccw(w))], FillRule.NonZero)) > 200);

/** The spot for a stair nearest `at` (its box's middle), against a wall where it can be and clear of the doorways (`ways`); none: null. */
function spotFor(room: PlanRoom, id: string, rail: PlacedStair, at: Pt, was?: Obstacle, ways: Polygon[] = []): Obstacle | null {
  const s = stairOf({ kind: 'stair', rail })!;
  const b = bbox(room.poly);
  const lim = (v: number, lo: number, hi: number) => Math.round(Math.max(lo, Math.min(hi, v)));
  if (b.maxX - b.minX < s.w - 0.5 || b.maxY - b.minY < s.d - 0.5) return null;
  const xs = new Set<number>(), ys = new Set<number>();
  room.poly.forEach((_, i) => {
    const e = edgeGeom(room.poly, i);
    if (e.axis === 'y') xs.add(e.pos).add(e.pos - s.w);
    else ys.add(e.pos).add(e.pos - s.d);
  });
  const fx = lim(at.x - s.w / 2, b.minX, b.maxX - s.w), fy = lim(at.y - s.d / 2, b.minY, b.maxY - s.d);
  const spots: { x: number; y: number; c: number }[] = [];
  const add = (x: number, y: number, wall: boolean) => spots.push({ x, y, c: Math.hypot(x - fx, y - fy) + (wall ? 0 : 5000) });
  // beside each wall, as near the finger as it goes, and a little either way for what stands there
  for (const k of [0, 1, -1, 2, -2, 3, -3, 4, -4, 6, -6, 8, -8]) {
    for (const x of xs) add(x, lim(fy + k * 250, b.minY, b.maxY - s.d), true);
    for (const y of ys) add(lim(fx + k * 250, b.minX, b.maxX - s.w), y, true);
  }
  for (const x of xs) for (const y of ys) add(x, y, true);
  add(fx, fy, false);
  let inWay: Obstacle | null = null;
  for (const q of spots.sort((p, r) => p.c - r.c)) {
    const o = asObstacle(id, rail, q.x, q.y, was);
    if (!stairFits(room, o)) continue;
    if (!blocks(o, ways)) return o;
    inWay ??= o;
  }
  return inWay;
}

const withObstacle = (plan: Plan, roomId: string, o: Obstacle): Plan => ({
  ...plan,
  rooms: plan.rooms.map((r) => (r.id !== roomId ? r : { ...r, obstacles: r.obstacles.some((x) => x.id === o.id) ? r.obstacles.map((x) => (x.id === o.id ? o : x)) : [...r.obstacles, o] })),
});
const ROTS = [0, 1, 2, 3] as const;

/** A stair put down where the finger came down: that way round, or whichever way fits nearest. */
export function placeStair(plan: Plan, roomId: string, at: Pt, rail: PlacedStair): { plan: Plan; id: string } | null {
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room || room.preset === 'balcony') return null;
  const id = newId(), ways = doorways(plan, room);
  const tries = ROTS.map((k) => ((rail.rot + k) % 4) as PlacedStair['rot']).flatMap((rot, k) => {
    const o = spotFor(room, id, { ...rail, rot }, at, undefined, ways);
    return o ? [{ o, c: Math.hypot(o.x + o.w / 2 - at.x, o.y + o.d / 2 - at.y) + k + (blocks(o, ways) ? 1e5 : 0) }] : [];
  });
  const best = tries.sort((p, q) => p.c - q.c)[0];
  return best ? { plan: withObstacle(plan, roomId, best.o), id } : null;
}

const findStair = (plan: Plan, id: string) => {
  for (const room of plan.rooms) {
    const o = room.obstacles.find((x) => x.id === id);
    if (o?.rail) return { room, o, rail: o.rail };
  }
  return null;
};

/** A stair changed (its shape, a length, its look, its way round), kept on the walls it stood against; no room for it: null. */
export function changeStair(plan: Plan, id: string, patch: Partial<PlacedStair>): Plan | null {
  const f = findStair(plan, id);
  if (!f) return null;
  const { room, o } = f, rail = { ...f.rail, ...patch };
  const s = stairOf({ kind: 'stair', rail });
  if (!s) return null;
  const E = room.poly.map((_, i) => edgeGeom(room.poly, i));
  const on = (axis: 'x' | 'y', pos: number) => E.some((e) => e.axis === axis && Math.abs(e.pos - pos) < 2);
  // a side against a wall stays against it
  const x = on('y', o.x) ? o.x : on('y', o.x + o.w) ? o.x + o.w - s.w : o.x + (o.w - s.w) / 2;
  const y = on('x', o.y) ? o.y : on('x', o.y + o.d) ? o.y + o.d - s.d : o.y + (o.d - s.d) / 2;
  const same = asObstacle(id, rail, Math.round(x), Math.round(y), o);
  const next = stairFits(room, same) ? same : spotFor(room, id, rail, { x: o.x + o.w / 2, y: o.y + o.d / 2 }, o, doorways(plan, room));
  return next ? withObstacle(plan, room.id, next) : null;
}

/** A stair slid to (x, y) (its box's corner) in its room; where it cannot stand, the plan as it was. */
export function moveStair(plan: Plan, id: string, x: number, y: number): Plan {
  const f = findStair(plan, id);
  if (!f) return plan;
  const b = bbox(f.room.poly), near = 80;
  const lim = (v: number, lo: number, hi: number) => (v - lo < near ? lo : hi - v < near ? hi : Math.round(v / 10) * 10);
  const o = { ...f.o, x: lim(x, b.minX, b.maxX - f.o.w), y: lim(y, b.minY, b.maxY - f.o.d) };
  return stairFits(f.room, o) ? withObstacle(plan, f.room.id, o) : plan;
}

/** The floor a stair wants, for saying so when no room has it (mm, the shorter way first). */
export function stairNeeds(rail: PlacedStair): { a: number; b: number } {
  const s = stairOf({ kind: 'stair', rail })!;
  return { a: Math.min(s.w, s.d), b: Math.max(s.w, s.d) };
}

// ---- balconies ----

export interface BalconyFrame {
  room: PlanRoom;
  rail: PlacedBalcony;
  floor: BalconyFloor;
  /** From the balcony's own frame (rail/balcony.ts) onto the plan. */
  at(q: Pt): Pt;
  out: Pt;
  /** The house's room behind it and that room's edge, if a doorway opens onto it. */
  host: { roomId: string; edge: number } | null;
}

/** Which edge of a balcony lies along the house: the one its doorway is in, else the longest it shares. */
function houseSide(plan: Plan, room: PlanRoom): { edge: number; host: { roomId: string; edge: number } } | null {
  const shared = adjacency(plan).flatMap((s) => (s.a.room === room.id ? [{ me: s.a, it: s.b }] : s.b.room === room.id ? [{ me: s.b, it: s.a }] : []));
  if (!shared.length) return null;
  const door = plan.openings.find((o) => o.roomA === room.id || o.roomB === room.id);
  const by = door && shared.find((s) => (door.roomB === room.id ? s.it.room === door.roomA && s.it.edge === door.edgeA : s.me.edge === door.edgeA));
  const s = by ?? shared.reduce((m, q) => (q.me.to - q.me.from > m.me.to - m.me.from ? q : m));
  return { edge: s.me.edge, host: { roomId: s.it.room, edge: s.it.edge } };
}

export function balconyFrame(plan: Plan, roomId: string): BalconyFrame | null {
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room?.rail) return null;
  const h = houseSide(plan, room), b = bbox(room.poly);
  if (!h) return null;
  const n = edgeGeom(room.poly, h.edge).normal, out = { x: -n.x, y: -n.y }, along = { x: out.y, y: -out.x };
  // the corner on the house, at the left for one looking out
  const start = { x: along.x > 0 ? b.minX : along.x < 0 ? b.maxX : out.x > 0 ? b.minX : b.maxX, y: along.y > 0 ? b.minY : along.y < 0 ? b.maxY : out.y > 0 ? b.minY : b.maxY };
  return { room, rail: room.rail, floor: balconyFloor(room.rail), out, host: h.host, at: (q) => ({ x: start.x + along.x * q.x + out.x * q.y, y: start.y + along.y * q.x + out.y * q.y }) };
}

const WAY_OUT_MM = 2400;

/** An edge with the ones in line with it on either side (a side split in two is still one wall). */
function wholeSide(poly: Polygon, edge: number) {
  const n = poly.length, e = edgeGeom(poly, edge);
  let { lo, hi } = e;
  for (const way of [1, -1])
    for (let k = 1; k < n; k++) {
      const q = edgeGeom(poly, (edge + way * k + n * k) % n);
      if (q.axis !== e.axis || Math.abs(q.pos - e.pos) > 0.5 || sideOf(q) !== sideOf(e)) break;
      lo = Math.min(lo, q.lo);
      hi = Math.max(hi, q.hi);
    }
  return { ...e, lo, hi };
}

/** The balcony's outline against a room's edge, its middle at `mid` (the edge's own axis) or as near as it goes; no room: null. */
function outlineOn(plan: Plan, hostId: string, edge: number, rail: PlacedBalcony, mid: number, self?: string): { poly: Polygon; mid: number } | null {
  const host = plan.rooms.find((r) => r.id === hostId);
  if (!host || edge >= host.poly.length) return null;
  const e = wholeSide(host.poly, edge), s = sideOf(e), f = balconyFloor(rail);
  const w = Math.round(f.w), d = Math.round(f.d);
  if (w > e.hi - e.lo + 0.5) return null;
  const near = e.pos + s * plan.wallMm.inner, c = [Math.min(near, near + s * d), Math.max(near, near + s * d)];
  const lo = e.lo + w / 2, hi = e.hi - w / 2, want = Math.max(lo, Math.min(hi, mid));
  const others = { ...plan, rooms: plan.rooms.filter((r) => r.id !== self) };
  for (let k = 0; k <= Math.ceil((hi - lo) / 50) + 1; k++)
    for (const m of k ? [want + k * 50, want - k * 50] : [want]) {
      const q = Math.max(lo, Math.min(hi, m)), a = Math.round(q - w / 2);
      const poly = e.axis === 'x' ? box(a, c[0], w, d) : box(c[0], a, d, w);
      if (!validRoomPoly(poly)) return null;
      const probe = { ...newRoom(0, poly, null), id: '?' };
      if (!overlaps({ ...others, rooms: [...others.rooms, probe] })) return { poly, mid: q };
    }
  return null;
}

/**
 * The doorway from the house onto a balcony: wide, in the middle of it or as near as the wall lets it. A side split in
 * two is one wall to hang on but two edges: the doorway is in the one with the most of the balcony on it.
 */
function wayOut(plan: Plan, hostId: string, edge: number, balconyId: string, poly: Polygon, id: string): Opening {
  const host = plan.rooms.find((r) => r.id === hostId)!.poly, e0 = edgeGeom(host, edge), b = bbox(poly);
  const [lo, hi] = e0.axis === 'x' ? [b.minX, b.maxX] : [b.minY, b.maxY];
  const on = (i: number) => {
    const q = edgeGeom(host, i);
    return q.axis === e0.axis && Math.abs(q.pos - e0.pos) < 0.5 && sideOf(q) === sideOf(e0) ? Math.min(hi, q.hi) - Math.max(lo, q.lo) : -1;
  };
  const at = host.reduce((m, _, i) => (on(i) > on(m) + 0.5 ? i : m), edge), e = edgeGeom(host, at);
  const from = Math.max(lo, e.lo), to = Math.min(hi, e.hi);
  const w = Math.round(Math.min(WAY_OUT_MM, (hi - lo) * 0.7, to - from));
  const start = Math.max(from, Math.min(to - w, (lo + hi - w) / 2)), s = [distOnEdge(e, start), distOnEdge(e, start + w)];
  return { id, kind: 'door', roomA: hostId, edgeA: at, roomB: balconyId, widthMm: w, offsetMm: Math.round(Math.min(...s)) };
}

/** A balcony put on an outside wall, its middle where the finger came down or as near as it fits. */
export function placeBalcony(plan: Plan, hostId: string, edge: number, atMm: number, rail: PlacedBalcony): { plan: Plan; id: string } | null {
  const host = plan.rooms.find((r) => r.id === hostId);
  if (!host || host.preset === 'balcony') return null;
  const o = outlineOn(plan, hostId, edge, rail, coordOnEdge(edgeGeom(host.poly, edge), atMm));
  if (!o) return null;
  const fresh: PlanRoom = { ...newRoom(freshName(plan), o.poly, null), preset: 'balcony', site: { wet: true }, rail };
  // (a doorway of the house there already would lead onto it: it goes, the wide one takes its place)
  const next = { ...plan, rooms: [...plan.rooms, fresh] };
  const free = cleanOpenings(next).openings.filter((q) => q.roomB !== fresh.id);
  return { plan: tidyNames(cleanOpenings({ ...next, openings: [...free, wayOut(next, hostId, edge, fresh.id, o.poly, newId())] }), fresh.id), id: fresh.id };
}

/** A balcony with another rail, or moved along the wall (`shiftMm` to the right for one looking out); no room for it: null. */
export function changeBalcony(plan: Plan, id: string, patch: Partial<PlacedBalcony>, shiftMm = 0): Plan | null {
  const f = balconyFrame(plan, id);
  if (!f?.host) return null;
  const rail = { ...f.rail, ...patch };
  return setBalcony(plan, id, f.host, rail, middleOf(plan, f) + shiftMm * alongSign(plan, f));
}
const hostEdge = (plan: Plan, h: { roomId: string; edge: number }) => edgeGeom(plan.rooms.find((r) => r.id === h.roomId)!.poly, h.edge);
const middleOf = (plan: Plan, f: BalconyFrame) => {
  const b = bbox(f.room.poly);
  return hostEdge(plan, f.host!).axis === 'x' ? (b.minX + b.maxX) / 2 : (b.minY + b.maxY) / 2;
};
const alongSign = (plan: Plan, f: BalconyFrame) => (hostEdge(plan, f.host!).axis === 'x' ? f.out.y : -f.out.x);

function setBalcony(plan: Plan, id: string, host: { roomId: string; edge: number }, rail: PlacedBalcony, mid: number): Plan | null {
  const o = outlineOn(plan, host.roomId, host.edge, rail, mid, id);
  if (!o) return null;
  const rooms = plan.rooms.map((r) => (r.id === id ? { ...r, poly: o.poly, rail } : r));
  const door = plan.openings.find((q) => q.roomA === host.roomId && q.roomB === id);
  const next = { ...plan, rooms, openings: plan.openings.filter((q) => q !== door) };
  return cleanOpenings(door ? { ...next, openings: [...next.openings, wayOut(next, host.roomId, host.edge, id, o.poly, door.id)] } : next);
}

/**
 * What stands there given another rail whole: its shape, lengths and look. One put down before rails had shapes of
 * their own (no `rail`) becomes one that has, where it stood. No room for it: null.
 */
export function replaceRail(plan: Plan, id: string, rail: PlacedStair | PlacedBalcony): { plan: Plan; id: string } | null {
  const now = railOf(plan, id);
  if (now) {
    const next = 'rot' in rail ? ('rot' in now ? changeStair(plan, id, rail) : null) : 'rot' in now ? null : changeBalcony(plan, id, rail);
    return next && { plan: next, id };
  }
  const room = plan.rooms.find((r) => r.obstacles.some((o) => o.id === id));
  if (room && 'rot' in rail) {
    const o = room.obstacles.find((x) => x.id === id)!;
    const bare = { ...plan, rooms: plan.rooms.map((r) => (r.id === room.id ? { ...r, obstacles: r.obstacles.filter((x) => x.id !== id) } : r)) };
    const put = placeStair(bare, room.id, { x: o.x + o.w / 2, y: o.y + o.d / 2 }, rail);
    // its own tile stays on its steps
    return put && { id: put.id, plan: { ...put.plan, rooms: put.plan.rooms.map((r) => ({ ...r, obstacles: r.obstacles.map((x) => (x.id === put.id && o.finish ? { ...x, finish: o.finish } : x)) })) } };
  }
  const was = plan.rooms.find((r) => r.id === id);
  const h = was?.preset === 'balcony' ? houseSide(plan, was) : null;
  if (!was || !h?.host || 'rot' in rail) return null;
  const b = bbox(was.poly), e = edgeGeom(plan.rooms.find((r) => r.id === h.host!.roomId)!.poly, h.host.edge);
  const bare = { ...plan, rooms: plan.rooms.filter((r) => r.id !== id), openings: plan.openings.filter((o) => o.roomA !== id && o.roomB !== id) };
  const put = placeBalcony(bare, h.host.roomId, h.host.edge, distOnEdge(e, e.axis === 'x' ? (b.minX + b.maxX) / 2 : (b.minY + b.maxY) / 2), rail);
  return put && { id: put.id, plan: { ...put.plan, rooms: put.plan.rooms.map((r) => (r.id === put.id ? { ...r, name: was.name, finish: was.finish, site: was.site } : r)) } };
}

/** The floor a balcony wants along the house (mm). */
export const balconyNeeds = (rail: PlacedBalcony): number => balconyFloor(rail).w;

/** The outside walls a balcony like this fits on somewhere. */
export function wallsFor(plan: Plan, rail: PlacedBalcony): { roomId: string; edge: number; a: Pt; b: Pt }[] {
  return plan.rooms.filter((r) => r.preset !== 'balcony').flatMap((r) => r.poly.flatMap((_, edge) => {
    const e = edgeGeom(r.poly, edge);
    return outlineOn(plan, r.id, edge, rail, (e.lo + e.hi) / 2) ? [{ roomId: r.id, edge, a: e.a, b: e.b }] : [];
  }));
}
/** The rooms a stair like this fits in some way round. */
export const roomsFor = (plan: Plan, rail: PlacedStair): PlanRoom[] =>
  plan.rooms.filter((r) => {
    const b = bbox(r.poly);
    return !!placeStair(plan, r.id, { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 }, rail);
  });

// ---- lengths ----

export type RailPart = { run: number } | 'width' | 'depth';
export const railOf = (plan: Plan, id: string): PlacedStair | PlacedBalcony | null => findStair(plan, id)?.rail ?? plan.rooms.find((r) => r.id === id)?.rail ?? null;

/**
 * One length of a placed rail set (a run in cm; a stair's width or a straight balcony's depth in mm). Too long for
 * where it stands: the longest that fits is taken (`limited`), as a wall dragged stops at what can be done.
 */
export function setRailLength(plan: Plan, id: string, part: RailPart, value: number): { plan: Plan; value: number; limited: boolean } {
  const rail = railOf(plan, id);
  if (!rail) return { plan, value, limited: false };
  const stair = 'rot' in rail;
  const now = part === 'width' ? (rail as PlacedStair).widthMm : part === 'depth' ? (rail as PlacedBalcony).depthMm : rail.lengths[part.run];
  const [lo, hi] = part === 'width' ? [STAIR_WIDTH_MM.min, STAIR_WIDTH_MM.max] : part === 'depth' ? [BALCONY_DEPTH_RANGE_MM.min, BALCONY_DEPTH_RANGE_MM.max] : [RUN_CM.min, RUN_CM.max];
  const step = part === 'width' || part === 'depth' ? 10 : 1;
  const want = Math.max(lo, Math.min(hi, Math.round(value / step) * step));
  const at = (v: number): Plan | null => {
    const patch = part === 'width' ? { widthMm: v } : part === 'depth' ? { depthMm: v } : { lengths: rail.lengths.map((l, i) => (i === part.run ? v : l)) };
    return stair ? changeStair(plan, id, patch) : changeBalcony(plan, id, patch);
  };
  const full = at(want);
  if (full) return { plan: full, value: want, limited: want !== Math.round(value / step) * step };
  let ok = now, bad = want, best = plan;
  while (Math.abs(bad - ok) > step) {
    const mid = Math.round((ok + bad) / 2 / step) * step;
    if (mid === ok || mid === bad) break;
    const q = at(mid);
    if (q) [ok, best] = [mid, q];
    else bad = mid;
  }
  return { plan: best, value: ok, limited: true };
}

/** A balcony's edge dragged out (d > 0) or in: the run along the sides next to it grows with it, the far side staying put. */
export function dragBalcony(plan: Plan, id: string, edge: number, dMm: number): Plan {
  const f = balconyFrame(plan, id);
  if (!f?.host) return plan;
  const n = edgeGeom(f.room.poly, edge).normal, p = f.rail;
  const outward = n.x * f.out.x + n.y * f.out.y;
  if (outward < -0.5) return plan; // the house's wall
  const cm = Math.round(dMm / 10);
  const len = (l: number[], k: number, by: number) => l.map((v, i) => (i === k ? Math.max(RUN_CM.min, Math.min(RUN_CM.max, v + by)) : v));
  const attempt = (c: number): Plan | null => {
    if (outward > 0.5) {
      if (p.shape === 'STRAIGHT') return changeBalcony(plan, id, { depthMm: Math.max(BALCONY_DEPTH_RANGE_MM.min, Math.min(BALCONY_DEPTH_RANGE_MM.max, p.depthMm + c * 10)) });
      return changeBalcony(plan, id, { lengths: p.shape === 'L_SHAPE' ? len(p.lengths, 1, c) : len(len(p.lengths, 0, c), 2, c) });
    }
    // to the right for one looking out: +1
    const right = n.x * f.out.y - n.y * f.out.x;
    const k = p.shape === 'U_SHAPE' ? 1 : 0, lengths = len(p.lengths, k, c);
    const q = changeBalcony(plan, id, { lengths }, right * (lengths[k] - p.lengths[k]) * 5);
    if (!q) return null;
    // the side that was not taken hold of has not moved
    const b0 = bbox(f.room.poly), b1 = bbox(q.rooms.find((r) => r.id === id)!.poly);
    const still = n.x > 0.5 ? b1.minX - b0.minX : n.x < -0.5 ? b1.maxX - b0.maxX : n.y > 0.5 ? b1.minY - b0.minY : b1.maxY - b0.maxY;
    return Math.abs(still) <= 6 ? q : null;
  };
  let best = attempt(cm);
  if (best) return best;
  let ok = 0, bad = cm;
  while (Math.abs(bad - ok) > 1) {
    const mid = Math.trunc((ok + bad) / 2), q = attempt(mid);
    if (q) [ok, best] = [mid, q];
    else bad = mid;
  }
  return best ?? plan;
}

// ---- the rooms round them changed ----

/**
 * An edit that moves no wall with a balcony on it (a side split, a split point slid, a hole cut): taken if every rail
 * still stands as it did, a stair shifted if it must; else refused, the plan as it was.
 */
export function railsHold(before: Plan, next: Plan): Plan {
  if (next === before) return before;
  for (const r of before.rooms.filter((x) => x.rail)) {
    const now = next.rooms.find((x) => x.id === r.id), f = now && balconyFrame(next, r.id);
    if (!now || now.poly.length !== 4 || JSON.stringify(now.poly) !== JSON.stringify(r.poly) || !f?.host) return before;
    if (before.openings.some((o) => o.roomB === r.id) && !next.openings.some((o) => o.roomB === r.id)) return before;
  }
  return settleRails(before, next, []) ?? before;
}

/** The plan with its rail balconies taken off, each with the doorway it hung on: what a wall is then moved in. */
export function liftBalconies(plan: Plan): { bare: Plan; lifted: { room: PlanRoom; door: Opening; off: number }[] } {
  const lifted = plan.rooms.flatMap((room) => {
    const f = room.rail ? balconyFrame(plan, room.id) : null;
    const door = f?.host && plan.openings.find((o) => o.roomA === f.host!.roomId && o.edgeA === f.host!.edge && o.roomB === room.id);
    if (!f || !door) return [];
    const e = hostEdge(plan, f.host!), m = coordOnEdge(e, door.offsetMm + door.widthMm / 2);
    return [{ room, door, off: middleOf(plan, f) - m }];
  });
  if (!lifted.length) return { bare: plan, lifted };
  const gone = new Set(lifted.map((l) => l.room.id));
  return {
    lifted,
    bare: { ...plan, rooms: plan.rooms.filter((r) => !gone.has(r.id)), openings: plan.openings.map((o) => { if (!o.roomB || !gone.has(o.roomB)) return o; const { roomB: _b, ...rest } = o; return rest; }) },
  };
}

/** The balconies back on the walls their doorways are in now, and every stair still standing on its floor; one that cannot: null. */
export function settleRails(before: Plan, next: Plan, lifted: ReturnType<typeof liftBalconies>['lifted']): Plan | null {
  let p = next;
  for (const { room, door, off } of lifted) {
    const d = p.openings.find((o) => o.id === door.id);
    if (!d) return null;
    const host = p.rooms.find((r) => r.id === d.roomA);
    if (!host) return null;
    const mid = coordOnEdge(edgeGeom(host.poly, d.edgeA), d.offsetMm + d.widthMm / 2) + off;
    const o = outlineOn(p, d.roomA, d.edgeA, room.rail!, mid);
    if (!o) return null;
    // in its own place among the rooms
    const back = { ...room, poly: o.poly }, order = before.rooms.map((r) => r.id);
    const rooms = [...p.rooms, back].sort((a, b) => (order.indexOf(a.id) + 1 || 1e6) - (order.indexOf(b.id) + 1 || 1e6));
    const q = { ...p, rooms, openings: p.openings.filter((x) => x.id !== door.id) };
    p = cleanOpenings({ ...q, openings: [...q.openings, wayOut(q, d.roomA, d.edgeA, room.id, o.poly, door.id)] });
  }
  for (const r of p.rooms) {
    const was = before.rooms.find((x) => x.id === r.id);
    if (was?.poly === r.poly && was?.holes === r.holes) continue;
    for (const o of r.obstacles.filter(railStair)) {
      const now = p.rooms.find((x) => x.id === r.id)!;
      if (stairFits(now, o, false)) continue;
      const s = spotFor(now, o.id, o.rail!, { x: o.x + o.w / 2, y: o.y + o.d / 2 }, o, doorways(p, now));
      if (!s) return null;
      p = withObstacle(p, r.id, s);
    }
  }
  return p;
}

/** Every stair and balcony on the plan, room by room (one from before rails had designs: no `rail`). */
export const railPieces = (plan: Plan): { id: string; kind: 'stair' | 'balcony'; room: PlanRoom; rail?: PlacedStair | PlacedBalcony; stair?: Obstacle }[] =>
  plan.rooms.flatMap((room) => [
    ...room.obstacles.filter((o) => stairOf(o)).map((o) => ({ id: o.id, kind: 'stair' as const, room, rail: o.rail, stair: o })),
    ...(room.preset === 'balcony' ? [{ id: room.id, kind: 'balcony' as const, room, rail: room.rail }] : []),
  ]);
