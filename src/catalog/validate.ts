import { allowedPatterns } from '../engine/layout';
import type { Brand, Product } from './types';

export type ProductIssue =
  | 'unknown-brand'
  | 'bad-size'
  | 'width-over-length'
  | 'bad-pack'
  | 'm2-per-box-mismatch'
  | 'bad-price'
  | 'bad-faces'
  | 'bad-spare'
  | 'pattern-not-possible';

/** Checks a product row a brand sends before it goes live. Retailer spec fields are often wrong. */
export function validateProduct(p: Product, brands: Brand[]): ProductIssue[] {
  const out: ProductIssue[] = [];
  if (!brands.some((b) => b.id === p.brandId)) out.push('unknown-brand');
  const { lengthMm: L, widthMm: W } = p.tile;
  if (!(L > 0 && W > 0)) out.push('bad-size');
  if (W > L) out.push('width-over-length');
  if (!(p.pcsPerBox >= 1 && Number.isInteger(p.pcsPerBox) && p.m2PerBox > 0)) out.push('bad-pack');
  else if (L > 0 && W > 0 && Math.abs((p.pcsPerBox * L * W) / 1e6 - p.m2PerBox) > 0.01 * p.m2PerBox) out.push('m2-per-box-mismatch');
  if (!(p.priceThb > 0)) out.push('bad-price');
  if (!(p.faces >= 1 && Number.isInteger(p.faces))) out.push('bad-faces');
  const r = p.rules;
  if (r?.sparePercent !== undefined && !(r.sparePercent >= 0 && r.sparePercent <= 30)) out.push('bad-spare');
  if (r?.patterns && L > 0 && W > 0 && r.patterns.some((x) => !allowedPatterns(p.tile).includes(x))) out.push('pattern-not-possible');
  return out;
}
