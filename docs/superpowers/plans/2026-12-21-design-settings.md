# หน้าตั้งค่าหน้าออกแบบ (หลังบ้าน SP) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** พนักงาน SP แก้ค่ากลางที่ใช้คิดใบเสนอราคาของทุกร้าน (7 ชนิดวัสดุ + ยืนราคากี่วัน) ได้เองในหลังบ้าน เห็นผลในใบตัวอย่าง มีประวัติ ย้อนได้

**Architecture:** ค่าที่ฝังในโค้ด (ตารางกาว ตัวคูณยาแนว เกณฑ์แผ่นเล็ก/ใหญ่ กันซึมขึ้นผนัง รอบทา เกณฑ์ม้วน) กลายเป็นพารามิเตอร์ของตัวคำนวณที่มีค่าตั้งต้น = ค่าวันนี้ แล้วย้ายเข้า `FormulaSet` ที่เก็บใน `material_types.formula` อยู่แล้ว · ค่าทั้งระบบเก็บตารางใหม่ `platform_settings` · เส้นทาง `/api/sp/settings` (ไม่ผูกร้าน) เฉพาะ SP · หน้า `SettingsPage` ใช้ชิ้นเดิมของหน้าราคาและสูตร (`Rate` `LayGrid` `SampleQuote` `ValueEdit`)

**Tech Stack:** TypeScript · React · Vite dev-server plugin · `node:sqlite` · vitest

**Spec:** `docs/superpowers/specs/2026-12-14-design-settings-design.md` (อัปเดต 2026-12-21)

## Global Constraints

- ค่าที่มากับระบบ = ค่าที่โค้ดใช้วันนี้ทุกตัว · `src/engine/golden.test.ts` และ `src/plan/wallQuote.test.ts` ผ่านโดยไม่แก้ snapshot/ค่าใด
- `engine/` ไม่อ่านฐานข้อมูล ไม่ import จาก `catalog/` (รับค่าเป็นพารามิเตอร์)
- โครงฐานข้อมูลเปลี่ยนด้วย migration ข้อใหม่ต่อท้าย `server/schema.ts` เท่านั้น ห้ามแก้ข้อที่รันแล้ว · รันซ้ำไม่เปลี่ยน · ไม่ทับค่าที่มีอยู่
- อ่าน/เขียนข้อมูลผ่าน `server/repo.ts` · สิทธิ์ตรวจที่เซิร์ฟเวอร์ (`server/access.ts`) ไม่ใช่แค่ซ่อนปุ่ม · ค่านอกช่วงเซิร์ฟเวอร์ปฏิเสธ (400)
- คำไทยบนจอทุกคำอยู่ใน `src/text.ts` (`T.admin.settings`) ติดหมายเหตุ "ยังไม่ผ่าน Gemini"
- `admin.css` token ล้วน (`src/styleTokens.test.ts`) · z-index ใช้ `--z-*`
- เผื่อแตก: ค่ากลางใหม่มีผลเฉพาะห้อง/ผนังที่ลูกค้าเลือกวัสดุหลังจากนั้น (ทำงานแบบนี้อยู่แล้ว ห้ามเปลี่ยน)
- ร้านตั้งทับได้: เผื่อแตก ค่าแรง ค่าติดตั้ง (`FormulaOverrides` เดิม) · ร้านตั้งทับไม่ได้: กาว ยาแนว เกณฑ์ขนาด กันซึม รอบทา เกณฑ์ม้วน
- ช่วงที่รับ (เซิร์ฟเวอร์และหน้าจอใช้ชุดเดียวกัน): เผื่อแตก % 0–30 · กาว กก. 0.5–15 · เส้นแบ่งกาว มม. 100–2000 เส้นแรก < เส้นสอง · ตัวคูณยาแนว 0.5–3 · กันซึมขึ้นผนัง มม. 0–2000 · แผ่นเล็กยาวไม่เกิน มม. 100–1000 · แผ่นใหญ่ ด้านสั้นตั้งแต่/ด้านยาวเกิน มม. 300–2000 ทั้งคู่ > แผ่นเล็ก · ค่าแรง บาท 0–100,000 (หน่วย percent 0–100) · ค่าติดตั้ง บาท/ตร.ม. 0–5,000 · วอลเปเปอร์ บาท 0–50,000 · เกณฑ์ม้วน จำนวนเต็ม 1–50 ขั้นแรก < ขั้นสอง · รอบทา จำนวนเต็ม 1–5 · ยืนราคา จำนวนเต็ม วัน 1–90 · แหล่ง 1–200 ตัวอักษร
- แหล่งที่พิมพ์บนบรรทัดกาว/ยาแนว: ค่ายังเท่าค่าที่มากับระบบ = แหล่งเดิม (`Weber 4–7 ตร.ม./ถุง 20 กก.` · `Sika TDS (L+W)/(L×W)×ร่อง×หนา×1.7`) · แก้แล้ว = `ค่ากลาง SP <วันที่>`
- รันเทสต์ทีละส่วนด้วย `npx vitest run <paths>` · ก่อน commit ทุก task: `npx tsc --noEmit` ไม่มี error

## Review Focus

1. มือถือในวง Wi-Fi ยิง `/api/sp/settings` ตรง → ต้องได้ 403 แบบ `/api/admin/*` (guard ยังไม่รู้จัก `/api/sp/`) — เทสต์ใน Task 3
2. เจ้าของร้านยิง `PUT /api/sp/settings` เอง (ข้ามหน้าจอ) → 403 และฐานข้อมูลไม่เปลี่ยน — เทสต์ใน Task 3
3. ฐานข้อมูลเก่าที่ `material_types.formula` ไม่มีช่องใหม่ และ SP เคยแก้ `sparePercent` แล้ว → migration เติมเฉพาะช่องที่ขาด ค่าเดิมคงอยู่ รันสองรอบเท่ากัน — เทสต์ใน Task 3
4. ส่งค่าที่ผิดลำดับ (แผ่นเล็ก 700 มากกว่าแผ่นใหญ่ 600 · เส้นกาว 600/300 · ม้วน 10/5) หรือแอบเพิ่มช่องที่ชนิดนั้นไม่มี (`coats` บนกระเบื้องพื้น · `work` บน ceramic) หรือแก้ `wastePercent` → ปฏิเสธทั้งก้อน ไม่บันทึกครึ่งเดียว — เทสต์ใน Task 2 และ 3
5. แก้กาวแล้วกด "กลับไปใช้ค่าที่มากับระบบ" → แหล่งบนใบกลับเป็น Weber ไม่ค้าง "ค่ากลาง SP" · แก้ค่าแรงปูพื้นแล้วค่าแรงผนังไม่ขยับตาม — เทสต์ใน Task 1 และ 2

---

### Task 1: ตัวเลขในตัวคำนวณเป็นพารามิเตอร์ + ช่องใหม่ใน FormulaSet

**Files:**
- Modify: `src/engine/quantity.ts` `src/engine/labor.ts` `src/engine/wallWork.ts` `src/engine/estimate.ts`
- Modify: `src/catalog/formula.ts` `src/catalog/active.ts`
- Modify: `src/plan/quote.ts` `src/plan/wallQuote.ts` `src/ui/SummaryStep.tsx` `src/admin/formulaForm.ts` (`layKeyOf`)
- Test: `src/engine/quantity.test.ts` `src/engine/labor.test.ts` `src/engine/wallWork.test.ts` `src/catalog/formula.test.ts` (สร้างไฟล์ที่ยังไม่มี)

**Interfaces:**
- Produces (engine):
  - `interface AdhesiveBand { upToMm: number | null; kg: number }` · `ADHESIVE_BANDS: AdhesiveBand[] = [{upToMm:300,kg:3},{upToMm:600,kg:4},{upToMm:null,kg:5}]` · `GROUT_FACTOR = 1.7` (quantity.ts)
  - `adhesiveKgPerM2(t: TileSize, bands = ADHESIVE_BANDS): number` · `groutKgPerM2(t, thicknessMm, jointMm, factor = GROUT_FACTOR): number`
  - `interface LaborSizes { smallMaxMm: number; largeShortMinMm: number; largeLongOverMm: number; upturnMm: number }` · `LABOR_SIZES = { smallMaxMm: 300, largeShortMinMm: 600, largeLongOverMm: 600, upturnMm: 300 }` (labor.ts) · `estimateLabor(i, rates = LABOR_RATES, sizes = LABOR_SIZES)`
  - `PAPER_TIERS: [number, number] = [5, 10]` · `paperLabor(rolls, rates = WALL_RATES, tiers = PAPER_TIERS)` · `COATS` คงเดิม (ค่าตั้งต้น)
- Produces (catalog): `FormulaSet` เพิ่ม `adhesive: AdhesiveBand[]; groutFactor: number; sizes: LaborSizes; coats?: number; paperTiers?: [number, number]; edited?: { adhesive?: string; grout?: string }` (วันที่ ISO ที่ SP แก้ล่าสุด) · `MATERIAL_TYPES`: ทุกชนิดได้ `adhesive/groutFactor/sizes` จาก `CERAMIC` · `wall-coat.coats = 2` · `wall-plaster.coats = 1` · `wall-roll.paperTiers = [5, 10]`
  - `adhesiveSource(f: FormulaSet): string` · `groutSource(f: FormulaSet): string` (formula.ts) — เท่าค่าตั้งต้น = แหล่งเดิม ไม่งั้น `T.spFigure(f.edited?.adhesive|grout ?? '')`
  - `coatsOf(p: Product): number` (active.ts) = `formulaOf(p).coats ?? COATS[coatOf(p)]`
  - `layKeyOf(tile, rectified, smallMaxMm = LABOR_SIZES.smallMaxMm)` (formulaForm.ts)

- [ ] **Step 1: เขียนเทสต์ที่ล้ม**
  - `adhesiveKgPerM2({lengthMm:300,widthMm:300})` = 3 · 600 → 4 · 1200 → 5 (ค่าตั้งต้น) · bands `[{300,2},{900,6},{null,9}]` กับแผ่น 800 → 6
  - `groutKgPerM2(600×600, 9, 2, 3.4)` = 2 × ค่าที่ได้จากตัวคูณตั้งต้น
  - `estimateLabor` แผ่น 400×400: ตั้งต้นไม่มี `lay` อัตราแผ่นเล็ก · `sizes.smallMaxMm = 400` → ได้อัตราแผ่นเล็ก · แผ่น 600×1200 กับ `largeShortMinMm 800` → ไม่มี `layLarge` · `wet: true` perimeter 10 ม. area 10 → waterproof qty 13 ตั้งต้น · `upturnMm 600` → 16
  - `paperLabor(6)` = เหมา 1,800 · `paperLabor(6, WALL_RATES, [6, 12])` = เหมา 1,500 · `paperLabor(11)` = 11×180 · `paperLabor(11, WALL_RATES, [5, 12])` = 1,800
  - `adhesiveSource(MATERIAL_TYPES[0].formula)` = `'Weber 4–7 ตร.ม./ถุง 20 กก.'` · แก้ band แรกเป็น 3.5 + `edited.adhesive '2026-12-21'` → `T.spFigure('2026-12-21')` · ใส่ค่ากลับเท่าเดิม (`edited` ยังอยู่) → แหล่ง Weber · `groutSource` แบบเดียวกัน
  - `MATERIAL_TYPES` ทุกตัวมี `adhesive/groutFactor/sizes` · เฉพาะ `wall-coat`/`wall-plaster` มี `coats` (2/1) · เฉพาะ `wall-roll` มี `paperTiers`
- [ ] **Step 2: รัน** `npx vitest run src/engine src/catalog/formula.test.ts` → FAIL
- [ ] **Step 3: ทำตาม Interfaces** แล้วเปลี่ยนตัวเรียกทุกที่ (`grep -rn "adhesiveKgPerM2\|groutKgPerM2\|estimateLabor(\|paperLabor(\|COATS\[" src`): ส่ง `f.adhesive` `f.groutFactor` `f.sizes` `f.paperTiers` ของชุดสูตรที่ตัวเรียกใช้อยู่แล้ว (`ctx.formula` · `formulaOf(product)` · `wallFormula()` · `catalog().formulas['wall-roll']`) · แหล่งบนบรรทัดกาว/ยาแนวใน `estimate.ts` และ `wallQuote.ts` ใช้ `adhesiveSource`/`groutSource` · `SummaryStep` และ `wallQuote` ใช้ `coatsOf(p)` · `T.spFigure = (date: string) => \`ค่ากลาง SP ${date}\``
- [ ] **Step 4: รัน** `npm test` → ผ่านทั้งหมด golden และ wallQuote ไม่เปลี่ยนแม้แต่ค่าเดียว · `npx tsc --noEmit` สะอาด
- [ ] **Step 5: Commit** `feat(settings): the numbers the quote is worked out with come from the formula set`

### Task 2: กติกาค่าที่แก้ได้ (ใช้ร่วมเซิร์ฟเวอร์กับหน้าจอ)

**Files:**
- Create: `src/catalog/settings.ts` · Test: `src/catalog/settings.test.ts`

**Interfaces:**
- Consumes: `FormulaSet` `MATERIAL_TYPES` (Task 1)
- Produces:
  - `type EditableFormula = Pick<FormulaSet, 'sparePercent' | 'adhesive' | 'groutFactor' | 'sizes' | 'labor' | 'work' | 'coats' | 'paperTiers'>`
  - `interface PlatformSettings { quoteValidDays: number }` · `PLATFORM_DEFAULTS: PlatformSettings = { quoteValidDays: 7 }`
  - `interface SettingsSave { types: Partial<Record<MaterialTypeId, EditableFormula>>; platform: PlatformSettings }`
  - `LIMITS` (ค่าตาม Global Constraints) ส่งออกให้หน้าจอใช้ทำ `ValueEdit`
  - `checkFormula(next: EditableFormula, stored: FormulaSet): string | null` — null = ผ่าน · ข้อความ = เหตุ (อังกฤษ สั้น ให้ `explain.ts` แปล) · ตรวจช่วง · ลำดับ (กาว เส้นแรก < เส้นสอง, ช่องสุดท้าย `upToMm: null`, มี 3 ช่องพอดี · แผ่นใหญ่ทั้งสองค่า > แผ่นเล็ก · ม้วนขั้นแรก < ขั้นสอง · รอบทา/ม้วน/วัน เป็นจำนวนเต็ม) · ชุดกุญแจของ `labor` `work` และการมี/ไม่มี `coats` `paperTiers` ต้องตรงกับ `stored` · `unit` ของแต่ละอัตราห้ามเปลี่ยน · `seen` เป็นวันที่ `YYYY-MM-DD`
  - `checkPlatform(p: PlatformSettings): string | null`
  - `mergeFormula(stored: FormulaSet, next: EditableFormula, today: string): FormulaSet` — คง `wastePercent` `diagonalExtraWaste` ของเดิม · ตั้ง `edited.adhesive`/`edited.grout` = today เมื่อค่ากาว/ตัวคูณยาแนวเปลี่ยน · อัตราที่ `thb` เปลี่ยนได้ `seen` = today
  - `changedFields(before: SettingsSave, after: SettingsSave): { entityId: string; field: string; before: string | null; after: string | null }[]` — หนึ่งแถวต่อค่าใบ (`entityId` = ชนิดวัสดุหรือ `'platform'` · `field` เช่น `adhesive.1.kg` `labor.layLarge.thb` `labor.layLarge.source` `coats` `quoteValidDays`)
  - `defaultsOf(type: MaterialTypeId): EditableFormula` (จาก `MATERIAL_TYPES`)

- [ ] **Step 1: เขียนเทสต์ที่ล้ม**
  - ค่าตั้งต้นทุกชนิด `checkFormula(defaultsOf(id), MATERIAL_TYPES[id].formula)` = null
  - ปฏิเสธ: `sparePercent 31` · `adhesive[0].kg 0.4` · เส้นกาว 600/300 · กาว 2 ช่อง · `sizes.smallMaxMm 700` (> แผ่นใหญ่ 600) · `groutFactor 3.1` · `upturnMm -1` · `labor.diagonal.thb 101` (percent) · `work.slat.thb 5001` · `work.paperFew.thb 50001` · `paperTiers [10, 5]` · `paperTiers [5.5, 10]` · `coats 0` · `coats` บน `ceramic` · `work` บน `ceramic` · ไม่มี `labor.skirting` · `unit` ของ `layLarge` เปลี่ยนเป็น `'m'` · `source ''` และ 201 ตัว
  - `checkPlatform({quoteValidDays: 0})` / `91` / `7.5` ปฏิเสธ · `30` ผ่าน
  - `mergeFormula` คง `wastePercent` แม้ `next` แอบใส่มา (ไม่อยู่ใน type แต่ส่งมาจาก JSON) · `edited.grout` = today เฉพาะเมื่อ `groutFactor` เปลี่ยน · แก้ `ceramic.labor.layCeramic` แล้ว `wall-ceramic.labor.layCeramic` เดิม
  - `changedFields`: แก้ `adhesive[1].kg` 4 → 4.5 ได้แถวเดียว `{entityId:'ceramic', field:'adhesive.1.kg', before:'4', after:'4.5'}` · แก้ไม่ต่าง = []
- [ ] **Step 2: รัน** `npx vitest run src/catalog/settings.test.ts` → FAIL
- [ ] **Step 3: ทำตาม Interfaces**
- [ ] **Step 4: รัน** → PASS · `npx tsc --noEmit`
- [ ] **Step 5: Commit** `feat(settings): what SP may set, in what range, checked the same on both sides`

### Task 3: เซิร์ฟเวอร์ — ตาราง migration สิทธิ์ เส้นทาง และแคตตาล็อกส่งยืนราคา

**Files:**
- Modify: `server/schema.ts` `server/seed.ts` `server/repo.ts` `server/access.ts` `server/api.ts` `server/guard.ts`
- Modify: `src/catalog/types.ts` (`Catalog.settings`) `src/catalog/demo.ts` `src/catalog/backoffice.ts` `src/ui/QuotePage.tsx`
- Test: `server/db.test.ts` `server/repo.test.ts` `server/api.test.ts` `server/access.test.ts` `server/guard.test.ts`

**Interfaces:**
- Consumes: Task 2 ทั้งหมด
- Produces:
  - `Catalog.settings: PlatformSettings` · `demoCatalog.settings = PLATFORM_DEFAULTS` · `QuotePage` ยืนราคา = `catalog().settings.quoteValidDays` วัน (แทน 7)
  - `Action` เพิ่ม `'settings:edit'` · `can(p, 'settings:edit', '')` = `p.role === 'sp'` เท่านั้น
  - `interface SettingsPage { types: MaterialType[]; platform: PlatformSettings; selling: Record<MaterialTypeId, number>; overridden: Record<MaterialTypeId, Record<string, number>>; history: SettingChange[] }` และ `interface SettingChange { at: string; who: string; entityId: string; field: string; before: string | null; after: string | null }` ใน `src/catalog/backoffice.ts`
    - `selling[t]` = จำนวนร้านที่มีสินค้าชนิด t ขึ้นแอป (listing live + product live) อย่างน้อย 1
    - `overridden[t]` = จำนวนร้านที่ตั้งทับ ต่อกุญแจ `sparePercent` · `labor.<key>` · `work.<key>`
    - `history` = 20 แถวล่าสุดของ `changes` ที่ `entity = 'settings'` ใหม่ก่อน `who` = ชื่อคน
  - `getSettings(db): SettingsPage` · `saveSettings(db, who: Person, s: SettingsSave): void` (ใน `tx` · ตรวจด้วย `checkFormula`/`checkPlatform` ก่อนเขียน ไม่ผ่าน = `RepoError('invalid', เหตุ)` ไม่เขียนอะไร · ชนิดที่ไม่มีในฐานข้อมูล = invalid · เขียนผ่าน `mergeFormula` · log ด้วย `changedFields` ลง `changes` `entity='settings'` `shop_id=NULL`)
  - `GET/PUT /api/sp/settings` → `SettingsPage` · ทั้งสองต้อง `settings:edit` (403) · `RepoError invalid` → 400
  - migration ใหม่ 2 ข้อต่อท้าย: (1) `CREATE TABLE platform_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)` (2) `(db) => fillSettings(db)` ใน `seed.ts`: เติมช่อง `adhesive groutFactor sizes coats paperTiers` ที่ยังไม่มีในแต่ละแถว `material_types` จาก `MATERIAL_TYPES` ตาม id (ไม่ทับที่มี) · ใส่ `quoteValidDays` ถ้ายังไม่มี · ฐานข้อมูลใหม่ seed ครบตั้งแต่ต้น
  - `catalogFor` ส่ง `settings` จาก `platform_settings` (ไม่มีแถว = `PLATFORM_DEFAULTS`)
  - guard: `/api/sp/` นับเป็นหลังบ้าน (เพิ่มใน `BACK_OFFICE_UNDER`)

- [ ] **Step 1: เขียนเทสต์ที่ล้ม**
  - db: ฐานข้อมูลที่หยุดที่ migration ก่อนหน้า + แถว `ceramic` ที่ `sparePercent 8` และไม่มีช่องใหม่ → หลัง migrate มี `adhesive/groutFactor/sizes` ตามค่าตั้งต้น `sparePercent` ยัง 8 · `wall-coat.coats` 2 · migrate อีกรอบ JSON ทุกแถวเท่าเดิม · `platform_settings.quoteValidDays` = '7'
  - repo: `saveSettings` แก้ `ceramic.adhesive[1].kg` 4.5 → `catalogFor('sample').formulas.ceramic.adhesive[1].kg` 4.5 และ `edited.adhesive` = วันนี้ · `changes` เพิ่ม 1 แถว · ส่งค่าผิด 1 ค่าปนกับค่าถูก → ไม่มีอะไรเปลี่ยนทั้งก้อน ไม่มีแถว `changes` · ร้านที่ตั้ง `sparePercent` ทับไว้: `overridden.ceramic.sparePercent` = 1 และ `catalogFor` ร้านนั้นยังใช้ค่าของร้าน · `history[0].who` = ชื่อคน SP · `selling.ceramic` ≥ 1
  - api: เจ้าของร้าน `GET` และ `PUT /api/sp/settings` → 403 ฐานข้อมูลเท่าเดิม · SP `PUT` ค่า `sizes.smallMaxMm 700` → 400 · SP `PUT` ถูก → 200 + `SettingsPage`
  - access: `can(owner, 'settings:edit', ownShop)` false · `can(sp, 'settings:edit', '')` true
  - guard: `GET /api/sp/settings` จาก `192.168.1.20` ไม่มี `allowLan` → 403
  - QuotePage: แคตตาล็อก `quoteValidDays 14` → วันยืนราคา = วันนี้ + 14 (แยกฟังก์ชัน `validUntil(today: Date, days: number): Date` ไว้เทสต์)
- [ ] **Step 2: รัน** `npx vitest run server src/ui` → FAIL
- [ ] **Step 3: ทำตาม Interfaces**
- [ ] **Step 4: รัน** `npm test` → PASS ทั้งหมด · `npx tsc --noEmit`
- [ ] **Step 5: Commit** `feat(settings): SP's settings kept, checked, logged and sent to every shop's quote`

### Task 4: หน้าจอ — เมนู ตัวเรียก API และข้อมูลแถวของหน้า

**Files:**
- Modify: `src/admin/api.ts` `src/admin/nav.ts` `src/admin/AdminApp.tsx` `src/admin/explain.ts` `src/text.ts`
- Create: `src/admin/settingsForm.ts` · Test: `src/admin/settingsForm.test.ts` `src/admin/nav.test.ts` `src/admin/explain.test.ts`

**Interfaces:**
- Consumes: `SettingsPage` `SettingsSave` `LIMITS` `defaultsOf` (Task 2–3)
- Produces:
  - `api.settings(): Promise<SettingsPage>` · `api.saveSettings(s: SettingsSave): Promise<SettingsPage>` (ไม่ต่อ `?shop=`)
  - `Page` เพิ่ม `'settings'` · `menuFor(sp)` = `['products', 'formulas', 'shop', 'settings']` · คนอื่นไม่มี · หน้า `settings` ไม่ต้องเลือกร้าน (ขึ้นเสมอไม่ว่า SP ทำแทนร้านไหน)
  - `saveOf(page: SettingsPage): SettingsSave`
  - `rowsOf(type: MaterialTypeId): SettingRow[]` — แถวที่ชนิดนั้นใช้จริง ตามคอลัมน์ "ชนิด" ใน spec หมวด 4: กระเบื้องพื้น = spare adhesive grout upturn sizes labor · กระเบื้องผนัง = เหมือนพื้นไม่มี upturn และ labor เฉพาะ `laborKeysOf` เดิม · ระแนง/แผ่นผนัง = spare work · สี/ปูน = spare work coats · วอลเปเปอร์ = spare work paperTiers
  - `interface SettingRow { id: string; label: string; unit: string; min: number; max: number; integer?: boolean }` (ค่าของแถว อ่าน/เขียนผ่าน `valueAt(f, id)` / `withValue(f, id, v)` ที่ใช้ id รูปเดียวกับ `field` ของ `changedFields` เช่น `adhesive.0.upToMm`)
  - `isDefault(type, id, f): boolean` · `labelOfField(entityId, field): string` (ให้ประวัติอ่านเป็นคำ เช่น "กระเบื้องพื้น · กาว แผ่นยาวไม่เกิน 30 ซม.")
  - `T.admin.settings` ทุกคำ · `explain.ts` แปลเหตุจาก `checkFormula` เป็น "เกิดอะไร ต้องทำอะไร"
  - `T.admin.formulas.layCols.small/big` และคำกันซึม 30 ซม. กลายเป็นฟังก์ชันรับค่าปัจจุบัน (หน้าราคาและสูตรของร้านอ่านจากชุดสูตรของชนิดนั้น)

- [ ] **Step 1: เขียนเทสต์ที่ล้ม**
  - `menuFor(owner)` ไม่มี `settings` · `menuFor(staff)` ไม่มี · `parseHash('#/settings')` = `{page:'settings'}`
  - `rowsOf('ceramic')` มี `upturnMm` · `rowsOf('wall-ceramic')` ไม่มี · `rowsOf('wall-coat')` มี `coats` ไม่มี `adhesive.*` · `rowsOf('wall-roll')` มี `paperTiers.0` `paperTiers.1` และ `work.paperFew`
  - `withValue(f, 'adhesive.1.kg', 4.5)` แล้ว `valueAt` = 4.5 ไม่แตะช่องอื่น · `isDefault('ceramic', 'adhesive.1.kg', defaults)` true แก้แล้ว false
  - `labelOfField('wall-coat', 'coats')` = คำของรอบทาสีทาผนัง · `labelOfField('platform', 'quoteValidDays')` = คำยืนราคา
  - `explain` ของเหตุ "small tiles must stay below large" ได้ประโยคไทยที่บอกว่าต้องทำอะไร
- [ ] **Step 2: รัน** `npx vitest run src/admin` → FAIL
- [ ] **Step 3: ทำตาม Interfaces**
- [ ] **Step 4: รัน** → PASS · `npx tsc --noEmit`
- [ ] **Step 5: Commit** `feat(settings): the settings page's menu place, calls and rows`

### Task 5: หน้า "ตั้งค่าหน้าออกแบบ"

**Files:**
- Create: `src/admin/SettingsPage.tsx`
- Modify: `src/admin/FormulasPage.tsx` (ส่งออก `Rate` `LayGrid` `SampleQuote` `Money` ให้ใช้ร่วม ไม่เปลี่ยนพฤติกรรม) `src/admin/AdminApp.tsx` `src/admin/admin.css` `src/admin/sampleQuote.ts` (ถ้าต้องรับ `rolls` สำหรับวอลเปเปอร์)

**Interfaces:**
- Consumes: Task 4 ทั้งหมด · `ValueEdit` · `Toast` เดิม
- Produces: หน้าเต็มตาม spec หมวด 6

- [ ] **Step 1: โครงหน้า** หัว: ชื่อหน้า + "มีผลกับใบเสนอราคาใหม่ของทุกร้านทันที" + จำนวนร้านที่ขายชนิดที่เลือก (`selling`) · ตัวสลับชนิดวัสดุ 7 ชนิด (ลำดับ `MATERIAL_TYPES`) · หมวด: สูตรวัสดุ · ค่าแรงกลาง (กระเบื้อง = `LayGrid` + กลุ่ม always/special · ผนังอื่น = แถวค่าติดตั้ง) · ใบเสนอราคา (ยืนราคา) · ประวัติการแก้ (20 แถว อ่านอย่างเดียว `labelOfField` + ใคร เมื่อไร เดิม → ใหม่)
- [ ] **Step 2: แต่ละแถว** = `ValueEdit` ใช้ `LIMITS` ของแถว · ค่าต่างจากค่าที่มากับระบบ: ใต้ค่า "ค่าที่มากับระบบ N" + ปุ่ม "กลับไปใช้" · ค่าแรง/ค่าติดตั้ง: แก้ตัวเลขแล้ววันที่เป็นวันนี้เอง แหล่งเป็นช่องคำเงียบแก้ได้ · แถวที่ร้านตั้งทับได้บอก "N ร้านตั้งเอง" (`overridden`) · แถวเผื่อแตกมีคำ "มีผลกับห้องที่ลูกค้าเลือกหลังจากนี้" · บันทึกทีละค่า: `saveSettings(withValue(...))` สำเร็จขึ้น toast "เอาคืน" (ส่งก้อนก่อนหน้ากลับ) · ล้ม = ข้อความจาก `explain` ค่าเดิมคงอยู่
- [ ] **Step 3: ใบตัวอย่างด้านขวา** = `SampleQuote` ที่ `page` สร้างจาก `{ types: settings.types, overrides: {}, supplies: demoCatalog.supplies, terms: demoCatalog.shop.terms, vatIncluded: true }` และสินค้าชนิดนั้นของ `demoCatalog` (กระเบื้อง = ใกล้ 60 × 60 · อื่น = แพ็กถูกสุด ตามตัวเลือกเดิมใน `sampleQuote.ts`) · วอลเปเปอร์มีตัวเลือกจำนวนม้วน 3 · 8 · 14 เปลี่ยนแล้วบรรทัดค่าติดได้ขั้นที่ถูก
- [ ] **Step 4: ตรวจในเบราว์เซอร์** `npm run dev` → `/admin#/settings` ในฐานะ SP: แก้กาวช่องกลางเป็น 4.5 → ใบตัวอย่างบรรทัดกาวเปลี่ยน แหล่งเป็น "ค่ากลาง SP <วันนี้>" · กดเอาคืน → กลับ Weber · ใส่แผ่นเล็ก 70 ซม. → ปฏิเสธพร้อมเหตุ · เปิดแอปลูกค้า `?shop=sample` ปูห้องหนึ่ง ใบเสนอราคาได้กาวตามค่าใหม่ ยืนราคาตามวันใหม่ · สลับเป็นเจ้าของร้าน → ไม่มีเมนู และ `/admin#/settings` ขึ้น "ไม่มีสิทธิ์" · console ไม่มี error
- [ ] **Step 5: Commit** `feat(settings): SP sets the design's numbers in the back office`

### Task 6: ตรวจทั้งหมด ส่งให้ไท้

- [ ] **Step 1:** `npm test` · `npx tsc --noEmit` · `npm run build` ผ่าน
- [ ] **Step 2:** ภาพหน้าตั้งค่าที่ 1280 / 390 / 360 ทุกสถานะ (ปกติ · กำลังแก้ · ปฏิเสธ · toast เอาคืน · แต่ละชนิด 7 ชนิด · ประวัติว่าง/มี) และหน้าราคาและสูตรของร้าน (ป้าย 30 ซม. อ่านจากค่าปัจจุบัน) · ไม่มีอะไรล้นจอหรือทับกัน
- [ ] **Step 3:** รีวิวอิสระ (subagent ไม่เห็นบทสนทนา) ทั้งโค้ดและหน้าจอ แก้ที่เจอ
- [ ] **Step 4:** อัปเดต `CLAUDE.md` (ส่วน "ไท้สั่ง" + โครงหลังบ้าน) · `backlog.md` (ย้ายข้อนี้ออกจาก "พักไว้") · commit `docs: design settings done`
- [ ] **Step 5:** ส่งภาพให้ไท้ดู บอกคำใหม่ที่ยังไม่ผ่าน Gemini · รอไท้บอกผล
