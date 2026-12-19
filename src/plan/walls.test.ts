import { describe, expect, test } from 'vitest';
import { bbox } from '../engine/geometry';
import type { PatternId, TileSize } from '../engine/types';
import type { Dir, Finish } from '../project/model';
import { addBalcony } from './balcony';
import { splitEdge } from './edit';
import { box, newPlan, WALL_MM, type Plan, type WallTile } from './types';
import { bandOf, layWall, wallFaces, wallGroups, wallRegion } from './walls';

const T60: TileSize = { lengthMm: 600, widthMm: 300 };
const T40: TileSize = { lengthMm: 400, widthMm: 250 };
const finish = (p: Partial<Finish> = {}): Finish => ({ productId: 'x', pattern: 'straight', patternSet: true, dir: 'along', start: 'auto', jointMm: 2, groutId: 'white', sparePercent: 5, ...p });
const wall = (edge: number, p: Partial<WallTile> = {}): WallTile => ({ edge, fromMm: 0, toMm: null, finish: finish(), ...p });
const plan = (over: Partial<Plan> = {}): Plan => ({ ...newPlan(), wallMm: { ...WALL_MM }, rooms: [{ id: 'r', name: 'r', poly: box(0, 0, 4000, 3000), obstacles: [], finish: null, site: { wet: false } }], ...over });
const withWalls = (p: Plan, walls: WallTile[]): Plan => ({ ...p, rooms: p.rooms.map((r, i) => (i ? r : { ...r, walls })) });
const partOf = (p: Plan, tile = T60) => wallGroups(p, () => tile)[0].parts[0];
const rows = (p: Plan, tile = T60, ceiling = 2600) => {
  const l = layWall(partOf(p, tile), tile, ceiling);
  return [...new Set(l.pieces.map((q) => { const b = bbox(q.poly); return `${b.minY.toFixed(1)}-${b.maxY.toFixed(1)}`; }))].map((s) => s.split('-').map(Number)).sort((a, b) => a[0] - b[0]);
};

describe('a room\'s walls', () => {
  test('four walls, each as long as its side', () => expect(wallFaces(plan(), plan().rooms[0]).map((f) => f.len)).toEqual([4000, 3000, 4000, 3000]));
  test('a split edge is still one wall', () => {
    const p = splitEdge(plan(), 'r', 0);
    const f = wallFaces(p, p.rooms[0]);
    expect(f.map((x) => x.len)).toEqual([4000, 3000, 4000, 3000]);
    expect(f[0].edges).toEqual([0, 1]);
  });
  const area = (o: Partial<Plan>, t: Partial<WallTile> = {}) => wallGroups(withWalls(plan(o), [wall(0, t)]), () => T60)[0].areaMm2;
  test('a plain wall is its width by its height', () => expect(area({})).toBeCloseTo(4000 * 2600, 0));
  test("Pisa's door to the outside comes off", () => expect(area({ openings: [{ id: 'd', kind: 'door', roomA: 'r', edgeA: 0, offsetMm: 500, widthMm: 982 }] })).toBeCloseTo(4000 * 2600 - 982 * 2061, 0));
  test('a window comes off as the hole it is', () => expect(area({ openings: [{ id: 'w', kind: 'window', sashes: 2, roomA: 'r', edgeA: 0, offsetMm: 500, widthMm: 1600 }] })).toBeCloseTo(4000 * 2600 - 1440 * 935, 0));
  test('a doorway and an open gap between rooms, off the walls on both sides', () => {
    const two = plan({
      rooms: [plan().rooms[0], { id: 's', name: 's', poly: box(0, -3100, 4000, 3000), obstacles: [], finish: null, site: { wet: false } }],
      openings: [
        { id: 'd', kind: 'door', roomA: 'r', edgeA: 0, offsetMm: 200, widthMm: 800, roomB: 's' },
        { id: 'o', kind: 'open', roomA: 'r', edgeA: 0, offsetMm: 2000, widthMm: 1000, roomB: 's' },
      ],
    });
    const left = 4000 * 2600 - 800 * 2000 - 1000 * 2600;
    expect(wallGroups(withWalls(two, [wall(0)]), () => T60)[0].areaMm2).toBeCloseTo(left, 0);
    const other = { ...two, rooms: two.rooms.map((r) => (r.id === 's' ? { ...r, walls: [wall(2)] } : r)) };
    expect(wallGroups(other, () => T60)[0].areaMm2).toBeCloseTo(left, 0);
    // seen from the far room the same door is at its other end
    const cut = (id: string, e: number) => wallFaces(two, two.rooms.find((r) => r.id === id)!).find((f) => f.edges.includes(e))!.cuts[0];
    expect(cut('r', 0).x0 + cut('s', 2).x1).toBeCloseTo(4000, 0);
  });
  test('a fitted cabinet against the wall covers it; one tiled behind does not', () => {
    const cab = (tiledUnder: boolean) => ({ rooms: [{ ...plan().rooms[0], obstacles: [{ id: 'c', kind: 'cabinet' as const, x: 1000, y: 0, w: 600, d: 600, tiledUnder }] }] });
    expect(area(cab(false))).toBeCloseTo(4000 * 2600 - 600 * 850, 0);
    expect(area(cab(true))).toBeCloseTo(4000 * 2600, 0);
  });
  test("a balcony's open sides are no walls", () => {
    const p = addBalcony(plan(), 'r');
    const b = p.rooms.find((r) => r.preset === 'balcony')!;
    expect(wallFaces(p, b)).toHaveLength(1);
  });
});

describe('setting out', () => {
  test('floor to ceiling: a whole row at the floor while the top cut is half a tile or more', () => {
    const r = rows(withWalls(plan(), [wall(0)]));
    expect(r[0]).toEqual([0, 300]);
    expect(r[r.length - 1][1]).toBeCloseTo(2600, 0);
    expect(r[r.length - 1][1] - r[r.length - 1][0]).toBeGreaterThanOrEqual(150);
  });
  test('else cut the same at both ends, over half a tile', () => {
    const r = rows(withWalls(plan(), [wall(0, { finish: finish({ dir: 'across' }) })]), T40);
    const h = (x: number[]) => x[1] - x[0];
    expect(h(r[0])).toBeCloseTo(h(r[r.length - 1]), 0);
    expect(h(r[0])).toBeGreaterThanOrEqual(200);
    expect(r.slice(1, -1).every((x) => Math.abs(h(x) - 400) < 0.2)).toBe(true);
  });
  test('half a wall and the strip over the counter come to whole rows', () => {
    expect(bandOf(wall(0, { band: 'half' }), 2600, T60)).toEqual({ from: 0, to: 1206 });
    expect(bandOf(wall(0, { band: 'counter' }), 2600, T60)).toEqual({ from: 850, to: 1452 });
    const r = rows(withWalls(plan(), [wall(0, { band: 'half' })]));
    expect(r).toHaveLength(4);
    expect(r.every((x) => Math.abs(x[1] - x[0] - 300) < 0.2)).toBe(true);
  });
  test('a typed height stays; part way up the wall the whole row is at the top', () => {
    const r = rows(withWalls(plan(), [wall(0, { toMm: 1000 })]));
    expect(r[r.length - 1][0]).toBeCloseTo(700, 0);
    expect(r[r.length - 1][1]).toBeCloseTo(1000, 0);
  });
  test('too little height: nothing to tile; a height over the ceiling stops at it', () => {
    expect(bandOf(wall(0, { fromMm: 2550, toMm: 3000 }), 2600, T60)).toBeNull();
    expect(bandOf(wall(0, { toMm: 3000 }), 2600, T60)).toEqual({ from: 0, to: 2600 });
  });
  test('the end pieces are half a tile or more, the same at both ends', () => {
    for (const w of [1500, 2350, 3000, 3333, 4000, 4700]) {
      const p = withWalls(plan({ rooms: [{ ...plan().rooms[0], poly: box(0, 0, w, 3000) }] }), [wall(0)]);
      const row = layWall(partOf(p), T60, 2600).pieces.map((q) => bbox(q.poly)).filter((b) => b.minY < 1).sort((a, b) => a.minX - b.minX);
      const [l, r] = [row[0], row[row.length - 1]].map((b) => b.maxX - b.minX);
      expect(l).toBeCloseTo(r, 0);
      expect(l).toBeGreaterThanOrEqual(298);
    }
  });
  test('the joints run level round the room', () => {
    const p = withWalls(plan(), [0, 1, 2, 3].map((e) => wall(e)));
    const g = wallGroups(p, () => T60);
    expect(g).toHaveLength(1);
    const tops = g[0].parts.map((x) => [...new Set(layWall(x, T60, 2600).pieces.map((q) => Math.round(bbox(q.poly).maxY)))].sort((a, b) => a - b).join());
    expect(new Set(tops).size).toBe(1);
  });
});

const CARDS: [PatternId, Dir][] = [['straight', 'along'], ['straight', 'across'], ['offset-half', 'along'], ['offset-half', 'across'], ['offset-third', 'along'], ['offset-third', 'across'], ['herringbone', 'along'], ['herringbone', 'across'], ['herringbone', 'diagonal'], ['basketweave', 'along'], ['straight', 'diagonal']];

describe('every pattern, on awkward walls', () => {
  test.each(CARDS)('%s %s stays on the wall and covers it', (pattern, dir) => {
    const door = { id: 'd', kind: 'door' as const, roomA: 'r', edgeA: 0, offsetMm: 20, widthMm: 982 };
    for (const [w, openings] of [[4000, [door]], [1040, [door]], [300, []]] as const) {
      const p = withWalls(plan({ rooms: [{ ...plan().rooms[0], poly: box(0, 0, w, 3000) }], openings: [...openings] }), [wall(0, { finish: finish({ pattern, dir }) })]);
      const part = partOf(p);
      const l = layWall(part, T60, 2600);
      const laid = l.pieces.reduce((s, q) => s + q.areaMm2, 0);
      expect(laid).toBeLessThanOrEqual(part.region.areaMm2 + 1);
      expect(laid).toBeGreaterThan(part.region.areaMm2 * (w > 1000 ? 0.96 : 0.9));
      for (const q of l.pieces) {
        const b = bbox(q.poly);
        expect(b.minX).toBeGreaterThanOrEqual(-0.1);
        expect(b.maxX).toBeLessThanOrEqual(w + 0.1);
        expect(b.minY).toBeGreaterThanOrEqual(-0.1);
        expect(b.maxY).toBeLessThanOrEqual(2600.1);
      }
    }
  });
  test('a wall that is all opening has nothing to lay', () => {
    const p = withWalls(plan({ openings: [{ id: 'o', kind: 'open', roomA: 'r', edgeA: 0, offsetMm: 0, widthMm: 4000 }] }), [wall(0)]);
    expect(wallGroups(p, () => T60)).toEqual([]);
    expect(wallRegion(wallFaces(p, p.rooms[0])[0], { from: 0, to: 2600 }).areaMm2).toBe(0);
  });
});
