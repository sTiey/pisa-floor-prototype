# หลังบ้านร้าน ชุดแรก (แกน) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ร้านลงสินค้าพื้นเอง (ทีละตัว ดึงจาก Library หรือ Excel) แก้เนื้อหา ราคา ภาพ ค่าแรงของร้านได้ในหลังบ้าน แล้วลูกค้าเลือกร้านในแอป เห็นสินค้าร้านนั้นบนพื้น 3D และใบเสนอราคาคิดด้วยค่าของร้าน

**Architecture:** เซิร์ฟเวอร์ Node อยู่ใน repo เป็น middleware ของ Vite (`server/` โหลดผ่าน `ssrLoadModule`) ฐานข้อมูล `node:sqlite` ไฟล์ `data/backoffice.db` ภาพใน `data/uploads/` · ฝั่งลูกค้าโหลด `Catalog` ของร้าน (สินค้า แบรนด์ ของคู่ ชุดสูตร) แล้วตั้งเป็นแคตตาล็อกที่ใช้อยู่ (`src/catalog/active.ts`) แทนการ import `demo.ts` ตรง ๆ · ตัวคำนวณรับชุดสูตรเป็นพารามิเตอร์ ไม่แตะฐานข้อมูล · หลังบ้านเป็น React หน้าแยก `/admin` (`admin.html`) อยู่ใน dev server เท่านั้น

**Tech Stack:** TypeScript · React 19 · three r187 · vite 8 · vitest 5 · `node:sqlite` (Node ≥ 22.5) · `read-excel-file` (อ่าน .xlsx ในเบราว์เซอร์ โหลดเฉพาะหน้านำเข้า) · `@types/node` (dev)

**Spec:** `docs/superpowers/specs/2026-12-12-shop-backend-design.md` (หมวด 13 ชุดแรก) · ค่าสูตร `docs/research/2026-12-12-material-formula-defaults.md`

## Global Constraints
- แกนของงาน (ไท้ 2026-12-14): อัปข้อมูลสินค้า → ร้านแก้เนื้อหาสินค้า → ขึ้นพื้นในแอป · ของชุดสอง (หลังบ้าน SP ภาพรวม ฟอร์มสมัคร ลูกค้าที่ติดต่อ สถิติ เงินคืน เปลี่ยนร้านกลางทาง ชนิดวัสดุอื่น) ห้ามทำในแผนนี้
- ชนิดวัสดุแผนนี้: `ceramic` (พื้น ขึ้นหน้าออกแบบ) · `wall-ceramic` (ผนัง ลงหลังบ้านได้ ไม่ขึ้นหน้าออกแบบ)
- ทุกอย่างใน repo นี้ รันด้วย `npm run dev` ชุดเดียว · dev server `host: true` port 5190 (มือถือในวง Wi-Fi เดียวกันเปิดได้)
- `data/backoffice.db` `data/uploads/` ไม่เข้า git · seed เฉพาะตอนฐานข้อมูลว่าง ห้ามเขียนทับ · เปลี่ยนโครงด้วย migration (`PRAGMA user_version`) · `BACKOFFICE_DB` / `BACKOFFICE_UPLOADS` ชี้ที่อื่นได้ (ใช้ตอนทดสอบ ห้ามทดสอบบนไฟล์จริง)
- `src/engine/` `src/plan/` ไม่อ่านฐานข้อมูล ไม่มี DOM · เซิร์ฟเวอร์อ่าน/เขียนข้อมูลผ่าน `server/repo.ts` (+ `server/importRows.ts`) เท่านั้น
- ไม่ทำล็อกอิน: คนปัจจุบัน = cookie `pisa-as` (ไม่มี = พนักงาน SP) · สิทธิ์ตรวจที่เซิร์ฟเวอร์ทุกคำขอ (`server/access.ts`) ไม่ใช่แค่ซ่อนปุ่ม · หลังบ้านมีป้าย "จำลองการเข้าระบบ Pisa"
- คำบนจอทุกคำอยู่ `src/text.ts` · คำหลังบ้าน/หน้าเลือกร้านอยู่ `T.admin` `T.picker` คอมเมนต์ว่ายังไม่ผ่านรอบคำ Gemini
- หน้าตา token ล้วน: `src/admin/admin.css` ห้ามมีสี ขนาดตัวอักษร มุม z-index ระยะเวลาเป็นค่าเปล่า (ใช้ token ใน `:root` ของ `src/styles.css`) · `styleTokens.test.ts` ตรวจไฟล์นี้ด้วย
- ชื่อแบรนด์จริงอยู่ในฐานข้อมูล/หลังบ้าน/เดโมบนเครื่องเท่านั้น: โค้ดฝั่งลูกค้าห้าม import CSV หรือโมดูล `server/` · `admin.html` ไม่อยู่ใน build input · build ที่ขึ้น Vercel ไม่มีเซิร์ฟเวอร์ → ใช้ `demoCatalog` อย่างเดียว
- ไม่มีปุ่มลบสินค้า มี "เลิกขาย" · ร้านแก้ข้อมูลเทคนิคของสินค้า Library ไม่ได้ (ราคา สถานะของ วันสั่ง % เผื่อแตก ได้)
- ใบเสนอราคาเซรามิกต้องได้ตัวเลขเท่าเดิมทุกค่าเมื่อราคาวัสดุ/ค่าแรงเท่าเดิม: `src/engine/golden.test.ts` ห้าม `-u` หลัง Task 1
- ตรวจจอลูกค้าที่ 360 / 390 / 1280 ทุกสถานะของจอที่แก้ · หลังบ้านที่ 1280 (หลัก) และ 390 (ใช้ได้)
- ไม่ commit เอง (ไท้ 2026-12-07) · จบแต่ละ Task = เทสต์ของ Task ผ่าน + `npm test` ทั้งชุดผ่าน
- ก่อนบอกว่าจบแผน: `npm test` (รวม planFuzz/roomFuzz) · `npm run build` · `npm run tap-audit` · `npm run tap-gestures`

## Review Focus
1. CSV ที่ Excel ภาษาไทยบน Windows บันทึกเป็น windows-874 → ชื่อสินค้าอ่านเป็นไทยถูก ไม่เป็นตัวอักษรเพี้ยน → เทสต์ใน Task 14 (`decodeText`)
2. ตัวเลขในเซลล์มีจุลภาค สัญลักษณ์ ฿ หรือหน่วยต่อท้าย (`1,290` `฿499` `1.44 ตร.ม.`) → อ่านเป็นตัวเลข ช่องที่ไม่ใช่ตัวเลขเป็นข้อผิดพลาดของแถว ไม่ใช่ 0 → เทสต์ใน Task 14 (`num`)
3. สินค้าที่แปลนลูกค้าใช้อยู่ถูกเลิกขาย/ไม่อยู่ในร้านแล้ว → เปิดแปลนใหม่ห้องนั้นกลับเป็น "ยังไม่เลือก" ไม่ใช่กลายเป็นลายแรกของร้าน (`productOf` เดิมคืน `products[0]`) → เทสต์ใน Task 8 (`loadPlan` + keep)
4. ชื่อไฟล์รูปตัวพิมพ์/นามสกุลต่างกัน (`kt6012-1.JPG` `KT6012-2.jpeg` `KT6012.png`) ไฟล์ระบบ (`.DS_Store`) และรูปที่ไม่มีรหัสในร้าน → จับคู่ได้ / แยกเป็น "ไม่ตรงสินค้า" ไม่เงียบหาย → เทสต์ใน Task 14 (`matchImages`)
5. รูปจากมือถือใหญ่ (4032×3024) → ย่อด้านยาวเหลือ ≤ 2048 ก่อนอัป · ไฟล์ที่เบราว์เซอร์เปิดไม่ได้ (HEIC บน Chrome) ขึ้นข้อความ ไม่ค้าง → เทสต์ใน Task 12 (`outputSize`) + ตรวจในเบราว์เซอร์

---

### Task 1: ตรึงตัวเลขใบเสนอราคาวันนี้ (golden)

**Files:**
- Create: `src/engine/golden.test.ts`

**Interfaces:**
- Consumes: `quoteFromLayout` `quoteFromArea` (`engine/estimate.ts`) · `planQuote` (`plan/quote.ts`) · `layoutRoom` `buildRegion` · `products` (`catalog/demo.ts`) ตามที่เป็นอยู่ตอนนี้
- Produces: เทสต์ที่ Task 2–3 ต้องผ่านโดยไม่แก้ค่าคาดหวัง · ตัวช่วยในไฟล์ `brief(q: Quote)` = `{ boxes, purchasedM2, materials, supplies, labor, totals }` (แต่ละบรรทัดเหลือ `[id, qty, priceThb|rateThb, costThb]`) และ `SUPPLIES_A` `SUPPLIES_B` = ของคู่ของแบรนด์ A/B วันนี้เขียนเป็นค่าตายตัวในไฟล์ (A: กาว 438/20 กก. ยาแนว 63/กก. บัว+ตัวจบ 199/2.4 ม. · B: 250 · 60 · 149) — ไม่อ่านจาก `brands` เพราะ Task 2 ย้ายของคู่ออกจากแบรนด์

- [ ] **Step 1: เขียนเทสต์ 5 สถานการณ์ แต่ละอันจบด้วย `expect(brief(q)).toMatchInlineSnapshot()`** (Brand ที่ส่งให้ API เดิมสร้างในไฟล์จาก `SUPPLIES_*` + `vatIncluded: true`)
  - A `b-walnut-20120` ห้อง 4×3 ม. `offset-third` 0° ร่อง 2 เผื่อ 5 พื้นเรียบ ห้องแห้ง (ของคู่ B)
  - B `a-calacatta-60120` ห้องเดิม `straight` 45° พื้นไม่เรียบ ห้องเปียก (ของคู่ A)
  - C `e-mid-grey-3060` `herringbone` 0° รื้อของเดิม (ของคู่ B)
  - D `quoteFromArea(12.5, 14.2, e-white-6060, …)` `straight` 0° พื้นเรียบ (ของคู่ B)
  - E `planQuote` สองห้องจาก `twoRooms(true)` ใน `plan/quote.test.ts` (ก๊อปตัวสร้าง) ลาย `b-walnut-20120` ห้องที่สองเปียก → `brief` ของ `{ totals, materials, supplies, labor }`
- [ ] **Step 2: เติม snapshot จากโค้ดปัจจุบัน**
  Run: `npx vitest run src/engine/golden.test.ts -u`
  Expected: 5 passed, snapshot ถูกเขียนลงไฟล์
- [ ] **Step 3: รันซ้ำไม่ใส่ `-u`** → 5 passed · ตั้งแต่นี้ห้ามแก้ค่าในไฟล์นี้

---

### Task 2: แคตตาล็อกต่อร้าน + ชุดสูตรตามชนิดวัสดุ (ตัวเลขไม่เปลี่ยน)

**Files:**
- Create: `src/catalog/formula.ts` · `src/catalog/formula.test.ts` · `src/catalog/active.ts` · `src/catalog/active.test.ts`
- Modify: `src/catalog/types.ts` · `rules.ts` (+test) · `demo.ts` · `shopShot.ts` · `src/engine/labor.ts` · `estimate.ts` (+test) · `src/plan/quote.ts` (+test) · `src/ui/ShopSheet.tsx` · `SummaryStep.tsx` · `QuotePage.tsx` · `PatternStep.tsx` · `swatch.ts` · `swatch.worker.ts` · `src/render/faces.ts` · `face.worker.ts` · `src/dev/shopShots.ts` · `src/App.tsx` · เทสต์ทุกตัวที่ import `brands`/`brandOf` จาก demo · `src/engine/golden.test.ts` (เฉพาะตัวเรียก API ค่าคาดหวังห้ามแตะ)

**Interfaces:**
- Produces (`src/catalog/types.ts`):
  ```ts
  export type MaterialTypeId = string;            // 'ceramic' | 'wall-ceramic' ในแผนนี้
  export type UsedOn = 'floor' | 'wall';
  export interface Brand { id: string; name: string; tagline?: string; color?: string; cover?: string; logo?: string }
  // Product เพิ่ม: code: string; materialType: MaterialTypeId; usedOn: UsedOn; faceImages?: string[]; cardImage?: string; leadDays?: number
  export interface Supplies { accessories: Accessory[]; groutColors: GroutColor[] }
  export interface ShopTerms { minimumLaborThb: number; deliveryThb: number; freeDeliveryFromThb: number }
  export interface ShopInfo { id: string; name: string; logo?: string; address: string; phone: string; line?: string; lat?: number; lng?: number; features: string[]; vatIncluded: boolean; terms: ShopTerms }
  export interface Catalog { shop: ShopInfo; brands: Brand[]; products: Product[]; supplies: Supplies; formulas: Record<MaterialTypeId, FormulaSet> }
  ```
- Produces (`src/catalog/formula.ts`):
  ```ts
  export type { LaborKey } from '../engine/labor';
  export interface FormulaSet { sparePercent: number; wastePercent: Record<PatternId, number>; diagonalExtraWaste: number; labor: Record<LaborKey, LaborRate> }
  export interface MaterialType { id: MaterialTypeId; name: string; usedOn: UsedOn; formula: FormulaSet }
  export const MATERIAL_TYPES: MaterialType[];   // [ceramic, wall-ceramic]
  export interface FormulaOverrides { sparePercent?: number; labor?: Partial<Record<LaborKey, number>>; seen?: string }
  export function resolveFormula(base: FormulaSet, o: FormulaOverrides | undefined, shopName: string): FormulaSet;
  ```
  `ceramic` = `PLATFORM_DEFAULTS` + `DIAGONAL_EXTRA_WASTE` + `LABOR_RATES` เดิม (ย้ายค่าเข้ามา `rules.ts` ไม่ต้องมีค่าคงที่เหล่านี้อีก) · `wall-ceramic` (ชื่อ "กระเบื้องผนัง" usedOn wall): เผื่อแตก 15 (B-18 1.15) · `lay*` ทุกตัว +75 แหล่ง "Thai Soung ผนัง = พื้น +50–100 (กลาง +75)" seen 2026-12-12 · ที่เหลือเท่า ceramic · ค่าที่ร้านตั้ง: `thb` ใหม่ `source` = `T.shopRate(shopName)` `seen` = `o.seen`
- Produces (`src/catalog/rules.ts`): `effectiveRules(p: Product, f: FormulaSet, s: Supplies): EffectiveRules` (เพิ่มฟิลด์ `diagonalExtraWaste`) · ลำดับ: กฎสินค้า > ชุดสูตร > (patterns: ที่วางได้ตามขนาด) · accessory: สินค้า > `s.accessories`
- Produces (`src/catalog/active.ts`):
  ```ts
  export function setCatalog(c: Catalog): void;      export function catalog(): Catalog;   // เริ่มต้น = demoCatalog
  export function productOf(id: string): Product;    export function brandOf(p: Product): Brand;
  export function formulaOf(p: Product): FormulaSet; export function rulesOf(p: Product): EffectiveRules;
  export const pricePerM2: (p: Product) => number;   export const pricePerBox: (p: Product) => number;  // ย้ายจาก demo.ts
  ```
- Produces (`src/catalog/demo.ts`): `export const demoCatalog: Catalog` — shop `{ id: 'sample', name: 'ร้านตัวอย่าง', address: '', phone: '', features: [], vatIncluded: true, terms: { 0, 0, 0 } }` · brands เดิม 5 ตัว (เหลือ id name tagline color) · supplies = ของคู่ของแบรนด์ B เดิม + สียาแนว 6 สี · ทุกสินค้า `materialType: 'ceramic'` `usedOn: 'floor'` `code` = id · formulas `{ ceramic }` · `import.meta.env?.BASE_URL ?? '/'` (โมดูลนี้ถูกโหลดในเซิร์ฟเวอร์ด้วย)
- Produces (`src/engine/estimate.ts`): `export interface QuoteContext { formula: FormulaSet; supplies: Supplies; vatIncluded: boolean }` · `quoteFromLayout(region, layout, product, ctx: QuoteContext, site, o)` · `quoteFromArea(areaM2, perimeterM, product, ctx: QuoteContext, site, o)` (ตำแหน่ง `brand` เดิม = `ctx`)
- Produces (`src/engine/labor.ts`): `export type LaborKey = keyof typeof LABOR_RATES` (ประกาศที่นี่ formula.ts re-export) · `estimateLabor(i, rates: Record<LaborKey, LaborRate> = LABOR_RATES)`
- Produces (`src/plan/quote.ts`): `planQuote` ใช้ `productOf` `formulaOf` `catalog()` จาก active.ts · `type SupplyLine = QuoteLine & { groutId?: string }` (ไม่มี `brandId` แล้ว รวมบรรทัดด้วย `id:priceThb:groutId`) · `vatIncluded` = `catalog().shop.vatIncluded`
- Produces (`src/catalog/shopShot.ts`): `shopSample(p: Product, r: EffectiveRules, grout: GroutColor[])` · `firstPattern(p: Product, r: EffectiveRules, current?: PatternId)`
- Produces (workers): `face.worker` รับ `{ product: Product; face: number }` · `swatch.worker` รับ `Product` (ส่งทั้งตัว ไม่ import demo)
- Produces (ui): `SummaryStep` `accessoryName(kind)` `groutName(groutId?)` อ่าน `catalog().supplies` · `PatternStep` รับ `groutColors: GroutColor[]` แทน `brand` · `ShopSheet` / `App` / `QuotePage` ใช้ `catalog()` `productOf` `brandOf` `rulesOf` จาก active.ts

- [ ] **Step 1: เขียนเทสต์ formula / active / rules ที่ล้ม**
  - `formula.test.ts`: `MATERIAL_TYPES.find(t=>t.id==='ceramic').formula.labor.layPorcelain.thb === 425` · `wall-ceramic` `sparePercent === 15` และ `labor.layCeramic.thb === 400` · `resolveFormula(ceramic, { labor: { layPorcelain: 500 }, seen: '2026-12-14' }, 'TK Homebase').labor.layPorcelain` → `{ thb: 500, source: T.shopRate('TK Homebase'), seen: '2026-12-14' }` และ `labor.grouting` เท่าเดิม · `resolveFormula(base, undefined, 'x')` ได้ค่าเท่า base
  - `active.test.ts`: เริ่มต้น `catalog().shop.id === 'sample'` · `setCatalog(c)` แล้ว `productOf(c.products[0].id)` คืนตัวนั้น · `pricePerBox` สินค้าขายต่อ ตร.ม. = ราคา × ตร.ม./กล่อง
  - `rules.test.ts` (แก้ของเดิม): `effectiveRules(p, ceramic, supplies)` ให้ `jointMm`/`patterns`/`wastePercent` เท่าที่เทสต์เดิมคาด · กฎสินค้า `sparePercent: 8` ชนะชุดสูตร
- [ ] **Step 2: รันเทสต์ให้เห็นว่าล้ม** — `npx vitest run src/catalog` → FAIL (ไม่มีโมดูล)
- [ ] **Step 3: ทำตาม Interfaces ข้างบนทั้งหมด** แล้วเปลี่ยนทุกที่ที่เรียก (`grep -rn "catalog/demo\|brandOf\|effectiveRules\|groutColors\|vatIncluded" src`) ให้ไปที่ active.ts · `T.shopRate = (shop: string) => \`ราคาที่ร้าน ${shop} ตั้ง\`` ใน `src/text.ts`
- [ ] **Step 4: แก้ตัวเรียกใน `golden.test.ts`** ให้ส่ง `{ formula: ceramic, supplies: SUPPLIES_*, vatIncluded: true }` · สถานการณ์ E ตั้ง `setCatalog({ ...demoCatalog, supplies: SUPPLIES_B })` ก่อนเรียก
- [ ] **Step 5: รันทั้งชุด** — `npm test` → ทุกเทสต์ผ่าน รวม golden 5 ข้อโดยไม่มี snapshot เปลี่ยน · `npx tsc --noEmit` ไม่มี error
- [ ] **Step 6: ตรวจในเบราว์เซอร์** — `npm run dev` เปิดแอป ปูลายสองห้อง สลับแพทเทิร์น ดูสรุปราคา/ใบเสนอราคา ภาพลายวาด (worker) และการ์ดร้านขึ้นเหมือนก่อน · console ไม่มี error

---

### Task 3: ค่าแรงขั้นต่ำ + ค่าส่ง ในใบเสนอราคา

**Files:**
- Modify: `src/plan/quote.ts` · `src/plan/quote.test.ts` · `src/engine/estimate.ts` (ชนิดบรรทัด) · `src/engine/labor.ts` (ชนิด) · `src/ui/SummaryStep.tsx` · `src/ui/QuotePage.tsx` · `src/text.ts`

**Interfaces:**
- Consumes: `catalog().shop.terms: ShopTerms` (Task 2)
- Produces: `LaborId` เพิ่ม `'minimum'` · `LaborLine.unit` เพิ่ม `'job'` · `QuoteLine.id` เพิ่ม `'delivery'` · `QuoteLine.unit` เพิ่ม `'trip'` · `planQuote` ใส่บรรทัด `minimum` ท้าย `PlanQuote.labor` (ไม่อยู่ในห้องไหน) และ `delivery` ท้าย `PlanQuote.supplies` · คำ: `T.labor.minimum` 'ปรับเป็นค่าแรงขั้นต่ำ' · `T.delivery` 'ค่าส่ง' · `T.units.job` 'งาน' · `T.units.trip` 'เที่ยว'

- [ ] **Step 1: เขียนเทสต์ใน `quote.test.ts`**
  - terms ทั้งหมด 0 → ไม่มีบรรทัด `minimum`/`delivery` และ `totals.all` เท่ากับก่อนตั้ง terms
  - `minimumLaborThb` = ค่าแรงรวม + 2000 → บรรทัด `minimum` `qty 1` `unit 'job'` `costThb 2000` · `totals.labor` = ค่าขั้นต่ำพอดี
  - `minimumLaborThb` < ค่าแรงรวม → ไม่มีบรรทัด
  - `deliveryThb 500` `freeDeliveryFromThb` > วัสดุ+อุปกรณ์ → บรรทัด `delivery` 500 · `freeDeliveryFromThb` ≤ วัสดุ+อุปกรณ์ → ไม่มี · `freeDeliveryFromThb 0` → มีค่าส่งเสมอ
- [ ] **Step 2: รัน** `npx vitest run src/plan/quote.test.ts` → FAIL
- [ ] **Step 3: ทำใน `planQuote`** (ค่าส่งคิดจากยอดวัสดุ+อุปกรณ์ก่อนรวมค่าส่ง) แล้วให้ `SummaryStep` และ `QuotePage` แสดงสองบรรทัดนี้ใต้หมวดของมัน (ค่าแรงขั้นต่ำแสดงหลังค่าแรงรายห้อง)
- [ ] **Step 4: รัน** `npm test` → ผ่านทั้งหมด (golden ไม่เปลี่ยนเพราะ demo terms = 0)

---

### Task 4: ฐานเซิร์ฟเวอร์ — ฐานข้อมูล migration คน สิทธิ์ plugin

**Files:**
- Create: `server/db.ts` · `server/db.test.ts` · `server/schema.ts` · `server/context.ts` · `server/http.ts` · `server/access.ts` · `server/access.test.ts` · `server/api.ts` · `server/api.test.ts` · `server/plugin.ts` · `server/seed.ts` · `src/catalog/backoffice.ts` · `tsconfig.server.json`
- Modify: `vite.config.ts` · `package.json` · `.gitignore`

**Interfaces:**
- Produces (`src/catalog/backoffice.ts`, ชนิดอย่างเดียว ใช้ทั้งเซิร์ฟเวอร์และหลังบ้าน):
  ```ts
  export type Role = 'sp' | 'owner' | 'staff';
  export interface Person { id: string; name: string; role: Role; shopId?: string }
  ```
- Produces (`server/db.ts`): `openDb(file: string): DatabaseSync` (WAL, `foreign_keys = ON`) · `migrate(db: DatabaseSync): void` (รัน `MIGRATIONS` ตั้งแต่ `user_version` ปัจจุบัน ในธุรกรรม)
- Produces (`server/schema.ts`): `export const MIGRATIONS: string[]` — ข้อ 0 สร้างทุกตาราง:
  - `persons(id PK, name, role CHECK(role IN ('sp','owner','staff')), shop_id)`
  - `shops(id PK, name, logo, address, phone, line, lat REAL, lng REAL, features TEXT /*json*/, vat_included INT, terms TEXT /*json ShopTerms*/, status TEXT DEFAULT 'active', starts TEXT, expires TEXT)`
  - `shop_supplies(shop_id, kind, name, unit, length_mm, bag_kg, price_thb, PRIMARY KEY(shop_id, kind))` · `shop_grout(shop_id, id, name, hex, sort, PRIMARY KEY(shop_id, id))` · `shop_formulas(shop_id, material_type, overrides TEXT /*json*/, PRIMARY KEY(shop_id, material_type))`
  - `brands(id PK, name UNIQUE COLLATE NOCASE, tagline, color, logo, cover)` · `material_types(id PK, name, used_on, formula TEXT /*json FormulaSet*/, sort INT)`
  - `products(id PK, owner /*'library' หรือ shop id*/, brand_id, code, name, material_type, used_on, look, length_mm, width_mm, thickness_mm, pcs_per_box, m2_per_box, list_price_thb, price_unit, rectified INT, finish, faces INT, joint_mm, texture TEXT, maps TEXT, rules TEXT, card_image, status /*'live'|'draft'|'discontinued'*/, issues TEXT, source TEXT, updated, UNIQUE(owner, brand_id, code))`
  - `product_faces(product_id, face INT, file, PRIMARY KEY(product_id, face))`
  - `listings(id PK, shop_id, product_id, price_thb, stock /*'in'|'order'*/, lead_days INT, spare_percent REAL, status /*'live'|'draft'|'stopped'*/, updated, UNIQUE(shop_id, product_id))`
  - `changes(id INTEGER PRIMARY KEY, at, person_id, shop_id, entity, entity_id, field, before, after)`
- Produces (`server/access.ts`): `type Action = 'shop:read' | 'shop:edit' | 'products:edit' | 'formulas:edit'` · `can(p: Person, a: Action, shopId: string): boolean` (sp: ทุกอย่างทุกร้าน · owner: ทุกอย่างในร้านตัวเอง · staff: ร้านตัวเอง ยกเว้น `shop:edit` `formulas:edit`) · `actingShop(p: Person, asked: string | null): string | null` (sp: `asked` · คนอื่น: `p.shopId` เสมอ) · `personFrom(db, cookieValue: string | undefined): Person` (ไม่มี/ไม่รู้จัก = คน sp คนแรก)
- Produces (`server/context.ts`): `interface ServerCtx { db: DatabaseSync; uploadsDir: string; root: string }` · `getContext(root: string): ServerCtx` (เก็บบน `globalThis.__pisaBackoffice` เปิดครั้งเดียว · `process.env.BACKOFFICE_DB ?? data/backoffice.db` · `BACKOFFICE_UPLOADS ?? data/uploads` · `migrate` แล้ว `seedIfEmpty`)
- Produces (`server/seed.ts`): `seedIfEmpty(db, root: string): void` — ในงานนี้: ถ้า `persons` ว่าง ใส่คน 4 คน (`sp` "พนักงาน SP Empire" · `tk-owner` "เจ้าของ TK Homebase" owner ของ `tk-homebase` · `tk-staff` "พนักงาน TK Homebase" staff · `sample-owner` "เจ้าของร้านตัวอย่าง" owner ของ `sample`) + แถว shops สองร้านเปล่า (Task 5 เติมของ)
- Produces (`server/http.ts`): `readJson<T>(req): Promise<T>` · `readBytes(req, maxBytes): Promise<Buffer>` (เกิน = throw 413) · `send(res, status, body?: unknown)` · `cookieOf(req, name)` · `match(pattern: string, path: string): Record<string, string> | null` (`/api/admin/products/:id`)
- Produces (`server/api.ts`): `export { getContext }` · `export async function handle(req, res, ctx: ServerCtx): Promise<boolean>` (false = ไม่ใช่ `/api` หรือ `/uploads` ปล่อยต่อ) · เส้นทางในงานนี้: `GET /api/people` → `Person[]` · `GET /api/me` → `Person` · `POST /api/me {personId}` → ตั้ง cookie `pisa-as` (Path=/; SameSite=Lax) คืน `Person`
- Produces (`server/plugin.ts`): `backoffice(): Plugin` — `configureServer`: middleware แปลง `/admin` `/admin/` เป็น `/admin.html` · `/api/*` `/uploads/*` → `server.ssrLoadModule('/server/api.ts')` แล้ว `handle(req, res, getContext(root))` · error → 500 JSON `{ error }` และ log
- `vite.config.ts`: `plugins: [react(), backoffice()]` · `server.host: true`
- `package.json`: devDependency `@types/node` · `"build": "tsc --noEmit && tsc --noEmit -p tsconfig.server.json && vite build"` · `tsconfig.server.json` extends tsconfig หลัก `include: ["server"]` `types: ["node"]`
- `.gitignore`: `data/backoffice.db*` · `data/uploads/`

- [ ] **Step 1: ติดตั้ง** `npm i -D @types/node` → ผ่าน
- [ ] **Step 2: เขียนเทสต์ที่ล้ม**
  - `db.test.ts`: `openDb(':memory:')` + `migrate` → `PRAGMA user_version` = `MIGRATIONS.length` · `migrate` ครั้งที่สองไม่ error และไม่เปลี่ยนเลข · มีตาราง `listings` `changes`
  - `access.test.ts`: ตารางกรณี — staff `products:edit` ร้านตัวเอง true · staff `formulas:edit` false · owner `shop:edit` ร้านอื่น false · sp ทุกอย่างร้านไหนก็ true · `actingShop(owner, 'sample')` = ร้านของ owner · `actingShop(sp, 'sample')` = `'sample'` · `personFrom(db, undefined).role === 'sp'`
  - `api.test.ts`: สร้าง `http.createServer` เรียก `handle` กับฐานข้อมูล `:memory:` ที่ seed แล้ว listen port 0 · `GET /api/people` → 4 คน · `POST /api/me {personId:'tk-staff'}` แล้ว `GET /api/me` (ส่ง cookie กลับ) → `role 'staff'` · `GET /nope` → `handle` คืน false
- [ ] **Step 3: รัน** `npx vitest run server` → FAIL
- [ ] **Step 4: ทำตาม Interfaces**
- [ ] **Step 5: รัน** `npx vitest run server` → PASS · `npx tsc --noEmit -p tsconfig.server.json` → ไม่มี error
- [ ] **Step 6: ตรวจจริง** — `npm run dev` แล้ว `curl -s http://127.0.0.1:5190/api/people` ได้ 4 คน · ไฟล์ `data/backoffice.db` เกิด · หยุดแล้วเปิดใหม่ คนยังเป็น 4 (ไม่ seed ซ้ำ) · แอปลูกค้าที่ `/` ยังเปิดได้

---

### Task 5: Library จาก CSV + ข้อมูลตั้งต้นของสองร้าน

**Files:**
- Create: `server/library.ts` · `server/library.test.ts` · `server/seed.test.ts`
- Modify: `server/seed.ts` · `src/catalog/validate.ts` (+test)

**Interfaces:**
- Consumes: `MATERIAL_TYPES` · `demoCatalog`
- Produces (`src/catalog/validate.ts`): `validateProduct(p: Product, ctx: { typeIds: string[] }): ProductIssue[]` — ตัด `'unknown-brand'` (แบรนด์สร้างจากชื่อเสมอ) เพิ่ม `'unknown-type'` `'no-code'` `'no-name'` · ที่เหลือเดิม · `App`/ที่อื่นที่เรียกแบบเดิมแก้ตาม
- Produces (`server/library.ts`): `libraryFromCsv(csv: string): { brands: string[]; products: LibraryProduct[] }` · `LibraryProduct` = ฟิลด์ของตาราง `products` (camelCase) + `brand: string` + `status: 'live' | 'draft'` + `issues: string[]` + `source: { url?: string; date?: string; defaults: string[] }`
  - เอาเฉพาะ `category` `floor` → `ceramic`/`floor` และ `wall` → `wall-ceramic`/`wall` (แถวอื่นข้าม)
  - `code` = `sku` · ไม่มี sku = `${slug(brand)}-${widthMm}x${lengthMm}-${n}` (n นับต่อแบรนด์+ขนาดตามลำดับในไฟล์ → รันซ้ำได้รหัสเดิม)
  - ขนาด: `lengthMm` = ค่ามากของ w/l · `widthMm` = ค่าน้อย
  - `look`: subtype/ชื่อมี `wood` → wood · `marble` `slate` `stone` → stone · อื่น plain
  - `finish`: `glossy`→gloss · `matte`→matte · มี `rough`/`structured`→structured · ว่าง→matte + `defaults` 'finish'
  - ว่างแล้วใช้ค่าตั้งต้น (บันทึกใน `defaults`): `thickness_mm` 8 · `recommended_joint_mm` 2 ถ้า rectified ไม่งั้น 3 · `variation_faces` ว่าง/0 → 1 · `rectified_edge` yes→true อื่น→false
  - แผ่น/กล่อง กับ ตร.ม./กล่อง: มีอย่างเดียว + มีขนาด → คิดอีกตัว (`pcs = round(m2·1e6/(L·W))` · `m2 = round(pcs·L·W/1e6, 2)`) · ไม่มีทั้งคู่ → draft
  - ราคา: ว่าง → draft · `price_unit` มี `box` หรือ `not printed` หรือว่าง → box · มี `m2` → m2
  - `texture`: ตามลาย สีจากชุดสีตายตัวในไฟล์ (ลายละ 3 ชุด เลือกด้วย hash ของ code)
  - `status` = `validateProduct(p, { typeIds })` ว่าง → live ไม่งั้น draft
- Produces (`server/seed.ts`): `seedIfEmpty` ใส่ครบเมื่อ `persons` ว่าง: material_types จาก `MATERIAL_TYPES` · brands (CSV + 5 แบรนด์สมมติ) · สินค้า Library owner `'library'` id `lib-${code}` · ร้าน `sample` = `demoCatalog` (สินค้า owner `'sample'` id เดิม `maps` เดิม + listings live ราคาเดิม + supplies + สียาแนว + terms 0) · ร้าน `tk-homebase` (ชื่อ "TK Homebase" ที่อยู่ "หาดใหญ่ สงขลา" เบอร์ว่าง features ว่าง vat true terms 0 · supplies/สียาแนวก๊อปจาก sample · listings live ทุกสินค้า Library ที่ live และ `usedOn` floor ราคา = `list_price_thb`)

- [ ] **Step 1: เขียนเทสต์ที่ล้ม** (`library.test.ts` อ่าน `data/reference_catalog.csv` จริง)
  - แถว sku `1264291` (COTTO มาดริด ขาว) → `materialType 'ceramic'` `look 'stone'` `finish 'matte'` `pcsPerBox 4` `m2PerBox 1.44` `listPriceThb 499` `status 'live'`
  - ทุกแถว `floor`+`wall` เข้า (45) แถวหมวดอื่นไม่เข้า · ไม่มีชิ้นไหน `materialType` นอก `ceramic`/`wall-ceramic`
  - แถวที่ไม่มีทั้งแผ่น/กล่องและ ตร.ม./กล่อง → `status 'draft'` และ `issues` มี `'bad-pack'`
  - แถวที่มีแค่ ตร.ม./กล่อง → `pcsPerBox` ถูกคิด และ `defaults` ไม่มี `'pcs'` แต่ `source` บอกว่าคิดเอง (`defaults` มี `'pcs-derived'`)
  - `libraryFromCsv` สองรอบได้ `code` ชุดเดียวกัน · ไม่มี `code` ซ้ำภายใต้แบรนด์เดียวกัน
  - `validate.test.ts` (แก้ของเดิม): ชนิดไม่รู้จัก → `'unknown-type'` · code ว่าง → `'no-code'` · ชื่อว่าง → `'no-name'`
  - `seed.test.ts`: หลัง seed `sample` มี listings = จำนวนสินค้า demo · `tk-homebase` มี listings = จำนวนสินค้า Library live ที่เป็นพื้น · แก้ราคา listing หนึ่งด้วย SQL แล้ว `seedIfEmpty` ซ้ำ → ราคายังเป็นค่าที่แก้ และจำนวนแถวทุกตารางเท่าเดิม
- [ ] **Step 2: รัน** `npx vitest run server/library.test.ts server/seed.test.ts src/catalog/validate.test.ts` → FAIL
- [ ] **Step 3: ทำตาม Interfaces**
- [ ] **Step 4: รัน** → PASS

---

### Task 6: `repo.ts` — สินค้า listing ชุดสูตร ร้าน แคตตาล็อก ประวัติการแก้

**Files:**
- Create: `server/repo.ts` · `server/repo.test.ts`
- Modify: `src/catalog/backoffice.ts`

**Interfaces:**
- Consumes: `validateProduct(p, { typeIds })` (Task 5)
- Produces (`src/catalog/backoffice.ts`):
  ```ts
  export type ListingStatus = 'live' | 'draft' | 'stopped';
  export interface ShopCard { id: string; name: string; logo?: string; address: string; lat?: number; lng?: number; features: string[]; types: MaterialTypeId[] }
  export interface ProductInput { code: string; name: string; brandName: string; materialType: MaterialTypeId; usedOn: UsedOn; look: Look; lengthMm: number; widthMm: number; thicknessMm: number; pcsPerBox: number; m2PerBox: number; priceThb: number; priceUnit: 'box' | 'm2'; rectified: boolean; finish: Finish; faces: number; jointMm: number; texture?: TextureRecipe }
  export interface ListingPatch { priceThb?: number; stock?: 'in' | 'order'; leadDays?: number; sparePercent?: number | null; status?: 'live' | 'stopped' }
  export interface ListingRow { listingId: string; product: Product; source: 'library' | 'own'; listPriceThb: number; stock: 'in' | 'order'; leadDays: number; sparePercent: number | null; status: ListingStatus; productStatus: 'live' | 'draft' | 'discontinued'; issues: string[]; faceFiles: (string | null)[]; updated: string }
  export interface LibraryRow { product: Product; listed: boolean }
  export interface ShopEdit { name: string; logo?: string; address: string; phone: string; line?: string; lat?: number; lng?: number; features: string[] }
  export interface FormulaPage { types: MaterialType[]; overrides: Record<MaterialTypeId, FormulaOverrides>; supplies: Supplies; terms: ShopTerms; vatIncluded: boolean }
  export type FormulaSave = Omit<FormulaPage, 'types'>;
  ```
- Produces (`server/repo.ts`):
  ```ts
  listShops(db): ShopCard[]                                   // status active · types = ชนิดของสินค้าที่ live ในร้าน
  catalogFor(db, shopId: string): Catalog | null              // listing live + สินค้า live + usedOn floor · ราคา/สถานะของ/วันสั่ง/เผื่อแตก (→ product.rules.sparePercent) จาก listing · faceImages/cardImage เป็น URL `/uploads/...` · brands ที่ใช้ · supplies · formulas = resolveFormula(ชนิด, overrides ของร้าน, ชื่อร้าน)
  listListings(db, shopId): ListingRow[]
  listLibrary(db, shopId, q: { brandId?: string; text?: string; type?: MaterialTypeId }): LibraryRow[]   // เฉพาะ live
  pullFromLibrary(db, who: Person, shopId, productIds: string[]): ListingRow[]   // ซ้ำ = ไม่เพิ่ม
  saveOwnProduct(db, who, shopId, input: ProductInput, listingId?: string): ListingRow   // ไม่มี listingId = สร้าง · มีปัญหา = product draft + listing draft · หายแล้ว = live
  patchListing(db, who, shopId, listingId, patch: ListingPatch): ListingRow   // ราคา ≤ 0 → draft
  getShop(db, shopId): ShopEdit;            saveShop(db, who, shopId, e: ShopEdit): void
  getFormulas(db, shopId): FormulaPage;     saveFormulas(db, who, shopId, s: FormulaSave): void
  setFace(db, productId, face: number, file: string | null, avgHex?: string): void   // face 1 + avgHex → texture `{kind:'cement', base: avgHex, spread: 0.04}` ถ้าสินค้ายังไม่มีภาพ
  setCard(db, productId, file: string): void
  productOwner(db, productId): string | null                  // 'library' | shop id
  ```
  ทุกฟังก์ชันที่แก้ข้อมูลเขียน `changes` หนึ่งแถวต่อฟิลด์ที่เปลี่ยน (คน ร้าน entity id ฟิลด์ ค่าเดิม ค่าใหม่) · แบรนด์หาจากชื่อไม่สนตัวพิมพ์ ไม่มีสร้างใหม่

- [ ] **Step 1: เขียนเทสต์ที่ล้ม** (`repo.test.ts` ใช้ `:memory:` + migrate + seedIfEmpty)
  - `catalogFor('tk-homebase')`: สินค้าทุกตัว `materialType 'ceramic'` `usedOn 'floor'` · `formulas.ceramic` มี · `shop.name 'TK Homebase'`
  - `patchListing(... { priceThb: 555 })` → `catalogFor` ราคาสินค้านั้น 555 · ตาราง `changes` มีแถว `field 'priceThb'` `before` ราคาเดิม `after '555'`
  - แก้ `m2_per_box` ของสินค้า Library ด้วย SQL → `catalogFor('tk-homebase')` เห็นค่าใหม่ ราคายังเป็นของ listing
  - `saveOwnProduct` ที่ ตร.ม./กล่อง ไม่ตรงขนาด → `status 'draft'` `issues` มี `'m2-per-box-mismatch'` ไม่อยู่ใน `catalogFor` · แก้ให้ตรง → `live` และอยู่ใน `catalogFor`
  - `pullFromLibrary` id เดียวกันสองครั้ง → listing เดียว
  - `patchListing(... { status: 'stopped' })` → ไม่อยู่ใน `catalogFor` · `listListings` ยังเห็น
  - `saveFormulas` `overrides.ceramic.labor.layPorcelain = 500` → `catalogFor(...).formulas.ceramic.labor.layPorcelain.thb === 500` และ `source` มีชื่อร้าน
  - สินค้า `usedOn 'wall'` ที่ live → ไม่อยู่ใน `catalogFor`
- [ ] **Step 2: รัน** `npx vitest run server/repo.test.ts` → FAIL
- [ ] **Step 3: ทำตาม Interfaces**
- [ ] **Step 4: รัน** `npm test` → PASS ทั้งชุด

---

### Task 7: เส้นทาง API ของหลังบ้านและลูกค้า + ไฟล์ภาพ

**Files:**
- Modify: `server/api.ts` · `server/api.test.ts`
- Create: `server/uploads.ts`

**Interfaces:**
- Consumes: ทุกฟังก์ชันใน `server/repo.ts` · `can` `actingShop` `personFrom`
- Produces (เส้นทาง · body/ผลเป็นชนิดจาก `src/catalog/backoffice.ts`): ทุกเส้น `/api/admin/*` หาร้านด้วย `actingShop(person, query.shop)` (null = 400) แล้วเช็ก `can` (ไม่ได้ = 403)
  | เส้นทาง | สิทธิ์ | ผล |
  |---|---|---|
  | `GET /api/shops` | ทุกคน | `ShopCard[]` |
  | `GET /api/shops/:id/catalog` | ทุกคน | `Catalog` (ไม่มี = 404) |
  | `GET /api/admin/shop` · `PUT` `ShopEdit` | read · edit | `ShopEdit` |
  | `PUT /api/admin/shop/logo` (image/jpeg) | edit | `{ url }` |
  | `GET /api/admin/products` | read | `ListingRow[]` |
  | `POST /api/admin/products` `{ input: ProductInput }` | products:edit | `ListingRow` |
  | `PUT /api/admin/products/:listingId` `{ input?: ProductInput; listing?: ListingPatch }` | products:edit · `input` ได้เฉพาะสินค้าที่ owner = ร้านนี้ (ไม่งั้น 403) | `ListingRow` |
  | `GET /api/admin/library?brand=&q=&type=` · `POST /api/admin/library/pull` `{ productIds }` | read · products:edit | `LibraryRow[]` · `ListingRow[]` |
  | `PUT /api/admin/faces/:productId/:face?avg=` (image/jpeg ≤ 8 MB) · `DELETE` | สินค้า owner = ร้านนี้ (products:edit) หรือ Library (เฉพาะ sp) | `{ url }` |
  | `PUT /api/admin/card/:productId` (image/jpeg) | เหมือน faces | `{ url }` |
  | `GET /api/admin/formulas` · `PUT` `FormulaSave` | read · formulas:edit | `FormulaPage` |
  | `GET /uploads/:file` | ทุกคน | ไฟล์ `image/jpeg` · ชื่อไฟล์มี `/` `..` หรือไม่มีไฟล์ = 404 |
- Produces (`server/uploads.ts`): `saveUpload(dir: string, prefix: string, bytes: Buffer): string` (ชื่อ `${prefix}-${random8}.jpg` คืนชื่อไฟล์) · `sendUpload(res, dir, name): boolean`

- [ ] **Step 1: เขียนเทสต์ที่ล้มใน `api.test.ts`** (เซิร์ฟเวอร์ทดสอบเดิม + โฟลเดอร์ uploads ชั่วคราวใน `os.tmpdir()`)
  - `GET /api/shops` มี `sample` และ `tk-homebase` · `GET /api/shops/tk-homebase/catalog` → `products.length > 0`
  - เป็น `tk-staff`: `PUT /api/admin/products/:id { listing: { priceThb: 600 } }` → 200 · `PUT /api/admin/formulas` → 403 · `PUT /api/admin/shop` → 403
  - เป็น `tk-owner` ส่ง `?shop=sample` → `GET /api/admin/products` ได้ของ TK (ไม่ใช่ sample)
  - เป็น `sp` `?shop=sample` → ได้ของ sample · ไม่ส่ง `shop` → 400
  - เป็น `tk-owner`: `PUT /api/admin/products/:libListing { input: {...} }` → 403 · `PUT /api/admin/faces/lib-1264291/1` → 403 · faces ของสินค้าที่ร้านสร้างเอง → 200 และไฟล์อยู่ในโฟลเดอร์ · `GET /uploads/<ชื่อนั้น>` → 200 `image/jpeg` · `GET /uploads/..%2Fbackoffice.db` → 404
  - body เกิน 8 MB → 413
- [ ] **Step 2: รัน** `npx vitest run server/api.test.ts` → FAIL
- [ ] **Step 3: ทำตามตาราง**
- [ ] **Step 4: รัน** `npx vitest run server` → PASS

---

### Task 8: แอปลูกค้าเลือกร้าน แล้วใช้สินค้าและค่าของร้าน

**Files:**
- Create: `src/catalog/load.ts` · `src/catalog/load.test.ts` · `src/ui/ShopPicker.tsx` · `src/ui/shopPick.ts` · `src/ui/shopPick.test.ts`
- Modify: `src/main.tsx` · `src/plan/storage.ts` (+test) · `src/App.tsx` (ป้ายร้านแถบบน · ส่ง keep ให้ loadPlan) · `src/ui/QuotePage.tsx` (หัวใบ) · `src/ui/ContactDealer.tsx` · `src/ui/ShopSheet.tsx` (`cardImage` · วันสั่ง) · `src/text.ts` (`T.picker` + `T.priceNote` ใหม่) · `src/styles.css` · สคริปต์ที่เปิดแอป (`grep -ln "goto(" scripts`) เติม `?shop=sample`
- Delete: `src/catalog/dealers.ts` (ไม่มีใครใช้แล้ว)

**Interfaces:**
- Consumes: `GET /api/shops` `GET /api/shops/:id/catalog` (Task 7) · `setCatalog` `demoCatalog` (Task 2)
- Produces (`src/catalog/load.ts`):
  ```ts
  export const SHOP_KEY = 'pisa-floor:shop';
  export async function loadShops(): Promise<ShopCard[] | null>;   // เครือข่ายล้ม/ไม่ใช่ JSON = null (build ที่ไม่มีเซิร์ฟเวอร์)
  export async function loadCatalog(id: string): Promise<Catalog>;
  export function startShop(search: string, stored: string | null, shops: ShopCard[] | null): { show: 'picker' } | { show: 'app'; shopId: string | null };
  ```
  `startShop`: shops null → app + `null` (ใช้ demoCatalog) · `?pick` → picker · `?shop=x` และ x อยู่ใน shops → app x · stored อยู่ใน shops → app stored · อื่น → picker
- Produces (`src/ui/shopPick.ts`): `distanceKm(a: {lat,lng}, b: {lat,lng}): number` (haversine) · `sortShops(shops: ShopCard[], here?: {lat: number; lng: number}): ShopCard[]` (มีตำแหน่ง: ใกล้ก่อน ร้านไม่มีพิกัดท้าย · ไม่มี: ชื่อเรียง `localeCompare(…, 'th')`)
- Produces (`src/plan/storage.ts`): `loadPlan(s, keep?: (productId: string) => boolean)` — ห้องที่ `finish.productId` ไม่ผ่าน keep → `finish: null` `noTile` ไม่เปลี่ยน · finish ของบันไดที่ไม่ผ่าน → ลบ
- Produces (`src/main.tsx`): `Root` — โหลดร้าน → `startShop(location.search, localStorage[SHOP_KEY], shops)` → picker หรือ `loadCatalog` → `setCatalog` → `<App key={shopId} />` · เลือกร้านใน picker = เก็บ `SHOP_KEY` แล้วโหลด · ระหว่างโหลดจอพื้นหลังเดียวกับแอป ไม่มีคำ
- Produces (UI):
  - `ShopPicker`: หัว `T.picker.title` · การ์ดร้าน (โลโก้ ชื่อ ระยะ "x.x กม." หรือที่อยู่ ชนิดวัสดุที่ขาย คุณสมบัติเป็นชิปเล็ก) แตะทั้งการ์ด = เลือก · ขอตำแหน่ง `getCurrentPosition` timeout 4 วิ ไม่ได้ = เรียงตามชื่อ ไม่มีข้อความเตือน · ไม่มีร้าน = `T.picker.none`
  - แถบบนของแอป: ชิปร้านเล็กซ้ายสุด (โลโก้หรืออักษรแรก + ชื่อ ตัดด้วย …) แตะไม่ได้ในชุดนี้ · ไม่ดันป้ายขั้นหรือ ⋯ ตกบรรทัดที่ 360
  - `QuotePage` หัวใบ = `Pisa · {ชื่อร้าน}` + โลโก้ ที่อยู่ เบอร์ LINE ของร้าน (แทนชื่อแบรนด์) · `T.priceNote` = `ราคาของร้าน ณ วันที่ออกใบ ค่าแรงเป็นราคาประมาณ`
  - `ContactDealer` → การ์ดร้านนี้ (ชื่อ ที่อยู่ เบอร์ LINE) + ฟอร์มยินยอมเดิม (ยังไม่ส่งไปไหน = ชุดสอง) · ไม่มีจังหวัด/อำเภอ/รายชื่อตัวแทนแล้ว
  - `ShopSheet`: ภาพการ์ด = `p.cardImage ?? shotUrl(p)` แล้วค่อยลายวาด · หน้ารายละเอียด `leadDays > 0` → `T.shop.orderIn(n)` "สั่งได้ใน n วัน"

- [ ] **Step 1: เขียนเทสต์ที่ล้ม**
  - `load.test.ts`: ตาราง `startShop` ทุกกรณีข้างบน · `loadShops` เมื่อ `fetch` reject → null · ตอบ HTML (content-type text/html) → null
  - `shopPick.test.ts`: กรุงเทพ→หาดใหญ่ ≈ 750 กม. (±30) · เรียงตามระยะ ร้านไม่มีพิกัดท้าย · ไม่มีตำแหน่ง เรียงชื่อไทย
  - `storage.test.ts`: แปลนสองห้อง ห้องหนึ่งใช้ `x-gone` → หลัง `loadPlan(s, id => id !== 'x-gone')` ห้องนั้น `finish === null` อีกห้องเหมือนเดิม · ไม่ส่ง keep = เหมือนเดิมทุกอย่าง
- [ ] **Step 2: รัน** `npx vitest run src/catalog/load.test.ts src/ui/shopPick.test.ts src/plan/storage.test.ts` → FAIL
- [ ] **Step 3: ทำตาม Interfaces**
- [ ] **Step 4: รัน** `npm test` → PASS
- [ ] **Step 5: ตรวจในเบราว์เซอร์** (`npm run dev` ล้าง localStorage ก่อน) ที่ 360 / 390 / 1280: หน้าเลือกร้านขึ้น → เลือก TK Homebase → วาดแปลน → ขั้นกระเบื้องเห็นลาย COTTO/TARA ฯลฯ (ลายวาด) → ปู → สรุปราคา/ใบเสนอราคาหัวร้าน · reload เข้าร้านเดิมตรง · เปิด `?pick` เลือกร้านตัวอย่าง → ห้องที่ปูลาย TK กลับเป็นยังไม่เลือก ไม่มีห้องไหนกลายเป็นลายอื่น · `npx vite build` แล้วเปิด dist ด้วย `npx vite preview` (ไม่มีเซิร์ฟเวอร์) → เข้าแอปตรงด้วยร้านตัวอย่าง ไม่มีหน้าเลือกร้าน
- [ ] **Step 6: รัน** `npm run tap-audit` และ `npm run tap-gestures` → ไม่มี error ใหม่ (สคริปต์เปิด `?shop=sample`)

---

### Task 9: ภาพถ่ายหน้าลายบนพื้น 3D และการ์ด

**Files:**
- Modify: `src/render/textures.ts` (+ `src/render/photoFace.test.ts`) · `src/render/face.worker.ts` · `src/render/faces.ts` · `src/ui/swatch.worker.ts` · `src/ui/swatch.ts` · `src/ui/swatchDraw.ts`

**Interfaces:**
- Consumes: `Product.faceImages` (Task 2) · URL `/uploads/...` (Task 7)
- Produces (`src/render/textures.ts`): `photoFacePixels(rgba: Uint8ClampedArray, w: number, h: number, finish: Finish): FacePixels` (สีผ่านตรง · normal จากความสว่างเป็นความสูง ผ่าน `normalMap` เดิม แรง `NORMAL_STRENGTH[finish] * PHOTO_RELIEF` `PHOTO_RELIEF = 0.5`) · `averageHex(rgba: Uint8ClampedArray): string`
- Produces (worker): `face.worker` ถ้า `product.faceImages?.[face]` → `fetch` → `createImageBitmap` → วาดลง `OffscreenCanvas` ด้านยาว ≤ 1024 → `photoFacePixels` · โหลดไม่ได้ → ใช้ลายวาดเดิม · จำนวนหน้ายังเป็น `p.faces` (scene ไม่แก้) หน้าที่ `face` ใช้ภาพ `faceImages[face % faceImages.length]`
- Produces (swatch): ภาพแรกของ `faceImages` ตัดเต็มกรอบการ์ด · ไม่มี = `drawSwatch` เดิม

- [ ] **Step 1: เขียนเทสต์ที่ล้ม** (`photoFace.test.ts`): ภาพเทาเรียบ 8×8 → normal ทุกพิกเซล (128, 128, 255) ±1 · color เท่าภาพเข้า · ภาพครึ่งดำครึ่งขาว → normal ตรงรอยต่อเอียง (R ≠ 128) · `averageHex` ภาพแดงล้วน → `'#ff0000'`
- [ ] **Step 2: รัน** `npx vitest run src/render/photoFace.test.ts` → FAIL
- [ ] **Step 3: ทำตาม Interfaces**
- [ ] **Step 4: รัน** → PASS · `npm test` ผ่าน
- [ ] **Step 5: ตรวจในเบราว์เซอร์**: ใส่ภาพหน้าลายให้สินค้าหนึ่งด้วย `curl -X PUT --data-binary @รูป.jpg` (เป็น sp) → ปูบนพื้น เห็นภาพถ่ายทีละแผ่น หน้าต่างกันสลับ · การ์ดในร้านเป็นภาพถ่าย

---

### Task 10: โครงหลังบ้าน — ตัวสลับคน เมนูตามสิทธิ์ ข้อมูลร้าน

**Files:**
- Create: `admin.html` · `src/admin/main.tsx` · `src/admin/AdminApp.tsx` · `src/admin/api.ts` · `src/admin/nav.ts` · `src/admin/nav.test.ts` · `src/admin/admin.css` · `src/admin/ShopInfoPage.tsx`
- Modify: `src/text.ts` (`T.admin`) · `src/styleTokens.test.ts` (ตรวจ `src/admin/admin.css` ด้วย) · `src/styles.css` (token ใหม่ถ้าจำเป็น ใน `:root` เท่านั้น)

**Interfaces:**
- Consumes: เส้นทาง API ทั้งหมดของ Task 7 · `Person` `ShopEdit`
- Produces (`src/admin/nav.ts`): `type Page = 'products' | 'library' | 'import' | 'formulas' | 'shop'` · `menuFor(p: Person): Page[]` (staff ไม่มี `formulas` · ลำดับ products library import formulas shop) · `parseHash(hash: string): { page: Page; id?: string }` (ไม่รู้จัก = products) · `hashOf(r): string`
- Produces (`src/admin/api.ts`): ฟังก์ชันละเส้นทาง ชื่อตามงาน (`people()` `me()` `actAs(id)` `shops()` `shop()` `saveShop(e)` `uploadLogo(blob)` `listings()` `createProduct(input)` `updateListing(id, body)` `library(q)` `pull(ids)` `putFace(productId, face, blob, avgHex)` `deleteFace(productId, face)` `putCard(productId, blob)` `formulas()` `saveFormulas(s)`) · ทุกตัวต่อ `?shop=` เมื่อคนปัจจุบันเป็น sp (`setActingShop(id)`) · ตอบไม่ 2xx → throw `ApiError { status, message }`
- Produces (หน้าจอ):
  - แถบบน: "Pisa · หลังบ้านพื้นและผนัง" · ป้าย `T.admin.simulated` "จำลองการเข้าระบบ Pisa" · ตัวเลือก "เข้าใช้เป็น" (รายชื่อจาก `/api/people` เปลี่ยนแล้วโหลดใหม่ทั้งหน้า) · ถ้าเป็น sp: ตัวเลือก "ทำแทนร้าน" (รายชื่อร้าน) จำไว้ใน `localStorage`
  - เมนูซ้าย (จอ ≥ 900) / แท็บเลื่อนข้างบน (จอแคบ) ตาม `menuFor` · หน้าอยู่ใน hash
  - `ShopInfoPage`: ฟอร์ม `ShopEdit` (ชื่อ โลโก้อัปได้ ที่อยู่ เบอร์ LINE ละติจูด/ลองจิจูด คุณสมบัติร้านเป็นรายการเพิ่ม/ลบ) · staff เห็นแบบอ่านอย่างเดียว · บันทึกแล้วขึ้น `T.admin.saved`
  - 403 จากเซิร์ฟเวอร์ → ข้อความ `T.admin.noRight` ไม่ใช่หน้าพัง

- [ ] **Step 1: เขียนเทสต์ที่ล้ม** — `nav.test.ts`: staff ไม่มี `'formulas'` · owner/sp มีครบ 5 · `parseHash('#/products/abc')` → `{ page: 'products', id: 'abc' }` · `parseHash('#/zzz')` → `{ page: 'products' }` · `styleTokens.test.ts` ใส่ hex เปล่าใน admin.css ชั่วคราวแล้วล้ม (เอาออกหลังเห็น)
- [ ] **Step 2: รัน** `npx vitest run src/admin src/styleTokens.test.ts` → FAIL
- [ ] **Step 3: ทำตาม Interfaces** (`admin.html` ไม่ใส่ใน `build.rollupOptions.input`)
- [ ] **Step 4: รัน** → PASS
- [ ] **Step 5: ตรวจในเบราว์เซอร์** `http://127.0.0.1:5190/admin` ที่ 1280 และ 390: สลับเป็น 4 คน เมนูเปลี่ยนตาม · เจ้าของ TK แก้ชื่อร้าน/อัปโลโก้ → แอปลูกค้าหน้าเลือกร้านเห็นของใหม่ · พนักงาน TK เข้า `#/formulas` ตรง ๆ → เห็นข้อความไม่มีสิทธิ์ · `npx vite build` แล้ว `ls dist` ไม่มี admin.html

---

### Task 11: หน้าสินค้า — รายการ Library ลงเอง แก้ราคา/สถานะ

**Files:**
- Create: `src/admin/ProductsPage.tsx` · `src/admin/LibraryPage.tsx` · `src/admin/ProductForm.tsx` · `src/admin/productForm.ts` · `src/admin/productForm.test.ts`
- Modify: `src/admin/AdminApp.tsx` · `src/admin/admin.css` · `src/text.ts`

**Interfaces:**
- Consumes: `listings()` `createProduct` `updateListing` `library` `pull` (Task 10) · `validateProduct` (Task 6) · `MATERIAL_TYPES`
- Produces (`src/admin/productForm.ts`): `emptyInput(type: MaterialTypeId): ProductInput` · `fieldIssues(input: ProductInput): Partial<Record<keyof ProductInput, ProductIssue>>` (แปลง issue ของ `validateProduct` เป็นช่อง: `bad-size`→`lengthMm` · `m2-per-box-mismatch`→`m2PerBox` · `bad-price`→`priceThb` …) · `suggestM2(input): number | null` (แผ่น × ขนาด ปัด 2 ตำแหน่ง) · `toInput(p: Product, brandName: string): ProductInput`
- Produces (หน้าจอ):
  - `ProductsPage` (`#/products`): ตาราง (ภาพการ์ด/สี · ชื่อ · แบรนด์ · ขนาด · ราคา/กล่อง แก้ในช่อง · สถานะของ · สถานะ · ป้ายที่มา Library/ของร้าน · ป้าย draft พร้อมปัญหา) · ค้นหาชื่อ/รหัส · กรองชนิด/สถานะ · ปุ่ม "เพิ่มจาก Library" "ลงสินค้าเอง" "นำเข้า Excel" · แตะแถว = `#/products/:listingId`
  - หน้าสินค้า (`#/products/:id`): Library → ข้อมูลเทคนิคอ่านอย่างเดียว + ช่องของร้าน (ราคา สถานะของ วันสั่ง % เผื่อแตก ขายอยู่/เลิกขาย) · ของร้าน → `ProductForm` ทุกช่อง (ช่องที่ชนิดไม่ใช้ไม่ขึ้น) ปัญหาขึ้นใต้ช่องทันที · ช่อง ตร.ม./กล่อง มีปุ่มใช้ค่าที่คิดได้ (`suggestM2`) · บันทึกได้แม้มีปัญหา (เป็นร่าง ข้อความบอกว่ายังไม่ขึ้นแอป) · ส่วนภาพหน้าลาย = Task 12
  - `LibraryPage` (`#/library`): เลือกแบรนด์ (รายการแบรนด์ที่มีสินค้า live) ค้นหา · การ์ดลาย ติ๊กหลายอัน → "เพิ่มเข้าร้าน (n)" · อันที่ร้านมีแล้วติ๊กไม่ได้ ขึ้น "มีในร้านแล้ว"
  - ตอนลงเอง ถ้าแบรนด์+รหัสตรงของใน Library (ค้นจาก `library({ text: code })`) → แถบเสนอ "ใช้ข้อมูลจาก Library" กดแล้ว `pull` แทน

- [ ] **Step 1: เขียนเทสต์ที่ล้ม** — `productForm.test.ts`: 60×60 แผ่น 4 → `suggestM2` 1.44 · input ที่ ตร.ม./กล่อง 1.5 → `fieldIssues` `{ m2PerBox: 'm2-per-box-mismatch' }` · ความกว้าง > ยาว → `{ widthMm: 'width-over-length' }` · `emptyInput('ceramic')` แล้ว `fieldIssues` มี `code` `name` `priceThb`
- [ ] **Step 2: รัน** `npx vitest run src/admin/productForm.test.ts` → FAIL
- [ ] **Step 3: ทำตาม Interfaces**
- [ ] **Step 4: รัน** → PASS
- [ ] **Step 5: ตรวจในเบราว์เซอร์** เป็นเจ้าของ TK ที่ 1280 และ 390: ดึง 3 ลายจาก Library → แก้ราคาหนึ่งลาย → เปิดแอปลูกค้าร้าน TK เห็นราคาใหม่ · ลงสินค้าเองผิด ตร.ม./กล่อง → เป็นร่าง ไม่ขึ้นแอป · แก้ถูก → ขึ้นแอป · เลิกขาย → หายจากแอป · เป็นพนักงาน TK ทำได้เหมือนกัน

---

### Task 12: ภาพหน้าลาย — อัป ตัดกรอบ ย่อ ภาพการ์ดจากฉาก 3D

**Files:**
- Create: `src/admin/crop.ts` · `src/admin/crop.test.ts` · `src/admin/FacePhotos.tsx` · `src/admin/cardShot.ts`
- Modify: หน้าสินค้าใน `src/admin/ProductsPage.tsx` · `src/admin/admin.css` · `src/text.ts`

**Interfaces:**
- Consumes: `putFace` `deleteFace` `putCard` (Task 10) · `averageHex` (Task 9) · `FloorScene` (`constructor(host)` `closeUps` `dispose`) · `shopSample` `SHOP_ASPECT` (Task 2) · `effectiveRules` + `FormulaPage` ของร้าน (`formulas()`)
- Produces (`src/admin/crop.ts`):
  ```ts
  export interface Rect { x: number; y: number; w: number; h: number }
  export function fitCrop(imgW: number, imgH: number, tile: TileSize): Rect;   // กรอบใหญ่สุดสัดส่วน ยาว:กว้าง ของแผ่น (แผ่นแนวนอน) กลางภาพ
  export function clampCrop(r: Rect, imgW: number, imgH: number): Rect;       // ไม่ล้นภาพ คงสัดส่วน
  export function outputSize(r: Rect, maxPx = 2048): { w: number; h: number };
  export async function cropToJpeg(src: ImageBitmap, r: Rect, maxPx?: number): Promise<Blob>;   // DOM · JPEG 0.9
  ```
- Produces (`src/admin/cardShot.ts`): `renderCard(p: Product, rules: EffectiveRules, grout: GroutColor[]): Promise<Blob>` — host ซ่อน 640×800 · `new FloorScene(host)` · รอทุกหน้าลายโหลด (`requestFacePixels` ครบ) แล้ว 2 เฟรม · `closeUps([shopSample(p, rules, grout)], 600, SHOP_ASPECT)` → Blob · `dispose()` และเอา host ออกเสมอ (แม้ error)
- Produces (หน้าจอ `FacePhotos`): ช่องหน้าลาย 1..`faces` (เพิ่ม/ลดจำนวนหน้าได้เฉพาะสินค้าของร้าน) · เลือกไฟล์ → `createImageBitmap` (ล้ม = `T.admin.photoUnreadable`) → กรอบตัด `fitCrop` ลากย้ายได้ + แถบขนาด → "ใช้ภาพนี้" → `cropToJpeg` → `putFace(…, averageHex(…))` · ลบภาพได้ · หลังภาพเปลี่ยน สร้างภาพการ์ดใหม่ด้วย `renderCard` → `putCard` และแสดงเป็น "ตัวอย่างบนพื้น" (ภาพเดียวกับการ์ดในแอป) · ระหว่างสร้างมีไอคอนหมุน ไม่มีคำใหม่ · Library: เฉพาะ sp แก้ได้

- [ ] **Step 1: เขียนเทสต์ที่ล้ม** — `crop.test.ts`: ภาพ 4032×3024 แผ่น 600×600 → `fitCrop` = `{ x: 504, y: 0, w: 3024, h: 3024 }` · แผ่น 1200×200 → `w/h === 6` · `clampCrop({ x: -50, … })` → x 0 สัดส่วนเดิม · `outputSize({ w: 3024, h: 3024 })` → 2048×2048 · `outputSize({ w: 900, h: 600 })` → 900×600 (ไม่ขยาย)
- [ ] **Step 2: รัน** `npx vitest run src/admin/crop.test.ts` → FAIL
- [ ] **Step 3: ทำตาม Interfaces**
- [ ] **Step 4: รัน** → PASS
- [ ] **Step 5: ตรวจในเบราว์เซอร์**: อัปภาพมือถือจริง 2 หน้าให้สินค้าของร้าน → ตัดกรอบ → ภาพการ์ดขึ้นใน ~3 วิ · ไฟล์ใน `data/uploads` ด้านยาว ≤ 2048 · แอปลูกค้าเห็นการ์ดใหม่และพื้นเป็นภาพถ่าย · ไฟล์ .heic บน Chrome → ข้อความ ไม่ค้าง

---

### Task 13: ราคาและสูตรของร้าน + ของคู่

**Files:**
- Create: `src/admin/FormulasPage.tsx` · `src/admin/formulaForm.ts` · `src/admin/formulaForm.test.ts`
- Modify: `src/admin/AdminApp.tsx` · `src/admin/admin.css` · `src/text.ts`

**Interfaces:**
- Consumes: `formulas()` `saveFormulas()` (Task 10) · `FormulaPage` `FormulaSave` · `T.labor` (ชื่อบรรทัด)
- Produces (`src/admin/formulaForm.ts`): `interface RateRow { key: LaborKey; label: string; unit: 'm2' | 'm' | 'percent'; base: LaborRate; value?: number }` · `rowsFor(t: MaterialType, o?: FormulaOverrides): RateRow[]` (ชื่อซ้ำ เช่น `lay*` สี่ตัว แสดงขนาดแผ่นต่อท้าย) · `setRate(o: FormulaOverrides | undefined, key: LaborKey, v: number | undefined, today: string): FormulaOverrides` (undefined = กลับค่ากลาง · ใส่ `seen` = today) · `setSpare(o, v | undefined): FormulaOverrides`
- Produces (หน้าจอ `#/formulas`, owner/sp):
  - ต่อชนิดวัสดุที่ร้านมีสินค้า: ตารางค่าแรง (ชื่อ · ค่ากลาง + แหล่ง + วันที่ เล็ก ๆ · ช่องค่าของร้าน ว่าง = ใช้ค่ากลาง · ปุ่มกลับค่ากลาง) · % เผื่อแตก
  - เงื่อนไขทั้งใบ: ค่าแรงขั้นต่ำต่องาน · ค่าส่งต่อเที่ยว · ส่งฟรีเมื่อยอดถึง · ราคาสินค้ารวม VAT (สวิตช์)
  - ของคู่: กาว (ชื่อ กก./ถุง ราคา) · ยาแนว (ชื่อ ราคา/กก.) · บัว / ตัวจบ (ชื่อ ยาว มม. ราคา) · สียาแนว (ชื่อ + สี เพิ่ม/ลบ/เรียง)
  - บันทึกครั้งเดียวทั้งหน้า · มีการแก้ค้าง → ปุ่มบันทึกเด่น ออกจากหน้าแล้วเตือน 1 ครั้ง

- [ ] **Step 1: เขียนเทสต์ที่ล้ม** — `formulaForm.test.ts`: `rowsFor(ceramic)` มีทุกคีย์ของ `LABOR_RATES` · `setRate(undefined, 'layPorcelain', 500, '2026-12-14')` → `{ labor: { layPorcelain: 500 }, seen: '2026-12-14' }` · `setRate(ข้างบน, 'layPorcelain', undefined, …)` → ไม่มี `layPorcelain` · `setSpare(o, 8).sparePercent === 8`
- [ ] **Step 2: รัน** `npx vitest run src/admin/formulaForm.test.ts` → FAIL
- [ ] **Step 3: ทำตาม Interfaces**
- [ ] **Step 4: รัน** → PASS
- [ ] **Step 5: ตรวจในเบราว์เซอร์**: เจ้าของ TK ตั้งค่าปูพอร์ซเลน 500 · ค่าแรงขั้นต่ำ 5,000 · ค่าส่ง 300 ฟรีเมื่อ 20,000 · กาว 300 → แอปลูกค้าร้าน TK สรุปราคา: บรรทัดค่าปูเป็น 500 แหล่ง "ราคาที่ร้าน TK Homebase ตั้ง" · ห้องเล็กมีบรรทัดปรับค่าแรงขั้นต่ำ · มีค่าส่ง · กาวเป็นราคาใหม่ · ใบเสนอราคาแสดงตรงกัน

---

### Task 14: นำเข้า Excel + รูปทั้งโฟลเดอร์

**Files:**
- Create: `src/admin/sheet.ts` · `src/admin/sheet.test.ts` · `src/catalog/importMap.ts` · `src/catalog/importMap.test.ts` · `src/admin/images.ts` · `src/admin/images.test.ts` · `server/importRows.ts` · `server/importRows.test.ts` · `src/admin/ImportPage.tsx`
- Modify: `server/api.ts` (+test) · `src/admin/api.ts` (`previewImport(rows)` `commitImport(rows, useLibrary)`) · `src/admin/AdminApp.tsx` · `src/text.ts` · `package.json`

**Interfaces:**
- Produces (`src/admin/sheet.ts`): `decodeText(bytes: ArrayBuffer): string` (ตัด BOM · UTF-8 แบบ fatal ไม่ผ่าน → `windows-874`) · `parseCsv(text: string): string[][]` (เครื่องหมายคำพูด จุลภาคในคำพูด `""` CRLF/LF) · `readSheet(file: File): Promise<string[][]>` (.xlsx → `read-excel-file` โหลดตอนเรียก · .csv → decode + parse · อื่น → throw) · `toRecords(table: string[][]): { header: string[]; rows: Record<string, string>[] }` (แถวแรกที่ไม่ว่าง = หัว · ข้ามแถวว่าง) · `templateCsv(): string` (BOM + หัวภาษาไทย + แถวตัวอย่างพื้น 1 ผนัง 1)
- Produces (`src/catalog/importMap.ts`, ใช้ทั้งสองฝั่ง): `COLUMNS: Record<keyof ProductInput, string[]>` (ชื่อหัวที่รับ: ไทยจาก `T.admin.columns` + อังกฤษของเทมเพลต + ชื่อใน `reference_catalog.csv` เช่น `sku` `size_w_mm` `series_model` `variation_faces` `rectified_edge` `recommended_joint_mm`) · `num(s: string | undefined): number | undefined` · `mapRow(rec: Record<string, string>, types: MaterialType[]): { input?: ProductInput; issues: string[] }` (ชนิด/ผิว/ใช้กับ/หน่วยราคา/ตัดขอบ/ลาย รับทั้งคำไทยในแอปและคีย์อังกฤษ · ช่องจำเป็นว่างหรือค่าอ่านไม่ได้ → issue `missing:<field>` `bad:<field>`)
- Produces (`src/admin/images.ts`): `matchImages(names: string[], codes: string[]): { matched: { name: string; code: string; face: number }[]; unmatched: string[] }` (`<รหัส>-<n>` `<รหัส>_<n>` หรือ `<รหัส>` = หน้า 1 · .jpg .jpeg .png .webp ไม่สนตัวพิมพ์ · รหัสเทียบไม่สนตัวพิมพ์/ช่องว่าง · ไฟล์ขึ้นต้น `.` ข้าม · หน้าเดียวกันซ้ำ = ทั้งคู่ unmatched)
- Produces (`server/importRows.ts`):
  ```ts
  export interface ImportPreview {
    add: { row: number; code: string; name: string }[];
    update: { row: number; code: string; listingId: string; changes: { field: string; from: string; to: string }[] }[];
    library: { row: number; code: string; productId: string }[];     // ตรงแบรนด์+รหัสใน Library และร้านยังไม่มี
    errors: { row: number; issues: string[] }[];
    unchanged: number;
  }
  previewImport(db, shopId, rows: Record<string, string>[]): ImportPreview;
  commitImport(db, who: Person, shopId, rows: Record<string, string>[], useLibrary: string[] /* productId */): { added: number; updated: number; pulled: number };
  ```
  แถว = ตัวเลขแถวใน Excel (หัว = 1) · รหัสซ้ำในไฟล์ → แถวหลัง error `duplicate-code` · ตรงสินค้าของร้าน (รหัส ไม่สนตัวพิมพ์) = update · ตรง Library = เสนอใน `library` (ถ้าไม่เลือก = add เป็นของร้าน) · commit ทำในธุรกรรมเดียว ทำเฉพาะแถวที่ไม่มี error · update ผ่าน `saveOwnProduct` (ราคาด้วย) · Library ผ่าน `pullFromLibrary` + `patchListing` ราคา
- Produces (เส้นทาง): `POST /api/admin/import/preview { rows }` → `ImportPreview` · `POST /api/admin/import/commit { rows, useLibrary }` → ผล (สิทธิ์ products:edit)
- Produces (หน้าจอ `#/import`): 1 ดาวน์โหลดเทมเพลต (`templateCsv` → `สินค้า-เทมเพลต.csv`) · 2 เลือกไฟล์ → `readSheet` → `toRecords` → preview · 3 ตารางสรุป เพิ่ม n · แก้ n (กางดูค่าเดิม→ใหม่) · ตรง Library n (ติ๊กไว้ตั้งต้น) · ผิด n (แถว + เหตุผลเป็นคำไทย) · ไม่เปลี่ยน n → ปุ่มยืนยัน · 4 หลังยืนยัน: เลือกโฟลเดอร์รูป (`webkitdirectory`) → `matchImages` กับรหัสของร้าน → รายการที่จับคู่ได้/ไม่ได้ → "อัปรูป" (ทีละรูป `fitCrop` อัตโนมัติ → `cropToJpeg` → `putFace`) → สร้างภาพการ์ดของสินค้าที่ได้รูป (`renderCard` ทีละตัว) มีแถบความคืบหน้า
- `package.json`: dependency `read-excel-file`

- [ ] **Step 1: ติดตั้ง** `npm i read-excel-file` แล้วอ่าน README ของรุ่นที่ได้ว่าใช้ในเบราว์เซอร์ import จากไหน
- [ ] **Step 2: เขียนเทสต์ที่ล้ม**
  - `sheet.test.ts`: ไบต์ windows-874 ของ "กระเบื้อง" (`new Uint8Array([0xA1,0xC3,0xD0,0xE0,0xBA,0xE9,0xCD,0xA7])`) → `decodeText` = "กระเบื้อง" · UTF-8 มี BOM → ไม่มี BOM ในผล · `parseCsv('a,"b,c",""""\r\n1,2,3')` → `[['a','b,c','"'],['1','2','3']]` · `toRecords` ข้ามแถวว่างก่อนหัว · `templateCsv()` อ่านกลับด้วย `parseCsv`+`toRecords`+`mapRow` ได้ 2 แถวไม่มี issue
  - `importMap.test.ts`: `num('1,290')` 1290 · `num('฿499')` 499 · `num('1.44 ตร.ม.')` 1.44 · `num('')` undefined · `num('abc')` undefined · หัวไทย + ค่า "เซรามิก/พอร์ซเลน" "ผิวด้าน" "ใช่" "กล่อง" → `input.materialType 'ceramic'` `finish 'matte'` `rectified true` `priceUnit 'box'` · หัวแบบ reference_catalog (`sku` `size_w_mm`…) อ่านได้ · ราคาเป็น "abc" → issue `bad:priceThb`
  - `images.test.ts`: `['KT6012-1.jpg','kt6012-2.JPEG','AB 1.png','.DS_Store','zz-1.jpg']` กับรหัส `['KT6012','ab 1']` → matched KT6012 หน้า 1, 2 และ `ab 1` หน้า 1 · unmatched `['zz-1.jpg']` · `['KT6012.png','KT6012-1.jpg']` → ทั้งสองไฟล์ unmatched (หน้า 1 ซ้ำ)
  - `importRows.test.ts` (ฐานข้อมูล seed): ไฟล์ 4 แถว = สินค้าใหม่ 1 · แก้ราคาของที่ร้านลงเอง 1 · รหัส Library ที่ร้านยังไม่มี 1 · ผิด 1 → preview นับ add 1 update 1 (changes มี `priceThb` จาก→ไป) library 1 errors 1 · รหัสซ้ำในไฟล์ → `duplicate-code` แถวหลัง · `commitImport` แล้ว `listListings` เพิ่มถูกจำนวน · สินค้าของร้านที่ไม่อยู่ในไฟล์ไม่เปลี่ยน · `api.test.ts` เป็น `tk-staff` preview ได้ 200
- [ ] **Step 3: รัน** `npx vitest run src/admin src/catalog/importMap.test.ts server/importRows.test.ts` → FAIL
- [ ] **Step 4: ทำตาม Interfaces**
- [ ] **Step 5: รัน** `npm test` → PASS
- [ ] **Step 6: ตรวจในเบราว์เซอร์**: ดาวน์โหลดเทมเพลต เปิดใน Numbers/Excel เติม 5 แถว บันทึกเป็น .xlsx และ .csv → นำเข้าทั้งสองแบบได้ preview เท่ากัน · ยืนยัน → สินค้าขึ้นหน้าสินค้า · โฟลเดอร์รูป 5 ไฟล์ (มีไฟล์ไม่ตรง 1) → อัป 4 การ์ดสร้างครบ · แอปลูกค้าเห็นสินค้าใหม่บนพื้น

---

### Task 15: ตรวจทั้งเรื่องเหมือนเดโมจริง

**Files:**
- Modify: ตามที่เจอ

- [ ] **Step 1: เตรียมฐานข้อมูลทดสอบแยก** — `BACKOFFICE_DB=/tmp/pisa-demo.db BACKOFFICE_UPLOADS=/tmp/pisa-demo-uploads npm run dev` (ไม่แตะ `data/backoffice.db` ที่อาจมีของจริงแล้ว)
- [ ] **Step 2: เดินเรื่องครบ** แล้วจดสิ่งที่ผิดทุกข้อ:
  - พนักงาน SP ทำแทนร้าน TK: ดึง 10 ลายจาก Library · นำเข้า Excel 5 แถว + รูป · ตั้งค่าแรง/ของคู่/ค่าส่ง
  - เจ้าของ TK: แก้ราคา เลิกขาย 1 ลาย อัปโลโก้ · พนักงาน TK: ลงสินค้าเอง 1 ตัวพร้อมภาพ เข้าหน้าราคาและสูตรไม่ได้
  - ลูกค้า (มือถือ 360/390 และคอม 1280): เลือกร้าน TK → วาด 3 ห้อง → ปูสินค้าที่ดึง/นำเข้า/ลงเอง → แพทเทิร์น → สรุปราคา (ราคาและค่าแรงของร้าน ค่าขั้นต่ำ ค่าส่ง) → ใบเสนอราคาหัวร้าน → บันทึก PDF
  - มือถือจริงในวง Wi-Fi เดียวกันเปิด `http://<ip ของ Mac>:5190` ได้
- [ ] **Step 3: แก้ที่จด** แล้วเดินซ้ำเฉพาะส่วนนั้น
- [ ] **Step 4: รันชุดตรวจ** — `npm test` (รวม planFuzz/roomFuzz) → ผ่าน · `npm run build` → ผ่าน · `npm run tap-audit` → ไม่มี error ใหม่ · `npm run tap-gestures` → exit 0
- [ ] **Step 5: เช็ก build สำหรับ Vercel** — `npx vite build --base ./ --outDir /tmp/pisa-vercel --emptyOutDir` แล้ว `grep -rl -i "cotto\|tara\|duragres" /tmp/pisa-vercel` → ไม่เจออะไร · ไม่มี `admin.html`
- [ ] **Step 6: รีวิว UX/UI โดย agent ที่ไม่เข้าข้างคนทำ** (ไท้สั่ง 2026-12-14) — agent ใหม่ไม่รู้ว่าผมทำอะไร ได้แค่ spec + วิธีเปิดหน้า ตรวจหลังบ้านและหน้าลูกค้าที่แก้ (หน้าเลือกร้าน แถบบน ใบเสนอราคา) ที่ 1280 / 390 / 360: (1) สวย เป็นสัดเป็นส่วน สมดุล (2) ใช้งานได้ครบทุกทาง (3) มี motion (4) เส้นทางการใช้งานเป็นไปตามกฎการออกแบบ UX (5) ผู้ใช้เจอปัญหาแล้วหน้าจออธิบายได้ว่าเกิดอะไร ต้องทำอย่างไร · แก้ข้อที่สำคัญ แล้วรายงานข้อที่ไม่แก้พร้อมเหตุผล
- [ ] **Step 7: อัปเดต `CLAUDE.md`** — ข้อตัดสินใหม่ (หมวด "ตัดสินแล้ว" บรรทัดเดียว) + โครง (`server/` `src/admin/` `src/catalog/active.ts`) + วิธีรัน (`/admin` · `BACKOFFICE_DB`)
