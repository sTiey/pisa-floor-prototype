import type { Layout, TileSize } from './types';

export interface CountOptions {
  /** Extra tiles for breakage and later repairs, on top of what the layout uses. */
  sparePercent: number;
  /** Offcuts may be turned 90 degrees (not for wood grain or directional prints). */
  allowRotateOffcut: boolean;
  kerfMm?: number;
  /** A piece cut against a wall may be this much short: the edge gap hides under the skirting. */
  wallToleranceMm?: number;
  /** Offcuts smaller than this are thrown away. */
  minOffcutMm?: number;
}

export interface TileCount {
  fullTiles: number;
  cutPieces: number;
  /** New tiles opened to make the cut pieces. */
  tilesForCuts: number;
  /** Cut pieces made from an earlier offcut instead of a new tile. */
  reusedPieces: number;
  slivers: number;
  tilesNeeded: number;
  spareTiles: number;
  totalTiles: number;
}

interface Rect {
  u: number;
  v: number;
}

export function countTiles(layout: Layout, tile: TileSize, o: CountOptions): TileCount {
  const kerf = o.kerfMm ?? 3;
  const tol = o.wallToleranceMm ?? 5;
  const minOff = o.minOffcutMm ?? 50;
  const L = tile.lengthMm;
  const W = tile.widthMm;

  const full = layout.pieces.filter((p) => p.kind === 'full').length;
  const cuts = layout.pieces.filter((p) => p.kind === 'cut');
  const needs: Rect[] = cuts
    .map((p) => ({
      u: p.needU < L - 0.5 ? Math.max(1, p.needU - tol) : L,
      v: p.needV < W - 0.5 ? Math.max(1, p.needV - tol) : W,
    }))
    .sort((a, b) => b.u * b.v - a.u * a.v);

  const pool: Rect[] = [];
  let tilesForCuts = 0;
  let reused = 0;

  const fits = (r: Rect, n: Rect) => r.u >= n.u && r.v >= n.v;
  const split = (r: Rect, n: Rect) => {
    // Guillotine: keep the split whose largest leftover is bigger.
    const a = [{ u: r.u - n.u - kerf, v: r.v }, { u: n.u, v: r.v - n.v - kerf }];
    const b = [{ u: r.u - n.u - kerf, v: n.v }, { u: r.u, v: r.v - n.v - kerf }];
    const big = (s: Rect[]) => Math.max(...s.map((x) => Math.max(0, x.u) * Math.max(0, x.v)));
    for (const x of big(a) >= big(b) ? a : b) if (x.u >= minOff && x.v >= minOff) pool.push(x);
  };

  for (const n of needs) {
    let bestI = -1;
    let rotated = false;
    for (let i = 0; i < pool.length; i++) {
      const r = pool[i];
      const area = r.u * r.v;
      const ok = fits(r, n);
      const okRot = o.allowRotateOffcut && fits(r, { u: n.v, v: n.u });
      if ((ok || okRot) && (bestI < 0 || area < pool[bestI].u * pool[bestI].v)) {
        bestI = i;
        rotated = !ok;
      }
    }
    if (bestI >= 0) {
      const r = pool.splice(bestI, 1)[0];
      reused++;
      split(r, rotated ? { u: n.v, v: n.u } : n);
    } else {
      tilesForCuts++;
      split({ u: L, v: W }, n);
    }
  }

  const tilesNeeded = full + tilesForCuts;
  const totalTiles = Math.ceil(tilesNeeded * (1 + o.sparePercent / 100) - 1e-9);
  return {
    fullTiles: full,
    cutPieces: cuts.length,
    tilesForCuts,
    reusedPieces: reused,
    slivers: cuts.filter((p) => p.sliver).length,
    tilesNeeded,
    spareTiles: totalTiles - tilesNeeded,
    totalTiles,
  };
}

export interface PackSpec {
  pcsPerBox: number;
  m2PerBox: number;
  priceThb: number;
  priceUnit: 'box' | 'm2';
}

export function boxesFor(totalTiles: number, pack: PackSpec) {
  const boxes = Math.ceil(totalTiles / pack.pcsPerBox);
  const purchasedM2 = boxes * pack.m2PerBox;
  return {
    boxes,
    purchasedM2,
    extraTiles: boxes * pack.pcsPerBox - totalTiles,
    costThb: pack.priceUnit === 'box' ? boxes * pack.priceThb : purchasedM2 * pack.priceThb,
  };
}

/** The Sika table's factor; SP may set its own (catalog/formula.ts). */
export const GROUT_FACTOR = 1.7;

/** Grout use from the Sika tile-grout table: (L+W)/(L*W) x joint x depth x factor kg/m2 (mm in, kg/m2 out). */
export function groutKgPerM2(t: TileSize, thicknessMm: number, jointMm: number, factor = GROUT_FACTOR): number {
  const L = t.lengthMm, W = t.widthMm;
  return ((L + W) / (L * W)) * jointMm * thicknessMm * factor;
}

/** Adhesive for tiles up to a length (the last band: any longer). */
export interface AdhesiveBand {
  upToMm: number | null;
  kg: number;
}

export const ADHESIVE_BANDS: AdhesiveBand[] = [
  { upToMm: 300, kg: 3 },
  { upToMm: 600, kg: 4 },
  { upToMm: null, kg: 5 },
];

/**
 * Tile adhesive, kg/m2, by the tile's long side: small tiles on a 6 mm notch, 60 cm on 8-10 mm,
 * larger on 10-12 mm with back-buttering. Matches the 4-7 m2 per 20 kg bag range printed by Weber.
 */
export function adhesiveKgPerM2(t: TileSize, bands: AdhesiveBand[] = ADHESIVE_BANDS): number {
  return (bands.find((b) => b.upToMm === null || t.lengthMm <= b.upToMm) ?? bands[bands.length - 1]).kg;
}
