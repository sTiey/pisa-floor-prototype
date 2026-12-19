import { sameFinish } from './floors';
import { edgeGeom, type EdgeGeom } from './poly';
import type { Plan, PlanRoom, WallTile } from './types';

/*
 * Putting tiles on a room's walls, and keeping each on its wall when the room changes shape (spec 2026-12-19 §5).
 * A wall's tile is kept by its outline edge's number; edits renumber the edges, so after each the tiles are
 * matched to the new edges by which way an edge faces and where it lies.
 */

/** Tiles walls (the edges given) of a room, or paints them again (null). */
export function setWalls(plan: Plan, roomId: string, edges: number[], tile: Omit<WallTile, 'edge'> | null): Plan {
  return {
    ...plan,
    rooms: plan.rooms.map((r) => {
      if (r.id !== roomId) return r;
      const walls = (r.walls ?? []).filter((w) => !edges.includes(w.edge)).concat(tile ? edges.map((edge) => ({ ...tile, edge })) : []);
      return withWalls(r, walls);
    }),
  };
}

/** A room with these tiled walls (none: no `walls` at all, as a room never tiled). */
export function withWalls(r: PlanRoom, walls: WallTile[] | undefined): PlanRoom {
  const { walls: _was, ...rest } = r;
  return walls?.length ? { ...rest, walls: [...walls].sort((a, b) => a.edge - b.edge) } : rest;
}

const faces = (e: EdgeGeom) => `${e.axis}${Math.sign(e.axis === 'x' ? e.normal.y : e.normal.x)}`;

type Look = Omit<WallTile, 'edge'>;
const same = (a: Look | undefined, b: Look | undefined) => !!a && !!b && a.fromMm === b.fromMm && a.toMm === b.toMm && a.band === b.band && sameFinish(a.finish, b.finish);

/**
 * The tiled walls of `from` on the edges of `to` (the same room, reshaped). Edges that face the same ways in
 * turn: the same numbers. Else each edge takes the tile of the old edge that faced its way beside it, the
 * nearest line first; one with no such edge (a short wall an edit made) takes its neighbours' if they agree.
 */
export function matchWalls(from: PlanRoom, to: Pick<PlanRoom, 'poly'>): WallTile[] | undefined {
  if (!from.walls?.length) return undefined;
  const was = from.poly.map((_, i) => edgeGeom(from.poly, i)), now = to.poly.map((_, i) => edgeGeom(to.poly, i));
  if (was.length === now.length && was.every((e, i) => faces(e) === faces(now[i]))) return from.walls;
  const tileOf = (i: number) => from.walls!.find((w) => w.edge === i);
  const got = now.map((f): { look?: Look; fresh: boolean } => {
    let best: { i: number; miss: number } | null = null;
    was.forEach((e, i) => {
      if (faces(e) !== faces(f) || Math.min(e.hi, f.hi) - Math.max(e.lo, f.lo) < 1) return;
      const miss = Math.abs(e.pos - f.pos);
      if (!best || miss < best.miss) best = { i, miss };
    });
    return best ? { look: tileOf((best as { i: number }).i), fresh: false } : { fresh: true };
  });
  const n = got.length;
  const out = got.flatMap((g, i): WallTile[] => {
    const a = got[(i + n - 1) % n].look, b = got[(i + 1) % n].look;
    const look = g.fresh ? (same(a, b) ? a : undefined) : g.look;
    return look ? [{ ...look, edge: i }] : [];
  });
  return out.length ? out : undefined;
}

/** The rooms of an edit, each tiled wall on its wall again. */
export function carryWalls(before: Plan, rooms: PlanRoom[]): PlanRoom[] {
  return rooms.map((r) => {
    const was = before.rooms.find((x) => x.id === r.id);
    return !was?.walls?.length || was.poly === r.poly ? r : withWalls(r, matchWalls(was, r));
  });
}
