/*
 * Pisa railing: how its posts, mid posts and pickets fall along a run, ported from stair_project
 * (stair_core/pisa_layout.py, itself ported from the Pisa web viewer: e0 / v2 / In / en / $t). A run is a
 * line of posts (`RailNode`, one at each end and each corner); between two posts the rail is one span of
 * the Pisa configurator, `o` = the posts' distance less 0.14 m (each end post stands 0.07 m past its span).
 * Millimetres, heights from the floor this plan is drawn on. No DOM.
 */

/** Picket pitch along the rail: a sloped span (a stair) and a level one (a landing, a balcony). */
export const PITCH_MM = { slope: 145, flat: 122 } as const;
/** A post's centre this far in from the edge of what it stands on (its 130 mm base plate stays on it). */
export const RAIL_INSET_MM = 70;
/** A span is this much shorter than the distance between its posts' centres (0.07 m at each end). */
const SPAN_EXTRA_MM = 140;

/** Slots of a level span `cm` long (e0). */
export const flatSlots = (cm: number) => (cm <= 18.3 ? 1 : Math.ceil((cm - 6.1) / 12.2));
/** Slots of a sloped span `cm` long (v2). */
export const slopeSlots = (cm: number) => Math.max(1, Math.floor((cm * 7) / 100 + 0.5));

/** Mid posts in a span `m` metres long (In). */
export function midCount(m: number, slope: boolean): number {
  if (m > 8) return 3 + Math.ceil((m - 8) / 2);
  if (m > 6) return 3;
  if (slope) return m > 4 ? 2 : m > 2 ? 1 : 0;
  return m > 2 ? 2 : 0;
}

/** The slots shared out between the panels the mid posts make, each mid post taking one (en). */
export function panels(total: number, mids: number): number[] {
  if (mids === 0) return [total];
  const t = total - mids, o = mids + 1;
  const s = Math.floor(t / o), n = t % o;
  const a = Array.from({ length: o }, () => s);
  if (n === 1) a[Math.floor(o / 2)] += 1;
  else if (n === 2) {
    a[0] += 1;
    a[o - 1] += 1;
  } else if (n === 3) {
    a[0] += 1;
    a[o - 1] += 1;
    a[Math.floor(o / 2)] += 1;
  } else if (n > 3) for (let r = 0; r < n; r++) a[Math.floor((r * o) / n)] += 1;
  return a;
}

/** A post: where it stands, the floor under it and the heights of the handrail and bottom rail there (centres). */
export interface RailNode {
  x: number;
  y: number;
  foot: number;
  top: number;
  bottom: number;
}

export interface RailSpan {
  a: RailNode;
  b: RailNode;
  slope: boolean;
  /** The length the Pisa configurator takes for this span (whole centimetres). */
  cm: number;
}

export interface RailLayout {
  posts: RailNode[];
  /** Mid posts: from the floor under them up to the handrail. */
  mids: RailNode[];
  pickets: { x: number; y: number; bottom: number; top: number }[];
  spans: RailSpan[];
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * A run's posts, spans, mid posts and pickets. `closed`: the last post joins the first. `footAt` gives the
 * floor height under a mid post (a stair's tread); without it the floor runs straight from post to post.
 */
export function layRail(nodes: RailNode[], closed = false, footAt?: (x: number, y: number) => number | null): RailLayout {
  const out: RailLayout = { posts: [...nodes], mids: [], pickets: [], spans: [] };
  if (nodes.length < 2) return out;
  const n = closed ? nodes.length : nodes.length - 1;
  for (let i = 0; i < n; i++) {
    const a = nodes[i], b = nodes[(i + 1) % nodes.length];
    const plan = Math.hypot(b.x - a.x, b.y - a.y);
    const rise = b.top - a.top;
    const slope = Math.abs(rise) > 1;
    const L = Math.hypot(plan, rise);
    const cm = Math.max(10, Math.round((L - SPAN_EXTRA_MM) / 10));
    out.spans.push({ a, b, slope, cm });
    const slots = slope ? slopeSlots(cm) : flatSlots(cm);
    const mids = midCount(cm / 100, slope);
    const pitch = slope ? PITCH_MM.slope : PITCH_MM.flat;
    // the slots in order, centred on the span; a mid post takes the slot between two panels
    const items: ('picket' | 'mid')[] = [];
    panels(slots, mids).forEach((count, g, all) => {
      for (let k = 0; k < count; k++) items.push('picket');
      if (g < all.length - 1) items.push('mid');
    });
    items.forEach((kind, k) => {
      const t = Math.min(1, Math.max(0, (L / 2 + (k + 0.5 - items.length / 2) * pitch) / L));
      const x = lerp(a.x, b.x, t), y = lerp(a.y, b.y, t);
      const top = lerp(a.top, b.top, t), bottom = lerp(a.bottom, b.bottom, t);
      if (kind === 'picket') out.pickets.push({ x, y, bottom, top });
      else out.mids.push({ x, y, foot: footAt?.(x, y) ?? lerp(a.foot, b.foot, t), top, bottom });
    });
  }
  return out;
}
