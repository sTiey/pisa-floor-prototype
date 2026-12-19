import type { LaborLine, LaborRate } from './labor';

/*
 * What putting up a wall finish that is not tiles costs (docs/research/2026-12-19-wall-work-prices.md): labour by
 * the m2 of wall, wallpaper by the job as its hangers charge, and how far a pack goes. Tiles on a wall are priced
 * as tiles (engine/labor.ts, the 'wall-ceramic' numbers).
 */

const SEEN = '2026-12-19';

export const WALL_RATES = {
  // 110 baht a panel of 15.8 x 240 cm = 0.379 m2, the tube of adhesive and the silicone included
  slat: { thb: 290, unit: 'm2', source: 'HomePro บริการติดแผ่นผนังตกแต่ง (homepro.co.th/p/1267921): แผ่นละ 110 รวมกาวตะปูและซิลิโคน', seen: SEEN },
  // no published rate for big wall panels: an SPC floor's laying plus what a wall adds to a floor's
  sheet: { thb: 200, unit: 'm2', source: 'Thai Soung เทียบค่าปู SPC และส่วนเพิ่มงานผนัง (thaisoung.com): 100–150 กลาง 125 + ผนัง 50–100 กลาง 75 (ยังไม่พบราคาติดแผ่นผนังโดยตรง)', seen: SEEN },
  // one coat of primer and two of paint
  paint: { thb: 60, unit: 'm2', source: 'Tokebe ค่าแรงทาสีภายใน (tokebe.com/blog/house-painting-cost-2026): 30–60 · Homepaint 40–70 · KTC 50–180', seen: SEEN },
  // 400-600 with the material; less the material counted here (TOA Loft, ~176 baht/m2)
  plaster: { thb: 325, unit: 'm2', source: 'บ้านและสวน ซีเมนต์ขัดมัน (baanlaesuan.com/220503): 400–600 รวมวัสดุ หักค่าวัสดุที่คิดแยกแล้ว', seen: SEEN },
} satisfies Record<string, LaborRate>;

export type WallRate = keyof typeof WALL_RATES;

const PAPER_SOURCE = 'CA Wallpaper ค่าติดตั้ง 2026 (ca-wallpaper.com/service-fee): 1–5 ม้วน เหมา 1,500 · 6–10 ม้วน เหมา 1,800 · มากกว่านั้นม้วนละ 180';

/** Hanging wallpaper, the whole job at once: a flat price up to ten rolls, then by the roll. */
export function paperLabor(rolls: number): LaborLine | null {
  if (rolls <= 0) return null;
  const costThb = rolls <= 5 ? 1500 : rolls <= 10 ? 1800 : rolls * 180;
  return { id: 'paper', qty: rolls, unit: 'roll', rateThb: costThb / rolls, costThb, source: PAPER_SOURCE, seen: SEEN };
}

/** Coats of it on a wall: paint goes on twice, the loft plaster's pack is for the finished wall. */
export const COATS = { paint: 2, plaster: 1 } as const;
