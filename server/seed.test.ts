import { describe, expect, test } from 'vitest';
import { demoCatalog } from '../src/catalog/demo';
import { migrate, openDb } from './db';
import { catalogFor } from './repo';
import { MIGRATIONS } from './schema';
import { seedIfEmpty } from './seed';

const fresh = () => {
  const db = openDb(':memory:');
  migrate(db);
  seedIfEmpty(db, process.cwd());
  return db;
};
const count = (db: ReturnType<typeof fresh>, sql: string, ...a: string[]) => (db.prepare(sql).get(...a) as { n: number }).n;
const TABLES = ['persons', 'shops', 'shop_supplies', 'shop_grout', 'brands', 'material_types', 'products', 'listings'];

describe('a new back office', () => {
  test('the sample shop sells every demo product at its demo price, the wall finishes too', () => {
    const db = fresh();
    expect(count(db, "SELECT count(*) AS n FROM listings WHERE shop_id = 'sample' AND status = 'live'")).toBe(demoCatalog.products.length);
    const walnut = db.prepare("SELECT price_thb FROM listings WHERE shop_id = 'sample' AND product_id = 'b-walnut-20120'").get() as { price_thb: number };
    expect(walnut.price_thb).toBe(demoCatalog.products.find((p) => p.id === 'b-walnut-20120')!.priceThb);
  });

  test('TK Homebase sells every live floor tile of the Library at its list price', () => {
    const db = fresh();
    const live = count(db, "SELECT count(*) AS n FROM products WHERE owner = 'library' AND status = 'live' AND used_on = 'floor'");
    expect(live).toBeGreaterThan(10);
    expect(count(db, "SELECT count(*) AS n FROM listings WHERE shop_id = 'tk-homebase'")).toBe(live);
    expect(count(db, "SELECT count(*) AS n FROM listings l JOIN products p ON p.id = l.product_id WHERE l.shop_id = 'tk-homebase' AND l.price_thb != p.list_price_thb")).toBe(0);
  });

  test('both shops have supplies, grout colours and the material types', () => {
    const db = fresh();
    for (const s of ['sample', 'tk-homebase']) {
      expect(count(db, 'SELECT count(*) AS n FROM shop_supplies WHERE shop_id = ?', s)).toBe(7);
      expect(count(db, 'SELECT count(*) AS n FROM shop_grout WHERE shop_id = ?', s)).toBe(6);
    }
    expect(count(db, 'SELECT count(*) AS n FROM material_types')).toBe(7);
  });

  test('seeding again overwrites nothing and adds nothing', () => {
    const db = fresh();
    db.prepare("UPDATE listings SET price_thb = 1 WHERE shop_id = 'tk-homebase' AND product_id = 'lib-1264291'").run();
    const before = TABLES.map((t) => count(db, `SELECT count(*) AS n FROM ${t}`));
    seedIfEmpty(db, process.cwd());
    expect(TABLES.map((t) => count(db, `SELECT count(*) AS n FROM ${t}`))).toEqual(before);
    expect(db.prepare("SELECT price_thb FROM listings WHERE product_id = 'lib-1264291'").get()).toEqual({ price_thb: 1 });
  });
});

describe('a back office from before walls (2026-12-19)', () => {
  /** As the seed left it then: floor and wall tiles, the wall's spare at 15 %, four supplies, with a shop's own changes. */
  const old = () => {
    const db = fresh();
    db.exec(`
      DELETE FROM listings WHERE product_id IN (SELECT id FROM products WHERE used_on = 'wall');
      DELETE FROM products WHERE material_type NOT IN ('ceramic', 'wall-ceramic') OR (used_on = 'wall' AND owner = 'sample');
      DELETE FROM material_types WHERE id NOT IN ('ceramic', 'wall-ceramic');
      UPDATE material_types SET formula = json_set(formula, '$.sparePercent', 15) WHERE id = 'wall-ceramic';
      DELETE FROM shop_supplies WHERE covers IS NOT NULL;
      ALTER TABLE products DROP COLUMN pack; ALTER TABLE products DROP COLUMN relief;
      ALTER TABLE shop_supplies DROP COLUMN covers; ALTER TABLE shop_supplies DROP COLUMN source;
      DROP TABLE platform_settings;
      UPDATE listings SET price_thb = 1 WHERE product_id = 'lib-1264291';
      UPDATE shop_supplies SET price_thb = 7 WHERE shop_id = 'tk-homebase' AND kind = 'grout';
      INSERT INTO shop_formulas VALUES ('tk-homebase', 'wall-ceramic', '{"sparePercent":12}');
      PRAGMA user_version = 2;
    `);
    return db;
  };

  test('gains the wall finishes, and loses nothing a shop has set', () => {
    const db = old();
    const tiles = count(db, "SELECT count(*) AS n FROM listings WHERE shop_id = 'tk-homebase'");
    migrate(db);
    expect(count(db, 'PRAGMA user_version') ?? (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version).toBe(MIGRATIONS.length);
    expect(catalogFor(db, 'sample')!.products.map((p) => p.id).sort()).toEqual(demoCatalog.products.map((p) => p.id).sort());
    const tk = catalogFor(db, 'tk-homebase')!;
    // a shop lists what it sells itself: nothing is put on sale for it
    expect(tk.products).toHaveLength(tiles);
    expect(tk.products.find((p) => p.id === 'lib-1264291')!.priceThb).toBe(1);
    expect(tk.supplies.accessories.find((a) => a.kind === 'grout')!.priceThb).toBe(7);
    expect(tk.supplies.walls).toHaveLength(3);
    expect(tk.formulas['wall-ceramic'].sparePercent).toBe(12);
    expect(catalogFor(db, 'sample')!.formulas['wall-ceramic'].sparePercent).toBe(5);
    expect(count(db, "SELECT count(*) AS n FROM products WHERE owner = 'library' AND material_type = 'wall-slat'")).toBeGreaterThan(0);
  });

  test('done twice: no change', () => {
    const db = old();
    migrate(db);
    const all = () => TABLES.map((t) => db.prepare(`SELECT * FROM ${t}`).all());
    const before = all();
    db.exec(`PRAGMA user_version = ${MIGRATIONS.length - 1}`);
    migrate(db);
    expect(all()).toEqual(before);
  });
});
