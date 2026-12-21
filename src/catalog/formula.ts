import { LABOR_RATES, LABOR_SIZES, type LaborKey, type LaborRate, type LaborSizes } from '../engine/labor';
import { ADHESIVE_BANDS, GROUT_FACTOR, type AdhesiveBand } from '../engine/quantity';
import type { PatternId } from '../engine/types';
import { COATS, PAPER_TIERS, WALL_RATES, type WallRate, type WallRates } from '../engine/wallWork';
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
  /** Putting it up, for a wall finish that is not tiles (engine/wallWork.ts): these are charged and `labor` is not. */
  work?: WallRates;
  /** Tile adhesive by the tile's length, kg/m2 (engine/quantity.ts). */
  adhesive: AdhesiveBand[];
  /** The Sika grout table's factor. */
  groutFactor: number;
  /** Which tiles are laid at the small and the large rates; waterproofing's upturn (engine/labor.ts). */
  sizes: LaborSizes;
  /** Coats a paint or a plaster goes on in. */
  coats?: number;
  /** Wallpaper: up to how many rolls each flat price runs. */
  paperTiers?: [number, number];
  /** When SP last set the adhesive bands or the grout factor: the quote then names SP as their source. */
  edited?: { adhesive?: string; grout?: string };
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
  work?: Partial<Record<WallRate, number>>;
  /** When the shop set its rates. */
  seen?: string;
}

/** Waste by pattern from the Thai calculators in the report. */
const CERAMIC: FormulaSet = {
  sparePercent: 5,
  wastePercent: { straight: 10, 'offset-half': 12, 'offset-third': 12, 'offset-random': 10, herringbone: 18, basketweave: 12 },
  diagonalExtraWaste: 5,
  labor: LABOR_RATES,
  adhesive: ADHESIVE_BANDS,
  groutFactor: GROUT_FACTOR,
  sizes: LABOR_SIZES,
};

const ADHESIVE_SOURCE = 'Weber 4–7 ตร.ม./ถุง 20 กก.';
const GROUT_SOURCE = `Sika TDS (L+W)/(L×W)×ร่อง×หนา×${GROUT_FACTOR}`;

/** What the adhesive line names as its source: Weber's, until SP sets other bands. */
export const adhesiveSource = (f: FormulaSet): string =>
  JSON.stringify(f.adhesive) === JSON.stringify(ADHESIVE_BANDS) ? ADHESIVE_SOURCE : T.spFigure(f.edited?.adhesive ?? '');

/** What the grout line names as its source: Sika's table, until SP sets another factor. */
export const groutSource = (f: FormulaSet): string => (f.groutFactor === GROUT_FACTOR ? GROUT_SOURCE : T.spFigure(f.edited?.grout ?? ''));

// a wall costs more to lay than a floor: Thai Soung "+50–100", mid +75 (docs/research/2026-12-12-material-formula-defaults.md)
const WALL_EXTRA = 75;
const WALL_SOURCE = 'Thai Soung ค่าแรงปูกระเบื้อง 2569: ผนัง = พื้น +50–100 (กลาง +75)';
const wallLay = (r: LaborRate): LaborRate => ({ ...r, thb: r.thb + WALL_EXTRA, source: `${r.source} · ${WALL_SOURCE}`, seen: '2026-12-12' });

/** A finish that is not tiles: its spare %, and what putting it up costs. */
const finish = (id: MaterialTypeId, name: string, sparePercent: number, own: Pick<FormulaSet, 'coats' | 'paperTiers'>, ...work: WallRate[]): MaterialType => ({
  id,
  name,
  usedOn: 'wall',
  formula: { ...CERAMIC, sparePercent, ...own, work: Object.fromEntries(work.map((k) => [k, WALL_RATES[k]])) },
});

export const MATERIAL_TYPES: MaterialType[] = [
  { id: 'ceramic', name: 'กระเบื้องพื้น', usedOn: 'floor', formula: CERAMIC },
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
  finish('wall-slat', 'ระแนง', 5, {}, 'slat'),
  finish('wall-sheet', 'แผ่นผนัง', 5, {}, 'sheet'),
  // whole rolls leave enough over for a repair: no roll more on top
  finish('wall-roll', 'วอลเปเปอร์', 0, { paperTiers: PAPER_TIERS }, 'paperFew', 'paperSome', 'paperMany'),
  finish('wall-coat', 'สีทาผนัง', 5, { coats: COATS.paint }, 'paint'),
  finish('wall-plaster', 'ปูนตกแต่ง', 5, { coats: COATS.plaster }, 'plaster'),
];

/** A material type's numbers with the shop's own on top; a shop's rate names the shop as its source. */
export function resolveFormula(base: FormulaSet, o: FormulaOverrides | undefined, shopName: string): FormulaSet {
  if (!o) return base;
  const own = <R extends LaborRate>(r: R, thb: number): R => ({ ...r, thb, source: T.shopRate(shopName), seen: o.seen ?? r.seen });
  const labor = { ...base.labor };
  for (const [key, thb] of Object.entries(o.labor ?? {}) as [LaborKey, number | undefined][])
    if (thb !== undefined) labor[key] = own(base.labor[key], thb);
  const work = base.work && { ...base.work };
  for (const [key, thb] of Object.entries(o.work ?? {}) as [WallRate, number | undefined][]) if (work?.[key] && thb !== undefined) work[key] = own(work[key], thb);
  return { ...base, sparePercent: o.sparePercent ?? base.sparePercent, labor, ...(work ? { work } : {}) };
}
