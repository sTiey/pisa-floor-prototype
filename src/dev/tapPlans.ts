import { defaultStair, stairPlan } from '../engine/stair';
import { cleanOpenings } from '../plan/adjacency';
import { presetRoom } from '../plan/names';
import { placeBalcony, placeStair } from '../plan/rails';
import { balconyOfShape, stairOfShape } from '../rail/design';
import { box, defaultFinish, newPlan, type Opening, type Plan, type PlanRoom, type RoomPreset } from '../plan/types';

/**
 * The plans the tap audit runs on (dev only), the same every time: fixed ids, sizes inside the walls
 * (100 mm between rooms). `tiles`: every room laid with a tile and its pattern picked (the price step opens);
 * 'unset': a tile in every room, its pattern not picked yet.
 */
export type TapPlanName = 'one' | 'condo' | 'bath' | 'hall' | 'things' | 'rails';

const room = (id: string, x: number, y: number, w: number, d: number): PlanRoom => ({ ...newPlan().rooms[0], id, poly: box(x, y, w, d) });

function named(plan: Plan, presets: [string, RoomPreset][]): Plan {
  return presets.reduce((p, [id, preset]) => presetRoom(p, id, preset), plan);
}

export function tapPlan(name: TapPlanName, tiles: boolean | 'unset' = false): Plan {
  const base = newPlan();
  let plan: Plan;
  if (name === 'one') plan = { ...base, rooms: [room('r1', 0, 0, 4000, 3000)] };
  else if (name === 'bath') plan = named({ ...base, rooms: [room('r1', 0, 0, 1200, 1500)] }, [['r1', 'bath']]);
  else if (name === 'hall') plan = { ...base, rooms: [room('r1', 0, 0, 1000, 6000)] };
  else if (name === 'things') {
    // a room with one of each: a column, a built-in cabinet, a stair and a hole (a shaft)
    const st = defaultStair(), sp = stairPlan(st);
    const r = room('r1', 0, 0, 6000, 4500);
    const obstacles = [
      { id: 'c1', kind: 'column' as const, x: 500, y: 500, w: 300, d: 300, tiledUnder: false },
      { id: 'k1', kind: 'cabinet' as const, x: 300, y: 3800, w: 1800, d: 600, tiledUnder: false },
      { id: 's1', kind: 'stair' as const, x: 6000 - 100 - sp.w, y: 100, w: sp.w, d: sp.d, tiledUnder: false, stair: st },
    ];
    plan = { ...base, rooms: [{ ...r, obstacles, holes: [box(1800, 1500, 900, 900).reverse()] }] };
  }
  else if (name === 'rails') {
    // a room with a Pisa stair in its corner and a balcony with a Pisa rail off its front wall
    const bare = { ...base, rooms: [room('r1', 0, 0, 6000, 5000)] };
    const st = placeStair(bare, 'r1', { x: 1200, y: 4200 }, stairOfShape('L_STAIR'))!;
    const bal = placeBalcony(st.plan, 'r1', 0, 4000, balconyOfShape('U_SHAPE'))!;
    const fix = (s: string) => s.replaceAll(st.id, 's1').replaceAll(bal.id, 'r2');
    plan = JSON.parse(fix(JSON.stringify(bal.plan))) as Plan;
  }
  else {
    // living room, bedroom to its right, kitchen and bathroom below it
    const rooms = [room('r1', 0, 0, 4000, 3500), room('r2', 4100, 0, 3000, 3500), room('r3', 0, -2100, 2400, 2000), room('r4', 2500, -2100, 1500, 2000)];
    const openings: Opening[] = [
      { id: 'o1', kind: 'door', roomA: 'r1', edgeA: 1, offsetMm: 1000, widthMm: 800, roomB: 'r2' },
      { id: 'o2', kind: 'open', roomA: 'r1', edgeA: 0, offsetMm: 700, widthMm: 900, roomB: 'r3' },
      { id: 'o3', kind: 'door', roomA: 'r1', edgeA: 0, offsetMm: 2850, widthMm: 800, roomB: 'r4' },
    ];
    plan = named(cleanOpenings({ ...base, rooms, openings }), [
      ['r1', 'living'],
      ['r2', 'bed'],
      ['r3', 'kitchen'],
      ['r4', 'bath'],
    ]);
  }
  return tiles ? { ...plan, rooms: plan.rooms.map((r) => ({ ...r, finish: { ...defaultFinish(), patternSet: tiles === true } })) } : plan;
}
