import { startLengths, type RailDesign, type RailLook, type RailShape } from './design';

/*
 * Designs as a customer would have made them in Pisa, one of each shape (spec 2026-12-19 stair-balcony §8): the four
 * kinds of handrail, Pisa's four colour themes, only pickets whose files are here. They stand in for the customer's
 * own until this page is part of the Pisa app (source.ts).
 */

const THEMES = {
  black: { topRail: 'BLACK', botRail: 'BLACK', picket: 'S_BLACK', post: 'S_BLACK' },
  blackSahara: { topRail: 'SAHARA', botRail: 'BLACK', picket: 'P_B_SAHARA', post: 'S_BLACK' },
  whitePink: { topRail: 'PINKGOLD', botRail: 'WHITE', picket: 'P_W_PINK', post: 'S_WHITE' },
  sahara: { topRail: 'SAHARA', botRail: 'SAHARA', picket: 'S_SAHARA', post: 'S_SAHARA' },
};
const PLAIN = [{ id: 'KN-003RD' }];
const OVAL = [{ id: 'KN-003RD' }, { id: 'KN-75DLE', usePlat: true }];

const make = (id: string, name: string, shape: RailShape, look: Pick<RailLook, 'handrail' | 'spec' | 'patterns' | 'colors'> & Partial<RailLook>, lengths = startLengths(shape)): RailDesign => ({
  id, name, savedAt: '2026-12-19T09:00:00.000Z', itemType: ['STRAIGHT', 'L_SHAPE', 'U_SHAPE'].includes(shape) ? 'balcony' : 'stair', shape, lengths,
  pillarSize: '3', postCap: 'NONE', upgradeMode: 'NONE', designMode: 'prefab', ...look,
});

export const SAMPLE_DESIGNS: RailDesign[] = [
  make('s-i', 'ตรง ดำล้วน', 'I_STAIR', { handrail: 'H4', spec: '12', patterns: PLAIN, colors: THEMES.black }, [330]),
  make('s-l', 'ตัว L ดำซาฮาร่า', 'L_STAIR', { handrail: 'H22', spec: '12', patterns: OVAL, colors: THEMES.blackSahara, postCap: 'ROUND' }, [180, 180]),
  make('s-u', 'ตัว U ขาวพิงค์โกลด์', 'U_STAIR', { handrail: 'BL', spec: '12', patterns: PLAIN, colors: THEMES.whitePink }, [200, 34, 200]),
  make('s-us', 'ตัว U ซาฮาร่า', 'U_STEP', { handrail: 'H6', spec: '12', patterns: OVAL, colors: THEMES.sahara, postCap: 'SQUARE' }, [190, 34, 190]),
  make('s-ow', 'โถงกลาง ดำซาฮาร่า', 'OPEN_WELL', { handrail: 'H4', spec: '10', patterns: PLAIN, colors: THEMES.blackSahara, pillarSize: '2' }, [160, 90, 160]),
  make('b-i', 'ตรง ขาวพิงค์โกลด์', 'STRAIGHT', { handrail: 'H22', spec: '12', patterns: OVAL, colors: THEMES.whitePink }, [280]),
  make('b-l', 'ตัว L ดำล้วน', 'L_SHAPE', { handrail: 'H6', spec: '12', patterns: PLAIN, colors: THEMES.black, postCap: 'SMOOTH' }, [280, 120]),
  make('b-u', 'ตัว U ดำซาฮาร่า', 'U_SHAPE', { handrail: 'H4', spec: '12', patterns: OVAL, colors: THEMES.blackSahara, designMode: 'welding' }, [120, 280, 120]),
];
