import { describe, expect, it } from 'vitest';
import { setsOf } from '../render/pisaRailBuild';
import { T } from '../text';
import { adjacency } from './adjacency';
import { addBalcony, balconyRails, isBalcony } from './balcony';
import { roomSkirtingMm } from './floors';
import { newPlan } from './types';

describe('balcony', () => {
  const plan = newPlan(); // one room, 4 x 3 m at the origin
  const id = plan.rooms[0].id;
  const withBalcony = addBalcony(plan, id, { x: 0, y: -1 });
  const bal = withBalcony.rooms[1];

  it('comes off the longest side facing the view, 1.5 m deep, a wall away, wet, named, with a door from the room', () => {
    expect(withBalcony.rooms).toHaveLength(2);
    expect(isBalcony(bal)).toBe(true);
    expect(bal.name).toBe(T.presets.balcony);
    expect(bal.site.wet).toBe(true);
    expect(bal.finish).toBeNull();
    const ys = bal.poly.map((q) => q.y), xs = bal.poly.map((q) => q.x);
    expect([Math.min(...ys), Math.max(...ys)]).toEqual([-1600, -100]);
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([0, 4000]);
    expect(adjacency(withBalcony)).toHaveLength(1);
    const door = withBalcony.openings[0];
    expect(door).toMatchObject({ kind: 'door', roomA: id, roomB: bal.id, widthMm: 2400, offsetMm: 800 }); // a wide way out, centred (Pisa's door put away: DOOR_WINDOW_MODELS)
    // no skirting: a wet floor (as a bathroom), and no wall on its open sides
    expect(roomSkirtingMm(withBalcony, bal.id)).toBe(0);
  });

  it('leaves the plan it was given alone, and a balcony takes no balcony', () => {
    expect(plan.rooms).toHaveLength(1);
    expect(addBalcony(withBalcony, bal.id)).toBe(withBalcony);
  });

  it('its rail runs round the three open sides: end posts 70 mm off the wall, corner posts 70 mm in', () => {
    const runs = balconyRails(withBalcony, bal.id);
    expect(runs).toHaveLength(1);
    expect(runs[0].closed).toBe(false);
    expect(runs[0].nodes.map(({ x, y }) => [x, y])).toEqual([
      [70, -170],
      [70, -1530],
      [3930, -1530],
      [3930, -170],
    ]);
    // the spans the Pisa configurator takes: stair_project pisa_lengths(4.0 x 1.5, U) = 122 / 372 / 122
    expect(setsOf({ kind: 'balcony', ...runs[0] }).map((s) => Math.round(s.segs[0].o * 100))).toEqual([122, 372, 122]);
  });

  it('a room is not railed; a balcony with nothing round it is railed all round', () => {
    expect(balconyRails(withBalcony, id)).toEqual([]);
    const alone = { ...withBalcony, rooms: [bal], openings: [] };
    const runs = balconyRails(alone, bal.id);
    expect(runs).toHaveLength(1);
    expect(runs[0].closed).toBe(true);
    expect(runs[0].nodes).toHaveLength(4);
  });
});
