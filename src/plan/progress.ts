import { bbox } from '../engine/geometry';
import type { PatternId } from '../engine/types';
import type { Finish } from '../project/model';
import { sameFinish } from './floors';
import type { Plan, PlanRoom } from './types';

/*
 * The tile step walks every room before the price (Tai 2026-12-09): each room ends tiled or "not
 * tiled" (`noTile`); one with neither is still open. Before, a room with no tile meant "not tiled"
 * only, so a room never looked at could not be told from one left bare on purpose. A tiled room is
 * done once its laying pattern is set as well, not its tile alone (Tai 2026-12-09): until then it is
 * "unset" (`Finish.patternSet`). A saved room from before cannot tell a pattern set from the one that
 * came with its tile, so it is unset too.
 */

export type RoomStatus = 'tiled' | 'unset' | 'bare' | 'open';

export const roomStatus = (r: PlanRoom): RoomStatus => (r.finish ? (r.finish.patternSet ? 'tiled' : 'unset') : r.noTile ? 'bare' : 'open');

/** Rooms with no tile yet. */
export const openRooms = (plan: Plan): PlanRoom[] => plan.rooms.filter((r) => roomStatus(r) === 'open');

/** Rooms with a tile whose pattern is not set yet. */
export const unsetRooms = (plan: Plan): PlanRoom[] => plan.rooms.filter((r) => roomStatus(r) === 'unset');

/** Whether a room still has something to choose on the tile step (its tile, or its pattern). */
export const isLeft = (r: PlanRoom): boolean => roomStatus(r) === 'open' || roomStatus(r) === 'unset';

/** Rooms with something still to choose. */
export const leftRooms = (plan: Plan): PlanRoom[] => plan.rooms.filter(isLeft);

/** The walls of one room with one tile laid one way: one pattern to choose for them (spec 2026-12-19 §8). */
export interface WallSet {
  roomId: string;
  edges: number[];
  /** Its pattern was chosen, not just the one that came with the tile. */
  set: boolean;
}

/** Every set of tiled walls, room by room. Painted walls are no set: they ask for nothing. */
export function wallSets(plan: Plan): WallSet[] {
  return plan.rooms.flatMap((r) => {
    const sets: (WallSet & { look: Finish })[] = [];
    for (const w of r.walls ?? []) {
      const s = sets.find((x) => sameFinish(x.look, w.finish));
      if (s) {
        s.edges.push(w.edge);
        s.set &&= !!w.finish.patternSet;
      } else sets.push({ roomId: r.id, edges: [w.edge], set: !!w.finish.patternSet, look: w.finish });
    }
    return sets.map(({ look: _look, ...s }) => s);
  });
}

export const unsetWalls = (plan: Plan): WallSet[] => wallSets(plan).filter((s) => !s.set);

/**
 * The tile step is done (Tai 2026-12-10: the pattern is a step of its own after it): every room has its tile
 * or is not tiled. All of them bare is done too: the walls may still be tiled (Tai 2026-12-19).
 */
export const tilesDone = (plan: Plan): boolean => openRooms(plan).length === 0;

/** Something in the plan is tiled, a floor or a wall: there is a price to show. */
export const anyTiled = (plan: Plan): boolean => plan.rooms.some((r) => !!r.finish || !!r.walls?.length || !!r.trims?.length);

/** The price may be shown: no room and no tiled wall left to choose for, and something tiled (all bare and painted: nothing to price). */
export const canPrice = (plan: Plan): boolean => leftRooms(plan).length === 0 && unsetWalls(plan).length === 0 && anyTiled(plan);

/**
 * Whether the pattern counts as set once a tile is chosen: the tile allows one pattern only (nothing to
 * choose), or the room's pattern was set and the new tile keeps it (a tile that cannot be laid that way
 * changes the pattern, which is then the room's to set again).
 */
export const patternKept = (was: Finish | null, allowed: PatternId[], pattern: PatternId): boolean =>
  allowed.length === 1 || (!!was?.patternSet && was.pattern === pattern);

const centre = (r: PlanRoom) => {
  const b = bbox(r.poly);
  return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
};

/** The room `left` holds nearest this one (its box's centre), this one aside; this one if it is the only one; none: null. */
export function nextRoomBy(plan: Plan, fromId: string, left: (r: PlanRoom) => boolean): string | null {
  const open = plan.rooms.filter(left);
  const from = plan.rooms.find((r) => r.id === fromId);
  const others = open.filter((r) => r.id !== fromId);
  if (!others.length) return open.length ? open[0].id : null;
  if (!from) return others[0].id;
  const c = centre(from);
  const d = (r: PlanRoom) => Math.hypot(centre(r).x - c.x, centre(r).y - c.y);
  return others.reduce((a, b) => (d(b) < d(a) ? b : a)).id;
}

/** The room left to choose for nearest this one (its box's centre), this one aside; this one if it is the only one left; none: null. */
export const nextLeftRoom = (plan: Plan, fromId: string) => nextRoomBy(plan, fromId, isLeft);
/** The tile step: the room with no tile yet nearest this one. */
export const nextOpenRoom = (plan: Plan, fromId: string) => nextRoomBy(plan, fromId, (r) => roomStatus(r) === 'open');
/** The pattern step: the room whose pattern is not set yet nearest this one. */
export const nextUnsetRoom = (plan: Plan, fromId: string) => nextRoomBy(plan, fromId, (r) => roomStatus(r) === 'unset');
