import { describe, expect, it } from 'vitest';
import { rubber, SPRING_AWAY, SPRING_BACK, springDone, springStep, VelocityTracker } from './motion';
import { sheetRelease } from './Sheet';

/** Runs a spring to rest; returns where it stopped and the time it took (ms). */
function settle(x: number, v: number, to: number, feel = SPRING_BACK) {
  let t = 0;
  while (!springDone(x, v, to) && t < 5000) {
    ({ x, v } = springStep(x, v, to, 4, feel));
    t += 4;
  }
  return { x, t };
}

describe('rubber', () => {
  it('follows at first, ever less, never past its limit', () => {
    expect(rubber(0, 120)).toBe(0);
    expect(rubber(10, 120)).toBeGreaterThan(5);
    expect(rubber(200, 120)).toBeLessThan(120);
    expect(rubber(400, 120) - rubber(300, 120)).toBeLessThan(rubber(100, 120) - rubber(0, 120));
  });
});

describe('VelocityTracker', () => {
  it('reads the speed over the last moves, and none after the finger stood still', () => {
    const v = new VelocityTracker();
    for (let t = 0; t <= 160; t += 16) v.add(t, t * 0.8);
    expect(v.speed()).toBeCloseTo(0.8, 5);
    expect(v.speed(400)).toBe(0);
  });
});

describe('springs', () => {
  it('come to rest where they belong, quickly', () => {
    const back = settle(-80, -0.5, 0);
    expect(Math.abs(back.x)).toBeLessThan(0.5);
    expect(back.t).toBeLessThan(900);
    const away = settle(60, 1, 400, SPRING_AWAY);
    expect(Math.abs(away.x - 400)).toBeLessThan(0.5);
  });
  it('carry the finger’s speed on: let go moving, it goes further first', () => {
    let a = { x: 50, v: 0 }, b = { x: 50, v: 1.2 };
    for (let i = 0; i < 10; i++) {
      a = springStep(a.x, a.v, 0, 4, SPRING_BACK);
      b = springStep(b.x, b.v, 0, 4, SPRING_BACK);
    }
    expect(b.x).toBeGreaterThan(a.x);
  });
  it('going away never passes the end and comes back into sight', () => {
    let s = { x: 0, v: 2 }, most = 0;
    for (let i = 0; i < 400; i++) {
      s = springStep(s.x, s.v, 300, 4, SPRING_AWAY);
      most = Math.max(most, s.x);
    }
    expect(most).toBeLessThan(300.5);
  });
});

describe('sheetRelease', () => {
  const h = 280;
  it('a short pull goes back; a long one or a flick down puts the sheet away', () => {
    expect(sheetRelease({ y: 30, v: 0, h, canTall: false })).toBe('back');
    expect(sheetRelease({ y: 120, v: 0, h, canTall: false })).toBe('away');
    expect(sheetRelease({ y: 20, v: 1, h, canTall: false })).toBe('away');
  });
  it('a tall sheet pulled down gets short first; a short one pulled up gets tall', () => {
    expect(sheetRelease({ y: 120, v: 0, h, tall: true, canTall: true })).toBe('short');
    expect(sheetRelease({ y: -60, v: 0, h, canTall: true })).toBe('tall');
    expect(sheetRelease({ y: -60, v: 0, h, canTall: false })).toBe('back');
  });
});
