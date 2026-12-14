import type { FormulaPage } from '../catalog/backoffice';
import { T } from '../text';

const P = T.admin.products;

/** The shop's spare % for a kind of material: its own figure, else the platform's; null without the formulas. */
export function shopSpare(page: FormulaPage | null, type: string): number | null {
  if (!page) return null;
  const t = page.types.find((x) => x.id === type);
  if (!t) return null;
  return page.overrides[t.id]?.sparePercent ?? t.formula.sparePercent;
}

/** Stock in words: in the shop, or to order (within so many days, when the shop said). */
export const stockText = (stock: string, leadDays: number) => (stock === 'in' ? P.stock.in : leadDays > 0 ? P.orderIn(leadDays) : P.stock.order);
