import { describe, expect, test } from 'vitest';
import { History } from './history';
import { keepLook, onlyLook } from './look';
import { defaultFinish, newPlan, type Plan } from './types';

const base = (): Plan => {
  const p = newPlan();
  return { ...p, rooms: p.rooms.map((r) => ({ ...r, id: 'r1', finish: defaultFinish() })) };
};
const withRoom = (p: Plan, f: (r: Plan['rooms'][number]) => Plan['rooms'][number]): Plan => ({ ...p, rooms: p.rooms.map(f) });

describe('what undo takes back', () => {
  test('a tile, its laying, the old floor and a wet room are looks; an edge, a name, an obstacle are not', () => {
    const p = base();
    expect(onlyLook(p, withRoom(p, (r) => ({ ...r, finish: { ...r.finish!, productId: 'other', pattern: 'herringbone' } })))).toBe(true);
    expect(onlyLook(p, withRoom(p, (r) => ({ ...r, finish: null })))).toBe(true);
    expect(onlyLook(p, withRoom(p, (r) => ({ ...r, site: { ...r.site, wet: !r.site.wet } })))).toBe(true);
    expect(onlyLook(p, { ...p, floorState: p.floorState === 'flat' ? 'uneven' : 'flat' })).toBe(true);
    expect(onlyLook(p, withRoom(p, (r) => ({ ...r, poly: r.poly.map((q) => ({ x: q.x * 2, y: q.y })) })))).toBe(false);
    expect(onlyLook(p, withRoom(p, (r) => ({ ...r, name: 'x' })))).toBe(false);
    expect(onlyLook(p, withRoom(p, (r) => ({ ...r, obstacles: [{ id: 'o', kind: 'column', x: 0, y: 0, w: 300, d: 300, tiledUnder: false }] })))).toBe(false);
  });

  test('undoing an edge keeps the tiles tried after it', () => {
    const a = base();
    const h = new History(a);
    const b = withRoom(a, (r) => ({ ...r, poly: r.poly.map((q) => ({ x: q.x * 2, y: q.y })) }));
    h.push(b);
    // the tile step: two tiles tried, neither an undo step
    const c = withRoom(b, (r) => ({ ...r, finish: { ...r.finish!, productId: 'tried-1' } }));
    expect(onlyLook(h.present, c)).toBe(true);
    h.replace(c);
    const d = withRoom(c, (r) => ({ ...r, finish: { ...r.finish!, productId: 'tried-2' } }));
    h.replace(d);
    // one undo takes back the edge, straight away, and the last tile stays
    const back = keepLook(h.undo()!, d);
    expect(back.rooms[0].poly).toEqual(a.rooms[0].poly);
    expect(back.rooms[0].finish!.productId).toBe('tried-2');
    expect(h.canUndo).toBe(false);
  });

  test('undoing a ready-made name takes its wet setting back with it; otherwise wet stays as set', () => {
    const a = base();
    const named = withRoom(a, (r) => ({ ...r, preset: 'bath', name: 'ห้องน้ำ', site: { ...r.site, wet: true } }));
    expect(keepLook(a, named).rooms[0].site.wet).toBe(a.rooms[0].site.wet);
    const wetLater = withRoom(a, (r) => ({ ...r, site: { ...r.site, wet: true } }));
    const edged = withRoom(a, (r) => ({ ...r, poly: r.poly.map((q) => ({ x: q.x * 2, y: q.y })) }));
    expect(keepLook(edged, wetLater).rooms[0].site.wet).toBe(true);
  });

  test('a room brought back by undo keeps the tile it had', () => {
    const a = base();
    const gone = { ...a, rooms: [] };
    expect(keepLook(a, gone).rooms[0].finish).toEqual(a.rooms[0].finish);
  });
});
