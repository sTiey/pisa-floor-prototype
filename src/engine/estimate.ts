import { adhesiveSource, groutSource, type FormulaSet } from '../catalog/formula';
import { effectiveRules } from '../catalog/rules';
import type { PackUnit, Product, Supplies, WallSupplyKind } from '../catalog/types';
import { estimateLabor, type FloorState, type LaborLine } from './labor';
import { adhesiveKgPerM2, boxesFor, countTiles, groutKgPerM2, type TileCount } from './quantity';
import type { FloorRegion, Layout, PatternId } from './types';

// ---------------------------------------------------------------------------
// Three-part quote: tiles, setting materials and accessories, estimated labour.

export interface QuoteLine {
  /** `delivery`: the shop's charge to deliver (plan/quote.ts). */
  id: 'tiles' | 'adhesive' | 'grout' | 'skirting' | 'transition' | 'delivery' | WallSupplyKind;
  qty: number;
  unit: PackUnit | 'bag' | 'kg' | 'piece' | 'trip' | 'tube';
  priceThb: number;
  costThb: number;
  /** The quantity comes from a rule of thumb, not from counting. */
  estimate: boolean;
  source?: string;
}

export interface Quote {
  areaM2: number;
  /** Counted from the laid-out tiles (true) or from area x waste % (false). */
  byLayout: boolean;
  count?: TileCount;
  boxes: number;
  purchasedM2: number;
  extraTiles: number;
  wastePercent: number;
  materials: QuoteLine[];
  supplies: QuoteLine[];
  labor: LaborLine[];
  totals: { materials: number; supplies: number; labor: number; all: number };
  costPerM2: number;
  vatIncluded: boolean;
}

/** What prices a quote besides the tile: the shop's numbers for its kind of material, its supplies, its VAT. */
export interface QuoteContext {
  formula: FormulaSet;
  supplies: Supplies;
  vatIncluded: boolean;
}

export interface QuoteOptions {
  jointMm: number;
  sparePercent: number;
  pattern: PatternId;
  angleDeg: number;
}

const isDiagonal = (deg: number) => Math.abs((((deg % 90) + 90) % 90) - 45) < 1;
const boxPrice = (p: Product) => (p.priceUnit === 'box' ? p.priceThb : p.priceThb * p.m2PerBox);

function assemble(
  areaM2: number,
  perimeterM: number,
  skirtingMm: number,
  transitionMm: number,
  boxes: number,
  count: TileCount | undefined,
  extraTiles: number,
  product: Product,
  ctx: QuoteContext,
  site: { floor: FloorState; wet: boolean },
  o: QuoteOptions,
): Quote {
  const r = effectiveRules(product, ctx.formula, ctx.supplies);
  const materials: QuoteLine[] = [
    { id: 'tiles', qty: boxes, unit: 'box', priceThb: boxPrice(product), costThb: boxes * boxPrice(product), estimate: false },
  ];
  const supplies: QuoteLine[] = [];
  const adhesive = r.accessory('adhesive');
  if (adhesive && site.floor !== 'uneven' && site.floor !== 'remove') {
    const bags = Math.max(0, Math.ceil((areaM2 * adhesiveKgPerM2(product.tile, ctx.formula.adhesive)) / (adhesive.bagKg ?? 20) - 1e-9));
    supplies.push({ id: 'adhesive', qty: bags, unit: 'bag', priceThb: adhesive.priceThb, costThb: bags * adhesive.priceThb, estimate: true, source: adhesiveSource(ctx.formula) });
  }
  const grout = r.accessory('grout');
  if (grout && o.jointMm > 0) {
    const kg = Math.max(0, Math.ceil(areaM2 * groutKgPerM2(product.tile, product.thicknessMm, o.jointMm, ctx.formula.groutFactor) - 1e-9));
    supplies.push({ id: 'grout', qty: kg, unit: 'kg', priceThb: grout.priceThb, costThb: kg * grout.priceThb, estimate: true, source: groutSource(ctx.formula) });
  }
  const strip = (id: 'skirting' | 'transition', mm: number) => {
    const a = r.accessory(id);
    if (!a || mm <= 0) return;
    const n = Math.ceil(mm / (a.lengthMm ?? 2400) - 1e-9);
    supplies.push({ id, qty: n, unit: 'piece', priceThb: a.priceThb, costThb: n * a.priceThb, estimate: false });
  };
  strip('skirting', skirtingMm);
  strip('transition', transitionMm);
  const labor = estimateLabor({
    areaM2,
    perimeterM,
    skirtingM: skirtingMm / 1000,
    tile: product.tile,
    rectified: product.rectified,
    pattern: o.pattern,
    angleDeg: o.angleDeg,
    floor: site.floor,
    wet: site.wet,
  }, ctx.formula.labor, ctx.formula.sizes);
  const sum = (l: { costThb: number }[]) => l.reduce((s, x) => s + x.costThb, 0);
  const totals = { materials: sum(materials), supplies: sum(supplies), labor: sum(labor), all: 0 };
  totals.all = totals.materials + totals.supplies + totals.labor;
  const purchasedM2 = boxes * product.m2PerBox;
  return {
    areaM2,
    byLayout: !!count,
    count,
    boxes,
    purchasedM2,
    extraTiles,
    wastePercent: areaM2 > 0 ? ((purchasedM2 - areaM2) / areaM2) * 100 : 0,
    materials,
    supplies,
    labor,
    totals,
    costPerM2: areaM2 > 0 ? totals.all / areaM2 : 0,
    vatIncluded: ctx.vatIncluded,
  };
}

/** Quantities counted from the laid-out tiles. */
export function quoteFromLayout(region: FloorRegion, layout: Layout, product: Product, ctx: QuoteContext, site: { floor: FloorState; wet: boolean }, o: QuoteOptions): Quote {
  const count = countTiles(layout, product.tile, { sparePercent: o.sparePercent, allowRotateOffcut: product.look !== 'wood' });
  const b = boxesFor(count.totalTiles, product);
  return assemble(region.areaMm2 / 1e6, region.perimeterMm / 1000, region.skirtingMm, region.transitionMm, b.boxes, count, b.extraTiles, product, ctx, site, o);
}

/**
 * Only an area is known: boxes = area x (1 + waste for the pattern) x (1 + spare) / m2 per box. Skirting runs the
 * whole perimeter and there is no transition strip unless `edges` says otherwise.
 */
export function quoteFromArea(
  areaM2: number,
  perimeterM: number,
  product: Product,
  ctx: QuoteContext,
  site: { floor: FloorState; wet: boolean },
  o: QuoteOptions,
  edges: { skirtingMm: number; transitionMm: number } = { skirtingMm: perimeterM * 1000, transitionMm: 0 },
): Quote {
  const r = effectiveRules(product, ctx.formula, ctx.supplies);
  // herringbone already carries its own waste at any angle (its 45 degree is the normal way to lay it)
  const waste = r.wastePercent[o.pattern] + (o.pattern !== 'herringbone' && isDiagonal(o.angleDeg) ? r.diagonalExtraWaste : 0);
  const boxes = Math.max(0, Math.ceil((areaM2 * (1 + waste / 100) * (1 + o.sparePercent / 100)) / product.m2PerBox - 1e-9));
  return assemble(areaM2, perimeterM, edges.skirtingMm, edges.transitionMm, boxes, undefined, 0, product, ctx, site, o);
}
