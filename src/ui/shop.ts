import { pricePerBox } from '../catalog/active';
import { wallKindOf } from '../catalog/wallKinds';
import type { Look, Product, UsedOn } from '../catalog/types';

/** What narrows the tile shop: a look (the row of chips), and brands and sizes (behind the filter button). */
export interface ShopFilter {
  /** What is being tiled: a floor takes floor tiles only; a wall takes wall tiles and floor tiles (spec 2026-12-19 §8). */
  on: UsedOn;
  look: ShopLook | 'all';
  brands: string[];
  sizes: string[];
  sort: 'price-asc' | 'price-desc';
}

/** A wall's groups are what it can be finished with (catalog/wallKinds.ts): 'tile' the wall tiles, 'floor' the floor tiles, which may go on a wall too. */
export type WallLook = 'slat' | 'sheet' | 'roll' | 'coat' | 'trim' | 'tile' | 'floor';
export type ShopLook = Look | WallLook;

const FLOOR_LOOKS: Look[] = ['wood', 'stone', 'plain'];
const WALL_LOOKS: WallLook[] = ['slat', 'sheet', 'roll', 'coat', 'trim', 'tile', 'floor'];

/** The group a product is in, shopping for a floor (by its look) or for a wall (by what it is). */
export const lookOf = (p: Product, on: UsedOn): ShopLook => (on === 'floor' ? p.look : p.usedOn === 'floor' ? 'floor' : wallKindOf(p));

/** The groups the shop has for a floor or a wall, in the order a swipe goes: a wall's, only the ones this shop sells. */
export const shopLooks = (list: Product[], on: UsedOn): ShopLook[] => (on === 'floor' ? FLOOR_LOOKS : WALL_LOOKS.filter((l) => list.some((p) => lookOf(p, 'wall') === l)));

export const NO_FILTER: ShopFilter = { on: 'floor', look: 'all', brands: [], sizes: [], sort: 'price-asc' };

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
    .filter((p) => (f.on === 'wall' || p.usedOn === 'floor') && (f.look === 'all' || lookOf(p, f.on) === f.look) && (!f.brands.length || f.brands.includes(p.brandId)) && (!f.sizes.length || f.sizes.includes(sizeKey(p))))
    .sort((a, b) => dir * (pricePerBox(a) - pricePerBox(b)));
}

/** How many things the filter button narrows by (the look has its own chips; the order narrows nothing). */
export const filterCount = (f: ShopFilter) => f.brands.length + f.sizes.length;

/** Whole boxes for a floor of `areaM2` with `sparePercent` over: a first figure, before the layout counts cuts. */
export const boxesFor = (p: Product, areaM2: number, sparePercent: number) => (areaM2 > 0 ? Math.ceil((areaM2 * (1 + sparePercent / 100)) / p.m2PerBox - 1e-9) : 0);

/** The catalog's lookbook rhythm (Tai 2026-12-11): one big, then two side by side, and again; a pair left with one
 *  becomes a big one. */
export function lookRows<P>(items: P[]): P[][] {
  const rows: P[][] = [];
  for (let i = 0; i < items.length; ) {
    const big = rows.length % 2 === 0 || i === items.length - 1;
    rows.push(items.slice(i, i + (big ? 1 : 2)));
    i += big ? 1 : 2;
  }
  return rows;
}

/** A brand page's line under its name: its tagline and how many tiles, or the count alone (a Library brand has no tagline). */
export const brandLine = (tagline: string | undefined, count: string) => (tagline?.trim() ? `${tagline.trim()} · ${count}` : count);
