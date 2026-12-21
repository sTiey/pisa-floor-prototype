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
  // wallpaper, the whole job at once: a flat price up to ten rolls, then by the roll
  paperFew: { thb: 1500, unit: 'job', source: 'CA Wallpaper ค่าติดตั้ง 2026 (ca-wallpaper.com/service-fee): 1–5 ม้วน เหมา 1,500', seen: SEEN },
  paperSome: { thb: 1800, unit: 'job', source: 'CA Wallpaper ค่าติดตั้ง 2026 (ca-wallpaper.com/service-fee): 6–10 ม้วน เหมา 1,800', seen: SEEN },
  paperMany: { thb: 180, unit: 'roll', source: 'CA Wallpaper ค่าติดตั้ง 2026 (ca-wallpaper.com/service-fee): มากกว่า 10 ม้วน ม้วนละ 180', seen: SEEN },
} satisfies Record<string, LaborRate>;

/** What a wall finish that is not tiles is put up for; a formula set carries its own kind's (catalog/formula.ts). */
export type WallRate = keyof typeof WALL_RATES;
export type WallRates = Partial<Record<WallRate, LaborRate>>;

/** Up to how many rolls each flat price runs: 1–5, 6–10, then by the roll. */
export const PAPER_TIERS: [number, number] = [5, 10];

/** Hanging this many rolls of wallpaper: the job's price. */
export function paperLabor(rolls: number, rates: WallRates = WALL_RATES, tiers: [number, number] = PAPER_TIERS): LaborLine | null {
  if (rolls <= 0) return null;
  const key = rolls <= tiers[0] ? 'paperFew' : rolls <= tiers[1] ? 'paperSome' : 'paperMany';
  const r = rates[key] ?? WALL_RATES[key];
  const costThb = r.unit === 'roll' ? rolls * r.thb : r.thb;
  return { id: 'paper', qty: rolls, unit: 'roll', rateThb: costThb / rolls, costThb, source: r.source, seen: r.seen };
}

/** Coats of it on a wall: paint goes on twice, the loft plaster's pack is for the finished wall. */
export const COATS = { paint: 2, plaster: 1 } as const;
