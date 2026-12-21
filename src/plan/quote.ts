import { catalog, formulaOf, productOf, rulesOf } from '../catalog/active';
import type { Product } from '../catalog/types';
import { quoteFromLayout, type Quote, type QuoteContext, type QuoteLine } from '../engine/estimate';
import { jobTerms } from '../engine/terms';
import { estimateLabor, type LaborLine } from '../engine/labor';
import { adhesiveKgPerM2, boxesFor } from '../engine/quantity';
import type { FloorRegion, Layout } from '../engine/types';
import type { Finish } from '../project/model';
import { T } from '../text';
import { roomAreaMm2 } from './poly';
import { roomShares, roomSkirtingMm, type FloorGroup } from './floors';
import { mergedLayout, type StairFloor } from './stairs';
import type { Plan } from './types';
import { coveredFootMm, wallWork, type LaidWall, type WallQuote } from './wallQuote';

/*
 * One quote for the whole unit: tiles, adhesive and grout bought together per product; labour worked
 * out room by room, each on its own existing floor and wet or dry. The walls (wallQuote.ts) join the same buying.
 */

export interface RoomQuote {
  /** A room's id; a stair's is `stair:<its id>`. */
  roomId: string;
  name: string;
  areaM2: number;
  finish: Finish | null;
  labor: LaborLine[];
  skirtingM: number;
  /** A stair's treads and landings: the room it stands in (listed after it). */
  stairIn?: string;
}

/** A tiled stair with its steps laid (plan/stairs.ts): drawn and counted from the same layouts. */
export interface LaidStair {
  floor: StairFloor;
  layouts: Layout[];
}

export interface PlanQuote {
  rooms: RoomQuote[];
  /** One floor laid in one go (its own counts and waste). */
  floors: { key: string; quote: Quote }[];
  /** The walls, a room's with one finish together, in the rooms' order. */
  walls: WallQuote[];
  materials: (QuoteLine & { productId: string })[];
  /** Per accessory of the shop; grout per colour too. */
  supplies: SupplyLine[];
  /** All of it: the rooms', their walls' and the job's. */
  labor: LaborLine[];
  /** Charged on the whole job: hanging wallpaper, the top-up to the shop's minimum. */
  jobLabor: LaborLine[];
  totals: { materials: number; supplies: number; labor: number; all: number };
  boxesByProduct: Record<string, number>;
  vatIncluded: boolean;
}

/** The work of a room's walls, every finish on them. */
export const wallLabor = (q: PlanQuote, roomId: string): LaborLine[] => q.walls.filter((w) => w.roomId === roomId).flatMap((w) => w.labor);

export type SupplyLine = QuoteLine & { groutId?: string };

export interface LaidFloor {
  group: FloorGroup;
  layout: Layout;
  angleDeg: number;
}

const sum = (l: { costThb: number }[]) => l.reduce((s, x) => s + x.costThb, 0);
const ctxOf = (p: Product): QuoteContext => ({ formula: formulaOf(p), supplies: catalog().supplies, vatIncluded: catalog().shop.vatIncluded });
const needsAdhesive = (floor: string) => floor !== 'uneven' && floor !== 'remove';

export function planQuote(plan: Plan, floors: LaidFloor[], stairs: LaidStair[] = [], walls: LaidWall[] = []): PlanQuote {
  const rooms: RoomQuote[] = [];
  const floorQuotes: PlanQuote['floors'] = [];
  const tilesByProduct = new Map<string, number>();
  const supplies = new Map<string, SupplyLine>();
  const addSupply = (l: SupplyLine) => {
    const k = `${l.id}:${l.priceThb}:${l.groutId ?? ''}`;
    const was = supplies.get(k);
    supplies.set(k, was ? { ...was, qty: was.qty + l.qty, costThb: was.costThb + l.costThb } : { ...l });
  };

  for (const { group, layout, angleDeg } of floors) {
    const f = group.finish;
    const product = productOf(f.productId);
    const o = { jointMm: f.jointMm, sparePercent: f.sparePercent, pattern: f.pattern, angleDeg };
    // no skirting along a wall tiled or boarded from the floor
    const skirtingOf = (id: string) => Math.max(0, roomSkirtingMm(plan, id) - coveredFootMm(walls, id));
    const bare = group.roomIds.reduce((s, id) => s + roomSkirtingMm(plan, id) - skirtingOf(id), 0);
    const region = bare > 0 ? { ...group.region, skirtingMm: Math.max(0, group.region.skirtingMm - bare) } : group.region;
    const q = quoteFromLayout(region, layout, product, ctxOf(product), { floor: 'flat', wet: false }, o);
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
      const skirtingMm = skirtingOf(id);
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
      }, formulaOf(product).labor, formulaOf(product).sizes);
      rooms.push({ roomId: id, name: r.name, areaM2, finish: r.finish, labor, skirtingM: skirtingMm / 1000 });
    }
    for (const l of q.supplies) {
      const tag = l.id === 'grout' ? { groutId: f.groutId } : {};
      if (l.id !== 'adhesive') addSupply({ ...l, ...tag });
      else {
        // rooms set on sand and cement need no tile adhesive
        const bagKg = rulesOf(product).accessory('adhesive')?.bagKg ?? 20;
        const bags = Math.max(0, Math.ceil((adhesiveM2 * adhesiveKgPerM2(product.tile, formulaOf(product).adhesive)) / bagKg - 1e-9));
        if (bags > 0) addSupply({ ...l, ...tag, qty: bags, costThb: bags * l.priceThb });
      }
    }
  }
  // a stair's treads and landings: their tiles with the same product's (bought together), their own
  // adhesive, grout and labour. New concrete true to level: set on tile adhesive, laid at a dry floor's rate
  // (no published rate for tiling stairs was found, 2026-12-09)
  for (const { floor: sf, layouts } of stairs) {
    const f = sf.finish;
    const product = productOf(f.productId);
    const areaMm2 = sf.steps.reduce((t, s) => t + s.region.areaMm2, 0);
    const region: FloorRegion = { outer: [], holes: [], islands: [], areaMm2, perimeterMm: sf.steps.reduce((t, s) => t + s.region.perimeterMm, 0), skirtingMm: 0, transitions: 0, transitionMm: 0 };
    const q = quoteFromLayout(region, mergedLayout(layouts), product, ctxOf(product), { floor: 'flat', wet: false }, { jointMm: f.jointMm, sparePercent: f.sparePercent, pattern: 'straight', angleDeg: 0 });
    floorQuotes.push({ key: `stair:${sf.obstacleId}`, quote: q });
    tilesByProduct.set(product.id, (tilesByProduct.get(product.id) ?? 0) + (q.count?.totalTiles ?? 0));
    for (const l of q.supplies) addSupply({ ...l, ...(l.id === 'grout' ? { groutId: f.groutId } : {}) });
    const host = plan.rooms.find((r) => r.id === sf.roomId);
    rooms.push({ roomId: `stair:${sf.obstacleId}`, name: T.stairIn(host?.name ?? ''), areaM2: areaMm2 / 1e6, finish: f, labor: q.labor, skirtingM: 0, stairIn: sf.roomId });
  }
  for (const r of plan.rooms)
    if (!r.finish) rooms.push({ roomId: r.id, name: r.name, areaM2: roomAreaMm2(r) / 1e6, finish: null, labor: [], skirtingM: 0 });
  // in plan order, a stair right after its room
  const at = (q: RoomQuote) => plan.rooms.findIndex((r) => r.id === (q.stairIn ?? q.roomId)) + (q.stairIn ? 0.5 : 0);
  rooms.sort((a, b) => at(a) - at(b));

  const onWalls = wallWork(plan, walls);
  onWalls.sets.sort((a, b) => plan.rooms.findIndex((r) => r.id === a.roomId) - plan.rooms.findIndex((r) => r.id === b.roomId));
  onWalls.supplies.forEach(addSupply);
  const coverByProduct = new Map<string, number>();
  for (const { finish: { productId: id }, count, coverM2 = 0 } of onWalls.sets)
    if (count) tilesByProduct.set(id, (tilesByProduct.get(id) ?? 0) + count.totalTiles);
    else coverByProduct.set(id, (coverByProduct.get(id) ?? 0) + coverM2);

  const boxesByProduct: Record<string, number> = {};
  const materials: PlanQuote['materials'] = [];
  const bought = [
    ...[...tilesByProduct].map(([id, tiles]) => ({ id, boxes: boxesFor(tiles, productOf(id)).boxes })),
    ...[...coverByProduct].map(([id, m2]) => ({ id, boxes: Math.ceil(m2 / productOf(id).m2PerBox - 1e-9) })),
  ];
  for (const { id, boxes } of bought) {
    const product = productOf(id);
    const price = product.priceUnit === 'box' ? product.priceThb : product.priceThb * product.m2PerBox;
    boxesByProduct[id] = boxes;
    materials.push({ id: 'tiles', productId: id, qty: boxes, unit: product.pack ?? 'box', priceThb: price, costThb: boxes * price, estimate: false });
  }
  const supplyLines = [...supplies.values()];
  const jobLabor = onWalls.jobLabor;
  const labor = [...rooms.flatMap((r) => r.labor), ...onWalls.sets.flatMap((s) => s.labor), ...jobLabor];
  // the shop's terms on the whole job: labour topped up to its minimum, delivery until it is free (engine/terms.ts)
  const { shop } = catalog();
  const job = jobTerms(sum(labor), materials.length ? sum(materials) + sum(supplyLines) : 0, shop.terms);
  if (job.minimumTopThb > 0) {
    const top: LaborLine = { id: 'minimum', qty: 1, unit: 'job', rateThb: job.minimumTopThb, costThb: job.minimumTopThb, source: T.shopRate(shop.name), seen: '' };
    jobLabor.push(top);
    labor.push(top);
  }
  if (job.deliveryThb > 0) supplyLines.push({ id: 'delivery', qty: 1, unit: 'trip', priceThb: job.deliveryThb, costThb: job.deliveryThb, estimate: false });
  const totals = { materials: sum(materials), supplies: sum(supplyLines), labor: sum(labor), all: 0 };
  totals.all = totals.materials + totals.supplies + totals.labor;
  return { rooms, floors: floorQuotes, walls: onWalls.sets, materials, supplies: supplyLines, labor, jobLabor, totals, boxesByProduct, vatIncluded: catalog().shop.vatIncluded };
}

function polygonPerimeterM(p: { x: number; y: number }[]): number {
  return p.reduce((s, a, i) => s + Math.hypot(p[(i + 1) % p.length].x - a.x, p[(i + 1) % p.length].y - a.y), 0) / 1000;
}
