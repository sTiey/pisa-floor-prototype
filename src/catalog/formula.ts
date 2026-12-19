import { LABOR_RATES, type LaborKey, type LaborRate } from '../engine/labor';
import type { PatternId } from '../engine/types';
import { T } from '../text';
import type { MaterialTypeId, UsedOn } from './types';

export type { LaborKey } from '../engine/labor';

/*
 * How a kind of material is quoted (spec 2026-12-12 §7): waste and spare, and the labour lines with their
 * rates. A material type carries the platform's numbers, each with its source; a shop may set its own
 * rates and spare % on top (resolveFormula). Only numbers are set, never a formula's shape.
 */

export interface FormulaSet {
  sparePercent: number;
  wastePercent: Record<PatternId, number>;
  /** Extra waste for any pattern laid on the diagonal (45 degrees). */
  diagonalExtraWaste: number;
  labor: Record<LaborKey, LaborRate>;
}

export interface MaterialType {
  id: MaterialTypeId;
  name: string;
  usedOn: UsedOn;
  formula: FormulaSet;
}

/** What a shop sets on top of a material type's numbers. Unset = the platform's. */
export interface FormulaOverrides {
  sparePercent?: number;
  labor?: Partial<Record<LaborKey, number>>;
  /** When the shop set its rates. */
  seen?: string;
}

/** Waste by pattern from the Thai calculators in the report. */
const CERAMIC: FormulaSet = {
  sparePercent: 5,
  wastePercent: { straight: 10, 'offset-half': 12, 'offset-third': 12, 'offset-random': 10, herringbone: 18, basketweave: 12 },
  diagonalExtraWaste: 5,
  labor: LABOR_RATES,
};

// a wall costs more to lay than a floor: Thai Soung "+50–100", mid +75 (docs/research/2026-12-12-material-formula-defaults.md)
const WALL_EXTRA = 75;
const WALL_SOURCE = 'Thai Soung ค่าแรงปูกระเบื้อง 2569: ผนัง = พื้น +50–100 (กลาง +75)';
const wallLay = (r: LaborRate): LaborRate => ({ ...r, thb: r.thb + WALL_EXTRA, source: `${r.source} · ${WALL_SOURCE}`, seen: '2026-12-12' });

export const MATERIAL_TYPES: MaterialType[] = [
  { id: 'ceramic', name: 'เซรามิก/พอร์ซเลน', usedOn: 'floor', formula: CERAMIC },
  {
    id: 'wall-ceramic',
    name: 'กระเบื้องผนัง',
    usedOn: 'wall',
    formula: {
      ...CERAMIC,
      // for breakage only, as a floor's (Tai 2026-12-19): B-18's 15% for walls has the cuts in it, and those are
      // counted from the tiles laid; adding them again ordered some 10% too many
      sparePercent: 5,
      labor: {
        ...CERAMIC.labor,
        layPorcelainSmall: wallLay(CERAMIC.labor.layPorcelainSmall),
        layPorcelain: wallLay(CERAMIC.labor.layPorcelain),
        layCeramicSmall: wallLay(CERAMIC.labor.layCeramicSmall),
        layCeramic: wallLay(CERAMIC.labor.layCeramic),
      },
    },
  },
];

/** A material type's numbers with the shop's own on top; a shop's rate names the shop as its source. */
export function resolveFormula(base: FormulaSet, o: FormulaOverrides | undefined, shopName: string): FormulaSet {
  if (!o) return base;
  const labor = { ...base.labor };
  for (const [key, thb] of Object.entries(o.labor ?? {}) as [LaborKey, number | undefined][])
    if (thb !== undefined) labor[key] = { ...base.labor[key], thb, source: T.shopRate(shopName), seen: o.seen ?? base.labor[key].seen };
  return { ...base, sparePercent: o.sparePercent ?? base.sparePercent, labor };
}
