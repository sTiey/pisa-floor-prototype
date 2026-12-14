import type { ListingRow } from '../catalog/backoffice';
import { hasPhoto } from './listPrice';

/** The tabs over the product list: every product, by state, and those still drawn (no photo). */
export type ListTab = 'all' | 'live' | 'draft' | 'stopped' | 'noPhoto';
const TABS: ListTab[] = ['all', 'live', 'draft', 'stopped', 'noPhoto'];

const inTab = (r: ListingRow, tab: ListTab) => (tab === 'all' ? true : tab === 'noPhoto' ? !hasPhoto(r.product, r.faceFiles) : r.status === tab);

/**
 * Each tab with how many it holds (one row of tabs in place of a state filter, a photo tick box and a count).
 * A tab that adds nothing is left out: empty, or holding every product ("all 26 · on sale 26" said nothing,
 * UX review 2026-12-14). "All" and the tab open now always stay (a tab must not vanish under the person).
 */
export function tabsOf(rows: ListingRow[], open: ListTab = 'all'): { id: ListTab; count: number }[] {
  return TABS.map((id) => ({ id, count: rows.filter((r) => inTab(r, id)).length })).filter((t) => t.id === 'all' || t.id === open || (t.count > 0 && t.count < rows.length));
}

/** The kinds of material the shop sells, in the order of the first of each (one kind: no kind filter). */
export const kindsOf = (rows: { product: { materialType: string } }[]) => [...new Set(rows.map((r) => r.product.materialType))];

/** Drawn cards get a mark only when others are photos; when every one is drawn, one line says so instead. */
export const markDrawn = (rows: ListingRow[]) => {
  const drawn = rows.filter((r) => !hasPhoto(r.product, r.faceFiles)).length;
  return drawn > 0 && drawn < rows.length;
};

export interface ListQuery {
  tab: ListTab;
  text: string;
  type: string;
  /** 'todo': drafts, then products on sale without a photo, then the rest on sale, stopped last; each part by name. */
  order?: 'todo';
}

/** The rows a tab, a word (name, code or brand) and a kind of material leave. */
export function listView(rows: ListingRow[], q: ListQuery): ListingRow[] {
  const t = q.text.trim().toLowerCase();
  const out = rows.filter((r) => inTab(r, q.tab) && (!q.type || r.product.materialType === q.type) && (!t || `${r.product.name} ${r.product.code} ${r.brandName}`.toLowerCase().includes(t)));
  if (q.order !== 'todo') return out;
  const rank = (r: ListingRow) => (r.status === 'draft' ? 0 : r.status === 'stopped' ? 3 : !hasPhoto(r.product, r.faceFiles) ? 1 : 2);
  return out.sort((a, b) => rank(a) - rank(b) || a.product.name.localeCompare(b.product.name, 'th'));
}
