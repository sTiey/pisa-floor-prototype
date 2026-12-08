import { brandOf, products } from '../catalog/demo';
import { effectiveRules } from '../catalog/rules';
import { quoteFromLayout, type Quote, type QuoteLine } from '../engine/estimate';
import { estimateLabor, type LaborLine } from '../engine/labor';
import { adhesiveKgPerM2, boxesFor } from '../engine/quantity';
import type { Layout } from '../engine/types';
import type { Finish } from '../project/model';
import { roomAreaMm2 } from './poly';
import { roomShares, roomSkirtingMm, type FloorGroup } from './floors';
import type { Plan } from './types';

/*
 * One quote for the whole unit: tiles, adhesive and grout bought together per product; labour worked
 * out room by room, each on its own existing floor and wet or dry.
 */

export interface RoomQuote {
  roomId: string;
  name: string;
  areaM2: number;
  finish: Finish | null;
  labor: LaborLine[];
  skirtingM: number;
}

export interface PlanQuote {
  rooms: RoomQuote[];
  /** One floor laid in one go (its own counts and waste). */
  floors: { key: string; quote: Quote }[];
  materials: (QuoteLine & { productId: string })[];
  /** Per brand accessory; grout per colour too. */
  supplies: SupplyLine[];
  labor: LaborLine[];
  totals: { materials: number; supplies: number; labor: number; all: number };
  boxesByProduct: Record<string, number>;
  vatIncluded: boolean;
}

export type SupplyLine = QuoteLine & { brandId: string; groutId?: string };

export interface LaidFloor {
  group: FloorGroup;
  layout: Layout;
  angleDeg: number;
}

const sum = (l: { costThb: number }[]) => l.reduce((s, x) => s + x.costThb, 0);
const productOf = (id: string) => products.find((p) => p.id === id) ?? products[0];
const needsAdhesive = (floor: string) => floor !== 'uneven' && floor !== 'remove';

export function planQuote(plan: Plan, floors: LaidFloor[]): PlanQuote {
  const rooms: RoomQuote[] = [];
  const floorQuotes: PlanQuote['floors'] = [];
  const tilesByProduct = new Map<string, number>();
  const supplies = new Map<string, SupplyLine>();
  const addSupply = (l: SupplyLine) => {
    const k = `${l.brandId}:${l.id}:${l.priceThb}:${l.groutId ?? ''}`;
    const was = supplies.get(k);
    supplies.set(k, was ? { ...was, qty: was.qty + l.qty, costThb: was.costThb + l.costThb } : { ...l });
  };

  for (const { group, layout, angleDeg } of floors) {
    const f = group.finish;
    const product = productOf(f.productId), brand = brandOf(product);
    const o = { jointMm: f.jointMm, sparePercent: f.sparePercent, pattern: f.pattern, angleDeg };
    const q = quoteFromLayout(group.region, layout, product, brand, { floor: 'flat', wet: false }, o);
    floorQuotes.push({ key: group.key, quote: q });
    tilesByProduct.set(product.id, (tilesByProduct.get(product.id) ?? 0) + (q.count?.totalTiles ?? 0));
    const shares = roomShares(group, layout, plan);
    // pieces leave out the joints: share the floor's whole area out in proportion
    const laid = [...shares.values()].reduce((s, x) => s + x.areaMm2, 0);
    let adhesiveM2 = 0;
    for (const id of group.roomIds) {
      const r = plan.rooms.find((x) => x.id === id)!;
      const floor = r.site.floor ?? plan.floorState;
      const areaM2 = laid > 0 ? ((shares.get(id)?.areaMm2 ?? 0) / laid) * (group.region.areaMm2 / 1e6) : 0;
      if (needsAdhesive(floor)) adhesiveM2 += areaM2;
      const skirtingMm = roomSkirtingMm(plan, id);
      const labor = estimateLabor({
        areaM2,
        perimeterM: [r.poly, ...(r.holes ?? [])].reduce((t, q) => t + polygonPerimeterM(q), 0),
        skirtingM: skirtingMm / 1000,
        tile: product.tile,
        rectified: product.rectified,
        pattern: f.pattern,
        angleDeg,
        floor,
        wet: r.site.wet,
      });
      rooms.push({ roomId: id, name: r.name, areaM2, finish: r.finish, labor, skirtingM: skirtingMm / 1000 });
    }
    for (const l of q.supplies) {
      const tag = { brandId: brand.id, ...(l.id === 'grout' ? { groutId: f.groutId } : {}) };
      if (l.id !== 'adhesive') addSupply({ ...l, ...tag });
      else {
        // rooms set on sand and cement need no tile adhesive
        const bagKg = effectiveRules(product, brand).accessory('adhesive')?.bagKg ?? 20;
        const bags = Math.max(0, Math.ceil((adhesiveM2 * adhesiveKgPerM2(product.tile)) / bagKg - 1e-9));
        if (bags > 0) addSupply({ ...l, ...tag, qty: bags, costThb: bags * l.priceThb });
      }
    }
  }
  for (const r of plan.rooms)
    if (!r.finish) rooms.push({ roomId: r.id, name: r.name, areaM2: roomAreaMm2(r) / 1e6, finish: null, labor: [], skirtingM: 0 });
  rooms.sort((a, b) => plan.rooms.findIndex((r) => r.id === a.roomId) - plan.rooms.findIndex((r) => r.id === b.roomId));

  const boxesByProduct: Record<string, number> = {};
  const materials: PlanQuote['materials'] = [];
  for (const [id, tiles] of tilesByProduct) {
    const product = productOf(id);
    const boxes = boxesFor(tiles, product).boxes;
    const price = product.priceUnit === 'box' ? product.priceThb : product.priceThb * product.m2PerBox;
    boxesByProduct[id] = boxes;
    materials.push({ id: 'tiles', productId: id, qty: boxes, unit: 'box', priceThb: price, costThb: boxes * price, estimate: false });
  }
  const supplyLines = [...supplies.values()];
  const labor = rooms.flatMap((r) => r.labor);
  const totals = { materials: sum(materials), supplies: sum(supplyLines), labor: sum(labor), all: 0 };
  totals.all = totals.materials + totals.supplies + totals.labor;
  return { rooms, floors: floorQuotes, materials, supplies: supplyLines, labor, totals, boxesByProduct, vatIncluded: floorQuotes.every((f) => f.quote.vatIncluded) };
}

function polygonPerimeterM(p: { x: number; y: number }[]): number {
  return p.reduce((s, a, i) => s + Math.hypot(p[(i + 1) % p.length].x - a.x, p[(i + 1) % p.length].y - a.y), 0) / 1000;
}
