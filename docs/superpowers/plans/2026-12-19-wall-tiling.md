# Wall Tiling Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A customer taps a wall of a drawn room, picks a tile and a pattern, sees it laid tile by tile in 3D, and gets it in the same quote as the floor.

**Architecture:** A wall is unrolled into a flat `FloorRegion` (x left to right as seen from the room, y up) with its doors and windows cut out, and laid by the floor's own `layoutRoom`. The same layout is drawn (a rotation onto the wall) and counted. Wall tiles live on the room by outline edge and are matched to edges again after each plan edit.

**Tech Stack:** TypeScript, React 19, three r187, clipper2-ts, vitest, node:sqlite.

**Spec:** `docs/superpowers/specs/2026-12-19-wall-tiling-design.md` (approved 2026-12-19) · research `docs/research/2026-12-19-wall-tile-patterns.md`

## Global Constraints

- Work only on branch `wall-tiling` in its worktree. `main` and the demo's `data/backoffice.db` stay untouched until ไท้ says it passes.
- Drawing and numbers come from one layout. A plan with no wall tile gives exactly today's numbers and today's floor screens.
- Every on-screen word in `src/text.ts`; every colour, size, radius and duration in CSS a token (`styleTokens.test.ts`).
- No real brand name or picture in the demo catalogue.
- Heavy commands: `taskpolicy -c utility`, vitest `--maxWorkers=2`, one at a time. Full suite, tap-audit and `FUZZ=4000` once, when ไท้ says it passes; per task run only that task's test files and `tsc`.
- Values: ceiling 2600 mm (2200–4000) · inner door 2000, Pisa door 2061 · half wall 1200 · counter from 850, 600 high · least band 100 · half-offset warning over 381 mm on walls · wall spare 5 % · trim 2000 mm, ฿128.

## Review Focus

1. A room edge split or dragged into a step after its wall was tiled: the tile stays on the right walls (Task 2).
2. Undo on the plan step after tiling walls: tiles follow the old shape's edges (Task 2).
3. A wall shorter than one tile, or almost all door: lays cut pieces or none, never throws (Task 1).
4. Both sides of one inner wall tiled differently: each room sees its own (Task 3).
5. A saved plan opened in a shop without that wall tile: the wall is painted again, the floor kept (Task 2).

## File Structure

- `src/plan/angle.ts` — `angleFor` (moved out of `ui/PatternStep.tsx`, re-exported there)
- `src/plan/walls.ts` — faces of a room, bands, regions, setting out, groups (no DOM)
- `src/plan/wallEdit.ts` — put/take/copy wall tiles, match them to edges after an edit (no DOM)
- `src/render/wallTiles.ts` — where a face stands in 3D, its pieces' matrices and clip planes
- `src/ui/wallCards.ts` — the wall pattern cards (pattern + direction) and which show
- `src/ui/WallTools.tsx` — the row over the strip: whole room · height · door/window
- Modified: `engine/layout.ts`, `plan/{types,edit,look,storage,progress,quote}.ts`, `render/scene.ts`, `ui/{steps,tapTarget,shop,ShopSheet,Viewer,PatternStep,QuotePage,SummaryStep}`, `App.tsx`, `catalog/{types,demo,formula}.ts`, `server/{repo,schema}.ts`

---

### Task 1: Walls unrolled, set out and laid

**Files:** create `src/plan/angle.ts`, `src/plan/walls.ts`, `src/plan/walls.test.ts`; modify `src/engine/types.ts`, `src/engine/layout.ts`, `src/plan/types.ts`, `src/ui/PatternStep.tsx`

**Interfaces — produces:**
```ts
// engine/types.ts: LayoutParams.origin?: Pt   (a joint corner; set, `start` is not used)
// plan/types.ts
interface WallTile { edge: number; fromMm: number; toMm: number | null; band?: 'half' | 'counter'; finish: Finish }
PlanRoom.walls?: WallTile[]; Plan.ceilingMm?: number
const CEILING_MM = 2600, DOOR_H_MM = 2000, PISA_DOOR_H_MM = 2061; ceilingOf(plan): number
// plan/walls.ts
interface WallFace { id: string; roomId: string; edges: number[]; a: Pt; b: Pt; t: Pt; normal: Pt; len: number;
  solid: [number, number][]; cuts: { x0: number; x1: number; y0: number; y1: number }[] }  // x from b, left to right from inside
interface Band { from: number; to: number }
interface WallPart { face: WallFace; band: Band; region: FloorRegion; tile: WallTile }
interface WallGroup { key: string; roomId: string; finish: Finish; parts: WallPart[]; areaMm2: number }
wallFaces(plan, room): WallFace[]; faceOfEdge(faces, edge): WallFace | undefined
bandOf(t: WallTile, ceiling: number, tile: TileSize): Band | null
wallOrigin(f: Finish, tile: TileSize, len: number, band: Band, ceiling: number): Pt
wallGroups(plan, tileOf: (productId: string) => TileSize): WallGroup[]
layWall(part: WallPart, tile: TileSize, ceiling: number): Layout
```

- [ ] Write `walls.test.ts` (room `box(0,0,4000,3000)`, ceiling 2600, 600×300 tile, joint 2): four faces of 4000/3000/4000/3000 · a split edge is one face with two edges · area = len × band less openings for: Pisa door (982 × 2061), inner door (800 × 2000), open gap (width × 2600), window of 2 sashes ((1600−160) × 935) · a 600 mm cabinet flush to the wall takes 600 × 850 off, `tiledUnder` takes nothing · a balcony's open sides have no face
- [ ] Setting out tests: full wall, 300 rows: no row under 150 high; 400 rows (r = 188): bottom and top cuts equal (±1) and ≥ 200 · half wall 1200 snaps to 4 rows = 1206 with the top row full · counter 850 → bottom row full, 2 rows = 602 · end cuts of the base row ≥ half a tile · horizontal joints equal on all four walls
- [ ] Review Focus 3: faces of 300 mm with a door on them lay without throwing; Σ piece areas + joints ≤ region area, and no piece outside the region (every pattern in Task 6's table)
- [ ] Run: `taskpolicy -c utility npx vitest run src/plan/walls.test.ts --maxWorkers=2` → FAIL, then implement, → PASS
- [ ] Run `src/engine src/plan/floors.test.ts` the same way → PASS unchanged; commit `feat(walls): walls unrolled, set out and laid`

Setting out (spec §6), `J` joint, `R` = course + J, `H = to − from`: from the floor to the ceiling: first row full at the floor if the top cut `H mod R` is 0 or ≥ half a course, else `c = (H − J − (n−1)R) / 2` at both ends with `n = floor(H / R)`; a band off the floor: full row at its bottom; from the floor short of the ceiling: full row at its top.

### Task 2: Wall tiles kept through edits, undo and saving

**Files:** create `src/plan/wallEdit.ts`, `src/plan/wallEdit.test.ts`; modify `plan/edit.ts`, `plan/look.ts`, `plan/storage.ts`, `plan/planFuzz.test.ts`

**Interfaces — produces:**
```ts
setWalls(plan, roomId, edges: number[], patch: Omit<WallTile, 'edge'> | null): Plan   // null = paint again
matchWalls(from: PlanRoom, to: PlanRoom): WallTile[] | undefined
carryWalls(before: Plan, rooms: PlanRoom[]): PlanRoom[]
```
Match: same number of edges facing the same ways → same indices; else each new edge takes the old edge on its side that overlaps it, nearest line first; an edge with none takes its neighbours' tile when both have the same.

- [ ] Tests: push, split, drag half out (step painted unless both neighbours match), unsplit, undo via `keepLook`, a shop without the tile (`keepTiles` drops the wall only), an old save without `walls` loads, a bad `walls` is refused, `onlyLook` true for a wall change
- [ ] Implement; add to `planFuzz`: every `walls[].edge` < outline length, at most one per edge
- [ ] Run `wallEdit`, `edit`, `look`, `storage`, `planFuzz` tests → PASS; commit `feat(walls): wall tiles follow their walls through edits and undo`

### Task 3: Tiles drawn on the walls

**Files:** create `src/render/wallTiles.ts`, `src/render/wallTiles.test.ts`; modify `render/scene.ts`, `ui/Viewer.tsx`

**Interfaces — produces:**
```ts
// wallTiles.ts
faceMatrix(face: WallFace): THREE.Matrix4            // (x, y, out of the wall) in metres → world
piecesOf(face: WallFace, walls: { a: Pt; b: Pt; T: number }[]): { wall: number; x0: number; x1: number }[]
// scene.ts
interface WallItem { key: string; part: WallPart; layout: Layout; product: Product; groutHex: string }
setWallTiles(items: WallItem[], showCuts: boolean): void
pickWall(x, y): { roomId: string; edge: number; dist: number } | null
setWallPick(roomId: string | null, edges: number[], face: boolean): void   // orange frame, kept standing, camera turned to it
```

- [ ] Tests for `faceMatrix` (x = 0 is the viewer's left, y up, thickness into the room, for all four sides) and `piecesOf` (own wall; the other room's wall)
- [ ] Split `addTiles` so the pieces' geometry and material serve both floor and wall; a wall mesh per wall piece with its own clip planes (top = the piece's height now, sides = its ends), updated where `updateWalls` sets heights; a full-height copy on layer `UNSEEN`; skirting on a side tiled from the floor hidden
- [ ] `WALL_H` → the plan's ceiling everywhere it stands for the room's height
- [ ] Look at it in the app at 4 camera sides; commit `feat(walls): wall tiles in 3D, stepping down with their wall`

### Task 4: The wall tile step — **ไท้ tries here**

**Files:** modify `ui/steps.ts`, `ui/tapTarget.ts` + test, `ui/shop.ts` + test, `ui/ShopSheet.tsx`, `catalog/demo.ts`, `App.tsx`, `styles.css`, `text.ts`; create `ui/WallTools.tsx`

**Interfaces — produces:** `STEP = { plan 0, extras 1, tile 2, pattern 3, wallTile 4, wallPattern 5, price 6 }` · `TapTarget` gains `{ kind: 'wall'; key: string }` (`roomId:edge`) · `ShopFilter.look` gains `'wall'` · `shopSections(products, side: UsedOn)`

- [ ] Tests: wall step: the wall when nearer than the floor, else the room; other steps never give a wall · floor shop shows no wall tile; wall shop opens on wall tiles, then wood, stone, plain; none sold → opens on wood
- [ ] Four demo wall tiles (made-up brands): 400×250 white gloss 10/box ฿289 · 600×300 beige marble 8/1.44 ฿899 · 600×300 blue 8/1.44 ฿719 · 600×300 white 8/1.44 ฿559
- [ ] Step: walls up, hint, tap → frame + camera + strip; choose → on the wall, strip gone; whole room on/off with put-back; ⦸; bar button `ข้าม` / next
- [ ] Check at 360, 390 and 1280 wide, every state; commit; **show ไท้ and stop**

### Task 5: Height, door and window on the wall

**Files:** `ui/WallTools.tsx`, `App.tsx`, `plan/place.ts`, `text.ts`
- [ ] Height sheet (full · half · counter · own from/to · room height) and the door/window button on one selected wall: placed in the middle of the free stretch nearest the wall's middle (`openingOn`, `windowOn`), dragged sideways, removed
- [ ] Tests: a door placed on a tiled wall lowers its area by the door; room height 2800 raises a full wall, not a half one; commit

### Task 6: The wall pattern step

**Files:** create `ui/wallCards.ts` + test; modify `plan/progress.ts` + test, `ui/PatternStep.tsx`, `App.tsx`
- [ ] `wallCards(product, allowed): { id: string; pattern: PatternId; dir: Dir }[]` exactly the spec §8 table; tests: 400×250 → 6, 600×300 → 9, 300×300 → 4 cards
- [ ] Progress: `unsetWalls(plan)`, `canPrice` waits for them, walls alone can be priced, all rooms bare passes the tile step
- [ ] Deck one set at a time, camera on the set's widest wall; half-offset warning over 381 mm; commit

### Task 7: Price and quote

**Files:** `plan/quote.ts` + test, `catalog/types.ts`, `ui/{SummaryStep,QuotePage}.tsx`, `render/scene.ts` (stills)
- [x] Tests: wall labour from the `wall-ceramic` set even for a floor tile · adhesive regardless of `floorState` · no skirting on a side tiled from the floor, kept on one tiled higher, none in a wet room · trim = outside corners + top edges, whole 2 m lengths · offcuts shared across a set, boxes with the floor's same product · a plan with no wall tile equals today's quote (`toEqual` against the quote before)
- [x] Price sheet block per set, quote cards/rows/plan lines/notes, room stills from the side showing most wall tile; commit

### Task 8: Shops and back office

**Files:** `server/{schema,repo,seed}.ts` + tests, `catalog/formula.ts`, admin supplies, `scripts/shop-shots.mjs`
- [x] (all wall finishes, not tiles alone: spec section 15) Catalogue sends wall tiles; migration: wall spare 15 → 5 only where untouched, trim added to each shop's supplies; run twice = no change; shop card pictures; commit

### Task 9: Whole check
- [ ] When ไท้ says it passes: full suite, `FUZZ=4000`, tap-audit with the wall steps, tap-gestures, independent UX review, CLAUDE.md, then ask ไท้ about merging
