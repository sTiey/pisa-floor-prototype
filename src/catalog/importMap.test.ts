import { describe, expect, test } from 'vitest';
import { MATERIAL_TYPES } from './formula';
import { cellOf, mapRow, num } from './importMap';

describe('numbers as people type them in a sheet', () => {
  test('commas, baht signs and units', () => {
    expect(num('1,290')).toBe(1290);
    expect(num('฿499')).toBe(499);
    expect(num('1.44 ตร.ม.')).toBe(1.44);
    expect(num(' 600 ')).toBe(600);
  });

  test('blank or words: no number (not 0)', () => {
    expect(num('')).toBeUndefined();
    expect(num(undefined)).toBeUndefined();
    expect(num('abc')).toBeUndefined();
  });
});

describe('a row into a product', () => {
  const thai = {
    รหัสสินค้า: 'KT6012',
    ชื่อสินค้า: 'หินอ่อนขาว',
    แบรนด์: 'โรงงานใกล้บ้าน',
    ชนิดวัสดุ: 'เซรามิก/พอร์ซเลน',
    'ยาว (มม.)': '600',
    'กว้าง (มม.)': '600',
    'แผ่น/กล่อง': '4',
    'ตร.ม./กล่อง': '1.44',
    'ราคา (บาท)': '฿390',
    ราคาต่อ: 'กล่อง',
    ผิว: 'ผิวด้าน',
    'ขอบตัดตรง (rectified)': 'ใช่',
    ลาย: 'ลายหิน',
  };

  test('Thai headers and the app\'s own words', () => {
    const { input, issues } = mapRow(thai, MATERIAL_TYPES);
    expect(issues).toEqual([]);
    expect(input).toMatchObject({ code: 'KT6012', materialType: 'ceramic', usedOn: 'floor', finish: 'matte', rectified: true, priceUnit: 'box', priceThb: 390, look: 'stone', lengthMm: 600 });
  });

  test('the reference catalogue\'s English headers', () => {
    const { input, issues } = mapRow(
      { sku: '1264291', series_model: 'Madrid White', brand: 'COTTO', category: 'floor', size_w_mm: '600', size_l_mm: '600', pcs_per_box: '4', m2_per_box: '1.44', price_thb: '499', price_unit: 'per box', finish: 'glossy', rectified_edge: 'yes' },
      MATERIAL_TYPES,
    );
    expect(issues).toEqual([]);
    expect(input).toMatchObject({ code: '1264291', brandName: 'COTTO', materialType: 'ceramic', finish: 'gloss', rectified: true });
  });

  test('a price that is not a number, and a missing code, are named', () => {
    const { issues } = mapRow({ ...thai, รหัสสินค้า: '', 'ราคา (บาท)': 'abc' }, MATERIAL_TYPES);
    expect(issues).toEqual(expect.arrayContaining(['missing:code', 'bad:priceThb']));
  });

  test('every problem of a row at once: a price of 0 is said with a missing name (UX review 2026-12-14)', () => {
    const { issues } = mapRow({ ...thai, ชื่อสินค้า: '', 'ราคา (บาท)': '0' }, MATERIAL_TYPES);
    expect(issues).toEqual(expect.arrayContaining(['missing:name', 'bad-price']));
  });

  test('what the sheet has in a field, by any of its headers (to show what was typed)', () => {
    expect(cellOf({ ...thai, ลาย: 'หินอ่อนลาย' }, 'look')).toBe('หินอ่อนลาย');
    expect(cellOf({ code: 'A1' }, 'code')).toBe('A1');
    expect(cellOf({}, 'finish')).toBe('');
  });

  test('pieces or m2 per box: the other worked out from the size', () => {
    const { input } = mapRow({ ...thai, 'ตร.ม./กล่อง': '' }, MATERIAL_TYPES);
    expect(input!.m2PerBox).toBe(1.44);
  });
});

describe('the price unit (code review I7: never per box by mistake)', () => {
  const base = {
    รหัสสินค้า: 'U1', ชื่อสินค้า: 'หน่วย', แบรนด์: 'ร้าน', ชนิดวัสดุ: 'ceramic',
    'ยาว (มม.)': '600', 'กว้าง (มม.)': '600', 'แผ่น/กล่อง': '4', 'ตร.ม./กล่อง': '1.44', 'ราคา (บาท)': '100',
  };
  const unit = (u: string) => mapRow({ ...base, ราคาต่อ: u }, MATERIAL_TYPES);

  test('the ways people write a box and a square metre', () => {
    for (const u of ['กล่อง', 'ต่อกล่อง', 'box', 'per box', 'Box', '']) expect(unit(u).input?.priceUnit, u).toBe('box');
    for (const u of ['ตร.ม.', 'ตรม', 'ตารางเมตร', 'm2', 'm²', 'sq.m', 'sqm', 'per m2']) expect(unit(u).input?.priceUnit, u).toBe('m2');
  });

  test('a price per piece becomes a price per box (x pieces per box)', () => {
    for (const u of ['แผ่น', 'ต่อแผ่น', 'pcs', 'piece']) expect(unit(u).input, u).toMatchObject({ priceUnit: 'box', priceThb: 400 });
  });

  test('anything else is said, not guessed', () => {
    expect(unit('ชุด').issues).toEqual(['bad:priceUnit']);
  });
});
