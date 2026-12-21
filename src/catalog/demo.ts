import { MATERIAL_TYPES } from './formula';
import { PLATFORM_DEFAULTS } from './settings';
import type { Accessory, Brand, Catalog, GroutColor, Product, SurfaceMaps, WallSupply } from './types';

/*
 * Demo catalogue. Brand names are made up: real brands go in only after a deal.
 * Sizes, pieces per box, m2 per box and prices copy real Thai retail rows
 * (HomePro and brand sites, seen 2026-12-04) from data/reference_catalog.csv so the maths runs on real packs.
 */

const grout: GroutColor[] = [
  { id: 'white', name: 'ขาว', hex: '#eceae4' },
  { id: 'light-grey', name: 'เทาอ่อน', hex: '#b9b8b2' },
  { id: 'grey', name: 'เทา', hex: '#8a8984' },
  { id: 'charcoal', name: 'เทาเข้ม', hex: '#4a4a48' },
  { id: 'beige', name: 'เบจ', hex: '#cdbda2' },
  { id: 'brown', name: 'น้ำตาล', hex: '#6e5440' },
];

const acc = (adhesive: number, groutKg: number, strip: number, adhesiveName = 'กาวซีเมนต์ 20 กก.'): Accessory[] => [
  { kind: 'adhesive' as const, name: adhesiveName, unit: 'bag' as const, bagKg: 20, priceThb: adhesive },
  { kind: 'grout' as const, name: 'ยาแนว 1 กก.', unit: 'kg' as const, priceThb: groutKg },
  { kind: 'skirting' as const, name: 'บัวพื้น ยาว 2.4 ม.', unit: 'piece' as const, lengthMm: 2400, priceThb: strip },
  { kind: 'transition' as const, name: 'ตัวจบต่างวัสดุ ยาว 2.4 ม.', unit: 'piece' as const, lengthMm: 2400, priceThb: strip },
];

/** What goes with the wall finishes (HomePro, 2026-12-19; docs/research/2026-12-19-wall-work-prices.md). */
const wallSupplies: WallSupply[] = [
  { kind: 'corner', name: 'คิ้วมุมกระเบื้อง ยาว 2 ม.', unit: 'piece', covers: 2, priceThb: 128, source: 'HomePro 292680' },
  // a 5 mm bead runs 14 m a tube (Sika); beads 25 cm apart: 4 m of it a m2
  { kind: 'panel-glue', name: 'กาวตะปู 300 มล.', unit: 'tube', covers: 3.5, priceThb: 109, source: 'SikaBond-234 เส้นกาว 14 ม./หลอด เดินห่าง 25 ซม.' },
  { kind: 'primer', name: 'สีรองพื้นปูนใหม่ 1 แกลลอน', unit: 'can', covers: 30, priceThb: 290, source: 'HomePro 1148002: 30 ตร.ม./แกลลอน' },
];

export const brands: Brand[] = [
  {
    id: 'a',
    name: 'แบรนด์ A',
    tagline: 'พรีเมียม แผ่นใหญ่',
    color: '#7a2e35',
  },
  {
    id: 'b',
    name: 'แบรนด์ B',
    tagline: 'ลายไม้ ราคากลาง',
    color: '#24507a',
  },
  {
    id: 'c',
    name: 'แบรนด์ C',
    tagline: 'คุ้มราคา',
    color: '#3d5a40',
  },
  {
    id: 'd',
    name: 'แบรนด์ D',
    tagline: 'แผ่นใหญ่ ผิวหิน',
    color: '#5b4636',
  },
  {
    id: 'e',
    name: 'แบรนด์ E',
    tagline: 'ราคาเบา ใช้ได้ทั้งบ้าน',
    color: '#45474d',
  },
];

/** Material images from ambientCG (CC0), web copies made by scripts/prepare-textures.py. Not the brands' own pictures: still marked as a simulation. */
// on the server (seed) there is no Vite env: the files are served from the site's root
const BASE = import.meta.env?.BASE_URL ?? '/';
const realMaps = (name: string, sizeMm: number): SurfaceMaps => ({
  color: `${BASE}textures/${name}/color.jpg`,
  normal: `${BASE}textures/${name}/normal.jpg`,
  roughness: `${BASE}textures/${name}/roughness.jpg`,
  sizeMm,
});
const WOOD_MM = 1500; // one wood image covers 1.5 m of floor
const STONE_MM = 1200; // one stone image: a 60 x 60 tile shows half of it
const CEMENT_MM = 2000; // the cement's clouds are large: one image covers 2 m

type DemoTile = Omit<Product, 'code' | 'materialType' | 'usedOn'>;
const tiles: DemoTile[] = [
  // ---- A ----
  {
    id: 'a-oak-20120', brandId: 'a', name: 'ไม้โอ๊คธรรมชาติ', look: 'wood',
    tile: { lengthMm: 1200, widthMm: 200 }, thicknessMm: 10, pcsPerBox: 4, m2PerBox: 0.96,
    priceThb: 1099, priceUnit: 'box', rectified: true, finish: 'structured', faces: 12, recommendedJointMm: 2,
    texture: { kind: 'wood', light: '#c9a57a', dark: '#8c623d', rings: 9 },
    maps: realMaps('wood/oak', WOOD_MM),
  },
  {
    id: 'a-calacatta-60120', brandId: 'a', name: 'หินอ่อนขาวลายทอง', look: 'stone',
    tile: { lengthMm: 1200, widthMm: 600 }, thicknessMm: 9, pcsPerBox: 2, m2PerBox: 1.44,
    priceThb: 1699, priceUnit: 'box', rectified: true, finish: 'polished', faces: 5, recommendedJointMm: 2,
    texture: { kind: 'marble', base: '#f1eee8', vein: '#a58a62', veins: 3 },
    maps: realMaps('stone/gold-vein', STONE_MM),
    rules: { sparePercent: 7 }, // large polished slabs: the brand asks for more spare
  },
  {
    id: 'a-grey-marble-6060', brandId: 'a', name: 'หินอ่อนเทาควันบุหรี่', look: 'stone',
    tile: { lengthMm: 600, widthMm: 600 }, thicknessMm: 9, pcsPerBox: 4, m2PerBox: 1.44,
    priceThb: 1149, priceUnit: 'box', rectified: true, finish: 'polished', faces: 6, recommendedJointMm: 2,
    texture: { kind: 'marble', base: '#9c9c9a', vein: '#e9e8e4', veins: 5 },
    maps: realMaps('stone/grey-marble', STONE_MM),
  },
  {
    id: 'a-cement-3060', brandId: 'a', name: 'ปูนเปลือยเทาอุ่น', look: 'plain',
    tile: { lengthMm: 600, widthMm: 300 }, thicknessMm: 9.2, pcsPerBox: 8, m2PerBox: 1.44,
    priceThb: 749, priceUnit: 'box', rectified: true, finish: 'matte', faces: 6, recommendedJointMm: 2,
    texture: { kind: 'cement', base: '#a8a39b', spread: 0.18 },
    maps: realMaps('plain/warm-cement', CEMENT_MM),
  },
  // ---- B ----
  {
    id: 'b-walnut-20120', brandId: 'b', name: 'ไม้วอลนัท', look: 'wood',
    tile: { lengthMm: 1200, widthMm: 200 }, thicknessMm: 9, pcsPerBox: 5, m2PerBox: 1.2,
    priceThb: 557, priceUnit: 'box', rectified: true, finish: 'structured', faces: 5, recommendedJointMm: 2,
    texture: { kind: 'wood', light: '#8a6446', dark: '#4e3423', rings: 11 },
    maps: realMaps('wood/walnut', WOOD_MM),
  },
  {
    id: 'b-teak-1590', brandId: 'b', name: 'ไม้สักทอง', look: 'wood',
    tile: { lengthMm: 900, widthMm: 150 }, thicknessMm: 10, pcsPerBox: 8, m2PerBox: 1.08,
    priceThb: 497, priceUnit: 'box', rectified: true, finish: 'structured', faces: 6, recommendedJointMm: 2,
    texture: { kind: 'wood', light: '#b8834f', dark: '#7a4e2a', rings: 8 },
    maps: realMaps('wood/teak', WOOD_MM),
    rules: { patterns: ['straight', 'offset-third', 'offset-random'] }, // brand does not offer herringbone for this one
  },
  {
    id: 'b-dark-stone-60120', brandId: 'b', name: 'หินดำลายเส้นขาว', look: 'stone',
    tile: { lengthMm: 1200, widthMm: 600 }, thicknessMm: 9, pcsPerBox: 2, m2PerBox: 1.44,
    priceThb: 999, priceUnit: 'box', rectified: true, finish: 'gloss', faces: 5, recommendedJointMm: 2,
    texture: { kind: 'marble', base: '#2b2b2d', vein: '#d9d7d2', veins: 4 },
    maps: realMaps('stone/black-vein', STONE_MM),
  },
  {
    id: 'b-terrazzo-6060', brandId: 'b', name: 'หินขัดเทอราซโซ กันลื่น', look: 'plain',
    tile: { lengthMm: 600, widthMm: 600 }, thicknessMm: 8, pcsPerBox: 4, m2PerBox: 1.44,
    priceThb: 599, priceUnit: 'box', rectified: true, finish: 'structured', faces: 6, recommendedJointMm: 2,
    texture: { kind: 'terrazzo', base: '#e4e0d8', chips: ['#9a9891', '#c9a98a', '#5d5c58', '#f4f2ee'] },
    maps: realMaps('plain/terrazzo', STONE_MM),
  },
  // ---- C ----
  {
    id: 'c-cream-marble-60120', brandId: 'c', name: 'หินอ่อนครีม', look: 'stone',
    tile: { lengthMm: 1200, widthMm: 600 }, thicknessMm: 8.2, pcsPerBox: 2, m2PerBox: 1.44,
    priceThb: 599, priceUnit: 'box', rectified: true, finish: 'matte', faces: 6, recommendedJointMm: 2,
    texture: { kind: 'marble', base: '#e6dccb', vein: '#b29d7f', veins: 2 },
    maps: realMaps('stone/cream-marble', STONE_MM),
  },
  {
    id: 'c-white-marble-6060', brandId: 'c', name: 'หินอ่อนขาวเงา', look: 'stone',
    tile: { lengthMm: 600, widthMm: 600 }, thicknessMm: 8.8, pcsPerBox: 4, m2PerBox: 1.44,
    priceThb: 269, priceUnit: 'box', rectified: true, finish: 'gloss', faces: 2, recommendedJointMm: 2,
    texture: { kind: 'marble', base: '#efefed', vein: '#9d9fa3', veins: 3 },
    maps: realMaps('stone/white-onyx', STONE_MM),
  },
  {
    id: 'c-light-grey-6060', brandId: 'c', name: 'เทาอ่อนเรียบ', look: 'plain',
    tile: { lengthMm: 600, widthMm: 600 }, thicknessMm: 9.2, pcsPerBox: 4, m2PerBox: 1.44,
    priceThb: 247, priceUnit: 'box', rectified: true, finish: 'matte', faces: 4, recommendedJointMm: 2,
    texture: { kind: 'cement', base: '#c4c3bf', spread: 0.07 },
    maps: realMaps('plain/light-grey', STONE_MM),
  },
  {
    id: 'c-cream-4040', brandId: 'c', name: 'ครีมเรียบ', look: 'plain',
    tile: { lengthMm: 400, widthMm: 400 }, thicknessMm: 8, pcsPerBox: 6, m2PerBox: 0.96,
    priceThb: 225, priceUnit: 'box', rectified: false, finish: 'matte', faces: 1, recommendedJointMm: 3,
    texture: { kind: 'cement', base: '#ddd3c2', spread: 0.05 },
    maps: realMaps('plain/cream', STONE_MM),
  },
  // ---- D ----
  {
    id: 'd-misty-grey-60120', brandId: 'd', name: 'เทาหมอก', look: 'plain',
    tile: { lengthMm: 1200, widthMm: 600 }, thicknessMm: 9, pcsPerBox: 2, m2PerBox: 1.44,
    priceThb: 599, priceUnit: 'box', rectified: true, finish: 'matte', faces: 4, recommendedJointMm: 2,
    texture: { kind: 'cement', base: '#b7b6b1', spread: 0.1 },
    maps: realMaps('plain/misty-grey', STONE_MM),
  },
  {
    id: 'd-travertine-60120', brandId: 'd', name: 'ทราเวอร์ทีนทราย', look: 'stone',
    tile: { lengthMm: 1200, widthMm: 600 }, thicknessMm: 9, pcsPerBox: 2, m2PerBox: 1.44,
    priceThb: 877, priceUnit: 'box', rectified: true, finish: 'matte', faces: 6, recommendedJointMm: 2,
    texture: { kind: 'marble', base: '#d8c6a2', vein: '#b39a70', veins: 2 },
    maps: realMaps('stone/travertine', STONE_MM),
  },
  {
    id: 'd-white-grey-vein-60120', brandId: 'd', name: 'หินอ่อนขาวลายเทา', look: 'stone',
    tile: { lengthMm: 1200, widthMm: 600 }, thicknessMm: 9, pcsPerBox: 2, m2PerBox: 1.44,
    priceThb: 587, priceUnit: 'box', rectified: true, finish: 'gloss', faces: 4, recommendedJointMm: 2,
    texture: { kind: 'marble', base: '#f0efec', vein: '#8f9196', veins: 4 },
    maps: realMaps('stone/white-grey-vein', STONE_MM),
  },
  {
    id: 'd-beige-r11-6060', brandId: 'd', name: 'เบจกันลื่น', look: 'plain',
    tile: { lengthMm: 600, widthMm: 600 }, thicknessMm: 9, pcsPerBox: 4, m2PerBox: 1.44,
    priceThb: 599, priceUnit: 'box', rectified: true, finish: 'structured', faces: 4, recommendedJointMm: 2,
    texture: { kind: 'cement', base: '#d6c7ad', spread: 0.08 },
    maps: realMaps('plain/beige-r11', STONE_MM),
  },
  // ---- E ----
  {
    id: 'e-mid-grey-3060', brandId: 'e', name: 'เทากลาง', look: 'plain',
    tile: { lengthMm: 600, widthMm: 300 }, thicknessMm: 8.5, pcsPerBox: 8, m2PerBox: 1.44,
    priceThb: 549, priceUnit: 'box', rectified: true, finish: 'matte', faces: 4, recommendedJointMm: 2,
    texture: { kind: 'cement', base: '#8d8c88', spread: 0.08 },
    maps: realMaps('plain/mid-grey', STONE_MM),
  },
  {
    id: 'e-white-cream-6060', brandId: 'e', name: 'ขาวครีม', look: 'plain',
    tile: { lengthMm: 600, widthMm: 600 }, thicknessMm: 8.5, pcsPerBox: 4, m2PerBox: 1.44,
    priceThb: 459, priceUnit: 'box', rectified: true, finish: 'matte', faces: 2, recommendedJointMm: 2,
    texture: { kind: 'cement', base: '#ece5d6', spread: 0.04 },
    maps: realMaps('plain/white-cream', STONE_MM),
  },
  {
    id: 'e-grey-stone-6060', brandId: 'e', name: 'เทาลายหิน', look: 'stone',
    tile: { lengthMm: 600, widthMm: 600 }, thicknessMm: 8.5, pcsPerBox: 4, m2PerBox: 1.44,
    priceThb: 529, priceUnit: 'box', rectified: true, finish: 'matte', faces: 4, recommendedJointMm: 2,
    texture: { kind: 'marble', base: '#a9a8a3', vein: '#d6d5d0', veins: 3 },
    maps: realMaps('stone/grey-stone', STONE_MM),
  },
  {
    id: 'e-white-6060', brandId: 'e', name: 'ขาวด้าน', look: 'plain',
    tile: { lengthMm: 600, widthMm: 600 }, thicknessMm: 9, pcsPerBox: 4, m2PerBox: 1.44,
    priceThb: 499, priceUnit: 'box', rectified: true, finish: 'matte', faces: 2, recommendedJointMm: 2,
    texture: { kind: 'cement', base: '#e8e5de', spread: 0.04 },
    maps: realMaps('plain/white', STONE_MM),
  },
];

/** Wall tiles (2026-12-19): glazed ceramic, made-up names; sizes, packing and prices from the wall rows of data/reference_catalog.csv. */
const wallTiles: DemoTile[] = [
  {
    id: 'c-wall-white-2540', brandId: 'c', name: 'ขาวเงา', look: 'plain',
    tile: { lengthMm: 400, widthMm: 250 }, thicknessMm: 9, pcsPerBox: 10, m2PerBox: 1,
    priceThb: 289, priceUnit: 'box', rectified: false, finish: 'gloss', faces: 1, recommendedJointMm: 2,
    texture: { kind: 'cement', base: '#f2f1ec', spread: 0.02 },
    maps: realMaps('plain/white', STONE_MM),
  },
  {
    id: 'a-wall-beige-3060', brandId: 'a', name: 'หินอ่อนเบจ', look: 'stone',
    tile: { lengthMm: 600, widthMm: 300 }, thicknessMm: 9, pcsPerBox: 8, m2PerBox: 1.44,
    priceThb: 899, priceUnit: 'box', rectified: true, finish: 'gloss', faces: 8, recommendedJointMm: 2,
    texture: { kind: 'marble', base: '#e3d6c1', vein: '#b79f7d', veins: 3 },
    maps: realMaps('stone/travertine', STONE_MM),
  },
  {
    id: 'd-wall-mist-3060', brandId: 'd', name: 'เทาหมอก', look: 'plain',
    tile: { lengthMm: 600, widthMm: 300 }, thicknessMm: 9, pcsPerBox: 8, m2PerBox: 1.44,
    priceThb: 719, priceUnit: 'box', rectified: true, finish: 'gloss', faces: 2, recommendedJointMm: 2,
    texture: { kind: 'cement', base: '#b4b8b9', spread: 0.06 },
    maps: realMaps('plain/misty-grey', CEMENT_MM),
  },
  {
    id: 'e-wall-cream-3060', brandId: 'e', name: 'ขาวนวล', look: 'plain',
    tile: { lengthMm: 600, widthMm: 300 }, thicknessMm: 9, pcsPerBox: 8, m2PerBox: 1.44,
    priceThb: 559, priceUnit: 'box', rectified: true, finish: 'matte', faces: 2, recommendedJointMm: 2,
    texture: { kind: 'cement', base: '#ece7dc', spread: 0.03 },
    maps: realMaps('plain/white-cream', STONE_MM),
  },
];

// the wallpapers and paints are drawn from scratch (scripts/wall-textures.mjs); one wallpaper image is a roll's width
const ROLL_MM = 520;
const wallMaps = (name: string, sizeMm: number) => realMaps(`walls/${name}`, sizeMm);
const FELT = '#1d1c1b';

/**
 * What else goes on inside walls (Tai 2026-12-19): made-up names; sizes, packing and prices from the fluted_panel,
 * marble_sheet, acoustic_panel, wallpaper and paint rows of data/reference_catalog.csv (the loft plaster's set from a
 * baanlaesuan article of 2022, docs/research/2026-12-19-wall-work-prices.md).
 */
const wallFinishes: Omit<Product, 'code' | 'usedOn'>[] = [
  // ---- slats and grooved boards
  {
    id: 'a-slat-oak', materialType: 'wall-slat', brandId: 'a', name: 'ระแนงโอ๊ค', look: 'wood', relief: { kind: 'ribs', count: 5, gapMm: 12, baseMm: 4, baseHex: FELT },
    tile: { lengthMm: 2800, widthMm: 159 }, thicknessMm: 21, pcsPerBox: 3, m2PerBox: 1.34, pack: 'pack',
    priceThb: 955, priceUnit: 'box', rectified: true, finish: 'matte', faces: 6, recommendedJointMm: 0,
    texture: { kind: 'wood', light: '#c9a57a', dark: '#8c623d', rings: 9 }, maps: realMaps('wood/oak', WOOD_MM),
  },
  {
    id: 'b-slat-teak', materialType: 'wall-slat', brandId: 'b', name: 'ระแนงสัก', look: 'wood', relief: { kind: 'ribs', count: 5, gapMm: 12, baseMm: 4, baseHex: FELT },
    tile: { lengthMm: 2800, widthMm: 159 }, thicknessMm: 21, pcsPerBox: 3, m2PerBox: 1.34, pack: 'pack',
    priceThb: 1350, priceUnit: 'box', rectified: true, finish: 'matte', faces: 6, recommendedJointMm: 0,
    texture: { kind: 'wood', light: '#b8834f', dark: '#7a4e2a', rings: 8 }, maps: realMaps('wood/teak', WOOD_MM),
  },
  {
    id: 'c-slat-white', materialType: 'wall-slat', brandId: 'c', name: 'แผ่นร่องขาว', look: 'plain', relief: { kind: 'ribs', count: 4, gapMm: 10, baseMm: 5 },
    tile: { lengthMm: 2400, widthMm: 158 }, thicknessMm: 15, pcsPerBox: 1, m2PerBox: 0.379, pack: 'sheet',
    priceThb: 269, priceUnit: 'box', rectified: true, finish: 'matte', faces: 2, recommendedJointMm: 0,
    texture: { kind: 'cement', base: '#ece9e2', spread: 0.02 }, maps: realMaps('plain/white-cream', STONE_MM),
  },
  // ---- boards and panels
  {
    id: 'a-sheet-marble', materialType: 'wall-sheet', brandId: 'a', name: 'แผ่นหินอ่อนขาว', look: 'stone',
    tile: { lengthMm: 2440, widthMm: 1220 }, thicknessMm: 3, pcsPerBox: 1, m2PerBox: 2.98, pack: 'sheet',
    priceThb: 999, priceUnit: 'box', rectified: true, finish: 'gloss', faces: 4, recommendedJointMm: 2,
    texture: { kind: 'marble', base: '#eceae6', vein: '#9a9ea3', veins: 4 }, maps: realMaps('stone/white-grey-vein', 2440),
  },
  {
    id: 'b-sheet-black', materialType: 'wall-sheet', brandId: 'b', name: 'แผ่นหินอ่อนดำ', look: 'stone',
    tile: { lengthMm: 2440, widthMm: 1220 }, thicknessMm: 3, pcsPerBox: 1, m2PerBox: 2.98, pack: 'sheet',
    priceThb: 999, priceUnit: 'box', rectified: true, finish: 'gloss', faces: 4, recommendedJointMm: 2,
    texture: { kind: 'marble', base: '#2b2b2d', vein: '#d9d7d2', veins: 4 }, maps: realMaps('stone/black-vein', 2440),
  },
  {
    id: 'd-sheet-soft', materialType: 'wall-sheet', brandId: 'd', name: 'แผ่นบุนุ่ม', look: 'plain', relief: { kind: 'soft', softMm: 16 },
    tile: { lengthMm: 600, widthMm: 600 }, thicknessMm: 40, pcsPerBox: 4, m2PerBox: 1.44, pack: 'pack',
    priceThb: 1099, priceUnit: 'box', rectified: true, finish: 'matte', faces: 2, recommendedJointMm: 0,
    texture: { kind: 'cement', base: '#d5c9b4', spread: 0.03 }, maps: wallMaps('linen', 400),
  },
  // ---- wallpaper
  ...([['linen', 'ลายผ้าลินิน', '#d8cbb5'], ['stripe', 'ลายทางเขียวหม่น', '#d9dcd2'], ['leaf', 'ใบไม้เลื้อย', '#324a40'], ['fan', 'เกล็ดทอง', '#2d3d4c']] as const).map(([m, name, base], i): Omit<Product, 'code' | 'usedOn'> => ({
    id: `e-roll-${m}`, materialType: 'wall-roll', brandId: 'e', name, look: 'plain',
    tile: { lengthMm: 10000, widthMm: ROLL_MM }, thicknessMm: 0.5, pcsPerBox: 1, m2PerBox: 5.2, pack: 'roll',
    // whole rolls leave enough over for a repair: no roll more on top
    rules: { sparePercent: 0 },
    priceThb: i < 2 ? 1659 : 1900, priceUnit: 'box', rectified: true, finish: 'matte', faces: 1, recommendedJointMm: 0,
    texture: { kind: 'cement', base, spread: 0.02 }, maps: wallMaps(m, ROLL_MM),
  })),
  // ---- paint and plaster
  ...([['sage', 'เขียวเสจ', '#a7b19a'], ['clay', 'ดินเผา', '#c28a6c'], ['fog', 'เทาหมอก', '#c4c6c5'], ['ink', 'น้ำเงินหมึก', '#3d4a57']] as const).map(([m, name, base]): Omit<Product, 'code' | 'usedOn'> => ({
    id: `c-coat-${m}`, materialType: 'wall-coat', brandId: 'c', name, look: 'plain',
    tile: { lengthMm: 1000, widthMm: 1000 }, thicknessMm: 0.2, pcsPerBox: 30, m2PerBox: 30, pack: 'can',
    priceThb: 485, priceUnit: 'box', rectified: true, finish: 'matte', faces: 1, recommendedJointMm: 0,
    texture: { kind: 'cement', base, spread: 0 }, maps: wallMaps(`paint-${m}`, 700),
  })),
  {
    id: 'd-coat-loft', materialType: 'wall-plaster', brandId: 'd', name: 'ปูนลอฟต์', look: 'plain',
    tile: { lengthMm: 1000, widthMm: 1000 }, thicknessMm: 2, pcsPerBox: 13, m2PerBox: 13, pack: 'set',
    priceThb: 2290, priceUnit: 'box', rectified: true, finish: 'matte', faces: 1, recommendedJointMm: 0,
    texture: { kind: 'cement', base: '#a19d96', spread: 0.2 }, maps: realMaps('plain/warm-cement', 2400),
  },
];

/** The demo's floor tiles, ceramic or porcelain, then its wall tiles and what else goes on inside walls; a product's code is its id. */
export const products: Product[] = [
  ...tiles.map((t): Product => ({ ...t, code: t.id, materialType: 'ceramic', usedOn: 'floor' })),
  ...wallTiles.map((t): Product => ({ ...t, code: t.id, materialType: 'wall-ceramic', usedOn: 'wall' })),
  ...wallFinishes.map((t): Product => ({ ...t, code: t.id, usedOn: 'wall' })),
];

/**
 * The sample shop (made up): the demo tiles of all five brands, the setting materials brand B used to
 * sell (mid prices) and every grout colour. The app runs on it where there is no server (the test link).
 */
export const demoCatalog: Catalog = {
  shop: {
    id: 'sample',
    name: 'ร้านตัวอย่าง',
    address: '',
    phone: '',
    features: [],
    vatIncluded: true,
    terms: { minimumLaborThb: 0, deliveryThb: 0, freeDeliveryFromThb: 0 },
  },
  brands,
  products,
  supplies: { accessories: acc(250, 60, 149), groutColors: grout, walls: wallSupplies },
  formulas: Object.fromEntries(MATERIAL_TYPES.map((t) => [t.id, t.formula])),
  settings: PLATFORM_DEFAULTS,
};
