/*
 * Random plans built the way a person builds them on the screen (add a room on an edge, drag edges,
 * split them, put in doors and open gaps, columns and cabinets, change the tile or leave a room bare),
 * checked after every step against rules that must hold for any plan:
 * rooms never overlap or come closer than a wall, every room stays a clean right-angled outline at
 * least 30 cm wide, openings sit on a wall the two rooms share, an edit never changes the plan it was
 * given (so undo can go back to it), and every floor is drawn as counted and fully tiled.
 *
 * FUZZ=4000 npx vitest run src/plan/planFuzz.test.ts  runs a longer search.
 */
import { difference, EndType, FillRule, inflatePaths, JoinType, union } from 'clipper2-ts';
import { describe, expect, it } from 'vitest';
import { products } from '../catalog/demo';
import { polygonArea, signedArea } from '../engine/geometry';
import { allowedPatterns, layoutRoom } from '../engine/layout';
import { fromClip, obstaclePath, toClip } from '../engine/region';
import { defaultStair, STAIR_SHAPES, stairPlan } from '../engine/stair';
import { addBalcony } from './balcony';
import { layStairSteps, stairFloors } from './stairs';
import type { FloorRegion, Obstacle, ObstacleKind, PatternId, Piece, Polygon } from '../engine/types';
import { drawnArea, pieceShapes, regionShapes } from '../render/shapes';
import { addRoom, adjacency, overlaps, removeRoom } from './adjacency';
import { addHole, moveSplit, pushEdge, removeHole, splitEdge } from './edit';
import { floorGroups, roomShares } from './floors';
import { edgeCount, edgeGeom, validRoomShape } from './poly';
import { defaultFinish, newId, newPlan, newRoom, type Plan, type WallTile } from './types';
import { BALCONY_RAILS, runsOf, STAIR_RAILS, STANDARD_LOOK, type PlacedBalcony, type PlacedStair, type RailShape } from '../rail/design';
import { balconyFrame, changeBalcony, changeStair, dragBalcony, moveStair, placeBalcony, placeStair, railOf, setRailLength, stairFits } from './rails';
import { setWalls } from './wallEdit';
import { layWall, wallGroups } from './walls';

const N = Number((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.FUZZ ?? 300);
const N_LAYOUT = Math.max(30, Math.round(N / 8));

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const HOOK = [
  { x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 4000 }, { x: 3000, y: 4000 }, { x: 3000, y: 1000 },
  { x: 1000, y: 1000 }, { x: 1000, y: 3000 }, { x: 2000, y: 3000 }, { x: 2000, y: 4000 }, { x: 0, y: 4000 },
];
const KINDS: ObstacleKind[] = ['column', 'column-round', 'cabinet', 'stair', 'bathtub'];
const FINISH_PRODUCTS = ['b-walnut-20120', ...products.slice(0, 6).map((p) => p.id)];

/** Rules every plan must keep; returns what broke. */
function check(p: Plan): string[] {
  const bad: string[] = [];
  if (overlaps(p)) bad.push('two rooms overlap or stand closer than a wall');
  for (const r of p.rooms) if (!validRoomShape(r.poly, r.holes)) bad.push(`room ${r.name} is not a clean right-angled outline (and holes) 30 cm wide`);
  for (const o of p.openings) {
    const A = p.rooms.find((r) => r.id === o.roomA);
    if (!A || o.edgeA >= A.poly.length) {
      bad.push('opening on a missing room or edge');
      continue;
    }
    const e = edgeGeom(A.poly, o.edgeA);
    if (o.offsetMm < -0.5 || o.offsetMm + o.widthMm > e.len + 0.5) bad.push('opening hangs off its edge');
    if (o.roomB !== undefined) {
      const sh = adjacency(p).filter((s) => (s.a.room === o.roomA && s.a.edge === o.edgeA && s.b.room === o.roomB) || (s.b.room === o.roomA && s.b.edge === o.edgeA && s.a.room === o.roomB));
      const side = (s: (typeof sh)[number]) => (s.a.room === o.roomA ? s.a : s.b);
      if (!sh.some((s) => side(s).from <= o.offsetMm + 0.5 && side(s).to >= o.offsetMm + o.widthMm - 0.5)) bad.push('opening between rooms is not on their shared wall');
    }
  }
  // a rail's stair whole on its room's floor; a balcony the size its rail makes it, on a wall of the house, its doorway in
  for (const r of p.rooms) {
    for (const o of r.obstacles) if (o.rail && !stairFits(r, o, false)) bad.push('a stair with a rail is not on its floor');
    if (!r.rail) continue;
    const f = balconyFrame(p, r.id), b = r.poly.map((q) => [q.x, q.y]), W = Math.max(...b.map((q) => q[0])) - Math.min(...b.map((q) => q[0])), D = Math.max(...b.map((q) => q[1])) - Math.min(...b.map((q) => q[1]));
    if (!f?.host) bad.push('a balcony hangs on no wall');
    else if (Math.abs((f.out.x ? D : W) - f.floor.w) > 1 || Math.abs((f.out.x ? W : D) - f.floor.d) > 1) bad.push('a balcony is not the size of its rail');
    if (!p.openings.some((o) => o.roomB === r.id)) bad.push('a balcony has no way out to it');
  }
  // each tiled wall on an edge the room has, one tile to an edge
  for (const r of p.rooms) {
    const at = (r.walls ?? []).map((w) => w.edge);
    if (new Set(at).size !== at.length || at.some((e) => !(e >= 0 && e < r.poly.length))) bad.push('a wall tile is on no wall, or two on one');
  }
  return bad;
}

/** A wall's tile: any height the app offers, the half-tile rule tried on each. */
function wallLook(r: () => number): Omit<WallTile, 'edge'> {
  const finish = { ...defaultFinish(), productId: r() < 0.5 ? FINISH_PRODUCTS[0] : FINISH_PRODUCTS[1] };
  const k = r();
  return k < 0.5 ? { fromMm: 0, toMm: null, finish } : k < 0.7 ? { fromMm: 0, toMm: null, band: 'half', finish } : k < 0.85 ? { fromMm: 0, toMm: null, band: 'counter', finish } : { fromMm: Math.round(r() * 1500), toMm: 1600 + Math.round(r() * 1000), finish };
}

const runs = (r: () => number, shape: RailShape) => Array.from({ length: runsOf(shape) }, (_, k) => Math.round(k === 1 && /^(U_STAIR|U_STEP|OPEN_WELL)$/.test(shape) ? 10 + r() * 150 : 60 + r() * 240));
const aStair = (r: () => number): PlacedStair => {
  const shape = STAIR_RAILS[Math.floor(r() * 5)];
  return { shape, lengths: runs(r, shape), look: STANDARD_LOOK, widthMm: 800 + Math.round(r() * 60) * 10, turn: r() < 0.5 ? 'LEFT' : 'RIGHT', rot: Math.floor(r() * 4) as 0 };
};
const aBalcony = (r: () => number): PlacedBalcony => {
  const shape = BALCONY_RAILS[Math.floor(r() * 3)];
  return { shape, lengths: runs(r, shape), look: { ...STANDARD_LOOK, pillarCount: r() < 0.5 ? undefined : Math.floor(r() * 5) }, depthMm: 600 + Math.round(r() * 200) * 10, mirrored: r() < 0.5 };
};
/** A stair or a balcony with a rail put down. */
function railStep(plan: Plan, roomId: string, edge: number, r: () => number): Plan {
  if (r() < 0.5) return placeStair(plan, roomId, { x: r() * 5000, y: r() * 5000 }, aStair(r))?.plan ?? plan;
  return placeBalcony(plan, roomId, edge, r() * 4000, aBalcony(r))?.plan ?? plan;
}
/** One already there given another length, another shape, moved or turned. */
function railChange(plan: Plan, r: () => number): Plan {
  const ids = plan.rooms.flatMap((x) => [...(x.rail ? [x.id] : []), ...x.obstacles.filter((o) => o.rail).map((o) => o.id)]);
  if (!ids.length) return plan;
  const id = ids[Math.floor(r() * ids.length)], rail = railOf(plan, id)!, k = r();
  if (k < 0.5) return setRailLength(plan, id, { run: Math.floor(r() * rail.lengths.length) }, 10 + r() * 900).plan;
  if ('rot' in rail) return (k < 0.75 ? changeStair(plan, id, r() < 0.5 ? aStair(r) : { rot: ((rail.rot + 1) % 4) as 0 }) : null) ?? moveStair(plan, id, r() * 6000 - 500, r() * 6000 - 500);
  return (k < 0.65 ? dragBalcony(plan, id, Math.floor(r() * 4), Math.round(r() * 400 - 200) * 10) : changeBalcony(plan, id, k < 0.85 ? aBalcony(r) : {}, r() * 2000 - 1000)) ?? plan;
}

/** A plan as a person could build it, with what each step broke. */
function randomPlan(seed: number): { plan: Plan; bad: string[] } {
  const r = rng(seed);
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  const step = (lo: number, hi: number, s = 10) => lo + Math.round((r() * (hi - lo)) / s) * s;
  const w2 = rng(seed + 1e6), w3 = rng(seed + 2e6);
  let plan = newPlan();
  // some plans start from a hooked U, whose spur can be pushed shut onto the other arm
  if (r() < 0.25) plan = { ...plan, rooms: [newRoom(1, HOOK)] };
  const bad: string[] = [];
  for (let k = 5 + Math.floor(r() * 21); k > 0; k--) {
    const before = JSON.stringify(plan);
    const room = pick(plan.rooms);
    const edge = Math.floor(r() * edgeCount(room));
    const op = r();
    let next = plan;
    if (op < 0.04) next = r() < 0.7 ? addHole(plan, room.id) : removeHole(plan, room.id, edge);
    else if (op < 0.22) next = addRoom(plan, room.id, edge % room.poly.length);
    else if (op < 0.55) next = pushEdge(plan, room.id, edge, r() < 0.3 ? step(-3000, 3000, 500) : step(-2500, 2500));
    else if (op < 0.65) next = splitEdge(plan, room.id, edge, r() < 0.5 ? undefined : step(0, 6000));
    else if (op < 0.7) next = moveSplit(plan, room.id, edge, step(0, 6000));
    else if (op < 0.8) {
      const sh = adjacency(plan);
      if (sh.length) {
        const s = pick(sh);
        const len = s.a.to - s.a.from;
        const w = Math.min(len, step(600, 2000));
        if (w >= 100) next = { ...plan, openings: [...plan.openings, { id: newId(), kind: r() < 0.5 ? 'door' : 'open', roomA: s.a.room, edgeA: s.a.edge, offsetMm: s.a.from + (len - w) * r(), widthMm: w, roomB: s.b.room }] };
      } else if (edge < room.poly.length) {
        const e = edgeGeom(room.poly, edge);
        const w = Math.min(e.len, 800);
        next = { ...plan, openings: [...plan.openings, { id: newId(), kind: 'door', roomA: room.id, edgeA: edge, offsetMm: (e.len - w) * r(), widthMm: w }] };
      }
    } else if (op < 0.87) {
      const xs = room.poly.map((q) => q.x), ys = room.poly.map((q) => q.y);
      const kind = pick(KINDS);
      let w = step(200, 1500, 50), d = kind === 'column-round' ? w : step(200, 1500, 50);
      // a stair worked out by stair.ts half the time: an L or a U footprint, turned and mirrored
      const stair = kind === 'stair' && r() < 0.5 ? { ...defaultStair(), shape: pick(STAIR_SHAPES), turn: pick(['RIGHT', 'LEFT'] as const), rot: pick([0, 1, 2, 3] as const), heightMm: step(800, 3400), widthMm: step(800, 1400) } : undefined;
      if (stair) ({ w, d } = stairPlan(stair));
      const o: Obstacle = { id: newId(), kind, x: step(Math.min(...xs) - 200, Math.max(...xs)), y: step(Math.min(...ys) - 200, Math.max(...ys)), w, d, tiledUnder: !stair && r() < 0.15, ...(stair ? { stair } : {}) };
      next = { ...plan, rooms: plan.rooms.map((x) => (x.id === room.id ? { ...x, obstacles: [...x.obstacles, o] } : x)) };
    } else if (op < 0.89) {
      next = addBalcony(plan, room.id, pick([{ x: 0, y: -1 }, { x: 1, y: 0 }, undefined]));
      if (w3() < 0.8) next = railStep(plan, room.id, edge % room.poly.length, w3);
    } else if (op < 0.96) {
      // a whole finish, as the app makes (a new plan's room has none: its fields came out undefined)
      const finish = r() < 0.15 ? null : { ...defaultFinish(), ...(room.finish ?? {}), productId: pick(FINISH_PRODUCTS) };
      next = { ...plan, rooms: plan.rooms.map((x) => (x.id === room.id ? { ...x, finish } : x)) };
    } else next = removeRoom(plan, room.id);
    if (JSON.stringify(plan) !== before) bad.push(`seed ${seed}: an edit changed the plan it was given`);
    // some walls tiled as the plan is drawn, by a generator of their own (the edits above stay as they were)
    if (w2() < 0.3) {
      const rm = next.rooms[Math.floor(w2() * next.rooms.length)];
      next = setWalls(next, rm.id, rm.poly.map((_, i) => i).filter(() => w2() < 0.6), w2() < 0.15 ? null : wallLook(w2));
    }
    // rails changed as the plan is drawn, by a generator of their own
    if (w3() < 0.35) next = railChange(next, w3);
    plan = next;
    bad.push(...check(plan).map((b) => `seed ${seed}: ${b}`));
  }
  return { plan, bad };
}

const area = (paths: { x: number; y: number }[][]) => paths.map(fromClip).reduce((s, p) => s + signedArea(p), 0);
const regionPaths = (f: FloorRegion) => [f.outer, ...f.holes.map((h) => [...h].reverse()), ...f.islands].map(toClip);
const pieceArea = (p: Piece) => polygonArea(p.poly) - (p.holes ?? []).reduce((s, h) => s + polygonArea(h), 0) + (p.extra ?? []).reduce((s, e) => s + polygonArea(e), 0);
const ccwOf = (q: Polygon) => (signedArea(q) < 0 ? [...q].reverse() : q);
const piecePaths = (p: Piece) => [ccwOf(p.poly), ...(p.holes ?? []).map((h) => [...ccwOf(h)].reverse()), ...(p.extra ?? []).map(ccwOf)].map(toClip);

describe(`random plans (${N} plans, ${N_LAYOUT} laid with tiles)`, () => {
  it('every step keeps the plan rules', () => {
    const bad: string[] = [];
    for (let seed = 1; seed <= N; seed++) bad.push(...randomPlan(seed).bad);
    expect(bad.slice(0, 12)).toEqual([]);
  }, 300_000);

  it('every floor is drawn as counted, holds all its rooms and is fully tiled; rooms share out every piece', () => {
    const bad: string[] = [];
    const tiles = [...new Map(products.map((p) => [`${p.tile.lengthMm}x${p.tile.widthMm}`, p.tile])).values()];
    for (let seed = 1; seed <= N_LAYOUT; seed++) {
      const { plan } = randomPlan(seed * 7919);
      const r = rng(seed);
      for (const g of floorGroups(plan)) {
        const f = g.region;
        const drawn = drawnArea(regionShapes(f));
        if (Math.abs(drawn - f.areaMm2) > Math.max(2000, f.areaMm2 * 1e-5)) bad.push(`seed ${seed}: floor drawn ${(drawn / 1e6).toFixed(3)} vs counted ${(f.areaMm2 / 1e6).toFixed(3)} m2`);
        for (const id of g.roomIds) {
          const room = plan.rooms.find((x) => x.id === id)!;
          // what each thing really takes (a stair its flights and landings, not its box)
          const cuts = room.obstacles.filter((o) => !o.tiledUnder).map((o) => toClip(ccwOf(o.stair || o.rail ? obstaclePath(o) : [{ x: o.x, y: o.y }, { x: o.x + o.w, y: o.y }, { x: o.x + o.w, y: o.y + o.d }, { x: o.x, y: o.y + o.d }]))).concat((room.holes ?? []).map((h) => toClip(ccwOf(h))));
          const lost = area(difference(difference([toClip(room.poly)], cuts, FillRule.NonZero), regionPaths(f), FillRule.NonZero));
          if (lost > 2000) bad.push(`seed ${seed}: ${(lost / 1e6).toFixed(4)} m2 of room ${room.name} missing from its floor`);
        }
        if (f.areaMm2 < 1e5) continue;
        const tile = tiles[Math.floor(r() * tiles.length)];
        const pattern: PatternId = allowedPatterns(tile)[Math.floor(r() * allowedPatterns(tile).length)];
        const layout = layoutRoom(f, { tile, jointMm: 2, pattern, angleDeg: [0, 45, 90][Math.floor(r() * 3)], start: 'auto', seed: 11 });
        for (const p of layout.pieces)
          if (Math.abs(drawnArea(pieceShapes(p)) - pieceArea(p)) > Math.max(5, pieceArea(p) * 1e-4)) {
            bad.push(`seed ${seed}: a tile draws wrong`);
            break;
          }
        const tiled = union(layout.pieces.flatMap(piecePaths), [], FillRule.NonZero);
        const outside = area(difference(tiled, regionPaths(f), FillRule.NonZero));
        if (outside > 2000) bad.push(`seed ${seed}: ${(outside / 1e6).toFixed(4)} m2 of tile off the floor`);
        const bare = area(difference(regionPaths(f), inflatePaths(tiled, 300, JoinType.Miter, EndType.Polygon, 4), FillRule.NonZero));
        if (bare > 2000) bad.push(`seed ${seed}: ${(bare / 1e6).toFixed(4)} m2 of floor without tile (${pattern})`);
        const shares = roomShares(g, layout, plan);
        const sum = [...shares.values()].reduce((s, x) => s + x.areaMm2, 0);
        const total = layout.pieces.reduce((s, x) => s + x.areaMm2, 0);
        if (Math.abs(sum - total) > 1) bad.push(`seed ${seed}: room shares ${(sum / 1e6).toFixed(3)} vs pieces ${(total / 1e6).toFixed(3)} m2`);
      }
      // a tiled wall: every bit of it tiled, no tile off it or over a door or window
      for (const g of wallGroups(plan, (id) => products.find((p) => p.id === id)!.tile))
        for (const part of g.parts) {
          const layout = layWall(part, products.find((p) => p.id === g.finish.productId)!.tile, 2600);
          const tiled = union(layout.pieces.flatMap(piecePaths), [], FillRule.NonZero);
          if (area(difference(tiled, regionPaths(part.region), FillRule.NonZero)) > 2000) bad.push(`seed ${seed}: a tile off its wall`);
          if (area(difference(regionPaths(part.region), inflatePaths(tiled, 300, JoinType.Miter, EndType.Polygon, 4), FillRule.NonZero)) > 2000) bad.push(`seed ${seed}: a wall not tiled all over`);
        }
      // a tiled stair: every tread and landing covered, no tile off its step
      for (const sf of stairFloors(plan)) {
        const tile = tiles[Math.floor(r() * tiles.length)];
        layStairSteps(sf, tile).forEach((layout, k) => {
          const f = sf.steps[k].region;
          const tiled = union(layout.pieces.flatMap(piecePaths), [], FillRule.NonZero);
          if (area(difference(tiled, regionPaths(f), FillRule.NonZero)) > 200) bad.push(`seed ${seed}: a stair tile off its step`);
          if (area(difference(regionPaths(f), inflatePaths(tiled, 300, JoinType.Miter, EndType.Polygon, 4), FillRule.NonZero)) > 200) bad.push(`seed ${seed}: a stair step not tiled`);
        });
      }
    }
    expect(bad.slice(0, 12)).toEqual([]);
  }, 300_000);
});
