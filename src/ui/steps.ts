/**
 * The steps, in order (Tai 2026-12-10: five, not three): the plan · the extras put on it (stairs, a
 * balcony) · a tile for each room · each floor's pattern · the price. Named, so a step added or moved is
 * one line here, not every `step === 1` in the app. The walls have two of their own after the floor's
 * (Tai 2026-12-19: "two steps, like the floor"): a tile for each wall · its pattern.
 */
export const STEP = { plan: 0, extras: 1, tile: 2, pattern: 3, wallTile: 4, wallPattern: 5, price: 6 } as const;
export type Step = (typeof STEP)[keyof typeof STEP];
/** The steps that change the plan itself (its rooms and what stands in them): undo belongs to these. */
export const editsPlan = (s: number) => s === STEP.plan || s === STEP.extras;
/** The steps the walls are tiled on: they stand up there, and a tap picks one. */
export const onWalls = (s: number) => s === STEP.wallTile || s === STEP.wallPattern;

/**
 * The extras step (stairs, balcony, doors) is off for the first release (meeting 2026-12-11: floor first, walls
 * and extras in a later phase; rails and stairs come next). Its code stays: true brings the step back.
 */
export const SHOW_EXTRAS = false;
/** The steps on screen, in order. */
export const STEPS_SHOWN: readonly Step[] = [STEP.plan, ...(SHOW_EXTRAS ? [STEP.extras] : []), STEP.tile, STEP.pattern, STEP.wallTile, STEP.wallPattern, STEP.price];
/** The step after (or before) this one on screen; the last (first) stays. */
export const stepAfter = (s: number): Step => STEPS_SHOWN[Math.min(STEPS_SHOWN.length - 1, STEPS_SHOWN.indexOf(s as Step) + 1)];
export const stepBefore = (s: number): Step => STEPS_SHOWN[Math.max(0, STEPS_SHOWN.indexOf(s as Step) - 1)];

/**
 * The pattern close-up stays put when the sheet under it grows or shrinks by a few lines (a hint going, a
 * warning coming with a pattern): tried patterns one after another, the view zoomed in and out (Tai 2026-12-11).
 */
export const SHEET_LINES_PX = 64;
