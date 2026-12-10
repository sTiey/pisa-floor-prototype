/**
 * Two fingers twisting turn the view, as a map turns under the fingers (Tai 2026-12-10: "two fingers zoom, but
 * do not turn"). three's OrbitControls has no twist: two fingers pinch (zoom) and pan. This reads the turn of
 * the line between the two fingers; scene.ts turns the view by it round the point under the fingers' middle,
 * on top of the controls' own pinch and pan.
 *
 * A twist counts only once the fingers have turned TWIST_START between them, so a pinch that wobbles a little
 * does not turn the view; from then on every bit of turn counts, and the view catches up the turn it held back
 * over the next few moves (CATCH_UP a move): it ends turned as far as the fingers, no jump at the start (Tai
 * 2026-12-10: held back for good, the turn "did not stick to the fingers").
 */
export const TWIST_START = (10 * Math.PI) / 180;
/** Fingers this close: the line between them is too short to read a turn from. */
export const TWIST_MIN_PX = 40;
/** The share of the held-back turn given back at each move once the twist counts. */
export const CATCH_UP = 0.3;

interface P {
  x: number;
  y: number;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Twist {
  private pts = new Map<number, P>();
  private last: number | null = null;
  private sum = 0;
  private live = false;
  private owed = 0;

  down(id: number, x: number, y: number) {
    this.pts.set(id, { x, y });
    this.reset();
  }

  up(id: number) {
    if (this.pts.delete(id)) this.reset();
  }

  /** A finger moved: the turn to give the view now (radians, clockwise on screen), 0 when none. */
  move(id: number, x: number, y: number): number {
    if (!this.pts.has(id)) return 0;
    this.pts.set(id, { x, y });
    if (this.pts.size !== 2) return 0;
    const [a, b] = [...this.pts.entries()].sort((p, q) => p[0] - q[0]).map((e) => e[1]);
    if (Math.hypot(b.x - a.x, b.y - a.y) < TWIST_MIN_PX) {
      this.last = null;
      return 0;
    }
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    if (this.last === null) {
      this.last = angle;
      return 0;
    }
    const d = wrap(angle - this.last);
    this.last = angle;
    if (!this.live) {
      this.sum += d;
      if (Math.abs(this.sum) < TWIST_START) return 0;
      this.live = true;
      this.owed = this.sum - d;
    }
    const back = this.owed * CATCH_UP;
    this.owed -= back;
    return d + back;
  }

  /** The middle of the two fingers, while there are two. */
  middle(): P | null {
    if (this.pts.size !== 2) return null;
    const [a, b] = [...this.pts.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }

  private reset() {
    this.last = null;
    this.sum = 0;
    this.live = false;
    this.owed = 0;
  }
}
