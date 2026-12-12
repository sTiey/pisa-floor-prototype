/*
 * Motion that follows a finger (Tai 2026-12-12: "stuck to the finger, quick, smooth, with give and stretch"): what
 * the CSS tokens (--dur-*, --ease-*) cannot do, because it starts from where the finger left a thing and at the
 * speed it was going. Pure, except `animateSpring` (one requestAnimationFrame loop).
 *
 *  - rubber: past where a thing may go it still follows, ever less (iOS's rubber band: 0.55, toward `dim`)
 *  - VelocityTracker: how fast the finger was going as it let go (the last ~100 ms, not one jumpy move)
 *  - spring: from where it is, at the speed it was going, to where it belongs; `ratio` < 1 goes a little past and
 *    back (give), 1 arrives without passing
 */

/** iOS's rubber band: x px pulled past the end shows as this much, never more than `dim`. */
export function rubber(x: number, dim: number, c = 0.55): number {
  if (x <= 0) return 0;
  return (1 - 1 / ((x * c) / dim + 1)) * dim;
}

/** The finger's speed (px/ms) from its moves over the last WINDOW_MS. */
export class VelocityTracker {
  static WINDOW_MS = 100;
  private samples: { t: number; v: number }[] = [];
  add(t: number, v: number) {
    this.samples.push({ t, v });
    while (this.samples.length > 2 && t - this.samples[0].t > VelocityTracker.WINDOW_MS) this.samples.shift();
  }
  /** px/ms; 0 if the finger stood still at the end (no move for WINDOW_MS) or there is too little to tell. */
  speed(now = this.samples.at(-1)?.t ?? 0): number {
    const s = this.samples;
    if (s.length < 2 || now - s[s.length - 1].t > VelocityTracker.WINDOW_MS) return 0;
    const a = s[0], b = s[s.length - 1];
    return b.t > a.t ? (b.v - a.v) / (b.t - a.t) : 0;
  }
  reset() {
    this.samples = [];
  }
}

/** A spring's feel: how stiff (per s²) and how damped (1: arrives without passing; less: passes a little and back). */
export interface SpringFeel {
  stiffness: number;
  ratio: number;
}
/** Back to where it belongs after a pull: quick, with a little give (Tai: "หน่วง"). */
export const SPRING_BACK: SpringFeel = { stiffness: 520, ratio: 0.82 };
/** A sheet coming up out of the bar (Tai 2026-12-12: "ยืดหด"): it goes a little past its height and settles back. */
export const SPRING_OPEN: SpringFeel = { stiffness: 380, ratio: 0.68 };
/** Away (off the screen, put down): quick and straight, nothing to see past the end. */
export const SPRING_AWAY: SpringFeel = { stiffness: 380, ratio: 1 };

/**
 * One step of a spring (semi-implicit Euler, px and px/ms): from x going v toward `to`, dt ms later. Exported for
 * the tests; animateSpring runs it a frame at a time.
 */
export function springStep(x: number, v: number, to: number, dt: number, feel: SpringFeel): { x: number; v: number } {
  const k = feel.stiffness / 1e6, c = 2 * Math.sqrt(k) * feel.ratio; // per ms² and per ms
  const a = -k * (x - to) - c * v;
  const nv = v + a * dt;
  return { x: x + nv * dt, v: nv };
}

/** At rest: within half a pixel and barely moving. */
export const springDone = (x: number, v: number, to: number) => Math.abs(x - to) < 0.5 && Math.abs(v) < 0.02;

export const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Runs a spring from x at speed v (px/ms) to `to`, calling `frame` with each place; `done` once at rest (at `to`
 * exactly). With reduced motion it goes straight there. Returns a stop (a finger down again catches it where it is).
 */
export function animateSpring(x: number, v: number, to: number, feel: SpringFeel, frame: (x: number) => void, done?: () => void): () => void {
  if (reduced()) {
    frame(to);
    done?.();
    return () => {};
  }
  let raf = 0, last = performance.now(), live = true;
  const tick = (now: number) => {
    if (!live) return;
    // in small steps however long the frame was: a slow frame must not throw the spring out
    let dt = Math.min(64, now - last);
    last = now;
    while (dt > 0) {
      const h = Math.min(4, dt);
      ({ x, v } = springStep(x, v, to, h, feel));
      dt -= h;
    }
    if (springDone(x, v, to)) {
      frame(to);
      live = false;
      return done?.();
    }
    frame(x);
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => {
    live = false;
    cancelAnimationFrame(raf);
  };
}

/** How long a flung thing takes to slow to a third of its speed (ms): iOS's lists coast about this long. */
export const GLIDE_TAU_MS = 260;
/** Slower than this (px/ms) when let go: no coasting, a spring straight to the nearest stop. */
export const GLIDE_MIN_V = 0.15;

/**
 * Where a thing let go at x, going v (px/ms), comes to rest on a row of `step` px between 0 and `max`: as far as it
 * would coast, then the nearest row (iOS's picker lands on a row, never between).
 */
export function glideStop(x: number, v: number, step: number, max: number): number {
  const ahead = Math.abs(v) < GLIDE_MIN_V ? x : x + v * GLIDE_TAU_MS;
  return Math.max(0, Math.min(max, Math.round(ahead / step) * step));
}

/**
 * Coasts from x (going v px/ms) to `to`, slowing as a flung list does (each moment's speed a share of the way left),
 * the last few pixels on a spring so it settles rather than creeping. Slow or none at all: the spring the whole way.
 * Returns a stop.
 */
export function animateGlide(x: number, v: number, to: number, frame: (x: number) => void, done?: () => void): () => void {
  if (Math.abs(v) < GLIDE_MIN_V || Math.abs(to - x) < 6 || reduced()) return animateSpring(x, v, to, SPRING_BACK, frame, done);
  let raf = 0, last = performance.now(), live = true, stop = () => {};
  const tick = (now: number) => {
    if (!live) return;
    const dt = Math.min(64, now - last);
    last = now;
    // the way left shrinks by e^(-dt/τ): the same path whatever the frame rate
    const left = (to - x) * Math.exp(-dt / GLIDE_TAU_MS);
    const nv = (to - left - x) / Math.max(dt, 1);
    x = to - left;
    if (Math.abs(left) < 6) {
      live = false;
      stop = animateSpring(x, nv, to, SPRING_BACK, frame, done);
      return;
    }
    frame(x);
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => {
    live = false;
    cancelAnimationFrame(raf);
    stop();
  };
}
