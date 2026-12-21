import { catalog, setCatalog } from '../catalog/active';
import { demoCatalog } from '../catalog/demo';
import type { FormulaSet } from '../catalog/formula';
import type { ListingRow } from '../catalog/backoffice';
import type { MaterialTypeId, Product, ShopTerms, Supplies } from '../catalog/types';
import { quoteFromArea, type QuoteLine } from '../engine/estimate';
import type { FloorState, LaborLine } from '../engine/labor';
import { jobTerms } from '../engine/terms';
import type { PatternId } from '../engine/types';
import { wallKindOf } from '../catalog/wallKinds';
import { planQuote } from '../plan/quote';
import { box, ceilingOf, newPlan, type Plan } from '../plan/types';
import { layWall, wallGroups } from '../plan/walls';
import type { Dir } from '../project/model';

/*
 * The formulas page's sample quote (Tai 2026-12-14: "still confusing", make the flow and pictures better): one room
 * priced by the shop's values as they stand, through the same engine as a customer's quote, so a value changed shows
 * at once in the money it makes. A job kind picks which lines a real job would add.
 */

export const SAMPLE_ROOM = { widthM: 4, lengthM: 3, doorM: 0.8 };

export type Scenario = 'normal' | 'half' | 'wet' | 'uneven' | 'remove' | 'herringbone' | 'diagonal';

/** The kinds of job that price a material differently: a floor's, a tiled wall's; any other finish goes up one way. */
export function scenariosFor(type: MaterialTypeId): Scenario[] {
  if (type === 'ceramic') return ['normal', 'wet', 'uneven', 'remove', 'herringbone', 'diagonal'];
  return wallKindOf({ materialType: type }) === 'tile' ? ['normal', 'half', 'herringbone', 'diagonal'] : ['normal'];
}

const SITE: Record<Exclude<Scenario, 'half'>, { floor: FloorState; wet: boolean; pattern: PatternId; angleDeg: number }> = {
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

interface SampleInput {
  product: Product;
  formula: FormulaSet;
  supplies: Supplies;
  terms: ShopTerms;
  vatIncluded: boolean;
  scenario: Scenario;
}

const sum = (l: { costThb: number }[]) => l.reduce((s, x) => s + x.costThb, 0);

/** How high the walls of the sample room are tiled when only half is. */
const HALF_MM = 1200;

/**
 * One long wall of the sample room, through the very quote a customer gets (plan/quote.ts). That reads the catalogue
 * the app runs on: this page's values stand in for it while the quote is worked out, and no longer.
 */
function sampleWallQuote(a: SampleInput): SampleQuote {
  const { product, scenario } = a;
  const was = catalog();
  setCatalog({
    shop: { ...demoCatalog.shop, terms: a.terms, vatIncluded: a.vatIncluded },
    brands: [],
    products: [product],
    supplies: a.supplies,
    formulas: { [product.materialType]: a.formula },
    settings: demoCatalog.settings,
  });
  try {
    const tile = wallKindOf(product) === 'tile';
    const dir: Dir = scenario === 'diagonal' ? 'diagonal' : scenario === 'herringbone' || !tile ? 'across' : 'along';
    const finish = { productId: product.id, pattern: scenario === 'herringbone' ? ('herringbone' as const) : ('straight' as const), patternSet: true, dir, start: 'auto' as const, jointMm: product.recommendedJointMm, groutId: a.supplies.groutColors[0]?.id ?? '', sparePercent: a.formula.sparePercent };
    const { widthM, lengthM } = SAMPLE_ROOM;
    const plan: Plan = {
      ...newPlan(),
      openings: [],
      rooms: [{ id: 'r', name: '', poly: box(0, 0, widthM * 1000, lengthM * 1000), obstacles: [], finish: null, site: { wet: false }, walls: [{ edge: 0, fromMm: 0, toMm: scenario === 'half' ? HALF_MM : null, finish }] }],
    };
    const walls = wallGroups(plan, () => product.tile).flatMap((g) => g.parts.map((part) => ({ part, product, layout: layWall(part, product.tile, ceilingOf(plan)) })));
    const q = planQuote(plan, [], [], walls);
    const { deliveryThb, freeDelivery } = jobTerms(sum(q.labor), q.totals.materials + sum(q.supplies.filter((l) => l.id !== 'delivery')), a.terms);
    const supplies: QuoteLine[] = freeDelivery && deliveryThb === 0 ? [...q.supplies, { id: 'delivery', qty: 1, unit: 'trip', priceThb: 0, costThb: 0, estimate: false }] : q.supplies;
    return { areaM2: q.walls.reduce((s, w) => s + w.areaM2, 0), materials: q.materials, supplies, labor: q.labor, totals: q.totals, vatIncluded: a.vatIncluded, freeDelivery };
  } finally {
    setCatalog(was);
  }
}

export function sampleQuote(a: SampleInput): SampleQuote {
  if (a.product.usedOn === 'wall') return sampleWallQuote(a);
  const { widthM, lengthM, doorM } = SAMPLE_ROOM;
  const site = SITE[a.scenario === 'half' ? 'normal' : a.scenario];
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

/** What the sample is made with: one the shop sells of this kind, on sale first; the tile nearest a 60 × 60, or the cheapest pack (one wall takes no 5-gallon can). */
export function sampleProduct(rows: ListingRow[], type: MaterialTypeId): Product | null {
  const kind = rows.filter((r) => r.product.materialType === type);
  const live = kind.filter((r) => r.status === 'live');
  return nearestSample((live.length ? live : kind).map((r) => r.product), type);
}

/** Of these products, the one of the kind a sample is made with (as sampleProduct); the design settings page's from the demo shop. */
export function nearestSample(products: Product[], type: MaterialTypeId): Product | null {
  const off = (p: Product) => (wallKindOf(p) !== 'tile' ? p.priceThb : Math.abs(p.tile.lengthMm - 600) + Math.abs(p.tile.widthMm - 600));
  return products.filter((p) => p.materialType === type).sort((a, b) => off(a) - off(b))[0] ?? null;
}
