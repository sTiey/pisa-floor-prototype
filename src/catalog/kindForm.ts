import type { ProductInput } from './backoffice';
import { MATERIAL_TYPES } from './formula';
import type { PackUnit, Product, Relief } from './types';
import { coatOf, isSkin, wallKindOf } from './wallKinds';

/*
 * What a shop gives for each kind of material (Tai 2026-12-19: the back office for walls "easy, and the same way as
 * floors"). A finish that is not tiles needs far fewer figures than a tile: the rest follow from its kind. They are
 * filled in here alone, for the form, the server and a sheet, so that none of them saves half a product.
 */

/** What each kind may be sold in, the usual first; tiles: boxes, or by the m2. */
export const PACKS: Record<'slat' | 'sheet' | 'roll' | 'paint' | 'plaster', PackUnit[]> = {
  slat: ['pack', 'sheet', 'box'],
  sheet: ['sheet', 'pack', 'box'],
  roll: ['roll'],
  paint: ['can'],
  plaster: ['set', 'can'],
};

export type FormKind = 'tile' | keyof typeof PACKS;

/** The form a kind of material is filled in by. */
export function formKindOf(p: Pick<Product, 'materialType'>): FormKind {
  const k = wallKindOf(p);
  return k === 'coat' ? coatOf(p) : k;
}

/** A slatted board's back: this much of its thickness, so the ribs stand clear of it. */
const BACK = 0.2;
/** A padded panel is rounded over this much of its thickness, at most SOFT_MM. */
const SOFT = 0.4, SOFT_MM = 16;

const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

export const ribsOfInput = (i: Pick<ProductInput, 'relief'>) => (i.relief?.kind === 'ribs' ? i.relief : undefined);

function reliefOf(i: ProductInput, kind: FormKind): Relief | undefined {
  const r = i.relief;
  if (kind === 'slat' && r?.kind === 'ribs' && r.count > 0) return { ...r, count: Math.round(r.count), baseMm: r.baseMm > 0 && r.baseMm < i.thicknessMm ? r.baseMm : round(i.thicknessMm * BACK, 1) };
  if (kind === 'sheet' && r?.kind === 'soft') return { kind: 'soft', softMm: r.softMm > 0 && r.softMm <= i.thicknessMm / 2 ? r.softMm : Math.min(SOFT_MM, round(i.thicknessMm * SOFT, 1)) };
  return undefined;
}

/** A product as typed, with the figures its kind settles put in. A tile's are all the shop's own. */
export function settle(i: ProductInput): ProductInput {
  const kind = formKindOf(i);
  const { pack: _p, relief: _r, ...tile } = i;
  const usedOn = MATERIAL_TYPES.find((t) => t.id === i.materialType)?.usedOn ?? i.usedOn;
  if (kind === 'tile') return { ...tile, usedOn };
  const pack = i.pack && PACKS[kind].includes(i.pack) ? i.pack : PACKS[kind][0];
  const all = { ...tile, usedOn, pack, priceUnit: 'box' as const, rectified: true, faces: Math.max(1, Math.round(i.faces) || 1) };
  if (kind === 'paint' || kind === 'plaster')
    // a pack goes by the m2 it covers: counted as pieces of a m2 each
    return { ...all, look: 'plain', faces: 1, lengthMm: 1000, widthMm: 1000, thicknessMm: kind === 'paint' ? 0.2 : 2, pcsPerBox: Math.max(1, Math.round(i.m2PerBox) || 1), jointMm: 0 };
  // a m2 figure the shop's own papers round is kept; one that is not the size's is worked out again
  // sold by the board: one is one
  const pcsPerBox = kind === 'roll' || pack === 'sheet' ? 1 : i.pcsPerBox;
  const m2 = (pcsPerBox * i.lengthMm * i.widthMm) / 1e6;
  const m2PerBox = m2 > 0 && Math.abs(i.m2PerBox - m2) <= 0.01 * m2 ? i.m2PerBox : round(m2, 3);
  if (kind === 'roll') return { ...all, look: 'plain', faces: 1, thicknessMm: 0.5, pcsPerBox, m2PerBox, jointMm: 0 };
  const relief = reliefOf(i, kind);
  return { ...all, pcsPerBox, m2PerBox, jointMm: kind === 'slat' || relief ? 0 : i.jointMm, ...(relief ? { relief } : {}) };
}

/**
 * What one photo of it shows (mm): a tile's face; of a board or a roll, its whole width and as much of its length (the
 * picture runs on along it); of a plaster, a square metre of wall. Paint has none: it is a colour.
 */
export function photoShape(p: Pick<Product, 'materialType' | 'tile'>): { lengthMm: number; widthMm: number } | null {
  const kind = formKindOf(p);
  if (kind === 'paint') return null;
  if (kind === 'slat' || kind === 'roll') return { lengthMm: p.tile.widthMm, widthMm: p.tile.widthMm };
  return p.tile;
}

/** The piece of material its drawn face is drawn as (paint too: a square metre of it). */
export const drawnAs = (p: Product): Product => (wallKindOf(p) === 'tile' ? p : { ...p, tile: photoShape(p) ?? p.tile });

/** Its picture goes on over the whole wall, no edges of its own in it. */
export const seamless = (p: Pick<Product, 'materialType'>) => isSkin(wallKindOf(p)) || wallKindOf(p) === 'slat';
