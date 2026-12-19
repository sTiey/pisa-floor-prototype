import type { Plan } from './types';
import { matchTrims, matchWalls } from './wallEdit';

/*
 * What a room is dressed in, as against its shape. Undo (on the plan step only) takes back shape edits:
 * rooms, edges, doors, the things in a room, names. The choices made on the later steps (the tile and
 * how it is laid, "not tiled", the old floor, a wet room) are not undo steps, and an undo leaves them as they are
 * now: with one list, an undo on the plan step first took back the tiles tried on the tile step (Tai 2026-12-08).
 */

/** The plan with every later-step choice blanked: two plans the same here differ only in looks. */
function shape(p: Plan): unknown {
  return { ...p, floorState: null, rooms: p.rooms.map((r) => ({ ...r, finish: null, noTile: undefined, site: null, walls: undefined, trims: undefined })) };
}

/** Whether `next` changes only later-step choices of `prev`. */
export function onlyLook(prev: Plan, next: Plan): boolean {
  return JSON.stringify(shape(prev)) === JSON.stringify(shape(next));
}

/**
 * `target` (a state undone or redone to) dressed as `now` is: each room still there keeps its current
 * tile and site, the plan its current old floor. A room whose ready-made name is being undone takes
 * that state's wet setting too, since the name set it (a bathroom is wet).
 */
export function keepLook(target: Plan, now: Plan): Plan {
  return {
    ...target,
    floorState: now.floorState,
    rooms: target.rooms.map((r) => {
      const c = now.rooms.find((x) => x.id === r.id);
      if (!c) return r;
      // the walls' tiles as they are now, on the edges the room had then (wallEdit.ts)
      return { ...r, walls: matchWalls(c, r), trims: matchTrims(c, r), finish: c.finish, noTile: c.noTile, site: { ...c.site, wet: c.preset !== r.preset ? r.site.wet : c.site.wet } };
    }),
  };
}
