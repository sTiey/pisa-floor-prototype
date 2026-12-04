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
}

export interface Layout {
  pieces: Piece[];
  origin: Pt;
  /** Row shifts (mm) of row-based patterns, bottom row first. */
  rowShifts: number[];
}
