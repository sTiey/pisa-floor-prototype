import { describe, expect, it } from 'vitest';
import type { Pt } from '../engine/types';
import { placeArrows, type ArrowIn } from './arrowPlace';

const PX = 58;
const out = (mpp: number) => 200 + 40 * mpp; // outer wall + 40 px, as HANDLE_OUT
/** A room outline's arrows (counter-clockwise, as roomHandles: one per edge, at its middle, pointing out). */
const ring = (pts: [number, number][], mpp: number): ArrowIn[] =>
  pts.map(([ax, ay], i) => {
    const [bx, by] = pts[(i + 1) % pts.length];
    const L = Math.hypot(bx - ax, by - ay);
    return {
      span: [{ x: ax, y: ay }, { x: bx, y: by }],
      at: { x: (ax + bx) / 2, y: (ay + by) / 2 },
      dir: { x: (by - ay) / L, y: -(bx - ax) / L },
      outMm: out(mpp),
      active: false,
    };
  });
const dist = (p: Pt, q: Pt) => Math.hypot(p.x - q.x, p.y - q.y);
const onEdge = (p: Pt, [a, b]: [Pt, Pt]) => Math.abs(dist(a, p) + dist(p, b) - dist(a, b)) < 1e-6;

const L_ROOM: [number, number][] = [[0, 0], [4000, 0], [4000, 2000], [2000, 2000], [2000, 3500], [0, 3500]];
// a U whose notch is 1.6 m wide (x 7200..8800), 2 m deep
const U_ROOM: [number, number][] = [[6000, 0], [10000, 0], [10000, 3500], [8800, 3500], [8800, 1500], [7200, 1500], [7200, 3500], [6000, 3500]];

describe('grab arrows: one beside every edge, placed from the plan', () => {
  for (const mpp of [6, 10, 20, 40]) {
    it(`L room at ${mpp} mm/px: every arrow on its own edge, no further out than asked, none on another`, () => {
      const items = ring(L_ROOM, mpp);
      const res = placeArrows(items, mpp, PX);
      res.forEach((r, i) => {
        expect(onEdge(r.base, items[i].span)).toBe(true);
        expect(dist(r.base, r.at)).toBeLessThanOrEqual(items[i].outMm + 1e-6);
      });
      // the notch's two arrows (edges 2 and 3) never pass each other; apart unless the room is tiny on screen
      expect(res[2].at.x).toBeGreaterThan(res[3].at.x);
      if (mpp <= 20) expect(dist(res[2].at, res[3].at) / mpp).toBeGreaterThanOrEqual(PX * 0.5);
    });

    it(`U room at ${mpp} mm/px: the notch's side arrows stay on their own half and apart`, () => {
      const items = ring(U_ROOM, mpp);
      const res = placeArrows(items, mpp, PX);
      // edge 4: x = 8800 side pointing -x into the notch; edge 6: x = 7200 side pointing +x
      expect(res[4].at.x).toBeGreaterThanOrEqual(8000 - 1e-6);
      expect(res[6].at.x).toBeLessThanOrEqual(8000 + 1e-6);
      expect(dist(res[4].at, res[6].at) / mpp).toBeGreaterThanOrEqual(PX * 0.8 * Math.min(res[4].scale, res[6].scale) - 1e-6);
      res.forEach((r, i) => expect(onEdge(r.base, items[i].span)).toBe(true));
    });
  }

  // Tai's room in the clip: a step at one corner (1.50 and 1.25 m edges round the inner corner)
  const STEP_ROOM: [number, number][] = [[0, 0], [3000, 0], [3000, 1500], [4250, 1500], [4250, 3000], [0, 3000]];
  /** The arrow's body on the floor (all edges run along x or y here): the dot behind `at` to the tip, its width. */
  const body = (r: { at: Pt; scale: number }, dir: Pt, mpp: number) => {
    const u = PX * mpp * r.scale;
    const ends = [-0.075, 0.5].map((k) => ({ x: r.at.x + dir.x * k * u, y: r.at.y + dir.y * k * u }));
    const w = 0.22 * u;
    const xs = ends.map((p) => p.x), ys = ends.map((p) => p.y);
    return { x0: Math.min(...xs) - (dir.x ? 0 : w), x1: Math.max(...xs) + (dir.x ? 0 : w), y0: Math.min(...ys) - (dir.y ? 0 : w), y1: Math.max(...ys) + (dir.y ? 0 : w) };
  };
  for (const [name, room] of [['L', L_ROOM], ['U', U_ROOM], ['step', STEP_ROOM]] as const)
    it(`${name} room: no two arrows' bodies overlap, from close up to a whole-plan view (6..20 mm/px)`, () => {
      for (let mpp = 6; mpp <= 20; mpp += 0.5) {
        const items = ring([...room], mpp);
        const bs = placeArrows(items, mpp, PX).map((r, i) => body(r, items[i].dir, mpp));
        for (let i = 0; i < bs.length; i++)
          for (let j = i + 1; j < bs.length; j++) {
            const a = bs[i], b = bs[j];
            const overlap = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0;
            expect(overlap, `${name} at ${mpp} mm/px: arrows ${i} and ${j}`).toBe(false);
          }
      }
    });

  it('zooming moves arrows smoothly: a small zoom step, a small move', () => {
    for (const room of [L_ROOM, U_ROOM])
      for (let mpp = 5; mpp < 60; mpp += 0.5) {
        const a = placeArrows(ring(room, mpp), mpp, PX), b = placeArrows(ring(room, mpp + 0.05), mpp + 0.05, PX);
        a.forEach((r, i) => expect(dist(r.at, b[i].at) / mpp).toBeLessThan(2));
      }
  });

  it('a short edge gets a smaller arrow, not none, at its middle', () => {
    const items = ring([[0, 0], [300, 0], [300, 3000], [0, 3000]], 10);
    const [s] = placeArrows(items, 10, PX);
    expect(s.scale).toBeCloseTo(0.55);
    expect(s.base).toEqual({ x: 150, y: 0 });
  });
});
