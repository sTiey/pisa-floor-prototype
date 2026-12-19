import { csvRecords } from '../src/catalog/csv';
import { textureFor } from '../src/catalog/drawnLook';
import { MATERIAL_TYPES } from '../src/catalog/formula';
import { settle } from '../src/catalog/kindForm';
import type { Finish, Look, PackUnit, Product, Relief, TextureRecipe, UsedOn } from '../src/catalog/types';
import { validateProduct } from '../src/catalog/validate';

/*
 * The Library's first products: the real Thai retail rows of data/reference_catalog.csv (HomePro and brand
 * sites, prices dated in the file): floor and wall tiles (spec 2026-12-12 §13.1), and what else goes on inside
 * walls (2026-12-19: slats, panels, wallpaper, paint). A value the row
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
  pack?: PackUnit;
  relief?: Relief;
  status: 'live' | 'draft';
  issues: string[];
  source: { url?: string; date?: string; defaults: string[] };
}

const TYPE_OF: Record<string, { materialType: string; usedOn: UsedOn }> = {
  floor: { materialType: 'ceramic', usedOn: 'floor' },
  wall: { materialType: 'wall-ceramic', usedOn: 'wall' },
  fluted_panel: { materialType: 'wall-slat', usedOn: 'wall' },
  marble_sheet: { materialType: 'wall-sheet', usedOn: 'wall' },
  acoustic_panel: { materialType: 'wall-sheet', usedOn: 'wall' },
  wallpaper: { materialType: 'wall-roll', usedOn: 'wall' },
  paint: { materialType: 'wall-coat', usedOn: 'wall' },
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
    ...(p.pack ? { pack: p.pack } : {}),
    ...(p.relief ? { relief: p.relief } : {}),
  };
}

/** Where its rows are, from the project's root. */
export const LIBRARY_CSV = 'data/reference_catalog.csv';

export function libraryFromCsv(csv: string): { brands: string[]; products: LibraryProduct[] } {
  const typeIds = MATERIAL_TYPES.map((t) => t.id);
  const made = new Map<string, number>(); // codes made for rows without a SKU, per brand and size
  const products: LibraryProduct[] = [];
  for (const r of csvRecords(csv)) {
    const type = TYPE_OF[r.category];
    if (!type) continue;
    // a tint base is no colour until it is mixed, and boards for a fence are not an inside wall's
    if (/base/i.test(`${r.subtype} ${r.series_model}`) && r.category === 'paint') continue;
    if (/solid slat/i.test(r.subtype)) continue;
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
    const slat = type.materialType === 'wall-slat';
    const look = slat && /wood|ไม้|โอ๊ค|วอลนัท|เมเปิ้ล|สัก/i.test(`${r.subtype} ${r.series_model} ${r.finish}`) ? 'wood' : lookOf(`${r.subtype} ${r.series_model}`.toLowerCase());
    // no row says how many ribs a board has: about one each 35 mm, as the boards photographed on those pages
    const relief: Relief | undefined = slat ? (defaults.push('ribs'), { kind: 'ribs', count: Math.max(1, Math.round(widthMm / 35)), gapMm: 10, baseMm: 0 }) : r.category === 'acoustic_panel' ? { kind: 'soft', softMm: 0 } : undefined;
    const { brandName: _b, priceThb: listPriceThb, texture: _t, ...figures } = settle({
      brandName: brand,
      code,
      name: r.series_model.trim() || r.subtype.trim(),
      ...type,
      look,
      lengthMm,
      widthMm,
      thicknessMm,
      pcsPerBox,
      m2PerBox,
      priceThb: num(r.price_thb) ?? 0,
      priceUnit,
      rectified,
      finish,
      faces,
      jointMm,
      ...(slat || type.materialType === 'wall-sheet' ? { pack: pcsPerBox > 1 ? ('pack' as const) : ('sheet' as const) } : {}),
      ...(relief ? { relief } : {}),
    });
    const p: LibraryProduct = {
      ...figures,
      brand,
      listPriceThb,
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
