/**
 * Numbers from a tap map: what a tap lands on, sampled every `step` px over the screen (the tap audit
 * builds it in the page, `src/dev/tapProbe.ts`). Pure, so it is tested here.
 */

/** Cell (i, j) holds an index into `ids`: the target a tap at x = i*step + step/2, y = j*step + step/2 lands on. */
export interface HitMap {
  w: number;
  h: number;
  step: number;
  cells: Int32Array;
  ids: string[];
}

/** Off the screen: a finger aimed near the edge can land past it. */
export const OFF = -1;

const cols = (m: HitMap) => Math.ceil(m.w / m.step);
const rows = (m: HitMap) => Math.ceil(m.h / m.step);

/** How much of the screen a tap on this target lands on (px²). */
export function areaPx(m: HitMap, id: number): number {
  let n = 0;
  for (const c of m.cells) if (c === id) n++;
  return n * m.step * m.step;
}

/** Squared distance transform along one line (Felzenszwalb & Huttenlocher): f holds 0 or Infinity. */
function edt1(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array) {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    if (f[q] === Infinity) continue;
    if (f[v[k]] === Infinity) {
      v[k] = q;
      continue;
    }
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = f[v[k]] === Infinity ? Infinity : (q - v[k]) * (q - v[k]) + f[v[k]];
  }
}

/**
 * The widest finger-free circle inside the target's tap area: twice the distance from its deepest cell to
 * the nearest cell that is not the target (the screen's edge counts: a finger cannot land past it), less
 * half a cell each side, so a cell-aligned square n cells wide measures within a step of n·step. 0 if none.
 */
export function inscribedPx(m: HitMap, id: number): number {
  const cw = cols(m), ch = rows(m);
  // a border of not-the-target cells all round: the screen's edge
  const W = cw + 2, H = ch + 2;
  const g = new Float64Array(W * H);
  let any = false;
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const inside = i > 0 && j > 0 && i <= cw && j <= ch && m.cells[(j - 1) * cw + (i - 1)] === id;
      g[j * W + i] = inside ? Infinity : 0;
      any ||= inside;
    }
  if (!any) return 0;
  const n = Math.max(W, H);
  const f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let i = 0; i < W; i++) {
    for (let j = 0; j < H; j++) f[j] = g[j * W + i];
    edt1(f, H, d, v, z);
    for (let j = 0; j < H; j++) g[j * W + i] = d[j];
  }
  let best = 0;
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) f[i] = g[j * W + i];
    edt1(f, W, d, v, z);
    for (let i = 0; i < W; i++) best = Math.max(best, d[i]);
  }
  return Math.max(0, 2 * Math.sqrt(best) - 1) * m.step;
}

/**
 * Where a finger aimed at `aim` lands: its touch points spread as a round Gaussian of `sigmaPx` per axis,
 * cut at 3 sigma; the share of that spread over each target (OFF: past the screen), summing to 1.
 */
export function hitShares(m: HitMap, aim: { x: number; y: number }, sigmaPx: number): Map<number, number> {
  const cw = cols(m), ch = rows(m), s = m.step, r = 3 * sigmaPx;
  const out = new Map<number, number>();
  let total = 0;
  const i0 = Math.floor((aim.x - r) / s), i1 = Math.ceil((aim.x + r) / s);
  const j0 = Math.floor((aim.y - r) / s), j1 = Math.ceil((aim.y + r) / s);
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const dx = i * s + s / 2 - aim.x, dy = j * s + s / 2 - aim.y, d2 = dx * dx + dy * dy;
      if (d2 > r * r) continue;
      const w = Math.exp(-d2 / (2 * sigmaPx * sigmaPx));
      const id = i >= 0 && j >= 0 && i < cw && j < ch ? m.cells[j * cw + i] : OFF;
      out.set(id, (out.get(id) ?? 0) + w);
      total += w;
    }
  for (const [k, w] of out) out.set(k, w / total);
  return out;
}
