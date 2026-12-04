import type { TileSize } from '../engine/types';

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

/** One brand = one deal: its own products, setting materials and prices. */
export interface Brand {
  id: string;
  name: string;
  tagline: string;
  /** Prices are shown as the brand sends them. */
  vatIncluded: boolean;
  adhesive: { name: string; bagKg: number; priceThb: number };
  grout: { name: string; unitKg: number; priceThb: number; colors: GroutColor[] };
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
  texture: TextureRecipe;
}
