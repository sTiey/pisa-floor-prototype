import { loadProject } from '../project/storage';
import { fromV1 } from './migrate';
import { cleanOpenings } from './adjacency';
import { validPlacedBalcony, validPlacedStair } from '../rail/design';
import { tidyNames } from './names';
import { isSimpleOrthogonal, validRoomShape } from './poly';
import { CEILING_RANGE_MM, DOOR_WINDOW_MODELS, type Plan } from './types';

const KEY = 'pisa-floor:v2';
const FLOORS = ['flat', 'uneven', 'overlay', 'remove'];

const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
const str = (v: unknown) => typeof v === 'string';

/** A save from another build can have another shape: check before the screens touch it. */
function validPlan(p: Plan): boolean {
  if (p?.version !== 2 || !Array.isArray(p.rooms) || !p.rooms.length || !Array.isArray(p.openings)) return false;
  if (p.ceilingMm !== undefined && !(num(p.ceilingMm) && p.ceilingMm >= CEILING_RANGE_MM.min && p.ceilingMm <= CEILING_RANGE_MM.max)) return false;
  if (!num(p.wallMm?.inner) || !num(p.wallMm?.outer) || !FLOORS.includes(p.floorState)) return false;
  const roomsOk = p.rooms.every(
    (r) =>
      str(r?.id) && str(r.name) && Array.isArray(r.poly) && r.poly.every((q) => num(q?.x) && num(q?.y)) && isSimpleOrthogonal(r.poly) &&
      (r.holes === undefined || (Array.isArray(r.holes) && r.holes.every((h) => Array.isArray(h) && h.every((q) => num(q?.x) && num(q?.y))) && validRoomShape(r.poly, r.holes))) &&
      (r.walls === undefined || (Array.isArray(r.walls) && r.walls.every((w) => Number.isInteger(w?.edge) && w.edge >= 0 && w.edge < r.poly.length && num(w.fromMm) && (w.toMm === null || num(w.toMm)) && (w.band === undefined || w.band === 'half' || w.band === 'counter') && str(w.finish?.productId)))) &&
      Array.isArray(r.obstacles) && (r.finish === null || str(r.finish?.productId)) && (r.noTile === undefined || typeof r.noTile === 'boolean') && typeof r.site?.wet === 'boolean',
  );
  const ids = new Set(p.rooms.map((r) => r.id));
  const openingsOk = p.openings.every(
    (o) => str(o?.id) && (o.kind === 'door' || o.kind === 'open' || (o.kind === 'window' && Number.isInteger(o.sashes) && (o.sashes ?? 0) >= 1)) && ids.has(o.roomA) && num(o.edgeA) && num(o.offsetMm) && num(o.widthMm) && (o.roomB === undefined || ids.has(o.roomB)) && (o.hingeEnd === undefined || typeof o.hingeEnd === 'boolean'),
  );
  return roomsOk && openingsOk;
}

/**
 * The plan with every tile the shop does not sell taken off (spec 2026-12-12: one plan, one shop): such a
 * room waits for a tile again, a stair with its own such tile follows its room. Never a wrong tile in its place.
 */
export function keepTiles(p: Plan, keep: (productId: string) => boolean): Plan {
  return {
    ...p,
    rooms: p.rooms.map((r) => ({
      ...r,
      finish: r.finish && !keep(r.finish.productId) ? null : r.finish,
      ...(r.walls ? { walls: r.walls.filter((w) => keep(w.finish.productId)) } : {}),
      obstacles: r.obstacles.map((o) => {
        if (!o.finish || keep(o.finish.productId)) return o;
        const { finish: _gone, ...rest } = o;
        return rest;
      }),
    })),
  };
}

/** The saved plan; a save from the single-room build is turned into a plan the first time. `keep`: the tiles the shop sells. */
export function loadPlan(s: Pick<Storage, 'getItem'>, keep?: (productId: string) => boolean): Plan | null {
  const p = loadSaved(s);
  return p && keep ? keepTiles(p, keep) : p;
}

function loadSaved(s: Pick<Storage, 'getItem'>): Plan | null {
  try {
    const raw = s.getItem(KEY);
    if (!raw) {
      const v1 = loadProject(s);
      return v1 ? fromV1(v1) : null;
    }
    const p = JSON.parse(raw) as Plan;
    // a plan saved before rooms of a kind were numbered (two plain ห้องนอน) is numbered now
    // (openings brought up to today's rules: a door out of the house is Pisa's one size, 2026-12-11)
    // (and windows taken out while they are put away: DOOR_WINDOW_MODELS)
    const q = !validPlan(p) || DOOR_WINDOW_MODELS ? p : { ...p, openings: p.openings.filter((o) => o.kind !== 'window') };
    return validPlan(p) ? tidyNames(cleanOpenings(knownRails(q))) : null;
  } catch {
    return null;
  }
}

/** Rails this build cannot draw taken off: the balcony keeps its floor, the stair goes (its steps were the rail's). */
function knownRails(p: Plan): Plan {
  return {
    ...p,
    rooms: p.rooms.map((r) => {
      const obstacles = r.obstacles.filter((o) => !o.rail || validPlacedStair(o.rail));
      if (!r.rail || validPlacedBalcony(r.rail)) return obstacles.length === r.obstacles.length ? r : { ...r, obstacles };
      const { rail: _gone, ...rest } = r;
      return { ...rest, obstacles };
    }),
  };
}

export function savePlan(s: Pick<Storage, 'setItem'>, p: Plan): void {
  s.setItem(KEY, JSON.stringify(p));
}
