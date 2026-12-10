import { describe, expect, it } from 'vitest';
import { Twist } from './twist';

const deg = (d: number) => (d * Math.PI) / 180;
/** Two fingers 200 px apart round (200, 400), turned by `a` degrees (clockwise on screen). */
const at = (t: Twist, a: number, r = 100) => {
  const c = Math.cos(deg(a)), s = Math.sin(deg(a));
  return t.move(1, 200 - r * c, 400 - r * s) + t.move(2, 200 + r * c, 400 + r * s);
};
const start = () => {
  const t = new Twist();
  t.down(1, 100, 400);
  t.down(2, 300, 400);
  return t;
};

describe('Twist', () => {
  it('a pinch that wobbles a little turns nothing', () => {
    const t = start();
    let sum = 0;
    for (const [a, r] of [[2, 90], [-3, 80], [4, 70], [-2, 60], [5, 50]]) sum += at(t, a, r);
    expect(sum).toBe(0);
  });

  it('past the start the view catches up with the fingers: ends turned as far as they did, no jump', () => {
    const t = start();
    let sum = 0;
    const got: number[] = [];
    for (let a = 2; a <= 40; a += 2) {
      const d = at(t, a);
      got.push(d);
      sum += d;
    }
    expect(Math.max(...got)).toBeLessThan(deg(6)); // a step of the fingers (2°, two moves) and some of the 10° held back
    expect(sum).toBeGreaterThan(deg(40) - deg(1.2)); // the first move only sets where the line starts from
    expect(sum).toBeLessThanOrEqual(deg(40) + 1e-9);
    const back = new Twist();
    back.down(1, 100, 400);
    back.down(2, 300, 400);
    let s2 = 0;
    for (let a = -2; a >= -40; a -= 2) s2 += at(back, a);
    expect(s2).toBeLessThan(-deg(38.8));
  });

  it('one finger, three fingers, fingers very close: nothing; a finger lifted starts over', () => {
    const t = new Twist();
    t.down(1, 100, 400);
    expect(t.move(1, 120, 420)).toBe(0);
    t.down(2, 300, 400);
    t.down(3, 200, 200);
    let sum = 0;
    for (let a = 2; a <= 40; a += 2) sum += at(t, a);
    expect(sum).toBe(0);
    t.up(3);
    for (let a = 2; a <= 40; a += 2) sum += at(t, a, 15);
    expect(sum).toBe(0);
  });

  it('across the back of the circle (179° to -179°) a small turn stays small', () => {
    const t = start();
    for (let a = 2; a <= 176; a += 2) at(t, a);
    const d = at(t, 182);
    expect(d).toBeGreaterThan(0);
    expect(d).toBeLessThan(deg(7));
  });
});
