import { T } from '../text';
import { WET_PRESETS, type Plan, type PlanRoom, type RoomPreset } from './types';

/*
 * Room names, one rule (Tai 2026-12-09, after "ห้องนั่งเล่น 1 became a kitchen and 2 stayed 2"): a kind
 * with one room has no number; with more they are numbered 1, 2, 3 with no gaps, the one named first the
 * lowest. Rooms not yet named (ห้อง 1, ห้อง 2…) are numbered the same way, a lone one too (Tai: way 2, one
 * rule for all). Kept so on every naming, every room added or removed and every load; any room may then
 * pick another number of its group (the room that had it takes its old one).
 */

/** A kind, or 'room' for the rooms not yet named. */
type Group = RoomPreset | 'room';
const KINDS = Object.keys(T.presets) as RoomPreset[];
const GROUPS: Group[] = [...KINDS, 'room'];

const label = (g: Group) => (g === 'room' ? T.room : T.presets[g]);
/** Number n's name in a group; 0 = the plain name (a kind with one room). */
const nameOf = (g: Group, n: number) => (g === 'room' ? T.roomN(n) : n === 0 ? T.presets[g] : `${T.presets[g]} ${n}`);

/** The number in a name of this group: 0 for a kind's plain name, null for a name not of its making. */
function numOf(name: string, g: Group): number | null {
  if (g !== 'room' && name === T.presets[g]) return 0;
  const base = label(g);
  return name.startsWith(`${base} `) && /^\d+$/.test(name.slice(base.length + 1)) ? Number(name.slice(base.length + 1)) : null;
}

/** A room's group: its preset; for one saved without, a name of a kind's making; else not yet named. */
const groupOf = (r: PlanRoom): Group | undefined => r.preset ?? GROUPS.find((g) => numOf(r.name, g) !== null);

/**
 * Every group's rooms named by the rule. `last` (a room just given its kind, or just added) is numbered
 * after the others. The same plan back when every name is already right.
 */
export function tidyNames(plan: Plan, last?: string): Plan {
  const names = new Map<string, string>();
  for (const g of GROUPS) {
    const of = plan.rooms.filter((r) => groupOf(r) === g);
    const order = (r: PlanRoom) => (r.id === last ? Infinity : (numOf(r.name, g) ?? 0));
    // a stable sort: two of the same number (two plain ones saved before numbering) keep their plan order
    of.sort((a, b) => order(a) - order(b)).forEach((r, i) => names.set(r.id, nameOf(g, g !== 'room' && of.length === 1 ? 0 : i + 1)));
  }
  if (plan.rooms.every((r) => (names.get(r.id) ?? r.name) === r.name)) return plan;
  return { ...plan, rooms: plan.rooms.map((r) => ({ ...r, name: names.get(r.id) ?? r.name })) };
}

/** The numbers a room may pick in its group (two or more of it), or null. */
export function roomNumbers(plan: Plan, roomId: string): { label: string; count: number; current: number } | null {
  const room = plan.rooms.find((r) => r.id === roomId);
  const g = room && groupOf(room);
  if (!room || !g) return null;
  const count = plan.rooms.filter((r) => groupOf(r) === g).length;
  const current = numOf(room.name, g);
  return count > 1 && current ? { label: label(g), count, current } : null;
}

/** A room takes number n of its group (Tai 2026-12-09: the big bedroom as 1); the room that had it takes the room's old one. */
export function renumberRoom(plan: Plan, roomId: string, n: number): Plan {
  const room = plan.rooms.find((r) => r.id === roomId);
  const at = roomNumbers(plan, roomId);
  const g = room && groupOf(room);
  if (!at || !g || at.current === n || n < 1 || n > at.count) return plan;
  const from = nameOf(g, at.current);
  const to = nameOf(g, n);
  return { ...plan, rooms: plan.rooms.map((r) => (r.id === roomId ? { ...r, name: to } : r.name === to ? { ...r, name: from } : r)) };
}

/** A room given a ready-made name; a bathroom turns the wet-room lines on by itself. The name it has: nothing changes. */
export function presetRoom(plan: Plan, roomId: string, preset: RoomPreset): Plan {
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room || room.preset === preset) return plan;
  const wet = WET_PRESETS.includes(preset);
  const next = { ...plan, rooms: plan.rooms.map((r) => (r.id === roomId ? { ...r, preset, site: { ...r.site, wet } } : r)) };
  return tidyNames(next, roomId);
}
