import { bbox } from '../engine/geometry';
import type { Plan, PlanRoom } from './types';

/*
 * The tile step walks every room before the price (Tai 2026-12-09): each room ends tiled or "not
 * tiled" (`noTile`); one with neither is still open. Before, a room with no tile meant "not tiled"
 * only, so a room never looked at could not be told from one left bare on purpose.
 */

export type RoomStatus = 'tiled' | 'bare' | 'open';

export const roomStatus = (r: PlanRoom): RoomStatus => (r.finish ? 'tiled' : r.noTile ? 'bare' : 'open');

export const openRooms = (plan: Plan): PlanRoom[] => plan.rooms.filter((r) => roomStatus(r) === 'open');

/** The price may be shown: no room open, and one room tiled at least (all bare: nothing to price). */
export const canPrice = (plan: Plan): boolean => openRooms(plan).length === 0 && plan.rooms.some((r) => roomStatus(r) === 'tiled');

const centre = (r: PlanRoom) => {
  const b = bbox(r.poly);
  return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
};

/** The open room nearest this one (its box's centre), this one aside; this one if it is the only one open; none: null. */
export function nextOpenRoom(plan: Plan, fromId: string): string | null {
  const open = openRooms(plan);
  const from = plan.rooms.find((r) => r.id === fromId);
  const others = open.filter((r) => r.id !== fromId);
  if (!others.length) return open.length ? open[0].id : null;
  if (!from) return others[0].id;
  const c = centre(from);
  const d = (r: PlanRoom) => Math.hypot(centre(r).x - c.x, centre(r).y - c.y);
  return others.reduce((a, b) => (d(b) < d(a) ? b : a)).id;
}
