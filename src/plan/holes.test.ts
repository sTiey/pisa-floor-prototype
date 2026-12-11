import { describe, expect, test } from 'vitest';
import { addRoom } from './adjacency';
import { addHole, alignSnap, moveSplit, pushEdge, removeHole, setEdgeLength, splitEdge, unsplit } from './edit';
import { floorGroups } from './floors';
import { edgeCount, roomAreaMm2, validRoomShape } from './poly';
import { defaultFinish, newPlan, newRoom, type Plan } from './types';

const one = (poly: { x: number; y: number }[]): Plan => ({ ...newPlan(), rooms: [newRoom(1, poly)] });
const r0 = (p: Plan) => p.rooms[0];

// a U whose left arm has a spur reaching right over the gap: pushing the spur's end closes a 2 x 2 m court
const HOOK = [
  { x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 4000 }, { x: 3000, y: 4000 }, { x: 3000, y: 1000 },
  { x: 1000, y: 1000 }, { x: 1000, y: 3000 }, { x: 2000, y: 3000 }, { x: 2000, y: 4000 }, { x: 0, y: 4000 },
];

describe('a room closing on itself', () => {
  test('the spur pushed until it meets the other arm closes the gap into a hole in the room', () => {
    const p = one(HOOK);
    const q = pushEdge(p, r0(p).id, 7, 1500); // stops where it meets the arm, 1 m out
    expect(r0(q).holes).toHaveLength(1);
    expect(roomAreaMm2(r0(q))).toBeCloseTo(12e6, 0);
    expect(validRoomShape(r0(q).poly, r0(q).holes)).toBe(true);
  });

  test('short of the arm it stays one outline', () => {
    const p = one(HOOK);
    const q = pushEdge(p, r0(p).id, 7, 600);
    expect(r0(q).holes ?? []).toHaveLength(0);
    expect(roomAreaMm2(r0(q))).toBeCloseTo(roomAreaMm2(r0(p)) + 600 * 1000, 0);
  });
});

describe('a hole made with the hole tool', () => {
  const holed = () => {
    const p = newPlan();
    p.rooms[0].finish = defaultFinish(); // a tiled floor: a new plan's room starts with none
    return addHole(p, r0(p).id);
  };

  test('a 1 x 1 m hole in the middle of the 4 x 3 m room', () => {
    const q = holed();
    expect(r0(q).holes).toHaveLength(1);
    expect(roomAreaMm2(r0(q))).toBeCloseTo(11e6, 0);
    expect(edgeCount(r0(q))).toBe(8);
  });

  test('its edges are numbered after the outline and drag like any edge: in = the hole gets smaller', () => {
    const q = holed();
    expect(roomAreaMm2(r0(pushEdge(q, r0(q).id, 4, 400)))).toBeCloseTo(11e6 + 400 * 1000, 0);
    expect(roomAreaMm2(r0(pushEdge(q, r0(q).id, 4, -400)))).toBeCloseTo(11e6 - 400 * 1000, 0);
  });

  test('a hole narrower than 30 cm is refused', () => {
    const q = holed();
    expect(pushEdge(q, r0(q).id, 4, 800)).toBe(q);
  });

  test('dragging one side of the hole onto the other closes it', () => {
    const q = holed();
    const c = pushEdge(q, r0(q).id, 4, 1500);
    expect(r0(c).holes ?? []).toHaveLength(0);
    expect(roomAreaMm2(r0(c))).toBeCloseTo(12e6, 0);
  });

  test('a hole edge splits and takes a typed length', () => {
    const q = holed();
    expect(edgeCount(r0(splitEdge(q, r0(q).id, 4)))).toBe(9);
    expect(roomAreaMm2(r0(setEdgeLength(q, r0(q).id, 4, 1500)))).toBeCloseTo(12e6 - 1.5e6, 0);
  });

  test('the hole can be taken out again', () => {
    const q = holed();
    expect(r0(removeHole(q, r0(q).id, 5)).holes ?? []).toHaveLength(0);
  });

  test('the floor leaves the hole out', () => {
    const g = floorGroups(holed())[0];
    expect(g.region.areaMm2).toBeCloseTo(11e6, 0);
    expect(g.region.holes).toHaveLength(1);
  });
});

describe('snapping into line', () => {
  test('an edge dragged near the line of another edge lands on it, with a guide on that line', () => {
    let p = newPlan();
    p = addRoom(p, r0(p).id, 1);
    p = pushEdge(p, p.rooms[1].id, 2, 500); // the room beside it now reaches y = 3500
    expect(alignSnap(p, r0(p).id, 2, 470, 50)).toMatchObject({ d: 500, guide: { axis: 'x', pos: 3500 } });
    expect(alignSnap(p, r0(p).id, 2, 400, 50)).toMatchObject({ d: 400, guide: null });
  });
});

describe('taking a split out', () => {
  test('a split point is taken out: the edge is one again', () => {
    const p = newPlan();
    const s = splitEdge(p, r0(p).id, 0);
    expect(r0(unsplit(s, r0(s).id, 1)).poly).toHaveLength(4);
  });

  test('a split point dragged onto a corner goes', () => {
    const p = newPlan();
    const s = splitEdge(p, r0(p).id, 0);
    expect(r0(moveSplit(s, r0(s).id, 1, 3950)).poly).toHaveLength(4);
    expect(r0(moveSplit(s, r0(s).id, 1, 3000)).poly).toHaveLength(5);
  });

  test('a corner is not a split point and stays', () => {
    const p = newPlan();
    expect(unsplit(p, r0(p).id, 1)).toBe(p);
  });
});

describe('two holes pulled together', () => {
  // a 6 x 3 m room with two 1 x 1 m holes 60 cm apart; edge 5 is the right side of the left hole
  const two = (): Plan => {
    const p = one([{ x: 0, y: 0 }, { x: 6000, y: 0 }, { x: 6000, y: 3000 }, { x: 0, y: 3000 }]);
    const hole = (x: number) => [{ x, y: 2000 }, { x: x + 1000, y: 2000 }, { x: x + 1000, y: 1000 }, { x, y: 1000 }];
    return { ...p, rooms: [{ ...r0(p), holes: [hole(1000), hole(2600)] }] };
  };

  test('one hole pulled onto the other: they become one hole', () => {
    const p = two();
    const q = pushEdge(p, r0(p).id, 5, -600);
    expect(r0(q).holes).toHaveLength(1);
    expect(roomAreaMm2(r0(q))).toBeCloseTo(18e6 - 2.6e6, 0);
    expect(validRoomShape(r0(q).poly, r0(q).holes)).toBe(true);
  });

  test('past half the way it reaches the other hole; short of half the two stay apart', () => {
    const p = two();
    expect(r0(pushEdge(p, r0(p).id, 5, -320)).holes).toHaveLength(1);
    const q = pushEdge(p, r0(p).id, 5, -250);
    expect(r0(q).holes).toHaveLength(2);
    expect(roomAreaMm2(r0(q))).toBeCloseTo(18e6 - 2e6 - 250 * 1000, 0);
  });
});

describe('a hole pulled out through the wall', () => {
  test('past half the floor left, it opens out: the hole becomes a notch in the room', () => {
    const p = newPlan(); // 4 x 3 m
    const hole = [{ x: 1500, y: 2000 }, { x: 2500, y: 2000 }, { x: 2500, y: 1000 }, { x: 1500, y: 1000 }];
    const q0 = { ...p, rooms: [{ ...r0(p), holes: [hole] }] };
    // edge 6: the hole's bottom side (2500,1000) -> (1500,1000); 1 m of floor below it
    const q = pushEdge(q0, r0(q0).id, 6, -600);
    expect(r0(q).holes ?? []).toHaveLength(0);
    expect(roomAreaMm2(r0(q))).toBeCloseTo(12e6 - 1000 * 2000, 0);
    expect(validRoomShape(r0(q).poly, r0(q).holes)).toBe(true);
  });
});

describe('doors keep their width', () => {
  // room 1 (4 x 3 m) and room 2 beside it on the right; an 80 cm door between them, 1.0 - 1.8 m up the wall
  const withDoor = (): Plan => {
    let p = newPlan();
    p = addRoom(p, r0(p).id, 1);
    return { ...p, openings: [{ id: 'd1', kind: 'door', roomA: p.rooms[0].id, edgeA: 1, offsetMm: 1000, widthMm: 800, roomB: p.rooms[1].id }] };
  };

  test('a wall dragged shorter than its door stops at the door; the door stays 80 cm', () => {
    const p = withDoor();
    const q = pushEdge(p, p.rooms[1].id, 0, -2500); // room 2's bottom edge, up past the door
    expect(Math.min(...q.rooms[1].poly.map((v) => v.y))).toBe(1000);
    expect(q.openings).toMatchObject([{ id: 'd1', widthMm: 800 }]);
  });

  test('a drag that leaves the door room keeps going as before', () => {
    const p = withDoor();
    const q = pushEdge(p, p.rooms[1].id, 0, -800);
    expect(Math.min(...q.rooms[1].poly.map((v) => v.y))).toBe(800);
    expect(q.openings).toMatchObject([{ id: 'd1', widthMm: 800 }]);
  });
});

describe('splitting an edge with a door in the middle', () => {
  test('the split goes to the door edge nearest the middle, the door whole on one half', () => {
    const p = newPlan(); // front edge 0: 4 m; a door to the outside (982 wide) from 1.7 m covers the middle
    const q0 = { ...p, openings: [{ id: 'd', kind: 'door' as const, roomA: r0(p).id, edgeA: 0, offsetMm: 1700, widthMm: 982 }] };
    const q = splitEdge(q0, r0(q0).id, 0);
    expect(r0(q).poly).toHaveLength(5);
    expect(r0(q).poly[1]).toEqual({ x: 1700, y: 0 });
    expect(q.openings).toMatchObject([{ id: 'd', widthMm: 982 }]);
  });
});
