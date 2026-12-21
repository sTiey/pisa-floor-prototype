import type { FormulaOverrides, MaterialType } from './formula';
import type { PlatformSettings } from './settings';
import type { Finish, Look, MaterialTypeId, PackUnit, Product, Relief, ShopTerms, Supplies, TextureRecipe, UsedOn } from './types';

/*
 * What the back office server and its screens pass between them (types only). The people stand in for
 * Pisa's own accounts until the port: there is no sign-in here (spec 2026-12-12 §3).
 */

export type Role = 'sp' | 'owner' | 'staff';

export interface Person {
  id: string;
  name: string;
  role: Role;
  /** The shop an owner or staff member belongs to; SP staff have none. */
  shopId?: string;
}

export type ListingStatus = 'live' | 'draft' | 'stopped';
export type Stock = 'in' | 'order';

/** A shop as the customer's shop list shows it. */
export interface ShopCard {
  id: string;
  name: string;
  logo?: string;
  address: string;
  lat?: number;
  lng?: number;
  features: string[];
  /** The kinds of material it sells (its live products'). */
  types: MaterialTypeId[];
}

/** What a shop (or SP) types in for a product of its own. */
export interface ProductInput {
  code: string;
  name: string;
  brandName: string;
  materialType: MaterialTypeId;
  usedOn: UsedOn;
  look: Look;
  lengthMm: number;
  widthMm: number;
  thicknessMm: number;
  pcsPerBox: number;
  m2PerBox: number;
  priceThb: number;
  priceUnit: 'box' | 'm2';
  rectified: boolean;
  finish: Finish;
  faces: number;
  jointMm: number;
  texture?: TextureRecipe;
  /** Wall finishes: what one is sold in, and how its face stands out. */
  pack?: PackUnit;
  relief?: Relief;
}

/** What a shop sets on any product it sells, the Library's included. */
export interface ListingPatch {
  priceThb?: number;
  stock?: Stock;
  leadDays?: number;
  sparePercent?: number | null;
  status?: 'live' | 'stopped';
}

/** One product a shop sells, as its back office lists it. */
export interface ListingRow {
  listingId: string;
  /** With the shop's price. */
  product: Product;
  source: 'library' | 'own';
  brandName: string;
  listPriceThb: number;
  stock: Stock;
  leadDays: number;
  sparePercent: number | null;
  status: ListingStatus;
  productStatus: 'live' | 'draft' | 'discontinued';
  issues: string[];
  /** Face photo files by face (index 0 = face 1); null where there is none. */
  faceFiles: (string | null)[];
  updated: string;
}

export interface LibraryRow {
  product: Product;
  brandName: string;
  /** This shop sells it already. */
  listed: boolean;
}

export interface ShopEdit {
  name: string;
  logo?: string;
  address: string;
  phone: string;
  line?: string;
  lat?: number;
  lng?: number;
  features: string[];
}

export interface FormulaPage {
  types: MaterialType[];
  overrides: Record<MaterialTypeId, FormulaOverrides>;
  supplies: Supplies;
  terms: ShopTerms;
  vatIncluded: boolean;
}

export type FormulaSave = Omit<FormulaPage, 'types'>;

/** One value SP changed on the design settings page. */
export interface SettingChange {
  at: string;
  /** The person's name. */
  who: string;
  /** A material type, or 'platform'. */
  entityId: string;
  field: string;
  before: string | null;
  after: string | null;
}

/** SP's design settings page (spec 2026-12-14-design-settings-design.md). */
export interface SettingsPage {
  types: MaterialType[];
  platform: PlatformSettings;
  /** Shops with at least one product of the kind on sale. */
  selling: Record<MaterialTypeId, number>;
  /** Shops that set their own, by `sparePercent`, `labor.<key>`, `work.<key>`. */
  overridden: Record<MaterialTypeId, Record<string, number>>;
  /** The newest 20 changes, newest first. */
  history: SettingChange[];
}
