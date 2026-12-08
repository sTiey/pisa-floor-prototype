/*
 * Where a floating card goes on screen. Pure: the card component measures, this decides.
 * A card sits on one straight side of what it belongs to (the way out first, else beside it), may slide
 * sideways to stay on screen as long as its tail still reaches its anchor, and is never pushed back over
 * the anchor. A room's card rides above the room's pin (`roomAnchor`, shown as a dot on the floor) with its
 * tail on it, like every other card. The side it had is kept while it still fits, so a moving view
 * never makes it jump.
 */

import type { Pt } from '../engine/types';
import { onFloor } from '../plan/poly';

export type Side = 'right' | 'left' | 'below' | 'above';
/** A point on screen (px in the view) and the screen direction that leads out from it (0,0: none). */
export interface Anchor {
  x: number;
  y: number;
  dx: number;
  dy: number;
}
export interface CardSpot {
  x: number;
  y: number;
  side: Side;
  /** Where the tail sits along the card's side facing the anchor (px from its start). */
  tail: number;
}

export const GAP_PX = 28; // from the anchor to the card's near side: the tail spans it
export const MARGIN_PX = 8;
export const TAIL_PX = 16; // the tail keeps this far from the card's corners

/**
 * Where a room's card is pinned: the point of its floor deepest inside (farthest from every wall and
 * hole), found once on the plan, so it stays inside an L or a U and does not drift as the view turns.
 */
export function roomAnchor(poly: Pt[], holes: Pt[][]): Pt {
  const rings = [poly, ...holes];
  const xs = poly.map((p) => p.x), ys = poly.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const gap = (q: Pt) =>
    Math.min(
      ...rings.flatMap((r) =>
        r.map((a, i) => {
          const b = r[(i + 1) % r.length];
          const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy || 1;
          const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / L2));
          return Math.hypot(a.x + dx * t - q.x, a.y + dy * t - q.y);
        }),
      ),
    );
  let best = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, depth = -1;
  const N = 24;
  for (let i = 0; i <= N; i++)
    for (let j = 0; j <= N; j++) {
      const q = { x: x0 + ((x1 - x0) * i) / N, y: y0 + ((y1 - y0) * j) / N };
      if (!onFloor(q, { poly, holes })) continue;
      const d = gap(q);
      if (d > depth) [best, depth] = [q, d];
    }
  return best;
}

export function placeCard(o: {
  at: Anchor | null;
  card: { w: number; h: number };
  view: { W: number; H: number; top: number; bottom: number };
  /** Where the card was: kept while it still holds (a room card's place in or out, a side). */
  keep?: Side | null;
}): CardSpot | null {
  const { card, view } = o;
  const at = o.at;
  if (!at) return null;
  const { w, h } = card;
  const top = view.top + MARGIN_PX, bottom = view.H - view.bottom - MARGIN_PX;
  const clampX = (x: number) => Math.max(MARGIN_PX, Math.min(view.W - w - MARGIN_PX, x));
  const clampY = (y: number) => Math.max(top, Math.min(bottom - h, y));
  const keep = o.keep ?? null;
  const a = at;
  const spot = (s: Side) => {
    const across = s === 'right' || s === 'left';
    const x0 = s === 'right' ? a.x + GAP_PX : s === 'left' ? a.x - GAP_PX - w : a.x - w / 2;
    const y0 = s === 'below' ? a.y + GAP_PX : s === 'above' ? a.y - GAP_PX - h : a.y - h / 2;
    const x = clampX(x0), y = clampY(y0);
    const back = across ? Math.abs(x - x0) : Math.abs(y - y0);
    const tail = across ? a.y - y : a.x - x;
    const reach = tail >= TAIL_PX && tail <= (across ? h : w) - TAIL_PX;
    return { side: s, x, y, tail, fits: back < 1 && reach, push: back * 4 + Math.hypot(x - x0, y - y0) };
  };
  let pick = keep ? spot(keep) : null;
  if (!pick || !pick.fits) {
    const out: Side = Math.abs(a.dx) >= Math.abs(a.dy) ? (a.dx > 0 ? 'right' : 'left') : a.dy > 0 ? 'below' : 'above';
    const order: Side[] = out === 'right' || out === 'left' ? [out, 'below', 'above', out === 'right' ? 'left' : 'right'] : [out, 'right', 'left', out === 'below' ? 'above' : 'below'];
    const tries = order.map(spot);
    pick = tries.find((t) => t.fits) ?? tries.reduce((m, t) => (t.push < m.push ? t : m));
  }
  const across = pick.side === 'right' || pick.side === 'left';
  return { side: pick.side, x: pick.x, y: pick.y, tail: Math.max(TAIL_PX, Math.min((across ? h : w) - TAIL_PX, pick.tail)) };
}
