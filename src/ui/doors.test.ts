import { expect, test } from 'vitest';
import { loadPlan } from '../plan/storage';
import { newPlan, type Opening, type Plan } from '../plan/types';
import { doorSpecOf } from './doors';

const withDoor = (extra: Partial<Opening> = {}): Plan => {
  const p = newPlan();
  return { ...p, openings: [{ id: 'd', kind: 'door', roomA: p.rooms[0].id, edgeA: 0, offsetMm: 1000, widthMm: 800, ...extra }] };
};

test('a door hinges at the start of its gap, opening along the wall', () => {
  const p = withDoor();
  expect(doorSpecOf(p, p.openings[0], 0, false)).toMatchObject({ hinge: { x: 1000, y: 0 }, along: { x: 1, y: 0 }, into: { x: -0, y: 1 } });
});

test('turned round, it hinges at the far end and opens the other way, into the same room', () => {
  const p = withDoor({ hingeEnd: true });
  expect(doorSpecOf(p, p.openings[0], 0, false)).toMatchObject({ hinge: { x: 1800, y: 0 }, along: { x: -1, y: 0 }, into: { x: -0, y: 1 } });
});

test('a save with a turned door loads; a bad value is refused', () => {
  const store = (p: unknown) => ({ getItem: (k: string) => (k === 'pisa-floor:v2' ? JSON.stringify(p) : null) });
  const p = withDoor({ hingeEnd: true });
  expect(loadPlan(store(p))?.openings[0].hingeEnd).toBe(true);
  expect(loadPlan(store({ ...p, openings: [{ ...p.openings[0], hingeEnd: 'x' }] }))).toBeNull();
});
