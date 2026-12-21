import type { Person } from '../catalog/backoffice';

/** The back office's pages, in menu order. */
export type Page = 'products' | 'library' | 'import' | 'formulas' | 'shop' | 'settings';
const PAGES: Page[] = ['products', 'library', 'import', 'formulas', 'shop', 'settings'];

/** The places in the menu: adding from the Library or a sheet is a way of adding products, not a place of its own. */
const MENU: Page[] = ['products', 'formulas', 'shop'];

/** What the person sees in the menu: shop staff do not set prices and formulas (the server says no as well). */
export function menuFor(p: Person): Page[] {
  if (p.role === 'sp') return [...MENU, 'settings'];
  return p.role === 'staff' ? MENU.filter((x) => x !== 'formulas') : MENU;
}

/** The menu place a page belongs to: the Library and the import page are part of the products. */
export const sectionOf = (p: Page): Page => (p === 'library' || p === 'import' ? 'products' : p);

export interface Route {
  page: Page;
  id?: string;
}

export function parseHash(hash: string): Route {
  const [page, id] = hash.replace(/^#\/?/, '').split('/');
  if (!PAGES.includes(page as Page)) return { page: 'products' };
  return id ? { page: page as Page, id: decodeURIComponent(id) } : { page: page as Page };
}

export const hashOf = (r: Route) => `#/${r.page}${r.id ? `/${encodeURIComponent(r.id)}` : ''}`;

/** The letter in a round mark: a Thai name's first consonant (เ แ โ ใ ไ are written before it), else its first letter. */
export const initialOf = (name: string) => name.trim().replace(/^[เแโใไ]+/, '').slice(0, 1).toUpperCase() || '·';
