import type { DatabaseSync } from 'node:sqlite';
import type { Person, ProductInput } from '../src/catalog/backoffice';
import type { ImportPreview } from '../src/catalog/importPreview';
import { cellOf, mapRow } from '../src/catalog/importMap';
import { formKindOf, settle } from '../src/catalog/kindForm';
import { inputFromProduct } from '../src/catalog/productInput';
import type { Product } from '../src/catalog/types';
import { validateInput } from '../src/catalog/validate';
import { tx } from './tx';
import { listListings, materialTypes, patchListing, pullFromLibrary, saveOwnProduct } from './repo';

/*
 * A shop's sheet into its products (spec 2026-12-12 §8): rows matched on code (case ignored) — the shop's own
 * product is updated, a Library product of the same brand and code is offered to pull, anything else is new.
 * Products not in the file are left alone. Wrong rows are said why and skipped. One transaction on commit.
 */

export type { ImportPreview };

type Plan =
  | { kind: 'add'; row: number; input: ProductInput }
  | { kind: 'update'; row: number; input: ProductInput; listingId: string; changes: ImportPreview['update'][number]['changes'] }
  | { kind: 'library'; row: number; input: ProductInput; productId: string }
  | { kind: 'price'; row: number; input: ProductInput; listingId: string; changes: ImportPreview['update'][number]['changes'] }
  | { kind: 'same'; row: number }
  | { kind: 'error'; row: number; issues: string[] };

const low = (s: string) => s.trim().toLowerCase();
const COMPARE: (keyof ProductInput)[] = ['name', 'brandName', 'materialType', 'usedOn', 'look', 'lengthMm', 'widthMm', 'thicknessMm', 'pcsPerBox', 'm2PerBox', 'priceThb', 'priceUnit', 'rectified', 'finish', 'faces', 'jointMm', 'pack', 'relief'];

/** What a sheet has no column for stays as the product has it: how thick a board's back is and its colour, a plaster's own grain. */
function over(input: ProductInput, was: Product): ProductInput {
  if (input.materialType !== was.materialType || formKindOf(was) === 'tile') return input;
  const relief = input.relief && was.relief && input.relief.kind === was.relief.kind ? ({ ...was.relief, ...input.relief, ...(was.relief.kind === 'ribs' ? { baseMm: was.relief.baseMm } : { softMm: was.relief.softMm }) } as ProductInput['relief']) : input.relief;
  const { texture: t } = input, same = !t || (t.kind === 'cement' && was.texture.kind !== 'wood' && t.base === was.texture.base);
  return { ...input, texture: same ? was.texture : t, ...(relief ? { relief } : {}) };
}

/** The row's price by the unit this product is sold by at the shop. */
function priceFor(p: Product, i: ProductInput): number {
  if (i.priceUnit === p.priceUnit) return i.priceThb;
  return Math.round((p.priceUnit === 'box' ? i.priceThb * p.m2PerBox : i.priceThb / p.m2PerBox) * 100) / 100;
}

/** A figure as the preview shows it changed. */
const show = (v: unknown) => (v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));

function plan(db: DatabaseSync, shopId: string, rows: Record<string, string>[]): Plan[] {
  const types = materialTypes(db);
  const typeIds = types.map((t) => t.id);
  const sells = listListings(db, shopId);
  const own = new Map(sells.filter((r) => r.source === 'own').map((r) => [low(r.product.code), r]));
  // Library tiles the shop sells already, by brand and code: a row for one sets its price, never makes a second product
  const sold = new Map(sells.filter((r) => r.source === 'library').map((r) => [`${low(r.brandName)}|${low(r.product.code)}`, r]));
  const listed = new Set(sells.map((r) => r.product.id));
  const library = db.prepare("SELECT p.id, p.code, b.name AS brand FROM products p JOIN brands b ON b.id = p.brand_id WHERE p.owner = 'library' AND p.status = 'live'").all() as { id: string; code: string; brand: string }[];
  const seen = new Set<string>();
  return rows.map((rec, i) => {
    const row = Number(rec._row) || i + 2;
    const code = low(cellOf(rec, 'code'));
    const mine = own.get(code);
    const selling = mine ? undefined : sold.get(`${low(cellOf(rec, 'brandName'))}|${code}`);
    const { input: read, issues } = mapRow(rec, types, mine ?? selling);
    if (!read) return { kind: 'error', row, issues };
    const input = settle(mine ? over(read, mine.product) : read);
    if (seen.has(code)) return { kind: 'error', row, issues: ['duplicate-code'] };
    seen.add(code);
    const check = validateInput(input, { typeIds });
    if (check.length) return { kind: 'error', row, issues: check };
    if (mine) {
      const was: Record<string, unknown> = { ...inputFromProduct(mine.product, mine.brandName) };
      const changes = COMPARE.filter((f) => show(was[f]) !== show(input[f])).map((f) => ({ field: f as string, from: show(was[f]), to: show(input[f]) }));
      const colour = (t: ProductInput['texture']) => (t && t.kind !== 'wood' ? t.base : '');
      if (read.texture && colour(read.texture) !== colour(mine.product.texture)) changes.push({ field: 'hex', from: colour(mine.product.texture), to: colour(read.texture) });
      // the code stays as the shop wrote it first (matched case-blind, not renamed by the file)
      return changes.length ? { kind: 'update', row, input: { ...input, code: mine.product.code }, listingId: mine.listingId, changes } : { kind: 'same', row };
    }
    if (selling) {
      const priceThb = priceFor(selling.product, input);
      return selling.product.priceThb === priceThb
        ? { kind: 'same', row }
        : { kind: 'price', row, input: { ...input, priceThb }, listingId: selling.listingId, changes: [{ field: 'priceThb', from: String(selling.product.priceThb), to: String(priceThb) }] };
    }
    const lib = library.find((l) => low(l.code) === code && low(l.brand) === low(input.brandName) && !listed.has(l.id));
    if (lib) return { kind: 'library', row, input, productId: lib.id };
    return { kind: 'add', row, input };
  });
}

export function previewImport(db: DatabaseSync, shopId: string, rows: Record<string, string>[]): ImportPreview {
  const out: ImportPreview = { add: [], update: [], library: [], errors: [], unchanged: 0 };
  for (const p of plan(db, shopId, rows)) {
    if (p.kind === 'add') out.add.push({ row: p.row, code: p.input.code, name: p.input.name, input: p.input });
    else if (p.kind === 'update' || p.kind === 'price') out.update.push({ row: p.row, code: p.input.code, listingId: p.listingId, changes: p.changes });
    else if (p.kind === 'library') out.library.push({ row: p.row, code: p.input.code, name: p.input.name, productId: p.productId });
    else if (p.kind === 'error') out.errors.push({ row: p.row, issues: p.issues });
    else out.unchanged++;
  }
  return out;
}

/** Does what the preview showed, rows with errors skipped, all in one transaction. `useLibrary`: the Library matches the shop chose to pull. */
export function commitImport(db: DatabaseSync, who: Person, shopId: string, rows: Record<string, string>[], useLibrary: string[]): { added: number; updated: number; pulled: number } {
  const res = { added: 0, updated: 0, pulled: 0 };
  tx(db, () => {
    for (const p of plan(db, shopId, rows)) {
      if (p.kind === 'update') saveOwnProduct(db, who, shopId, p.input, p.listingId), res.updated++;
      else if (p.kind === 'price') patchListing(db, who, shopId, p.listingId, { priceThb: p.input.priceThb }), res.updated++;
      else if (p.kind === 'library' && useLibrary.includes(p.productId)) {
        const [row] = pullFromLibrary(db, who, shopId, [p.productId]);
        if (row && p.input.priceThb > 0) patchListing(db, who, shopId, row.listingId, { priceThb: p.input.priceThb });
        res.pulled++;
      } else if (p.kind === 'add' || p.kind === 'library') saveOwnProduct(db, who, shopId, p.input), res.added++;
    }
  });
  return res;
}
