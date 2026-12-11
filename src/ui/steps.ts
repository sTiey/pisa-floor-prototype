/**
 * The steps, in order (Tai 2026-12-10: five, not three): the plan · the extras put on it (stairs, a
 * balcony) · a tile for each room · each floor's pattern · the price. Named, so a step added or moved is
 * one line here, not every `step === 1` in the app.
 */
export const STEP = { plan: 0, extras: 1, tile: 2, pattern: 3, price: 4 } as const;
export type Step = (typeof STEP)[keyof typeof STEP];
/** The steps that change the plan itself (its rooms and what stands in them): undo belongs to these. */
export const editsPlan = (s: number) => s === STEP.plan || s === STEP.extras;
