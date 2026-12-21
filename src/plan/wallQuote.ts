import { catalog, coatsOf, rulesOf } from '../catalog/active';
import { demoCatalog } from '../catalog/demo';
import { adhesiveSource, groutSource, type FormulaSet } from '../catalog/formula';
import type { Product } from '../catalog/types';
import { coatOf, isSkin, wallKindOf, type WallKind } from '../catalog/wallKinds';
import type { QuoteLine } from '../engine/estimate';
import { estimateLabor, type LaborLine } from '../engine/labor';
import { adhesiveKgPerM2, countTiles, groutKgPerM2, type TileCount } from '../engine/quantity';
import type { Layout } from '../engine/types';
import { paperLabor, WALL_RATES } from '../engine/wallWork';
import type { Finish } from '../project/model';
import { sameFinish } from './floors';
import { mergedLayout } from './stairs';
import { ceilingOf, type Plan } from './types';
import { wallAngle, wallFaces, type WallFace, type WallPart } from './walls';

/*
 * What the walls of a plan take (spec 2026-12-19 §7): each wall counted from the very layout drawn on it, the
 * walls of a room with one finish together, so that an offcut from one goes on another. Packs are then bought
 * for the whole unit (plan/quote.ts), a floor's and a wall's of the same tile as one.
 */

/** A wall with its finish laid on it: drawn and counted from the same layout. */
export interface LaidWall {
  part: WallPart;
  layout: Layout;
  product: Product;
}

/** The walls of one room with one finish. */
export interface WallQuote {
  /** The first of its walls: `wall:<room>:<edge>`. */
  key: string;
  roomId: string;
  edges: number[];
  finish: Finish;
  kind: WallKind;
  areaM2: number;
  /** Tiles, boards or rolls, counted as laid; none for paint and plaster, which go by the m2. */
  count?: TileCount;
  /** Paint and plaster: the m2 to cover, every coat and the spare in it. */
  coverM2?: number;
  labor: LaborLine[];
}

export interface WallWork {
  sets: WallQuote[];
  /** Bags, tubes, strips for all the walls together. */
  supplies: (QuoteLine & { groutId?: string })[];
  /** Work charged by the job, not by the room. */
  jobLabor: LaborLine[];
}

/** A wall's tiles are laid at the shop's wall rates, a floor tile's too; a shop with none set: the platform's. */
const wallFormula = (): FormulaSet => catalog().formulas['wall-ceramic'] ?? demoCatalog.formulas['wall-ceramic'];

/** The shop's rate for putting up one kind of finish, else the platform's. */
function line(id: 'slat' | 'sheet' | 'paint' | 'plaster', p: Product, m2: number): LaborLine {
  const r = catalog().formulas[p.materialType]?.work?.[id] ?? WALL_RATES[id];
  return { id, qty: m2, unit: 'm2', rateThb: r.thb, costThb: m2 * r.thb, source: r.source, seen: r.seen };
}

function laborOf(p: Product, f: Finish, areaM2: number): LaborLine[] {
  const kind = wallKindOf(p);
  if (kind === 'roll') return []; // by the job: paperLabor
  if (kind === 'coat') return [line(coatOf(p), p, areaM2)];
  if (kind !== 'tile') return [line(kind, p, areaM2)];
  // a plastered wall, true: nothing to take off, level or waterproof
  return estimateLabor({ areaM2, perimeterM: 0, skirtingM: 0, tile: p.tile, rectified: p.rectified, pattern: f.pattern, angleDeg: wallAngle(f), floor: 'flat', wet: false }, wallFormula().labor, wallFormula().sizes);
}

export function wallSetsOf(walls: LaidWall[]): WallQuote[] {
  const groups: LaidWall[][] = [];
  for (const w of walls) {
    const g = groups.find(([x]) => x.part.face.roomId === w.part.face.roomId && sameFinish(x.part.tile.finish, w.part.tile.finish));
    if (g) g.push(w);
    else groups.push([w]);
  }
  return groups.map((g): WallQuote => {
    const { part, product: p } = g[0];
    const kind = wallKindOf(p);
    // one set, one spare: the most any of its walls asks for
    const finish = { ...part.tile.finish, sparePercent: Math.max(...g.map((w) => w.part.tile.finish.sparePercent)) };
    const areaM2 = g.reduce((s, w) => s + w.part.region.areaMm2 / 1e6, 0);
    // grain, grooves and a paper's print run one way; a padded panel is the same turned
    const turns = kind === 'tile' ? p.look !== 'wood' : p.relief?.kind === 'soft';
    return {
      key: `wall:${part.face.id}`,
      roomId: part.face.roomId,
      edges: g.flatMap((w) => w.part.face.edges),
      finish,
      kind,
      areaM2,
      ...(kind === 'coat'
        ? { coverM2: areaM2 * coatsOf(p) * (1 + finish.sparePercent / 100) }
        : { count: countTiles(mergedLayout(g.map((w) => w.layout)), p.tile, { sparePercent: finish.sparePercent, allowRotateOffcut: turns }) }),
      labor: laborOf(p, finish, areaM2),
    };
  });
}

/** Length of [lo, hi] left once these spans are taken out of it. */
function leftOf(lo: number, hi: number, spans: [number, number][]): number {
  let at = lo, left = 0;
  for (const [a, b] of [...spans].sort((p, q) => p[0] - q[0])) {
    left += Math.max(0, Math.min(a, hi) - at);
    at = Math.max(at, Math.min(b, hi));
  }
  return left + Math.max(0, hi - at);
}
const cutsAt = (f: WallFace, y: number) => f.cuts.filter((c) => c.y0 <= y && c.y1 > y).map((c): [number, number] => [c.x0, c.x1]);

/**
 * The tiles' edges that show (mm), where a strip goes: the corners that stand out into a room, with tiles on
 * either side, as high as they go; and along the top of tiles that stop short of the ceiling.
 */
export function shownEdgesMm(plan: Plan, walls: LaidWall[]): number {
  const H = ceilingOf(plan);
  const tiled = walls.filter((w) => wallKindOf(w.product) === 'tile');
  let mm = 0;
  for (const { part } of tiled) if (part.band.to < H - 0.5) mm += leftOf(0, part.face.len, cutsAt(part.face, part.band.to - 1));
  for (const room of plan.rooms) {
    const mine = tiled.filter((w) => w.part.face.roomId === room.id);
    if (!mine.length) continue;
    const faces = wallFaces(plan, room);
    faces.forEach((f, i) => {
      const next = faces[(i + 1) % faces.length];
      // the outline turns away from the room there: a corner that stands out
      if (Math.hypot(next.a.x - f.b.x, next.a.y - f.b.y) > 1 || f.normal.x * next.t.x + f.normal.y * next.t.y < 0.5) return;
      const bands = mine.filter((w) => w.part.face.id === f.id || w.part.face.id === next.id).map((w): [number, number] => [w.part.band.from, w.part.band.to]);
      mm += H - leftOf(0, H, bands);
    });
  }
  return mm;
}

/** The skirting a room does without (mm): along its walls finished from the floor up, less the doors and cabinets there. Paper and paint go behind it. */
export function coveredFootMm(walls: LaidWall[], roomId: string): number {
  return walls
    .filter((w) => w.part.face.roomId === roomId && w.part.band.from < 1 && !isSkin(wallKindOf(w.product)))
    .reduce((s, { part: { face } }) => s + leftOf(0, face.len, cutsAt(face, 0)), 0);
}

export function wallWork(plan: Plan, walls: LaidWall[]): WallWork {
  const sets = wallSetsOf(walls);
  const productOfSet = new Map(sets.map((s) => [s.key, walls.find((w) => `wall:${w.part.face.id}` === s.key)!.product]));
  const supplies: WallWork['supplies'] = [];
  const of = (kind: WallKind) => sets.filter((s) => s.kind === kind).map((s) => ({ s, p: productOfSet.get(s.key)! }));

  // tiles: adhesive and grout as a floor's, but always on adhesive (a wall is never laid on sand and cement)
  const add = (l: WallWork['supplies'][number]) => {
    const was = supplies.find((x) => x.id === l.id && x.priceThb === l.priceThb && x.groutId === l.groutId);
    if (was) was.qty += l.qty;
    else supplies.push(l);
  };
  for (const { s, p } of of('tile')) {
    const r = rulesOf(p), glue = r.accessory('adhesive'), grout = r.accessory('grout');
    if (glue) add({ id: 'adhesive', qty: (s.areaM2 * adhesiveKgPerM2(p.tile, wallFormula().adhesive)) / (glue.bagKg ?? 20), unit: 'bag', priceThb: glue.priceThb, costThb: 0, estimate: true, source: adhesiveSource(wallFormula()) });
    if (grout && s.finish.jointMm > 0)
      add({ id: 'grout', groutId: s.finish.groutId, qty: s.areaM2 * groutKgPerM2(p.tile, p.thicknessMm, s.finish.jointMm, wallFormula().groutFactor), unit: 'kg', priceThb: grout.priceThb, costThb: 0, estimate: true, source: groutSource(wallFormula()) });
  }
  const extra = (kind: 'corner' | 'panel-glue' | 'primer', amount: number, estimate: boolean) => {
    const a = catalog().supplies.walls?.find((x) => x.kind === kind);
    if (a && amount > 0) add({ id: kind, qty: amount / a.covers, unit: a.unit, priceThb: a.priceThb, costThb: 0, estimate, source: a.source });
  };
  const m2 = (l: { s: WallQuote }[]) => l.reduce((t, { s }) => t + s.areaM2, 0);
  extra('corner', shownEdgesMm(plan, walls) / 1000, false);
  // (the slats' adhesive is in their fitting: engine/wallWork.ts)
  extra('panel-glue', m2(of('sheet')), true);
  extra('primer', m2(of('coat').filter(({ p }) => coatOf(p) === 'paint')), true);
  for (const l of supplies) {
    l.qty = Math.ceil(l.qty - 1e-9);
    l.costThb = l.qty * l.priceThb;
  }
  const roll = catalog().formulas['wall-roll'];
  const paper = paperLabor(of('roll').reduce((t, { s }) => t + s.count!.totalTiles, 0), roll?.work, roll?.paperTiers);
  return { sets, supplies, jobLabor: paper ? [paper] : [] };
}
