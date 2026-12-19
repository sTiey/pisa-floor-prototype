import { describe, expect, test } from 'vitest';
import { polygonArea } from '../engine/geometry';
import { newProject, type Room } from '../project/model';
import { saveProject } from '../project/storage';
import { fromV1, orthogonalize } from './migrate';
import { loadPlan, savePlan } from './storage';
import { newPlan } from './types';

const store = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};

const rightAngles = (p: { x: number; y: number }[]) =>
  p.every((a, i) => {
    const b = p[(i + 1) % p.length];
    return Math.abs(a.x - b.x) < 1e-6 || Math.abs(a.y - b.y) < 1e-6;
  });

const v1With = (patch: Partial<Room>) => {
  const p = newProject();
  p.rooms[0] = { ...p.rooms[0], ...patch };
  return p;
};

describe('plan model and storage', () => {
  test('a new plan is one 4 x 3 m box', () => {
    const p = newPlan();
    expect(p.version).toBe(2);
    expect(p.rooms).toHaveLength(1);
    expect(polygonArea(p.rooms[0].poly)).toBeCloseTo(12e6, 0);
    expect(p.wallMm).toEqual({ inner: 100, outer: 200 });
  });

  test('a v1 rectangle with a door becomes one room and a door to the outside', () => {
    const p = v1With({ doors: [{ id: 'd', edge: 0, offsetMm: 500, widthMm: 800, otherFloor: false }] });
    const plan = fromV1(p);
    expect(plan.rooms).toHaveLength(1);
    expect(polygonArea(plan.rooms[0].poly)).toBeCloseTo(4200 * 3400, 0);
    expect(plan.openings).toHaveLength(1);
    const o = plan.openings[0];
    expect(o).toMatchObject({ kind: 'door', roomA: plan.rooms[0].id, widthMm: 800 });
    expect(o.roomB).toBeUndefined();
    const r = plan.rooms[0].poly;
    const a = r[o.edgeA], b = r[(o.edgeA + 1) % r.length];
    expect(Math.abs(a.y - b.y)).toBeLessThan(1e-6); // still the front wall
    expect(Math.min(a.y, b.y)).toBeCloseTo(0, 6);
  });

  test('a v1 walls room with a 92 degree corner comes out with right angles only', () => {
    const p = v1With({
      shape: { mode: 'walls', origin: { x: 0, y: 0 }, startDeg: 0, walls: [
        { lengthMm: 4000, turnDeg: 92 },
        { lengthMm: 3000, turnDeg: 88 },
        { lengthMm: 4100, turnDeg: 90 },
        { lengthMm: 3100, turnDeg: 90 },
      ] },
    });
    const room = fromV1(p).rooms[0];
    expect(rightAngles(room.poly)).toBe(true);
    expect(polygonArea(room.poly)).toBeGreaterThan(11e6);
  });

  test('a v1 area-only room becomes a square box of the same area', () => {
    const room = fromV1(v1With({ shape: { mode: 'area', areaM2: 16 } })).rooms[0];
    expect(polygonArea(room.poly)).toBeCloseTo(16e6, 0);
    expect(room.poly).toHaveLength(4);
  });

  test('orthogonalize keeps an orthogonal outline as it is', () => {
    const sq = [{ x: 0, y: 0 }, { x: 3000, y: 0 }, { x: 3000, y: 2000 }, { x: 0, y: 2000 }];
    expect(orthogonalize(sq)).toEqual(sq);
  });

  test('loadPlan converts a v1 save when there is no v2 one', () => {
    const s = store();
    saveProject(s, newProject());
    const plan = loadPlan(s);
    expect(plan?.version).toBe(2);
    expect(polygonArea(plan!.rooms[0].poly)).toBeCloseTo(4200 * 3400, 0);
  });

  test('loadPlan reads back what savePlan wrote', () => {
    const s = store();
    const p = newPlan();
    savePlan(s, p);
    expect(loadPlan(s)).toEqual(p);
  });

  test('loadPlan gives null for an empty store or a broken save', () => {
    expect(loadPlan(store())).toBeNull();
    expect(loadPlan(store({ 'pisa-floor:v2': '{not json' }))).toBeNull();
    expect(loadPlan(store({ 'pisa-floor:v2': JSON.stringify({ version: 2, rooms: [{ poly: 'x' }] }) }))).toBeNull();
  });
});

test('windows saved before they were put away are taken out, doors stay (Tai 2026-12-19)', () => {
  const p = newPlan(), id = p.rooms[0].id;
  const store = new Map<string, string>(), s = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  savePlan(s, { ...p, openings: [{ id: 'w', kind: 'window', sashes: 2, roomA: id, edgeA: 0, offsetMm: 200, widthMm: 1600 }, { id: 'd', kind: 'door', roomA: id, edgeA: 2, offsetMm: 200, widthMm: 982 }] });
  expect(loadPlan(s)!.openings.map((o) => o.id)).toEqual(['d']);
});

describe('a saved plan opened in a shop that does not sell its tiles (spec 2026-12-12: one plan, one shop)', () => {
  const finish = (productId: string) => ({ productId, pattern: 'straight' as const, dir: 'along' as const, start: 'auto' as const, jointMm: 2, groutId: 'white', sparePercent: 5 });
  const saved = () => {
    const p = newPlan();
    const two = { ...p.rooms[0], id: 'r2', name: 'ห้อง 2', poly: p.rooms[0].poly.map((q) => ({ x: q.x + 5000, y: q.y })) };
    p.rooms = [
      { ...p.rooms[0], finish: finish('kept'), obstacles: [{ id: 's', kind: 'stair', x: 500, y: 500, w: 900, d: 2000, rot: 0, finish: finish('x-gone') } as never] },
      { ...two, finish: finish('x-gone') },
    ];
    const s = store();
    savePlan(s, p);
    return s;
  };

  test('rooms laid with a tile the shop lacks wait for a tile again; the others keep theirs', () => {
    const p = loadPlan(saved(), (id) => id !== 'x-gone')!;
    expect(p.rooms[0].finish?.productId).toBe('kept');
    expect(p.rooms[1].finish).toBeNull();
  });

  test('a stair with its own tile the shop lacks follows its room again', () => {
    const p = loadPlan(saved(), (id) => id !== 'x-gone')!;
    expect('finish' in p.rooms[0].obstacles[0]).toBe(false);
  });

  test('no shop check: the plan comes back as saved', () => {
    const p = loadPlan(saved())!;
    expect(p.rooms[1].finish?.productId).toBe('x-gone');
  });
});
