import type { ProductInput } from '../catalog/backoffice';
import { MATERIAL_TYPES } from '../catalog/formula';
import { inputFromProduct, productFromInput } from '../catalog/productInput';
import type { MaterialTypeId } from '../catalog/types';
import { validateProduct, type ProductIssue } from '../catalog/validate';

/**
 * A blank product of this kind: every figure empty (an example shows in each field), so a shop that types only a code,
 * a name and a price saves no size it never gave (UX review 2026-12-14). Not rectified until ticked.
 */
export function emptyInput(type: MaterialTypeId): ProductInput {
  return {
    code: '',
    name: '',
    brandName: '',
    materialType: type,
    usedOn: MATERIAL_TYPES.find((t) => t.id === type)?.usedOn ?? 'floor',
    look: 'plain',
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
  };
}

/** What a field shows as an example while it is empty. */
export const EXAMPLE: Partial<Record<keyof ProductInput, string>> = { lengthMm: '600', widthMm: '600', thicknessMm: '9', pcsPerBox: '4', m2PerBox: '1.44', priceThb: '450', faces: '1', jointMm: '2' };

/** A product can be saved (as a draft, if more is missing) once it has a code and a name. */
export const canSave = (i: ProductInput) => !!i.code.trim() && !!i.name.trim();

const FIELD: Partial<Record<ProductIssue, keyof ProductInput>> = {
  'no-code': 'code',
  'no-name': 'name',
  'unknown-type': 'materialType',
  'bad-size': 'lengthMm',
  'width-over-length': 'widthMm',
  'bad-pack': 'pcsPerBox',
  'm2-per-box-mismatch': 'm2PerBox',
  'bad-price': 'priceThb',
  'bad-faces': 'faces',
};

/** The server's own check, shown at each field as it is typed (a product with any is saved as a draft). */
export function fieldIssues(i: ProductInput): Partial<Record<keyof ProductInput, ProductIssue>> {
  const out: Partial<Record<keyof ProductInput, ProductIssue>> = {};
  for (const issue of validateProduct(productFromInput(i), { typeIds: MATERIAL_TYPES.map((t) => t.id) })) {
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
