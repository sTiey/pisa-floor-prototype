import type { Obstacle } from '../engine/types';

/** Put an obstacle's front-left corner at (x, y) mm, snapped to whole centimetres and kept inside the room's box. */
export function moveWithin(o: Obstacle, x: number, y: number, box: { minX: number; maxX: number; minY: number; maxY: number }): Obstacle {
  const snap = (v: number) => Math.round(v / 10) * 10;
  const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));
  return { ...o, x: clamp(snap(x), box.minX, box.maxX - o.w), y: clamp(snap(y), box.minY, box.maxY - o.d) };
}
