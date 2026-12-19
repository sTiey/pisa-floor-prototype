import { describe, expect, test } from 'vitest';
import { demoCatalog, products } from '../catalog/demo';
import type { Product } from '../catalog/types';
import { layoutRoom } from '../engine/layout';
import { paperLabor } from '../engine/wallWork';
import type { Finish } from '../project/model';
import { floorGroups } from './floors';
import { planQuote } from './quote';
import { box, newPlan, WALL_MM, type Plan, type PlanRoom, type WallTile } from './types';
import { shownEdgesMm, type LaidWall } from './wallQuote';
import { layWall, wallGroups } from './walls';
import { ceilingOf } from './types';

const by = (id: string): Product => {
  const p = products.find((x) => x.id === id);
  if (!p) throw new Error(id);
  return p;
};
const finishOf = (id: string, over: Partial<Finish> = {}): Finish => ({ productId: id, pattern: 'straight', patternSet: true, dir: 'along', start: 'auto', jointMm: by(id).recommendedJointMm, groutId: 'white', sparePercent: by(id).rules?.sparePercent ?? 5, ...over });
const wall = (edge: number, id: string, over: Partial<WallTile> = {}): WallTile => ({ edge, fromMm: 0, toMm: null, finish: finishOf(id), ...over });
const room = (over: Partial<PlanRoom> = {}): PlanRoom => ({ id: 'r', name: 'ห้อง', poly: box(0, 0, 4000, 3000), obstacles: [], finish: null, site: { wet: false }, ...over });
const plan = (...rooms: PlanRoom[]): Plan => ({ ...newPlan(), wallMm: { ...WALL_MM }, floorState: 'uneven', openings: [], rooms });
const laid = (p: Plan): LaidWall[] =>
  wallGroups(p, (id) => by(id).tile).flatMap((g) => g.parts.map((part) => ({ part, product: by(g.finish.productId), layout: layWall(part, by(g.finish.productId).tile, ceilingOf(p)) })));
const floorsOf = (p: Plan) => floorGroups(p).map((group) => ({ group, angleDeg: 0, layout: layoutRoom(group.region, { tile: by(group.finish.productId).tile, jointMm: group.finish.jointMm, pattern: group.finish.pattern, angleDeg: 0, start: 'center', seed: 11 }) }));
const quote = (p: Plan) => planQuote(p, floorsOf(p), [], laid(p));
const supply = (q: ReturnType<typeof quote>, id: string) => q.supplies.find((s) => s.id === id);

const TILE = 'd-wall-mist-3060', FLOOR = 'b-walnut-20120';
const A = 4 * 2.6, B = 3 * 2.6; // the long and the short wall, m2

describe('the walls in the quote', () => {
  test('a plan with no wall finish: the quote as it was', () => {
    const p = plan(room({ finish: finishOf(FLOOR) }));
    const before = planQuote(p, floorsOf(p));
    expect(quote(p)).toEqual(before);
    expect(before.walls).toEqual([]);
  });

  test('a tiled wall in a room with a bare floor: tiles, adhesive whatever the floor is like, grout, wall rates', () => {
    const q = quote(plan(room({ walls: [wall(0, TILE)] })));
    expect(q.walls).toHaveLength(1);
    expect(q.walls[0].areaM2).toBeCloseTo(A, 3);
    const c = q.walls[0].count!;
    expect(q.materials).toEqual([expect.objectContaining({ productId: TILE, qty: Math.ceil(c.totalTiles / by(TILE).pcsPerBox), unit: 'box' })]);
    // 4 kg a m2 for a 60 cm tile, in 20 kg bags
    expect(supply(q, 'adhesive')!.qty).toBe(Math.ceil((A * 4) / 20));
    expect(supply(q, 'grout')!.qty).toBeGreaterThan(0);
    const lay = q.walls[0].labor.find((l) => l.id === 'lay')!;
    expect(lay.rateThb).toBe(demoCatalog.formulas['wall-ceramic'].labor.layPorcelain.thb);
    expect(q.walls[0].labor.map((l) => l.id)).toEqual(['lay', 'grouting']);
    expect(q.totals.all).toBeCloseTo(q.totals.materials + q.totals.supplies + q.totals.labor, 6);
  });

  test('a floor tile on a wall is laid at the wall rate', () => {
    const q = quote(plan(room({ walls: [wall(0, FLOOR)] })));
    expect(q.walls[0].labor[0].rateThb).toBe(demoCatalog.formulas.ceramic.labor.layPorcelain.thb + 75);
  });

  test('floor and wall of one tile: bought together', () => {
    const p = plan(room({ finish: finishOf(FLOOR), walls: [wall(0, FLOOR)] }));
    const q = quote(p);
    expect(q.materials).toHaveLength(1);
    expect(q.materials[0].qty).toBe(Math.ceil((q.floors[0].quote.count!.totalTiles + q.walls[0].count!.totalTiles) / by(FLOOR).pcsPerBox));
  });

  test("one room's walls with one finish are counted as one; another finish, another room, apart", () => {
    const q = quote(plan(room({ walls: [wall(0, TILE), wall(1, TILE), wall(2, 'a-slat-oak')] }), room({ id: 's', poly: box(5000, 0, 3000, 3000), walls: [wall(0, TILE)] })));
    expect(q.walls.map((w) => [w.roomId, w.finish.productId, w.edges])).toEqual([['r', TILE, [0, 1]], ['r', 'a-slat-oak', [2]], ['s', TILE, [0]]]);
    const apart = quote(plan(room({ walls: [wall(0, TILE)] }))).walls[0].count!.tilesNeeded + quote(plan(room({ walls: [wall(1, TILE)] }))).walls[0].count!.tilesNeeded;
    expect(q.walls[0].count!.tilesNeeded).toBeLessThanOrEqual(apart);
  });

  test('skirting: gone from a wall tiled or boarded from the floor; kept under paper, paint and tiles higher up', () => {
    const skirt = (walls?: WallTile[], wet = false) => quote(plan(room({ finish: finishOf(FLOOR), site: { wet }, walls }))).rooms[0].skirtingM;
    const all = skirt();
    expect(all).toBeCloseTo(14, 3);
    expect(skirt([wall(0, TILE)])).toBeCloseTo(all - 4, 3);
    expect(skirt([wall(0, 'a-slat-oak')])).toBeCloseTo(all - 4, 3);
    expect(skirt([wall(0, 'e-roll-linen')])).toBeCloseTo(all, 3);
    expect(skirt([wall(0, 'c-coat-sage')])).toBeCloseTo(all, 3);
    expect(skirt([wall(0, TILE, { fromMm: 850, toMm: 1450 })])).toBeCloseTo(all, 3);
    expect(skirt([wall(0, TILE)], true)).toBe(0);
    const bought = (walls?: WallTile[]) => supply(quote(plan(room({ finish: finishOf(FLOOR), walls }))), 'skirting')!.qty;
    expect(bought()).toBe(6); // 14 m in 2.4 m lengths
    expect(bought([wall(0, TILE)])).toBe(5);
  });

  test('slats: boards counted from the layout, the adhesive in their fitting', () => {
    const q = quote(plan(room({ walls: [wall(1, 'a-slat-oak', { finish: finishOf('a-slat-oak', { dir: 'across' }) })] })));
    const p = by('a-slat-oak');
    // 3 m of 159 mm boards, each the height of the room
    expect(q.walls[0].count!.tilesNeeded).toBe(Math.ceil(3000 / p.tile.widthMm));
    expect(q.materials[0].unit).toBe('pack');
    expect(q.supplies).toEqual([]);
    expect(q.walls[0].labor).toEqual([expect.objectContaining({ id: 'slat', rateThb: 290 })]);
  });

  test('big sheets: a tube of adhesive for each 3.5 m2', () => {
    const q = quote(plan(room({ walls: [wall(0, 'a-sheet-marble', { finish: finishOf('a-sheet-marble', { dir: 'across' }) })] })));
    expect(supply(q, 'panel-glue')!.qty).toBe(Math.ceil(A / 3.5));
    expect(q.materials[0].unit).toBe('sheet');
    expect(q.walls[0].labor[0].id).toBe('sheet');
  });

  test('wallpaper: whole rolls, three drops of a 2.6 m wall from each, hung by the job', () => {
    const q = quote(plan(room({ walls: [wall(0, 'e-roll-linen', { finish: finishOf('e-roll-linen', { dir: 'across' }) })] })));
    expect(q.walls[0].count!.tilesNeeded).toBe(Math.ceil(Math.ceil(4000 / 520) / 3));
    expect(q.materials[0]).toMatchObject({ unit: 'roll', qty: 3 });
    expect(q.jobLabor).toEqual([expect.objectContaining({ id: 'paper', qty: 3, costThb: 1500 })]);
    expect(q.totals.labor).toBe(1500);
    expect([0, 5, 6, 10, 11].map((n) => paperLabor(n)?.costThb ?? 0)).toEqual([0, 1500, 1800, 1800, 1980]);
  });

  test('paint: two coats and the spare in whole cans for the unit, a primer under it', () => {
    const sage = (id: string, x: number) => room({ id, poly: box(x, 0, 4000, 3000), walls: [wall(0, 'c-coat-sage'), wall(1, 'c-coat-sage')] });
    const q = quote(plan(sage('r', 0), sage('s', 5000)));
    const m2 = 2 * (A + B);
    expect(q.materials).toEqual([expect.objectContaining({ unit: 'can', qty: Math.ceil((m2 * 2 * 1.05) / 30) })]);
    expect(supply(q, 'primer')!.qty).toBe(Math.ceil(m2 / 30));
    expect(q.totals.labor).toBeCloseTo(m2 * 60, 3);
  });

  test('loft plaster: its set covers the finished wall, no paint primer', () => {
    const q = quote(plan(room({ walls: [wall(0, 'd-coat-loft')] })));
    expect(q.materials[0]).toMatchObject({ unit: 'set', qty: Math.ceil((A * 1.05) / 13) });
    expect(supply(q, 'primer')).toBeUndefined();
    expect(q.walls[0].labor[0].id).toBe('plaster');
  });
});

describe('the corner strip', () => {
  // an L: the corner at (2000, 1500) stands out into the room, between edges 2 and 3
  const L = [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 1500 }, { x: 2000, y: 1500 }, { x: 2000, y: 3000 }, { x: 0, y: 3000 }];
  const mm = (walls: WallTile[], poly = L) => {
    const p = plan(room({ poly, walls }));
    return shownEdgesMm(p, laid(p));
  };
  test('a corner that stands out, tiled on either side or both: once, as high as the tiles', () => {
    expect(mm([wall(2, TILE)])).toBeCloseTo(2600, 0);
    expect(mm([wall(2, TILE), wall(3, TILE)])).toBeCloseTo(2600, 0);
  });
  test('corners that go in, and other finishes: none', () => {
    expect(mm([wall(0, TILE), wall(1, TILE)])).toBe(0);
    expect(mm([wall(0, TILE), wall(1, TILE)], box(0, 0, 4000, 3000))).toBe(0);
    expect(mm([wall(2, 'a-slat-oak'), wall(3, 'c-coat-sage')])).toBe(0);
  });
  test('tiles that stop short of the ceiling: along their top as well', () => {
    expect(mm([wall(0, TILE, { toMm: 1200 })])).toBeCloseTo(4000, 0);
    expect(mm([wall(2, TILE, { toMm: 1200 })])).toBeCloseTo(2000 + 1200, 0);
  });
  test('bought in whole 2 m lengths', () => {
    const q = quote(plan(room({ poly: L, walls: [wall(2, TILE), wall(3, TILE)] })));
    expect(supply(q, 'corner')).toMatchObject({ qty: 2, costThb: 256, unit: 'piece' });
  });
});
