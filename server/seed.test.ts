import { describe, expect, test } from 'vitest';
import { demoCatalog } from '../src/catalog/demo';
import { migrate, openDb } from './db';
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
  test('the sample shop sells every demo tile at its demo price (not the wall finishes with no formula yet)', () => {
    const db = fresh();
    expect(count(db, "SELECT count(*) AS n FROM listings WHERE shop_id = 'sample' AND status = 'live'")).toBe(demoCatalog.products.filter((p) => ['ceramic', 'wall-ceramic'].includes(p.materialType)).length);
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
      expect(count(db, 'SELECT count(*) AS n FROM shop_supplies WHERE shop_id = ?', s)).toBe(4);
      expect(count(db, 'SELECT count(*) AS n FROM shop_grout WHERE shop_id = ?', s)).toBe(6);
    }
    expect(count(db, 'SELECT count(*) AS n FROM material_types')).toBe(2);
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
