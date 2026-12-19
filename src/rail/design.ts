/*
 * A rail as designed in Pisa, and a rail placed on the plan (spec 2026-12-19 stair-balcony §5). The design's
 * fields carry Pisa's own names, so that nothing is translated once this page is part of that app. What is placed
 * has its shape and lengths of its own: the design gives them first, then the customer sets them here.
 * No DOM; lengths in cm, as Pisa asks for them.
 */

export type StairRailShape = 'I_STAIR' | 'L_STAIR' | 'U_STAIR' | 'U_STEP' | 'OPEN_WELL';
export type BalconyRailShape = 'STRAIGHT' | 'L_SHAPE' | 'U_SHAPE';
export type RailShape = StairRailShape | BalconyRailShape;
export type RailKind = 'stair' | 'balcony';
export const STAIR_RAILS: StairRailShape[] = ['I_STAIR', 'L_STAIR', 'U_STAIR', 'U_STEP', 'OPEN_WELL'];
export const BALCONY_RAILS: BalconyRailShape[] = ['STRAIGHT', 'L_SHAPE', 'U_SHAPE'];
export const shapesOf = (k: RailKind): RailShape[] => (k === 'stair' ? STAIR_RAILS : BALCONY_RAILS);

export interface RailPattern {
  id: string;
  usePlat?: boolean;
  [k: string]: unknown;
}

/** How a rail looks: everything of a design but its shape and lengths. */
export interface RailLook {
  spec: '10' | '12';
  handrail: string;
  pillarSize: '2' | '3';
  /** Posts on a balcony (Pisa's "จำนวนเสา"); unset: one at every end and corner. */
  pillarCount?: number;
  postCap: 'NONE' | 'ROUND' | 'SMOOTH' | 'SQUARE';
  upgradeMode: 'NONE' | 'FULL' | 'MIX';
  upgradeCode?: string;
  midUpgradeCode?: string;
  patterns: RailPattern[];
  colors: { topRail: string; botRail: string; picket: string; post: string };
  designMode: 'prefab' | 'welding';
}

export interface RailDesign extends RailLook {
  id: string;
  name: string;
  /** ISO date. */
  savedAt: string;
  image?: string;
  itemType: RailKind;
  shape: RailShape;
  lengths: number[];
  /** Runs left with no pickets (by run). */
  skipPicket?: boolean[];
  /** Pisa's own record whole, for what is not used yet. */
  raw?: unknown;
}

/** A stair on the plan. Its way round: `rot` quarter turns counter-clockwise (0: its first flight climbs towards +x). */
export interface PlacedStair {
  shape: StairRailShape;
  lengths: number[];
  look: RailLook;
  /** The design its look came from. */
  designId?: string;
  name?: string;
  skipPicket?: boolean[];
  widthMm: number;
  turn: 'RIGHT' | 'LEFT';
  rot: 0 | 1 | 2 | 3;
}

/** A balcony's rail: its floor is worked out from it (rail/balcony.ts). */
export interface PlacedBalcony {
  shape: BalconyRailShape;
  lengths: number[];
  look: RailLook;
  designId?: string;
  name?: string;
  skipPicket?: boolean[];
  /** A straight one's depth; the others' comes from their sides. */
  depthMm: number;
  mirrored: boolean;
}

/** Pisa's handrails, each with the bar thicknesses it is made in (vendor/railSystem parts and rail3). */
export const HANDRAILS: Record<string, ('10' | '12')[]> = {
  H4: ['10', '12'], H6: ['12'], H22: ['10', '12'], BL: ['10', '12'], '3BL': ['10', '12'], '3H22': ['10', '12'], '3H4': ['10', '12'], '3H6': ['12'],
};

/** A run may be this long (cm), as Pisa lets it be typed. */
export const RUN_CM = { min: 10, max: 2000 } as const;
export const runsOf = (s: RailShape): number => (s === 'I_STAIR' || s === 'STRAIGHT' ? 1 : s === 'L_STAIR' || s === 'L_SHAPE' ? 2 : 3);
/** What a shape starts with: Pisa's 200 cm a run; a landing's run as a house has it, not two metres of it. */
export const startLengths = (s: RailShape): number[] => (s === 'U_STAIR' || s === 'U_STEP' ? [200, 34, 200] : s === 'OPEN_WELL' ? [200, 100, 200] : Array.from({ length: runsOf(s) }, (_, i) => (s === 'U_SHAPE' ? [120, 300, 120][i] : s === 'L_SHAPE' ? [300, 120][i] : s === 'STRAIGHT' ? 300 : 200)));

/** The rail a shape starts with (Tai 2026-12-11: "เอาลายนี้สีนี้เลย"): round pickets between ovals, black with sahara. */
export const STANDARD_LOOK: RailLook = {
  spec: '12', handrail: 'H4', pillarSize: '3', postCap: 'NONE', upgradeMode: 'NONE', designMode: 'prefab',
  patterns: [{ id: 'KN-003RD' }, { id: 'KN-75DLE', usePlat: true }],
  colors: { topRail: 'SAHARA', botRail: 'BLACK', picket: 'P_B_SAHARA', post: 'S_BLACK' },
};
export const lookOf = (d: RailLook): RailLook => ({
  spec: d.spec, handrail: d.handrail, pillarSize: d.pillarSize, pillarCount: d.pillarCount, postCap: d.postCap, upgradeMode: d.upgradeMode,
  upgradeCode: d.upgradeCode, midUpgradeCode: d.midUpgradeCode, patterns: d.patterns, colors: d.colors, designMode: d.designMode,
});

const str = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
export function validLook(v: unknown): v is RailLook {
  const d = v as RailLook;
  return (
    !!d && str(d.handrail) && !!HANDRAILS[d.handrail]?.includes(d.spec) && (d.pillarSize === '2' || d.pillarSize === '3') &&
    (d.pillarCount === undefined || (Number.isInteger(d.pillarCount) && d.pillarCount >= 0 && d.pillarCount <= 4)) &&
    ['NONE', 'ROUND', 'SMOOTH', 'SQUARE'].includes(d.postCap) && ['NONE', 'FULL', 'MIX'].includes(d.upgradeMode) &&
    Array.isArray(d.patterns) && d.patterns.every((p) => str(p?.id)) && !!d.colors && [d.colors.topRail, d.colors.botRail, d.colors.picket, d.colors.post].every(str) &&
    (d.designMode === 'prefab' || d.designMode === 'welding')
  );
}
export const validLengths = (shape: RailShape, l: unknown): l is number[] =>
  Array.isArray(l) && l.length === runsOf(shape) && l.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= RUN_CM.min && n <= RUN_CM.max);
/** A design this page can draw; any other stays out of the list. */
export function validDesign(v: unknown): v is RailDesign {
  const d = v as RailDesign;
  return !!d && str(d.id) && str(d.name) && str(d.savedAt) && (d.itemType === 'stair' || d.itemType === 'balcony') && shapesOf(d.itemType).includes(d.shape) && validLengths(d.shape, d.lengths) && validLook(d);
}
export const STAIR_WIDTH_MM = { min: 800, max: 2000, start: 1000 } as const;
export const BALCONY_DEPTH_RANGE_MM = { min: 600, max: 4000, start: 1500 } as const;
export function validPlacedStair(v: unknown): v is PlacedStair {
  const p = v as PlacedStair;
  return !!p && STAIR_RAILS.includes(p.shape) && validLengths(p.shape, p.lengths) && validLook(p.look) && p.widthMm >= STAIR_WIDTH_MM.min && p.widthMm <= STAIR_WIDTH_MM.max && (p.turn === 'RIGHT' || p.turn === 'LEFT') && [0, 1, 2, 3].includes(p.rot);
}
export function validPlacedBalcony(v: unknown): v is PlacedBalcony {
  const p = v as PlacedBalcony;
  return !!p && BALCONY_RAILS.includes(p.shape) && validLengths(p.shape, p.lengths) && validLook(p.look) && p.depthMm >= BALCONY_DEPTH_RANGE_MM.min && p.depthMm <= BALCONY_DEPTH_RANGE_MM.max && typeof p.mirrored === 'boolean';
}

/** A shape as it starts, in the standard rail; or a design's own shape, lengths and look: what is put on the plan. */
export const stairOfShape = (shape: StairRailShape, look: RailLook = STANDARD_LOOK): PlacedStair => ({ shape, lengths: startLengths(shape), look, widthMm: STAIR_WIDTH_MM.start, turn: 'RIGHT', rot: 0 });
export const balconyOfShape = (shape: BalconyRailShape, look: RailLook = STANDARD_LOOK): PlacedBalcony => ({ shape, lengths: startLengths(shape), look, depthMm: BALCONY_DEPTH_RANGE_MM.start, mirrored: false });
const named = (d: RailDesign) => ({ lengths: d.lengths, look: lookOf(d), designId: d.id, name: d.name, skipPicket: d.skipPicket });
export const placedFrom = (d: RailDesign): PlacedStair | PlacedBalcony =>
  d.itemType === 'stair' ? { ...stairOfShape(d.shape as StairRailShape), ...named(d) } : { ...balconyOfShape(d.shape as BalconyRailShape), ...named(d) };
/** A placed rail as a design, for the designer to open: its shape and the lengths set here. */
export const designFrom = (p: PlacedStair | PlacedBalcony, now: string, name: string): RailDesign => ({
  ...p.look, id: p.designId ?? `d-${now}`, name: p.name ?? name, savedAt: now, itemType: 'rot' in p ? 'stair' : 'balcony', shape: p.shape, lengths: p.lengths, skipPicket: p.skipPicket,
});
/** A piece on the plan taking a design: its look alone (imported onto it), or its shape and lengths too (back from the designer). Its place, width and way round stay. */
export function withDesign<P extends PlacedStair | PlacedBalcony>(p: P, d: RailDesign, lookOnly: boolean): P {
  const { lengths, look, designId, name, skipPicket } = named(d);
  return { ...p, look, designId, name, ...(lookOnly ? {} : { shape: d.shape, lengths, skipPicket }) };
}
