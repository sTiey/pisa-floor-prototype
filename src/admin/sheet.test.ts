import { describe, expect, test } from 'vitest';
import { MATERIAL_TYPES } from '../catalog/formula';
import { mapRow } from '../catalog/importMap';
import { decodeText, templateCsv, toRecords } from './sheet';
import { parseCsv } from '../catalog/csv';

describe('reading a file a shop sends', () => {
  test('Thai saved by Excel on Thai Windows (windows-874) reads as Thai', () => {
    const tis620 = new Uint8Array([0xa1, 0xc3, 0xd0, 0xe0, 0xba, 0xd7, 0xe9, 0xcd, 0xa7]);
    expect(decodeText(tis620.buffer)).toBe('กระเบื้อง');
  });

  test('UTF-8 with a BOM loses the BOM', () => {
    const bytes = new TextEncoder().encode('﻿รหัส,ชื่อ');
    expect(decodeText(bytes.buffer as ArrayBuffer)).toBe('รหัส,ชื่อ');
  });

  test('blank rows before the header are skipped; each row keeps its Excel row number', () => {
    const { header, rows } = toRecords([[''], ['code', 'name'], ['A1', 'One'], ['', ''], ['B2', 'Two']]);
    expect(header).toEqual(['code', 'name']);
    expect(rows).toEqual([
      { code: 'A1', name: 'One', _row: '3' },
      { code: 'B2', name: 'Two', _row: '5' },
    ]);
  });

  test('the template reads back as two good products (a floor tile, a wall tile)', () => {
    const { rows } = toRecords(parseCsv(templateCsv()));
    expect(rows).toHaveLength(2);
    const mapped = rows.map((r) => mapRow(r, MATERIAL_TYPES));
    expect(mapped.map((m) => m.issues)).toEqual([[], []]);
    expect(mapped.map((m) => m.input!.usedOn)).toEqual(['floor', 'wall']);
  });
});
