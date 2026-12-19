import { num } from '../catalog/importMap';
import { photoShape } from '../catalog/kindForm';
import type { Product } from '../catalog/types';

/** A price typed in the list: above 0, or null (the old price is kept, never 0 or less saved by accident). */
export function readPrice(text: string): number | null {
  const v = num(text);
  return v !== undefined && v > 0 ? v : null;
}

/** The product shows as it is: material pictures, at least one face photo, or a paint, which is its colour. */
export const hasPhoto = (p: Product, faceFiles: (string | null)[]) => !!p.maps || photoShape(p) === null || faceFiles.some(Boolean);

/**
 * What leaving the price field does. Only a price typed differently from what the field opened with is saved: a field
 * re-opened on a stale price must never write it back (UX review 2026-12-14). Blank, 0 or below is refused.
 */
export function priceChange(text: string, opened: string): { kind: 'none' } | { kind: 'bad' } | { kind: 'save'; value: number } {
  if (text.trim() === opened.trim()) return { kind: 'none' };
  const v = readPrice(text);
  return v === null ? { kind: 'bad' } : { kind: 'save', value: v };
}

/** A product's own spare %: blank = the shop's figure; 0 to 30 kept; anything else refused, never cut down quietly. */
export function readSpare(text: string): { ok: true; value: number | null } | { ok: false } {
  if (text.trim() === '') return { ok: true, value: null };
  const v = num(text);
  return v !== undefined && v >= 0 && v <= 30 ? { ok: true, value: v } : { ok: false };
}
