import { describe, expect, test } from 'vitest';
import { FRAME_MM, LEAST_H, LEAST_W, MARGIN_MM, mouldingOf, RAIL_MM, railAt, type Rect } from './moldings';
import { pushEdge, splitEdge } from './edit';
import { keepTiles } from './storage';
import { box, newPlan, PISA_DOOR_H_MM, WALL_MM, type Opening, type Plan } from './types';
import { setTrims } from './wallEdit';
import { wallFaces, type WallCut, type WallFace } from './walls';

const plan = (openings: Opening[] = [], w = 4000): Plan => ({ ...newPlan(), wallMm: { ...WALL_MM }, openings, rooms: [{ id: 'r', name: 'r', poly: box(0, 0, w, 3000), obstacles: [], finish: null, site: { wet: false } }] });
const face = (p: Plan) => wallFaces(p, p.rooms[0])[0];
const door: Opening = { id: 'd', kind: 'door', roomA: 'r', edgeA: 0, offsetMm: 1500, widthMm: 982 };
const win: Opening = { id: 'w', kind: 'window', sashes: 2, roomA: 'r', edgeA: 0, offsetMm: 1200, widthMm: 1600 };
const near = (a: number, b: number) => Math.abs(a - b) < 0.6;

/** A wall as they come: up to three doors, windows and gaps in any place and size. */
function randomWall(seed: number): { face: WallFace; H: number } {
  let s = seed * 7919 + 13;
  const r = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const len = 600 + Math.round(r() * 7400), H = [2400, 2600, 2600, 2800, 3000][Math.floor(r() * 5)];
  const cuts: WallCut[] = [];
  let at = 60 + r() * 1500;
  for (let k = Math.floor(r() * 4); k > 0; k--) {
    const kind = r(), w = kind < 0.4 ? 982 : kind < 0.55 ? 800 : kind < 0.65 ? 1500 : [640, 1440, 2240][Math.floor(r() * 3)];
    if (at + w > len - 20) break;
    cuts.push({ x0: at, x1: at + w, ...(kind < 0.4 ? { y0: 0, y1: PISA_DOOR_H_MM } : kind < 0.55 ? { y0: 0, y1: 2000 } : kind < 0.65 ? { y0: 0, y1: H } : { y0: 900, y1: 1835 }) });
    at += w + 60 + r() * 2200;
  }
  return { H, face: { id: 'f', roomId: 'r', edges: [0], a: { x: 0, y: 0 }, b: { x: len, y: 0 }, t: { x: 1, y: 0 }, normal: { x: 0, y: -1 }, len, cuts } };
}

describe('panelling looks set out by hand on any wall', () => {
  const walls = Array.from({ length: 3000 }, (_, i) => randomWall(i));
  const hits = (r: Rect, c: WallCut) => r.x < c.x1 - 0.1 && r.x + r.w > c.x0 + 0.1 && r.y < c.y1 - 0.1 && r.y + r.h > c.y0 + 0.1;

  test('nothing over a door or window, off the wall, or too small to be a panel', () => {
    for (const { face: f, H } of walls)
      for (const style of ['half', 'full', 'cornice'] as const) {
        const m = mouldingOf(style, f, { ceilingMm: H });
        for (const r of [...m.frames, ...m.rails]) {
          if (r.x < -0.1 || r.x + r.w > f.len + 0.1 || r.y < 0 || r.y + r.h > H + 0.1 || f.cuts.some((c) => hits(r, c))) throw new Error(`${style} ${JSON.stringify({ r, f, H })}`);
        }
        expect(m.frames.every((r) => r.w >= LEAST_W - 0.1 && r.h >= LEAST_H - 0.1 && Math.min(r.w, r.h) > 2 * FRAME_MM)).toBe(true);
      }
  });
  test('one margin between neighbours, to corners and to openings', () => {
    for (const { face: f, H } of walls) {
      const { frames } = mouldingOf('full', f, { ceilingMm: H });
      for (const r of frames) {
        // the nearest thing to its right at its height: a frame, an opening or the corner; never nearer than the margin
        const beside = (o: Rect) => o !== r && o.x >= r.x + r.w - 0.1 && o.y < r.y + r.h && o.y + o.h > r.y;
        const gaps = [f.len - r.x - r.w, ...frames.filter(beside).map((o) => o.x - r.x - r.w), ...f.cuts.filter((c) => c.x0 >= r.x + r.w - 0.1 && c.y0 < r.y + r.h && c.y1 > r.y).map((c) => c.x0 - r.x - r.w)];
        const g = Math.min(...gaps);
        // wider only beside a pier too narrow for a panel
        if (g < MARGIN_MM - 0.6 || (g > MARGIN_MM + 0.6 && g > 2 * MARGIN_MM + LEAST_W + MARGIN_MM + 0.6)) throw new Error(`gap ${g} ${JSON.stringify({ r, f })}`);
      }
    }
  });
  test('columns: every frame over the rail stands on one just as wide, unless a door is under it', () => {
    for (const { face: f, H } of walls) {
      const { frames } = mouldingOf('full', f, { ceilingMm: H }), rail = railAt(f, H);
      const low = frames.filter((r) => r.y < rail);
      for (const r of frames.filter((q) => q.y > rail)) {
        const overDoor = f.cuts.some((c) => c.y0 < 1 && c.x0 < r.x + r.w && c.x1 > r.x);
        if (!overDoor && !low.some((q) => near(q.x, r.x) && near(q.w, r.w))) throw new Error(JSON.stringify({ r, f }));
      }
    }
  });
  test('a wall the other way round gets the same the other way round', () => {
    for (const { face: f, H } of walls) {
      const flip = { ...f, cuts: f.cuts.map((c) => ({ ...c, x0: f.len - c.x1, x1: f.len - c.x0 })) };
      const a = mouldingOf('full', f, { ceilingMm: H }).frames, b = mouldingOf('full', flip, { ceilingMm: H }).frames;
      expect(b).toHaveLength(a.length);
      for (const r of a) if (!b.some((q) => near(q.x, f.len - r.x - r.w) && near(q.w, r.w) && near(q.y, r.y) && near(q.h, r.h))) throw new Error(JSON.stringify({ r, f }));
    }
  });
  test('full-height panels stand upright, and along one wall are near one width', () => {
    let wide = 0, odd = 0, count = 0;
    for (const { face: f, H } of walls) {
      const { frames } = mouldingOf('full', f, { ceilingMm: H });
      const tall = frames.filter((r) => near(r.y + r.h, H - MARGIN_MM) && r.h > 0.45 * H);
      if (!tall.length) continue;
      count++;
      if (tall.some((r) => r.w > r.h * 0.9)) wide++;
      const w = tall.map((r) => r.w);
      if (Math.min(...w) < 0.5 * Math.max(...w)) odd++;
    }
    expect(wide / count).toBeLessThan(0.02);
    // the rest: a narrow pier beside long walls, which a joiner panels narrow too
    expect(odd / count).toBeLessThan(0.15);
  });
});

describe('mouldings in a room', () => {
  test("a window's sill near the rail: the rail runs on right under it, one line", () => {
    const p = plan([win]), f = face(p), m = mouldingOf('full', f, p);
    expect(railAt(f, 2600) + RAIL_MM).toBe(900);
    expect(m.rails).toHaveLength(1);
    expect(m.rails[0].w).toBeCloseTo(4000, 0);
  });
  test('over a door, a panel as wide as the door', () => {
    const p = plan([door]), f = face(p), c = f.cuts[0];
    const over = mouldingOf('full', f, p).frames.filter((r) => r.y > c.y1);
    expect(over).toHaveLength(1);
    expect(over[0].x).toBeCloseTo(c.x0, 1);
    expect(over[0].w).toBeCloseTo(982, 1);
  });
  test('either side of a door up to 10 cm off the middle: as many frames (Tai 2026-12-19)', () => {
    for (let off = 1410; off <= 1610; off += 10) {
      const p = plan([{ ...door, offsetMm: off }]), f = face(p), c = f.cuts[0], { frames } = mouldingOf('full', f, p);
      expect(frames.filter((r) => r.x + r.w <= c.x0).length, `door at ${off}`).toBe(frames.filter((r) => r.x >= c.x1).length);
    }
  });
  test('kept on its wall through an edit, taken off in a shop that does not sell it', () => {
    const p = setTrims(plan(), 'r', [0], 'm');
    const out = pushEdge(splitEdge(p, 'r', 0), 'r', 1, 400);
    expect(out.rooms[0].trims?.every((t) => t.productId === 'm')).toBe(true);
    expect(out.rooms[0].trims?.length).toBe(3);
    expect(keepTiles(p, () => false).rooms[0].trims).toEqual([]);
    expect(setTrims(p, 'r', [0], null).rooms[0].trims).toBeUndefined();
  });
});
