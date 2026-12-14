import type { FormulaOverrides, MaterialType } from '../catalog/formula';
import type { Accessory, AccessoryKind, Supplies } from '../catalog/types';
import type { LaborKey, LaborRate } from '../engine/labor';
import { T } from '../text';

/** One labour line on the rates page: its name, the platform's rate (with its source), and the shop's own if set. */
export interface RateRow {
  key: LaborKey;
  label: string;
  unit: LaborRate['unit'];
  base: LaborRate;
  value?: number;
}

export function rowsFor(t: MaterialType, o?: FormulaOverrides): RateRow[] {
  return (Object.keys(t.formula.labor) as LaborKey[]).map((key) => {
    const base = t.formula.labor[key];
    return { key, label: labelOf(key), unit: base.unit, base, ...(o?.labor?.[key] !== undefined ? { value: o.labor[key] } : {}) };
  });
}

/** A labour line's name; a laying rate also says which tiles it is for (its cell in the grid). */
function labelOf(key: LaborKey): string {
  const F = T.admin.formulas;
  const cell = LAY_GRID.find((r) => r.small === key || r.big === key);
  if (!cell) return T.labor[key] ?? key;
  return `${F.layTitle} ${F.layRows[cell.row]} ${cell.small === key ? F.layCols.small : F.layCols.big}`;
}

/** The shop's rate for one line (undefined = back to the platform's); dated today. */
export function setRate(o: FormulaOverrides | undefined, key: LaborKey, v: number | undefined, today: string): FormulaOverrides {
  const labor = { ...o?.labor };
  if (v === undefined) delete labor[key];
  else labor[key] = v;
  return { ...o, labor, seen: today };
}

export function setSpare(o: FormulaOverrides | undefined, v: number | undefined): FormulaOverrides {
  const next = { ...o };
  if (v === undefined) delete next.sparePercent;
  else next.sparePercent = v;
  return next;
}

/*
 * The page as the customer's quote reads (Tai 2026-12-14: the rates page was "the hardest and most confusing"):
 * the four laying rates are one 2 × 2 grid, every other labour line sits in the group that says when it is charged.
 */

/** Laying, by what the tile is (rectified = porcelain) and how long: up to 30 cm, or longer (engine/labor.ts). */
export const LAY_GRID: { row: 'ceramic' | 'porcelain'; small: LaborKey; big: LaborKey }[] = [
  { row: 'ceramic', small: 'layCeramicSmall', big: 'layCeramic' },
  { row: 'porcelain', small: 'layPorcelainSmall', big: 'layPorcelain' },
];

/** always: every job (skirting: every room that has it) · special: only a job that has it, folded away on the page. */
export const LABOR_GROUPS: { id: 'always' | 'special'; keys: LaborKey[] }[] = [
  { id: 'always', keys: ['grouting', 'skirting'] },
  { id: 'special', keys: ['layLarge', 'herringbone', 'diagonal', 'screed', 'remove', 'waterproof', 'waterproofMaterial'] },
];

/** The laying rate a tile is charged: by its edges (rectified = porcelain) and its length (engine/labor.ts). */
export function layKeyOf(tile: { lengthMm: number }, rectified: boolean): LaborKey {
  const cell = LAY_GRID[rectified ? 1 : 0];
  return tile.lengthMm <= 300 ? cell.small : cell.big;
}

/** What leaving a field does: nothing, refuse what was typed (the old value stays; `why` when the field's own words do not say it), or save. */
export type Change<V> = { kind: 'none' } | { kind: 'bad'; why?: string } | { kind: 'save'; value: V };

/** A number as typed: commas, spaces and ฿ allowed; anything else after it is not a number. */
function readNum(text: string): number | undefined {
  const t = text.replace(/[,฿\s]/g, '');
  return /^-?\d*\.?\d+$/.test(t) ? Number(t) : undefined;
}

/** A labour rate or %: 0 up to the cap. Blank takes the shop's own back to the standard (null); on a standard one, nothing. */
export function rateChange(text: string, opened: string, own: boolean, max = 1_000_000): Change<number | null> {
  if (text.trim() === opened.trim()) return { kind: 'none' };
  if (text.trim() === '') return own ? { kind: 'save', value: null } : { kind: 'none' };
  const v = readNum(text);
  return v !== undefined && v >= 0 && v <= max ? { kind: 'save', value: v } : { kind: 'bad' };
}

/** An amount where 0 means none (minimum labour, delivery, free delivery from): blank is 0. */
export function moneyChange(text: string, opened: string): Change<number> {
  if (text.trim() === opened.trim()) return { kind: 'none' };
  if (text.trim() === '') return { kind: 'save', value: 0 };
  const v = readNum(text);
  return v !== undefined && v >= 0 ? { kind: 'save', value: v } : { kind: 'bad' };
}

/**
 * A supply's price: above 0 sells it; blank on one the shop sells stops selling it (null: its line leaves the quote);
 * a price of 0 is refused (a ฿0 line read as free, UX review 2026-12-14).
 */
export function supplyPriceChange(text: string, opened: string): Change<number | null> {
  if (text.trim() === opened.trim()) return { kind: 'none' };
  if (text.trim() === '') return opened.trim() ? { kind: 'save', value: null } : { kind: 'none' };
  const v = readNum(text);
  return v !== undefined && v > 0 ? { kind: 'save', value: v } : { kind: 'bad' };
}

/** A supply's name as the quote prints it. */
export function nameChange(text: string, opened: string): Change<string> {
  const t = text.trim();
  if (t === opened.trim()) return { kind: 'none' };
  return t ? { kind: 'save', value: t.slice(0, 60) } : { kind: 'bad' };
}

/** A bag of adhesive, in kg: above 0, up to 100. */
export function sizeChange(text: string, opened: string): Change<number> {
  if (text.trim() === opened.trim()) return { kind: 'none' };
  const v = readNum(text);
  return v !== undefined && v > 0 && v <= 100 ? { kind: 'save', value: v } : { kind: 'bad' };
}

/** A strip's length typed in metres (0.3 to 6), kept in millimetres. */
export function lengthChange(text: string, opened: string): Change<number> {
  if (text.trim() === opened.trim()) return { kind: 'none' };
  const v = readNum(text);
  return v !== undefined && v >= 0.3 && v <= 6 ? { kind: 'save', value: Math.round(v * 1000) } : { kind: 'bad' };
}

const KIND_ORDER: AccessoryKind[] = ['adhesive', 'grout', 'skirting', 'transition'];
const START: Record<AccessoryKind, Omit<Accessory, 'priceThb'>> = {
  adhesive: { kind: 'adhesive', name: T.admin.formulas.kinds.adhesive, unit: 'bag', bagKg: 20 },
  grout: { kind: 'grout', name: T.admin.formulas.kinds.grout, unit: 'kg' },
  skirting: { kind: 'skirting', name: T.admin.formulas.kinds.skirting, unit: 'piece', lengthMm: 2400 },
  transition: { kind: 'transition', name: T.admin.formulas.kinds.transition, unit: 'piece', lengthMm: 2400 },
};

/** The shop's supply of one kind as it stands, or what a new one starts from. */
export const accessoryOf = (s: Supplies, kind: AccessoryKind): Accessory => s.accessories.find((a) => a.kind === kind) ?? { ...START[kind], priceThb: 0 };

/** One supply changed (or added), the others kept, in the quote's order. */
export function setAccessory(s: Supplies, kind: AccessoryKind, patch: Partial<Accessory>): Supplies {
  const next = { ...accessoryOf(s, kind), ...patch, kind };
  const rest = s.accessories.filter((a) => a.kind !== kind);
  return { ...s, accessories: [...rest, next].sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind)) };
}

/** The shop stops selling one kind: its line leaves the quote. */
export const removeAccessory = (s: Supplies, kind: AccessoryKind): Supplies => ({ ...s, accessories: s.accessories.filter((a) => a.kind !== kind) });

/**
 * The size a supply's name says when it is not the size it is set to (a bag named "20 กก." set to 5 kg printed
 * "กาวซีเมนต์ 20 กก. 10 ถุง", UX review 2026-12-14); null when they agree or the name says none.
 */
export function sizeClash(a: Accessory): string | null {
  if (a.kind === 'adhesive') {
    const m = a.name.match(/(\d+(?:\.\d+)?)\s*กก/);
    return m && Number(m[1]) !== (a.bagKg ?? 20) ? `${m[1]} กก.` : null;
  }
  if (a.kind === 'skirting' || a.kind === 'transition') {
    const m = a.name.match(/(\d+(?:\.\d+)?)\s*ม\./);
    return m && Math.round(Number(m[1]) * 1000) !== (a.lengthMm ?? 2400) ? `${m[1]} ม.` : null;
  }
  return null;
}
