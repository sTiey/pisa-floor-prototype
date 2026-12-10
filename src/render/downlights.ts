import { EndType, inflatePaths, JoinType } from 'clipper2-ts';
import { bbox, pointInPolygon, signedArea } from '../engine/geometry';
import { fromClip, toClip } from '../engine/region';
import type { Polygon, Pt } from '../engine/types';

/*
 * The light inside the house (Tai 2026-12-09): downlights in the ceiling of every room, as in a home,
 * worked out from the plan; and a map of which room each point of the plan belongs to, so a room's
 * lights reach only that room and nothing inside takes the light from outside (interiorLight.ts).
 * No three.js here: plain numbers, tested in downlights.test.ts.
 */

/** About how far apart the downlights stand (mm). Tai 2026-12-10: at 1.3 m they stood too many and too close (a 4 x 3.5 m room had 9); now 4. */
export const SPACING_MM = 2200;
/** No light closer than this to a wall or a hole's edge (mm). */
export const CLEAR_MM = 250;
/** The most lights a room gets: a bigger room gets them further apart. */
export const MAX_PER_ROOM = 64;
/**
 * A downlight's beam, as a real one's: a main beam falling off as cos^BEAM of the angle off straight down
 * (half at 34 degrees: the bright arcs it throws on the walls near it, which give a room its depth) and a
 * wide spill, SPILL of it, falling off as cos (so a floor seen at a slant still mirrors the lights far off
 * their axis). Tai 2026-12-09: with cos^4 alone the far reflections faded out; with cos^2 alone the walls
 * went one flat tone and a door showed no depth.
 */
export const BEAM = 4;
export const SPILL = 0.2;
export const beam = (cos: number) => (1 - SPILL) * Math.pow(cos, BEAM) + SPILL * cos;

/** Distance from q to the nearest edge of any ring (mm). */
function edgeDist(q: Pt, rings: Polygon[]): number {
  let best = Infinity;
  for (const r of rings)
    for (let k = 0; k < r.length; k++) {
      const a = r[k], c = r[(k + 1) % r.length];
      const dx = c.x - a.x, dy = c.y - a.y;
      const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
      best = Math.min(best, Math.hypot(q.x - a.x - t * dx, q.y - a.y - t * dy));
    }
  return best;
}

const inRoom = (q: Pt, poly: Polygon, holes: Polygon[]) => pointInPolygon(q, poly) && !holes.some((h) => pointInPolygon(q, h));

/** A point well inside a room (mm): of a coarse grid over it, the one furthest from its edges (an L-shaped room's middle may be outside it). */
export function insideRoom(poly: Polygon, holes: Polygon[] = []): Pt {
  const b = bbox(poly);
  let best: Pt = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
  let far = -1;
  for (let i = 1; i < 12; i++)
    for (let j = 1; j < 12; j++) {
      const q = { x: b.minX + ((b.maxX - b.minX) * i) / 12, y: b.minY + ((b.maxY - b.minY) * j) / 12 };
      if (!inRoom(q, poly, holes)) continue;
      const d = edgeDist(q, [poly, ...holes]);
      if (d > far) [far, best] = [d, q];
    }
  return best;
}

/**
 * Where a room's downlights go (plan mm): the room's box cut into even cells about SPACING_MM across, a
 * light in the middle of each cell that falls inside the room clear of its edges; one well inside it when
 * none does (a narrow room).
 */
export function downlights(poly: Polygon, holes: Polygon[] = []): Pt[] {
  const b = bbox(poly);
  const w = b.maxX - b.minX, d = b.maxY - b.minY;
  let nx = Math.max(1, Math.round(w / SPACING_MM)), ny = Math.max(1, Math.round(d / SPACING_MM));
  while (nx * ny > MAX_PER_ROOM) nx >= ny ? nx-- : ny--;
  const rings = [poly, ...holes];
  const pts: Pt[] = [];
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const q = { x: b.minX + (w * (i + 0.5)) / nx, y: b.minY + (d * (j + 0.5)) / ny };
      if (inRoom(q, poly, holes) && edgeDist(q, rings) >= CLEAR_MM) pts.push(q);
    }
  return pts.length ? pts : [insideRoom(poly, holes)];
}

/** Light on a floor facing up at q from a downlight at p, `heightM` above it, per unit strength (plan mm in). */
export function floorLight(q: Pt, p: Pt, heightM: number): number {
  const dx = (q.x - p.x) / 1000, dy = (q.y - p.y) / 1000;
  const d2 = dx * dx + dy * dy + heightM * heightM;
  const cos = heightM / Math.sqrt(d2);
  return (beam(cos) * cos) / d2;
}

export interface Downlight extends Pt {
  /** Strength that lights the room's floor to 1 on average, all the room's lights together. */
  strength: number;
}

/** A room's downlights, each as strong as gives its floor the same light on average whatever the room's size. */
export function roomLights(poly: Polygon, holes: Polygon[] = [], heightM: number): Downlight[] {
  const pts = downlights(poly, holes);
  const b = bbox(poly);
  let sum = 0, n = 0;
  for (let i = 0; i < 16; i++)
    for (let j = 0; j < 16; j++) {
      const q = { x: b.minX + ((b.maxX - b.minX) * (i + 0.5)) / 16, y: b.minY + ((b.maxY - b.minY) * (j + 0.5)) / 16 };
      if (!inRoom(q, poly, holes)) continue;
      for (const p of pts) sum += floorLight(q, p, heightM);
      n++;
    }
  const mean = n ? sum / n : floorLight(pts[0], pts[0], heightM);
  return pts.map((p) => ({ ...p, strength: 1 / mean }));
}

export interface RoomMap {
  /** One byte per cell, row by row from minY up: 0 outside every room, else the room's place in the list + 1. */
  data: Uint8Array;
  w: number;
  h: number;
  /** The map's corner and cell size, plan mm. */
  minX: number;
  minY: number;
  cellMm: number;
}

/** Fills the cells whose middles fall inside `rings` (even-odd), row by row. */
function fill(map: RoomMap, rings: Polygon[], value: number) {
  const { w, h, minX, minY, cellMm } = map;
  const xs: number[] = [];
  for (let j = 0; j < h; j++) {
    const y = minY + (j + 0.5) * cellMm;
    xs.length = 0;
    for (const r of rings)
      for (let k = 0; k < r.length; k++) {
        const a = r[k], c = r[(k + 1) % r.length];
        if (a.y <= y !== c.y <= y) xs.push(a.x + ((y - a.y) * (c.x - a.x)) / (c.y - a.y));
      }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const i0 = Math.max(0, Math.ceil((xs[k] - minX) / cellMm - 0.5));
      const i1 = Math.min(w - 1, Math.floor((xs[k + 1] - minX) / cellMm - 0.5));
      for (let i = i0; i <= i1; i++) map.data[j * w + i] = value;
    }
  }
}

/**
 * Which room each point of the plan is in. A room reaches `growMm` past its own outline as well (half
 * the walls round it and more, the floor under its doorways, the tops of its walls), as far as no other
 * room's inside: every room's own floor is laid last, so a point inside a room is always that room's.
 * At most `maxSide` cells a side, none finer than `minCellMm`.
 */
export function roomMap(rooms: { poly: Polygon; holes?: Polygon[] }[], growMm: number, maxSide = 1024, minCellMm = 10, outdoor: { poly: Polygon; holes?: Polygon[] }[] = []): RoomMap {
  const all = rooms.flatMap((r) => r.poly);
  if (!all.length) return { data: new Uint8Array(1), w: 1, h: 1, minX: 0, minY: 0, cellMm: 1 };
  const b = bbox(all);
  const margin = growMm + 100;
  const minX = b.minX - margin, minY = b.minY - margin;
  const spanX = b.maxX - b.minX + 2 * margin, spanY = b.maxY - b.minY + 2 * margin;
  const cellMm = Math.max(minCellMm, Math.max(spanX, spanY) / maxSide);
  const w = Math.max(1, Math.ceil(spanX / cellMm)), h = Math.max(1, Math.ceil(spanY / cellMm));
  const map: RoomMap = { data: new Uint8Array(w * h), w, h, minX, minY, cellMm };
  const perMm = toClip([{ x: 1, y: 0 }])[0].x;
  const shaped = rooms.map((r) => {
    const outer = signedArea(r.poly) >= 0 ? r.poly : [...r.poly].reverse();
    const holes = (r.holes ?? []).map((q) => (signedArea(q) <= 0 ? q : [...q].reverse()));
    return [outer, ...holes];
  });
  shaped.forEach((rings, i) => fill(map, inflatePaths(rings.map(toClip), growMm * perMm, JoinType.Miter, EndType.Polygon).map(fromClip), Math.min(255, i + 1)));
  shaped.forEach((rings, i) => fill(map, rings, Math.min(255, i + 1)));
  // floors outside the house (a balcony) are outside, however close to a room's grown edge
  for (const r of outdoor) fill(map, [r.poly, ...(r.holes ?? [])], 0);
  return map;
}

/*
 * The floors' share of the downlights, made cheap (iPad 10, 2026-12-10: a 69 m² room's 42 lights, each
 * worked out at every pixel, took 70 of a frame's 92 ms; the frame was 11 fps, whatever the zoom). Two
 * parts, each the same light as before, worked out once per plan instead of once per pixel per light:
 *   - the light falling on a floor is the same from wherever it is seen: added up over the room's lights
 *     on a grid (floorLight), read back blended between grid points;
 *   - the lights a polished floor mirrors are the ones round where the eye's ray, bounced off the floor,
 *     meets the ceiling: each grid cell lists the lights near it (any room's; the shader keeps its own
 *     room's), and the highlight is worked out for those alone, fading out with distance from that point.
 */

/** A grid cell of the floor light and the light lists (mm). */
export const FLOOR_CELL_MM = 200;
/** A floor highlight counts in full from lights this near where the floor mirrors the ceiling (mm)... */
export const SHINE_NEAR_MM = 1200;
/** ...and none past this. */
export const SHINE_FAR_MM = 2000;
/** The most lights a cell lists (nearest first). */
export const SHINE_MAX = 16;

export interface RoomLight extends Downlight {
  /** The room it lights (place in the list + 1, as in the room map). */
  room: number;
}

export interface LightGrid {
  w: number;
  h: number;
  /** The grid's corner and cell, plan mm (a cell's value is the one at its middle). */
  minX: number;
  minY: number;
  cellMm: number;
  /** Per cell: the light on a floor facing up there, its room's lights added up (per unit of the shader's gain). */
  floor: Float32Array;
  /** Per cell, SHINE_MAX numbers: the place in `lights` of each light within SHINE_FAR_MM of any point of the cell, nearest first; -1 after the last. */
  lists: Float32Array;
}

/**
 * The floor light and the light lists over the room map's extent. `heightM`: from the floor's face up to
 * the lights. At most `maxSide` cells a side, none finer than FLOOR_CELL_MM.
 */
export function lightGrid(map: RoomMap, lights: RoomLight[], heightM: number, maxSide = 256): LightGrid {
  const spanX = map.w * map.cellMm, spanY = map.h * map.cellMm;
  const cellMm = Math.max(FLOOR_CELL_MM, Math.max(spanX, spanY) / maxSide);
  const w = Math.max(1, Math.ceil(spanX / cellMm)), h = Math.max(1, Math.ceil(spanY / cellMm));
  const floor = new Float32Array(w * h);
  const lists = new Float32Array(w * h * SHINE_MAX).fill(-1);
  const byRoom = new Map<number, RoomLight[]>();
  for (const l of lights) (byRoom.get(l.room) ?? byRoom.set(l.room, []).get(l.room)!).push(l);
  const mid = (i: number, j: number) => ({ x: map.minX + (i + 0.5) * cellMm, y: map.minY + (j + 0.5) * cellMm });
  // the floor light: in a room, all its lights (as the shader added them up, each pixel)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const c = mid(i, j);
      const own = byRoom.get(roomAt(map, c));
      if (!own) continue;
      let sum = 0;
      for (const l of own) sum += l.strength * floorLight(c, l, heightM);
      floor[j * w + i] = sum;
    }
  // the lists: each light into the cells within reach of it, kept nearest first, SHINE_MAX at most
  const reach = SHINE_FAR_MM + (cellMm * Math.SQRT2) / 2;
  const dist = new Float32Array(w * h * SHINE_MAX).fill(Infinity);
  lights.forEach((l, k) => {
    const i0 = Math.max(0, Math.floor((l.x - reach - map.minX) / cellMm)), i1 = Math.min(w - 1, Math.floor((l.x + reach - map.minX) / cellMm));
    const j0 = Math.max(0, Math.floor((l.y - reach - map.minY) / cellMm)), j1 = Math.min(h - 1, Math.floor((l.y + reach - map.minY) / cellMm));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const c = mid(i, j);
        const d = Math.hypot(l.x - c.x, l.y - c.y);
        if (d > reach) continue;
        const base = (j * w + i) * SHINE_MAX;
        if (d >= dist[base + SHINE_MAX - 1]) continue;
        let n = SHINE_MAX - 1;
        while (n > 0 && dist[base + n - 1] > d) {
          dist[base + n] = dist[base + n - 1];
          lists[base + n] = lists[base + n - 1];
          n--;
        }
        dist[base + n] = d;
        lists[base + n] = k;
      }
  });
  return { w, h, minX: map.minX, minY: map.minY, cellMm, floor, lists };
}

/** How much of a light's highlight counts, `dMm` from where the floor mirrors the ceiling (the shader's smoothstep). */
export function shineWeight(dMm: number): number {
  const t = Math.min(1, Math.max(0, (dMm - SHINE_NEAR_MM) / (SHINE_FAR_MM - SHINE_NEAR_MM)));
  return 1 - t * t * (3 - 2 * t);
}

/** The room (place in the list + 1, 0 = none) at a plan point. */
export function roomAt(map: RoomMap, q: Pt): number {
  const i = Math.floor((q.x - map.minX) / map.cellMm), j = Math.floor((q.y - map.minY) / map.cellMm);
  return i < 0 || j < 0 || i >= map.w || j >= map.h ? 0 : map.data[j * map.w + i];
}
