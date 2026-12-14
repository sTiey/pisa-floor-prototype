import { T } from '../text';
import type { ProductInput } from './backoffice';
import type { MaterialType } from './formula';
import type { Finish, Look } from './types';

/*
 * One row of a shop's sheet into a product (spec 2026-12-12 §8): the headers may be the back office's own
 * Thai words (the template), the template's keys, or data/reference_catalog.csv's columns; the values the
 * app's own Thai words or plain English. Used by the browser (template) and the server (preview, commit).
 */

export type Field = Exclude<keyof ProductInput, 'texture'>;
const F = T.admin.products.fields;

/** The headers each field is read from (case and spaces ignored). The first is the template's. */
export const COLUMNS: Record<Field, string[]> = {
  code: [F.code, 'รหัส', 'code', 'sku'],
  name: [F.name, 'ชื่อ', 'name', 'series_model'],
  brandName: [F.brandName, 'brand'],
  materialType: [F.materialType, 'material_type', 'category'],
  usedOn: ['ใช้กับ', 'used_on'],
  look: [F.look, 'look'],
  lengthMm: [F.lengthMm, 'ยาว', 'length_mm', 'size_l_mm'],
  widthMm: [F.widthMm, 'กว้าง', 'width_mm', 'size_w_mm'],
  thicknessMm: [F.thicknessMm, 'หนา', 'thickness_mm'],
  pcsPerBox: [F.pcsPerBox, 'pcs_per_box'],
  m2PerBox: [F.m2PerBox, 'm2_per_box'],
  priceThb: [F.priceThb, 'ราคา', 'price_thb', 'price'],
  priceUnit: [F.priceUnit, 'price_unit'],
  rectified: [F.rectified, 'ขอบตัดตรง', 'rectified', 'rectified_edge'],
  finish: [F.finish, 'finish'],
  faces: [F.faces, 'จำนวนลาย', 'faces', 'variation_faces'],
  jointMm: [F.jointMm, 'ร่องยาแนว', 'joint_mm', 'recommended_joint_mm'],
};

const key = (s: string) => s.toLowerCase().replace(/\s+/g, '');

/** A number as typed: commas, ฿ and a unit after it allowed; blank or words = none (never 0). */
export function num(s: string | undefined): number | undefined {
  const m = (s ?? '').replace(/[,฿\s]/g, '').match(/^-?\d*\.?\d+/);
  return m ? Number(m[0]) : undefined;
}

const yes = (s: string) => /^(ใช่|มี|y|yes|true|1|✓)$/i.test(s.trim());

/** What a price is per, from how people write it: a box, a square metre or a piece; unknown = null (an error, never a guess). */
export function unitOf(raw: string): 'box' | 'm2' | 'piece' | null {
  const k = raw.toLowerCase().replace(/\s+/g, '').replace(/^(ต่อ|per)/, '');
  if (k === '' || k === 'กล่อง' || k === 'box' || k === 'ctn' || k === 'carton') return 'box';
  if (['ตร.ม.', 'ตร.ม', 'ตรม', 'ตารางเมตร', 'm2', 'm²', 'sq.m', 'sq.m.', 'sqm', 'ตม.'].includes(k)) return 'm2';
  if (['แผ่น', 'pcs', 'pc', 'piece', 'pieces', 'ชิ้น'].includes(k)) return 'piece';
  return null;
}

function typeOf(raw: string, types: MaterialType[]): MaterialType | undefined {
  const k = key(raw);
  if (k === 'floor') return types.find((t) => t.id === 'ceramic');
  if (k === 'wall') return types.find((t) => t.id === 'wall-ceramic');
  return types.find((t) => key(t.id) === k || key(t.name) === k);
}

function lookOf(raw: string): Look | undefined {
  const k = key(raw);
  for (const l of ['wood', 'stone', 'plain'] as Look[]) if (k === l || k === key(T.looks[l]) || k === key(T.shop.looks[l])) return l;
  return undefined;
}

function finishOf(raw: string): Finish | undefined {
  const k = key(raw);
  for (const f of ['polished', 'gloss', 'matte', 'structured'] as Finish[]) if (k === f || k === key(T.finish[f])) return f;
  if (/gloss/.test(k)) return 'gloss';
  if (/rough|structur/.test(k)) return 'structured';
  if (/matt/.test(k)) return 'matte';
  return undefined;
}

/** What a row has in a field, by any of the field's headers ('' if none): shown back when it cannot be read. */
export function cellOf(rec: Record<string, string>, f: Field): string {
  const byKey = new Map(Object.entries(rec).map(([k, v]) => [key(k), (v ?? '').toString().trim()]));
  for (const h of COLUMNS[f]) {
    const v = byKey.get(key(h));
    if (v) return v;
  }
  return '';
}

/** The row as a product to save, or what is missing or unreadable (`missing:<field>`, `bad:<field>`). */
export function mapRow(rec: Record<string, string>, types: MaterialType[]): { input?: ProductInput; issues: string[] } {
  const cell = (f: Field) => cellOf(rec, f);
  const issues: string[] = [];
  const need = (f: Field) => {
    const v = cell(f);
    if (!v) issues.push(`missing:${f}`);
    return v;
  };
  const number = (f: Field, required: boolean): number | undefined => {
    const v = required ? need(f) : cell(f);
    if (!v) return undefined;
    const n = num(v);
    if (n === undefined) issues.push(`bad:${f}`);
    return n;
  };

  const code = need('code');
  const name = need('name');
  const typeRaw = need('materialType');
  const type = typeRaw ? typeOf(typeRaw, types) : undefined;
  if (typeRaw && !type) issues.push('bad:materialType');
  const a = number('lengthMm', true) ?? 0, b = number('widthMm', true) ?? 0;
  const lengthMm = Math.max(a, b), widthMm = Math.min(a, b);
  let pcsPerBox = number('pcsPerBox', false) ?? 0;
  let m2PerBox = number('m2PerBox', false) ?? 0;
  const area = (lengthMm * widthMm) / 1e6;
  if (!pcsPerBox && m2PerBox && area) pcsPerBox = Math.round(m2PerBox / area);
  if (!m2PerBox && pcsPerBox && area) m2PerBox = Math.round(pcsPerBox * area * 100) / 100;
  if (!pcsPerBox && !m2PerBox && !issues.some((i) => i.endsWith('PerBox'))) issues.push('missing:pcsPerBox');
  const unit = unitOf(cell('priceUnit'));
  if (!unit) issues.push('bad:priceUnit');
  // a price per piece is kept per box (spec 2026-12-12 §13.1): x pieces per box
  const priceThb = (number('priceThb', true) ?? 0) * (unit === 'piece' ? pcsPerBox : 1);
  // a price typed as 0 or less is said with the row's other problems, not only once they are fixed (UX review)
  const typedPrice = num(cell('priceThb'));
  if (typedPrice !== undefined && !(typedPrice > 0)) issues.push('bad-price');
  const priceUnit: 'box' | 'm2' = unit === 'm2' ? 'm2' : 'box';
  const lookRaw = cell('look');
  const look = lookRaw ? lookOf(lookRaw) : 'plain';
  if (!look) issues.push('bad:look');
  const finishRaw = cell('finish');
  const finish = finishRaw ? finishOf(finishRaw) : 'matte';
  if (!finish) issues.push('bad:finish');
  const rectified = yes(cell('rectified'));
  const usedRaw = key(cell('usedOn'));
  const usedOn = usedRaw === 'wall' || usedRaw === 'ผนัง' ? 'wall' : usedRaw === 'floor' || usedRaw === 'พื้น' ? 'floor' : (type?.usedOn ?? 'floor');
  const faces = Math.max(1, Math.round(number('faces', false) ?? 1));
  const jointMm = number('jointMm', false) ?? (rectified ? 2 : 3);
  const thicknessMm = number('thicknessMm', false) ?? 8;
  if (issues.length) return { issues };
  return {
    issues,
    input: {
      code,
      name,
      brandName: cell('brandName'),
      materialType: type!.id,
      usedOn,
      look: look!,
      lengthMm,
      widthMm,
      thicknessMm,
      pcsPerBox,
      m2PerBox,
      priceThb,
      priceUnit,
      rectified,
      finish: finish!,
      faces,
      jointMm,
    },
  };
}

/** The template's columns, in order. */
export const TEMPLATE_FIELDS: Field[] = ['code', 'name', 'brandName', 'materialType', 'look', 'lengthMm', 'widthMm', 'thicknessMm', 'pcsPerBox', 'm2PerBox', 'priceThb', 'priceUnit', 'finish', 'rectified', 'faces', 'jointMm'];
