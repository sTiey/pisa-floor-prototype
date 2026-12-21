import { describe, expect, test } from 'vitest';
import type { Person, ProductInput } from '../src/catalog/backoffice';
import { migrate, openDb } from './db';
import { editableOf } from '../src/catalog/settings';
import { catalogFor, getFormulas, getSettings, listListings, listShops, patchListing, pullFromLibrary, recolorWithoutPhotos, RepoError, saveFormulas, saveOwnProduct, saveSettings } from './repo';
import { seedIfEmpty } from './seed';

const fresh = () => {
  const db = openDb(':memory:');
  migrate(db);
  seedIfEmpty(db, process.cwd());
  return db;
};
const owner: Person = { id: 'tk-owner', name: 'เจ้าของ TK Homebase', role: 'owner', shopId: 'tk-homebase' };
const TK = 'tk-homebase';

const input = (over: Partial<ProductInput> = {}): ProductInput => ({
  code: 'TK-001',
  name: 'กระเบื้องของร้าน',
  brandName: 'โรงงานใกล้บ้าน',
  materialType: 'ceramic',
  usedOn: 'floor',
  look: 'plain',
  lengthMm: 600,
  widthMm: 600,
  thicknessMm: 9,
  pcsPerBox: 4,
  m2PerBox: 1.44,
  priceThb: 390,
  priceUnit: 'box',
  rectified: true,
  finish: 'matte',
  faces: 2,
  jointMm: 2,
  ...over,
});

describe('a shop\'s catalogue for the app', () => {
  test('TK sells live ceramic floor tiles, with its supplies and formula sets', () => {
    const c = catalogFor(fresh(), TK)!;
    expect(c.shop.name).toBe('TK Homebase');
    expect(c.products.length).toBeGreaterThan(10);
    expect(c.products.every((p) => p.materialType === 'ceramic' && p.usedOn === 'floor')).toBe(true);
    expect(c.formulas.ceramic.labor.layPorcelain.thb).toBe(425);
    expect(c.supplies.groutColors).toHaveLength(6);
    expect(c.brands.map((b) => b.name)).toContain('COTTO');
  });

  test('the shop list shows both shops and what each sells', () => {
    const shops = listShops(fresh());
    expect(shops.map((s) => s.id).sort()).toEqual(['sample', TK]);
    expect(shops.find((s) => s.id === TK)!.types).toEqual(['ceramic']);
  });

  test('an unknown shop has no catalogue', () => {
    expect(catalogFor(fresh(), 'nope')).toBeNull();
  });
});

describe('what a shop changes', () => {
  test('a new price shows in the app at once and is written in the history', () => {
    const db = fresh();
    const row = listListings(db, TK).find((r) => r.product.code === '1264291')!;
    patchListing(db, owner, TK, row.listingId, { priceThb: 555 });
    expect(catalogFor(db, TK)!.products.find((p) => p.code === '1264291')!.priceThb).toBe(555);
    const log = db.prepare("SELECT * FROM changes WHERE field = 'priceThb'").all() as { before: string; after: string; person_id: string }[];
    expect(log).toEqual([expect.objectContaining({ before: '499', after: '555', person_id: 'tk-owner' })]);
  });

  test('the Library\'s technical data reaches the shop; its price stays the shop\'s', () => {
    const db = fresh();
    const row = listListings(db, TK).find((r) => r.product.code === '1264291')!;
    patchListing(db, owner, TK, row.listingId, { priceThb: 520 });
    db.prepare("UPDATE products SET thickness_mm = 11 WHERE id = 'lib-1264291'").run();
    const p = catalogFor(db, TK)!.products.find((x) => x.code === '1264291')!;
    expect(p.thicknessMm).toBe(11);
    expect(p.priceThb).toBe(520);
  });

  test('an own product with a wrong m2 per box is a draft, not in the app; put right, it goes live', () => {
    const db = fresh();
    const bad = saveOwnProduct(db, owner, TK, input({ m2PerBox: 1.5 }));
    expect(bad.status).toBe('draft');
    expect(bad.issues).toContain('m2-per-box-mismatch');
    expect(catalogFor(db, TK)!.products.some((p) => p.code === 'TK-001')).toBe(false);
    const good = saveOwnProduct(db, owner, TK, input(), bad.listingId);
    expect(good.status).toBe('live');
    expect(good.source).toBe('own');
    expect(catalogFor(db, TK)!.products.find((p) => p.code === 'TK-001')!.priceThb).toBe(390);
  });

  test('pulling the same Library tile twice lists it once', () => {
    const db = fresh();
    const before = listListings(db, TK).length;
    db.prepare("DELETE FROM listings WHERE product_id = 'lib-1264291'").run();
    pullFromLibrary(db, owner, TK, ['lib-1264291']);
    pullFromLibrary(db, owner, TK, ['lib-1264291']);
    expect(listListings(db, TK)).toHaveLength(before);
  });

  test('stopped: gone from the app, still in the back office', () => {
    const db = fresh();
    const row = listListings(db, TK)[0];
    patchListing(db, owner, TK, row.listingId, { status: 'stopped' });
    expect(catalogFor(db, TK)!.products.some((p) => p.id === row.product.id)).toBe(false);
    expect(listListings(db, TK).find((r) => r.listingId === row.listingId)!.status).toBe('stopped');
  });

  test('a price of 0 makes it a draft', () => {
    const db = fresh();
    const row = listListings(db, TK)[0];
    expect(patchListing(db, owner, TK, row.listingId, { priceThb: 0 }).status).toBe('draft');
  });

  test('the shop\'s labour rate prices its quotes, named as the shop\'s', () => {
    const db = fresh();
    const page = getFormulas(db, TK);
    saveFormulas(db, owner, TK, { ...page, overrides: { ceramic: { labor: { layPorcelain: 500 }, seen: '2026-12-14' } } });
    const f = catalogFor(db, TK)!.formulas.ceramic;
    expect(f.labor.layPorcelain.thb).toBe(500);
    expect(f.labor.layPorcelain.source).toContain('TK Homebase');
  });

  test('a live wall tile is sent to the app, after the floor ones', () => {
    const db = fresh();
    saveOwnProduct(db, owner, TK, input({ code: 'W-1', materialType: 'wall-ceramic', usedOn: 'wall', lengthMm: 600, widthMm: 300, pcsPerBox: 8 }));
    expect(listListings(db, TK).some((r) => r.product.code === 'W-1' && r.status === 'live')).toBe(true);
    const sent = catalogFor(db, TK)!.products;
    expect(sent.at(-1)!.code).toBe('W-1');
    expect(sent[0].usedOn).toBe('floor');
    expect(listShops(db).find((s) => s.id === TK)!.types).toEqual(['ceramic', 'wall-ceramic']);
  });

  test('a wall finish of the shop\'s own: what it typed and what its kind settles reach the app, and come back to be changed', () => {
    const db = fresh();
    const slat = input({ code: 'S-1', materialType: 'wall-slat', look: 'wood', lengthMm: 2400, widthMm: 150, thicknessMm: 15, pcsPerBox: 2, m2PerBox: 0, pack: 'pack', relief: { kind: 'ribs', count: 4, gapMm: 10, baseMm: 0, baseHex: '#1d1c1b' } });
    const row = saveOwnProduct(db, owner, TK, slat);
    expect(row).toMatchObject({ status: 'live', issues: [] });
    const at = () => catalogFor(db, TK)!.products.find((p) => p.code === 'S-1')!;
    expect(at()).toMatchObject({ usedOn: 'wall', pack: 'pack', m2PerBox: 0.72, relief: { count: 4, gapMm: 10, baseMm: 3, baseHex: '#1d1c1b' } });
    saveOwnProduct(db, owner, TK, { ...slat, materialType: 'wall-sheet' }, row.listingId);
    expect(at().relief).toBeUndefined();
    const paint = saveOwnProduct(db, owner, TK, input({ code: 'C-1', materialType: 'wall-coat', m2PerBox: 35, texture: { kind: 'cement', base: '#a7b19a', spread: 0 } }));
    expect(paint).toMatchObject({ status: 'live', product: { pack: 'can', texture: { base: '#a7b19a' } } });
  });

  test('the shop sets what putting up a wall finish costs, and what goes with it', () => {
    const db = fresh();
    const { types: _, ...f } = getFormulas(db, TK);
    expect(f.supplies.walls!.map((w) => w.kind).sort()).toEqual(['corner', 'panel-glue', 'primer']);
    saveFormulas(db, owner, TK, { ...f, overrides: { 'wall-slat': { work: { slat: 350 } } }, supplies: { ...f.supplies, walls: f.supplies.walls!.filter((w) => w.kind !== 'corner').map((w) => ({ ...w, priceThb: 99 })) } });
    const c = catalogFor(db, TK)!;
    expect(c.formulas['wall-slat'].work!.slat!.thb).toBe(350);
    expect(c.supplies.walls!.map((w) => [w.kind, w.priceThb])).toEqual([['panel-glue', 99], ['primer', 99]]);
    expect(c.supplies.accessories).toHaveLength(4);
  });
});

describe('a change that fails half way leaves nothing half done (code review I2)', () => {
  test('formulas with two grout colours of one id: refused, the shop\'s supplies and rates as they were', () => {
    const db = fresh();
    const page = getFormulas(db, TK);
    const twice = { ...page.supplies, groutColors: [page.supplies.groutColors[0], page.supplies.groutColors[0]] };
    expect(() => saveFormulas(db, owner, TK, { ...page, overrides: { ceramic: { labor: { layPorcelain: 999 } } }, supplies: twice })).toThrow();
    const after = getFormulas(db, TK);
    expect(after.supplies).toEqual(page.supplies);
    expect(after.overrides).toEqual(page.overrides);
  });

  test('a code already the shop\'s: refused, and no brand made for it', () => {
    const db = fresh();
    saveOwnProduct(db, owner, TK, input({ code: 'SAME', brandName: 'แบรนด์หนึ่ง' }));
    const brands = (db.prepare('SELECT count(*) AS n FROM brands').get() as { n: number }).n;
    const other = saveOwnProduct(db, owner, TK, input({ code: 'OTHER', brandName: 'แบรนด์หนึ่ง' }));
    expect(() => saveOwnProduct(db, owner, TK, input({ code: 'SAME', brandName: 'แบรนด์หนึ่ง' }), other.listingId)).toThrow();
    expect(() => saveOwnProduct(db, owner, TK, input({ code: 'NEWBRAND-1', brandName: 'แบรนด์ใหม่เอี่ยม' }), 'no-such-listing')).toThrow();
    expect((db.prepare('SELECT count(*) AS n FROM brands').get() as { n: number }).n).toBe(brands);
  });
});

describe('products with no photo get their drawn colour from their name (UX review 4, existing rows too)', () => {
  test('a black Library tile drawn light before is drawn dark after; a tile with photos is left alone', () => {
    const db = fresh();
    db.prepare("UPDATE products SET texture = ? WHERE code = '60366176'").run(JSON.stringify({ kind: 'cement', base: '#d9d6cf', spread: 0.05 }));
    const name = (db.prepare("SELECT name FROM products WHERE code = '60366176'").get() as { name: string }).name;
    expect(name).toMatch(/ดำ|black/i);
    db.prepare("INSERT INTO product_faces (product_id, face, file) VALUES ('lib-1264291', 1, 'x.jpg')").run();
    const keep = (db.prepare("SELECT texture FROM products WHERE id = 'lib-1264291'").get() as { texture: string }).texture;
    recolorWithoutPhotos(db);
    const t = JSON.parse((db.prepare("SELECT texture FROM products WHERE code = '60366176'").get() as { texture: string }).texture);
    expect(t.base ?? t.light).not.toBe('#d9d6cf');
    expect((db.prepare("SELECT texture FROM products WHERE id = 'lib-1264291'").get() as { texture: string }).texture).toBe(keep);
  });

  test('the sample shop\'s demo tiles keep their own drawn looks (they have material pictures)', () => {
    const db = fresh();
    const before = (db.prepare("SELECT texture FROM products WHERE id = 'b-walnut-20120'").get() as { texture: string }).texture;
    recolorWithoutPhotos(db);
    expect((db.prepare("SELECT texture FROM products WHERE id = 'b-walnut-20120'").get() as { texture: string }).texture).toBe(before);
  });
});

describe('design settings (SP, every shop at once)', () => {
  const sp: Person = { id: 'sp', name: 'พนักงาน SP Empire', role: 'sp' };
  const saveOf = (db: ReturnType<typeof fresh>) => {
    const p = getSettings(db);
    return { types: Object.fromEntries(p.types.map((t) => [t.id, editableOf(t.formula)])), platform: p.platform };
  };

  test('a middle adhesive band SP sets reaches every shop\'s catalogue, dated, with one history row', () => {
    const db = fresh();
    const s = saveOf(db);
    s.types.ceramic!.adhesive[1].kg = 4.5;
    saveSettings(db, sp, s);
    const c = catalogFor(db, 'sample')!.formulas.ceramic;
    expect(c.adhesive[1].kg).toBe(4.5);
    expect(c.edited?.adhesive).toBe(new Date().toISOString().slice(0, 10));
    const h = getSettings(db).history;
    expect(h).toHaveLength(1);
    expect(h[0]).toMatchObject({ who: 'พนักงาน SP Empire', entityId: 'ceramic', field: 'adhesive.1.kg', before: '4', after: '4.5' });
  });

  test('one bad value among good ones: nothing is saved, nothing logged', () => {
    const db = fresh();
    const s = saveOf(db);
    s.types.ceramic!.adhesive[1].kg = 4.5;
    s.types['wall-roll']!.paperTiers = [10, 5];
    expect(() => saveSettings(db, sp, s)).toThrow(RepoError);
    expect(catalogFor(db, 'sample')!.formulas.ceramic.adhesive[1].kg).toBe(4);
    expect(getSettings(db).history).toHaveLength(0);
  });

  test('a kind the database has not got is refused', () => {
    const db = fresh();
    const s = saveOf(db);
    expect(() => saveSettings(db, sp, { ...s, types: { ...s.types, granite: s.types.ceramic } })).toThrow(RepoError);
  });

  test('a shop\'s own spare stays its own; the page counts it and the shops selling each kind', () => {
    const db = fresh();
    const page = getFormulas(db, TK);
    saveFormulas(db, owner, TK, { overrides: { ceramic: { sparePercent: 9 } }, supplies: page.supplies, terms: page.terms, vatIncluded: page.vatIncluded });
    const s = saveOf(db);
    s.types.ceramic!.sparePercent = 7;
    saveSettings(db, sp, s);
    expect(catalogFor(db, TK)!.formulas.ceramic.sparePercent).toBe(9);
    expect(catalogFor(db, 'sample')!.formulas.ceramic.sparePercent).toBe(7);
    const p = getSettings(db);
    expect(p.overridden.ceramic.sparePercent).toBe(1);
    expect(p.selling.ceramic).toBe(2);
  });

  test('how long a quote holds goes to the catalogue', () => {
    const db = fresh();
    expect(catalogFor(db, 'sample')!.settings).toEqual({ quoteValidDays: 7 });
    saveSettings(db, sp, { ...saveOf(db), platform: { quoteValidDays: 14 } });
    expect(catalogFor(db, 'sample')!.settings).toEqual({ quoteValidDays: 14 });
  });
});
