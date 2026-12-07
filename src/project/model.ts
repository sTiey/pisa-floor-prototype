import type { FloorState } from '../engine/labor';
import { rotate } from '../engine/geometry';
import { buildRegion, polygonFromWalls, templateParts, unionParts, wallsOf, type Part, type Template, type TemplateDims, type Wall } from '../engine/region';
import type { Door, FloorRegion, Obstacle, PatternId, Polygon, Pt, StartMode } from '../engine/types';

export type Dir = 'along' | 'across' | 'diagonal';

/**
 * A rectangle added onto one wall: along = the wall's axis, wallAt = the wall's x or y,
 * out = +1/-1 the side it sticks out on, offset = from the wall's start (wallMin) to the part.
 */
export interface AddedPart {
  along: 'x' | 'y';
  wallAt: number;
  out: 1 | -1;
  wallMin: number;
  wallLen: number;
  offset: number;
  len: number;
  depth: number;
}

export function partOf(a: AddedPart): Part {
  const start = a.wallMin + a.offset;
  const near = a.out > 0 ? a.wallAt : a.wallAt - a.depth;
  return a.along === 'x' ? { x: start, y: near, w: a.len, d: a.depth } : { x: near, y: start, w: a.depth, d: a.len };
}

/** How the room was entered: template + added parts, walls after detail mode, or an area only. */
export type RoomShape =
  | { mode: 'parts'; template: Template; dims: TemplateDims; extra: AddedPart[] }
  /** Measured walls kept as typed; drawn from origin heading startDeg. */
  | { mode: 'walls'; walls: Wall[]; origin: Pt; startDeg: number }
  | { mode: 'area'; areaM2: number; perimeterM?: number };

export interface Finish {
  productId: string;
  pattern: PatternId;
  dir: Dir;
  start: StartMode;
  jointMm: number;
  groutId: string;
  sparePercent: number;
}

export interface Room {
  id: string;
  name: string;
  shape: RoomShape;
  obstacles: Obstacle[];
  doors: Door[];
  site: { floor: FloorState; wet: boolean };
  finish: Finish;
}

/** A project holds many rooms; the screens show one at a time for now. */
export interface Project {
  id: string;
  name: string;
  rooms: Room[];
  activeRoom: number;
  updatedAt: string;
}

const id = () => Math.random().toString(36).slice(2, 10);

export const newRoomShape = (): RoomShape => ({ mode: 'parts', template: 'rect', dims: { w: 4200, d: 3400, a: 1600, b: 1200 }, extra: [] });

export function newProject(): Project {
  return {
    id: id(),
    name: 'โปรเจกต์ใหม่',
    activeRoom: 0,
    updatedAt: new Date().toISOString(),
    rooms: [
      {
        id: id(),
        name: 'ห้อง 1',
        shape: newRoomShape(),
        obstacles: [],
        doors: [],
        site: { floor: 'flat', wet: false },
        finish: { productId: 'b-walnut-20120', pattern: 'offset-third', dir: 'along', start: 'auto', jointMm: 2, groutId: 'brown', sparePercent: 5 },
      },
    ],
  };
}

/** The outline of a room before obstacles and doors, or why there is none. */
/** The walls laid out on the plan, and how far the walk misses its start. */
export function wallsPolygon(shape: { walls: Wall[]; origin: Pt; startDeg: number }): { poly: Polygon; gapMm: number } {
  const r = polygonFromWalls(shape.walls);
  const poly = r.poly.map((p) => {
    const q = rotate(p, shape.startDeg);
    return { x: q.x + shape.origin.x, y: q.y + shape.origin.y };
  });
  return { poly, gapMm: r.gapMm };
}

export function wallsGapMm(room: Room): number {
  return room.shape.mode === 'walls' ? wallsPolygon(room.shape).gapMm : 0;
}

export function roomOutline(room: Room): Polygon | { error: string } {
  if (room.shape.mode === 'walls') return wallsPolygon(room.shape).poly;
  if (room.shape.mode === 'area') return { error: 'area-only' };
  const u = unionParts([...templateParts(room.shape.template, room.shape.dims), ...room.shape.extra.map(partOf)]);
  return 'error' in u ? { error: u.error } : u.outer;
}

export function roomRegion(room: Room): { region: FloorRegion } | { areaM2: number; perimeterM: number } | { error: string } {
  if (room.shape.mode === 'area') return { areaM2: room.shape.areaM2, perimeterM: room.shape.perimeterM ?? 4 * Math.sqrt(room.shape.areaM2) };
  const outer = roomOutline(room);
  if ('error' in outer) return outer;
  return { region: buildRegion(outer, room.obstacles, room.doors, roomVoids(room)) };
}

/** Gaps the room's parts close all round (see unionParts). */
export function roomVoids(room: Room): Polygon[] {
  if (room.shape.mode !== 'parts') return [];
  const u = unionParts([...templateParts(room.shape.template, room.shape.dims), ...room.shape.extra.map(partOf)]);
  return 'error' in u ? [] : u.voids;
}

/** Detail mode works on corners; the parts are dropped (one way, the screen warns first). */
export function enterDetail(room: Room): Room {
  const outer = roomOutline(room);
  if ('error' in outer) return room;
  const startDeg = (Math.atan2(outer[1].y - outer[0].y, outer[1].x - outer[0].x) * 180) / Math.PI;
  return { ...room, shape: { mode: 'walls', walls: wallsOf(outer), origin: outer[0], startDeg } };
}

/** Switching away from walls (or from parts to an area) throws the measurements away: ask first. */
export function discardsWork(room: Room, to: RoomShape['mode']): boolean {
  if (to === room.shape.mode) return false;
  return room.shape.mode === 'walls' || (room.shape.mode === 'parts' && to !== 'parts');
}

/** New template sizes; each added part stays on the same wall of the template, wherever that wall moves. */
export function resizeTemplate(room: Room, dims: TemplateDims): Room {
  if (room.shape.mode !== 'parts') return room;
  const before = unionParts(templateParts(room.shape.template, room.shape.dims));
  const after = unionParts(templateParts(room.shape.template, dims));
  let extra = room.shape.extra;
  if (!('error' in before) && !('error' in after) && before.outer.length === after.outer.length) {
    const n = before.outer.length;
    extra = extra.map((e) => {
      for (let i = 0; i < n; i++) {
        const a = before.outer[i], b = before.outer[(i + 1) % n];
        const horizontal = Math.abs(a.y - b.y) < 0.5;
        if ((e.along === 'x') !== horizontal) continue;
        if (Math.abs((horizontal ? a.y : a.x) - e.wallAt) > 0.5) continue;
        const lo = horizontal ? Math.min(a.x, b.x) : Math.min(a.y, b.y);
        if (Math.abs(lo - e.wallMin) > 0.5) continue;
        const na = after.outer[i], nb = after.outer[(i + 1) % n];
        return {
          ...e,
          wallAt: horizontal ? na.y : na.x,
          wallMin: horizontal ? Math.min(na.x, nb.x) : Math.min(na.y, nb.y),
          wallLen: horizontal ? Math.abs(nb.x - na.x) : Math.abs(nb.y - na.y),
        };
      }
      return e;
    });
  }
  return { ...room, shape: { ...room.shape, dims, extra } };
}
