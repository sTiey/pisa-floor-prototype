import type { Finish } from '../project/model';
import type { PlacedStair } from '../rail/design';
import type { StairSpec } from './stair';

/** All lengths are millimetres. Plan coordinates: x to the right, y into the room. */
export interface Pt {
  x: number;
  y: number;
}
export type Polygon = Pt[];

export type PatternId =
  | 'straight'
  | 'offset-half'
  | 'offset-third'
  | 'offset-random'
  | 'herringbone'
  | 'basketweave';

/** Where the joint grid is anchored: a room corner, the room centre, or searched to avoid slivers. */
export type StartMode = 'corner' | 'center' | 'auto';

/** Tile face size. length >= width; the tile's u axis runs along its length. */
export interface TileSize {
  lengthMm: number;
  widthMm: number;
}

export interface LayoutParams {
  tile: TileSize;
  jointMm: number;
  pattern: PatternId;
  /** Rotation of the whole pattern against the room's x axis. */
  angleDeg: number;
  start: StartMode;
  /** A joint corner to lay from (a wall's setting out, plan/walls.ts): given, `start` is not used. */
  origin?: Pt;
  seed?: number;
}

export interface Piece {
  /** Stable id of the pattern cell; seeds the face variation. */
  key: number;
  /** Centre and rotation of the whole tile in the room. */
  cx: number;
  cy: number;
  rotDeg: number;
  /** The part of the tile inside the room, in room coordinates. */
  poly: Polygon;
  /** The same polygon in tile coordinates (u along length, origin at tile centre). */
  local: Polygon;
  kind: 'full' | 'cut';
  areaMm2: number;
  /** Size of the piece along u and v (bounding box in tile coordinates). */
  needU: number;
  needV: number;
  /** The cut piece is a plain rectangle (cut by lines along the tile edges). */
  rectCut: boolean;
  /** Cut piece narrower than 50 mm: hard to cut and set. */
  sliver: boolean;
  /** Cut-outs inside this piece (a column standing on the tile). */
  holes?: Polygon[];
  /** Other separate bits of the same tile (an obstacle split it). */
  extra?: Polygon[];
}

export interface Layout {
  pieces: Piece[];
  origin: Pt;
  /** Row shifts (mm) of row-based patterns, bottom row first. */
  rowShifts: number[];
}

export type ObstacleKind = 'column' | 'column-round' | 'cabinet' | 'stair' | 'bathtub';

/** Something standing on the floor. x, y = lower-left corner (mm); a round column uses w as its diameter. */
export interface Obstacle {
  id: string;
  kind: ObstacleKind;
  x: number;
  y: number;
  w: number;
  d: number;
  /** Tiles go under it (a movable cabinet); otherwise its footprint is cut out of the floor. */
  tiledUnder: boolean;
  /** A stair worked out by stair.ts (stair_project's rules): its footprint, not the box, is cut out; w, d are its box. */
  stair?: StairSpec;
  /** A stair with a Pisa rail (rail/design.ts): its steps follow the rail. */
  rail?: PlacedStair;
  /** A stair's own tile on its treads and landings (plan/stairs.ts); undefined: its room's; null: not tiled. */
  finish?: Finish | null;
}

/** A door in a wall of the room's outline: wall index, distance from the wall's start, width. */
export interface Door {
  id: string;
  edge: number;
  offsetMm: number;
  widthMm: number;
  /** The next room has a different floor: a transition strip is needed. */
  otherFloor: boolean;
}

/** The floor to tile: outline (with door tongues), cut-outs, and the lengths pricing needs. */
export interface FloorRegion {
  outer: Polygon;
  holes: Polygon[];
  /** Floor pieces cut off from the main one by an obstacle (rare). */
  islands: Polygon[];
  /** Gaps the room's parts close all round (a notch closed by an added part): walled, not floor. Clockwise. */
  voids?: Polygon[];
  areaMm2: number;
  /** Length of the room's walls (before door tongues). */
  perimeterMm: number;
  skirtingMm: number;
  transitions: number;
  /** Total width of doors to a different floor (transition strip length). */
  transitionMm: number;
}
