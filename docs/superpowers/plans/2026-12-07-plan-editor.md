# ตัวแก้แปลน (plan editor) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** แปลนหนึ่งชั้นหลายห้อง สร้างจากกล่องสี่เหลี่ยมแล้วปรับด้วยลูกศรที่ขอบพื้น ห้องใช้ขอบร่วมพร้อมความหนาผนัง เลือกวัสดุต่อห้อง และได้ใบเสนอราคาใบเดียวทั้งยูนิต

**Architecture:** engine แปลนใหม่ใน `src/plan/` (ไม่มี DOM): ห้อง = รูปหลายเหลี่ยมมุมฉากของตัวเอง ความติดกันคำนวณจากรูปทรง การแก้รูปเป็นฟังก์ชันบริสุทธิ์ที่คืนแปลนใหม่ · พื้นของห้องที่วัสดุเดียวกันและต่อกันด้วยช่อง → รวมเป็นกลุ่มเดียวแล้วเรียก `buildRegion`/`layoutRoom` เดิม · ฉาก 3D และหน้าจอเปลี่ยนจากห้องเดียวเป็นหลายห้อง

**Tech Stack:** Vite 8 + React 19 + TypeScript 7 + three r187 + clipper2-ts + Vitest 5

**Spec:** `docs/superpowers/specs/2026-12-07-plan-editor-design.md`

## Global Constraints

- ไม่ commit เอง ไท้สั่ง commit เอง (memory `feedback-no-auto-commit-light-testing`) · งาน UI เช็กครั้งเดียวบนจอ 360 px พอ
- engine (`src/plan/`, `src/engine/`) ห้ามใช้ DOM
- หน่วยใน engine = มม. · ห้องทวนเข็ม · ขนาดห้อง = ด้านใน
- ความหนาผนัง: ภายใน 100 มม. · นอก 200 มม. (แก้ได้ต่อแปลน)
- กล่องตั้งต้น 4000 × 3000 มม. · ห้องใหม่ลึก 3000 กว้างตามขอบไม่เกิน 4000
- ลากดูดทีละ 10 มม. · ขอบสั้นสุด 300 มม. · มุมฉากเท่านั้น
- ย้อน/ทำซ้ำไม่เกิน 30 ขั้น
- ชื่อสำเร็จรูป: นั่งเล่น · นอน · ครัว · ห้องน้ำ · ระเบียง · ทางเดิน · ห้องน้ำ/ระเบียง `wet: true`
- คำไทยบนจอทุกคำอยู่ใน `src/text.ts` และผ่าน Antigravity (`agy -p`) ก่อนจบงาน
- กฎ 🔴 ใน CLAUDE.md: งานเรขาคณิตต้องผ่าน fuzz · ห้ามตัดแผ่นด้วย Sutherland–Hodgman ในผลสุดท้าย · ภาพ 3D กับตัวเลขมาจาก layout ชุดเดียวกัน
- เก็บในเครื่อง key ใหม่ `pisa-floor:v2` · อ่าน `pisa-floor:v1` แล้วแปลงครั้งเดียว

## Review Focus

1. ลากขอบร่วมจนห้องคู่เหลือขอบ < 300 มม. หรือรูปตัดกันเอง → ทั้งการลากถูกปฏิเสธ ทั้งสองห้องไม่เปลี่ยน
2. ช่อง (ประตู/ช่องเปิด) บนขอบที่สั้นลงหรือเลื่อนหลังลาก → ตำแหน่ง/กว้างถูกบีบให้อยู่บนขอบ · สองห้องไม่ติดกันแล้ว → ช่องถูกลบ ไม่ค้างลอย
3. เปลี่ยนวัสดุห้องหนึ่งในขั้น 2 → กลุ่มผืนต่อเนื่องคำนวณใหม่ (แยก/รวม) ตัวจบเกิด/หายตาม
4. ย้อนหลังลบห้อง → ห้องและช่องที่ติดห้องนั้นกลับมาครบ
5. ข้อมูล v1 ที่เป็นโหมดผนังเบี้ยวหรือโหมด ตร.ม. → แปลงเป็นห้องมุมฉากได้ ไม่พัง

---

### Task 1: โครงแปลน + เก็บในเครื่อง + แปลงข้อมูลเก่า

**Files:**
- Create: `src/plan/types.ts`, `src/plan/storage.ts`, `src/plan/migrate.ts`
- Test: `src/plan/storage.test.ts`

**Interfaces:**
- Consumes: `Project`, `roomOutline`, `newProject`, `Finish` จาก `src/project/model.ts` (ไม่ใช่ `Finish` ผิวใน `src/catalog/types.ts`) · `FloorState` จาก `src/engine/labor.ts` · ตัวตรวจแบบ `validRoom` ใน `src/project/storage.ts`
- Produces:
  - `type RoomPreset = 'living' | 'bed' | 'kitchen' | 'bath' | 'balcony' | 'hall'`
  - `interface PlanRoom { id: string; name: string; preset?: RoomPreset; poly: Polygon; obstacles: Obstacle[]; finish: Finish | null; site: { floor?: FloorState; wet: boolean }; level?: number }` (`level` เผื่อพื้นต่างระดับ ยังไม่ใช้)
  - `interface Opening { id: string; kind: 'door' | 'open'; roomA: string; edgeA: number; offsetMm: number; widthMm: number; roomB?: string }`
  - `interface Plan { version: 2; rooms: PlanRoom[]; openings: Opening[]; wallMm: { inner: number; outer: number }; floorState: FloorState }`
  - `newPlan(): Plan` (กล่อง 4000×3000 ชื่อ "ห้อง 1" finish ตั้งต้นเดียวกับ `newProject`)
  - `fromV1(p: Project): Plan` · `loadPlan(s: Storage): Plan | null` (อ่าน v2 ถ้าไม่มีอ่าน v1 แล้วแปลง) · `savePlan(s: Storage, p: Plan): void`
  - `orthogonalize(poly: Polygon): Polygon` (มุมใกล้ 90° → 90° ต่อขอบ ปัด 10 มม.)

- [ ] **Step 1: เขียนเทสต์ที่ต้องพัง** — `newPlan` ได้ห้องเดียวพื้นที่ 12 ตร.ม. · `fromV1` ของห้องสี่เหลี่ยม 4200×3400 + ประตูเดิม → ห้องเดียว + Opening ออกนอก (`roomB` ว่าง) · `fromV1` ของโหมดผนังที่มุม 92° → รูปมุมฉากทุกมุม · `fromV1` ของโหมด ตร.ม. 16 → กล่อง 4000×4000 · `loadPlan` บนที่เก็บที่มีแค่ v1 → แปลนที่แปลงแล้ว · ที่เก็บว่าง → `null` · JSON เสีย → `null`
- [ ] **Step 2:** `npx vitest run src/plan/storage.test.ts` → FAIL (ไม่มีโมดูล)
- [ ] **Step 3:** ทำ `types.ts`, `migrate.ts`, `storage.ts` (ตรวจรูปแปลนที่อ่านมาแบบเดียวกับ `validRoom` เดิม)
- [ ] **Step 4:** เทสต์เดิมผ่าน → PASS

### Task 2: แก้รูปห้องเดียว — ลากขอบ แบ่งขอบ รวมเอง

**Files:**
- Create: `src/plan/edit.ts`
- Test: `src/plan/edit.test.ts`

**Interfaces:**
- Consumes: `Plan`, `PlanRoom` (Task 1) · `tidy`, `splitPinches` จาก `src/engine/region.ts`
- Produces:
  - `pushEdge(plan: Plan, roomId: string, edge: number, dMm: number): Plan` (ปฏิเสธ = คืน `plan` ตัวเดิม `===`)
  - `splitEdge(plan: Plan, roomId: string, edge: number, atMm?: number): Plan` (ตั้งต้นกึ่งกลาง)
  - `moveSplit(plan: Plan, roomId: string, vertex: number, alongMm: number): Plan`
  - `edgeInfo(room: PlanRoom, edge: number): { a: Pt; b: Pt; len: number; normal: Pt }` (normal ชี้ออกนอกห้อง)

- [ ] **Step 1: เขียนเทสต์ที่ต้องพัง**
  - ลากขอบหน้าของกล่อง 4000×3000 ออก 500 → 4000×3500
  - ปัดเป็น 10 มม. (ลาก 123 → 120)
  - ลากจนขอบข้างเหลือ 200 → ปฏิเสธ (`toBe(plan)`)
  - แบ่งขอบหน้าที่กึ่งกลางแล้วลากครึ่งขวาออก 280 → รูป L 6 มุม พื้นที่ 12 + 2×0.28 ตร.ม.
  - ลากครึ่งนั้นกลับ −280 → กลับเป็น 4 มุม (รวมเอง)
  - `moveSplit` เลื่อนจุดแบ่งเกินปลายขอบ → บีบให้เหลือช่วงละ ≥ 300
- [ ] **Step 2:** รัน → FAIL
- [ ] **Step 3:** ทำ `edit.ts`: ลากช่วงหนึ่ง = เลื่อนสองปลายตามแนวตั้งฉาก · ถ้าขอบข้างเคียงแนวเดียวกัน แทรกขอบเชื่อมความยาว `|d|` · จบด้วย `tidy` · ปฏิเสธเมื่อขอบ < 300 หรือรูปแตะตัวเอง (`splitPinches` ได้ > 1 วง = แตะ)
- [ ] **Step 4:** PASS

### Task 3: หลายห้อง — ขอบร่วม ชน เพิ่ม ลบ

**Files:**
- Create: `src/plan/adjacency.ts`
- Modify: `src/plan/edit.ts`
- Test: `src/plan/adjacency.test.ts`

**Interfaces:**
- Consumes: Task 1–2
- Produces:
  - `interface Shared { a: { room: string; edge: number; from: number; to: number }; b: { room: string; edge: number; from: number; to: number } }` (ช่วงตามแนวขอบ มม. จากจุดเริ่มขอบ)
  - `adjacency(plan: Plan): Shared[]` (ขอบขนาน หันเข้าหากัน ห่าง `wallMm.inner ± 1` และซ้อนตามแนว)
  - `overlaps(plan: Plan): boolean` (ห้องสองห้องห่างกัน < ความหนาผนังภายใน)
  - `addRoom(plan: Plan, roomId: string, edge: number): Plan` · `removeRoom(plan: Plan, roomId: string): Plan`
  - `pushEdge` อัปเดต: ขอบร่วมทั้งเส้น → ขอบคู่ขยับเท่ากัน · ขอบไม่ร่วม → บีบ d ไม่ให้ `overlaps`
  - `cleanOpenings(plan: Plan): Plan` (บีบช่องให้อยู่บนขอบ · ช่องระหว่างห้องที่ไม่ติดกันแล้ว → ลบ) เรียกท้ายทุกฟังก์ชันแก้รูป

- [ ] **Step 1: เขียนเทสต์ที่ต้องพัง**
  - `addRoom` ที่ขอบขวาของกล่อง → ห้องใหม่ 3000×3000 ห่าง 100 · `adjacency` ได้ 1 คู่ช่วงยาว 3000
  - ลากขอบร่วม +500 → ห้องแรกกว้างขึ้น 500 ห้องสองแคบลง 500 ยังห่าง 100
  - ลากขอบร่วมจนห้องสองเหลือ < 300 → ปฏิเสธทั้งคู่
  - ลากขอบล่างของห้องสองไปชนห้องที่สามที่อยู่ด้านล่าง → หยุดที่ห่าง 100 (`overlaps` เป็นเท็จ)
  - `addRoom` ตรงที่เต็ม → คืนแปลนเดิม
  - `removeRoom` ห้องกลาง → ช่องที่ติดห้องนั้นหาย
  - Review Focus 2: ประตูกว้าง 800 ห่าง 2500 บนขอบที่หดเหลือ 3000 → ห่างเหลือ ≤ 2200
- [ ] **Step 2:** FAIL
- [ ] **Step 3:** ทำ
- [ ] **Step 4:** PASS

### Task 4: พื้นต่อกลุ่ม — ผืนต่อเนื่อง ส่วนแบ่งรายห้อง บัว ตัวจบ

**Files:**
- Create: `src/plan/floors.ts`
- Test: `src/plan/floors.test.ts`

**Interfaces:**
- Consumes: Task 1–3 · `buildRegion`, `layoutRoom`, `FloorRegion`, `Layout`, `Piece`
- Produces:
  - `interface FloorGroup { key: string; roomIds: string[]; finish: Finish; region: FloorRegion }`
  - `floorGroups(plan: Plan): FloorGroup[]` (ห้องที่ `finish` เท่ากันทุกช่อง และต่อกันด้วย Opening → union ห้อง + แผ่นเชื่อมผ่านผนังเต็มความหนาตรงช่อง · ช่องออกนอก/ต่างวัสดุ → ลิ้นครึ่งผนัง)
  - `roomShares(group: FloorGroup, layout: Layout, plan: Plan): Map<string, { areaMm2: number; pieces: Piece[] }>` (ชิ้นคร่อมรอยต่อ → ห้องที่ได้พื้นที่มากกว่า)
  - `roomSkirtingMm(plan: Plan, roomId: string): number` (รอบห้อง − ช่องของห้อง − ด้านตู้/อ่างที่ชิดผนัง)
  - `transitions(plan: Plan): { openingId: string; widthMm: number }[]` (ช่องที่สองฝั่งวัสดุต่างกัน หรือฝั่งหนึ่งไม่ปู)

- [ ] **Step 1: เขียนเทสต์ที่ต้องพัง**
  - สองห้องไม้เดียวกันมีช่องเปิด 900 → 1 กลุ่ม พื้นที่ = สองห้อง + 900×100
  - เปลี่ยนห้องสองเป็นกระเบื้องอื่น → 2 กลุ่ม `transitions` ได้ 1 ชิ้นกว้าง 900 (Review Focus 3)
  - ไม่มีช่อง → 2 กลุ่มแม้วัสดุเดียวกัน
  - ผลรวม `roomShares` = พื้นที่ชิ้นทั้งกลุ่ม
  - บัวสองห้องติดกันมีผนังกั้น 3000 ไม่มีช่อง → แต่ละห้องนับขอบนั้นของตัวเอง
- [ ] **Step 2:** FAIL
- [ ] **Step 3:** ทำ
- [ ] **Step 4:** PASS

### Task 5: ใบเสนอราคาทั้งยูนิต

**Files:**
- Create: `src/plan/quote.ts`
- Test: `src/plan/quote.test.ts`

**Interfaces:**
- Consumes: Task 4 · `quoteFromLayout(region, layout, product, brand, site, o: QuoteOptions)`, `Quote`, `QuoteLine` จาก `src/engine/estimate.ts` · `estimateLabor` จาก `src/engine/labor.ts` · สินค้าจาก `src/catalog/demo.ts`
- Produces:
  - `interface RoomQuote { roomId: string; name: string; areaM2: number; finish: Finish | null; labor: QuoteLine[]; skirtingM: number }`
  - `interface PlanQuote { rooms: RoomQuote[]; materials: QuoteLine[]; supplies: QuoteLine[]; labor: QuoteLine[]; totals: { materials: number; supplies: number; labor: number; all: number }; boxesByProduct: Record<string, number> }`
  - `planQuote(plan: Plan, layouts: Map<string, Layout>): PlanQuote` (กล่อง/กาว/ยาแนวรวมต่อสินค้า · ค่าแรงต่อห้องด้วย `site.floor ?? plan.floorState` และ `wet` · ตัวจบตาม `transitions`)

- [ ] **Step 1: เขียนเทสต์ที่ต้องพัง** — สองห้องไม้เดียวกันในกลุ่มเดียว → กล่องรวมไม่เกินผลรวมที่แยกห้องคิด · ห้องน้ำ `wet` → มีบรรทัดกันซึมเฉพาะห้องนั้น · ห้องที่ `finish: null` → ไม่มีบรรทัด · `floorState` ยูนิต = 'remove' แต่ห้องหนึ่ง override 'flat' → ค่ารื้อเฉพาะห้องอื่น
- [ ] **Step 2:** FAIL
- [ ] **Step 3:** ทำ (วัสดุ/กาว/ยาแนวจาก `quoteFromLayout` ต่อกลุ่ม · ค่าแรงเรียก `estimateLabor` ต่อห้องด้วยพื้นที่จาก `roomShares` และสภาพพื้นของห้องนั้น เพราะห้องในกลุ่มเดียวกันสภาพพื้นต่างกันได้)
- [ ] **Step 4:** PASS

### Task 6: fuzz แปลนหลายห้อง

**Files:**
- Create: `src/plan/planFuzz.test.ts`

**Interfaces:**
- Consumes: Task 1–5 · `drawnArea`, `regionShapes`, `pieceShapes` จาก `src/render/shapes.ts`

- [ ] **Step 1:** เขียนตัวสุ่มแปลน (seed): เริ่ม `newPlan` → สุ่ม `addRoom`/`pushEdge`/`splitEdge`/`moveSplit`/ใส่ช่อง/ของในห้อง/เปลี่ยนวัสดุ 5–25 ครั้ง แล้วตรวจ: `overlaps` เท็จ · ขอบร่วมห่าง 100 ± 1 · ทุกห้องมุมฉาก ไม่แตะตัวเอง ขอบ ≥ 300 · ต่อกลุ่ม: พื้นที่วาด = นับ · กระเบื้องไม่ล้นกลุ่ม ไม่เว้นเกินร่อง (วิธีเดียวกับ `roomFuzz.test.ts`) · ผลรวม `roomShares` = พื้นที่ชิ้นกลุ่ม · Review Focus 4: ย้อน (เก็บสถานะก่อนลบห้อง) → ห้องและช่องครบ
- [ ] **Step 2:** `npx vitest run src/plan/planFuzz.test.ts` → ถ้าพัง แก้ต้นเหตุใน Task 2–4 จนผ่าน · แล้วรัน `FUZZ=4000`

### Task 7: ฉาก 3D หลายห้อง

**Files:**
- Modify: `src/render/scene.ts`, `src/ui/Viewer.tsx`

**Interfaces:**
- Consumes: Task 1, 4
- Produces:
  - `FloorScene.setPlan(plan: Plan, groups: FloorGroup[]): void` (แผ่นฐานต่อห้อง · ผนังจากขอบห้องหันเข้าห้อง ผนังกั้นได้สองหน้าตามความหนา · ช่องเว้นผนัง ประตูมีทับหลัง)
  - `FloorScene.setFloors(items: { group: FloorGroup; layout: Layout; product: Product; groutHex: string }[], showCuts: boolean): void`
  - `FloorScene.setSelected(roomId: string | null)` (ขอบไฮไลต์) · `pickRoom(clientX: number, clientY: number): string | null`
  - กล้องจัดทั้งแปลน (`fitView` ด้วยกรอบรวม)

- [ ] **Step 1:** ทำ setPlan/setFloors แทน setRoom/setFloor (ย้ายของเดิมเป็นกรณีห้องเดียว) · exposure วัดจากสินค้าที่พื้นที่มากสุด
- [ ] **Step 2:** `npx tsc --noEmit` ผ่าน · fuzz ยังผ่าน

### Task 8: ขั้น 1 แปลน

**Files:**
- Create: `src/ui/EdgeHandles.tsx`, `src/ui/RoomNameSheet.tsx`, `src/plan/history.ts`
- Modify: `src/App.tsx`, `src/text.ts`, `src/styles.css`
- Test: `src/plan/history.test.ts`

**Interfaces:**
- Consumes: Task 2–3, 7
- Produces: `class History<T> { push(s: T): void; undo(): T | null; redo(): T | null; get canUndo(): boolean; get canRedo(): boolean }` (สูงสุด 30)

- [ ] **Step 1:** เทสต์ `History`: push 35 ครั้ง undo ได้ 30 · undo แล้ว push ใหม่ ล้าง redo → FAIL → ทำ → PASS
- [ ] **Step 2:** UI:
  - แตะพื้นเลือกห้อง
  - ลูกศรกลางขอบของห้องที่เลือก (≥ 48 px) ลากแล้วฉายตำแหน่งนิ้วลงพื้นตามแนว normal → `pushEdge` สด (ตัวเลขสด) ปล่อยแล้วเก็บเข้า History
  - แตะตัวเลขขอบ → Keypad → `pushEdge` ด้วยส่วนต่าง
  - แตะขอบ → แถบล่าง: แบ่งขอบ / เพิ่มห้องตรงนี้ / ประตู / ช่องเปิด
  - จุดแบ่งลากตามขอบได้ · แตะจุดแบ่ง → Keypad ระยะจากมุม → `moveSplit`
  - แถบล่างปกติ: ชื่อ (แตะ → `RoomNameSheet`) + พื้นที่ + เพิ่มของในห้อง + ลบห้อง
  - ย้อน/ทำซ้ำที่แถบบน
  - ผนังตั้งต้นปิดในขั้นนี้
- [ ] **Step 3:** เช็กครั้งเดียวที่ 360×780: สร้างแปลนคอนโดจาก log (นั่งเล่น+นอน+ทางเดิน · ครัว · ห้องน้ำ · ระเบียง) ได้โดยไม่ต้องกลับแปลน

### Task 9: ขั้น 2 วัสดุ + ขั้น 3 สรุป + ใบเสนอราคา

**Files:**
- Modify: `src/App.tsx`, `src/ui/SummaryStep.tsx`, `src/ui/QuotePage.tsx`, `src/text.ts`

- [ ] **Step 1:** ขั้นวัสดุ: แตะห้อง → แผ่นกระเบื้อง + ลาย (รวม TileStep/PatternStep) · "ใช้กับห้องที่เลือกด้วย" · สวิตช์ "ไม่ปูห้องนี้" · ผนังตั้งต้นเปิด
- [ ] **Step 2:** สรุป: สภาพพื้นยูนิต + แก้รายห้อง · หมวดต่อห้อง · ยอดรวมจาก `planQuote`
- [ ] **Step 3:** QuotePage: แปลนทั้งยูนิต ชื่อห้อง พื้นที่ ลายต่อห้อง ชิ้นตัดสีส้ม ตำแหน่งตัวจบ
- [ ] **Step 4:** เช็กครั้งเดียว: แปลนคอนโด ไม้ 2 ห้อง + กระเบื้อง 3 ห้อง → ตัวจบ 3 จุด · บัวผนังกั้นนับสองฝั่ง

### Task 10: เก็บกวาด + คำไทย

**Files:**
- Delete: `src/ui/ShapeSheet.tsx` และส่วนที่ไม่มีคนใช้ใน `src/ui/roomDims.ts`, `src/project/model.ts` (เก็บที่ `fromV1` ยังใช้)
- Modify: `src/text.ts`, `docs/thai-words-review.md`, `CLAUDE.md` (โครงโค้ด), `backlog.md`

- [ ] **Step 1:** ลบโค้ดที่ไม่มีคนใช้หลัง Task 8–9 (tsc + vitest ผ่าน)
- [ ] **Step 2:** ส่งคำใหม่ให้ Antigravity ตรวจ 4 มุม + ทดสอบปิดตา บันทึกรอบ 4 ใน `docs/thai-words-review.md`
- [ ] **Step 3:** `npx vitest run` + `FUZZ=4000` สองไฟล์ fuzz + `npm run build` ผ่าน · ไม่ commit (ไท้สั่งเอง)
