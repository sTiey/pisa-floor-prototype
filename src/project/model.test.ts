import { describe, expect, test } from 'vitest';
import { polygonArea } from '../engine/geometry';
import { enterDetail, newProject, roomRegion, type Room } from './model';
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
    rm.shape.extra.push({ x: 4200, y: 1000, w: 1000, d: 1000 });
    const r = roomRegion(rm);
    if (!('region' in r)) throw new Error('expected a region');
    expect(r.region.areaMm2).toBeCloseTo(4200 * 3400 + 1e6, 0);
  });

  test('a detached added part is reported as an error', () => {
    const rm = room();
    if (rm.shape.mode !== 'parts') throw new Error();
    rm.shape.extra.push({ x: 9000, y: 9000, w: 1000, d: 1000 });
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
    if (d.shape.mode !== 'walls') throw new Error();
    expect(polygonArea(d.shape.corners)).toBeCloseTo(17e6, 0);
  });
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
