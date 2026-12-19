import type { ProductInput } from '../catalog/backoffice';
import { MATERIAL_TYPES } from '../catalog/formula';
import { formKindOf, PACKS, type FormKind } from '../catalog/kindForm';
import { inputFromProduct } from '../catalog/productInput';
import type { MaterialTypeId, PackUnit } from '../catalog/types';
import { validateInput, type ProductIssue } from '../catalog/validate';

/**
 * A blank product of this kind: every figure empty (an example shows in each field), so a shop that types only a code,
 * a name and a price saves no size it never gave (UX review 2026-12-14). Not rectified until ticked.
 */
export function emptyInput(type: MaterialTypeId): ProductInput {
  const kind = formKindOf({ materialType: type });
  return {
    code: '',
    name: '',
    brandName: '',
    materialType: type,
    usedOn: MATERIAL_TYPES.find((t) => t.id === type)?.usedOn ?? 'floor',
    look: kind === 'slat' ? 'wood' : 'plain', // most slats are
    lengthMm: 0,
    widthMm: 0,
    thicknessMm: 0,
    pcsPerBox: 0,
    m2PerBox: 0,
    priceThb: 0,
    priceUnit: 'box',
    rectified: false,
    finish: 'matte',
    faces: 1,
    jointMm: 2,
    ...(kind !== 'tile' ? { pack: PACKS[kind][0] } : {}),
  };
}

/** How much a plaster's colour wanders over a wall when there is no photo of it. */
export const PLASTER_SPREAD = 0.15;

const BOARDS: FormKind[] = ['tile', 'slat', 'sheet'];

/**
 * The form turned to another kind of material: what says what it is stays, and every figure the two kinds both have
 * (a floor tile's and a wall tile's are the same). `before`: the form as it last was in that kind, if it has been in it.
 */
export function changeKind(i: ProductInput, type: MaterialTypeId, before?: ProductInput): ProductInput {
  const from = formKindOf(i), to = formKindOf({ materialType: type }), empty = emptyInput(type);
  const what = { code: i.code, name: i.name, brandName: i.brandName, priceThb: i.priceThb };
  if (from === to) return { ...i, materialType: type, usedOn: empty.usedOn };
  if (before) return { ...before, ...what };
  const boards = BOARDS.includes(from) && BOARDS.includes(to);
  return { ...empty, ...what, finish: i.finish, ...(boards ? { look: i.look, lengthMm: i.lengthMm, widthMm: i.widthMm, thicknessMm: i.thicknessMm, pcsPerBox: i.pcsPerBox, faces: i.faces } : {}) };
}

/** The product's colour, as the form's colour field has it. */
export const hexOfInput = (i: ProductInput) => (i.texture ? (i.texture.kind === 'wood' ? i.texture.light : i.texture.base) : '');

/** What one is sold in, as the price and the figures of its pack are asked for. */
export const packOfInput = (i: ProductInput): PackUnit => i.pack ?? 'box';

/** What a field shows as an example while it is empty, for the kind of material it is. */
export const EXAMPLES: Record<FormKind, Partial<Record<keyof ProductInput | 'ribs' | 'gapMm', string>>> = {
  tile: { lengthMm: '600', widthMm: '600', thicknessMm: '9', pcsPerBox: '4', m2PerBox: '1.44', priceThb: '450', faces: '1', jointMm: '2' },
  slat: { lengthMm: '2800', widthMm: '160', thicknessMm: '21', pcsPerBox: '3', priceThb: '955', ribs: '5', gapMm: '12' },
  sheet: { lengthMm: '2440', widthMm: '1220', thicknessMm: '3', pcsPerBox: '1', priceThb: '999', jointMm: '2' },
  roll: { widthMm: '53', lengthMm: '10', priceThb: '1,200' },
  paint: { m2PerBox: '30', priceThb: '485' },
  plaster: { m2PerBox: '13', priceThb: '2,290' },
};

/** A product can be saved (as a draft, if more is missing) once it has a code and a name. */
export const canSave = (i: ProductInput) => !!i.code.trim() && !!i.name.trim();

const FIELD: Partial<Record<ProductIssue, keyof ProductInput>> = {
  'no-code': 'code',
  'no-name': 'name',
  'unknown-type': 'materialType',
  'bad-size': 'lengthMm',
  'width-over-length': 'widthMm',
  'bad-pack': 'pcsPerBox',
  'bad-pieces': 'pcsPerBox',
  'bad-cover': 'm2PerBox',
  'bad-ribs': 'relief',
  'no-ribs': 'relief',
  'no-gap': 'relief',
  'bad-thickness': 'thicknessMm',
  'odd-size': 'lengthMm',
  'odd-roll': 'widthMm',
  'no-color': 'texture',
  'm2-per-box-mismatch': 'm2PerBox',
  'bad-price': 'priceThb',
  'bad-faces': 'faces',
};

/** The server's own check, shown at each field as it is typed (a product with any is saved as a draft). */
export function fieldIssues(i: ProductInput): Partial<Record<keyof ProductInput, ProductIssue>> {
  const out: Partial<Record<keyof ProductInput, ProductIssue>> = {};
  for (const issue of validateInput(i, { typeIds: MATERIAL_TYPES.map((t) => t.id) })) {
    const f = FIELD[issue];
    if (f && !out[f]) out[f] = issue;
  }
  return out;
}

/** m2 per box from pieces and size, to 2 places; null when they are not filled in. */
export function suggestM2(i: ProductInput): number | null {
  if (!(i.pcsPerBox > 0 && i.lengthMm > 0 && i.widthMm > 0)) return null;
  return Math.round(((i.pcsPerBox * i.lengthMm * i.widthMm) / 1e6) * 100) / 100;
}

export const toInput = inputFromProduct;
