import { perimeter, polygonArea } from './geometry';
import { adhesiveKgPerM2, boxesFor, countTiles, groutKgPerM2, type PackSpec, type TileCount } from './quantity';
import type { Layout, Polygon, TileSize } from './types';

export interface EstimateProduct extends PackSpec {
  tile: TileSize;
  thicknessMm: number;
  allowRotateOffcut: boolean;
}

/** Setting materials as the brand sells them. */
export interface Supplies {
  adhesive: { bagKg: number; priceThb: number };
  grout: { unitKg: number; priceThb: number };
}

export interface SupplyLine {
  kgPerM2: number;
  kg: number;
  units: number;
  costThb: number;
}

export interface Estimate {
  areaM2: number;
  perimeterM: number;
  count: TileCount;
  boxes: number;
  purchasedM2: number;
  extraTiles: number;
  tileCostThb: number;
  adhesive: SupplyLine;
  grout: SupplyLine;
  totalThb: number;
  costPerM2: number;
  /** Tiles bought vs the room's area, in percent. */
  wastePercent: number;
}

function supply(areaM2: number, kgPerM2: number, unitKg: number, priceThb: number): SupplyLine {
  const kg = areaM2 * kgPerM2;
  const units = Math.max(0, Math.ceil(kg / unitKg - 1e-9));
  return { kgPerM2, kg, units, costThb: units * priceThb };
}

export function estimate(
  room: Polygon,
  layout: Layout,
  p: EstimateProduct,
  s: Supplies,
  o: { sparePercent: number; jointMm: number },
): Estimate {
  const areaM2 = polygonArea(room) / 1e6;
  const count = countTiles(layout, p.tile, { sparePercent: o.sparePercent, allowRotateOffcut: p.allowRotateOffcut });
  const b = boxesFor(count.totalTiles, p);
  const adhesive = supply(areaM2, adhesiveKgPerM2(p.tile), s.adhesive.bagKg, s.adhesive.priceThb);
  const grout = supply(areaM2, groutKgPerM2(p.tile, p.thicknessMm, o.jointMm), s.grout.unitKg, s.grout.priceThb);
  const totalThb = b.costThb + adhesive.costThb + grout.costThb;
  const tileM2 = (p.tile.lengthMm * p.tile.widthMm) / 1e6;
  return {
    areaM2,
    perimeterM: perimeter(room) / 1000,
    count,
    boxes: b.boxes,
    purchasedM2: b.purchasedM2,
    extraTiles: b.extraTiles,
    tileCostThb: b.costThb,
    adhesive,
    grout,
    totalThb,
    costPerM2: areaM2 > 0 ? totalThb / areaM2 : 0,
    wastePercent: areaM2 > 0 ? ((b.boxes * p.pcsPerBox * tileM2 - areaM2) / areaM2) * 100 : 0,
  };
}
