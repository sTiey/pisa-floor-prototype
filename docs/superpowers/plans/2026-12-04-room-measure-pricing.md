# วัดห้องตามหน้างาน + โมเดลราคาเต็ม Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ให้คนหน้างานใส่ห้องได้ทุกทรง (สี่เหลี่ยมต่อกัน, ห้องไม่ฉาก, เสา/ตู้/ประตู) บนมือถือ แล้วได้ใบสรุป 3 ก้อน (วัสดุ · ของคู่ · ค่าแรงประมาณ) และใบเสนอราคา

**Architecture:** engine ใหม่ `region.ts` เปลี่ยนห้องทุกโหมดเป็น `FloorRegion` (รูปนอก + รู) ด้วย clipper2-ts · `layout.ts` รับ region ได้ · ราคาแยก `labor.ts` + `estimate.ts` เวอร์ชันใหม่ที่อ่านกฎแบรนด์ · UI แยกโหมดห้องและตัวแก้บน 3D ต่อจากของเดิม

**Tech Stack:** TypeScript · React 19 · three.js r187 · Vite 8 · Vitest 5 · clipper2-ts 3.x (ใหม่)

**Spec:** `docs/superpowers/specs/2026-12-04-room-measure-pricing-design.md` · การตัดสินใจเต็มใน `CLAUDE.md`

## Global Constraints
- engine (`src/engine/*`) ห้ามใช้ DOM · หน่วยภายในเป็น มม. · ห้องในแปลน CCW
- ภาพ 3D และตัวเลขมาจาก layout ชุดเดียวกัน
- ข้อความบนจอทุกคำอยู่ `src/text.ts` (ผ่าน Antigravity ใน Task 13)
- มือถือ 360 px: ที่กด ≥ 48 px · ตัวหนังสือ ≥ 13 px
- ทุกบรรทัดที่เป็นค่าประมาณ: ป้าย "ประมาณ" + แหล่ง + วันที่ · ค่าที่ไม่มีแหล่ง: ป้าย "ยังไม่มีแหล่งอ้างอิง"
- ชื่อแบรนด์สมมติเท่านั้น · ราคาโชว์พร้อมสถานะ VAT
- dependency ใหม่ได้ตัวเดียว: `clipper2-ts` (ใช้พิกัด ×100 เป็นจำนวนเต็มก่อนส่ง แล้วหารกลับ)
- ต้นแบบนี้ไม่ส่งข้อมูลลูกค้าออกนอกเครื่อง

## Review Focus
1. พิมพ์ขนาดแปลก ๆ ("0", "-5", "4,20", ส่วนหักใหญ่กว่าห้อง) → คงค่าเดิมหรือ clamp ไม่มี NaN ในพื้นที่/ราคา (Task 1, Task 9)
2. เสา/ตู้ยื่นออกนอกห้องหรือซ้อนกัน → หักพื้นที่เฉพาะส่วนในห้อง ไม่หักซ้ำ (Task 3)
3. ทแยงที่เป็นไปไม่ได้ (ผิด triangle inequality) → แจ้งผิด คงรูปเดิม (Task 2)
4. ประตูกว้างกว่าผนังหรือเลยปลายผนัง → clamp ให้อยู่ในผนัง (Task 3)
5. สินค้าที่ไม่มีกฎแบรนด์ → ใช้ค่ากลาง · เปลี่ยนสินค้าแล้วร่อง/เผื่อแตกเปลี่ยนตามกฎตัวใหม่ (Task 5)

---

### Task 1: ห้องจากสี่เหลี่ยมต่อกัน (parts → polygon)

**Files:** Create `src/engine/region.ts`, `src/engine/region.test.ts` · Modify `package.json` (เพิ่ม `clipper2-ts`)

**Interfaces:**
- Produces:
  - `interface Part { x: number; y: number; w: number; d: number }` (มุมซ้ายล่าง, มม.)
  - `type Template = 'rect' | 'L' | 'U' | 'T'`
  - `interface TemplateDims { w: number; d: number; a: number; b: number }` — rect ใช้ w,d · L: a,b = ส่วนหักมุมขวาบน กว้าง/ลึก · U: a,b = ช่องเว้ากลางผนังบน กว้าง/ลึก · T: a = ความกว้างขาตัว T (กลาง), b = ความลึกแถบบน
  - `templateParts(t: Template, dims: TemplateDims): Part[]`
  - `unionParts(parts: Part[]): { outer: Polygon } | { error: 'disjoint' | 'empty' }` — รูปนอก CCW ตัดจุดซ้ำ/จุดกลางแนวตรง

- [ ] **Step 1: เขียนเทสต์** `region.test.ts`:
  - `rect 4000x3000 area = 12e6`
  - `L 5000x4000 a2000 b1500 area = 17e6` (เท่ากับ `lShapeRoom`)
  - `U 6000x4000 a2000 b1500 area = 24e6 - 3e6`, รูปนอกมี 8 มุม
  - `T 6000x5000 a2000 b1500 area = 6000*1500 + 2000*3500`
  - `added part sharing a wall unions to one polygon` (rect 4000x3000 + {x:4000,y:1000,w:1500,d:1000} → area 13.5e6, มุม 8)
  - `disjoint parts return error 'disjoint'`
  - `outer is counter-clockwise` (signedArea > 0)
  - Review Focus 1: `templateParts('L', {w:3000,d:3000,a:3500,b:500})` → clamp a ≤ w−300 (area > 0, ไม่ NaN)
- [ ] **Step 2: รันให้ fail** — `npx vitest run src/engine/region.test.ts` → FAIL "Cannot find module './region'"
- [ ] **Step 3: `npm i clipper2-ts` แล้วเขียน `templateParts` + `unionParts`** — union ด้วย `union(paths, [], FillRule.NonZero)` บนพิกัด ×100
- [ ] **Step 4: รันให้ผ่าน** — คำสั่งเดิม → PASS · `npx vitest run` ทั้งชุดยังผ่าน
- [ ] **Step 5: Commit** `feat(engine): room from rectangle parts`

### Task 2: วัดละเอียด — ผนัง มุม ทแยง ปิดไม่สนิท

**Files:** Modify `src/engine/region.ts`, `src/engine/region.test.ts`

**Interfaces:**
- Produces:
  - `interface Wall { lengthMm: number; turnDeg: number }` (turnDeg = มุมเลี้ยวซ้ายที่ปลายผนัง, ห้องฉาก = 90)
  - `wallsOf(poly: Polygon): Wall[]`
  - `polygonFromWalls(walls: Wall[]): { poly: Polygon; gapMm: number }` — เดินผนังจาก (0,0) ทิศ +x, gapMm = ระยะจากจุดสุดท้ายกลับจุดแรก, ปิดรูปด้วยการต่อจุดสุดท้ายเข้าจุดแรก
  - `quadFromSides(s: [number, number, number, number], diagonalMm: number): Polygon | { error: 'impossible' }` — ผนัง A B C D เรียงทวนเข็ม, ทแยงจากมุมเริ่มของ A ไปมุมเริ่มของ C
  - `oppositeMismatchMm(poly: Polygon): number` — สำหรับห้อง 4 มุม: max(|A−C|, |B−D|); อื่น ๆ 0
- [ ] **Step 1: เทสต์**
  - `wallsOf(rect 4000x3000)` → `[{4000,90},{3000,90},{4000,90},{3000,90}]`
  - `polygonFromWalls(wallsOf(L))` → area เท่าเดิม, gapMm ≈ 0
  - `polygonFromWalls` ที่ผนังสุดท้ายสั้นไป 20 มม. → gapMm ≈ 20
  - `quadFromSides` จากจุดจริง (0,0),(4000,0),(4030,3000),(0,3000): ใส่ 4 ด้าน + ทแยง (0,0)→(4030,3000) → ได้จุดคืนภายใน 0.5 มม. (หลังจัดให้ผนัง A อยู่บนแกน x)
  - Review Focus 3: `quadFromSides([1000,1000,1000,1000], 2500)` → `{ error: 'impossible' }`
  - `oppositeMismatchMm` ของรูปข้างบน = |4000 − 4030| = 30
- [ ] **Step 2: รัน fail** · **Step 3: implement** (ทแยงแบ่งเป็นสามเหลี่ยม 2 ชิ้น ใช้กฎโคไซน์) · **Step 4: รันผ่านทั้งชุด** · **Step 5: Commit** `feat(engine): walls, angles and diagonal`

### Task 3: FloorRegion — เสา ตู้ ประตู บัว

**Files:** Modify `src/engine/types.ts`, `src/engine/region.ts`, `src/engine/region.test.ts`

**Interfaces:**
- Consumes: `Polygon` ของรูปนอกจาก Task 1/2
- Produces (ใน `types.ts`):
  - `type ObstacleKind = 'column' | 'column-round' | 'cabinet' | 'stair' | 'bathtub'`
  - `interface Obstacle { id: string; kind: ObstacleKind; x: number; y: number; w: number; d: number; tiledUnder: boolean }` (column-round ใช้ w เป็นเส้นผ่านศูนย์กลาง วาดเป็น 24 เหลี่ยม)
  - `interface Door { id: string; edge: number; offsetMm: number; widthMm: number; otherFloor: boolean }` (edge = index ผนังของรูปนอก, offset จากต้นผนัง)
  - `interface FloorRegion { outer: Polygon; holes: Polygon[]; areaMm2: number; perimeterMm: number; skirtingMm: number; transitions: number }`
  - `buildRegion(outer: Polygon, obstacles: Obstacle[], doors: Door[]): FloorRegion` (ใน `region.ts`)
- กฎ: รู = obstacle ที่ `!tiledUnder` ∩ ห้อง แล้ว union กันเอง · ประตู = สี่เหลี่ยมยื่นออกนอกผนัง ลึก `DOOR_TONGUE_MM = 50` ยาวเท่าความกว้างประตู union เข้ารูปนอก · บัว = เส้นรอบรูปนอกเดิม − ความกว้างประตูทั้งหมด − ความยาวด้านตู้ (cabinet/bathtub) ที่ทับผนังภายใน 5 มม. · transitions = จำนวนประตูที่ `otherFloor`
- [ ] **Step 1: เทสต์**
  - `column 400x400 inside 4000x3000` → areaMm2 = 12e6 − 160000, holes.length 1
  - `round column 400` → area ลดลง ≈ π·200² (ภายใน 0.5%)
  - `tiledUnder cabinet` → area ไม่ลด
  - `door 800 on edge 0` → area + 800·50, skirtingMm = 14000 − 800, transitions 0 · `otherFloor` → transitions 1
  - `cabinet 2000x600 against the back wall` → skirtingMm = 14000 − 2000
  - Review Focus 2: `column half outside the room` หักเฉพาะส่วนใน · `two overlapping columns` ไม่หักซ้ำ
  - Review Focus 4: `door wider than its wall` → clamp ให้เท่าความยาวผนัง, `offset past the end` → clamp
- [ ] **Step 2: fail** · **Step 3: implement** (clipper2 `difference`/`union`) · **Step 4: ผ่านทั้งชุด** · **Step 5: Commit** `feat(engine): obstacles, doors and skirting`

### Task 4: วางแผ่นบนห้องที่มีรู

**Files:** Modify `src/engine/types.ts`, `src/engine/layout.ts`, `src/engine/layout.test.ts`

**Interfaces:**
- Consumes: `FloorRegion`
- Produces:
  - `Piece` เพิ่ม `holes?: Polygon[]` (รูในชิ้นเดียว) และ `extra?: Polygon[]` (ชิ้นส่วนที่ขาดออกจากกันของแผ่นเดียวกัน); `areaMm2` = รวมทั้งหมด
  - `layoutRoom(room: Polygon | FloorRegion, p: LayoutParams): Layout` (รับได้ทั้งสองแบบ ของเดิมไม่พัง)
- วิธี: ตัดกับรูปนอกด้วย Sutherland–Hodgman เดิม (เร็ว) · เฉพาะแผ่นที่ bbox ทับรู ใช้ clipper2 `difference` · ชิ้นที่โดนรู = `kind 'cut'`, `rectCut false` (ไม่นำเศษไปใช้ซ้ำ) · การหาจุดเริ่มอัตโนมัติคิดจากรูปนอกอย่างเดียว (เร็ว) แล้ววางรอบจริงพร้อมรู
- [ ] **Step 1: เทสต์**
  - `pieces cover region area exactly with no joint` (ห้อง 4000x3000 เสา 400x400 กลางห้อง, ทุกลาย × มุม 0/45) → ผลรวม area = region.areaMm2 (rel 1e-6)
  - `tile containing a whole column gets a hole` (เสา 200x200 อยู่ในแผ่น 600x600 แผ่นเดียว) → ชิ้นนั้นมี `holes.length 1`, kind 'cut'
  - เทสต์เดิม 89 ตัวต้องผ่าน
- [ ] **Step 2: fail** · **Step 3: implement** · **Step 4: ผ่านทั้งชุด + จับเวลา: ห้อง L 40 ตร.ม. + เสา 2 ต้น auto < 120 ms ใน `npx vitest run`** (เทสต์ด้วย `performance.now()`) · **Step 5: Commit** `feat(engine): lay tiles around holes`

### Task 5: กฎของแบรนด์ + ของคู่

**Files:** Modify `src/catalog/types.ts`, `src/catalog/demo.ts`, `src/catalog/validate.ts`, `src/catalog/validate.test.ts` · Create `src/catalog/rules.ts`, `src/catalog/rules.test.ts`

**Interfaces:**
- Produces:
  - `type AccessoryKind = 'skirting' | 'transition' | 'adhesive' | 'grout'`
  - `interface Accessory { kind: AccessoryKind; name: string; unit: 'piece' | 'bag' | 'kg'; lengthMm?: number; bagKg?: number; priceThb: number }`
  - `interface ProductRules { jointMm?: number; sparePercent?: number; patterns?: PatternId[]; wastePercent?: Partial<Record<PatternId, number>>; accessories?: Accessory[] }`
  - `Product.rules?: ProductRules` · `Brand.accessories: Accessory[]` (แทน `adhesive`/`grout` เดิม) · `Brand.groutColors: GroutColor[]` (ย้ายมาจาก `grout.colors` เดิม)
  - `PLATFORM_DEFAULTS: Required<Pick<ProductRules,'sparePercent'|'wastePercent'>>` = spare 5 · waste: straight 10, offset-half 12, offset-third 12, offset-random 10, herringbone 18, basketweave 12, ทแยง (angle 45) +5 (ที่มา: miniwebtool ไทย / HomePro ในรายงาน)
  - `effectiveRules(p: Product, b: Brand): { jointMm: number; sparePercent: number; patterns: PatternId[]; wastePercent: Record<PatternId, number>; accessory(kind: AccessoryKind): Accessory | undefined }` — ลำดับ: สินค้า > แบรนด์ > ค่ากลาง · patterns = `allowedPatterns(tile)` ∩ `rules.patterns`
- ข้อมูลตัวอย่าง: ทุกแบรนด์มี adhesive (20 กก.) grout (1 กก.) skirting (เส้นยาว 2400 มม. ราคาจากงานวิจัย 95–199 บาท) transition (เส้น 900 มม.) · สินค้า 1 ตัวตั้ง `rules.sparePercent 7` และ 1 ตัวตั้ง `rules.patterns` ไม่รวมก้างปลา
- [ ] **Step 1: เทสต์** — `product rule beats brand beats platform` · `patterns intersect with what the tile allows` · Review Focus 5: `product without rules uses platform defaults` · validator: `flags spare outside 0-30`, `flags pattern the tile cannot do`
- [ ] **Step 2: fail** · **Step 3: implement + แก้ demo** · **Step 4: ผ่านทั้งชุด** (แก้ `estimate.ts`/`App.tsx` ที่ใช้ `brand.adhesive` ให้ใช้ `effectiveRules`) · **Step 5: Commit** `feat(catalog): brand and product rules`

### Task 6: ค่าแรงประมาณ

**Files:** Create `src/engine/labor.ts`, `src/engine/labor.test.ts`

**Interfaces:**
- Produces:
  - `type FloorState = 'flat' | 'uneven' | 'overlay' | 'remove'`
  - `interface LaborRate { id: string; thb: number; unit: 'm2' | 'm' | 'percent'; source: string; seen: string }` (`source` = ชื่อ+URL หรือ `'none'`)
  - `LABOR_RATES: Record<'lay'|'layLarge'|'screed'|'remove'|'waterproof'|'skirting'|'diagonal'|'herringbone', LaborRate>`
  - `interface LaborLine { id: string; qty: number; unit: 'm2' | 'm'; rateThb: number; costThb: number; source: string; seen: string }`
  - `estimateLabor(i: { areaM2: number; perimeterM: number; skirtingM: number; tile: TileSize; pattern: PatternId; angleDeg: number; floor: FloorState; wet: boolean }): LaborLine[]`
- ค่าที่มีแหล่งแล้ว (Thai Soung 2026 ในรายงาน): lay 425 บาท/ตร.ม. (กลางของ 400–450) · screed +100 (500–550 รวมปูนทราย) · layLarge +125 (ด้านยาว > 600 มม., กลางของ 50–200) · skirting 150 บาท/ม. (100–200)
- ค่าที่ต้องหาแหล่ง (Step 0): remove, waterproof, diagonal %, herringbone % — หาเว็บไทยปี 2025–2026 ด้วย WebFetch; ไม่เจอใช้ค่าเริ่ม remove 150/ตร.ม., waterproof 350/ตร.ม., diagonal 15%, herringbone 25% และ `source: 'none'`
- กฎ: uneven → บรรทัด screed · overlay → ไม่มี screed/remove · remove → บรรทัด remove + screed · wet → waterproof qty = areaM2 + perimeterM × 0.3 · lay คูณ (1 + %ลาย) เมื่อ herringbone หรือ angle 45
- [ ] **Step 0: หาแหล่ง 4 ค่า บันทึกใน `LABOR_RATES` พร้อม `seen`**
- [ ] **Step 1: เทสต์** — `flat floor has lay only` · `uneven adds screed` · `remove adds remove and screed` · `wet adds waterproof on floor plus 30 cm up the walls` (area 12, perimeter 14 → qty 16.2) · `herringbone raises lay rate` · `60x120 adds the large-tile rate` · `skirting line uses skirtingM`
- [ ] **Step 2: fail** · **Step 3: implement** · **Step 4: ผ่าน** · **Step 5: Commit** `feat(engine): labour estimate`

### Task 7: ใบสรุป 3 ก้อน (estimate v2) + โหมดใส่ ตร.ม.

**Files:** Modify `src/engine/estimate.ts`, `src/engine/estimate.test.ts`

**Interfaces:**
- Consumes: `FloorRegion`, `Layout`, `effectiveRules`, `estimateLabor`
- Produces:
  - `interface QuoteLine { id: string; qty: number; unit: string; priceThb: number; costThb: number; estimate: boolean; source?: string }`
  - `interface Quote { areaM2: number; byLayout: boolean; count?: TileCount; boxes: number; extraTiles: number; materials: QuoteLine[]; supplies: QuoteLine[]; labor: LaborLine[]; totals: { materials: number; supplies: number; labor: number; all: number }; vatIncluded: boolean }`
  - `quoteFromLayout(region: FloorRegion, layout: Layout, product: Product, brand: Brand, site: { floor: FloorState; wet: boolean }, opts: { jointMm: number; sparePercent: number; pattern: PatternId; angleDeg: number }): Quote`
  - `quoteFromArea(areaM2: number, perimeterM: number, product, brand, site, opts): Quote` — กล่อง = ceil(area × (1 + waste[pattern] (+5 ถ้า angle 45)) × (1 + spare) ÷ m2PerBox), `byLayout false`
- ของคู่: กาวเฉพาะ floor ≠ uneven/remove (ใช้ปูนทรายในค่าแรงแทน) · ยาแนวตามสูตรเดิม · บัว = ceil(skirtingMm ÷ lengthMm) เส้น · ตัวจบ = transitions × ceil(widthประตู ÷ lengthMm)
- [ ] **Step 1: เทสต์** — ตัวอย่าง 3.0×2.4 เดิมยังได้ 6 กล่อง · `uneven floor has no adhesive line` · `skirting pieces = ceil(skirting / 2400)` · `area mode 20 m2 60x60 straight spare 5% → ceil(20×1.10×1.05/1.44)=17 boxes` · `totals add up`
- [ ] **Step 2: fail** · **Step 3: implement** (ลบ `estimate()` เดิมเมื่อทุกที่เปลี่ยนมาใช้ใหม่) · **Step 4: ผ่าน** · **Step 5: Commit** `feat(engine): three-part quote and area mode`

### Task 8: โครงโปรเจกต์ + บันทึกในเครื่อง

**Files:** Create `src/project/model.ts`, `src/project/model.test.ts`, `src/project/storage.ts`

**Interfaces:**
- Produces (`model.ts`): `Project`, `Room` ตาม spec (shape 3 โหมด, obstacles, doors, site, finish) · `newProject(): Project` (1 ห้อง rect 4200×3400, สินค้าเริ่มต้นเดิม) · `roomRegion(room: Room): { region: FloorRegion } | { areaM2: number; perimeterM: number } | { error: string }` · `enterDetail(room: Room): Room` (parts → walls: corners = outer ของ union)
- `storage.ts`: `loadProject(s: Pick<Storage,'getItem'>): Project | null` · `saveProject(s: Pick<Storage,'setItem'>, p: Project): void` · key `pisa-floor:v1`
- [ ] **Step 1: เทสต์** — `roomRegion` ทั้ง 3 โหมด · `enterDetail keeps the same outline` · `save then load round-trips` (storage จำลองด้วย Map) · `corrupt JSON loads as null`
- [ ] **Step 2–5:** fail → implement → ผ่าน → Commit `feat(project): multi-room model and local save`

### Task 9: หน้าจอห้อง — รูปตั้งต้น, เพิ่มส่วนห้อง, ใส่ ตร.ม., พื้นเดิม

**Files:** Modify `src/App.tsx`, `src/ui/RoomStep.tsx`, `src/ui/DimOverlay.tsx`, `src/ui/DimEditor.tsx`, `src/text.ts`, `src/styles.css` · Create `src/ui/parse.ts`, `src/ui/parse.test.ts`

- state ของ App ย้ายไปใช้ `Project`/`Room` (Task 8) + `roomRegion` · บันทึกอัตโนมัติด้วย `saveProject`
- RoomStep: สลับ `รูปห้อง | วัดละเอียด | ใส่พื้นที่` · ชิป rect/L/U/T · ปุ่ม "เพิ่มส่วนห้อง" → แตะผนังบน 3D → ใส่กว้าง/ลึก/ระยะจากมุม · คำถาม "พื้นตอนนี้" 4 ตัวเลือก + สวิตช์ "ห้องเปียก"
- DimEditor: ปุ่ม −10 −1 +1 +10 ซม. · `parseLength(s: string): number | null` ("420"→4200 มม., "4.20"/"4,20"→4200, ค่า ≤0 หรือไม่ใช่ตัวเลข → null)
- ป้ายบน 3D: template → ค่า w,d,a,b · ส่วนที่เพิ่ม → กว้าง/ลึก · โหมด area → แสดงแผ่นตัวอย่างบนพื้นจัตุรัสที่พื้นที่เท่ากัน + ป้าย "คิดจากสูตร"
- [ ] **Step 1: เทสต์ `parse.test.ts`** (Review Focus 1: "0", "-5", "abc" → null · "4,20" → 4200 · "420" → 4200 · "4.2" → 4200)
- [ ] **Step 2–4:** fail → implement ทั้งหน้าจอ → `npx tsc --noEmit -p .` ผ่าน + `npx vitest run` ผ่าน
- [ ] **Step 5: ตรวจในเบราว์เซอร์ 360×780:** สลับ 3 โหมด · U และ T ป้ายครบไม่ทับ · เพิ่มส่วนห้องแล้วพื้นที่/ราคาเปลี่ยน · พิมพ์ "420" ได้ 4.20 ม. · console ไม่มี error
- [ ] **Step 6: Commit** `feat(ui): room templates, added parts, area mode, site questions`

### Task 10: หน้าจอวัดละเอียด

**Files:** Modify `src/ui/RoomStep.tsx`, `src/ui/DimOverlay.tsx` · Create `src/ui/CornerOverlay.tsx`

- เข้าโหมด: กล่องเตือน 1 ครั้ง (กลับโหมดง่ายไม่ได้) → `enterDetail` · ปุ่ม "เริ่มห้องใหม่" → `newProject().rooms[0].shape`
- ป้ายผนังทุกด้าน (แตะแก้ความยาว) · ป้ายองศาที่มุม (แตะแก้ ±1° ±5°) · ห้อง 4 มุม: ช่อง "เส้นทแยง" → `quadFromSides`; ผิด → ข้อความ + คงรูปเดิม · แถบเตือนเมื่อ `oppositeMismatchMm > 10` หรือ `gapMm > 10`
- [ ] **Step 1–3:** implement → tsc + vitest ผ่าน
- [ ] **Step 4: ตรวจในเบราว์เซอร์:** ห้องฉาก 4000×3000 → ใส่ทแยง 5050 → เห็นห้องเบี้ยวและคำเตือน · ทแยง 9000 → ข้อความผิด รูปไม่เปลี่ยน · แก้มุม L เป็น 95° → ห้องเปลี่ยน ราคาเปลี่ยน
- [ ] **Step 5: Commit** `feat(ui): detail measuring with walls, angles and diagonal`

### Task 11: เสา ตู้ ประตู บนหน้าจอและใน 3D

**Files:** Create `src/ui/ObstacleList.tsx` · Modify `src/ui/RoomStep.tsx`, `src/render/scene.ts`, `src/text.ts`

- ส่วน "ของในห้องและประตู" (พับไว้ ใช้ได้ทั้งสองโหมด): เพิ่มของ 5 ชนิด (กว้าง ลึก ระยะจากผนังซ้าย/หน้า สวิตช์ "ปูใต้") · เพิ่มประตู (เลือกผนัง ระยะ กว้าง 80 ซม. สวิตช์ "ห้องติดกันปูคนละวัสดุ")
- `FloorScene.setRoom(region: FloorRegion, obstacles: Obstacle[], doors: Door[])` — ของ = กล่องสีกลาง (เสาสูงถึงฝ้า, ตู้ 85 ซม., อ่าง 55 ซม., บันได 4 ขั้น) · ผนังเว้นช่องประตู · `setFloor` วาด `holes`/`extra` ของชิ้นด้วย `THREE.Shape.holes`
- [ ] **Step 1–3:** implement → tsc + vitest ผ่าน
- [ ] **Step 4: ตรวจในเบราว์เซอร์:** เสา 40×40 กลางห้อง → พื้นมีรู ชิ้นรอบเสาเป็นสีอำพันเมื่อเปิดดูชิ้นตัด · ประตู 80 → ผนังมีช่อง พื้นยื่นเข้าช่อง บัวลดลง
- [ ] **Step 5: Commit** `feat(ui): obstacles and doors`

### Task 12: ใบสรุป 3 ก้อน, ใบเสนอราคา, ขอให้ร้านติดต่อ

**Files:** Modify `src/ui/SummaryStep.tsx`, `src/ui/TileStep.tsx`, `src/App.tsx`, `src/text.ts`, `src/styles.css` · Create `src/ui/QuotePage.tsx`, `src/ui/ContactDealer.tsx`, `src/catalog/dealers.ts`

- SummaryStep: 3 ก้อน (`Quote.materials/supplies/labor`) · ป้าย "ประมาณ" + แหล่ง/วันที่ · บรรทัดที่ `source 'none'` → "ยังไม่มีแหล่งอ้างอิง" · VAT · หมายเหตุราคาตามร้าน · โหมด area ติดป้าย "คิดจากสูตร แม่นน้อยกว่าการวางจริง"
- ป้าย "ภาพจำลอง" บนภาพ 3D และการ์ดสินค้า
- QuotePage: หน้าพิมพ์ (`@media print`) · หัว Pisa + แบรนด์ · `FloorScene.snapshot()` 1 ภาพ · แปลนบน (SVG จาก layout ไฮไลต์ชิ้นตัด) · ขนาดห้อง · 3 ก้อน · รวม + VAT · หมายเหตุ · วันหมดอายุ = วันนี้ + 7 วัน · ปุ่ม "บันทึก/พิมพ์" = `window.print()`
- ContactDealer: จังหวัด → อำเภอ → ตัวแทนของแบรนด์ (`dealers.ts` ตัวอย่าง 6 ร้านสมมติ 3 จังหวัด) → ช่องยินยอม (ต้องติ๊กก่อน) → เบอร์/LINE → ข้อความ "ต้นแบบนี้ยังไม่ได้ส่งข้อมูลจริง" · ไม่มี network call
- [ ] **Step 1–3:** implement → tsc + vitest ผ่าน
- [ ] **Step 4: ตรวจในเบราว์เซอร์:** ยอดใบเสนอราคาตรงกับใบสรุป · หน้าพิมพ์มีครบ 7 อย่าง · ปุ่มส่งกดไม่ได้จนกว่าจะติ๊กยินยอม · ไม่มีคำขอออกเน็ตตอนกดส่ง (`read_network_requests`)
- [ ] **Step 5: Commit** `feat(ui): three-part summary, quote page and dealer contact`

### Task 13: คำไทยผ่าน Antigravity + ตรวจรอบสุดท้าย

**Files:** Modify `src/text.ts` · Create `docs/thai-words-review.md`

- [ ] **Step 1:** ดึงทุก key ใน `T` เป็นตาราง (key · คำ · อยู่ตรงไหน · หมายถึง · ความยาวสูงสุด) ลงไฟล์ชั่วคราว
- [ ] **Step 2:** `agy.exe -p` ตามวิธีใน vault `thai-ui-words-gemini-picks-not-claude` (ให้คะแนน 4 มุม: เจ้าของบ้าน · ช่างปูกระเบื้อง · เซลส์ร้านวัสดุ · คนเขียนข้อความแอป → บรรณาธิการเลือก → ทดสอบปิดตา) · Claude ตรวจเฉพาะเรื่องวัดได้ (ความหมายเพี้ยน · ยาวเกินช่อง · ตัวแปรหาย · สองความหมายคำเดียว)
- [ ] **Step 3:** แก้ `text.ts` ตามผล · บันทึกตารางเก่า→ใหม่ใน `docs/thai-words-review.md`
- [ ] **Step 4: ตรวจทั้งระบบ:** `npx vitest run` · `npm run build` · เบราว์เซอร์ 360×780 ไล่ทุกขั้น · วัดที่กด ≥ 48 และตัวหนังสือ ≥ 13 ด้วยสคริปต์แบบรอบที่แล้ว · console ไม่มี error
- [ ] **Step 5: Commit** `chore: Thai on-screen words reviewed via Antigravity` + อัปเดต `CLAUDE.md`/`backlog.md`
