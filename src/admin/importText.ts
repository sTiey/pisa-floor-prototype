import { MATERIAL_TYPES } from '../catalog/formula';
import { cellOf, type Field } from '../catalog/importMap';
import { PACKS } from '../catalog/kindForm';
import type { Finish, Look, PackUnit, Relief } from '../catalog/types';
import { fmt, T } from '../text';

const I = T.admin.importPage;
const P = T.admin.products;

/** How a board's face stands out, in words. */
export const reliefText = (r: Relief | undefined) => (!r ? P.kinds.flat : r.kind === 'soft' ? P.fields.soft : P.kinds.ribsOf(r.count, fmt(r.gapMm, r.gapMm % 1 ? 1 : 0)));

/** A value in the import preview as the back office says it (UX review 9: never "false → true"). */
export function valueText(field: string, v: string): string {
  if (field === 'rectified') return v === 'true' ? 'ใช่' : 'ไม่';
  if (field === 'finish') return T.finish[v as Finish] ?? v;
  if (field === 'look') return T.looks[v as Look] ?? v;
  if (field === 'materialType') return MATERIAL_TYPES.find((t) => t.id === v)?.name ?? v;
  if (field === 'pack') return v ? T.units[v as PackUnit] : '';
  if (field === 'relief') return reliefText(v ? (JSON.parse(v) as Relief) : undefined);
  if (field === 'usedOn') return v === 'wall' ? 'ผนัง' : 'พื้น';
  if (field === 'priceUnit') return P.units[v] ?? v;
  if (field === 'priceThb' && Number.isFinite(Number(v))) return fmt(Number(v), 0);
  return v;
}

/** A row's problem in words: what is missing or unreadable, by the field's own label (and what is allowed, where that helps). */
export function issueText(issue: string): string {
  const [kind, field, of] = issue.split(':');
  if (issue === 'bad:materialType') return `${I.bad(P.fields.materialType)} ${I.useOneOf(MATERIAL_TYPES.map((t) => t.name).join(', '))}`;
  if (issue === 'bad:priceUnit') return `${I.bad(P.fields.priceUnit)} ${I.useOneOf(`${P.units.box}, ${P.units.m2}, แผ่น ${P.kinds.orSoldIn}`)}`;
  if (kind === 'bad' && field === 'pack') return `${I.bad(P.fields.pack)} ${I.useOneOf(PACKS[of as keyof typeof PACKS].map((u) => T.units[u]).join(', '))}`;
  if (issue === 'bad:hex' || issue === 'missing:hex') return `${issue === 'bad:hex' ? I.bad(P.fields.hex) : I.missing(P.fields.hex)} ${P.kinds.hexHint}`;
  if (issue === 'bad:look') return `${I.bad(P.fields.look)} ${I.useOneOf(Object.values(T.looks).join(', '))}`;
  if (issue === 'bad:finish') return `${I.bad(P.fields.finish)} ${I.useOneOf(Object.values(T.finish).join(', '))}`;
  if (kind === 'missing') return I.missing(P.fields[field] ?? field);
  if (kind === 'bad') return I.bad(P.fields[field] ?? field);
  if (issue === 'duplicate-code') return I.duplicate;
  return P.issues[issue] ?? issue;
}

/** A row's problem with what the row has in that field quoted back (“…”), so the shop sees which cell to fix. */
export function rowIssueText(issue: string, rec: Record<string, string> | undefined): string {
  const [kind, field] = issue.split(':');
  const typed = kind === 'bad' && rec ? cellOf(rec, field as Field) : '';
  const text = issueText(issue);
  return typed ? text.replace(I.bad(P.fields[field] ?? field), I.badTyped(P.fields[field] ?? field, typed)) : text;
}
