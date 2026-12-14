import { parseCsv } from '../catalog/csv';
import { COLUMNS, TEMPLATE_FIELDS } from '../catalog/importMap';
import { MATERIAL_TYPES } from '../catalog/formula';
import { T } from '../text';

export { parseCsv } from '../catalog/csv';

/** CSV bytes as text: UTF-8 (BOM dropped), else Thai Windows' own (windows-874, what Excel there saves). */
export function decodeText(bytes: ArrayBuffer): string {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder('windows-874').decode(bytes);
  }
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/** The first row with anything in it is the header; each later row (blank ones skipped) keeps its Excel row number as `_row`. */
export function toRecords(table: string[][]): { header: string[]; rows: Record<string, string>[] } {
  const filled = (r: string[]) => r.some((c) => (c ?? '').toString().trim());
  const at = table.findIndex(filled);
  if (at < 0) return { header: [], rows: [] };
  const header = table[at].map((h) => (h ?? '').toString().trim());
  const rows: Record<string, string>[] = [];
  for (let i = at + 1; i < table.length; i++) {
    if (!filled(table[i])) continue;
    const rec: Record<string, string> = {};
    header.forEach((h, j) => h && (rec[h] = (table[i][j] ?? '').toString().trim()));
    rec._row = String(i + 1);
    rows.push(rec);
  }
  return { header, rows };
}

const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** The template to fill: the back office's Thai headers, a floor tile and a wall tile as examples. A BOM so Excel reads it as UTF-8. */
export function templateCsv(): string {
  const head = TEMPLATE_FIELDS.map((f) => COLUMNS[f][0]);
  const type = (id: string) => MATERIAL_TYPES.find((t) => t.id === id)!.name;
  const examples = [
    ['DEMO-6060', 'ตัวอย่าง ลายหิน 60x60', 'แบรนด์ตัวอย่าง', type('ceramic'), T.looks.stone, '600', '600', '9', '4', '1.44', '459', T.admin.products.units.box, T.finish.matte, 'ใช่', '4', '2'],
    ['DEMO-3060W', 'ตัวอย่าง กระเบื้องผนัง 30x60', 'แบรนด์ตัวอย่าง', type('wall-ceramic'), T.looks.plain, '600', '300', '8', '8', '1.44', '389', T.admin.products.units.box, T.finish.gloss, 'ไม่', '2', '2'],
  ];
  return '﻿' + [head, ...examples].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/** A shop's file as rows of cells: .xlsx (read in the browser, the reader loaded only now) or .csv. */
export async function readSheet(file: File): Promise<string[][]> {
  if (/\.xlsx$/i.test(file.name)) {
    const { readSheet: read } = await import('read-excel-file/browser');
    const rows = await read(file);
    return rows.map((r) => r.map((c) => (c === null || c === undefined ? '' : c instanceof Date ? c.toISOString().slice(0, 10) : String(c))));
  }
  if (/\.csv$/i.test(file.name)) return parseCsv(decodeText(await file.arrayBuffer()));
  throw new Error('not a sheet');
}
