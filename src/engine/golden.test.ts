import { describe, expect, test } from 'vitest';
import { products } from '../catalog/demo';
import { setCatalog } from '../catalog/active';
import { demoCatalog } from '../catalog/demo';
import { MATERIAL_TYPES } from '../catalog/formula';
import type { Accessory, Product } from '../catalog/types';
import { floorGroups } from '../plan/floors';
import { planQuote, type PlanQuote } from '../plan/quote';
import { box, newPlan, newRoom, type Plan } from '../plan/types';
import { quoteFromArea, quoteFromLayout, type Quote, type QuoteContext, type QuoteLine } from './estimate';
import type { LaborLine } from './labor';
import { layoutRoom } from './layout';
import { buildRegion } from './region';
import type { PatternId } from './types';

/*
 * Today's quote numbers, pinned before the catalogue moves from brands to shops (plan 2026-12-14, task 1).
 * The setting materials and their prices are written out here, not read from the demo brands: the move
 * takes them off the brands. Never update these snapshots: same prices in, same baht out.
 */

const acc = (adhesive: number, groutKg: number, strip: number): Accessory[] => [
  { kind: 'adhesive', name: 'กาว', unit: 'bag', bagKg: 20, priceThb: adhesive },
  { kind: 'grout', name: 'ยาแนว', unit: 'kg', priceThb: groutKg },
  { kind: 'skirting', name: 'บัว', unit: 'piece', lengthMm: 2400, priceThb: strip },
  { kind: 'transition', name: 'ตัวจบ', unit: 'piece', lengthMm: 2400, priceThb: strip },
];
export const SUPPLIES_A = acc(438, 63, 199);
export const SUPPLIES_B = acc(250, 60, 149);

const ceramic = MATERIAL_TYPES.find((t) => t.id === 'ceramic')!.formula;
const brandWith = (accessories: Accessory[]): QuoteContext => ({ formula: ceramic, supplies: { accessories, groutColors: [] }, vatIncluded: true });

const line = (l: QuoteLine) => [l.id, l.qty, l.priceThb, l.costThb];
const labor = (l: LaborLine) => [l.id, l.qty, l.rateThb, l.costThb];
const brief = (q: Quote) => ({
  boxes: q.boxes,
  purchasedM2: q.purchasedM2,
  materials: q.materials.map(line),
  supplies: q.supplies.map(line),
  labor: q.labor.map(labor),
  totals: q.totals,
});
const briefPlan = (q: PlanQuote) => ({
  materials: q.materials.map(line),
  supplies: q.supplies.map(line),
  labor: q.labor.map(labor),
  totals: q.totals,
});

const product = (id: string): Product => products.find((p) => p.id === id)!;
const room = buildRegion(box(0, 0, 4000, 3000), [], []);
const laid = (p: Product, pattern: PatternId, angleDeg: number) =>
  layoutRoom(room, { tile: p.tile, jointMm: 2, pattern, angleDeg, start: 'corner', seed: 11 });

describe('quote numbers stay the same through the shop move', () => {
  test('A: walnut plank, staggered a third, flat dry floor', () => {
    const p = product('b-walnut-20120');
    const q = quoteFromLayout(room, laid(p, 'offset-third', 0), p, brandWith(SUPPLIES_B), { floor: 'flat', wet: false }, { jointMm: 2, sparePercent: 5, pattern: 'offset-third', angleDeg: 0 });
    expect(brief(q)).toMatchInlineSnapshot(`
      {
        "boxes": 11,
        "labor": [
          [
            "lay",
            12,
            425,
            5100,
          ],
          [
            "grouting",
            12,
            75,
            900,
          ],
          [
            "skirting",
            14,
            150,
            2100,
          ],
        ],
        "materials": [
          [
            "tiles",
            11,
            557,
            6127,
          ],
        ],
        "purchasedM2": 13.2,
        "supplies": [
          [
            "adhesive",
            3,
            250,
            750,
          ],
          [
            "grout",
            3,
            60,
            180,
          ],
          [
            "skirting",
            6,
            149,
            894,
          ],
        ],
        "totals": {
          "all": 16051,
          "labor": 8100,
          "materials": 6127,
          "supplies": 1824,
        },
      }
    `);
  });

  test('B: 60x120 marble, straight on the diagonal, uneven wet floor', () => {
    const p = product('a-calacatta-60120');
    const q = quoteFromLayout(room, laid(p, 'straight', 45), p, brandWith(SUPPLIES_A), { floor: 'uneven', wet: true }, { jointMm: 2, sparePercent: 5, pattern: 'straight', angleDeg: 45 });
    expect(brief(q)).toMatchInlineSnapshot(`
      {
        "boxes": 12,
        "labor": [
          [
            "lay",
            12,
            425,
            5100,
          ],
          [
            "layLarge",
            12,
            125,
            1500,
          ],
          [
            "diagonal",
            12,
            63.75,
            765,
          ],
          [
            "grouting",
            12,
            75,
            900,
          ],
          [
            "screed",
            12,
            100,
            1200,
          ],
          [
            "waterproof",
            16.2,
            39,
            631.8,
          ],
          [
            "waterproofMaterial",
            16.2,
            150,
            2430,
          ],
          [
            "skirting",
            14,
            150,
            2100,
          ],
        ],
        "materials": [
          [
            "tiles",
            12,
            1699,
            20388,
          ],
        ],
        "purchasedM2": 17.28,
        "supplies": [
          [
            "grout",
            1,
            63,
            63,
          ],
          [
            "skirting",
            6,
            199,
            1194,
          ],
        ],
        "totals": {
          "all": 36271.8,
          "labor": 14626.8,
          "materials": 20388,
          "supplies": 1257,
        },
      }
    `);
  });

  test('C: 30x60 herringbone over a removed floor', () => {
    const p = product('e-mid-grey-3060');
    const q = quoteFromLayout(room, laid(p, 'herringbone', 0), p, brandWith(SUPPLIES_B), { floor: 'remove', wet: false }, { jointMm: 2, sparePercent: 5, pattern: 'herringbone', angleDeg: 0 });
    expect(brief(q)).toMatchInlineSnapshot(`
      {
        "boxes": 9,
        "labor": [
          [
            "lay",
            12,
            425,
            5100,
          ],
          [
            "herringbone",
            12,
            100,
            1200,
          ],
          [
            "grouting",
            12,
            75,
            900,
          ],
          [
            "remove",
            12,
            185,
            2220,
          ],
          [
            "screed",
            12,
            100,
            1200,
          ],
          [
            "skirting",
            14,
            150,
            2100,
          ],
        ],
        "materials": [
          [
            "tiles",
            9,
            549,
            4941,
          ],
        ],
        "purchasedM2": 12.959999999999999,
        "supplies": [
          [
            "grout",
            2,
            60,
            120,
          ],
          [
            "skirting",
            6,
            149,
            894,
          ],
        ],
        "totals": {
          "all": 18675,
          "labor": 12720,
          "materials": 4941,
          "supplies": 1014,
        },
      }
    `);
  });

  test('D: area only, 12.5 m2 of 60x60', () => {
    const p = product('e-white-6060');
    const q = quoteFromArea(12.5, 14.2, p, brandWith(SUPPLIES_B), { floor: 'flat', wet: false }, { jointMm: 2, sparePercent: 5, pattern: 'straight', angleDeg: 0 });
    expect(brief(q)).toMatchInlineSnapshot(`
      {
        "boxes": 11,
        "labor": [
          [
            "lay",
            12.5,
            425,
            5312.5,
          ],
          [
            "grouting",
            12.5,
            75,
            937.5,
          ],
          [
            "skirting",
            14.2,
            150,
            2130,
          ],
        ],
        "materials": [
          [
            "tiles",
            11,
            499,
            5489,
          ],
        ],
        "purchasedM2": 15.84,
        "supplies": [
          [
            "adhesive",
            3,
            250,
            750,
          ],
          [
            "grout",
            2,
            60,
            120,
          ],
          [
            "skirting",
            6,
            149,
            894,
          ],
        ],
        "totals": {
          "all": 15633,
          "labor": 8380,
          "materials": 5489,
          "supplies": 1764,
        },
      }
    `);
  });

  test('E: a two-room plan of walnut, the second room wet', () => {
    const plan: Plan = { ...newPlan(), rooms: [newRoom(1, box(0, 0, 4000, 3000)), newRoom(2, box(4100, 0, 3000, 3000))] };
    const [a, b] = plan.rooms.map((r) => r.id);
    plan.openings = [{ id: 'o', kind: 'open', roomA: a, edgeA: 1, offsetMm: 1000, widthMm: 900, roomB: b }];
    const wood = product('b-walnut-20120');
    const finish = { productId: wood.id, pattern: 'offset-third' as const, dir: 'along' as const, start: 'corner' as const, jointMm: 2, groutId: 'brown', sparePercent: 5 };
    plan.rooms = plan.rooms.map((r, i) => ({ ...r, finish, ...(i === 1 ? { preset: 'bath' as const, site: { wet: true } } : {}) }));
    setCatalog({ ...demoCatalog, supplies: { ...demoCatalog.supplies, accessories: SUPPLIES_B } });
    const q = planQuote(
      plan,
      floorGroups(plan).map((group) => ({ group, angleDeg: 0, layout: layoutRoom(group.region, { tile: wood.tile, jointMm: 2, pattern: 'offset-third', angleDeg: 0, start: 'corner', seed: 11 }) })),
    );
    expect(briefPlan(q)).toMatchInlineSnapshot(`
      {
        "labor": [
          [
            "lay",
            11.945078564566229,
            425,
            5076.658389940647,
          ],
          [
            "grouting",
            11.945078564566229,
            75,
            895.8808923424672,
          ],
          [
            "screed",
            11.945078564566229,
            100,
            1194.507856456623,
          ],
          [
            "skirting",
            13.1,
            150,
            1965,
          ],
          [
            "lay",
            9.144921435433771,
            425,
            3886.5916100593527,
          ],
          [
            "grouting",
            9.144921435433771,
            75,
            685.8691076575328,
          ],
          [
            "screed",
            9.144921435433771,
            100,
            914.4921435433771,
          ],
          [
            "waterproof",
            12.74492143543377,
            39,
            497.05193598191704,
          ],
          [
            "waterproofMaterial",
            12.74492143543377,
            150,
            1911.7382153150656,
          ],
        ],
        "materials": [
          [
            "tiles",
            19,
            557,
            10583,
          ],
        ],
        "supplies": [
          [
            "grout",
            4,
            60,
            240,
          ],
          [
            "skirting",
            6,
            149,
            894,
          ],
        ],
        "totals": {
          "all": 28744.790151296984,
          "labor": 17027.790151296984,
          "materials": 10583,
          "supplies": 1134,
        },
      }
    `);
  });
});
