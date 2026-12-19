import { buildRegion } from '../engine/region';
import { stairOf } from '../engine/stair';
import type { FloorRegion, Layout, Obstacle, TileSize } from '../engine/types';
import { layoutRoom } from '../engine/layout';
import type { Finish } from '../project/model';
import type { Plan, PlanRoom } from './types';

/*
 * A stair's tiles (Tai 2026-12-09: "พื้นบันไดต้องเปลี่ยนลายที่ปูได้ด้วย"): its treads and landings, each laid
 * on its own (the tiles never run from one step onto the next), the tile running along the step and
 * centred on it, as stairs are tiled. The same layouts draw the tiles and count them for the quote.
 */

/** What a stair is laid with: its own tile; none of its own, its room's; null, not tiled. */
export function stairFinish(room: Pick<PlanRoom, 'finish'>, o: Pick<Obstacle, 'finish'>): Finish | null {
  return o.finish === undefined ? room.finish : o.finish;
}

/** A stair on the tile step: tiled, not tiled on purpose, or waiting for its room's tile. */
export function stairStatus(room: Pick<PlanRoom, 'finish' | 'noTile'>, o: Pick<Obstacle, 'finish'>): 'tiled' | 'bare' | 'open' {
  if (stairFinish(room, o)) return 'tiled';
  return o.finish === null || room.noTile ? 'bare' : 'open';
}

/** One tread or landing to tile: its floor (plan mm), its finished top and the concrete's under it (mm up), the tiles' direction. */
export interface StairStepFloor {
  region: FloorRegion;
  topMm: number;
  baseMm: number;
  angleDeg: number;
}

export interface StairFloor {
  obstacleId: string;
  roomId: string;
  finish: Finish;
  steps: StairStepFloor[];
}

/** Every tiled stair in the plan, step by step. */
export function stairFloors(plan: Plan): StairFloor[] {
  return plan.rooms.flatMap((room) =>
    room.obstacles.flatMap((o) => {
      const st = stairOf(o);
      const finish = st && stairFinish(room, o);
      if (!st || !finish) return [];
      const steps = st.steps.map((s) => {
        const x0 = o.x + s.x0, x1 = o.x + s.x1, y0 = o.y + s.y0, y1 = o.y + s.y1;
        // the tile's length along the step: across the way up
        const outline = s.poly?.map((q) => ({ x: o.x + q.x, y: o.y + q.y })) ?? [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
        return { region: buildRegion(outline, [], []), topMm: s.top, baseMm: s.top - st.boardMm, angleDeg: s.front.y !== 0 ? 0 : 90 };
      });
      return [{ obstacleId: o.id, roomId: room.id, finish, steps }];
    }),
  );
}

/** Each step laid: straight, centred (a symmetric step), the finish's joint. */
export function layStairSteps(sf: StairFloor, tile: TileSize): Layout[] {
  return sf.steps.map((s) => layoutRoom(s.region, { tile, jointMm: sf.finish.jointMm, pattern: 'straight', angleDeg: s.angleDeg, start: 'center', seed: 11 }));
}

/** The steps' layouts as one, for counting tiles (an offcut from one step may go on another). */
export function mergedLayout(layouts: Layout[]): Layout {
  return { pieces: layouts.flatMap((l) => l.pieces), origin: { x: 0, y: 0 }, rowShifts: [] };
}
