import { pricePerM2 } from '../catalog/demo';
import type { Look, Product } from '../catalog/types';

/** What narrows the tile shop: a look (the row of chips), and brands and sizes (behind the filter button). */
export interface ShopFilter {
  look: Look | 'all';
  brands: string[];
  sizes: string[];
  sort: 'price-asc' | 'price-desc';
}

export const NO_FILTER: ShopFilter = { look: 'all', brands: [], sizes: [], sort: 'price-asc' };

/** A tile's size as the shop names it, short side first, in cm: "20x120". */
export function sizeKey(p: Product): string {
  const a = Math.min(p.tile.lengthMm, p.tile.widthMm) / 10, b = Math.max(p.tile.lengthMm, p.tile.widthMm) / 10;
  return `${a}x${b}`;
}

/** The sizes on offer, each once, smallest tile first. */
export function sizeOptions(list: Product[]): string[] {
  const area = (k: string) => k.split('x').reduce((t, v) => t * Number(v), 1);
  return [...new Set(list.map(sizeKey))].sort((a, b) => area(a) - area(b) || a.localeCompare(b));
}

export function shopList(list: Product[], f: ShopFilter): Product[] {
  const dir = f.sort === 'price-asc' ? 1 : -1;
  return list
    .filter((p) => (f.look === 'all' || p.look === f.look) && (!f.brands.length || f.brands.includes(p.brandId)) && (!f.sizes.length || f.sizes.includes(sizeKey(p))))
    .sort((a, b) => dir * (pricePerM2(a) - pricePerM2(b)));
}

/** How many things the filter button narrows by (the look has its own chips; the order narrows nothing). */
export const filterCount = (f: ShopFilter) => f.brands.length + f.sizes.length;

/** Whole boxes for a floor of `areaM2` with `sparePercent` over: a first figure, before the layout counts cuts. */
export const boxesFor = (p: Product, areaM2: number, sparePercent: number) => (areaM2 > 0 ? Math.ceil((areaM2 * (1 + sparePercent / 100)) / p.m2PerBox - 1e-9) : 0);
