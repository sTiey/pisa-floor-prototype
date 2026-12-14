import type { LibraryRow } from '../catalog/backoffice';

/** The Library's two tabs: what the shop does not sell yet (where it picks), and what it sells already. */
export type LibraryTab = 'new' | 'listed';

export const libraryTabs = (rows: LibraryRow[]): { id: LibraryTab; count: number }[] => [
  { id: 'new', count: rows.filter((r) => !r.listed).length },
  { id: 'listed', count: rows.filter((r) => r.listed).length },
];

/** The rows a tab, a brand, a word (name or code) and a kind of material leave. */
export function libraryView(rows: LibraryRow[], q: { tab: LibraryTab; brand: string; text: string; type: string }): LibraryRow[] {
  const t = q.text.trim().toLowerCase();
  return rows.filter(
    (r) => r.listed === (q.tab === 'listed') && (!q.brand || r.brandName === q.brand) && (!q.type || r.product.materialType === q.type) && (!t || `${r.product.name} ${r.product.code}`.toLowerCase().includes(t)),
  );
}
