import { describe, expect, test } from 'vitest';
import { bbox } from '../engine/geometry';
import { defaultStair, stairOf } from '../engine/stair';
import { BALCONY_RAILS, STAIR_RAILS, STANDARD_LOOK, startLengths, type BalconyRailShape, type PlacedBalcony, type PlacedStair, type StairRailShape, withDesign } from '../rail/design';
import { SAMPLE_DESIGNS } from '../rail/samples';
import { addBalcony } from './balcony';
import { balconyFloor } from '../rail/balcony';
import { pushEdge, pushFurthest } from './edit';
import { removeRoom } from './adjacency';
import { balconyFrame, changeBalcony, changeStair, dragBalcony, moveStair, placeBalcony, placeStair, replaceRail, setRailLength, stairFits } from './rails';
import { box, newPlan, type Plan } from './types';

const plan = (w = 6000, d = 5000): Plan => ({ ...newPlan(), openings: [], rooms: [{ id: 'r', name: 'ห้อง 1', poly: box(0, 0, w, d), obstacles: [], finish: null, site: { wet: false } }] });
const stair = (shape: StairRailShape, over: Partial<PlacedStair> = {}): PlacedStair => ({ shape, lengths: startLengths(shape), look: STANDARD_LOOK, widthMm: 1000, turn: 'RIGHT', rot: 0, ...over });
const balcony = (shape: BalconyRailShape, over: Partial<PlacedBalcony> = {}): PlacedBalcony => ({ shape, lengths: startLengths(shape), look: STANDARD_LOOK, depthMm: 1500, mirrored: false, ...over });
const mine = (p: Plan, id: string) => p.rooms.flatMap((r) => r.obstacles).find((o) => o.id === id)!;
const size = (p: Plan, id: string) => { const b = bbox(p.rooms.find((r) => r.id === id)!.poly); return [b.maxX - b.minX, b.maxY - b.minY]; };

describe('a stair with a Pisa rail in a room', () => {
  test('every shape goes in where the finger came down, against a wall, whole on the floor', () => {
    for (const shape of STAIR_RAILS) {
      const r = placeStair(plan(8000, 8000), 'r', { x: 1500, y: 6500 }, stair(shape))!;
      const o = mine(r.plan, r.id);
      expect(stairFits(r.plan.rooms[0], o), shape).toBe(true);
      expect([o.x, o.y, 8000 - o.x - o.w, 8000 - o.y - o.d].some((v) => Math.abs(v) < 1), shape).toBe(true);
    }
  });
  test('turned round when only that way fits; no room for it: none', () => {
    const p = plan(2000, 6000), s = stair('I_STAIR', { lengths: [400] });
    const r = placeStair(p, 'r', { x: 1000, y: 3000 }, s)!;
    expect(mine(r.plan, r.id).rail!.rot % 2).toBe(1);
    expect(placeStair(plan(1500, 1500), 'r', { x: 700, y: 700 }, s)).toBeNull();
  });
  test('a run typed: the stair grows with it, still against its walls; too long: the longest that fits', () => {
    const r = placeStair(plan(), 'r', { x: 500, y: 4500 }, stair('U_STAIR'))!;
    const a = setRailLength(r.plan, r.id, { run: 0 }, 260);
    expect(a).toMatchObject({ value: 260, limited: false });
    expect(mine(a.plan, r.id).rail!.lengths).toEqual([260, 34, 200]);
    const b = setRailLength(r.plan, r.id, { run: 0 }, 1500);
    expect(b.limited).toBe(true);
    expect(b.value).toBeGreaterThan(260);
    expect(b.value).toBeLessThan(700);
    expect(stairFits(b.plan.rooms[0], mine(b.plan, r.id))).toBe(true);
    // one cm more does not
    expect(changeStair(r.plan, r.id, { lengths: [b.value + 1, 34, 200] })).toBeNull();
  });
  test('slid along the room it stops at the walls', () => {
    const r = placeStair(plan(), 'r', { x: 500, y: 4500 }, stair('I_STAIR'))!;
    const o = mine(moveStair(r.plan, r.id, 99999, 2000), r.id);
    expect(stairFits(plan().rooms[0], o)).toBe(true);
  });
  test('the room drawn in: the stair goes along with the wall, and the wall stops where it would no longer fit', () => {
    const r = placeStair(plan(), 'r', { x: 5500, y: 4500 }, stair('U_STAIR'))!;
    const q = pushEdge(r.plan, 'r', 1, -1000);
    expect(size(q, 'r')[0]).toBe(5000);
    expect(stairFits(q.rooms[0], mine(q, r.id))).toBe(true);
    const f = pushFurthest(r.plan, 'r', 1, -5000).plan, o = mine(f, r.id);
    expect(stairFits(f.rooms[0], o)).toBe(true);
    expect(size(f, 'r')[0]).toBeGreaterThanOrEqual(o.w - 1);
    expect(size(f, 'r')[0]).toBeLessThan(6000);
  });
});

test('a stair is put down clear of a doorway while it can be', () => {
  const p = plan(6000, 5000), open = { ...p, openings: [{ id: 'd', kind: 'door' as const, roomA: 'r', edgeA: 0, offsetMm: 600, widthMm: 900 }] };
  const r = placeStair(open, 'r', { x: 1000, y: 600 }, stair('I_STAIR'))!, o = mine(r.plan, r.id);
  expect(o.x >= 1500 || o.x + o.w <= 600 || o.y >= 700).toBe(true);
});

test('a balcony across a side split in two: its doorway in the half with the most of it', () => {
  const p = { ...plan(), rooms: [{ ...plan().rooms[0], poly: [{ x: 0, y: 0 }, { x: 2000, y: 0 }, { x: 6000, y: 0 }, { x: 6000, y: 5000 }, { x: 0, y: 5000 }] }] };
  const r = placeBalcony(p, 'r', 0, 2600, balcony('STRAIGHT', { lengths: [250] }))!, d = r.plan.openings.find((o) => o.roomB === r.id)!;
  expect(d.edgeA).toBe(1);
  expect(d.offsetMm).toBeGreaterThanOrEqual(0);
  const far = changeBalcony(r.plan, r.id, {}, -3000)!;
  expect(far.openings.filter((o) => o.roomB === r.id)).toHaveLength(1);
});

describe('a rail put in place of another', () => {
  test('an old stair and an old balcony become ones with a rail, where they stood, tiles kept', () => {
    const finish = { productId: 'x' } as never;
    const old: Plan = { ...plan(7000, 7000) };
    old.rooms[0].obstacles.push({ id: 's', kind: 'stair', x: 0, y: 0, w: 2000, d: 2500, tiledUnder: false, stair: defaultStair(), finish });
    const a = replaceRail(old, 's', stair('I_STAIR'))!, o = mine(a.plan, a.id);
    expect(o.rail!.shape).toBe('I_STAIR');
    expect(o.finish).toBe(finish);
    expect(a.plan.rooms[0].obstacles).toHaveLength(1);
    const withOld = addBalcony(plan(), 'r', undefined, 0), id = withOld.rooms[1].id;
    const b = replaceRail(withOld, id, balcony('U_SHAPE'))!;
    expect(b.plan.rooms).toHaveLength(2);
    expect(b.plan.rooms[1].rail!.shape).toBe('U_SHAPE');
    expect(b.plan.rooms[1].name).toBe(withOld.rooms[1].name);
    expect(b.plan.openings.filter((q) => q.roomB === b.id)).toHaveLength(1);
  });
  test('a design brought back keeps the place, width and way round; imported, the size too', () => {
    const r = placeStair(plan(9000, 9000), 'r', { x: 1000, y: 8000 }, stair('L_STAIR', { widthMm: 1200, turn: 'LEFT' }))!;
    const now = mine(r.plan, r.id).rail!, d = SAMPLE_DESIGNS.find((x) => x.shape === 'U_STAIR')!;
    const looks = withDesign(now, d, true), whole = withDesign(now, d, false);
    expect([looks.shape, looks.lengths, looks.look.handrail]).toEqual(['L_STAIR', [200, 200], d.handrail]);
    expect([whole.shape, whole.lengths, whole.widthMm, whole.turn]).toEqual(['U_STAIR', d.lengths, 1200, 'LEFT']);
    expect(mine(replaceRail(r.plan, r.id, whole)!.plan, r.id).rail).toEqual(whole);
    expect(replaceRail(r.plan, r.id, { ...whole, lengths: [1800, 34, 1800] })).toBeNull();
  });
});

describe('a balcony under a Pisa rail', () => {
  test('every shape on every wall: the size its rail makes it, a wide way out in its middle', () => {
    for (const shape of BALCONY_RAILS)
      for (let edge = 0; edge < 4; edge++) {
        const r = placeBalcony(plan(), 'r', edge, 2500, balcony(shape))!, f = balconyFloor(balcony(shape));
        expect(r, `${shape} ${edge}`).not.toBeNull();
        const [w, d] = size(r.plan, r.id);
        expect((edge % 2 ? [d, w] : [w, d]).map(Math.round)).toEqual([Math.round(f.w), Math.round(f.d)]);
        expect(r.plan.openings).toEqual([expect.objectContaining({ roomA: 'r', edgeA: edge, roomB: r.id })]);
        expect(r.plan.rooms[1]).toMatchObject({ preset: 'balcony', site: { wet: true } });
      }
  });
  test('U of 120/300/120: front 300 + posts and floor past them', () => {
    expect(balconyFloor(balcony('U_SHAPE'))).toMatchObject({ w: 3280, d: 1480, walls: [] });
    expect(balconyFloor(balcony('U_SHAPE', { lengths: [80, 300, 120] })).walls).toEqual([{ side: 'left', y0: 0, y1: 400 }]);
    expect(balconyFloor(balcony('STRAIGHT')).walls).toHaveLength(2);
    expect(balconyFloor(balcony('L_SHAPE')).walls).toEqual([{ side: 'left', y0: 0, y1: 1480 }]);
    expect(balconyFloor(balcony('L_SHAPE', { mirrored: true })).walls[0].side).toBe('right');
  });
  test('the front typed longer than the wall: as long as the wall lets it', () => {
    const r = placeBalcony(plan(), 'r', 0, 3000, balcony('U_SHAPE'))!;
    const b = setRailLength(r.plan, r.id, { run: 1 }, 900);
    expect(b).toMatchObject({ limited: true, value: 572 }); // 6000 - 280
    expect(size(b.plan, r.id)[0]).toBe(6000);
  });
  test('an edge dragged is a run made longer; the other side stays put', () => {
    const r = placeBalcony(plan(), 'r', 0, 3000, balcony('U_SHAPE'))!, f = balconyFrame(r.plan, r.id)!;
    const b0 = bbox(f.room.poly);
    const front = f.room.poly.findIndex((q, i) => { const n = f.room.poly[(i + 1) % 4]; return Math.abs(q.y - b0.minY) < 1 && Math.abs(n.y - b0.minY) < 1; });
    const q = dragBalcony(r.plan, r.id, front, 300);
    expect(balconyFrame(q, r.id)!.rail.lengths).toEqual([150, 300, 150]);
    const right = f.room.poly.findIndex((v, i) => { const n = f.room.poly[(i + 1) % 4]; return Math.abs(v.x - b0.maxX) < 1 && Math.abs(n.x - b0.maxX) < 1; });
    const s = dragBalcony(r.plan, r.id, right, 400), b1 = bbox(s.rooms.find((x) => x.id === r.id)!.poly);
    expect(balconyFrame(s, r.id)!.rail.lengths).toEqual([120, 340, 120]);
    expect(Math.abs(b1.minX - b0.minX)).toBeLessThan(6);
  });
  test('the wall it hangs on moves: it goes along whole; the wall drawn shorter stops at its side, as at a door', () => {
    const r = placeBalcony(plan(), 'r', 0, 3000, balcony('U_SHAPE'))!, was = size(r.plan, r.id);
    for (const d of [700, -700]) {
      const q = pushEdge(r.plan, 'r', 0, d);
      expect(size(q, r.id)).toEqual(was);
      expect(size(q, 'r')[1]).toBe(5000 + d);
      expect(balconyFrame(q, r.id)!.host).toEqual({ roomId: 'r', edge: 0 });
    }
    const f = pushFurthest(r.plan, 'r', 1, -5000).plan;
    expect(size(f, r.id)).toEqual(was);
    expect(size(f, 'r')[0]).toBe(4640); // its middle 3000, half its width past it
  });
  test('moved along the wall, changed to another shape; gone with the room it opens off', () => {
    const r = placeBalcony(plan(), 'r', 0, 3000, balcony('U_SHAPE'))!, x0 = bbox(r.plan.rooms[1].poly).minX;
    expect(bbox(changeBalcony(r.plan, r.id, {}, 500)!.rooms[1].poly).minX - x0).toBe(-500); // looking out of the front wall, right is towards -x
    expect(size(changeBalcony(r.plan, r.id, { shape: 'STRAIGHT', lengths: [300] })!, r.id)).toEqual([3280, 1500]);
    const two = { ...r.plan, rooms: [...r.plan.rooms, { ...plan().rooms[0], id: 's', poly: box(0, 5100, 3000, 3000) }] };
    expect(removeRoom(two, 'r').rooms.map((x) => x.id)).toEqual(['s']);
  });
  test('steps of a stair are there for the tiles as of any stair', () => expect(stairOf({ kind: 'stair', rail: stair('OPEN_WELL') })!.steps.length).toBeGreaterThan(10));
});
