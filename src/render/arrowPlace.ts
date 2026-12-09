import type { Pt } from '../engine/types';

/** One edge's grab arrow to place: its edge, the middle it starts from, the way out, and how far out (mm). */
export interface ArrowIn {
  span: [Pt, Pt];
  at: Pt;
  dir: Pt;
  outMm: number;
  active: boolean;
}

/** Where it ends up: the point on its edge it belongs to, where it lies, and its size (1 = full). */
export interface ArrowOut {
  base: Pt;
  at: Pt;
  scale: number;
}

const dot = (a: Pt, b: Pt) => a.x * b.x + a.y * b.y;
const sub = (a: Pt, b: Pt) => ({ x: a.x - b.x, y: a.y - b.y });
const near = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y) < 1;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Every edge keeps an arrow beside it (Tai 2026-12-09: "ลูกศรควรขึ้นทุกฝั่ง" · "ลูกศรเลื่อนมันควรจะอยู่ใกล้ฝั่งของ
 * ตัวเองเสมอ"). Worked out from the plan and the zoom only (`mpp`, mm per screen px), never from where things
 * fall on screen: turning the camera moves no arrow on the floor, and zooming moves them smoothly. (Placing
 * them by screen overlap made them jump about and over each other as the view turned.)
 *
 * - an arrow lies its edge's `outMm` out, never further; across a narrow gap (an edge facing it), no further
 *   than the middle of the gap, so it stays on its own side;
 * - at an inner corner (the next edge rises on the arrow's side) it keeps back from the corner by its own
 *   distance out and its size, so the two arrows there stay apart; on an edge too short for that, it sits
 *   in the middle of what is left;
 * - two arrows facing each other across a gap are set apart along their edges, just enough;
 * - a short edge or a narrow gap gets a smaller arrow (down to 0.55), never none.
 *
 * `px` is the full arrow's length on screen.
 */
export function placeArrows(items: ArrowIn[], mpp: number, px: number): ArrowOut[] {
  const unit = px * mpp; // a full arrow's length on the floor (mm)
  const geo = items.map((it) => {
    const [A, B] = it.span;
    const L = Math.hypot(B.x - A.x, B.y - A.y) || 1;
    return { A, B, L, t: { x: (B.x - A.x) / L, y: (B.y - A.y) / L } };
  });
  const along = (i: number, p: Pt) => dot(sub(p, geo[i].A), geo[i].t);
  // edges facing each other (parallel, arrows pointing at each other, overlapping side by side)
  const facing = (i: number, j: number) => {
    if (dot(items[i].dir, items[j].dir) > -0.99) return false;
    const d = dot(sub(geo[j].A, geo[i].A), items[i].dir);
    if (d <= 0) return false;
    const [p, q] = [along(i, geo[j].A), along(i, geo[j].B)].sort((a, b) => a - b);
    return Math.min(q, geo[i].L) - Math.max(p, 0) > 0;
  };
  const gap = items.map((it, i) =>
    items.reduce((g, _, j) => (j !== i && facing(i, j) ? Math.min(g, dot(sub(geo[j].A, geo[i].A), it.dir)) : g), Infinity),
  );
  // an inner corner at an edge's end: the edge that starts there and runs out on the arrow's side (-1: none)
  const inner = (i: number, end: Pt) =>
    items.findIndex((_, j) => {
      if (j === i) return false;
      const other = near(geo[j].A, end) ? geo[j].B : near(geo[j].B, end) ? geo[j].A : null;
      return !!other && dot(sub(other, end), items[i].dir) > 0;
    });

  // an arrow's size on the floor: the dot it stands on is `at`, its tip H ahead, W either side; M between two
  const M = 0.1 * unit;
  const base = items.map((it, i) => {
    const { L } = geo[i];
    const scale = it.active ? 1 : clamp(Math.min(L / 1.5, gap[i] / 1.2) / unit, 0.55, 1);
    const H = 0.5 * unit * scale, W = 0.24 * unit * scale;
    // across a gap its tip stays on its own half (at least out of the wall, when the gap is that narrow)
    const o = Math.min(it.outMm, Math.max(gap[i] / 2 - H - M / 2, Math.min(it.outMm, 200)));
    return { scale, H, W, cA: inner(i, geo[i].A), cB: inner(i, geo[i].B), o };
  });
  // at an inner corner the neighbour's arrow lies out along this edge: it may reach no further out than this
  // edge leaves room for (past this edge's own arrow), else the two pass each other when zoomed out
  base.forEach((b, i) => {
    for (const j of [b.cA, b.cB]) {
      if (j < 0) continue;
      const room = (b.cA >= 0 && b.cB >= 0 ? geo[i].L / 2 : geo[i].L - b.W) - base[j].H - b.W - M;
      base[j].o = Math.min(base[j].o, Math.max(room, Math.min(base[j].o, 200)));
    }
  });

  const out = items.map((_, i) => {
    const { L } = geo[i];
    const { scale, W, cA, cB, o } = base[i];
    // keep back from an inner corner past the neighbour's arrow, tip and all; else just stay on the edge
    const keep = (j: number) => (j >= 0 ? base[j].o + base[j].H + W + M : W);
    const lo = keep(cA), hi = L - keep(cB);
    // too short to keep clear of its inner corner: as far from that corner as the edge goes (the same spot
    // the clamp gave just before, so nothing jumps); between two inner corners, the middle of what is left
    const s = lo <= hi ? clamp(L / 2, lo, hi) : clamp((cA >= 0) === (cB >= 0) ? (lo + hi) / 2 : cB >= 0 ? lo : hi, 0, L);
    return { s, o, scale, lo: Math.min(lo, s), hi: Math.max(hi, s) };
  });

  // arrows facing each other across a gap whose tips would meet: set side by side along their edges, each
  // moving half; how far eases in as the tips near each other, so nothing jumps
  for (let i = 0; i < items.length; i++)
    for (let j = i + 1; j < items.length; j++) {
      if (!facing(i, j)) continue;
      const meet = base[i].o + base[i].H + base[j].o + base[j].H + M - gap[i];
      if (meet <= 0) continue;
      const need = (base[i].W + base[j].W + M) * clamp(meet / (0.2 * unit), 0, 1);
      const at = (k: number) => dot(geo[k].A, geo[i].t) + out[k].s * dot(geo[k].t, geo[i].t);
      const a = at(j) - at(i);
      const extra = need - Math.abs(a);
      if (extra <= 0) continue;
      const sign = a >= 0 ? 1 : -1;
      out[i].s = clamp(out[i].s - (sign * extra) / 2, out[i].lo, out[i].hi);
      out[j].s = clamp(out[j].s + ((sign * extra) / 2) * dot(geo[i].t, geo[j].t), out[j].lo, out[j].hi);
    }

  return items.map((it, i) => {
    const g = geo[i], { s, o, scale } = out[i];
    const base = { x: g.A.x + g.t.x * s, y: g.A.y + g.t.y * s };
    return { base, at: { x: base.x + it.dir.x * o, y: base.y + it.dir.y * o }, scale };
  });
}
