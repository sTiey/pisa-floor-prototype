import { describe, expect, test } from 'vitest';
import { polygonArea } from '../engine/geometry';
import { enterDetail, newProject, partOf, roomOutline, roomRegion, wallsGapMm, type Room } from './model';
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
