import { MATERIAL_TYPES } from '../catalog/formula';
import { defaultsOf, LIMITS, within, type EditableFormula, type Limit } from '../catalog/settings';
import type { MaterialTypeId } from '../catalog/types';
import { wallKindOf } from '../catalog/wallKinds';
import type { LaborKey } from '../engine/labor';
import type { WallRate } from '../engine/wallWork';
import { T } from '../text';
import { labelOf, workLabelOf, type Change } from './formulaForm';

/*
 * The design settings page's rows (spec 2026-12-14-design-settings-design.md §4): the numbers each kind's quote uses,
 * by the path a value has in its formula set (the same path the history logs, catalog/settings.ts changedFields).
 * Labour and fitting rates are shown with the rates page's own rows (formulaForm.ts rowsFor / workRowsFor).
 */

export interface SettingRow {
  /** Path in the formula set: `adhesive.1.kg`, `sizes.smallMaxMm`, `coats`… */
  id: string;
  label: string;
  unit: string;
  limit: Limit;
  /** Kept value ÷ scale = shown value (sizes kept in mm, shown in cm). */
  scale: number;
}

const S = T.admin.settings;
const U = S.units;

/** The rows a kind shows, labelled by its numbers as they stand (an adhesive band names its own length). */
export function rowsOf(type: MaterialTypeId, f: EditableFormula): SettingRow[] {
  const row = (id: string, label: string, unit: string, limit: Limit, scale = 1): SettingRow => ({ id, label, unit, limit, scale });
  const out = [row('sparePercent', S.rows.sparePercent, U.percent, LIMITS.sparePercent)];
  if (wallKindOf({ materialType: type }) === 'tile') {
    const cm = (mm: number | null) => (mm === null ? null : mm / 10);
    f.adhesive.forEach((b, i) => {
      out.push(row(`adhesive.${i}.kg`, S.rows.adhesiveKg(cm(b.upToMm), cm(f.adhesive[i - 1]?.upToMm ?? 0) ?? 0), U.kg, LIMITS.adhesiveKg));
      if (b.upToMm !== null) out.push(row(`adhesive.${i}.upToMm`, S.rows.adhesiveUpTo(i), U.cm, LIMITS.adhesiveUpToMm, 10));
    });
    out.push(row('groutFactor', S.rows.groutFactor, U.times, LIMITS.groutFactor));
    out.push(row('sizes.smallMaxMm', S.rows.smallMaxMm, U.cm, LIMITS.smallMaxMm, 10));
    out.push(row('sizes.largeShortMinMm', S.rows.largeShortMinMm, U.cm, LIMITS.largeMm, 10));
    out.push(row('sizes.largeLongOverMm', S.rows.largeLongOverMm, U.cm, LIMITS.largeMm, 10));
    // waterproofing is a wet floor's (a wall is never priced wet: plan/wallQuote.ts)
    if (type === 'ceramic') out.push(row('sizes.upturnMm', S.rows.upturnMm, U.cm, LIMITS.upturnMm, 10));
  }
  if (f.coats !== undefined) out.push(row('coats', S.rows.coats, U.coats, LIMITS.coats));
  if (f.paperTiers) f.paperTiers.forEach((_, i) => out.push(row(`paperTiers.${i}`, S.rows.paperTier(i), U.rolls, LIMITS.paperTier)));
  return out;
}

/** What leaving a row's field does: typed in its shown unit, checked against its limit, kept in its own. */
export function settingChange(r: Pick<SettingRow, 'limit' | 'scale'>, text: string, opened: string): Change<number> {
  if (text.trim() === opened.trim()) return { kind: 'none' };
  const t = text.replace(/[,\s]/g, '');
  if (!/^-?\d*\.?\d+$/.test(t)) return { kind: 'bad' };
  const v = Math.round(Number(t) * r.scale * 1000) / 1000;
  return within(v, r.limit) ? { kind: 'save', value: v } : { kind: 'bad' };
}

export function valueAt(f: object, path: string): unknown {
  return path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], f);
}

/** A copy with one value changed. */
export function withValue<F extends object>(f: F, path: string, v: unknown): F {
  const out = structuredClone(f);
  const keys = path.split('.');
  const parent = keys.slice(0, -1).reduce<Record<string, unknown>>((o, k) => o[k] as Record<string, unknown>, out as Record<string, unknown>);
  parent[keys[keys.length - 1]] = v;
  return out;
}

export const isDefault = (type: MaterialTypeId, path: string, f: EditableFormula) => JSON.stringify(valueAt(f, path)) === JSON.stringify(valueAt(defaultsOf(type), path));

/** A history row's value in words: which kind, and which of its numbers. */
export function labelOfField(entityId: string, field: string): string {
  if (entityId === 'platform') return S.rows.validDays;
  const t = MATERIAL_TYPES.find((x) => x.id === entityId);
  const [head, key, leaf] = field.split('.');
  let what: string;
  if (head === 'labor' || head === 'work') {
    what = head === 'labor' ? labelOf(key as LaborKey) : t ? workLabelOf(key as WallRate, t.formula) : T.admin.formulas.work[key as WallRate];
    if (leaf === 'source') what = `${what} · ${S.source}`;
  } else {
    const row = t && rowsOf(t.id, defaultsOf(t.id)).find((r) => r.id === field);
    what = row?.label ?? field;
  }
  return t ? `${t.name} · ${what}` : what;
}

/** A history row's value as its row shows it: a size in cm, with the unit (a source as it was typed). */
export function historyValue(entityId: string, field: string, value: string | null): string {
  if (value === null) return '–';
  if (entityId === 'platform') return `${value} ${U.days}`;
  const row = MATERIAL_TYPES.some((t) => t.id === entityId) ? rowsOf(entityId, defaultsOf(entityId)).find((r) => r.id === field) : undefined;
  const n = Number(value);
  return row && Number.isFinite(n) ? `${n / row.scale} ${row.unit}` : value;
}

/** Wallpaper's sample jobs: the top of each flat price, and one roll over (one price from each tier). */
export const sampleRolls = ([t1, t2]: [number, number]): number[] => [t1, t2, t2 + 1];
