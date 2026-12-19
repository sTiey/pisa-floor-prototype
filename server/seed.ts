import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { demoCatalog } from '../src/catalog/demo';
import { MATERIAL_TYPES } from '../src/catalog/formula';
import { asProduct, libraryFromCsv } from './library';
import { brandIdFor, insertListing, insertProduct, setSupplies } from './repo';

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
  // the demo's wall finishes other than tiles have no formula to price them by yet: not in a real shop's list
  const priced = demoCatalog.products.filter((p) => MATERIAL_TYPES.some((t) => t.id === p.materialType));
  if (empty(db, 'persons')) {
    const add = db.prepare('INSERT INTO persons (id, name, role, shop_id) VALUES (?, ?, ?, ?)');
    add.run('sp', 'พนักงาน SP Empire', 'sp', null);
    add.run('tk-owner', 'เจ้าของ TK Homebase', 'owner', 'tk-homebase');
    add.run('tk-staff', 'พนักงาน TK Homebase', 'staff', 'tk-homebase');
    add.run('sample-owner', 'เจ้าของร้านตัวอย่าง', 'owner', 'sample');
  }
  if (empty(db, 'material_types')) {
    const add = db.prepare('INSERT INTO material_types (id, name, used_on, formula, sort) VALUES (?, ?, ?, ?, ?)');
    MATERIAL_TYPES.forEach((t, i) => add.run(t.id, t.name, t.usedOn, JSON.stringify(t.formula), i));
  }
  if (empty(db, 'shops')) {
    const add = db.prepare('INSERT INTO shops (id, name, address) VALUES (?, ?, ?)');
    add.run('sample', demoCatalog.shop.name, '');
    add.run('tk-homebase', 'TK Homebase', 'หาดใหญ่ สงขลา');
  }
  if (empty(db, 'products')) {
    for (const b of demoCatalog.brands) brandIdFor(db, b.name, b);
    for (const p of priced) insertProduct(db, 'sample', p, { status: 'live', issues: [] });
    const lib = libraryFromCsv(readFileSync(path.join(root, 'data/reference_catalog.csv'), 'utf8'));
    for (const p of lib.products) {
      const brandId = brandIdFor(db, p.brand);
      insertProduct(db, 'library', asProduct(p, `lib-${p.code}`, brandId), { status: p.status, issues: p.issues, source: p.source });
    }
  }
  for (const shop of ['sample', 'tk-homebase'])
    if (!db.prepare('SELECT 1 FROM shop_supplies WHERE shop_id = ?').get(shop)) setSupplies(db, shop, demoCatalog.supplies.accessories, demoCatalog.supplies.groutColors);
  if (empty(db, 'listings')) {
    for (const p of priced) insertListing(db, 'sample', p.id, p.priceThb, 'live');
    const lib = db.prepare("SELECT id, list_price_thb FROM products WHERE owner = 'library' AND status = 'live' AND used_on = 'floor'").all() as { id: string; list_price_thb: number }[];
    for (const p of lib) insertListing(db, 'tk-homebase', p.id, p.list_price_thb, 'live');
  }
}
