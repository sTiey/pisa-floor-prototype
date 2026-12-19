import { describe, expect, test } from 'vitest';
import { FRAME_MM, mouldingOf, RAIL } from './moldings';
import { pushEdge, splitEdge } from './edit';
import { keepTiles } from './storage';
import { box, newPlan, WALL_MM, type Opening, type Plan } from './types';
import { setTrims } from './wallEdit';
import { wallFaces } from './walls';

const plan = (openings: Opening[] = [], w = 4000): Plan => ({ ...newPlan(), wallMm: { ...WALL_MM }, openings, rooms: [{ id: 'r', name: 'r', poly: box(0, 0, w, 3000), obstacles: [], finish: null, site: { wet: false } }] });
const face = (p: Plan) => wallFaces(p, p.rooms[0])[0];
const door: Opening = { id: 'd', kind: 'door', roomA: 'r', edgeA: 0, offsetMm: 1500, widthMm: 982 };
const win: Opening = { id: 'w', kind: 'window', sashes: 2, roomA: 'r', edgeA: 0, offsetMm: 1200, widthMm: 1600 };

describe('mouldings', () => {
  test('frames of one size, evenly apart, as far from one corner as the other', () => {
    const p = plan(), { frames, rails } = mouldingOf('half', face(p), p);
    expect(frames.length).toBeGreaterThan(2);
    expect(new Set(frames.map((f) => Math.round(f.w))).size).toBe(1);
    const last = frames[frames.length - 1];
    expect(frames[0].x).toBeCloseTo(4000 - last.x - last.w, 5);
    expect(rails).toEqual([{ x: 0, y: RAIL.at, w: 4000, h: RAIL.high }]);
  });
  test.each([['a door', door], ['a window', win]] as const)('nothing goes over %s', (_n, o) => {
    const p = plan([o]), f = face(p);
    for (const style of ['half', 'full', 'cornice'] as const) {
      const m = mouldingOf(style, f, p);
      for (const r of [...m.frames, ...m.rails]) {
        expect(r.x).toBeGreaterThanOrEqual(0);
        expect(r.x + r.w).toBeLessThanOrEqual(4000.001);
        expect(r.y + r.h).toBeLessThanOrEqual(2600);
        for (const c of f.cuts) expect(r.x < c.x1 - 0.01 && r.x + r.w > c.x0 + 0.01 && r.y < c.y1 && r.y + r.h > c.y0).toBe(false);
      }
    }
  });
  test('either side of a door up to 10 cm off the middle: as many frames, near one size (Tai 2026-12-19)', () => {
    for (let off = 1410; off <= 1610; off += 10) {
      const p = plan([{ ...door, offsetMm: off }]), f = face(p), c = f.cuts[0];
      const { frames } = mouldingOf('full', f, p);
      const left = frames.filter((r) => r.x + r.w <= c.x0), right = frames.filter((r) => r.x >= c.x1);
      expect(left.length, `door at ${off}`).toBe(right.length);
      const w = frames.map((r) => r.w);
      expect(Math.min(...w) / Math.max(...w), `door at ${off}`).toBeGreaterThan(0.6);
    }
  });
  test('a wall too narrow for a frame still has its rail; frames leave room inside for their own edges', () => {
    const p = plan([], 400), m = mouldingOf('full', face(p), p);
    expect(m.frames).toEqual([]);
    expect(m.rails).toHaveLength(1);
    const q = plan();
    for (const f of mouldingOf('full', face(q), q).frames) expect(Math.min(f.w, f.h)).toBeGreaterThan(FRAME_MM * 4);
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
