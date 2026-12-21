import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { FormulaPage, FormulaSave, LibraryRow, SettingChange, SettingsPage, ListingPatch, ListingRow, ListingStatus, Person, ProductInput, ShopCard, ShopEdit, Stock } from '../src/catalog/backoffice';
import { resolveFormula, type FormulaOverrides, type FormulaSet, type MaterialType } from '../src/catalog/formula';
import { productFromInput } from '../src/catalog/productInput';
import { changedFields, checkFormula, checkPlatform, editableOf, mergeFormula, PLATFORM_DEFAULTS, type PlatformSettings, type SettingsSave } from '../src/catalog/settings';
import type { Accessory, Brand, Catalog, GroutColor, Product, ShopInfo, ShopTerms, Supplies, TextureRecipe, UsedOn, WallSupply, WallSupplyKind } from '../src/catalog/types';
import { validateInput } from '../src/catalog/validate';
import { tx } from './tx';
import { textureFor } from '../src/catalog/drawnLook';
import { slug } from './library';

/*
 * The back office's one way in and out of its data (spec 2026-12-12 §12): every route and the seed go
 * through here, so the port to Pisa swaps this file for Pisa's own storage.
 */

export const now = () => new Date().toISOString();

/** The brand of this name (case ignored); a new name makes a new brand. */
export function brandIdFor(db: DatabaseSync, name: string, extra: Partial<Brand> = {}): string {
  const hit = db.prepare('SELECT id FROM brands WHERE name = ? COLLATE NOCASE').get(name.trim()) as { id: string } | undefined;
  if (hit) return hit.id;
  let id = extra.id ?? (slug(name) || 'brand');
  for (let n = 2; db.prepare('SELECT 1 FROM brands WHERE id = ?').get(id); n++) id = `${slug(name)}-${n}`;
  db.prepare('INSERT INTO brands (id, name, tagline, color, logo, cover) VALUES (?, ?, ?, ?, ?, ?)').run(
    id,
    name.trim(),
    extra.tagline ?? null,
    extra.color ?? null,
    extra.logo ?? null,
    extra.cover ?? null,
  );
  return id;
}

export interface ProductState {
  status: 'live' | 'draft' | 'discontinued';
  issues: string[];
  source?: unknown;
}

/** A product row: `owner` is 'library' or the shop that made it; its price here is the list price. */
export function insertProduct(db: DatabaseSync, owner: string, p: Product, state: ProductState): void {
  db.prepare(
    `INSERT INTO products (id, owner, brand_id, code, name, material_type, used_on, look, length_mm, width_mm, thickness_mm,
      pcs_per_box, m2_per_box, list_price_thb, price_unit, rectified, finish, faces, joint_mm, texture, maps, rules,
      card_image, status, issues, source, updated, pack, relief)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    p.id,
    owner,
    p.brandId,
    p.code,
    p.name,
    p.materialType,
    p.usedOn,
    p.look,
    p.tile.lengthMm,
    p.tile.widthMm,
    p.thicknessMm,
    p.pcsPerBox,
    p.m2PerBox,
    p.priceThb,
    p.priceUnit,
    p.rectified ? 1 : 0,
    p.finish,
    p.faces,
    p.recommendedJointMm,
    JSON.stringify(p.texture),
    p.maps ? JSON.stringify(p.maps) : null,
    p.rules ? JSON.stringify(p.rules) : null,
    p.cardImage ?? null,
    state.status,
    JSON.stringify(state.issues),
    state.source === undefined ? null : JSON.stringify(state.source),
    now(),
    p.pack ?? null,
    p.relief ? JSON.stringify(p.relief) : null,
  );
}

export const listingId = (shopId: string, productId: string) => `l-${shopId}-${productId}`;

export function insertListing(db: DatabaseSync, shopId: string, productId: string, priceThb: number, status: 'live' | 'draft' | 'stopped'): string {
  const id = listingId(shopId, productId);
  db.prepare('INSERT OR IGNORE INTO listings (id, shop_id, product_id, price_thb, status, updated) VALUES (?, ?, ?, ?, ?, ?)').run(id, shopId, productId, priceThb, status, now());
  return id;
}

export function setSupplies(db: DatabaseSync, shopId: string, { accessories, groutColors: grout, walls = [] }: Supplies): void {
  db.prepare('DELETE FROM shop_supplies WHERE shop_id = ?').run(shopId);
  db.prepare('DELETE FROM shop_grout WHERE shop_id = ?').run(shopId);
  const a = db.prepare('INSERT INTO shop_supplies (shop_id, kind, name, unit, length_mm, bag_kg, price_thb) VALUES (?, ?, ?, ?, ?, ?, ?)');
  for (const x of accessories) a.run(shopId, x.kind, x.name, x.unit, x.lengthMm ?? null, x.bagKg ?? null, x.priceThb);
  addWallSupplies(db, shopId, walls);
  const g = db.prepare('INSERT INTO shop_grout (shop_id, id, name, hex, sort) VALUES (?, ?, ?, ?, ?)');
  grout.forEach((x, i) => g.run(shopId, x.id, x.name, x.hex, i));
}

/** What goes with a wall's finish, kept with the shop's other supplies. */
export function addWallSupplies(db: DatabaseSync, shopId: string, walls: WallSupply[]): void {
  const add = db.prepare('INSERT OR IGNORE INTO shop_supplies (shop_id, kind, name, unit, price_thb, covers, source) VALUES (?, ?, ?, ?, ?, ?, ?)');
  for (const x of walls) add.run(shopId, x.kind, x.name, x.unit, x.priceThb, x.covers, x.source);
}

// ---------------------------------------------------------------------------------------------------------
// Reading and changing a shop's products, prices, formulas and details (spec 2026-12-12 §5)

/** A request the data says no to: the API turns it into 403 / 404 / 409. */
export class RepoError extends Error {
  constructor(
    public code: 'forbidden' | 'not-found' | 'conflict' | 'invalid',
    message: string,
  ) {
    super(message);
  }
}

interface ProductDb {
  id: string;
  owner: string;
  brand_id: string;
  code: string;
  name: string;
  material_type: string;
  used_on: UsedOn;
  look: Product['look'];
  length_mm: number;
  width_mm: number;
  thickness_mm: number;
  pcs_per_box: number;
  m2_per_box: number;
  list_price_thb: number;
  price_unit: 'box' | 'm2';
  rectified: number;
  finish: Product['finish'];
  faces: number;
  joint_mm: number;
  texture: string;
  maps: string | null;
  rules: string | null;
  card_image: string | null;
  pack: Product['pack'] | null;
  relief: string | null;
  status: ListingRow['productStatus'];
  issues: string;
  updated: string;
}

interface ListingDb {
  id: string;
  shop_id: string;
  product_id: string;
  price_thb: number;
  stock: Stock;
  lead_days: number;
  spare_percent: number | null;
  status: ListingStatus;
  updated: string;
}

interface ShopDb {
  id: string;
  name: string;
  logo: string | null;
  address: string;
  phone: string;
  line: string | null;
  lat: number | null;
  lng: number | null;
  features: string;
  vat_included: number;
  terms: string;
  status: string;
}

export const uploadUrl = (file: string) => `/uploads/${file}`;
const typeIds = (db: DatabaseSync) => (db.prepare('SELECT id FROM material_types ORDER BY sort').all() as { id: string }[]).map((t) => t.id);

function faceFilesOf(db: DatabaseSync, productId: string, faces: number): (string | null)[] {
  const rows = db.prepare('SELECT face, file FROM product_faces WHERE product_id = ?').all(productId) as { face: number; file: string }[];
  return Array.from({ length: Math.max(faces, ...rows.map((r) => r.face)) }, (_, i) => rows.find((r) => r.face === i + 1)?.file ?? null);
}

/** A product row as the app sees it; `listing` puts the shop's price, stock and spare % on it. */
function toProduct(db: DatabaseSync, r: ProductDb, listing?: ListingDb): Product {
  const rules = r.rules ? (JSON.parse(r.rules) as Product['rules']) : undefined;
  const photos = faceFilesOf(db, r.id, r.faces).filter((f): f is string => !!f);
  const spare = listing?.spare_percent;
  return {
    id: r.id,
    brandId: r.brand_id,
    code: r.code,
    name: r.name,
    materialType: r.material_type,
    usedOn: r.used_on,
    look: r.look,
    tile: { lengthMm: r.length_mm, widthMm: r.width_mm },
    thicknessMm: r.thickness_mm,
    pcsPerBox: r.pcs_per_box,
    m2PerBox: r.m2_per_box,
    priceThb: listing ? listing.price_thb : r.list_price_thb,
    priceUnit: r.price_unit,
    rectified: !!r.rectified,
    finish: r.finish,
    faces: r.faces,
    recommendedJointMm: r.joint_mm,
    texture: JSON.parse(r.texture) as TextureRecipe,
    ...(r.maps ? { maps: JSON.parse(r.maps) as Product['maps'] } : {}),
    ...(photos.length ? { faceImages: photos.map(uploadUrl) } : {}),
    ...(r.card_image ? { cardImage: uploadUrl(r.card_image) } : {}),
    ...(r.pack ? { pack: r.pack } : {}),
    ...(r.relief ? { relief: JSON.parse(r.relief) as Product['relief'] } : {}),
    ...(listing?.stock === 'order' && listing.lead_days > 0 ? { leadDays: listing.lead_days } : {}),
    ...(rules || spare != null ? { rules: { ...rules, ...(spare != null ? { sparePercent: spare } : {}) } } : {}),
  };
}

const brandOfRow = (db: DatabaseSync, id: string): Brand => {
  const b = db.prepare('SELECT * FROM brands WHERE id = ?').get(id) as { id: string; name: string; tagline: string | null; color: string | null; logo: string | null; cover: string | null } | undefined;
  if (!b) return { id, name: '' };
  return { id: b.id, name: b.name, ...(b.tagline ? { tagline: b.tagline } : {}), ...(b.color ? { color: b.color } : {}), ...(b.logo ? { logo: uploadUrl(b.logo) } : {}), ...(b.cover ? { cover: b.cover } : {}) };
};

function shopRow(db: DatabaseSync, shopId: string): ShopDb {
  const s = db.prepare('SELECT * FROM shops WHERE id = ?').get(shopId) as ShopDb | undefined;
  if (!s) throw new RepoError('not-found', `no shop ${shopId}`);
  return s;
}

function shopInfo(s: ShopDb): ShopInfo {
  return {
    id: s.id,
    name: s.name,
    ...(s.logo ? { logo: uploadUrl(s.logo) } : {}),
    address: s.address,
    phone: s.phone,
    ...(s.line ? { line: s.line } : {}),
    ...(s.lat != null ? { lat: s.lat } : {}),
    ...(s.lng != null ? { lng: s.lng } : {}),
    features: JSON.parse(s.features) as string[],
    vatIncluded: !!s.vat_included,
    terms: JSON.parse(s.terms) as ShopTerms,
  };
}

function suppliesOf(db: DatabaseSync, shopId: string): Supplies {
  const acc = db.prepare('SELECT * FROM shop_supplies WHERE shop_id = ? ORDER BY kind').all(shopId) as { kind: Accessory['kind'] | WallSupplyKind; name: string; unit: string; length_mm: number | null; bag_kg: number | null; price_thb: number; covers: number | null; source: string | null }[];
  // a wall's say how far one goes; the rest are by their length or their weight
  const walls = acc.filter((a) => a.covers != null).map((a): WallSupply => ({ kind: a.kind as WallSupplyKind, name: a.name, unit: a.unit as WallSupply['unit'], covers: a.covers!, priceThb: a.price_thb, source: a.source ?? '' }));
  const grout = db.prepare('SELECT id, name, hex FROM shop_grout WHERE shop_id = ? ORDER BY sort').all(shopId) as unknown as GroutColor[];
  return {
    accessories: acc.filter((a) => a.covers == null).map((a) => ({ kind: a.kind as Accessory['kind'], name: a.name, unit: a.unit as Accessory['unit'], ...(a.length_mm != null ? { lengthMm: a.length_mm } : {}), ...(a.bag_kg != null ? { bagKg: a.bag_kg } : {}), priceThb: a.price_thb })),
    groutColors: grout.map((g) => ({ id: g.id, name: g.name, hex: g.hex })),
    walls,
  };
}

export function materialTypes(db: DatabaseSync): MaterialType[] {
  return (db.prepare('SELECT * FROM material_types ORDER BY sort').all() as { id: string; name: string; used_on: UsedOn; formula: string }[]).map((t) => ({
    id: t.id,
    name: t.name,
    usedOn: t.used_on,
    formula: JSON.parse(t.formula) as FormulaSet,
  }));
}

function overridesOf(db: DatabaseSync, shopId: string): Record<string, FormulaOverrides> {
  const rows = db.prepare('SELECT material_type, overrides FROM shop_formulas WHERE shop_id = ?').all(shopId) as { material_type: string; overrides: string }[];
  return Object.fromEntries(rows.map((r) => [r.material_type, JSON.parse(r.overrides) as FormulaOverrides]));
}

/** The shops a customer can pick (spec §4.1): open ones, with the kinds of material each sells. */
export function listShops(db: DatabaseSync): ShopCard[] {
  const shops = db.prepare("SELECT * FROM shops WHERE status IN ('active', 'trial') ORDER BY name").all() as unknown as ShopDb[];
  return shops.map((s) => {
    const info = shopInfo(s);
    const types = db
      .prepare(
        "SELECT DISTINCT p.material_type AS t FROM listings l JOIN products p ON p.id = l.product_id WHERE l.shop_id = ? AND l.status = 'live' AND p.status = 'live'",
      )
      .all(s.id) as { t: string }[];
    const order = typeIds(db);
    types.sort((a, b) => order.indexOf(a.t) - order.indexOf(b.t));
    return { id: info.id, name: info.name, ...(info.logo ? { logo: info.logo } : {}), address: info.address, ...(info.lat != null ? { lat: info.lat, lng: info.lng } : {}), features: info.features, types: types.map((x) => x.t) };
  });
}

/** One shop's catalogue for the app: its live products, floors' and walls', at its prices, its supplies, its formula sets. */
export function catalogFor(db: DatabaseSync, shopId: string): Catalog | null {
  const s = db.prepare('SELECT * FROM shops WHERE id = ?').get(shopId) as ShopDb | undefined;
  if (!s) return null;
  const rows = db
    .prepare(
      `SELECT l.*, p.* , l.id AS listing_id, l.status AS listing_status, l.updated AS listing_updated
       FROM listings l JOIN products p ON p.id = l.product_id
       WHERE l.shop_id = ? AND l.status = 'live' AND p.status = 'live'
       ORDER BY p.used_on, p.name`,
    )
    .all(shopId) as unknown as (ProductDb & ListingDb & { listing_id: string; listing_status: ListingStatus; listing_updated: string })[];
  const products = rows.map((r) =>
    toProduct(db, r, { id: r.listing_id, shop_id: shopId, product_id: r.id, price_thb: r.price_thb, stock: r.stock, lead_days: r.lead_days, spare_percent: r.spare_percent, status: r.listing_status, updated: r.listing_updated }),
  );
  const info = shopInfo(s);
  const over = overridesOf(db, shopId);
  return {
    shop: info,
    brands: [...new Set(products.map((p) => p.brandId))].map((id) => brandOfRow(db, id)),
    products,
    supplies: suppliesOf(db, shopId),
    formulas: Object.fromEntries(materialTypes(db).map((t) => [t.id, resolveFormula(t.formula, over[t.id], info.name)])),
    settings: platformSettings(db),
  };
}

/** The platform's own numbers; any not stored yet as they come. */
export function platformSettings(db: DatabaseSync): PlatformSettings {
  const rows = db.prepare('SELECT key, value FROM platform_settings').all() as { key: string; value: string }[];
  const out = { ...PLATFORM_DEFAULTS };
  for (const r of rows) if (r.key in out) out[r.key as keyof PlatformSettings] = Number(r.value);
  return out;
}

/** SP's design settings page: every kind's numbers, how many shops sell each and set their own, the latest changes. */
export function getSettings(db: DatabaseSync): SettingsPage {
  const types = materialTypes(db);
  const selling = Object.fromEntries(types.map((t) => [t.id, 0]));
  const sold = db
    .prepare(
      "SELECT p.material_type AS t, count(DISTINCT l.shop_id) AS n FROM listings l JOIN products p ON p.id = l.product_id WHERE l.status = 'live' AND p.status = 'live' GROUP BY p.material_type",
    )
    .all() as { t: string; n: number }[];
  for (const r of sold) selling[r.t] = r.n;
  const overridden: SettingsPage['overridden'] = Object.fromEntries(types.map((t) => [t.id, {}]));
  for (const r of db.prepare('SELECT material_type, overrides FROM shop_formulas').all() as { material_type: string; overrides: string }[]) {
    const o = JSON.parse(r.overrides) as FormulaOverrides;
    const count = (key: string) => {
      const c = (overridden[r.material_type] ??= {});
      c[key] = (c[key] ?? 0) + 1;
    };
    if (o.sparePercent !== undefined) count('sparePercent');
    for (const [k, v] of Object.entries(o.labor ?? {})) if (v !== undefined) count(`labor.${k}`);
    for (const [k, v] of Object.entries(o.work ?? {})) if (v !== undefined) count(`work.${k}`);
  }
  const history = db
    .prepare(
      "SELECT c.at, coalesce(p.name, c.person_id) AS who, c.entity_id AS entityId, c.field, c.before, c.after FROM changes c LEFT JOIN persons p ON p.id = c.person_id WHERE c.entity = 'settings' ORDER BY c.id DESC LIMIT 20",
    )
    .all() as unknown as SettingChange[];
  return { types, platform: platformSettings(db), selling, overridden, history: history.map((h) => ({ ...h })) };
}

function saveSettingsNow(db: DatabaseSync, who: Person, s: SettingsSave): void {
  const types = materialTypes(db);
  const today = now().slice(0, 10);
  const why = checkPlatform(s.platform);
  if (why) throw new RepoError('invalid', why);
  const before: SettingsSave = { types: {}, platform: platformSettings(db) };
  const after: SettingsSave = { types: {}, platform: s.platform };
  const set = db.prepare('UPDATE material_types SET formula = ? WHERE id = ?');
  for (const [id, next] of Object.entries(s.types ?? {})) {
    const t = types.find((x) => x.id === id);
    if (!t || !next) throw new RepoError('invalid', `no material type ${id}`);
    const bad = checkFormula(next, t.formula);
    if (bad) throw new RepoError('invalid', bad);
    const merged = mergeFormula(t.formula, next, today);
    before.types[id] = editableOf(t.formula);
    after.types[id] = editableOf(merged);
    set.run(JSON.stringify(merged), id);
  }
  db.prepare('INSERT INTO platform_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value').run('quoteValidDays', String(s.platform.quoteValidDays));
  const add = db.prepare("INSERT INTO changes (at, person_id, shop_id, entity, entity_id, field, before, after) VALUES (?, ?, NULL, 'settings', ?, ?, ?, ?)");
  for (const c of changedFields(before, after)) add.run(now(), who.id, c.entityId, c.field, c.before, c.after);
}

/** saveSettings done together or not at all: one bad value and nothing is saved. */
export function saveSettings(db: DatabaseSync, who: Person, s: SettingsSave): void {
  return tx(db, () => saveSettingsNow(db, who, s));
}

function listingRow(db: DatabaseSync, l: ListingDb): ListingRow {
  const p = db.prepare('SELECT * FROM products WHERE id = ?').get(l.product_id) as unknown as ProductDb;
  return {
    listingId: l.id,
    product: toProduct(db, p, l),
    source: p.owner === 'library' ? 'library' : 'own',
    brandName: brandOfRow(db, p.brand_id).name,
    listPriceThb: p.list_price_thb,
    stock: l.stock,
    leadDays: l.lead_days,
    sparePercent: l.spare_percent,
    status: l.status,
    productStatus: p.status,
    issues: JSON.parse(p.issues) as string[],
    faceFiles: faceFilesOf(db, p.id, p.faces),
    updated: l.updated > p.updated ? l.updated : p.updated,
  };
}

function listingOf(db: DatabaseSync, shopId: string, listingId: string): ListingDb {
  const l = db.prepare('SELECT * FROM listings WHERE id = ? AND shop_id = ?').get(listingId, shopId) as ListingDb | undefined;
  if (!l) throw new RepoError('not-found', `no listing ${listingId}`);
  return l;
}

export function listListings(db: DatabaseSync, shopId: string): ListingRow[] {
  const rows = db.prepare('SELECT l.* FROM listings l JOIN products p ON p.id = l.product_id WHERE l.shop_id = ? ORDER BY p.name').all(shopId) as unknown as ListingDb[];
  return rows.map((l) => listingRow(db, l));
}

export function listLibrary(db: DatabaseSync, shopId: string, q: { brandId?: string; text?: string; type?: string }): LibraryRow[] {
  const rows = db.prepare("SELECT * FROM products WHERE owner = 'library' AND status = 'live' ORDER BY name").all() as unknown as ProductDb[];
  const listed = new Set((db.prepare('SELECT product_id FROM listings WHERE shop_id = ?').all(shopId) as { product_id: string }[]).map((r) => r.product_id));
  const text = q.text?.trim().toLowerCase();
  return rows
    .filter((r) => (!q.brandId || r.brand_id === q.brandId) && (!q.type || r.material_type === q.type) && (!text || `${r.name} ${r.code}`.toLowerCase().includes(text)))
    .map((r) => ({ product: toProduct(db, r), brandName: brandOfRow(db, r.brand_id).name, listed: listed.has(r.id) }));
}

/** One row per field that changed: who, when, which shop, what it was and what it became. */
export function logChanges(db: DatabaseSync, who: Person, shopId: string | null, entity: string, entityId: string, before: Record<string, unknown>, after: Record<string, unknown>): void {
  const add = db.prepare('INSERT INTO changes (at, person_id, shop_id, entity, entity_id, field, before, after) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  const str = (v: unknown) => (v === undefined || v === null ? null : typeof v === 'string' ? v : JSON.stringify(v));
  for (const k of Object.keys(after)) if (str(before[k]) !== str(after[k])) add.run(now(), who.id, shopId, entity, entityId, k, str(before[k]), str(after[k]));
}

function pullFromLibraryNow(db: DatabaseSync, who: Person, shopId: string, productIds: string[]): ListingRow[] {
  shopRow(db, shopId);
  const out: ListingRow[] = [];
  for (const id of productIds) {
    const p = db.prepare("SELECT * FROM products WHERE id = ? AND owner = 'library' AND status = 'live'").get(id) as ProductDb | undefined;
    if (!p) continue;
    const had = db.prepare('SELECT 1 FROM listings WHERE shop_id = ? AND product_id = ?').get(shopId, id);
    const lid = insertListing(db, shopId, id, p.list_price_thb, 'live');
    if (!had) logChanges(db, who, shopId, 'listing', lid, {}, { pulled: id });
    out.push(listingRow(db, listingOf(db, shopId, lid)));
  }
  return out;
}

const inputFields = (p: Product, brandName: string) => ({
  code: p.code,
  name: p.name,
  brandName,
  materialType: p.materialType,
  usedOn: p.usedOn,
  look: p.look,
  lengthMm: p.tile.lengthMm,
  widthMm: p.tile.widthMm,
  thicknessMm: p.thicknessMm,
  pcsPerBox: p.pcsPerBox,
  m2PerBox: p.m2PerBox,
  priceThb: p.priceThb,
  priceUnit: p.priceUnit,
  rectified: p.rectified,
  finish: p.finish,
  faces: p.faces,
  jointMm: p.recommendedJointMm,
  ...(p.pack ? { pack: p.pack } : {}),
  ...(p.relief ? { relief: p.relief } : {}),
});

/** A shop's own product, new (no listingId) or changed: live when it passes the check, else a draft. */
function saveOwnProductNow(db: DatabaseSync, who: Person, shopId: string, input: ProductInput, listingId?: string): ListingRow {
  shopRow(db, shopId);
  const was = listingId ? listingOf(db, shopId, listingId) : undefined;
  const old = was ? (db.prepare('SELECT * FROM products WHERE id = ?').get(was.product_id) as unknown as ProductDb) : undefined;
  if (old && old.owner !== shopId) throw new RepoError('forbidden', 'a Library product: only its price and stock are the shop\'s');
  const brandId = brandIdFor(db, input.brandName || '—');
  const id = old?.id ?? `p-${shopId}-${randomUUID().slice(0, 8)}`;
  const clash = db.prepare('SELECT id FROM products WHERE owner = ? AND brand_id = ? AND code = ? AND id != ?').get(shopId, brandId, input.code.trim(), id);
  if (clash) throw new RepoError('conflict', `code ${input.code} is already one of the shop's products`);
  // no colour given: its photos' own, else the one its name says
  const texture = input.texture ?? (old && faceFilesOf(db, old.id, old.faces).some(Boolean) ? (JSON.parse(old.texture) as TextureRecipe) : textureFor(input.look, input.code, input.name));
  const product = productFromInput({ ...input, texture }, id, brandId);
  const issues = validateInput(input, { typeIds: typeIds(db) });
  const status = issues.length ? 'draft' : 'live';
  if (old) {
    logChanges(db, who, shopId, 'product', id, inputFields(toProduct(db, old, was), brandOfRow(db, old.brand_id).name), inputFields(product, input.brandName));
    db.prepare(
      `UPDATE products SET brand_id = ?, code = ?, name = ?, material_type = ?, used_on = ?, look = ?, length_mm = ?, width_mm = ?,
        thickness_mm = ?, pcs_per_box = ?, m2_per_box = ?, list_price_thb = ?, price_unit = ?, rectified = ?, finish = ?, faces = ?,
        joint_mm = ?, texture = ?, pack = ?, relief = ?, status = ?, issues = ?, updated = ? WHERE id = ?`,
    ).run(
      brandId,
      product.code,
      product.name,
      product.materialType,
      product.usedOn,
      product.look,
      product.tile.lengthMm,
      product.tile.widthMm,
      product.thicknessMm,
      product.pcsPerBox,
      product.m2PerBox,
      product.priceThb,
      product.priceUnit,
      product.rectified ? 1 : 0,
      product.finish,
      product.faces,
      product.recommendedJointMm,
      JSON.stringify(product.texture),
      product.pack ?? null,
      product.relief ? JSON.stringify(product.relief) : null,
      status,
      JSON.stringify(issues),
      now(),
      id,
    );
    const listingStatus = status === 'draft' ? 'draft' : was!.status === 'stopped' ? 'stopped' : 'live';
    db.prepare('UPDATE listings SET price_thb = ?, status = ?, updated = ? WHERE id = ?').run(product.priceThb, listingStatus, now(), was!.id);
    return listingRow(db, listingOf(db, shopId, was!.id));
  }
  insertProduct(db, shopId, product, { status, issues });
  const lid = insertListing(db, shopId, id, product.priceThb, status);
  logChanges(db, who, shopId, 'product', id, {}, inputFields(product, input.brandName));
  return listingRow(db, listingOf(db, shopId, lid));
}

/** The shop's price, stock, spare % or selling it at all, on any product it lists. A price of 0 is a draft. */
function patchListingNow(db: DatabaseSync, who: Person, shopId: string, listingId: string, patch: ListingPatch): ListingRow {
  const l = listingOf(db, shopId, listingId);
  const p = db.prepare('SELECT status FROM products WHERE id = ?').get(l.product_id) as { status: string };
  const next = {
    priceThb: patch.priceThb ?? l.price_thb,
    stock: patch.stock ?? l.stock,
    leadDays: patch.leadDays ?? l.lead_days,
    sparePercent: patch.sparePercent === undefined ? l.spare_percent : patch.sparePercent,
    status: (patch.status ?? (l.status === 'draft' ? 'live' : l.status)) as ListingStatus,
  };
  if (next.status !== 'stopped' && (!(next.priceThb > 0) || p.status !== 'live')) next.status = 'draft';
  logChanges(db, who, shopId, 'listing', l.id, { priceThb: l.price_thb, stock: l.stock, leadDays: l.lead_days, sparePercent: l.spare_percent, status: l.status }, next);
  db.prepare('UPDATE listings SET price_thb = ?, stock = ?, lead_days = ?, spare_percent = ?, status = ?, updated = ? WHERE id = ?').run(
    next.priceThb,
    next.stock,
    next.leadDays,
    next.sparePercent,
    next.status,
    now(),
    l.id,
  );
  return listingRow(db, listingOf(db, shopId, l.id));
}

export function getShop(db: DatabaseSync, shopId: string): ShopEdit {
  const s = shopInfo(shopRow(db, shopId));
  return { name: s.name, ...(s.logo ? { logo: s.logo } : {}), address: s.address, phone: s.phone, ...(s.line ? { line: s.line } : {}), ...(s.lat != null ? { lat: s.lat, lng: s.lng } : {}), features: s.features };
}

function saveShopNow(db: DatabaseSync, who: Person, shopId: string, e: ShopEdit): void {
  logChanges(db, who, shopId, 'shop', shopId, getShop(db, shopId) as unknown as Record<string, unknown>, { name: e.name, address: e.address, phone: e.phone, line: e.line, lat: e.lat, lng: e.lng, features: e.features });
  db.prepare('UPDATE shops SET name = ?, address = ?, phone = ?, line = ?, lat = ?, lng = ?, features = ? WHERE id = ?').run(
    e.name.trim(),
    e.address.trim(),
    e.phone.trim(),
    e.line?.trim() || null,
    e.lat ?? null,
    e.lng ?? null,
    JSON.stringify(e.features.map((f) => f.trim()).filter(Boolean)),
    shopId,
  );
}

export function setShopLogo(db: DatabaseSync, who: Person, shopId: string, file: string): string | null {
  const was = shopRow(db, shopId).logo;
  logChanges(db, who, shopId, 'shop', shopId, { logo: was }, { logo: file });
  db.prepare('UPDATE shops SET logo = ? WHERE id = ?').run(file, shopId);
  return was;
}

export function getFormulas(db: DatabaseSync, shopId: string): FormulaPage {
  const s = shopInfo(shopRow(db, shopId));
  return { types: materialTypes(db), overrides: overridesOf(db, shopId), supplies: suppliesOf(db, shopId), terms: s.terms, vatIncluded: s.vatIncluded };
}

function saveFormulasNow(db: DatabaseSync, who: Person, shopId: string, f: FormulaSave): void {
  const was = getFormulas(db, shopId);
  logChanges(db, who, shopId, 'formulas', shopId, { overrides: was.overrides, supplies: was.supplies, terms: was.terms, vatIncluded: was.vatIncluded }, { overrides: f.overrides, supplies: f.supplies, terms: f.terms, vatIncluded: f.vatIncluded });
  db.prepare('DELETE FROM shop_formulas WHERE shop_id = ?').run(shopId);
  const add = db.prepare('INSERT INTO shop_formulas (shop_id, material_type, overrides) VALUES (?, ?, ?)');
  for (const [type, o] of Object.entries(f.overrides)) add.run(shopId, type, JSON.stringify(o));
  setSupplies(db, shopId, f.supplies);
  db.prepare('UPDATE shops SET terms = ?, vat_included = ? WHERE id = ?').run(JSON.stringify(f.terms), f.vatIncluded ? 1 : 0, shopId);
}

/** 'library' or the shop that made it; null = no such product. */
export function productOwner(db: DatabaseSync, productId: string): string | null {
  return (db.prepare('SELECT owner FROM products WHERE id = ?').get(productId) as { owner: string } | undefined)?.owner ?? null;
}

/** A face photo (null = taken off). Face 1 of a product with no photos yet also sets its drawn colour. Gives the file it replaced. */
export function setFace(db: DatabaseSync, productId: string, face: number, file: string | null, avgHex?: string): string | null {
  const was = (db.prepare('SELECT file FROM product_faces WHERE product_id = ? AND face = ?').get(productId, face) as { file: string } | undefined)?.file ?? null;
  if (file === null) db.prepare('DELETE FROM product_faces WHERE product_id = ? AND face = ?').run(productId, face);
  else {
    if (face === 1 && avgHex && !db.prepare('SELECT 1 FROM product_faces WHERE product_id = ?').get(productId))
      db.prepare('UPDATE products SET texture = ? WHERE id = ?').run(JSON.stringify({ kind: 'cement', base: avgHex, spread: 0.04 }), productId);
    db.prepare('INSERT OR REPLACE INTO product_faces (product_id, face, file) VALUES (?, ?, ?)').run(productId, face, file);
  }
  db.prepare('UPDATE products SET updated = ? WHERE id = ?').run(now(), productId);
  return was;
}

/** The card picture; gives the file it replaced. */
export function setCard(db: DatabaseSync, productId: string, file: string): string | null {
  const was = (db.prepare('SELECT card_image FROM products WHERE id = ?').get(productId) as { card_image: string | null } | undefined)?.card_image ?? null;
  db.prepare('UPDATE products SET card_image = ?, updated = ? WHERE id = ?').run(file, now(), productId);
  return was;
}

/** pullFromLibrary done together or not at all. */
export function pullFromLibrary(db: DatabaseSync, who: Person, shopId: string, productIds: string[]): ListingRow[] {
  return tx(db, () => pullFromLibraryNow(db, who, shopId, productIds));
}

/** saveOwnProduct done together or not at all. */
export function saveOwnProduct(db: DatabaseSync, who: Person, shopId: string, input: ProductInput, listingId?: string): ListingRow {
  return tx(db, () => saveOwnProductNow(db, who, shopId, input, listingId));
}

/** patchListing done together or not at all. */
export function patchListing(db: DatabaseSync, who: Person, shopId: string, listingId: string, patch: ListingPatch): ListingRow {
  return tx(db, () => patchListingNow(db, who, shopId, listingId, patch));
}

/** saveShop done together or not at all. */
export function saveShop(db: DatabaseSync, who: Person, shopId: string, e: ShopEdit): void {
  return tx(db, () => saveShopNow(db, who, shopId, e));
}

/** saveFormulas done together or not at all. */
export function saveFormulas(db: DatabaseSync, who: Person, shopId: string, f: FormulaSave): void {
  return tx(db, () => saveFormulasNow(db, who, shopId, f));
}

/**
 * Every product with neither face photos nor material pictures drawn in the colour its name says (UX review 4:
 * a black tile showed light grey). Run once by a migration; a product's own photos are never touched.
 */
export function recolorWithoutPhotos(db: DatabaseSync): void {
  const rows = db
    .prepare('SELECT id, code, name, look FROM products p WHERE maps IS NULL AND NOT EXISTS (SELECT 1 FROM product_faces f WHERE f.product_id = p.id)')
    .all() as { id: string; code: string; name: string; look: Product['look'] }[];
  const set = db.prepare('UPDATE products SET texture = ? WHERE id = ?');
  for (const r of rows) set.run(JSON.stringify(textureFor(r.look, r.code, r.name)), r.id);
}
