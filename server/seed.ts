import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { demoCatalog } from '../src/catalog/demo';
import { MATERIAL_TYPES } from '../src/catalog/formula';
import { PLATFORM_DEFAULTS } from '../src/catalog/settings';
import { asProduct, LIBRARY_CSV, libraryFromCsv } from './library';
import { addWallSupplies, brandIdFor, insertListing, insertProduct, setSupplies } from './repo';

/*
 * What a new back office starts with (spec 2026-12-12 §11): the four people of the "acting as" switch,
 * the material types, the Library from the reference catalogue, the sample shop (the demo tiles, made-up
 * brands) and TK Homebase selling every live floor tile of the Library. Each part goes in only when its
 * table is empty, so running it again never overwrites what SP or a shop has entered (§13.1).
 */

const empty = (db: DatabaseSync, table: string) => (db.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n === 0;

export function seedIfEmpty(db: DatabaseSync, root: string): void {
  db.exec('BEGIN');
  try {
    seed(db, root);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

function seed(db: DatabaseSync, root: string) {
  if (empty(db, 'persons')) {
    const add = db.prepare('INSERT INTO persons (id, name, role, shop_id) VALUES (?, ?, ?, ?)');
    add.run('sp', 'พนักงาน SP Empire', 'sp', null);
    add.run('tk-owner', 'เจ้าของ TK Homebase', 'owner', 'tk-homebase');
    add.run('tk-staff', 'พนักงาน TK Homebase', 'staff', 'tk-homebase');
    add.run('sample-owner', 'เจ้าของร้านตัวอย่าง', 'owner', 'sample');
  }
  if (empty(db, 'material_types')) addTypes(db);
  if (empty(db, 'shops')) {
    const add = db.prepare('INSERT INTO shops (id, name, address) VALUES (?, ?, ?)');
    add.run('sample', demoCatalog.shop.name, '');
    add.run('tk-homebase', 'TK Homebase', 'หาดใหญ่ สงขลา');
  }
  if (empty(db, 'products')) {
    for (const b of demoCatalog.brands) brandIdFor(db, b.name, b);
    for (const p of demoCatalog.products) insertProduct(db, 'sample', p, { status: 'live', issues: [] });
    addLibrary(db, root);
  }
  for (const shop of ['sample', 'tk-homebase'])
    if (!db.prepare('SELECT 1 FROM shop_supplies WHERE shop_id = ?').get(shop)) setSupplies(db, shop, demoCatalog.supplies);
  if (empty(db, 'listings')) {
    for (const p of demoCatalog.products) insertListing(db, 'sample', p.id, p.priceThb, 'live');
    const lib = db.prepare("SELECT id, list_price_thb FROM products WHERE owner = 'library' AND status = 'live' AND used_on = 'floor'").all() as { id: string; list_price_thb: number }[];
    for (const p of lib) insertListing(db, 'tk-homebase', p.id, p.list_price_thb, 'live');
  }
}

/** The kinds of material the database has not got yet; the names and the order of them all. */
function addTypes(db: DatabaseSync) {
  const add = db.prepare('INSERT INTO material_types (id, name, used_on, formula, sort) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET sort = excluded.sort, name = excluded.name');
  MATERIAL_TYPES.forEach((t, i) => add.run(t.id, t.name, t.usedOn, JSON.stringify(t.formula), i));
}

const has = (db: DatabaseSync, id: string) => !!db.prepare('SELECT 1 FROM products WHERE id = ?').get(id);

/** The Library's products the database has not got yet. */
function addLibrary(db: DatabaseSync, root: string) {
  for (const p of libraryFromCsv(readFileSync(path.join(root, LIBRARY_CSV), 'utf8')).products)
    if (!has(db, `lib-${p.code}`)) insertProduct(db, 'library', asProduct(p, `lib-${p.code}`, brandIdFor(db, p.brand)), { status: p.status, issues: p.issues, source: p.source });
}

/** The spare % walls were first given: its source counted the cuts in, which the layout counts itself (2026-12-19). */
const OLD_WALL_SPARE = 15;

/**
 * Walls for a back office that was there before them (2026-12-19), run once by a migration: the kinds of material, the
 * Library's wall finishes, what every shop sells with them, the sample shop's own. Only adds, but for the platform's
 * own wall spare %: what a shop has set, or listed, stays as it is. A new database gets all of it from its seed.
 */
export function addWalls(db: DatabaseSync, root: string): void {
  if (empty(db, 'products')) return;
  addTypes(db);
  const wall = db.prepare("SELECT formula FROM material_types WHERE id = 'wall-ceramic'").get() as { formula: string };
  const was = JSON.parse(wall.formula) as { sparePercent: number };
  if (was.sparePercent === OLD_WALL_SPARE)
    db.prepare("UPDATE material_types SET formula = ? WHERE id = 'wall-ceramic'").run(JSON.stringify({ ...was, sparePercent: MATERIAL_TYPES.find((t) => t.id === 'wall-ceramic')!.formula.sparePercent }));
  addLibrary(db, root);
  for (const { id } of db.prepare('SELECT id FROM shops').all() as { id: string }[]) addWallSupplies(db, id, demoCatalog.supplies.walls ?? []);
  if (!db.prepare("SELECT 1 FROM shops WHERE id = 'sample'").get()) return;
  const brands = new Map(demoCatalog.brands.map((b) => [b.id, brandIdFor(db, b.name, b)]));
  for (const p of demoCatalog.products) {
    if (p.usedOn !== 'wall' || has(db, p.id)) continue;
    insertProduct(db, 'sample', { ...p, brandId: brands.get(p.brandId)! }, { status: 'live', issues: [] });
    insertListing(db, 'sample', p.id, p.priceThb, 'live');
  }
}

/**
 * The design settings for a back office that was there before them (2026-12-21), run by a migration: each kind's
 * formula set gets the numbers it has not got yet (adhesive bands, grout factor, tile sizes, coats, roll tiers) as
 * they come; a number already there stays. The platform's own get theirs if missing.
 */
export function fillSettings(db: DatabaseSync): void {
  const rows = db.prepare('SELECT id, formula FROM material_types').all() as { id: string; formula: string }[];
  const set = db.prepare('UPDATE material_types SET formula = ? WHERE id = ?');
  for (const r of rows) {
    const t = MATERIAL_TYPES.find((x) => x.id === r.id);
    if (!t) continue;
    const was = JSON.parse(r.formula) as Record<string, unknown>;
    const next = { ...was };
    for (const k of ['adhesive', 'groutFactor', 'sizes', 'coats', 'paperTiers'] as const) if (next[k] === undefined && t.formula[k] !== undefined) next[k] = t.formula[k];
    if (JSON.stringify(next) !== JSON.stringify(was)) set.run(JSON.stringify(next), r.id);
  }
  const add = db.prepare('INSERT OR IGNORE INTO platform_settings (key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(PLATFORM_DEFAULTS)) add.run(k, String(v));
}
