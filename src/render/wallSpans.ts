import type { Door, Polygon } from '../engine/types';

/** A solid stretch of wall `wall` (index into the outline), from `from` to `to` mm along it. */
export interface Span {
  wall: number;
  from: number;
  to: number;
}

/** For every wall of the outline, the stretches left solid once its doors are cut out (doors clamped onto the wall). */
export function wallSpans(outline: Polygon, doors: Door[]): Span[][] {
  const n = outline.length;
  return outline.map((a, i) => {
    const b = outline[(i + 1) % n];
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    const openings = doors
      .filter((d) => ((d.edge % n) + n) % n === i)
      .map((d) => {
        const w = Math.min(Math.max(d.widthMm, 0), L);
        const s0 = Math.min(Math.max(d.offsetMm, 0), L - w);
        return [s0, s0 + w] as const;
      })
      .sort((p, q) => p[0] - q[0]);
    const out: Span[] = [];
    let t = 0;
    for (const [s0, s1] of [...openings, [L, L] as const]) {
      if (s0 > t) out.push({ wall: i, from: t, to: s0 });
      t = Math.max(t, s1);
    }
    return out;
  });
}
