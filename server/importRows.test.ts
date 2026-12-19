import { describe, expect, test } from 'vitest';
import type { Person } from '../src/catalog/backoffice';
import { migrate, openDb } from './db';
import { commitImport, previewImport } from './importRows';
import { listListings, saveOwnProduct } from './repo';
import { seedIfEmpty } from './seed';

const owner: Person = { id: 'tk-owner', name: 'เจ้าของ TK Homebase', role: 'owner', shopId: 'tk-homebase' };
const TK = 'tk-homebase';
const fresh = () => {
  const db = openDb(':memory:');
  migrate(db);
  seedIfEmpty(db, process.cwd());
  // the shop's own product that the file updates; and a Library tile it does not sell yet
  saveOwnProduct(db, owner, TK, { code: 'OWN-1', name: 'ของร้าน', brandName: 'ร้านทำเอง', materialType: 'ceramic', usedOn: 'floor', look: 'plain', lengthMm: 600, widthMm: 600, thicknessMm: 9, pcsPerBox: 4, m2PerBox: 1.44, priceThb: 400, priceUnit: 'box', rectified: true, finish: 'matte', faces: 1, jointMm: 2 });
  db.prepare("DELETE FROM listings WHERE shop_id = ? AND product_id = 'lib-1264291'").run(TK);
  return db;
};
const row = (code: string, over: Record<string, string> = {}) => ({
  รหัสสินค้า: code,
  ชื่อสินค้า: `สินค้า ${code}`,
  แบรนด์: 'ร้านทำเอง',
  ชนิดวัสดุ: 'เซรามิก/พอร์ซเลน',
  'ยาว (มม.)': '600',
  'กว้าง (มม.)': '600',
  'แผ่น/กล่อง': '4',
  'ตร.ม./กล่อง': '1.44',
  'หนา (มม.)': '9',
  'ขอบตัดตรง (rectified)': 'ใช่',
  'ราคา (บาท)': '450',
  ...over,
});
const FILE = [
  row('NEW-1'), // new
  row('own-1', { ชื่อสินค้า: 'ของร้าน', 'ราคา (บาท)': '420' }), // the shop's own, price changed (code case differs)
  row('1264291', { แบรนด์: 'COTTO', 'ราคา (บาท)': '520' }), // in the Library, not yet sold here
  row('BAD-1', { 'ราคา (บาท)': 'abc' }), // wrong
];

describe('importing a shop\'s file', () => {
  test('the preview sorts every row and says why the wrong ones are wrong', () => {
    const p = previewImport(fresh(), TK, FILE);
    expect(p.add.map((a) => a.code)).toEqual(['NEW-1']);
    expect(p.update).toEqual([expect.objectContaining({ code: 'OWN-1', changes: [{ field: 'priceThb', from: '400', to: '420' }] })]);
    expect(p.library).toEqual([expect.objectContaining({ code: '1264291', productId: 'lib-1264291' })]);
    expect(p.errors).toEqual([expect.objectContaining({ row: 5, issues: ['bad:priceThb'] })]);
  });

  test('a code twice in one file: the later row is an error', () => {
    const p = previewImport(fresh(), TK, [row('DUP'), row('dup')]);
    expect(p.add).toHaveLength(1);
    expect(p.errors).toEqual([{ row: 3, issues: ['duplicate-code'] }]);
  });

  test('a row the same as what the shop has: counted as unchanged', () => {
    expect(previewImport(fresh(), TK, [row('OWN-1', { 'ราคา (บาท)': '400', ชื่อสินค้า: 'ของร้าน' })]).unchanged).toBe(1);
  });

  test('confirming adds, updates and pulls; products not in the file are left alone', () => {
    const db = fresh();
    const before = listListings(db, TK);
    const untouched = before.find((r) => r.product.code === '1245600')!;
    const res = commitImport(db, owner, TK, FILE, ['lib-1264291']);
    expect(res).toEqual({ added: 1, updated: 1, pulled: 1 });
    const after = listListings(db, TK);
    expect(after).toHaveLength(before.length + 2);
    expect(after.find((r) => r.product.code === 'OWN-1')!.product.priceThb).toBe(420);
    expect(after.find((r) => r.product.code === '1264291')!.product.priceThb).toBe(520);
    expect(after.find((r) => r.listingId === untouched.listingId)!.product.priceThb).toBe(untouched.product.priceThb);
  });

  test('a Library match not chosen comes in as the shop\'s own product', () => {
    const db = fresh();
    commitImport(db, owner, TK, [row('1264291', { แบรนด์: 'COTTO' })], []);
    expect(listListings(db, TK).find((r) => r.product.code === '1264291')!.source).toBe('own');
  });
});

describe('a sheet listing Library tiles the shop already sells (code review I5)', () => {
  test('the price is updated on the tile it sells, no second product made', () => {
    const db = fresh();
    const sold = listListings(db, TK).find((r) => r.product.code === '1245600')!; // COTTO, sold by TK from the seed
    const rows = [row('1245600', { แบรนด์: 'COTTO', 'ราคา (บาท)': '1,150' })];
    const p = previewImport(db, TK, rows);
    expect(p.add).toEqual([]);
    expect(p.update).toEqual([expect.objectContaining({ code: '1245600', listingId: sold.listingId, changes: [{ field: 'priceThb', from: String(sold.product.priceThb), to: '1150' }] })]);
    commitImport(db, owner, TK, rows, []);
    const after = listListings(db, TK).filter((r) => r.product.code === '1245600');
    expect(after).toHaveLength(1);
    expect(after[0].product.priceThb).toBe(1150);
    expect(after[0].source).toBe('library');
  });

  test('the same price: unchanged', () => {
    const db = fresh();
    const sold = listListings(db, TK).find((r) => r.product.code === '1245600')!;
    expect(previewImport(db, TK, [row('1245600', { แบรนด์: 'COTTO', 'ราคา (บาท)': String(sold.product.priceThb) })]).unchanged).toBe(1);
  });
});

describe('wall finishes in a sheet (2026-12-19)', () => {
  const PAINT = { code: 'C1', name: 'เขียวเสจ', brand: 'b', material_type: 'wall-coat', m2_per_box: '35', price: '500', color: '#A7B19A' };
  const SLAT = { code: 'S1', name: 'ระแนง', brand: 'b', material_type: 'ระแนง', length_mm: '2400', width_mm: '160', thickness_mm: '20', pcs_per_box: '2', price: '700', ribs: '5', gap_mm: '10', pack: 'กล่อง' };

  test('only what a kind needs: no size for a paint, no pieces for a wallpaper', () => {
    const db = fresh();
    commitImport(db, owner, TK, [PAINT, SLAT, { code: 'R1', name: 'ลินิน', brand: 'b', material_type: 'วอลเปเปอร์', length_mm: '10000', width_mm: '530', price: '900' }], []);
    const at = (code: string) => listListings(db, TK).find((r) => r.product.code === code)!;
    expect(at('C1')).toMatchObject({ status: 'live', product: { pack: 'can', m2PerBox: 35, texture: { base: '#a7b19a' } } });
    expect(at('S1')).toMatchObject({ status: 'live', product: { pack: 'box', relief: { count: 5, gapMm: 10 } } });
    expect(at('R1')).toMatchObject({ status: 'live', product: { pack: 'roll', m2PerBox: 5.3 } });
    expect(previewImport(db, TK, [PAINT, SLAT])).toMatchObject({ unchanged: 2, errors: [], update: [] });
  });

  test('a row with blanks keeps what the product has; a new colour is said', () => {
    const db = fresh();
    commitImport(db, owner, TK, [PAINT, SLAT], []);
    const { ribs: _r, gap_mm: _g, pack: _p, ...bare } = SLAT;
    expect(previewImport(db, TK, [bare])).toMatchObject({ unchanged: 1 });
    expect(previewImport(db, TK, [{ ...PAINT, color: '#000000' }]).update[0].changes).toEqual([{ field: 'hex', from: '#a7b19a', to: '#000000' }]);
  });

  test('a paint with no colour, or one that cannot be read, is said', () => {
    const errors = previewImport(fresh(), TK, [{ ...PAINT, color: '' }, { ...PAINT, code: 'C2', color: 'เขียว' }]).errors;
    expect(errors.map((e) => e.issues)).toEqual([['missing:hex'], ['bad:hex']]);
  });

  test('a price by the board or by the m2 is kept by what it is sold in; a unit it is not sold in is said (review 2026-12-19)', () => {
    const db = fresh();
    const price = (row: Record<string, string>) => {
      const p = previewImport(db, TK, [row]);
      return p.errors[0]?.issues ?? p.add[0].input.priceThb;
    };
    expect(price({ ...SLAT, pack: 'แพ็ก', price: '200', price_unit: 'แผ่น' })).toBe(400);
    expect(price({ ...SLAT, pack: 'แพ็ก', price: '200', price_unit: 'แพ็ก' })).toBe(200);
    expect(price({ ...SLAT, pack: 'แพ็ก', price: '200', price_unit: 'กล่อง' })).toEqual(['bad:priceUnit']);
    expect(price({ code: 'R2', name: 'ลินิน', brand: 'b', material_type: 'วอลเปเปอร์', length_mm: '10000', width_mm: '530', price: '250', price_unit: 'ตร.ม.' })).toBe(1325);
    expect(price({ code: 'P2', name: 'แผ่น', brand: 'b', material_type: 'แผ่นผนัง', length_mm: '2440', width_mm: '1220', thickness_mm: '3', price: '350', price_unit: 'ตร.ม.' })).toBeCloseTo(1041.95, 1);
  });

  test('a sheet of codes and prices changes prices and nothing else, whatever the product', () => {
    const db = fresh();
    const panel = { code: 'P1', name: 'บุนุ่ม', brand: 'b', material_type: 'แผ่นผนัง', length_mm: '600', width_mm: '600', thickness_mm: '40', pcs_per_box: '4', price: '900', pack: 'แพ็ก', soft: 'ใช่' };
    const tile = { code: 'T1', name: 'ไม้', brand: 'b', material_type: 'กระเบื้องพื้น', look: 'wood', length_mm: '1200', width_mm: '200', thickness_mm: '10', pcs_per_box: '5', m2_per_box: '1.2', price: '690', finish: 'structured', faces: '8' };
    commitImport(db, owner, TK, [PAINT, SLAT, panel, tile], []);
    const rows = ['C1', 'S1', 'P1', 'T1'].map((code) => ({ code, price: '1234' }));
    const p = previewImport(db, TK, rows);
    expect(p.errors).toEqual([]);
    expect(p.update.map((u) => u.changes.map((c) => c.field))).toEqual([['priceThb'], ['priceThb'], ['priceThb'], ['priceThb']]);
    // another size: the m2 of a box follows
    expect(previewImport(db, TK, [{ code: 'T1', width_mm: '150' }]).update[0].changes.map((c) => [c.field, c.to])).toEqual([['widthMm', '150'], ['m2PerBox', '0.9']]);
  });

  test('sizes typed in centimetres, and a board with no thickness, do not go on sale', () => {
    const roll = { code: 'R3', name: 'ลินิน', brand: 'b', material_type: 'วอลเปเปอร์', length_mm: '10', width_mm: '53', price: '900' };
    expect(previewImport(fresh(), TK, [roll, { ...SLAT, thickness_mm: '' }]).errors.map((e) => e.issues)).toEqual([['odd-roll'], ['missing:thicknessMm']]);
  });
});
