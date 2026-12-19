import type { FloorState } from '../engine/labor';
import type { Obstacle, Polygon } from '../engine/types';
import type { PlacedBalcony } from '../rail/design';
import type { Finish } from '../project/model';
import { T } from '../text';

/*
 * A plan is one floor of a home: rooms drawn as their inner floor outlines (mm, counter-clockwise,
 * right angles only), walls between them, and the openings (doors, open gaps) that join them.
 * Which rooms touch is worked out from the outlines (see adjacency.ts), never stored.
 */

/** balcony and hall are no longer offered (Tai 2026-12-09) but stay for plans saved with them. */
export type RoomPreset = 'living' | 'bed' | 'kitchen' | 'bath' | 'multi' | 'garage' | 'balcony' | 'hall';

/**
 * A tiled wall (spec 2026-12-19): the wall on outline edge `edge`, from `fromMm` up the wall to `toMm` (null: the
 * ceiling). An edge split in two has one for each half, the same. `band`: picked as a ready-made height, brought to
 * whole rows of whatever tile is on it (plan/walls.ts).
 */
export interface WallTile {
  edge: number;
  fromMm: number;
  toMm: number | null;
  band?: 'half' | 'counter';
  finish: Finish;
}

export interface PlanRoom {
  id: string;
  name: string;
  preset?: RoomPreset;
  /** Inner floor outline: counter-clockwise, every edge along x or y. */
  poly: Polygon;
  /** Gaps in the floor (a court, a shaft): clockwise, so the floor lies to the left of every edge as on `poly`. */
  holes?: Polygon[];
  obstacles: Obstacle[];
  /** null = no tile: "not tiled" with `noTile`, else not chosen yet (the tile step walks every room, Tai 2026-12-09). */
  finish: Finish | null;
  /** A balcony's Pisa rail: its floor follows the rail (plan/rails.ts). */
  rail?: PlacedBalcony;
  /** Its tiled walls; a wall with none is painted. */
  walls?: WallTile[];
  /** Chosen on the tile step: this room is not tiled (with no `finish`). See plan/progress.ts. */
  noTile?: boolean;
  /** floor overrides the plan's floorState for this room. */
  site: { floor?: FloorState; wet: boolean };
  /** For floors at another level later; unused now. */
  level?: number;
}

/**
 * A door, an open gap or a window in edge `edgeA` of room A, `offsetMm` from that edge's start. roomB empty = to
 * the outside (a window always: Pisa's, `sashes` of WINDOW_SASH_MM side by side, in an outer wall).
 */
export interface Opening {
  id: string;
  kind: 'door' | 'open' | 'window';
  /** A window's sashes (1 or more). */
  sashes?: number;
  roomA: string;
  edgeA: number;
  offsetMm: number;
  widthMm: number;
  roomB?: string;
  /** The door's hinge at the far end of its gap instead of the start (turned round). */
  hingeEnd?: boolean;
}

export interface Plan {
  version: 2;
  rooms: PlanRoom[];
  openings: Opening[];
  wallMm: { inner: number; outer: number };
  /** The existing floor, asked once for the whole unit. */
  floorState: FloorState;
  /** The rooms' height, one for the whole plan (a wall between two rooms is one wall). Unset: CEILING_MM. */
  ceilingMm?: number;
}

export const WALL_MM = { inner: 100, outer: 200 } as const;
export const SNAP_MM = 10;
/** No part of a room may be narrower than this. */
export const MIN_WIDTH_MM = 300;
/** No room may run further than this either way (Tai 2026-12-08: held at the screen's edge, a room ran to 1.4 km and laying its tiles froze the page). */
export const MAX_SPAN_MM = 100_000;
/**
 * A door to the outside is Pisa's single door (Tai 2026-12-11: a grille door, outside only; a gap-filled
 * grille is no door between rooms): its leaf and frame are made one size, 982 mm wide (and 2061 high).
 */
export const PISA_DOOR_MM = 982;
/**
 * Pisa's window (Tai 2026-12-11): a grille fixed on the outer face of the wall, sashes 800 mm apart (each frame
 * 798). The hole in the wall is smaller than the grille ("the hole need not be this big"): in from its sides by
 * WINDOW_INSET_MM, from its lower to its upper inner bar (935 high), its sill 900 mm up the wall.
 */
export const WINDOW_SASH_MM = 800;
export const WINDOW_INSET_MM = 80;
export const WINDOW_H_MM = 935;
export const WINDOW_SILL_MM = 900;
/**
 * Pisa's door and window are put away for now (Tai 2026-12-19: the stair and the balcony first): a door is a plain
 * doorway, windows are neither offered nor kept in a saved plan. On again: this alone.
 */
export const DOOR_WINDOW_MODELS: boolean = false;
/** A room's height until the customer gives theirs, and the least and most it may be. */
export const CEILING_MM = 2600;
export const CEILING_RANGE_MM = { min: 2200, max: 4000 } as const;
export const ceilingOf = (p: Pick<Plan, 'ceilingMm'>) => p.ceilingMm ?? CEILING_MM;
/** How high a doorway in the house is, and Pisa's door (its frame and all): what 3D draws and a tiled wall leaves out. */
export const DOOR_H_MM = 2000;
export const PISA_DOOR_H_MM = 2061;
export const BOX_MM = { w: 4000, d: 3000 } as const;
export const WET_PRESETS: RoomPreset[] = ['bath', 'balcony'];

export const newId = () => Math.random().toString(36).slice(2, 10);

export const defaultFinish = (): Finish => ({ productId: 'b-walnut-20120', pattern: 'offset-third', dir: 'along', start: 'auto', jointMm: 2, groutId: 'brown', sparePercent: 5 });

export const box = (x: number, y: number, w: number, d: number): Polygon => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + d },
  { x, y: y + d },
];

export function newRoom(n: number, poly: Polygon, finish: Finish | null = defaultFinish()): PlanRoom {
  return { id: newId(), name: T.roomN(n), poly, obstacles: [], finish, site: { wet: false } };
}

export function newPlan(): Plan {
  // a new plan's room has no tile yet: the customer picks one in the tile shop (Tai 2026-12-08); the old
  // floor is "not sure" (set on sand and cement) until told: the safe price, not the cheapest (Tai 2026-12-09)
  return { version: 2, rooms: [newRoom(1, box(0, 0, BOX_MM.w, BOX_MM.d), null)], openings: [], wallMm: { ...WALL_MM }, floorState: 'uneven' };
}
