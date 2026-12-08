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

/** One brand = one deal: its own products, setting materials and prices. */
export interface Brand {
  id: string;
  name: string;
  tagline: string;
  /** The brand's colour, behind its name on a tile's badge and its page. */
  color?: string;
  /** A picture for the brand's page (the brand sends it). Unset: its first product's material. */
  cover?: string;
  /** Prices are shown as the brand sends them. */
  vatIncluded: boolean;
  accessories: Accessory[];
  groutColors: GroutColor[];
  rules?: ProductRules;
}

export interface Product {
  id: string;
  brandId: string;
  name: string;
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
  rules?: ProductRules;
}

/** One tileable piece of material, as images under public/, and how much real floor one image covers. */
export interface SurfaceMaps {
  color: string;
  normal: string;
  roughness: string;
  sizeMm: number;
}
