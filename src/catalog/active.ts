import { COATS } from '../engine/wallWork';
import { demoCatalog } from './demo';
import type { FormulaSet } from './formula';
import { effectiveRules, type EffectiveRules } from './rules';
import type { Brand, Catalog, Product } from './types';
import { coatOf } from './wallKinds';

/*
 * The catalogue the app is running on: one shop's (spec 2026-12-12: one plan, one shop). Set once, before
 * the app shows (main.tsx); another shop = the app mounted again. Until then, and where there is no server,
 * the sample shop.
 */

let current: Catalog = demoCatalog;

export function setCatalog(c: Catalog): void {
  current = c;
}

export function catalog(): Catalog {
  return current;
}

/** A product of this shop; an id it does not sell gives its first (plans are pruned on load: plan/storage.ts). */
export function productOf(id: string): Product {
  return current.products.find((p) => p.id === id) ?? current.products[0];
}

export function brandOf(p: Product): Brand {
  return current.brands.find((b) => b.id === p.brandId) ?? { id: p.brandId, name: '' };
}

/** The shop's numbers for this product's kind of material (ceramic if the shop has none for it). */
export function formulaOf(p: Product): FormulaSet {
  return current.formulas[p.materialType] ?? current.formulas.ceramic ?? demoCatalog.formulas.ceramic;
}

/** Coats a paint or a plaster goes on in: the shop's formula set, else today's. */
export const coatsOf = (p: Product): number => formulaOf(p).coats ?? COATS[coatOf(p)];

export function rulesOf(p: Product): EffectiveRules {
  return effectiveRules(p, formulaOf(p), current.supplies);
}

export const pricePerM2 = (p: Product) => (p.priceUnit === 'box' ? p.priceThb / p.m2PerBox : p.priceThb);
/** What one box costs: what the shopper buys (meeting 2026-12-11: tiles are priced by the box, not the m²; laying stays by the m²). */
export const pricePerBox = (p: Product) => (p.priceUnit === 'box' ? p.priceThb : p.priceThb * p.m2PerBox);
