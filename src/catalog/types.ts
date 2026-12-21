import type { FormulaSet } from './formula';
import type { PlatformSettings } from './settings';
import type { PatternId, TileSize } from '../engine/types';

export type Look = 'wood' | 'stone' | 'plain';
export type Finish = 'polished' | 'gloss' | 'matte' | 'structured';

/** How the demo face images are drawn. Real brands will send image files per face instead. */
export type TextureRecipe =
  | { kind: 'wood'; light: string; dark: string; rings: number }
  | { kind: 'marble'; base: string; vein: string; veins: number }
  | { kind: 'cement'; base: string; spread: number }
  | { kind: 'terrazzo'; base: string; chips: string[] };

export interface GroutColor {
  id: string;
  name: string;
  hex: string;
}

export type AccessoryKind = 'skirting' | 'transition' | 'adhesive' | 'grout';

/** Something sold with the tiles. Strips use lengthMm, bags use bagKg; grout is sold per kg. */
export interface Accessory {
  kind: AccessoryKind;
  name: string;
  unit: 'piece' | 'bag' | 'kg';
  lengthMm?: number;
  bagKg?: number;
  priceThb: number;
}

/** What a brand may set per product (or for all its products). Unset = platform default. */
export interface ProductRules {
  jointMm?: number;
  sparePercent?: number;
  patterns?: PatternId[];
  wastePercent?: Partial<Record<PatternId, number>>;
  accessories?: Accessory[];
}

/** A tile's maker: a label on its products (spec 2026-12-12: a shop, not a brand, sets prices and supplies). */
export interface Brand {
  id: string;
  name: string;
  tagline?: string;
  /** The brand's colour, behind its name on a tile's badge and its page. */
  color?: string;
  /** A picture for the brand's page. Unset: its first product's material. */
  cover?: string;
  logo?: string;
}

/** A kind of material, each quoted by its own formula set (formula.ts MATERIAL_TYPES). */
export type MaterialTypeId = string;
export type UsedOn = 'floor' | 'wall';

export interface Product {
  id: string;
  brandId: string;
  /** The maker's or the shop's own code (SKU); an Excel import matches rows on it. */
  code: string;
  name: string;
  materialType: MaterialTypeId;
  usedOn: UsedOn;
  look: Look;
  tile: TileSize;
  thicknessMm: number;
  pcsPerBox: number;
  m2PerBox: number;
  priceThb: number;
  priceUnit: 'box' | 'm2';
  /** Edges ground square after firing: allows a thin joint. */
  rectified: boolean;
  finish: Finish;
  /** Number of different printed faces in the box. */
  faces: number;
  recommendedJointMm: number;
  /** Drawn-in-code look: used when there are no material images, and for colours in thumbnails. */
  texture: TextureRecipe;
  /** Images of the real material (tileable). When set, the floor uses these instead of `texture`. */
  maps?: SurfaceMaps;
  /** Photos of the faces, one per face (cropped to the tile): the floor draws these when there are no `maps`. */
  faceImages?: string[];
  /** Its face stands out (an inside wall's slats and soft panels); unset: flat. */
  relief?: Relief;
  /** What one is sold in; unset: a box. */
  pack?: PackUnit;
  /** The shop card's picture (a close-up shot from the 3D scene). */
  cardImage?: string;
  /** Days to order it in; unset or 0 = in stock. */
  leadDays?: number;
  rules?: ProductRules;
}

export type PackUnit = 'box' | 'pack' | 'sheet' | 'roll' | 'can' | 'set';

/**
 * ribs: `count` ribs across the board's width with `gapMm` between them, standing on a back `baseMm` thick
 * (`baseHex`: the back's own colour, the dark felt behind wooden slats; unset: the board's material). soft: an
 * upholstered panel, its edge rounded over `softMm`.
 */
export type Relief = { kind: 'ribs'; count: number; gapMm: number; baseMm: number; baseHex?: string } | { kind: 'soft'; softMm: number };

/** One tileable piece of material, as images under public/, and how much real floor one image covers. */
export interface SurfaceMaps {
  color: string;
  normal: string;
  roughness: string;
  sizeMm: number;
}

/** corner: the metal strip over tiles' outside corners and top edge · panel-glue: tubes for boards and panels · primer: under paint. */
export type WallSupplyKind = 'corner' | 'panel-glue' | 'primer';

/** Something sold with a wall's finish, by how far one goes: a corner strip's length (m), a tube's or a can's wall (m2). */
export interface WallSupply {
  kind: WallSupplyKind;
  name: string;
  unit: 'piece' | 'tube' | 'can';
  covers: number;
  priceThb: number;
  source: string;
}

/** What the shop sells with its tiles: setting materials and strips, and its grout colours. */
export interface Supplies {
  accessories: Accessory[];
  groutColors: GroutColor[];
  /** With wall finishes; unset or one missing: its line stays out of the quote. */
  walls?: WallSupply[];
}

/** A shop's terms on a whole quote (0 = none). */
export interface ShopTerms {
  minimumLaborThb: number;
  deliveryThb: number;
  /** Delivery is free once tiles and supplies come to this much (0 = never free). */
  freeDeliveryFromThb: number;
}

export interface ShopInfo {
  id: string;
  name: string;
  logo?: string;
  address: string;
  phone: string;
  line?: string;
  lat?: number;
  lng?: number;
  /** What the shop offers besides tiles: a showroom, laid samples to see… */
  features: string[];
  /** Its prices include VAT. */
  vatIncluded: boolean;
  terms: ShopTerms;
}

/** One shop's catalogue: what the customer picks from, and what the quote is priced with. */
export interface Catalog {
  shop: ShopInfo;
  brands: Brand[];
  products: Product[];
  supplies: Supplies;
  formulas: Record<MaterialTypeId, FormulaSet>;
  /** The platform's own numbers (SP's design settings). */
  settings: PlatformSettings;
}
