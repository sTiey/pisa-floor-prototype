import type { FloorState } from '../engine/labor';
import { buildRegion, templateParts, unionParts, type Part, type Template, type TemplateDims } from '../engine/region';
import type { Door, FloorRegion, Obstacle, PatternId, Polygon, StartMode } from '../engine/types';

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
  | { mode: 'walls'; corners: Polygon }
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
export function roomOutline(room: Room): Polygon | { error: string } {
  if (room.shape.mode === 'walls') return room.shape.corners;
  if (room.shape.mode === 'area') return { error: 'area-only' };
  const u = unionParts([...templateParts(room.shape.template, room.shape.dims), ...room.shape.extra.map(partOf)]);
  return 'error' in u ? { error: u.error } : u.outer;
}

export function roomRegion(room: Room): { region: FloorRegion } | { areaM2: number; perimeterM: number } | { error: string } {
  if (room.shape.mode === 'area') return { areaM2: room.shape.areaM2, perimeterM: room.shape.perimeterM ?? 4 * Math.sqrt(room.shape.areaM2) };
  const outer = roomOutline(room);
  if ('error' in outer) return outer;
  return { region: buildRegion(outer, room.obstacles, room.doors) };
}

/** Detail mode works on corners; the parts are dropped (one way, the screen warns first). */
export function enterDetail(room: Room): Room {
  const outer = roomOutline(room);
  if ('error' in outer) return room;
  return { ...room, shape: { mode: 'walls', corners: outer } };
}
