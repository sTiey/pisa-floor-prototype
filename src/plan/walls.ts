import { difference, FillRule } from 'clipper2-ts';
import { signedArea } from '../engine/geometry';
import { layoutRoom } from '../engine/layout';
import { fromClip, splitPinches, tidy, toClip } from '../engine/region';
import type { FloorRegion, Layout, Obstacle, Polygon, Pt, TileSize } from '../engine/types';
import type { Finish } from '../project/model';
import { adjacency, roomOpenings } from './adjacency';
import { angleFor } from './angle';
import { isBalcony } from './balcony';
import { sameFinish } from './floors';
import { edgeGeom } from './poly';
import { ceilingOf, DOOR_H_MM, PISA_DOOR_H_MM, WINDOW_H_MM, WINDOW_INSET_MM, WINDOW_SILL_MM, type Plan, type PlanRoom, type WallTile } from './types';

/*
 * A room's walls as flat regions to tile (spec 2026-12-19): each unrolled as it is seen from inside the room,
 * x from its left end, y up from the floor, its doors and windows cut out. The floor's own layout lays them,
 * so what is drawn on a wall is what is counted.
 */

/** A hole in a wall, or something flush against it: x from the wall's left end, y from the floor (mm). */
export interface WallCut {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** One wall as it is seen: a straight run of the outline (the halves of a split edge are one wall). */
export interface WallFace {
  /** `<room>:<first edge>` */
  id: string;
  roomId: string;
  /** Outline edges, in order along the outline. */
  edges: number[];
  /** The run's ends along the outline: seen from inside, `b` is its left end. */
  a: Pt;
  b: Pt;
  t: Pt;
  /** Out of the room. */
  normal: Pt;
  len: number;
  cuts: WallCut[];
}

/** The part of a wall's height that is tiled, mm from the floor. */
export interface Band {
  from: number;
  to: number;
}

export interface WallPart {
  face: WallFace;
  band: Band;
  region: FloorRegion;
  tile: WallTile;
}

/** The walls of one room laid with one finish: one pattern to choose, one count (an offcut from one wall may go on another). */
export interface WallGroup {
  key: string;
  roomId: string;
  finish: Finish;
  parts: WallPart[];
  areaMm2: number;
}

/** Half a wall, and the strip over a kitchen counter, before they are brought to whole rows. */
export const HALF_WALL_MM = 1200;
export const COUNTER_MM = { from: 850, high: 600 } as const;
/** The least height worth tiling. */
export const MIN_BAND_MM = 100;
/** A tile this long is a board or a roll: it stands on the floor and is laid from a corner, cut where it ends, never shifted to share the cut out. */
export const BOARD_MM = 2000;
const isBoard = (t: TileSize) => t.lengthMm > BOARD_MM;
/** How close to a wall a column or a fitted cabinet stands to cover it. */
const FLUSH_MM = 10;
/** What stands against a wall covers it this high (as drawn); a stair is left out (its wall is counted whole). */
const COVERS_MM: Partial<Record<Obstacle['kind'], number>> = { column: Infinity, cabinet: 850, bathtub: 550 };

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/** The walls of a room one can tile, each a straight run of its outline. A balcony's open sides are none. */
export function wallFaces(plan: Plan, room: PlanRoom): WallFace[] {
  const n = room.poly.length;
  const E = room.poly.map((_, i) => edgeGeom(room.poly, i));
  const inLine = (i: number, j: number) => E[i].axis === E[j].axis && E[i].t.x * E[j].t.x + E[i].t.y * E[j].t.y > 0;
  const first = E.findIndex((_, i) => !inLine((i + n - 1) % n, i));
  const runs: number[][] = [];
  for (let k = 0; k < n; k++) {
    const i = (first + k) % n;
    if (k > 0 && inLine((i + n - 1) % n, i)) runs[runs.length - 1].push(i);
    else runs.push([i]);
  }
  const H = ceilingOf(plan);
  const gaps = roomOpenings(plan, room.id);
  const shared = isBalcony(room) ? adjacency(plan).flatMap((s) => [s.a, s.b]).filter((s) => s.room === room.id) : null;
  const isOut = (roomA: string, roomB?: string) => !roomB || [roomA, roomB].some((id) => plan.rooms.some((r) => r.id === id && isBalcony(r)));
  return runs.flatMap((edges): WallFace[] => {
    const a = E[edges[0]].a, b = E[edges[edges.length - 1]].b;
    const { t, normal, axis, pos } = E[edges[0]];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const cuts: WallCut[] = [];
    // from distances along the outline to distances from the wall's left end
    const cut = (s0: number, s1: number, y0: number, y1: number) => {
      const x0 = clamp(len - s1, 0, len), x1 = clamp(len - s0, 0, len);
      if (x1 - x0 > 0.5 && Math.min(y1, H) - y0 > 0.5) cuts.push({ x0, x1, y0, y1: Math.min(y1, H) });
    };
    const startOf = new Map<number, number>();
    let s = 0;
    for (const i of edges) {
      startOf.set(i, s);
      s += E[i].len;
    }
    for (const g of gaps) {
      const at = startOf.get(g.edge);
      if (at === undefined) continue;
      const s0 = at + g.offsetMm, s1 = s0 + g.widthMm;
      if (g.opening.kind === 'window') cut(s0 + WINDOW_INSET_MM, s1 - WINDOW_INSET_MM, WINDOW_SILL_MM, WINDOW_SILL_MM + WINDOW_H_MM);
      else cut(s0, s1, 0, g.opening.kind === 'open' ? Infinity : isOut(g.opening.roomA, g.opening.roomB) ? PISA_DOOR_H_MM : DOOR_H_MM);
    }
    const along = (p: Pt) => (p.x - a.x) * t.x + (p.y - a.y) * t.y;
    for (const o of room.obstacles) {
      const high = COVERS_MM[o.kind];
      if (!high || o.tiledUnder) continue;
      const line = axis === 'x' ? [o.y, o.y + o.d] : [o.x, o.x + o.w];
      if (!line.some((c) => Math.abs(c - pos) <= FLUSH_MM)) continue;
      const ends = [along({ x: o.x, y: o.y }), along({ x: o.x + o.w, y: o.y + o.d })];
      cut(Math.min(...ends), Math.max(...ends), 0, high);
    }
    if (shared) {
      // a balcony: a wall only where the house stands against it
      const solid = shared
        .filter((q) => startOf.has(q.edge))
        .map((q) => [startOf.get(q.edge)! + q.from, startOf.get(q.edge)! + q.to])
        .sort((p, q) => p[0] - q[0]);
      if (!solid.length) return [];
      let done = 0;
      for (const [s0, s1] of solid) {
        cut(done, s0, 0, Infinity);
        done = Math.max(done, s1);
      }
      cut(done, len, 0, Infinity);
    }
    return [{ id: `${room.id}:${edges[0]}`, roomId: room.id, edges, a, b, t, normal, len, cuts }];
  });
}

export const faceOfEdge = (faces: WallFace[], edge: number) => faces.find((f) => f.edges.includes(edge));

/** What a wall is tiled with, if it is (the halves of a split edge carry the same). */
export const tileOnFace = (room: PlanRoom, face: WallFace): WallTile | undefined => room.walls?.find((w) => face.edges.includes(w.edge));

/** A finish's angle on a wall: "along" is always the tile lying on its side, however tall or wide the wall. */
export const wallAngle = (f: Pick<Finish, 'pattern' | 'dir'>) => angleFor(f.pattern, f.dir, true);

/** The rows and columns a pattern makes on a wall: how high a row's tile is and how wide; null when it has none (herringbone, diagonal). */
function courses(f: Finish, tile: TileSize): { high: number; wide: number } | null {
  if (f.pattern === 'herringbone') return null;
  if (f.pattern === 'basketweave') {
    const n = Math.round(tile.lengthMm / tile.widthMm);
    const block = Math.max(tile.lengthMm + f.jointMm, n * (tile.widthMm + f.jointMm)) - f.jointMm;
    return { high: block, wide: block };
  }
  const deg = wallAngle(f);
  if (deg === 0) return { high: tile.widthMm, wide: tile.lengthMm };
  return deg === 90 ? { high: tile.lengthMm, wide: tile.widthMm } : null;
}

/**
 * The stretch of a wall's height a tiled wall covers, within the ceiling. A ready-made height (half the wall,
 * over the counter) is brought to the nearest whole number of rows, so no row is cut; one typed in stays as typed.
 */
export function bandOf(w: WallTile, ceiling: number, tile: TileSize): Band | null {
  let from = clamp(w.fromMm, 0, ceiling), to = Math.min(w.toMm ?? ceiling, ceiling);
  if (w.band) {
    from = w.band === 'half' ? 0 : COUNTER_MM.from;
    const want = w.band === 'half' ? HALF_WALL_MM : COUNTER_MM.high;
    const c = isBoard(tile) ? null : courses(w.finish, tile), J = w.finish.jointMm;
    const high = c ? Math.max(1, Math.round((want + J) / (c.high + J))) * (c.high + J) - J : want;
    to = Math.min(from + high, ceiling);
  }
  return to - from >= MIN_BAND_MM ? { from, to } : null;
}

/** Where to lay from so that `courseMm` tiles with `joint` between them sit well in [lo, hi]: a whole one at the end that shows. */
function rowOrigin(courseMm: number, joint: number, lo: number, hi: number, whole: 'low' | 'high' | 'even'): number {
  const R = courseMm + joint, H = hi - lo;
  const fromLow = lo - joint / 2;
  if (whole === 'low') return fromLow;
  if (whole === 'high') return hi + joint / 2;
  const n = Math.floor((H + joint + 0.01) / R);
  const left = H - n * R; // what the last, cut row would be
  if (left < 1 || left >= courseMm / 2 || n < 1) return fromLow;
  // the cut row would be under half a tile: a cut row at both ends instead, the same at each (over half then)
  const c = (H - joint - (n - 1) * R) / 2;
  return lo + c + joint / 2;
}

/**
 * Setting out of a board: see BOARD_MM. Of tiles (docs/research/2026-12-19-wall-tile-patterns.md): no cut under half a tile where that can be, and a
 * whole tile at an edge that shows. Rows: floor to ceiling, whole at the floor, or cut evenly at both ends; from
 * the floor part way up, whole at the top; off the floor, whole at the bottom. Columns: centred on the wall, on a
 * tile or on a joint, whichever leaves the wider end pieces. Walls tiled to one height get one set of rows.
 */
export function wallOrigin(f: Finish, tile: TileSize, len: number, band: Band, ceiling: number): Pt {
  const J = f.jointMm, c = courses(f, tile);
  if (c && isBoard(tile)) return { x: f.start === 'center' ? len / 2 : -J / 2, y: band.from - J / 2 };
  if (!c) return { x: f.start === 'corner' ? 0 : len / 2, y: band.from };
  const y = rowOrigin(c.high, J, band.from, band.to, band.from > 0.5 ? 'low' : band.to < ceiling - 0.5 ? 'high' : 'even');
  const P = c.wide + J;
  const endCut = (first: number) => {
    const rest = (((first - J / 2) % P) + P) % P; // the piece left of the first whole tile
    return rest < 1 || rest > c.wide - 1 ? c.wide : rest;
  };
  const onJoint = len / 2, onTile = len / 2 - P / 2;
  const x = f.start === 'corner' ? -J / 2 : f.start === 'center' || endCut(onJoint) >= endCut(onTile) ? onJoint : onTile;
  return { x, y };
}

/** The tiled part of a wall, its openings cut out. */
export function wallRegion(face: WallFace, band: Band): FloorRegion {
  const rect = (x0: number, y0: number, x1: number, y1: number): Polygon => [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ];
  const cuts = face.cuts.filter((c) => c.y1 > band.from && c.y0 < band.to).map((c) => toClip(rect(c.x0, c.y0, c.x1, c.y1)));
  const whole = [toClip(rect(0, band.from, face.len, band.to))];
  const res = (cuts.length ? difference(whole, cuts, FillRule.NonZero) : whole).map(fromClip).flatMap((p) => splitPinches(p));
  const outers = res.filter((p) => signedArea(p) > 0).sort((p, q) => signedArea(q) - signedArea(p));
  return {
    outer: outers.length ? tidy(outers[0]) : [],
    holes: res.filter((p) => signedArea(p) < 0).map((p) => tidy([...p].reverse())),
    islands: outers.slice(1).map((p) => tidy(p)),
    areaMm2: res.reduce((s, p) => s + signedArea(p), 0),
    perimeterMm: 0,
    skirtingMm: 0,
    transitions: 0,
    transitionMm: 0,
  };
}

/** Every tiled wall of the plan, gathered by room and finish. A wall with nothing left to tile is left out. */
export function wallGroups(plan: Plan, tileOf: (productId: string) => TileSize): WallGroup[] {
  const H = ceilingOf(plan);
  const out: WallGroup[] = [];
  for (const room of plan.rooms) {
    if (!room.walls?.length) continue;
    for (const face of wallFaces(plan, room)) {
      const tile = tileOnFace(room, face);
      const band = tile && bandOf(tile, H, tileOf(tile.finish.productId));
      if (!tile || !band) continue;
      const region = wallRegion(face, band);
      if (region.areaMm2 < 1) continue;
      const part = { face, band, region, tile };
      const g = out.find((x) => x.roomId === room.id && sameFinish(x.finish, tile.finish));
      if (g) {
        g.parts.push(part);
        g.areaMm2 += region.areaMm2;
      } else out.push({ key: `wall:${face.id}`, roomId: room.id, finish: tile.finish, parts: [part], areaMm2: region.areaMm2 });
    }
  }
  return out;
}

/** One wall laid: drawn and counted from this. */
export function layWall(part: WallPart, tile: TileSize, ceiling: number): Layout {
  const f = part.tile.finish;
  return layoutRoom(part.region, {
    tile,
    jointMm: f.jointMm,
    pattern: f.pattern,
    angleDeg: wallAngle(f),
    start: 'center',
    origin: wallOrigin(f, tile, part.face.len, part.band, ceiling),
    // each wall its own run of faces (and its own random stagger)
    seed: 11 + part.face.edges[0],
  });
}
