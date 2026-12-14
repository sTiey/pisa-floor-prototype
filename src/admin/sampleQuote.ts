import type { FormulaSet } from '../catalog/formula';
import type { ListingRow } from '../catalog/backoffice';
import type { MaterialTypeId, Product, ShopTerms, Supplies } from '../catalog/types';
import { quoteFromArea, type QuoteLine } from '../engine/estimate';
import type { FloorState, LaborLine } from '../engine/labor';
import { jobTerms } from '../engine/terms';
import type { PatternId } from '../engine/types';

/*
 * The formulas page's sample quote (Tai 2026-12-14: "still confusing", make the flow and pictures better): one room
 * priced by the shop's values as they stand, through the same engine as a customer's quote, so a value changed shows
 * at once in the money it makes. A job kind picks which lines a real job would add.
 */

export const SAMPLE_ROOM = { widthM: 4, lengthM: 3, doorM: 0.8 };

export type Scenario = 'normal' | 'wet' | 'uneven' | 'remove' | 'herringbone' | 'diagonal';
export const SCENARIOS: Scenario[] = ['normal', 'wet', 'uneven', 'remove', 'herringbone', 'diagonal'];

const SITE: Record<Scenario, { floor: FloorState; wet: boolean; pattern: PatternId; angleDeg: number }> = {
  normal: { floor: 'flat', wet: false, pattern: 'straight', angleDeg: 0 },
  wet: { floor: 'flat', wet: true, pattern: 'straight', angleDeg: 0 },
  uneven: { floor: 'uneven', wet: false, pattern: 'straight', angleDeg: 0 },
  remove: { floor: 'remove', wet: false, pattern: 'straight', angleDeg: 0 },
  herringbone: { floor: 'flat', wet: false, pattern: 'herringbone', angleDeg: 45 },
  diagonal: { floor: 'flat', wet: false, pattern: 'straight', angleDeg: 45 },
};

export interface SampleQuote {
  areaM2: number;
  materials: QuoteLine[];
  supplies: QuoteLine[];
  labor: LaborLine[];
  totals: { materials: number; supplies: number; labor: number; all: number };
  vatIncluded: boolean;
  /** The goods reached the shop's free-delivery amount: its delivery line is there at ฿0. */
  freeDelivery: boolean;
}

export function sampleQuote(a: { product: Product; formula: FormulaSet; supplies: Supplies; terms: ShopTerms; vatIncluded: boolean; scenario: Scenario }): SampleQuote {
  const { widthM, lengthM, doorM } = SAMPLE_ROOM;
  const site = SITE[a.scenario];
  const perimeterM = 2 * (widthM + lengthM);
  // a wet room has no skirting (its walls are tiled); its door opens onto another floor: one transition strip
  const edges = { skirtingMm: site.wet ? 0 : (perimeterM - doorM) * 1000, transitionMm: doorM * 1000 };
  const q = quoteFromArea(
    widthM * lengthM,
    perimeterM,
    a.product,
    { formula: a.formula, supplies: a.supplies, vatIncluded: a.vatIncluded },
    { floor: site.floor, wet: site.wet },
    { jointMm: a.product.recommendedJointMm, sparePercent: a.formula.sparePercent, pattern: site.pattern, angleDeg: site.angleDeg },
    edges,
  );
  const sum = (l: { costThb: number }[]) => l.reduce((s, x) => s + x.costThb, 0);
  const labor = [...q.labor];
  const supplies = [...q.supplies];
  const job = jobTerms(sum(labor), sum(q.materials) + sum(supplies), a.terms);
  if (job.minimumTopThb > 0) labor.push({ id: 'minimum', qty: 1, unit: 'job', rateThb: job.minimumTopThb, costThb: job.minimumTopThb, source: '', seen: '' });
  // free delivery stays a line at ฿0 (a line that vanished read as delivery being broken, UX review 2026-12-14)
  if (job.deliveryThb > 0 || job.freeDelivery) supplies.push({ id: 'delivery', qty: 1, unit: 'trip', priceThb: job.deliveryThb, costThb: job.deliveryThb, estimate: false });
  const totals = { materials: sum(q.materials), supplies: sum(supplies), labor: sum(labor), all: 0 };
  totals.all = totals.materials + totals.supplies + totals.labor;
  return { areaM2: q.areaM2, materials: q.materials, supplies, labor, totals, vatIncluded: a.vatIncluded, freeDelivery: job.freeDelivery };
}

/** The tile the sample is laid with: one the shop sells of this kind, on sale first, nearest a 60 × 60. */
export function sampleProduct(rows: ListingRow[], type: MaterialTypeId): Product | null {
  const kind = rows.filter((r) => r.product.materialType === type);
  const live = kind.filter((r) => r.status === 'live');
  const off = (p: Product) => Math.abs(p.tile.lengthMm - 600) + Math.abs(p.tile.widthMm - 600);
  return (live.length ? live : kind).map((r) => r.product).sort((a, b) => off(a) - off(b))[0] ?? null;
}
