import type { Product } from './types';

/*
 * What an inside wall is finished with, by how it goes up (Tai 2026-12-19: not tiles alone: wallpaper, slats and
 * the rest): that decides how it is drawn, which ways it can be laid and how it is counted.
 */

/** slat: narrow ribbed boards · sheet: boards and panels · roll: wallpaper · coat: paint and plaster · tile: tiles and stone set on adhesive ·
 * trim: mouldings put on over any of them. */
export type WallKind = 'slat' | 'sheet' | 'roll' | 'coat' | 'trim' | 'tile';

const KIND: Record<string, WallKind> = { 'wall-slat': 'slat', 'wall-sheet': 'sheet', 'wall-roll': 'roll', 'wall-coat': 'coat', 'wall-trim': 'trim' };

export const wallKindOf = (p: Pick<Product, 'materialType'>): WallKind => KIND[p.materialType] ?? 'tile';

/** Goes on as a skin with nothing to lay piece by piece: skirting stays over it, and there is no pattern to choose. */
export const isSkin = (k: WallKind) => k === 'roll' || k === 'coat';
