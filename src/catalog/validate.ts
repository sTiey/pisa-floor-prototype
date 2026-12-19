import { allowedPatterns } from '../engine/layout';
import { formKindOf } from './kindForm';
import type { ProductInput } from './backoffice';
import { productFromInput } from './productInput';
import type { Product } from './types';

export type ProductIssue =
  | 'unknown-type'
  | 'no-code'
  | 'no-name'
  | 'bad-size'
  | 'width-over-length'
  | 'bad-pack'
  | 'bad-pieces'
  | 'bad-cover'
  | 'bad-ribs'
  | 'no-gap'
  | 'no-ribs'
  | 'bad-thickness'
  | 'odd-size'
  | 'odd-roll'
  | 'no-color'
  | 'm2-per-box-mismatch'
  | 'bad-price'
  | 'bad-faces'
  | 'bad-spare'
  | 'pattern-not-possible';

/** A tile's or a board's longer side, and how thick either is at most (mm); a roll's width and length. */
const SIDE = [90, 6000], THICK = 100, ROLL = { wide: [300, 1600], long: [2000, 60000] };

/**
 * Checks a product before it goes live (the back office's automatic check, spec 2026-12-12 §6): a product
 * with any issue stays a draft. Retailer spec fields are often wrong. A brand is only a name: any goes.
 */
export function validateProduct(p: Product, ctx: { typeIds: string[] }): ProductIssue[] {
  const out: ProductIssue[] = [];
  if (!ctx.typeIds.includes(p.materialType)) out.push('unknown-type');
  if (!p.code?.trim()) out.push('no-code');
  if (!p.name?.trim()) out.push('no-name');
  const { lengthMm: L, widthMm: W } = p.tile;
  const kind = formKindOf(p), byCover = kind === 'paint' || kind === 'plaster';
  if (byCover && !(p.m2PerBox > 0)) out.push('bad-cover');
  // ribs with nothing left between them once their grooves are cut, or no grooves at all
  if (p.relief?.kind === 'ribs') {
    if (!(p.relief.gapMm > 0)) out.push('no-gap');
    else if (W > 0 && !(W / p.relief.count > p.relief.gapMm)) out.push('bad-ribs');
  }
  if (!(L > 0 && W > 0)) out.push('bad-size');
  if (W > L) out.push('width-over-length');
  // sizes no maker sells: most often typed in another unit, and a quote ten times off
  else if (L > 0 && W > 0 && kind === 'roll' && !(W >= ROLL.wide[0] && W <= ROLL.wide[1] && L >= ROLL.long[0] && L <= ROLL.long[1])) out.push('odd-roll');
  else if (L > 0 && W > 0 && kind !== 'roll' && !byCover && !(L >= SIDE[0] && L <= SIDE[1])) out.push('odd-size');
  if (!(p.thicknessMm > 0 && p.thicknessMm <= THICK)) out.push('bad-thickness');
  // (a board's or a roll's m2 is worked out from its size: kindForm.ts)
  if (kind !== 'tile' && !byCover && !(p.pcsPerBox >= 1 && Number.isInteger(p.pcsPerBox))) out.push('bad-pieces');
  if (kind === 'tile' && !(p.pcsPerBox >= 1 && Number.isInteger(p.pcsPerBox) && p.m2PerBox > 0)) out.push('bad-pack');
  else if (kind === 'tile' && L > 0 && W > 0 && Math.abs((p.pcsPerBox * L * W) / 1e6 - p.m2PerBox) > 0.01 * p.m2PerBox) out.push('m2-per-box-mismatch');
  if (!(p.priceThb > 0)) out.push('bad-price');
  if (!(p.faces >= 1 && Number.isInteger(p.faces))) out.push('bad-faces');
  const r = p.rules;
  if (r?.sparePercent !== undefined && !(r.sparePercent >= 0 && r.sparePercent <= 30)) out.push('bad-spare');
  if (r?.patterns && L > 0 && W > 0 && r.patterns.some((x) => !allowedPatterns(p.tile).includes(x))) out.push('pattern-not-possible');
  return out;
}

/** The same check on what a shop has typed, with what is lost once it is made a product: a colour or ribs never given. */
export function validateInput(i: ProductInput, ctx: { typeIds: string[] }): ProductIssue[] {
  const out = validateProduct(productFromInput(i), ctx), kind = formKindOf(i);
  if ((kind === 'paint' || kind === 'plaster') && !i.texture) out.push('no-color');
  if (kind === 'slat' && i.relief?.kind === 'ribs' && !(i.relief.count > 0) && i.relief.gapMm > 0) out.push('no-ribs');
  return out;
}
