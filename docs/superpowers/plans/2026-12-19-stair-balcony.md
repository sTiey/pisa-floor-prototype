# Stair and balcony step — implementation plan

> **For agentic workers:** implemented inline in the session (Tai 2026-12-19: "อนุมัติ เริ่มเลย"); superpowers:executing-plans. Steps use checkboxes.

**Goal:** step 2 of the floor-and-wall designer: choose a stair or balcony shape, set every run's length, place it, with its rail's look taken from a Pisa design; seen at eye level in the finished room in the quote.

**Architecture:** what is placed keeps `shape + lengths + look`. Post positions are linear in the lengths (measured 2026-12-19, error 0), so a small table made from the locked calculators gives them at once to the engine (steps, footprint, balcony floor); the calculators themselves are loaded only to draw the rail, with the same shape and lengths. Designs come through one adapter (`src/rail/source.ts`), a mock page until the port into Pisa.

**Tech stack:** React 19, TypeScript, three r187, vitest. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-19-stair-balcony-design.md`

## Global constraints

- `src/vendor/railSystem` is never edited (Tai's locked system); rail pitch 32.71°; run lengths 10–2,000 cm.
- No price of a rail anywhere; none of any kind before the price step. Quote: rails shown, "ยอดนี้ยังไม่รวมราว".
- Words in `src/text.ts`; CSS tokens only; old plans open as they were.
- Heavy jobs: `taskpolicy -c utility`, vitest `--maxWorkers=2`, one at a time.

## Review focus

1. A run typed so long that the stair no longer fits: stops at the largest that fits and says it; nothing overlaps a wall.
2. A U with a middle run under 14 cm: no negative well, no overlapping treads drawn twice.
3. A design naming a part with no model file: rail still drawn whole, the note shown.
4. Back from the designer with the plan changed in another tab, or with nothing: the plan is not lost.
5. A placed balcony when its house wall is dragged shorter: the wall stops at the balcony's width.

### Task 1: The eye-level picture (Tai looks first)
**Files:** `src/render/eyeShot.ts` (+test), `src/render/scene.ts`
**Produces:** `eyeOf(target: {a: Pt; b: Pt; topM: number}, room: PlanRoom, plan: Plan): { from: Pt; to: Pt; toM: number }` (where a person stands, 1.5 m up, inside the room, seeing the rail's longest side); `FloorScene.eyeShot(kind, id): Promise<string | null>`
- [ ] Test: the eye is inside the room, 40 cm off walls and off every obstacle, for a stair against any wall and a balcony off any wall
- [ ] The full room on the main camera (layer UNSEEN), ceiling cut over the stair, the shaft above it, sky outside; a still of one stair, one balcony; **show Tai**

### Task 2: Posts table and shapes
**Files:** `scripts/rail-posts.test.ts`-style generator → `src/rail/posts.json`; `src/rail/{design,posts,stairBody,balcony}.ts` + tests
**Produces:** `postsOf(shape, look, lengthsCm): Post[]` (mm, first post at the origin) · `stairFrom(p: PlacedStair): StairPlan` for five shapes · `balconySize(p: PlacedBalcony): { w: number; d: number; open: boolean[] }` · `validDesign(x): x is RailDesign`
- [ ] Table equals the calculators within 1 mm on random lengths, every shape and rail
- [ ] Five shapes × random lengths: end and landing posts within 3 cm of a tread or landing; risers ≤ 200 mm, equal in a flight; footprint = union of steps; U middle < 14 cm → well 0; U_STEP landing split by the posts' difference
- [ ] Balcony width = front posts + 140 mm; sides without a rail → wing wall

### Task 3: The rail drawn from a design
**Files:** `src/render/pisaRailBuild.ts`, `pisaRail.ts`, `scripts/sync-rail-parts.mjs`, `public/rail/*`
- [ ] `buildRail(shape, lengths, look)`; pieces = `buildSet`'s, mid-posts cut to the tread; a missing part → `KN-003RD` / the plain post, and `missingParts(look): string[]`
- [ ] Frame parts for all 14 rails from the Drive folder, Draco over 3 MB; colours by `colors.json`

### Task 4: On the plan
**Files:** `src/engine/types.ts`, `src/plan/{types,place,edit,adjacency,storage,balcony,stairs}.ts` + tests, `src/plan/planFuzz.test.ts`
- [ ] `placeStair`, `placeBalcony`, `setRun(plan, id, i, cm) → { plan, maxCm? }`, move, turn, mirror, change shape, change look; room edits stop where the rail still fits; `FUZZ=4000`

### Task 5: Step 2 on screen
**Files:** `src/ui/steps.ts`, `src/ui/RailSheet.tsx`, `src/App.tsx`, `src/render/annotations.ts`, `src/text.ts`, `src/styles.css`, `tapTarget.ts`
- [ ] Tray, sheet (shapes, my designs), amber spots, lengths on the plan and in 3D with the keypad, card tools, no prices; 360/390/1280

### Task 6: To the designer and back
**Files:** `src/rail/{source,samples}.ts` + test, `rail-mock.html`, `src/rail/mock.tsx`
- [ ] Eight samples; a real page load out and back; only the piece being edited changes; empty-handed → same plan; one undo after coming back

### Task 7: Quote
**Files:** `src/ui/{QuotePage,SummaryStep}.tsx`, `src/render/scene.ts`
- [ ] Rail cards with the eye-level picture, shape, runs, rail, pickets, colours; the "not in this total" note; plans without rails unchanged

### Task 8: Whole check
- [ ] Full suite, `FUZZ=4000`, tap audit with the new step, independent UX review, then Tai
