import { describe, expect, test } from 'vitest';
import { paperLabor, WALL_RATES } from './wallWork';

describe('paperLabor: the job by how many rolls', () => {
  test('six rolls: the 6–10 price; with the first tier up to 6, the 1–5 price', () => {
    expect(paperLabor(6)!.costThb).toBe(1800);
    expect(paperLabor(6, WALL_RATES, [6, 12])!.costThb).toBe(1500);
  });

  test('eleven rolls: by the roll; with the second tier up to 12, the flat 6–10 price', () => {
    expect(paperLabor(11)!.costThb).toBe(11 * 180);
    expect(paperLabor(11, WALL_RATES, [5, 12])!.costThb).toBe(1800);
  });
});
