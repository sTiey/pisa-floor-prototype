import { describe, expect, test } from 'vitest';
import { bbox, pointInPolygon } from '../engine/geometry';
import { obstaclePath } from '../engine/region';
import { defaultStair, STAIR_SHAPES, stairPlan, type StairSpec } from '../engine/stair';
import type { Obstacle } from '../engine/types';
import { addBalcony } from '../plan/balcony';
import { box, newPlan, type Plan } from '../plan/types';
import { eyeOnBalcony, eyeOnStair, STAND_OFF_MM } from './eyeShot';

const room = (w: number, d: number, obstacles: Obstacle[] = []): Plan => ({ ...newPlan(), openings: [], rooms: [{ id: 'r', name: 'r', poly: box(0, 0, w, d), obstacles, finish: null, site: { wet: false } }] });

describe('where a person stands to see a rail', () => {
  test('a stair in any corner, any way round: in the room, clear of walls and of the stair', () => {
    for (const shape of STAIR_SHAPES)
      for (const rot of [0, 1, 2, 3] as StairSpec['rot'][])
        for (const turn of ['LEFT', 'RIGHT'] as const) {
          const stair = { ...defaultStair(), shape, rot, turn }, s = stairPlan(stair);
          for (const [x, y] of [[0, 0], [7000 - s.w, 0], [0, 6000 - s.d], [7000 - s.w, 6000 - s.d]]) {
            const o: Obstacle = { id: 's', kind: 'stair', x, y, w: s.w, d: s.d, tiledUnder: false, stair };
            const v = eyeOnStair(room(7000, 6000, [o]).rooms[0], 's')!;
            expect(v, `${shape} ${rot} ${turn} ${x},${y}`).not.toBeNull();
            expect(Math.min(v.from.x, 7000 - v.from.x, v.from.y, 6000 - v.from.y)).toBeGreaterThanOrEqual(STAND_OFF_MM - 1);
            expect(pointInPolygon(v.from, obstaclePath(o))).toBe(false);
          }
        }
  });
  test('a balcony off any wall: from the room it opens off, through its doorway', () => {
    for (let edge = 0; edge < 4; edge++) {
      const p = addBalcony(room(5000, 4000), 'r', undefined, edge), b = p.rooms[1];
      const v = eyeOnBalcony(p, b.id)!;
      expect(pointInPolygon(v.from, p.rooms[0].poly), `edge ${edge}`).toBe(true);
      // looking out of the house
      const c = bbox(b.poly), to = { x: (c.minX + c.maxX) / 2 - v.from.x, y: (c.minY + c.maxY) / 2 - v.from.y };
      expect((v.to.x - v.from.x) * to.x + (v.to.y - v.from.y) * to.y).toBeGreaterThan(0);
    }
  });
  test('a stair between the room and the balcony: seen from the doorway, nothing in front', () => {
    const p = addBalcony(room(4000, 3500), 'r', undefined, 0), b = p.rooms[1];
    const block: Obstacle = { id: 'k', kind: 'cabinet', x: 0, y: 480, w: 3990, d: 900, tiledUnder: false };
    const q = { ...p, rooms: [{ ...p.rooms[0], obstacles: [block] }, b] }, v = eyeOnBalcony(q, b.id)!;
    expect(v.from.y).toBeGreaterThanOrEqual(0);
    expect(v.from.y).toBeLessThan(480);
    expect(v.to.y).toBeLessThan(0);
  });
  test('no room to stand: no picture, no crash', () => {
    const stair = defaultStair(), s = stairPlan(stair);
    expect(eyeOnStair(room(s.w + 100, s.d + 100, [{ id: 's', kind: 'stair', x: 0, y: 0, w: s.w, d: s.d, tiledUnder: false, stair }]).rooms[0], 's')).toBeNull();
  });
});
