import type { PatternId, TileSize } from './types';

export type FloorState = 'flat' | 'uneven' | 'overlay' | 'remove';

export interface LaborRate {
  thb: number;
  unit: 'm2' | 'm' | 'percent' | 'job' | 'roll';
  /** Where the number comes from; 'none' = no source found, shown as such. */
  source: string;
  seen: string;
}

const TS = 'Thai Soung ค่าแรงปูกระเบื้อง 2569 (thaisoung.com/page/tips/tile-installation-cost-2026)';
const SEEN = '2026-12-04';

/** Mid-points of published Thai ranges. Every line the app shows carries its source and date. */
export const LABOR_RATES = {
  layPorcelainSmall: { thb: 375, unit: 'm2', source: `${TS}: พอร์ซเลน 30x30 350–400`, seen: SEEN },
  layPorcelain: { thb: 425, unit: 'm2', source: `${TS}: พอร์ซเลน 60x60 400–450`, seen: SEEN },
  layCeramicSmall: { thb: 275, unit: 'm2', source: `${TS}: เซรามิก 30x30 250–300`, seen: SEEN },
  layCeramic: { thb: 325, unit: 'm2', source: `${TS}: เซรามิก 60x60 300–350`, seen: SEEN },
  layLarge: { thb: 125, unit: 'm2', source: `${TS}: แผ่นใหญ่ 60x120 +50–200`, seen: SEEN },
  screed: { thb: 100, unit: 'm2', source: `${TS}: รวมปูนทราย 500–550 เทียบปูกาว 400–450`, seen: SEEN },
  grouting: { thb: 75, unit: 'm2', source: `${TS}: ยาแนว +50–100`, seen: SEEN },
  herringbone: { thb: 100, unit: 'm2', source: `${TS}: SPC ก้างปลา 200–250 เทียบลายตรง 100–150`, seen: SEEN },
  diagonal: { thb: 15, unit: 'percent', source: 'none', seen: SEEN },
  remove: { thb: 185, unit: 'm2', source: 'tppdismantled.com/article/119: รื้อพร้อมขนทิ้ง 185', seen: SEEN },
  waterproof: { thb: 39, unit: 'm2', source: 'yotathai.com/passadu/21-11-68-2: อัตรากรมบัญชีกลาง 36–39 (ต่ำกว่าตลาด)', seen: SEEN },
  // HomePro listed prices × data-sheet coverage, 2 coats: Jorakay Flex Shield 100–149, Lanko 226 128–171,
  // Lanko 227 229–344 baht/m² (homepro.co.th/p/271155, /p/275187, /p/1042710; jorakay.co.th; tha.sika.com)
  waterproofMaterial: { thb: 150, unit: 'm2', source: 'HomePro (Lanko 226, Lanko 227, จระเข้ Flex Shield ทา 2 รอบ): วัสดุกันซึมฐานซีเมนต์ 100–340 กลาง ~150', seen: '2026-12-09' },
  skirting: { thb: 150, unit: 'm', source: `${TS}: ติดตั้งบัวพื้น 100–200 บาท/เมตร`, seen: SEEN },
} satisfies Record<string, LaborRate>;

/** A labour line a formula set prices (formula.ts: per material type, a shop may set its own). */
export type LaborKey = keyof typeof LABOR_RATES;

/** `minimum`: the shop's minimum charge for a job, topping the labour up to it (plan/quote.ts). */
export type LaborId = LaborKey | 'lay' | 'minimum' | 'slat' | 'sheet' | 'paint' | 'plaster' | 'paper';

export interface LaborLine {
  id: LaborId;
  qty: number;
  unit: 'm2' | 'm' | 'job' | 'roll';
  rateThb: number;
  costThb: number;
  source: string;
  seen: string;
}

/** Which tiles are small (laid dearer per piece) and large, and how far waterproofing runs up a wet room's walls. */
export interface LaborSizes {
  smallMaxMm: number;
  largeShortMinMm: number;
  largeLongOverMm: number;
  upturnMm: number;
}

// large = 60 cm wide or more and longer than 60 (60x120, 80x80): the source's "แผ่นใหญ่ 60x120". A long
// narrow plank (15x90, 20x120) is not one, nor 60x60, the base rate's own tile (Tai 2026-12-09)
export const LABOR_SIZES: LaborSizes = { smallMaxMm: 300, largeShortMinMm: 600, largeLongOverMm: 600, upturnMm: 300 };

export function estimateLabor(i: {
  areaM2: number;
  perimeterM: number;
  skirtingM: number;
  tile: TileSize;
  rectified: boolean;
  pattern: PatternId;
  angleDeg: number;
  floor: FloorState;
  wet: boolean;
}, rates: Record<LaborKey, LaborRate> = LABOR_RATES, sizes: LaborSizes = LABOR_SIZES): LaborLine[] {
  const out: LaborLine[] = [];
  const add = (id: LaborId, rate: LaborRate, qty: number, rateThb = rate.thb) =>
    out.push({ id, qty, unit: rate.unit === 'm' ? 'm' : 'm2', rateThb, costThb: qty * rateThb, source: rate.source, seen: rate.seen });

  const small = i.tile.lengthMm <= sizes.smallMaxMm;
  const lay = i.rectified
    ? small ? rates.layPorcelainSmall : rates.layPorcelain
    : small ? rates.layCeramicSmall : rates.layCeramic;
  add('lay', lay, i.areaM2);
  const shortMm = Math.min(i.tile.lengthMm, i.tile.widthMm), longMm = Math.max(i.tile.lengthMm, i.tile.widthMm);
  if (shortMm >= sizes.largeShortMinMm && longMm > sizes.largeLongOverMm) add('layLarge', rates.layLarge, i.areaM2);
  if (i.pattern === 'herringbone') add('herringbone', rates.herringbone, i.areaM2);
  if (Math.abs(((i.angleDeg % 90) + 90) % 90 - 45) < 1 && i.pattern !== 'herringbone')
    add('diagonal', rates.diagonal, i.areaM2, (lay.thb * rates.diagonal.thb) / 100);
  add('grouting', rates.grouting, i.areaM2);
  if (i.floor === 'remove') add('remove', rates.remove, i.areaM2);
  if (i.floor === 'uneven' || i.floor === 'remove') add('screed', rates.screed, i.areaM2);
  if (i.wet) {
    const q = i.areaM2 + i.perimeterM * (sizes.upturnMm / 1000);
    add('waterproof', rates.waterproof, q);
    add('waterproofMaterial', rates.waterproofMaterial, q);
  }
  if (i.skirtingM > 0) add('skirting', rates.skirting, i.skirtingM);
  return out;
}
