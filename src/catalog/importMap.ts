import { T } from '../text';
import type { ProductInput } from './backoffice';
import type { MaterialType } from './formula';
import { formKindOf, PACKS, settle } from './kindForm';
import type { Finish, Look, PackUnit, Product, Relief } from './types';

/*
 * One row of a shop's sheet into a product (spec 2026-12-12 §8): the headers may be the back office's own
 * Thai words (the template), the template's keys, or data/reference_catalog.csv's columns; the values the
 * app's own Thai words or plain English. Used by the browser (template) and the server (preview, commit).
 */

export type Field = Exclude<keyof ProductInput, 'texture' | 'relief'> | 'ribs' | 'gapMm' | 'soft' | 'hex';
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
  // walls: a colour of paint, boards with ribs, padded panels
  pack: [F.pack, 'pack'],
  hex: [F.hex, 'สี', 'color', 'hex'],
  ribs: [F.ribs, 'จำนวนซี่', 'ribs'],
  gapMm: [F.gapMm, 'ร่องระหว่างซี่', 'gap_mm'],
  soft: [F.soft, 'บุนุ่ม', 'soft'],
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

/** What one is sold in, by its Thai or English name. */
function packOf(raw: string): PackUnit | undefined {
  const k = key(raw);
  return (Object.keys(T.per) as PackUnit[]).find((u) => k === u || k === key(T.units[u]));
}

/** A colour as typed: #a7b19a, with or without its #. */
export function hexOf(raw: string): string | undefined {
  const m = raw.trim().match(/^#?([0-9a-f]{6})$/i);
  return m ? `#${m[1].toLowerCase()}` : undefined;
}

function typeOf(raw: string, types: MaterialType[]): MaterialType | undefined {
  const k = key(raw);
  // (the floor tiles' kind was called by its material until 2026-12-19: files made then still read)
  if (['floor', 'เซรามิก/พอร์ซเลน', 'เซรามิก', 'พอร์ซเลน'].includes(k)) return types.find((t) => t.id === 'ceramic');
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

/**
 * A row for a product the shop has already, its blank cells filled with what the product is now: a sheet of codes and
 * new prices changes prices and nothing else. A pack's count and m2 follow a new size unless the row gives them.
 */
function filled(rec: Record<string, string>, types: MaterialType[], { product: p, brandName }: { product: Product; brandName: string }): Record<string, string> {
  const out = { ...rec }, typed = cellOf(rec, 'materialType');
  const put = (f: Field, v: string | number | undefined) => v !== undefined && !cellOf(rec, f) && (out[COLUMNS[f][0]] = String(v));
  put('name', p.name);
  put('brandName', brandName);
  put('materialType', p.materialType);
  // turned into another kind of material: its old figures say nothing of it
  if (typed && typeOf(typed, types)?.id !== p.materialType) return out;
  const sized = (['lengthMm', 'widthMm'] as const).some((f) => cellOf(rec, f)), counted = !!cellOf(rec, 'pcsPerBox'), covers = !!cellOf(rec, 'm2PerBox');
  put('usedOn', p.usedOn);
  put('look', p.look);
  put('lengthMm', p.tile.lengthMm);
  put('widthMm', p.tile.widthMm);
  put('thicknessMm', p.thicknessMm);
  if (!covers || sized) put('pcsPerBox', p.pcsPerBox);
  if (!sized && !counted) put('m2PerBox', p.m2PerBox);
  put('priceThb', p.priceThb);
  put('priceUnit', p.pack ?? p.priceUnit);
  put('rectified', p.rectified ? 'yes' : 'no');
  put('finish', p.finish);
  put('faces', p.faces);
  put('jointMm', p.recommendedJointMm);
  put('pack', p.pack);
  put('hex', p.texture.kind === 'wood' ? p.texture.light : p.texture.base);
  if (p.relief?.kind === 'ribs') put('ribs', p.relief.count), put('gapMm', p.relief.gapMm);
  if (p.relief?.kind === 'soft') put('soft', 'yes');
  return out;
}

/**
 * The row as a product to save, or what is missing or unreadable (`missing:<field>`, `bad:<field>`). `was`: the product
 * it is a row for, when the shop has it already.
 */
export function mapRow(row: Record<string, string>, types: MaterialType[], was?: { product: Product; brandName: string }): { input?: ProductInput; issues: string[] } {
  const rec = was ? filled(row, types, was) : row;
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
  // what a kind has no use for is neither asked for nor read (kindForm.ts fills it in)
  const kind = type ? formKindOf({ materialType: type.id }) : 'tile';
  const byCover = kind === 'paint' || kind === 'plaster';
  const a = byCover ? 0 : (number('lengthMm', true) ?? 0), b = byCover ? 0 : (number('widthMm', true) ?? 0);
  const lengthMm = Math.max(a, b), widthMm = Math.min(a, b);
  let pcsPerBox = number('pcsPerBox', false) ?? 0;
  let m2PerBox = number('m2PerBox', byCover) ?? 0;
  const area = (lengthMm * widthMm) / 1e6;
  if (!pcsPerBox && m2PerBox && area) pcsPerBox = Math.round(m2PerBox / area);
  if (!m2PerBox && pcsPerBox && area) m2PerBox = Math.round(pcsPerBox * area * 100) / 100;
  if (kind !== 'tile' && kind !== 'roll' && !pcsPerBox) pcsPerBox = 1; // boards are sold one by one unless it says
  if (kind !== 'roll' && !byCover && !pcsPerBox && !m2PerBox && !issues.some((i) => i.endsWith('PerBox'))) issues.push('missing:pcsPerBox');
  const packRaw = cell('pack');
  const pack = packRaw ? packOf(packRaw) : undefined;
  if (kind !== 'tile' && packRaw && !(pack && PACKS[kind].includes(pack))) issues.push(`bad:pack:${kind}`);
  // a wall finish is priced by what it is sold in, unless the row says by the m2 or by the board
  const unitRaw = cell('priceUnit'), soldIn = kind === 'tile' ? undefined : (pack ?? PACKS[kind][0]);
  const unit = soldIn && (!unitRaw || packOf(unitRaw) === soldIn) ? 'box' : soldIn && unitOf(unitRaw) === 'box' ? null : unitOf(unitRaw);
  if (!unit || (unit === 'piece' && byCover)) issues.push('bad:priceUnit');
  const typed = number('priceThb', true) ?? 0;
  // a price typed as 0 or less is said with the row's other problems, not only once they are fixed (UX review)
  const typedPrice = num(cell('priceThb'));
  if (typedPrice !== undefined && !(typedPrice > 0)) issues.push('bad-price');
  const priceUnit: 'box' | 'm2' = unit === 'm2' && !soldIn ? 'm2' : 'box';
  const lookRaw = cell('look');
  const look = lookRaw ? lookOf(lookRaw) : 'plain';
  if (!look) issues.push('bad:look');
  const finishRaw = cell('finish');
  const finish = finishRaw ? finishOf(finishRaw) : 'matte';
  if (!finish) issues.push('bad:finish');
  const rectified = yes(cell('rectified'));
  const usedRaw = key(cell('usedOn'));
  const hexRaw = cell('hex'), hex = hexOf(hexRaw);
  if (byCover && !hex) issues.push(hexRaw ? 'bad:hex' : 'missing:hex');
  const ribs = kind === 'slat' ? (number('ribs', false) ?? 0) : 0;
  const gapMm = ribs > 0 ? (number('gapMm', true) ?? 0) : 0;
  const relief: Relief | undefined = ribs > 0 ? { kind: 'ribs', count: ribs, gapMm, baseMm: 0 } : kind === 'sheet' && yes(cell('soft')) ? { kind: 'soft', softMm: 0 } : undefined;
  const usedOn = usedRaw === 'wall' || usedRaw === 'ผนัง' ? 'wall' : usedRaw === 'floor' || usedRaw === 'พื้น' ? 'floor' : (type?.usedOn ?? 'floor');
  const faces = Math.max(1, Math.round(number('faces', false) ?? 1));
  const jointMm = number('jointMm', false) ?? (rectified ? 2 : 3);
  // a board's thickness is seen on the wall; a tile's is near enough the usual
  const thicknessMm = number('thicknessMm', kind === 'slat' || kind === 'sheet') ?? 8;
  if (issues.length) return { issues };
  const input: ProductInput = {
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
      priceThb: typed,
      priceUnit,
      rectified,
      finish: finish!,
      faces,
      jointMm,
      ...(kind !== 'tile' && pack ? { pack } : {}),
      ...(relief ? { relief } : {}),
      ...(byCover && hex ? { texture: { kind: 'cement' as const, base: hex, spread: 0 } } : {}),
  };
  // kept by what it is sold in: a price by the piece x the pieces in it (spec 2026-12-12 §13.1), one by the m2 x its m2
  const { pcsPerBox: pieces, m2PerBox: m2 } = settle(input);
  const times = unit === 'piece' ? pieces : unit === 'm2' && soldIn ? m2 : 1;
  return { issues, input: { ...input, priceThb: times === 1 ? typed : Math.round(typed * times * 100) / 100 } };
}

/** The template's columns, in order. */
export const TEMPLATE_FIELDS: Field[] = ['code', 'name', 'brandName', 'materialType', 'look', 'lengthMm', 'widthMm', 'thicknessMm', 'pcsPerBox', 'm2PerBox', 'priceThb', 'priceUnit', 'finish', 'rectified', 'faces', 'jointMm', 'pack', 'hex', 'ribs', 'gapMm', 'soft'];
