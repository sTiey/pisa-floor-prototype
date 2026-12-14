import { csvRecords } from '../src/catalog/csv';
import { MATERIAL_TYPES } from '../src/catalog/formula';
import type { Finish, Look, Product, TextureRecipe, UsedOn } from '../src/catalog/types';
import { validateProduct } from '../src/catalog/validate';

/*
 * The Library's first products: the real Thai retail rows of data/reference_catalog.csv (HomePro and brand
 * sites, prices dated in the file), floor and wall tiles only (spec 2026-12-12 §13.1). A value the row
 * lacks is filled with a stated default (source.defaults); a row that cannot be priced or laid stays a
 * draft until SP completes it. Real brand names: the back office and the demo on our machine only.
 */

export interface LibraryProduct {
  brand: string;
  code: string;
  name: string;
  materialType: string;
  usedOn: UsedOn;
  look: Look;
  lengthMm: number;
  widthMm: number;
  thicknessMm: number;
  pcsPerBox: number;
  m2PerBox: number;
  listPriceThb: number;
  priceUnit: 'box' | 'm2';
  rectified: boolean;
  finish: Finish;
  faces: number;
  jointMm: number;
  texture: TextureRecipe;
  status: 'live' | 'draft';
  issues: string[];
  source: { url?: string; date?: string; defaults: string[] };
}

const TYPE_OF: Record<string, { materialType: string; usedOn: UsedOn }> = {
  floor: { materialType: 'ceramic', usedOn: 'floor' },
  wall: { materialType: 'wall-ceramic', usedOn: 'wall' },
};

export const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9ก-๙]+/g, '-')
    .replace(/^-+|-+$/g, '');

const num = (s: string | undefined) => {
  const n = Number((s ?? '').replace(/,/g, '').trim());
  return (s ?? '').trim() !== '' && Number.isFinite(n) ? n : undefined;
};

/** A stable number from a code: picks one of a look's colour sets. */
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

const PALETTE: Record<Look, TextureRecipe[]> = {
  wood: [
    { kind: 'wood', light: '#c9a57a', dark: '#8c623d', rings: 9 },
    { kind: 'wood', light: '#a87b55', dark: '#6b4428', rings: 8 },
    { kind: 'wood', light: '#d8c3a0', dark: '#a3825a', rings: 10 },
  ],
  stone: [
    { kind: 'marble', base: '#eeece8', vein: '#9a9aa0', veins: 3 },
    { kind: 'marble', base: '#d9d2c4', vein: '#a3927a', veins: 2 },
    { kind: 'marble', base: '#bdbab4', vein: '#e2e0dc', veins: 3 },
  ],
  plain: [
    { kind: 'cement', base: '#d9d6cf', spread: 0.05 },
    { kind: 'cement', base: '#a9a7a2', spread: 0.06 },
    { kind: 'cement', base: '#e9e3d6', spread: 0.04 },
  ],
};

/** Colours named in a product's name (Thai or English), lightest first: the drawn look takes the first it finds. */
const NAMED: { words: RegExp; wood: [string, string]; stone: [string, string]; plain: string }[] = [
  { words: /ดำ|black|nero|นีโร|เนโร|ถ่าน|charcoal|anthracite/i, wood: ['#4a3a2e', '#2b211a'], stone: ['#26272a', '#d9d9d6'], plain: '#2f3033' },
  { words: /น้ำตาล|brown|walnut|วอลนัท|chocolate|ช็อกโกแลต|mocha/i, wood: ['#8a5f3e', '#5a3a24'], stone: ['#7a5b44', '#b9a28a'], plain: '#7d6250' },
  { words: /เทาเข้ม|dark ?gr[ae]y|graphite/i, wood: ['#7c7468', '#504a42'], stone: ['#6c6d6f', '#a9aaac'], plain: '#6f7072' },
  { words: /เทา|gr[ae]y|silver|เงิน|cement|ซีเมนต์|concrete/i, wood: ['#a39b8f', '#7a7369'], stone: ['#a7a7a5', '#d4d4d2'], plain: '#a9a8a4' },
  { words: /เบจ|beige|ครีม|cream|sand|ทราย|ivory|งาช้าง|travertin/i, wood: ['#d6bf98', '#b0946c'], stone: ['#dccdb0', '#b8a27e'], plain: '#ddd2bd' },
  { words: /ขาว|white|bianco|snow|หิมะ/i, wood: ['#e4d8c4', '#c2b298'], stone: ['#f1efea', '#a9a9ae'], plain: '#ecebe6' },
];

/** The drawn look of a product without photos: its colour from its name when the name says one, else one of its look's sets picked by its code (UX review 4). */
export function textureFor(look: Look, code: string, name = ''): TextureRecipe {
  const c = NAMED.find((n) => n.words.test(name));
  if (!c) return PALETTE[look][hash(code) % PALETTE[look].length];
  if (look === 'wood') return { kind: 'wood', light: c.wood[0], dark: c.wood[1], rings: 9 };
  if (look === 'stone') return { kind: 'marble', base: c.stone[0], vein: c.stone[1], veins: 3 };
  return { kind: 'cement', base: c.plain, spread: 0.05 };
}

function lookOf(text: string): Look {
  if (/wood/.test(text)) return 'wood';
  if (/marble|slate|stone|travertine/.test(text)) return 'stone';
  return 'plain';
}

function finishOf(raw: string): Finish | undefined {
  const f = raw.toLowerCase();
  if (!f.trim()) return undefined;
  if (/rough|structur/.test(f)) return 'structured';
  if (/gloss|polish/.test(f)) return 'gloss';
  return 'matte';
}

/** The Library product as the validator and the app see a product. */
export function asProduct(p: LibraryProduct, id = p.code, brandId = slug(p.brand)): Product {
  return {
    id,
    brandId,
    code: p.code,
    name: p.name,
    materialType: p.materialType,
    usedOn: p.usedOn,
    look: p.look,
    tile: { lengthMm: p.lengthMm, widthMm: p.widthMm },
    thicknessMm: p.thicknessMm,
    pcsPerBox: p.pcsPerBox,
    m2PerBox: p.m2PerBox,
    priceThb: p.listPriceThb,
    priceUnit: p.priceUnit,
    rectified: p.rectified,
    finish: p.finish,
    faces: p.faces,
    recommendedJointMm: p.jointMm,
    texture: p.texture,
  };
}

export function libraryFromCsv(csv: string): { brands: string[]; products: LibraryProduct[] } {
  const typeIds = MATERIAL_TYPES.map((t) => t.id);
  const made = new Map<string, number>(); // codes made for rows without a SKU, per brand and size
  const products: LibraryProduct[] = [];
  for (const r of csvRecords(csv)) {
    const type = TYPE_OF[r.category];
    if (!type) continue;
    const defaults: string[] = [];
    const a = num(r.size_w_mm) ?? 0, b = num(r.size_l_mm) ?? 0;
    const lengthMm = Math.max(a, b), widthMm = Math.min(a, b);
    const brand = r.brand.trim();
    let code = r.sku.trim();
    if (!code) {
      const key = `${slug(brand)}-${widthMm}x${lengthMm}`;
      const n = (made.get(key) ?? 0) + 1;
      made.set(key, n);
      code = `${key}-${n}`;
    }
    const rectified = /^yes/i.test(r.rectified_edge.trim());
    let pcsPerBox = num(r.pcs_per_box) ?? 0;
    let m2PerBox = num(r.m2_per_box) ?? 0;
    const area = (lengthMm * widthMm) / 1e6;
    if (!pcsPerBox && m2PerBox && area > 0) (pcsPerBox = Math.round(m2PerBox / area)), defaults.push('pcs-derived');
    if (!m2PerBox && pcsPerBox && area > 0) (m2PerBox = Math.round(pcsPerBox * area * 100) / 100), defaults.push('m2-derived');
    const finish = finishOf(r.finish) ?? (defaults.push('finish'), 'matte');
    const thicknessMm = num(r.thickness_mm) ?? (defaults.push('thickness'), 8);
    const jointMm = num(r.recommended_joint_mm) ?? (defaults.push('joint'), rectified ? 2 : 3);
    const facesRaw = num(r.variation_faces);
    const faces = facesRaw && facesRaw >= 1 ? Math.round(facesRaw) : (defaults.push('faces'), 1);
    const priceUnit: 'box' | 'm2' = /m2|sqm|ตร/.test(r.price_unit) && !/box/.test(r.price_unit) ? 'm2' : 'box';
    const look = lookOf(`${r.subtype} ${r.series_model}`.toLowerCase());
    const p: LibraryProduct = {
      brand,
      code,
      name: r.series_model.trim() || r.subtype.trim(),
      ...type,
      look,
      lengthMm,
      widthMm,
      thicknessMm,
      pcsPerBox,
      m2PerBox,
      listPriceThb: num(r.price_thb) ?? 0,
      priceUnit,
      rectified,
      finish,
      faces,
      jointMm,
      texture: textureFor(look, code, `${r.series_model} ${r.subtype}`),
      status: 'live',
      issues: [],
      source: { ...(r.source_url ? { url: r.source_url } : {}), ...(r.price_date ? { date: r.price_date } : {}), defaults },
    };
    p.issues = validateProduct(asProduct(p), { typeIds });
    p.status = p.issues.length ? 'draft' : 'live';
    products.push(p);
  }
  return { brands: [...new Set(products.map((p) => p.brand))], products };
}
