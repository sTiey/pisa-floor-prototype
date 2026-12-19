import { RAIL_INSET_MM, type RailNode } from '../engine/rail';
import type { Pt } from '../engine/types';
import { addRoom, adjacency, cleanOpenings } from './adjacency';
import { edgeGeom } from './poly';
import { DOOR_WINDOW_MODELS, newId, PISA_DOOR_MM, type Plan, type PlanRoom } from './types';

/*
 * A balcony (stair_project's balcony + Pisa rail, Tai 2026-12-09): a room outside the house, joined to a
 * room by its wall and a door, its floor tiled like any room (wet), open on every other side with the Pisa
 * rail standing on it 70 mm in from the edge (stair_project: the rail as Pisa lays it, the floor fitted to
 * it; here the floor is what was measured, and the spans the Pisa configurator takes follow from it).
 */

/** A room is a balcony by its kind: one kind, no switch to keep in step with it. */
export const isBalcony = (r: Pick<PlanRoom, 'preset'>) => r.preset === 'balcony';

/** stair_project's balcony depth; as wide as the room's side, up to 4 m (as any added room). */
export const BALCONY_DEPTH_MM = 1500;
/** The doorway onto a balcony, the wall allowing. */
const WAY_OUT_MM = 2400;
/** A stretch of open edge shorter than this takes no rail (a sliver past the corner of the house). */
const MIN_RUN_MM = 300;
/** The handrail's and bottom rail's centres above the balcony floor (Pisa: rails at 0.885 and 0.10 m). */
export const BALCONY_RAIL_MM = { top: 900, bottom: 110 } as const;

/**
 * A balcony off a room: on its longest outside wall with space beyond (of two as long, the one facing
 * `toward`, the side the view looks from), with a door from the room in the middle; or on `edge` alone (the
 * wall tapped on the extras step). The same plan back when no side has room for it.
 */
export function addBalcony(plan: Plan, roomId: string, toward?: Pt, edge?: number): Plan {
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room || isBalcony(room)) return plan;
  const facing = (i: number) => {
    const n = edgeGeom(room.poly, i).normal;
    return toward ? n.x * toward.x + n.y * toward.y : 0;
  };
  const order = edge !== undefined ? [edge] : room.poly.map((_, i) => i).sort((p, q) => Math.round(edgeGeom(room.poly, q).len / 100) - Math.round(edgeGeom(room.poly, p).len / 100) || facing(q) - facing(p));
  for (const edge of order) {
    const next = addRoom(plan, roomId, edge, { preset: 'balcony', depth: BALCONY_DEPTH_MM });
    if (next === plan) continue;
    const fresh = next.rooms[next.rooms.length - 1];
    const sh = adjacency(next).find((s) => (s.a.room === roomId && s.a.edge === edge && s.b.room === fresh.id) || (s.b.room === roomId && s.b.edge === edge && s.a.room === fresh.id));
    if (!sh) return next;
    const side = sh.a.room === roomId ? sh.a : sh.b;
    // Pisa's door onto it, one size (no room for it: none, cleanOpenings); while that is put away, a wide doorway,
    // as a sliding door leaves: the balcony and its rail seen from the room
    const w = DOOR_WINDOW_MODELS ? PISA_DOOR_MM : Math.round(Math.min(WAY_OUT_MM, (side.to - side.from) * 0.7));
    const door = { id: newId(), kind: 'door' as const, roomA: roomId, edgeA: edge, offsetMm: Math.round(side.from + (side.to - side.from - w) / 2), widthMm: w, roomB: fresh.id };
    return cleanOpenings({ ...next, openings: [...next.openings, door] });
  }
  return plan;
}

/** The stretches of a room's outline no other room shares (its open sides), edge by edge, in order round it. */
export function openStretches(plan: Plan, roomId: string): { edge: number; from: number; to: number }[] {
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room) return [];
  const shared = adjacency(plan).flatMap((s) => [s.a, s.b].filter((d) => d.room === roomId));
  return room.poly.flatMap((_, edge) => {
    const len = edgeGeom(room.poly, edge).len;
    const cuts = shared.filter((d) => d.edge === edge).sort((p, q) => p.from - q.from);
    const out: { edge: number; from: number; to: number }[] = [];
    let at = 0;
    for (const c of cuts) {
      if (c.from - at > 0.5) out.push({ edge, from: at, to: c.from });
      at = Math.max(at, c.to);
    }
    if (len - at > 0.5) out.push({ edge, from: at, to: len });
    return out;
  });
}

/**
 * The Pisa rail round a balcony's open sides: runs of posts 70 mm in from the edge, an end post 70 mm
 * short of the wall it meets, a corner post where two open sides meet. `closed` when it runs all round.
 */
export function balconyRails(plan: Plan, roomId: string): { nodes: RailNode[]; closed: boolean }[] {
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room || !isBalcony(room)) return [];
  const P = room.poly, n = P.length;
  const open = openStretches(plan, roomId);
  if (!open.length) return [];
  const len = (i: number) => edgeGeom(P, i).len;
  // two stretches join round a corner: one runs to its edge's end, the next starts the next edge
  const joins = (a: (typeof open)[number], b: (typeof open)[number]) => b.edge === (a.edge + 1) % n && Math.abs(a.to - len(a.edge)) < 0.5 && b.from < 0.5;
  const node = (p: Pt): RailNode => ({ ...p, foot: 0, ...BALCONY_RAIL_MM });
  const inset = (i: number, s: number): Pt => {
    const e = edgeGeom(P, i);
    return { x: e.a.x + e.t.x * s - e.normal.x * RAIL_INSET_MM, y: e.a.y + e.t.y * s - e.normal.y * RAIL_INSET_MM };
  };
  const corner = (i: number): Pt | null => {
    const e = edgeGeom(P, i), f = edgeGeom(P, i + 1);
    // a split point on a straight side: no post
    if (Math.abs(e.t.x * f.t.y - e.t.y * f.t.x) < 0.5) return null;
    return { x: e.b.x - (e.normal.x + f.normal.x) * RAIL_INSET_MM, y: e.b.y - (e.normal.y + f.normal.y) * RAIL_INSET_MM };
  };
  const all = open.every((s, k) => joins(s, open[(k + 1) % open.length]));
  if (all) return [{ nodes: open.map((s) => corner(s.edge)).filter((p): p is Pt => !!p).map(node), closed: true }];
  // start each run at a stretch the one before does not run into
  const start = open.findIndex((s, k) => !joins(open[(k - 1 + open.length) % open.length], s));
  const runs: { nodes: RailNode[]; closed: boolean }[] = [];
  let run: Pt[] = [];
  let runLen = 0;
  for (let k = 0; k < open.length; k++) {
    const s = open[(start + k) % open.length], next = open[(start + k + 1) % open.length];
    if (!run.length) run.push(inset(s.edge, s.from + RAIL_INSET_MM));
    runLen += s.to - s.from;
    if (k < open.length - 1 && joins(s, next)) {
      const c = corner(s.edge);
      if (c) run.push(c);
      continue;
    }
    run.push(inset(s.edge, s.to - RAIL_INSET_MM));
    if (runLen >= MIN_RUN_MM) runs.push({ nodes: run.map(node), closed: false });
    run = [];
    runLen = 0;
  }
  return runs;
}

/** Every outside wall a balcony could go on: each room's edge where `addBalcony` finds space beyond. */
export function balconyWalls(plan: Plan): { roomId: string; edge: number; a: Pt; b: Pt }[] {
  return plan.rooms.flatMap((r) =>
    isBalcony(r) ? [] : r.poly.flatMap((_, edge) => {
      if (addBalcony(plan, r.id, undefined, edge) === plan) return [];
      const g = edgeGeom(r.poly, edge);
      return [{ roomId: r.id, edge, a: g.a, b: g.b }];
    }),
  );
}
