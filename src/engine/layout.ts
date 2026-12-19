import { FillRule, intersect } from 'clipper2-ts';
import { bbox, clipByConvex, polygonArea, rotate, signedArea } from './geometry';
import { countTiles } from './quantity';
import { fromClip, toClip } from './region';
import type { FloorRegion, Layout, LayoutParams, PatternId, Piece, Polygon, Pt, TileSize } from './types';

/** A tile slot in pattern coordinates: centre, orientation, stable key. */
interface Cell {
  x: number;
  y: number;
  rot: 0 | 90;
  key: number;
}

const SLIVER_MM = 50;
/** Max end-joint offset for tiles with a side over 457 mm (ANSI A108.02 4.3.8: 33% unless the maker says otherwise). */
const LONG_SIDE_FOR_OFFSET_RULE = 457;

/** Deterministic 0..1 random from integers. */
function rand(...n: number[]): number {
  let h = 2166136261;
  for (const v of n) {
    h ^= v | 0;
    h = Math.imul(h, 16777619);
    h ^= h >>> 13;
    h = Math.imul(h, 0x5bd1e995);
    h ^= h >>> 15;
  }
  return (h >>> 0) / 4294967296;
}

function hashKey(...n: number[]): number {
  return Math.floor(rand(...n) * 2 ** 31);
}

const BASKET_JOINT_MM = 2;

export function allowedPatterns(t: TileSize): PatternId[] {
  const ratio = t.lengthMm / t.widthMm;
  const out: PatternId[] = ['straight', 'offset-half', 'offset-third'];
  if (ratio >= 3) out.push('offset-random');
  if (ratio >= 2) out.push('herringbone');
  // basketweave: n tiles side by side, joints included, must match one tile's length; with the
  // usual 2 mm joint a mismatch over 3 mm leaves a visibly wide joint at every block (15 x 90: 10 mm)
  const n = Math.round(ratio);
  const mismatch = n * t.widthMm + (n - 1) * BASKET_JOINT_MM - t.lengthMm;
  if (n >= 2 && Math.abs(ratio - n) <= 0.02 * n && Math.abs(mismatch) <= 3) out.push('basketweave');
  return out;
}

export type PatternWarning = 'offset-over-third';

export function patternWarnings(t: TileSize, pattern: PatternId, longSideMm = LONG_SIDE_FOR_OFFSET_RULE): PatternWarning[] {
  if (pattern === 'offset-half' && t.lengthMm > longSideMm) return ['offset-over-third'];
  return [];
}

function rowShift(pattern: PatternId, j: number, Lp: number): number {
  const m = ((j % 2) + 2) % 2;
  if (pattern === 'offset-half') return m * (Lp / 2);
  if (pattern === 'offset-third') return ((((j % 3) + 3) % 3) * Lp) / 3;
  return 0;
}

/** Random stagger: each row moves at least `min` (200 mm or a third of the tile) from the row below. */
function randomShifts(j0: number, j1: number, Lp: number, seed: number): Map<number, number> {
  const min = Math.min(200, Lp / 3);
  const step = (j: number) => min + rand(seed, j, 17) * (Lp - 2 * min);
  const s = new Map<number, number>([[0, rand(seed, 0, 3) * Lp]]);
  for (let j = 1; j <= j1; j++) s.set(j, (s.get(j - 1)! + step(j)) % Lp);
  for (let j = -1; j >= j0; j--) s.set(j, (((s.get(j + 1)! - step(j + 1)) % Lp) + Lp) % Lp);
  return s;
}

function generateCells(p: LayoutParams, b: ReturnType<typeof bbox>): { cells: Cell[]; rowShifts: number[] } {
  const L = p.tile.lengthMm + p.jointMm;
  const W = p.tile.widthMm + p.jointMm;
  const pad = L + W;
  const x0 = b.minX - pad, x1 = b.maxX + pad, y0 = b.minY - pad, y1 = b.maxY + pad;
  const inside = (c: Cell) => c.x >= x0 && c.x <= x1 && c.y >= y0 && c.y <= y1;
  const cells: Cell[] = [];
  const rowShifts: number[] = [];

  if (p.pattern === 'herringbone') {
    const corners = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]];
    const ks = corners.map(([x, y]) => (x + y) / (2 * W));
    const ms = corners.map(([x, y]) => (x - y) / (2 * L));
    for (let k = Math.floor(Math.min(...ks)) - 1; k <= Math.ceil(Math.max(...ks)) + 1; k++)
      for (let m = Math.floor(Math.min(...ms)) - 1; m <= Math.ceil(Math.max(...ms)) + 1; m++) {
        const ax = k * W + m * L;
        const ay = k * W - m * L;
        const h: Cell = { x: ax + L / 2, y: ay + W / 2, rot: 0, key: hashKey(k, m, 1) };
        const v: Cell = { x: ax + W / 2, y: ay + W + L / 2, rot: 90, key: hashKey(k, m, 2) };
        if (inside(h)) cells.push(h);
        if (inside(v)) cells.push(v);
      }
    return { cells, rowShifts };
  }

  if (p.pattern === 'basketweave') {
    const n = Math.round(p.tile.lengthMm / p.tile.widthMm);
    const B = Math.max(L, n * W);
    for (let i = Math.floor(x0 / B); i <= Math.ceil(x1 / B); i++)
      for (let j = Math.floor(y0 / B); j <= Math.ceil(y1 / B); j++)
        for (let t = 0; t < n; t++) {
          const across = ((i + j) % 2 + 2) % 2 === 0;
          cells.push(
            across
              ? { x: i * B + B / 2, y: j * B + ((t + 0.5) * B) / n, rot: 0, key: hashKey(i, j, t) }
              : { x: i * B + ((t + 0.5) * B) / n, y: j * B + B / 2, rot: 90, key: hashKey(i, j, t) },
          );
        }
    return { cells, rowShifts };
  }

  // Row patterns: straight, offset-half, offset-third, offset-random
  const j0 = Math.floor(y0 / W), j1 = Math.ceil(y1 / W);
  const rnd = p.pattern === 'offset-random' ? randomShifts(j0, j1, L, p.seed ?? 1) : null;
  for (let j = j0; j <= j1; j++) {
    const s = rnd ? rnd.get(j)! : rowShift(p.pattern, j, L);
    const yc = j * W + W / 2;
    if (yc > b.minY && yc - W < b.maxY) rowShifts.push(s);
    for (let i = Math.floor((x0 - s) / L); i <= Math.ceil((x1 - s) / L); i++)
      cells.push({ x: s + i * L + L / 2, y: yc, rot: 0, key: hashKey(i, j, 0) });
  }
  return { cells, rowShifts };
}

function tileRect(c: Pt, t: TileSize, rotDeg: number): Polygon {
  const hl = t.lengthMm / 2, hw = t.widthMm / 2;
  return [
    { x: -hl, y: -hw },
    { x: hl, y: -hw },
    { x: hl, y: hw },
    { x: -hl, y: hw },
  ].map((q) => {
    const r = rotate(q, rotDeg);
    return { x: r.x + c.x, y: r.y + c.y };
  });
}

type Box = ReturnType<typeof bbox>;
const overlaps = (a: Box, b: Box) => a.minX < b.maxX && a.maxX > b.minX && a.minY < b.maxY && a.maxY > b.minY;

/**
 * Lay the pattern with its origin (a joint corner) at `origin` in room coordinates.
 * Every tile crossing the outline, a cut-out or an island goes through clipper, so split pieces and
 * holes come out exact. `exact: false` (the start search only) clips with Sutherland-Hodgman instead:
 * right area and size, but on a room with a notch a tile across the notch comes out as one shape
 * joined by zero-width edges, which draws as stray triangles (Tai's U room, 2026-12-07).
 */
export function layoutAt(room: Polygon, p: LayoutParams, origin: Pt, region?: FloorRegion, exact = true): Layout {
  const th = p.angleDeg;
  const islands = region?.islands ?? [];
  const holes = region?.holes ?? [];
  const coverage = [...room, ...islands.flat()];
  if (coverage.length < 3) return { pieces: [], origin, rowShifts: [] };
  const local = coverage.map((q) => rotate({ x: q.x - origin.x, y: q.y - origin.y }, -th));
  const { cells, rowShifts } = generateCells(p, bbox(local));
  const tileArea = p.tile.lengthMm * p.tile.widthMm;
  const specialBoxes = [...holes, ...islands].map(bbox);
  const floorPaths = [toClip(room), ...islands.map(toClip), ...holes.map((h) => toClip([...h].reverse()))];
  const pieces: Piece[] = [];

  for (const cell of cells) {
    const rc = rotate({ x: cell.x, y: cell.y }, th);
    const c = { x: rc.x + origin.x, y: rc.y + origin.y };
    const rotDeg = th + cell.rot;
    const rect = tileRect(c, p.tile, rotDeg);
    let poly: Polygon = [];
    let extra: Polygon[] | undefined;
    let pieceHoles: Polygon[] | undefined;
    let areaMm2 = 0;
    const rb = bbox(rect);
    let clip = specialBoxes.some((b) => overlaps(b, rb));
    if (!clip) {
      poly = clipByConvex(room, rect);
      areaMm2 = polygonArea(poly);
      clip = exact && areaMm2 >= 1 && areaMm2 < tileArea * (1 - 1e-7);
      // a whole tile is its rectangle: clipping a concave room to it can trace it with a zero-width spike (seed 420)
      if (areaMm2 >= tileArea * (1 - 1e-7)) poly = rect;
    }
    if (clip) {
      const res = intersect([toClip(rect)], floorPaths, FillRule.NonZero).map(fromClip);
      const pos = res.filter((q) => signedArea(q) > 0).sort((a, b) => signedArea(b) - signedArea(a));
      if (!pos.length) continue;
      const neg = res.filter((q) => signedArea(q) < 0);
      poly = pos[0];
      if (pos.length > 1) extra = pos.slice(1);
      if (neg.length) pieceHoles = neg.map((q) => [...q].reverse());
      areaMm2 = res.reduce((s, q) => s + signedArea(q), 0);
    }
    if (areaMm2 < 1) continue;
    const toLocal = (q: Pt) => rotate({ x: q.x - c.x, y: q.y - c.y }, -rotDeg);
    const loc = poly.map(toLocal);
    const full = areaMm2 >= tileArea * (1 - 1e-7) && !pieceHoles && !extra;
    const lb = bbox([...loc, ...(extra ?? []).flat().map(toLocal)]);
    const needU = full ? p.tile.lengthMm : lb.maxX - lb.minX;
    const needV = full ? p.tile.widthMm : lb.maxY - lb.minY;
    pieces.push({
      key: cell.key,
      cx: c.x,
      cy: c.y,
      rotDeg,
      poly,
      local: loc,
      kind: full ? 'full' : 'cut',
      areaMm2,
      needU,
      needV,
      rectCut: !full && !pieceHoles && !extra && Math.abs(areaMm2 - needU * needV) <= 1e-3 * needU * needV,
      sliver: !full && Math.min(needU, needV) < SLIVER_MM,
      ...(pieceHoles ? { holes: pieceHoles } : {}),
      ...(extra ? { extra } : {}),
    });
  }
  return { pieces, origin, rowShifts };
}

function lattice(p: LayoutParams): [Pt, Pt] {
  const L = p.tile.lengthMm + p.jointMm;
  const W = p.tile.widthMm + p.jointMm;
  if (p.pattern === 'herringbone') return [{ x: W, y: W }, { x: L, y: -L }];
  if (p.pattern === 'basketweave') {
    const n = Math.round(p.tile.lengthMm / p.tile.widthMm);
    const B = Math.max(L, n * W);
    return [{ x: B, y: B }, { x: B, y: -B }];
  }
  return [{ x: L, y: 0 }, { x: 0, y: W }];
}

/** Try the corner, the centre and a grid of shifts over one pattern period; keep the fewest slivers, then tiles. */
function autoLayout(room: Polygon, p: LayoutParams): Layout {
  const b = bbox(room);
  const center = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
  const origins: Pt[] = [{ x: b.minX, y: b.minY }, center];
  const [u, v] = lattice(p);
  const N = 8;
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      if (i === 0 && j === 0) continue;
      const t = rotate({ x: (u.x * i + v.x * j) / N, y: (u.y * i + v.y * j) / N }, p.angleDeg);
      origins.push({ x: center.x + t.x, y: center.y + t.y });
    }
  let best: Layout | null = null;
  let bestScore = Infinity;
  for (const o of origins) {
    const l = layoutAt(room, p, o, undefined, false);
    const c = countTiles(l, p.tile, { sparePercent: 0, allowRotateOffcut: true });
    const score = c.slivers * 1e6 + c.tilesNeeded * 1e3 + c.cutPieces;
    if (score < bestScore) {
      bestScore = score;
      best = l;
    }
  }
  return best!;
}

export function layoutRoom(room: Polygon | FloorRegion, p: LayoutParams): Layout {
  const region = Array.isArray(room) ? undefined : room;
  const outer = region ? region.outer : (room as Polygon);
  if (outer.length < 3) return { pieces: [], origin: { x: 0, y: 0 }, rowShifts: [] };
  if (p.origin) return layoutAt(outer, p, p.origin, region);
  if (p.start === 'auto') {
    // search on the outline alone (fast), then lay the chosen start exactly, with the cut-outs
    const best = autoLayout(outer, p);
    return layoutAt(outer, p, best.origin, region);
  }
  const b = bbox(outer);
  const origin = p.start === 'corner' ? { x: b.minX, y: b.minY } : { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
  return layoutAt(outer, p, origin, region);
}
