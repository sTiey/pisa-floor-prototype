import { describe, expect, test } from 'vitest';
import { segsOf } from '../render/pisaRailBuild';
import { BALCONY_RAILS, HANDRAILS, STAIR_RAILS, STANDARD_LOOK, startLengths, validDesign, type PlacedBalcony, type PlacedStair, type RailDesign, type RailLook } from './design';
import { balconyFloor } from './balcony';
import { hasPart, standsIn } from './parts';

const stair = (shape: (typeof STAIR_RAILS)[number], look: RailLook): PlacedStair => ({ shape, lengths: startLengths(shape), look, widthMm: 1000, turn: 'RIGHT', rot: 0 });
const balcony = (shape: (typeof BALCONY_RAILS)[number], look: RailLook): PlacedBalcony => ({ shape, lengths: startLengths(shape), look, depthMm: 1500, mirrored: false });
const codes = (r: PlacedStair | PlacedBalcony) => segsOf(r).flatMap((s) => s.parts.map((p) => p.code));

describe('a rail built from its design', () => {
  test('every handrail, bar and post on every shape has all its frame parts in this build', () => {
    for (const [handrail, specs] of Object.entries(HANDRAILS))
      for (const spec of specs)
        for (const pillarSize of ['2', '3'] as const)
          for (const postCap of ['NONE', 'ROUND', 'SMOOTH', 'SQUARE'] as const) {
            const look: RailLook = { ...STANDARD_LOOK, handrail, spec, pillarSize, postCap };
            for (const r of [...STAIR_RAILS.map((s) => stair(s, look)), ...BALCONY_RAILS.map((s) => balcony(s, look))]) {
              const c = codes(r);
              expect(c.every(hasPart)).toBe(true);
              // rails, joints and posts all there: nothing was left out for want of a file
              expect(c.some((x) => x.startsWith('KNM-')) && c.some((x) => x.startsWith('STC-')) && c.some((x) => x.startsWith('KN-')), `${handrail} ${spec} ${r.shape}`).toBe(true);
            }
          }
  });
  test('pickets with no file: the plain one in their place, and it is said', () => {
    const look: RailLook = { ...STANDARD_LOOK, patterns: [{ id: 'KN-PS103' }, { id: 'KN-013' }] };
    expect(standsIn(look, 'balcony')).toBe(true);
    expect(standsIn(STANDARD_LOOK, 'stair')).toBe(false);
    expect(codes(balcony('U_SHAPE', look)).filter((c) => c.startsWith('KN-')).every((c) => c === 'KN-003RD')).toBe(true);
    expect(standsIn({ ...STANDARD_LOOK, upgradeMode: 'FULL', upgradeCode: 'UG-S2' }, 'stair')).toBe(true);
  });
  test("a balcony's posts stand where its floor says, each shape, either way round", () => {
    for (const shape of BALCONY_RAILS)
      for (const n of [undefined, 0, 1, 2, 3, 4])
        for (const mirrored of [false, true]) {
          const r = { ...balcony(shape, { ...STANDARD_LOOK, pillarCount: n }), mirrored, lengths: shape === 'U_SHAPE' ? [90, 310, 140] : startLengths(shape) };
          const f = balconyFloor(r), m = mirrored ? -1 : 1;
          const at = segsOf(r).flatMap((s) => s.parts).filter((p) => /^post_/.test(p.pieceId)).map((p) => [f.origin.x + m * p.pos[0] * 1000, f.origin.y - p.pos[2] * 1000]);
          for (const [x, y] of at) {
            expect(x >= 60 && x <= f.w - 60 && y >= 60 && y <= f.d - 60, `${shape} ${n} ${x},${y} of ${f.w}x${f.d}`).toBe(true);
            expect(Math.min(...f.posts.map((p) => Math.hypot(p.x - x, p.y - y))), `${shape} ${n}`).toBeLessThan(12);
          }
        }
  });
  test('a design with a shape, a handrail or lengths this page does not know stays out', () => {
    const d: RailDesign = { ...STANDARD_LOOK, id: 'x', name: 'x', savedAt: '2026-12-19', itemType: 'stair', shape: 'U_STAIR', lengths: [200, 34, 200] };
    expect(validDesign(d)).toBe(true);
    for (const bad of [{ shape: 'SPIRAL' }, { handrail: 'H9' }, { handrail: 'H6', spec: '10' }, { lengths: [200, 200] }, { lengths: [200, 5, 200] }, { itemType: 'balcony' }, { patterns: 'x' }]) expect(validDesign({ ...d, ...bad })).toBe(false);
  });
});
