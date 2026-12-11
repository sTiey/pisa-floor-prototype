import { bbox } from '../engine/geometry';
import type { PatternId } from '../engine/types';
import type { Finish } from '../project/model';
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

/**
 * The tile step is done (Tai 2026-12-10: the pattern is a step of its own after it): every room has its tile
 * or is not tiled, and one room has a tile at least.
 */
export const tilesDone = (plan: Plan): boolean => openRooms(plan).length === 0 && plan.rooms.some((r) => !!r.finish);

/** The price may be shown: no room left to choose for, and one room tiled at least (all bare: nothing to price). */
export const canPrice = (plan: Plan): boolean => leftRooms(plan).length === 0 && plan.rooms.some((r) => roomStatus(r) === 'tiled');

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
