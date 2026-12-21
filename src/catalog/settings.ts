import type { LaborRate } from '../engine/labor';
import { MATERIAL_TYPES, type FormulaSet } from './formula';
import type { MaterialTypeId } from './types';

/*
 * What SP staff may set on the design settings page (spec 2026-12-14-design-settings-design.md §4): the numbers of
 * each kind's formula set, and the platform's own. The server refuses what these checks refuse; the page uses the
 * same limits to say what it takes. Only numbers (and a rate's source) are set, never a formula's shape.
 */

export type EditableFormula = Pick<FormulaSet, 'sparePercent' | 'adhesive' | 'groutFactor' | 'sizes' | 'labor' | 'work' | 'coats' | 'paperTiers'>;

export interface PlatformSettings {
  /** How many days a quote holds its prices. */
  quoteValidDays: number;
}

export const PLATFORM_DEFAULTS: PlatformSettings = { quoteValidDays: 7 };

export interface SettingsSave {
  types: Partial<Record<MaterialTypeId, EditableFormula>>;
  platform: PlatformSettings;
}

export interface Limit {
  min: number;
  max: number;
  integer?: boolean;
}

export const LIMITS = {
  sparePercent: { min: 0, max: 30 },
  adhesiveKg: { min: 0.5, max: 15 },
  adhesiveUpToMm: { min: 100, max: 2000 },
  groutFactor: { min: 0.5, max: 3 },
  upturnMm: { min: 0, max: 2000 },
  smallMaxMm: { min: 100, max: 1000 },
  largeMm: { min: 300, max: 2000 },
  labor: { min: 0, max: 100_000 },
  laborPercent: { min: 0, max: 100 },
  work: { min: 0, max: 5000 },
  paper: { min: 0, max: 50_000 },
  paperTier: { min: 1, max: 50, integer: true },
  coats: { min: 1, max: 5, integer: true },
  quoteValidDays: { min: 1, max: 90, integer: true },
} satisfies Record<string, Limit>;

export const SOURCE_MAX = 200;

/** Why a save is refused (server/repo.ts sends it; admin/explain.ts says it in Thai). */
export const WHY = {
  range: 'out of range',
  adhesiveOrder: 'adhesive bands out of order',
  sizeOrder: 'small tiles must stay below large',
  tierOrder: 'roll tiers out of order',
  shape: 'fields differ from the kind',
  unit: 'a rate changed its unit',
  source: 'a source is 1 to 200 letters',
  date: 'not a date',
} as const;

export const within = (v: unknown, l: Limit): boolean => typeof v === 'number' && Number.isFinite(v) && v >= l.min && v <= l.max && (!l.integer || Number.isInteger(v));

const keysOf = (o: object | undefined) => (o ? Object.keys(o).sort().join() : '');

function checkRate(next: LaborRate, was: LaborRate, limit: Limit): string | null {
  if (next.unit !== was.unit) return WHY.unit;
  if (!within(next.thb, next.unit === 'percent' ? LIMITS.laborPercent : limit)) return WHY.range;
  if (typeof next.source !== 'string' || next.source.trim().length < 1 || next.source.length > SOURCE_MAX) return WHY.source;
  if (typeof next.seen !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(next.seen)) return WHY.date;
  return null;
}

/** null = SP may save it; otherwise why not. `stored` is the kind's set as it stands (its shape is kept). */
export function checkFormula(next: EditableFormula, stored: FormulaSet): string | null {
  if (keysOf(next.labor) !== keysOf(stored.labor) || keysOf(next.work) !== keysOf(stored.work)) return WHY.shape;
  if ((next.coats === undefined) !== (stored.coats === undefined) || (next.paperTiers === undefined) !== (stored.paperTiers === undefined)) return WHY.shape;
  if (!within(next.sparePercent, LIMITS.sparePercent) || !within(next.groutFactor, LIMITS.groutFactor)) return WHY.range;

  const a = next.adhesive;
  if (!Array.isArray(a) || a.length !== 3 || a[2].upToMm !== null) return WHY.adhesiveOrder;
  if (!a.every((b) => within(b.kg, LIMITS.adhesiveKg)) || !within(a[0].upToMm, LIMITS.adhesiveUpToMm) || !within(a[1].upToMm, LIMITS.adhesiveUpToMm)) return WHY.range;
  if (a[0].upToMm! >= a[1].upToMm!) return WHY.adhesiveOrder;

  const s = next.sizes;
  if (!within(s?.upturnMm, LIMITS.upturnMm) || !within(s.smallMaxMm, LIMITS.smallMaxMm) || !within(s.largeShortMinMm, LIMITS.largeMm) || !within(s.largeLongOverMm, LIMITS.largeMm)) return WHY.range;
  if (s.largeShortMinMm <= s.smallMaxMm || s.largeLongOverMm <= s.smallMaxMm) return WHY.sizeOrder;

  for (const k of Object.keys(stored.labor) as (keyof FormulaSet['labor'])[]) {
    const why = checkRate(next.labor[k], stored.labor[k], LIMITS.labor);
    if (why) return why;
  }
  for (const [k, was] of Object.entries(stored.work ?? {})) {
    const why = checkRate(next.work![k as keyof typeof next.work]!, was, was.unit === 'm2' ? LIMITS.work : LIMITS.paper);
    if (why) return why;
  }
  if (next.coats !== undefined && !within(next.coats, LIMITS.coats)) return WHY.range;
  if (next.paperTiers) {
    const [t1, t2] = next.paperTiers;
    if (!within(t1, LIMITS.paperTier) || !within(t2, LIMITS.paperTier)) return WHY.range;
    if (t1 >= t2) return WHY.tierOrder;
  }
  return null;
}

export const checkPlatform = (p: PlatformSettings): string | null => (within(p?.quoteValidDays, LIMITS.quoteValidDays) ? null : WHY.range);

/** The part of a stored set SP sets. */
export function editableOf(f: FormulaSet): EditableFormula {
  const out: EditableFormula = { sparePercent: f.sparePercent, adhesive: f.adhesive, groutFactor: f.groutFactor, sizes: f.sizes, labor: f.labor };
  if (f.work) out.work = f.work;
  if (f.coats !== undefined) out.coats = f.coats;
  if (f.paperTiers) out.paperTiers = f.paperTiers;
  return structuredClone(out);
}

/** What a kind comes with (catalog/formula.ts): "back to the system's" on the page. */
export function defaultsOf(type: MaterialTypeId): EditableFormula {
  const t = MATERIAL_TYPES.find((x) => x.id === type);
  if (!t) throw new Error(`no material type ${type}`);
  return editableOf(t.formula);
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The stored set with SP's numbers on it: waste by pattern stays; a moved rate is dated today, as are moved adhesive or grout. */
export function mergeFormula(stored: FormulaSet, next: EditableFormula, today: string): FormulaSet {
  const dated = <R extends Record<string, LaborRate>>(n: R, was: R | undefined): R =>
    Object.fromEntries(Object.entries(n).map(([k, r]) => [k, { thb: r.thb, unit: r.unit, source: r.source, seen: was?.[k] && r.thb !== was[k].thb ? today : r.seen }])) as R;
  const edited = { ...stored.edited };
  if (!same(next.adhesive, stored.adhesive)) edited.adhesive = today;
  if (next.groutFactor !== stored.groutFactor) edited.grout = today;
  const out: FormulaSet = {
    sparePercent: next.sparePercent,
    wastePercent: stored.wastePercent,
    diagonalExtraWaste: stored.diagonalExtraWaste,
    labor: dated(next.labor, stored.labor),
    adhesive: next.adhesive.map((b) => ({ upToMm: b.upToMm, kg: b.kg })),
    groutFactor: next.groutFactor,
    sizes: { smallMaxMm: next.sizes.smallMaxMm, largeShortMinMm: next.sizes.largeShortMinMm, largeLongOverMm: next.sizes.largeLongOverMm, upturnMm: next.sizes.upturnMm },
  };
  if (next.work) out.work = dated(next.work as Record<string, LaborRate>, stored.work as Record<string, LaborRate> | undefined);
  if (next.coats !== undefined) out.coats = next.coats;
  if (next.paperTiers) out.paperTiers = [next.paperTiers[0], next.paperTiers[1]];
  if (Object.keys(edited).length) out.edited = edited;
  return out;
}

/** Every value of a set as `path → text` (a rate's date follows its number, so it is left out). */
function leaves(o: unknown, prefix: string, out: Map<string, string>): Map<string, string> {
  if (o !== null && typeof o === 'object') {
    for (const [k, v] of Object.entries(o)) if (k !== 'seen') leaves(v, prefix ? `${prefix}.${k}` : k, out);
  } else if (o !== undefined) out.set(prefix, o === null ? 'null' : String(o));
  return out;
}

export interface FieldChange {
  entityId: string;
  field: string;
  before: string | null;
  after: string | null;
}

/** One row a value that differs: the history SP reads (server/repo.ts writes them to `changes`). */
export function changedFields(before: SettingsSave, after: SettingsSave): FieldChange[] {
  const out: FieldChange[] = [];
  const diff = (entityId: string, a: unknown, b: unknown) => {
    const was = leaves(a, '', new Map()), now = leaves(b, '', new Map());
    for (const field of new Set([...was.keys(), ...now.keys()]))
      if (was.get(field) !== now.get(field)) out.push({ entityId, field, before: was.get(field) ?? null, after: now.get(field) ?? null });
  };
  for (const id of new Set([...Object.keys(before.types), ...Object.keys(after.types)])) diff(id, before.types[id], after.types[id]);
  diff('platform', before.platform, after.platform);
  return out;
}

/** The last day a quote made today holds its prices. */
export const validUntil = (today: Date, days: number): Date => new Date(today.getTime() + days * 86400000);
