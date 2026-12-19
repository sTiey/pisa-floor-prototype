import { dragBalcony, liftBalconies, railsHold, settleRails } from './rails';
import { difference, FillRule, union } from 'clipper2-ts';
import { bbox, signedArea } from '../engine/geometry';
import { fromClip, toClip } from '../engine/region';
import type { Polygon, Pt } from '../engine/types';
import { dropZeroEdges, edgeGeom, ringEdge, ringsOf, roomEdge, validRoomShape, type EdgeGeom } from './poly';
import { cleanOpenings, overlaps, roomOpenings, sweepLimit } from './adjacency';
import { carryWalls } from './wallEdit';
import { box, MAX_SPAN_MM, MIN_WIDTH_MM, SNAP_MM, type Opening, type Plan, type PlanRoom } from './types';

/*
 * Pure edits of a plan. Each returns a new plan, or the same plan object when the edit is refused
 * (so a caller can test `next === plan`).
 */

export const snap = (v: number) => Math.round(v / SNAP_MM) * SNAP_MM;

export function edgeInfo(room: PlanRoom, edge: number): { a: Pt; b: Pt; len: number; normal: Pt } {
  const e = roomEdge(room, edge);
  return { a: e.a, b: e.b, len: e.len, normal: e.normal };
}

/** Which way the outward normal points along the axis across the edge: +1 or -1. */
export const side = (e: EdgeGeom) => Math.sign(e.axis === 'x' ? e.normal.y : e.normal.x);
/** Position of a point along an edge's axis. */
const along = (e: EdgeGeom, p: Pt) => (e.axis === 'x' ? p.x : p.y);

/**
 * Moves edge k of an outline d mm along its outward normal. A neighbour at a right angle stretches;
 * a neighbour in line with it (the other half of a split edge) stays and a short edge joins the two.
 */
export function moveEdge(poly: Polygon, k: number, d: number): Polygon {
  const n = poly.length;
  const ia = ((k % n) + n) % n, ib = (ia + 1) % n;
  const e = edgeGeom(poly, ia);
  const shift = (p: Pt) => ({ x: p.x + e.normal.x * d, y: p.y + e.normal.y * d });
  const prevInLine = edgeGeom(poly, ia - 1).axis === e.axis;
  const nextInLine = edgeGeom(poly, ib).axis === e.axis;
  const out: Polygon = [];
  poly.forEach((p, i) => {
    if (i === ia) out.push(...(prevInLine ? [p, shift(p)] : [shift(p)]));
    else if (i === ib) out.push(...(nextInLine ? [shift(p), p] : [shift(p)]));
    else out.push(p);
  });
  return dropZeroEdges(out);
}

/** A stretch of a room's edge line that moved by d (along the axis across the line). */
export interface Move {
  roomId: string;
  axis: 'x' | 'y';
  pos: number;
  side: number;
  lo: number;
  hi: number;
  d: number;
}

/**
 * Finds each opening again after an edit: on the same room, an edge facing the same way on the line
 * where its edge went (moved with it or not), at the same place along the line; clamped onto that
 * edge if the edge got shorter. An opening with no such edge left is dropped.
 */
export function remapOpenings(before: Plan, rooms: PlanRoom[], moves: Move[]): Opening[] {
  const out: Opening[] = [];
  for (const o of before.openings) {
    const was = before.rooms.find((r) => r.id === o.roomA);
    const now = rooms.find((r) => r.id === o.roomA);
    if (!was || !now) continue;
    const e = edgeGeom(was.poly, o.edgeA);
    const c = along(e, e.a) + Math.sign(e.axis === 'x' ? e.t.x : e.t.y) * (o.offsetMm + o.widthMm / 2);
    const s = side(e);
    const mv = moves.find((m) => m.roomId === o.roomA && m.axis === e.axis && m.side === s && Math.abs(m.pos - e.pos) < 0.5 && c >= m.lo - 0.5 && c <= m.hi + 0.5);
    const expected = e.pos + (mv ? mv.d : 0);
    let best: { j: number; miss: number } | null = null;
    now.poly.forEach((_, j) => {
      const f = edgeGeom(now.poly, j);
      if (f.axis !== e.axis || side(f) !== s || Math.abs(f.pos - expected) > 0.5) return;
      const miss = c < f.lo ? f.lo - c : c > f.hi ? c - f.hi : 0;
      if (!best || miss < best.miss) best = { j, miss };
    });
    if (!best) continue;
    const j = (best as { j: number }).j;
    const f = edgeGeom(now.poly, j);
    const w = Math.min(o.widthMm, f.len);
    const off = (c - along(f, f.a)) * Math.sign(f.axis === 'x' ? f.t.x : f.t.y) - w / 2;
    out.push({ ...o, edgeA: j, widthMm: w, offsetMm: Math.max(0, Math.min(off, f.len - w)) });
  }
  return out;
}

const withRoom = (plan: Plan, roomId: string, poly: Polygon): PlanRoom[] => plan.rooms.map((r) => (r.id === roomId ? { ...r, poly } : r));

/** The room with ring `ring` (0 = outline, k = hole k-1) replaced; holes left empty are dropped. */
function withRing(r: PlanRoom, ring: number, q: Polygon | null): PlanRoom {
  if (ring === 0) return { ...r, poly: q ?? r.poly };
  const holes = (r.holes ?? []).flatMap((h, i) => (i === ring - 1 ? (q ? [q] : []) : [h]));
  const { holes: _drop, ...rest } = r;
  return holes.length ? { ...rest, holes } : rest;
}

const near = (p: Pt, q: Pt) => Math.abs(p.x - q.x) < 0.5 && Math.abs(p.y - q.y) < 0.5;

/**
 * Where an outline now runs back along itself (an arm pushed onto another arm), it is cut there into
 * separate loops: counter-clockwise ones are floor, clockwise ones are holes the floor now goes round.
 * Loops with no area are dropped.
 */
export function splitContacts(ring: Polygon): Polygon[] {
  const out: Polygon[] = [];
  const todo = [ring];
  for (let guard = 0; todo.length && guard < 32; guard++) {
    const p = todo.pop()!;
    const n = p.length;
    let hit: { i: number; j: number; lo: number; hi: number } | null = null;
    for (let i = 0; i < n && !hit; i++)
      for (let j = i + 1; j < n && !hit; j++) {
        const e = edgeGeom(p, i), f = edgeGeom(p, j);
        if (e.axis !== f.axis || Math.abs(e.pos - f.pos) > 0.5 || e.t.x * f.t.x + e.t.y * f.t.y > -0.5) continue;
        const lo = Math.max(e.lo, f.lo), hi = Math.min(e.hi, f.hi);
        if (hi - lo > 0.5) hit = { i, j, lo, hi };
      }
    if (!hit) {
      if (Math.abs(signedArea(p)) > 1) out.push(p);
      continue;
    }
    // put corners at both ends of the touching stretch on both edges, then cut it out of the loop
    const e = edgeGeom(p, hit.i);
    const at = (c: number) => (e.axis === 'x' ? { x: c, y: e.pos } : { x: e.pos, y: c });
    const A = at(hit.lo), B = at(hit.hi);
    const q: Pt[] = [];
    p.forEach((v, k) => {
      q.push(v);
      if (k !== hit!.i && k !== hit!.j) return;
      const g = edgeGeom(p, k), dir = Math.sign(g.axis === 'x' ? g.t.x : g.t.y);
      [A, B]
        .filter((c) => !near(c, g.a) && !near(c, g.b))
        .sort((c, d) => ((g.axis === 'x' ? c.x - d.x : c.y - d.y) * dir))
        .forEach((c) => q.push(c));
    });
    const m = q.length;
    let i2 = -1, j2 = -1;
    for (let k = 0; k < m; k++) {
      const a = q[k], b = q[(k + 1) % m];
      if (!((near(a, A) && near(b, B)) || (near(a, B) && near(b, A)))) continue;
      if (i2 < 0) i2 = k;
      else j2 = k;
    }
    if (i2 < 0 || j2 < 0) {
      out.push(p);
      continue;
    }
    const loop = (from: number, to: number) => {
      const r: Pt[] = [];
      for (let k = from; k !== to; k = (k + 1) % m) r.push(q[k]);
      return r;
    };
    for (const l of [loop((i2 + 1) % m, j2), loop((j2 + 1) % m, i2)]) {
      const t = tidyLoop(l, [A, B]);
      if (t.length >= 4) todo.push(t);
    }
  }
  return out;
}

/** Drops repeated points and spikes, and joins straight runs at the given points (where a loop was cut). */
function tidyLoop(p: Polygon, joins: Pt[]): Polygon {
  let q = p;
  for (let guard = 0; guard < 256 && q.length >= 3; guard++) {
    const n = q.length;
    const k = q.findIndex((v, i) => {
      const a = q[(i - 1 + n) % n], b = q[(i + 1) % n];
      if (near(v, b)) return true;
      const u = { x: v.x - a.x, y: v.y - a.y }, w = { x: b.x - v.x, y: b.y - v.y };
      if (Math.abs(u.x * w.y - u.y * w.x) > 0.5) return false;
      return u.x * w.x + u.y * w.y < 0 || joins.some((j) => near(j, v));
    });
    if (k < 0) break;
    q = q.filter((_, i) => i !== k);
  }
  return q;
}

/** How far edge e can go out before it meets another edge of the same room facing it (Infinity: none). */
function contactLimit(rings: Polygon[], e: EdgeGeom): number {
  const s = side(e);
  let lim = Infinity;
  for (const ring of rings)
    ring.forEach((_, j) => {
      const f = edgeGeom(ring, j);
      if (f.axis !== e.axis || side(f) !== -s) return;
      const g = (f.pos - e.pos) * s;
      if (g <= 0.5 || Math.min(f.hi, e.hi) - Math.max(f.lo, e.lo) <= 0.5) return;
      lim = Math.min(lim, g);
    });
  return lim;
}

/** An edge of a hole moved: out (d > 0) makes the hole smaller; meeting its far side closes it. */
function pushHoleEdge(plan: Plan, room: PlanRoom, ring: number, k: number, dMm: number): Plan {
  const hole = ringsOf(room)[ring];
  const e = edgeGeom(hole, k);
  let d = snap(dMm);
  const lim = contactLimit([hole], e);
  if (d > 0 && lim < Infinity) d = Math.min(d, lim);
  // pulled wider towards another hole (or the room's own outline): past half the floor between, it
  // reaches it and the two join (through the outline, the hole opens out into a notch); short of that
  // it keeps 30 cm of floor between them. join: a hole's number, or -2 for the outline
  let join = -1;
  if (d < 0) {
    const s = side(e);
    let gap = Infinity;
    [room.poly, ...(room.holes ?? [])].forEach((H, ri) => {
      const hi = ri === 0 ? -2 : ri - 1;
      if (hi === ring - 1) return;
      H.forEach((_, j) => {
        const f = edgeGeom(H, j);
        const g = (f.pos - e.pos) * -s;
        if (f.axis !== e.axis || side(f) !== -s || g <= 0.5 || Math.min(f.hi, e.hi) - Math.max(f.lo, e.lo) <= 0.5) return;
        if (g < gap) [gap, join] = [g, hi];
      });
    });
    if (gap < Infinity && -d >= gap / 2) d = -gap;
    else {
      if (gap < Infinity && gap + d < MIN_WIDTH_MM) d = -Math.max(0, gap - MIN_WIDTH_MM);
      join = -1;
    }
  }
  if (d === 0) return plan;
  const moved = moveEdge(hole, k, d);
  if (join === -2) {
    // the outline less the hole: one outline with a notch where the hole was
    const res = difference([toClip(room.poly)], [toClip([...moved].reverse())], FillRule.NonZero).map(fromClip);
    if (res.length !== 1 || signedArea(res[0]) <= 0) return plan;
    const was = (q: Pt) => room.poly.some((v) => near(v, q));
    const poly = tidyLoop(res[0], res[0].filter((q) => !was(q)));
    const holes = (room.holes ?? []).filter((_, i) => i !== ring - 1);
    if (!validRoomShape(poly, holes)) return plan;
    const r: PlanRoom = { ...withRing(room, ring, null), poly };
    const rooms = plan.rooms.map((x) => (x.id === room.id ? r : x));
    const next = { ...plan, rooms };
    if (overlaps(next)) return plan;
    return cleanOpenings({ ...next, rooms: carryWalls(plan, rooms), openings: remapOpenings(plan, rooms, []) });
  }
  if (join >= 0) {
    const other = room.holes![join];
    const ccwOf = (q: Polygon) => [...q].reverse();
    const res = union([toClip(ccwOf(moved)), toClip(ccwOf(other))], [], FillRule.NonZero).map(fromClip);
    if (res.length !== 1 || signedArea(res[0]) <= 0) return plan;
    const merged = tidyLoop([...res[0]].reverse(), res[0]);
    const holes = (room.holes ?? []).flatMap((h, i) => (i === ring - 1 ? [merged] : i === join ? [] : [h]));
    if (!validRoomShape(room.poly, holes)) return plan;
    return { ...plan, rooms: plan.rooms.map((x) => (x.id === room.id ? { ...x, holes } : x)) };
  }
  const loops = Math.abs(signedArea(moved)) < 1 ? [] : d === lim ? splitContacts(moved) : [moved];
  if (loops.some((l) => signedArea(l) > 0)) return plan;
  let r = withRing(room, ring, loops[0] ?? null);
  if (loops.length > 1) r = { ...r, holes: [...(r.holes ?? []), ...loops.slice(1)] };
  if (!validRoomShape(r.poly, r.holes)) return plan;
  return { ...plan, rooms: plan.rooms.map((x) => (x.id === room.id ? r : x)) };
}

function cornerKind(poly: Polygon, p: Pt): 'convex' | 'concave' | 'line' {
  const n = poly.length;
  const i = poly.findIndex((q) => Math.abs(q.x - p.x) < 0.5 && Math.abs(q.y - p.y) < 0.5);
  if (i < 0) return 'line';
  const a = poly[(i - 1 + n) % n], c = poly[(i + 1) % n];
  const cr = (p.x - a.x) * (c.y - p.y) - (p.y - a.y) * (c.x - p.x);
  return cr > 0.5 ? 'convex' : cr < -0.5 ? 'concave' : 'line';
}

/** Moves every part of a room's edges on one line (axis, pos, facing sd) that lies within [lo, hi] by dWorld across the line. */
function moveLine(poly: Polygon, axis: 'x' | 'y', pos: number, sd: number, lo: number, hi: number, dWorld: number) {
  let p = poly;
  const moved: [number, number][] = [];
  const onLine = (f: EdgeGeom) => f.axis === axis && side(f) === sd && Math.abs(f.pos - pos) < 0.5;
  for (let guard = 0; guard < 64; guard++) {
    const j = p.findIndex((_, k) => {
      const f = edgeGeom(p, k);
      return onLine(f) && Math.min(f.hi, hi) - Math.max(f.lo, lo) > 0.5;
    });
    if (j < 0) break;
    const f = edgeGeom(p, j);
    const cuts = [lo, hi]
      .filter((c) => c > f.lo + 0.5 && c < f.hi - 0.5)
      .map((c) => (c - along(f, f.a)) * Math.sign(f.axis === 'x' ? f.t.x : f.t.y))
      .sort((x, y) => x - y)
      .map((t) => ({ x: f.a.x + f.t.x * t, y: f.a.y + f.t.y * t }));
    p = [...p.slice(0, j + 1), ...cuts, ...p.slice(j + 1)];
    let k = j;
    for (let i = j; i <= j + cuts.length; i++) {
      const g = edgeGeom(p, i);
      if (g.lo >= lo - 0.5 && g.hi <= hi + 0.5) k = i;
    }
    const g = edgeGeom(p, k);
    moved.push([g.lo, g.hi]);
    p = moveEdge(p, k, dWorld * sd);
  }
  return { poly: p, moved };
}

/**
 * Pushes edge `edge` of a room out (d > 0) or in, snapped to 1 cm. Pushing out stops a wall away from
 * any other room. Rooms on the other side of the wall move with it: their whole edge when it is not
 * longer than this one (plus a wall each end), otherwise just the stretch the wall moves through, with
 * the wall wrapping round the corner. Refused if any room would get narrower than 30 cm or cross itself.
 */
/** Where an opening runs along its wall: [from, to] on the wall's axis (plan mm). */
function openingSpan(plan: Plan, o: Opening): [number, number] | null {
  const A = plan.rooms.find((r) => r.id === o.roomA);
  if (!A) return null;
  const e = edgeGeom(A.poly, o.edgeA);
  const c = (s: number) => along(e, { x: e.a.x + e.t.x * s, y: e.a.y + e.t.y * s });
  const [p, q] = [c(o.offsetMm), c(o.offsetMm + o.widthMm)];
  return [Math.min(p, q), Math.max(p, q)];
}

/** Every door and open gap is still there, as wide as before and at the same place along its wall (a wall never squeezes or shoves one). */
function openingsKept(before: Plan, after: Plan): boolean {
  if (after === before) return true;
  return before.openings.every((o) => {
    const now = after.openings.find((x) => x.id === o.id);
    const a = openingSpan(before, o), b = now ? openingSpan(after, now) : null;
    return !!a && !!b && Math.abs(a[0] - b[0]) < 0.5 && Math.abs(a[1] - b[1]) < 0.5;
  });
}

/**
 * pushEdge, stopping where a wall would get shorter than a door in it: the furthest 1 cm step short
 * of that is taken (the door keeps its width; to go further, make the door narrower or take it out).
 */
export function pushEdge(plan: Plan, roomId: string, edge: number, dMm: number): Plan {
  // a balcony under a Pisa rail: its edge is a length of the rail (plan/rails.ts)
  if (plan.rooms.find((r) => r.id === roomId)?.rail) return dragBalcony(plan, roomId, edge, dMm);
  dMm = withinSpan(plan, roomId, edge, dMm);
  // such balconies go with the wall they hang on, whole; stairs stay on their floor: else as far as they can
  const { bare, lifted } = liftBalconies(plan);
  const free = pushEdgeFree(bare, roomId, edge, dMm);
  if (free === bare) return plan;
  const full = settleRails(plan, free, lifted);
  if (full && openingsKept(plan, full)) return full;
  const pushed = (d: number): Plan => {
    const q = pushEdgeFree(bare, roomId, edge, d);
    return q === bare ? plan : (settleRails(plan, q, lifted) ?? plan);
  };
  // the steps that keep the doors run from 0 up to some step: find the last one
  const n = Math.round(Math.abs(snap(dMm)) / SNAP_MM), sign = Math.sign(dMm);
  let lo = 0, hi = n, best = plan;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    const q = pushed(sign * mid * SNAP_MM);
    if (q !== plan && openingsKept(plan, q)) {
      lo = mid;
      best = q;
    } else hi = mid;
  }
  return best;
}

/**
 * pushEdge as far as it goes toward dMm (Tai 2026-12-12: a drag past what can be done stops at the limit, as at a
 * wall, instead of the room not moving at all): dMm itself if it can be done, else the furthest whole 1 cm step short
 * of it that can (d 0 and the plan itself: not even one step). The steps that can be done run from 0 up to some step.
 */
export function pushFurthest(plan: Plan, roomId: string, edge: number, dMm: number): { plan: Plan; d: number } {
  const full = pushEdge(plan, roomId, edge, dMm);
  if (full !== plan) return { plan: full, d: snap(dMm) };
  const n = Math.round(Math.abs(snap(dMm)) / SNAP_MM), sign = Math.sign(dMm);
  let lo = 0, hi = n, best = plan;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    const q = pushEdge(plan, roomId, edge, sign * mid * SNAP_MM);
    if (q !== plan) {
      lo = mid;
      best = q;
    } else hi = mid;
  }
  return { plan: best, d: sign * lo * SNAP_MM };
}

/**
 * An outline edge pushed out stops where the room would run more than MAX_SPAN_MM across: the edge
 * lands on the limit (a whole 1 cm step inside it) rather than being refused short of it.
 */
function withinSpan(plan: Plan, roomId: string, edge: number, dMm: number): number {
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room || dMm <= 0 || ringEdge(room, edge).ring !== 0) return dMm;
  const e = roomEdge(room, edge);
  const n = e.axis === 'x' ? e.normal.y : e.normal.x; // +1 or -1: which way out is
  const cs = room.poly.map((p) => (e.axis === 'x' ? p.y : p.x));
  const lo = Math.min(...cs), hi = Math.max(...cs);
  // furthest the edge may go out: the far side of the room, plus the limit
  const left = n > 0 ? lo + MAX_SPAN_MM - e.pos : e.pos - (hi - MAX_SPAN_MM);
  const most = Math.max(0, Math.floor(left / SNAP_MM) * SNAP_MM);
  return Math.min(dMm, most);
}

function pushEdgeFree(plan: Plan, roomId: string, edge: number, dMm: number): Plan {
  let d = snap(dMm);
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room || d === 0) return plan;
  const at = ringEdge(room, edge);
  if (at.ring > 0) return pushHoleEdge(plan, room, at.ring, at.k, dMm);
  edge = at.k;
  const e = edgeGeom(room.poly, edge);
  const s = side(e);
  const wall = plan.wallMm.inner;
  // pushed onto another part of the same room, it stops there and the two join
  const touch = contactLimit([room.poly], e);
  if (d > 0) {
    const lim = sweepLimit(plan, new Set([roomId]), e.axis, e.pos, s, e.lo, e.hi, true);
    d = Math.min(d, Math.floor(lim / SNAP_MM) * SNAP_MM, touch);
    if (d <= 0) return plan;
  }
  let poly = moveEdge(room.poly, edge, d);
  let holes = room.holes ?? [];
  if (d === touch) {
    const loops = splitContacts(poly);
    const outs = loops.filter((l) => signedArea(l) > 0);
    if (outs.length !== 1) return plan;
    poly = outs[0];
    holes = [...holes, ...loops.filter((l) => signedArea(l) < 0)];
  }
  if (!validRoomShape(poly, holes)) return plan;
  const shaped = (r: PlanRoom): PlanRoom => (holes.length ? { ...r, poly, holes } : { ...r, poly });
  const D = d * s;
  const line2 = e.pos + s * wall;
  const [x0, x1] = [e.lo - wall, e.hi + wall];
  const others = plan.rooms
    .filter((r) => r.id !== roomId)
    .map((r) => ({
      r,
      edges: r.poly.map((_, j) => edgeGeom(r.poly, j)).filter((f) => f.axis === e.axis && side(f) === -s && Math.abs(f.pos - line2) < 0.5 && Math.min(f.hi, x1) - Math.max(f.lo, x0) > 0.5),
    }))
    .filter((x) => x.edges.length);

  const attempt = (range: (f: EdgeGeom) => [number, number]): Plan | null => {
    const moves: Move[] = [{ roomId, axis: e.axis, pos: e.pos, side: s, lo: e.lo, hi: e.hi, d: D }];
    const polys = new Map<string, Polygon>([[roomId, poly]]);
    for (const { r, edges } of others) {
      let p = r.poly;
      for (const f of edges) {
        const [lo, hi] = range(f);
        const m = moveLine(p, e.axis, line2, -s, lo, hi, D);
        p = m.poly;
        for (const [a, b] of m.moved) moves.push({ roomId: r.id, axis: e.axis, pos: line2, side: -s, lo: a, hi: b, d: D });
      }
      if (!validRoomShape(p, r.holes)) return null;
      polys.set(r.id, p);
    }
    const rooms = plan.rooms.map((r) => (r.id === roomId ? shaped(r) : polys.has(r.id) ? { ...r, poly: polys.get(r.id)! } : r));
    const next = { ...plan, rooms };
    if (overlaps(next)) return null;
    return cleanOpenings({ ...next, rooms: carryWalls(plan, rooms), openings: remapOpenings(plan, rooms, moves) });
  };

  const fits = others.every(({ edges }) => edges.every((f) => f.lo >= x0 - 0.5 && f.hi <= x1 + 0.5));
  const whole = fits ? attempt((f) => [f.lo, f.hi]) : null;
  if (whole) return whole;
  const ext = (k: 'convex' | 'concave' | 'line') => (k === 'convex' ? (d > 0 ? wall : 0) : k === 'concave' ? -wall : 0);
  const moved = (p: Pt) => ({ x: p.x + e.normal.x * d, y: p.y + e.normal.y * d });
  const [ea, eb] = [ext(cornerKind(poly, moved(e.a))), ext(cornerKind(poly, moved(e.b)))];
  const forward = (e.axis === 'x' ? e.t.x : e.t.y) > 0;
  const stretch: [number, number] = forward ? [e.lo - ea, e.hi + eb] : [e.lo - eb, e.hi + ea];
  return attempt(() => stretch) ?? plan;
}

/** Splits an edge in two at atMm from its start (default: the middle), so each half gets its own arrow. */
export function splitEdge(plan: Plan, roomId: string, edge: number, atMm?: number): Plan {
  // a balcony under a Pisa rail has the rail's outline
  if (plan.rooms.find((r) => r.id === roomId)?.rail) return plan;
  return railsHold(plan, splitEdgeAt(plan, roomId, edge, atMm));
}

function splitEdgeAt(plan: Plan, roomId: string, edge: number, atMm?: number): Plan {
  const next = splitEdgeFree(plan, roomId, edge, atMm);
  if (next !== plan && openingsKept(plan, next)) return next;
  if (atMm !== undefined) return plan;
  // the middle falls in a doorway: split at the end of a door nearest the middle instead, so each
  // door lies whole on one half
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room) return plan;
  const len = roomEdge(room, edge).len;
  const ends = roomOpenings(plan, roomId)
    .filter((g) => g.edge === edge)
    // on the 1 cm grid, just outside the door either side
    .flatMap((g) => [Math.floor(g.offsetMm / SNAP_MM) * SNAP_MM, Math.ceil((g.offsetMm + g.widthMm) / SNAP_MM) * SNAP_MM])
    .sort((p, q) => Math.abs(p - len / 2) - Math.abs(q - len / 2));
  for (const at of ends) {
    const q = splitEdgeFree(plan, roomId, edge, at);
    if (q !== plan && openingsKept(plan, q)) return q;
  }
  return plan;
}

function splitEdgeFree(plan: Plan, roomId: string, edge: number, atMm?: number): Plan {
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room) return plan;
  const { ring, k } = ringEdge(room, edge);
  const P = ringsOf(room)[ring];
  const e = edgeGeom(P, k);
  const at = snap(atMm ?? e.len / 2);
  if (at < MIN_WIDTH_MM - 0.5 || e.len - at < MIN_WIDTH_MM - 0.5) return plan;
  const pt = { x: e.a.x + e.t.x * at, y: e.a.y + e.t.y * at };
  const poly = [...P.slice(0, k + 1), pt, ...P.slice(k + 1)];
  if (ring > 0) return { ...plan, rooms: plan.rooms.map((r) => (r.id === roomId ? withRing(r, ring, poly) : r)) };
  const rooms = withRoom(plan, roomId, poly);
  return cleanOpenings({ ...plan, rooms: carryWalls(plan, rooms), openings: remapOpenings(plan, rooms, []) });
}

/** Slides a split point along its edge to alongMm from the point before it; each side keeps 30 cm. */
export function moveSplit(plan: Plan, roomId: string, vertex: number, alongMm: number): Plan {
  const next = moveSplitFree(plan, roomId, vertex, alongMm);
  return openingsKept(plan, next) ? railsHold(plan, next) : plan;
}

function moveSplitFree(plan: Plan, roomId: string, vertex: number, alongMm: number): Plan {
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room) return plan;
  const { ring, k: v } = ringEdge(room, vertex);
  const P = ringsOf(room)[ring];
  const before = edgeGeom(P, v - 1), after = edgeGeom(P, v);
  if (before.axis !== after.axis || before.t.x * after.t.x + before.t.y * after.t.y < 0) return plan; // a corner, not a split
  const total = before.len + after.len;
  // dragged onto either end: the split goes and the edge is one again
  if (alongMm < MIN_WIDTH_MM / 2 || alongMm > total - MIN_WIDTH_MM / 2) return unsplit(plan, roomId, vertex);
  if (total < 2 * MIN_WIDTH_MM) return plan;
  const s = Math.max(MIN_WIDTH_MM, Math.min(total - MIN_WIDTH_MM, snap(alongMm)));
  const pt = { x: before.a.x + before.t.x * s, y: before.a.y + before.t.y * s };
  const poly = P.map((p, i) => (i === v ? pt : p));
  if (ring > 0) return { ...plan, rooms: plan.rooms.map((r) => (r.id === roomId ? withRing(r, ring, poly) : r)) };
  const rooms = withRoom(plan, roomId, poly);
  return cleanOpenings({ ...plan, rooms: carryWalls(plan, rooms), openings: remapOpenings(plan, rooms, []) });
}

/** Takes a split point out, joining its two halves into one edge (only where they run in one line). */
export function unsplit(plan: Plan, roomId: string, vertex: number): Plan {
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room) return plan;
  const { ring, k: v } = ringEdge(room, vertex);
  const P = ringsOf(room)[ring];
  const before = edgeGeom(P, v - 1), after = edgeGeom(P, v);
  if (before.axis !== after.axis || before.pos !== after.pos || before.t.x * after.t.x + before.t.y * after.t.y < 0) return plan;
  const poly = P.filter((_, i) => i !== v);
  if (ring > 0) return { ...plan, rooms: plan.rooms.map((r) => (r.id === roomId ? withRing(r, ring, poly) : r)) };
  const rooms = withRoom(plan, roomId, poly);
  return cleanOpenings({ ...plan, rooms: carryWalls(plan, rooms), openings: remapOpenings(plan, rooms, []) });
}

/**
 * Sets an edge to a typed length by moving the corner at its end (the edge after it is pushed);
 * when that edge is the other half of a split, the corner at its start moves instead.
 */
export function setEdgeLength(plan: Plan, roomId: string, edge: number, lenMm: number): Plan {
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room) return plan;
  const { ring, k, base } = ringEdge(room, edge);
  const P = ringsOf(room)[ring], n = P.length;
  const e = edgeGeom(P, k);
  const delta = snap(lenMm) - e.len;
  if (!delta) return plan;
  const next = edgeGeom(P, k + 1), prev = edgeGeom(P, k - 1);
  if (next.axis !== e.axis) return pushEdge(plan, roomId, base + ((k + 1) % n), delta * (next.normal.x * e.t.x + next.normal.y * e.t.y));
  if (prev.axis !== e.axis) return pushEdge(plan, roomId, base + ((k - 1 + n) % n), -delta * (prev.normal.x * e.t.x + prev.normal.y * e.t.y));
  return plan;
}

/** A hole in the middle of the room: 1 x 1 m, smaller where that does not fit, as near the middle as it fits. */
export function addHole(plan: Plan, roomId: string): Plan {
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room || room.rail) return plan;
  const b = bbox(room.poly);
  const cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2;
  const step = 100;
  const spots: Pt[] = [];
  for (let x = b.minX; x <= b.maxX; x += step) for (let y = b.minY; y <= b.maxY; y += step) spots.push({ x, y });
  spots.sort((p, q) => Math.hypot(p.x - cx, p.y - cy) - Math.hypot(q.x - cx, q.y - cy));
  for (const size of [1000, 600, MIN_WIDTH_MM])
    for (const c of spots) {
      const h = [...box(snap(c.x - size / 2), snap(c.y - size / 2), size, size)].reverse();
      const holes = [...(room.holes ?? []), h];
      if (!validRoomShape(room.poly, holes)) continue;
      // not under a stair
      const next = { ...plan, rooms: plan.rooms.map((r) => (r.id === roomId ? { ...r, holes } : r)) };
      if (railsHold(plan, next) === next || !room.obstacles.some((o) => o.rail)) return next;
    }
  return plan;
}

/** Takes out the hole that edge `edge` belongs to. */
export function removeHole(plan: Plan, roomId: string, edge: number): Plan {
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room) return plan;
  const { ring } = ringEdge(room, edge);
  if (ring === 0) return plan;
  return { ...plan, rooms: plan.rooms.map((r) => (r.id === roomId ? withRing(r, ring, null) : r)) };
}

/**
 * Lines an edge being dragged d mm up with the nearest edge of any room running the same way, when it
 * comes within tolMm of it; the guide is that line, from end to end of the two edges.
 */
export function alignSnap(plan: Plan, roomId: string, edge: number, d: number, tolMm: number): { d: number; guide: { axis: 'x' | 'y'; pos: number; lo: number; hi: number } | null } {
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room) return { d, guide: null };
  const e = roomEdge(room, edge);
  const s = side(e);
  const to = e.pos + s * d;
  let best: EdgeGeom | null = null;
  for (const r of plan.rooms)
    for (const ring of ringsOf(r))
      ring.forEach((_, j) => {
        const f = edgeGeom(ring, j);
        if (f.axis !== e.axis || (f.a === e.a && f.b === e.b)) return;
        if (Math.abs(f.pos - e.pos) < 0.5) return; // its own line: where it started
        if (Math.abs(f.pos - to) <= tolMm && (!best || Math.abs(f.pos - to) < Math.abs(best.pos - to))) best = f;
      });
  if (!best) return { d, guide: null };
  const f = best as EdgeGeom;
  return { d: (f.pos - e.pos) * s, guide: { axis: e.axis, pos: f.pos, lo: Math.min(e.lo, f.lo), hi: Math.max(e.hi, f.hi) } };
}
