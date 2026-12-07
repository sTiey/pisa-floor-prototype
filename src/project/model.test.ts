import { describe, expect, test } from 'vitest';
import { polygonArea } from '../engine/geometry';
import { layoutRoom } from '../engine/layout';
import { discardsWork, enterDetail, newProject, partOf, resizeTemplate, roomOutline, roomRegion, wallsGapMm, type Room } from './model';
import { loadProject, saveProject } from './storage';

const room = (): Room => newProject().rooms[0];

describe('project model', () => {
  test('a new project has one 4.2 x 3.4 m rectangle room', () => {
    const r = roomRegion(room());
    if (!('region' in r)) throw new Error('expected a region');
    expect(r.region.areaMm2).toBeCloseTo(4200 * 3400, 0);
  });

  test('parts mode includes added parts', () => {
    const rm = room();
    if (rm.shape.mode !== 'parts') throw new Error();
    rm.shape.extra.push({ along: 'y', wallAt: 4200, out: 1, wallMin: 0, wallLen: 3400, offset: 1000, len: 1000, depth: 1000 });
    const r = roomRegion(rm);
    if (!('region' in r)) throw new Error('expected a region');
    expect(r.region.areaMm2).toBeCloseTo(4200 * 3400 + 1e6, 0);
  });

  test('a detached added part is reported as an error', () => {
    const rm = room();
    if (rm.shape.mode !== 'parts') throw new Error();
    rm.shape.extra.push({ along: 'y', wallAt: 9000, out: 1, wallMin: 0, wallLen: 3400, offset: 1000, len: 1000, depth: 1000 });
    expect(roomRegion(rm)).toEqual({ error: 'disjoint' });
  });

  test('area mode returns the area and a perimeter', () => {
    const r = roomRegion({ ...room(), shape: { mode: 'area', areaM2: 20 } });
    expect(r).toEqual({ areaM2: 20, perimeterM: 4 * Math.sqrt(20) });
  });

  test('entering detail mode keeps the same outline', () => {
    const rm = room();
    if (rm.shape.mode !== 'parts') throw new Error();
    rm.shape = { ...rm.shape, template: 'L', dims: { w: 5000, d: 4000, a: 2000, b: 1500 } };
    const d = enterDetail(rm);
    expect(d.shape.mode).toBe('walls');
    const o = roomOutline(d);
    if ('error' in o) throw new Error(o.error);
    expect(polygonArea(o)).toBeCloseTo(17e6, 0);
    const before = roomOutline(rm);
    if ('error' in before) throw new Error();
    o.forEach((p, i) => expect(Math.hypot(p.x - before[i].x, p.y - before[i].y)).toBeLessThan(0.01));
  });

  test('a wall measured short keeps its length and reports the gap', () => {
    const d = enterDetail(room());
    if (d.shape.mode !== 'walls') throw new Error();
    d.shape.walls[2] = { ...d.shape.walls[2], lengthMm: d.shape.walls[2].lengthMm - 25 };
    expect(wallsGapMm(d)).toBeCloseTo(25, 6);
    expect(d.shape.walls[2].lengthMm).toBeCloseTo(4200 - 25, 6);
  });
});

test('an added part on the front wall sticks out towards the viewer', () => {
  expect(partOf({ along: 'x', wallAt: 0, out: -1, wallMin: 0, wallLen: 4200, offset: 1000, len: 1500, depth: 800 })).toEqual({ x: 1000, y: -800, w: 1500, d: 800 });
});

describe('local save', () => {
  const mem = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  };

  test('save then load round-trips', () => {
    const s = mem();
    const p = newProject();
    saveProject(s, p);
    expect(loadProject(s)).toEqual(p);
  });

  test('corrupt JSON loads as null', () => {
    const s = mem();
    s.setItem('pisa-floor:v1', '{not json');
    expect(loadProject(s)).toBeNull();
  });
});

describe('review fixes', () => {
  const mem = (raw: string) => ({ getItem: () => raw, setItem: () => {} });

  test('saved data in an older shape loads as nothing instead of crashing', () => {
    const p = newProject();
    const old = { ...p, rooms: [{ ...p.rooms[0], shape: { mode: 'walls', corners: [{ x: 0, y: 0 }] } }] };
    expect(loadProject(mem(JSON.stringify(old)))).toBeNull();
    const noObstacles = { ...p, rooms: [{ ...p.rooms[0], obstacles: undefined }] };
    expect(loadProject(mem(JSON.stringify(noObstacles)))).toBeNull();
  });

  test('leaving detail mode or switching parts to area needs a confirm', () => {
    const parts = room();
    const walls = enterDetail(parts);
    expect(discardsWork(walls, 'parts')).toBe(true);
    expect(discardsWork(walls, 'area')).toBe(true);
    expect(discardsWork(parts, 'area')).toBe(true);
    expect(discardsWork({ ...parts, shape: { mode: 'area', areaM2: 12 } }, 'parts')).toBe(false);
  });

  test('an added part follows its wall when the room gets wider or narrower', () => {
    const rm = room();
    if (rm.shape.mode !== 'parts') throw new Error();
    rm.shape.extra.push({ along: 'y', wallAt: 4200, out: 1, wallMin: 0, wallLen: 3400, offset: 1000, len: 1000, depth: 1000 });
    for (const w of [4500, 4000]) {
      const next = resizeTemplate(rm, { ...rm.shape.dims, w });
      const r = roomRegion(next);
      if (!('region' in r)) throw new Error('lost the part at ' + w);
      expect(r.region.areaMm2).toBeCloseTo(w * 3400 + 1e6, 0);
    }
  });
});

describe('a part that closes a notch (Tai, 2026-12-07)', () => {
  // U 4.20 x 3.40 with a 1.60 x 1.20 notch in the far wall, and a 4.20 x 1.00 part added along that wall
  const room = (): Room => {
    const r = newProject().rooms[0];
    return {
      ...r,
      shape: {
        mode: 'parts',
        template: 'U',
        dims: { w: 4200, d: 3400, a: 1600, b: 1200 },
        extra: [{ along: 'x', wallAt: 3400, out: 1, wallMin: 0, wallLen: 1300, offset: 0, len: 4200, depth: 1000 }],
      },
    };
  };

  test('the closed notch is a gap, not floor', () => {
    const res = roomRegion(room());
    if (!('region' in res)) throw new Error('no region');
    // 4.2 x 3.4 + 4.2 x 1.0 - the 1.6 x 1.2 gap
    expect(res.region.areaMm2 / 1e6).toBeCloseTo(4.2 * 3.4 + 4.2 * 1.0 - 1.6 * 1.2, 4);
    expect(res.region.voids).toHaveLength(1);
  });

  test('no tile is laid in the gap', () => {
    const res = roomRegion(room());
    if (!('region' in res)) throw new Error('no region');
    const l = layoutRoom(res.region, { tile: { lengthMm: 600, widthMm: 600 }, jointMm: 0, pattern: 'straight', angleDeg: 45, start: 'auto', seed: 1 });
    const tiled = l.pieces.reduce((s, p) => s + p.areaMm2, 0);
    expect(Math.abs(tiled / res.region.areaMm2 - 1)).toBeLessThan(5e-6);
  });

  test('skirting runs round the gap too', () => {
    const res = roomRegion(room());
    if (!('region' in res)) throw new Error('no region');
    // outer walls 2 x (4.2 + 4.4) plus the gap 2 x (1.6 + 1.2)
    expect(res.region.skirtingMm / 1000).toBeCloseTo(2 * (4.2 + 4.4) + 2 * (1.6 + 1.2), 3);
  });
});
