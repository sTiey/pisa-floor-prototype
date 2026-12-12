import { useLayoutEffect, useRef } from 'react';
import type { Pt } from '../engine/types';
import type { FloorScene } from '../render/scene';
import { T } from '../text';
import type { CardTool } from './FloatCard';
import { GAP, layoutGrip, NEAR_PX, planeMatrix, REACH_SMALL, SIDE_GAIN } from './gripLayout';
import type { PlanHandle } from './handles';

/** The capsules are clear up to the first tilt of the view from straight down (degrees), gone past the second. */
const FADE_DEG = [15, 30];
/** The patch lies this high over the plan (m): on the floors and the ground, under nothing else. */
const LIFT = 0.01;
/** A finger moves this far (px) before its way is read and held: in and out, or to a side. */
const LOCK_PX = 12;
/**
 * Within this angle of in-and-out the edge is dragged; only past it does the finger go for a tool at the side
 * (Tai 2026-12-10: at 50 degrees, and lit after 10 px, the side tools came too easily).
 */
const MOVE_COS = Math.cos((60 * Math.PI) / 180);
/** The finger this far (px) to a side lights the tool there: let go and it is done. */
const PICK_PX = 32;
/** The arrow goes half as far as the finger, as if held back, up to its small head at the tool. */
const PUSH_MAX = GAP + 4;
/** The knob stands up or lies down by the screen way nearer the edge's own; it turns over only past this ratio. */
const TURN = 1.3;

/**
 * The knob is the grab arrow as before (Tai 2026-12-10: "an arrow like before, two big ways and two small"):
 * the 3D arrowhead's own outline (scene.ts headsGeometry, 1 = the arrow's length on screen), big up and down,
 * the ways the edge moves, and small (0.6) left and right, the ways to the tools; the dot in the middle.
 */
const head = (s: number, flip: boolean, across: boolean) => {
  const pts: [number, number][] = [[0.16, -0.22], [0.465, -0.03], [0.5, 0], [0.465, 0.03], [0.16, 0.22], [0.3, 0]];
  const [a, b, c, d, e, f] = pts.map(([x, y]) => {
    const along = (flip ? -x : x) * s, side = y * s;
    return (across ? [along, side] : [side, -along]).map((v) => +v.toFixed(4)).join(' ');
  });
  return `M${a}L${b}Q${c} ${d}L${e}Q${f} ${a}Z`;
};
/**
 * Three heads (Tai 2026-12-12: "out, and up and down is enough"): the big one out only, the small two to the tools.
 * Drawn standing (out up the screen: OUT_UP; down: OUT_DOWN) and turned like the knob; pulling in still moves the edge in.
 */
const SIDES = head(0.6, false, true) + head(0.6, true, true);
const OUT_UP = head(1, false, false) + SIDES;
const OUT_DOWN = head(1, true, false) + SIDES;

type Mode = 'idle' | 'move' | 'pick';
/** A finger already down (on the edge's arrow) that the joystick takes over as it comes up. */
export interface GripPress {
  id: number;
  x: number;
  y: number;
}

/**
 * A picked edge's joystick, in place of its arrow and card (Tai 2026-12-10, after Blender: "the edge only goes
 * in and out anyway; push the stick left or right for the tools"). One piece, laid out by direction:
 * - the knob lies across the wall: dragged in or out it moves the edge (chevrons on both ends say so, and
 *   it nudges once when it comes up);
 * - the two tools that put something into the wall (split it, a door in it; round a hole: split, remove)
 *   sit on its sides: push the knob to one and let go, or tap it;
 * - adding a room, which grows out past the wall, sits past the knob's outer end: a tap only (out is the drag).
 * It comes up the moment a finger goes down on the arrow, and that same finger drives it (`press`).
 * The way is read once, after the first few px, and held: dragging the wall never slides into a tool. A tool
 * at the side is done on letting go; back to the middle first, nothing is.
 * It lies flat on the floor by its edge, like the 3D arrows (Tai 2026-12-10: "not locked to the camera, not
 * turning with it; like the arrows that stay where they are"): a patch of floor in perspective, a patch px a
 * screen px across there; its words run the way that reads right side up.
 */
export function EdgeGrip(props: {
  scene: FloorScene;
  handle: PlanHandle;
  /** The tools on the knob's sides: the first on the left (or top) of the screen, the second on the right (or bottom). */
  along: CardTool[];
  /** The tool past the knob's outer end (tap only). */
  out?: CardTool;
  insets: { top: number; bottom: number };
  /** How far the edge has moved while dragged (shown by the knob), null when not dragged. */
  delta: string | null;
  /** A finger down on the arrow this came up for: it drives the knob from where it is. */
  press?: GripPress | null;
  onStart: () => void;
  /** The edge pushed out by `d` mm from where the drag started (in, when negative). */
  onMove: (d: number) => void;
  onEnd: () => void;
  onCancel: () => void;
  /** Dragged past what can be done: the knob and its distance turn red (Tai 2026-12-12). */
  over?: boolean;
  /** The knob pressed and let go without moving. */
  onTap?: () => void;
}) {
  const layer = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLButtonElement>(null);
  const arrows = useRef<SVGPathElement>(null);
  const tools = useRef<(HTMLButtonElement | null)[]>([]);
  const deltaRef = useRef<HTMLSpanElement>(null);
  const P = useRef(props);
  P.current = props;
  // the patch of floor the joystick lies on: on screen, the edge's way out and the way toward the first side
  // tool (the finger is read against these); how far the knob is pushed to a side while picking (patch px);
  // which floor way runs down the patch (kept while it still holds, so the words do not flip about)
  const geo = useRef<{ d: Pt; eS: Pt } | null>(null);
  const push = useRef(0);
  // adding a room goes beside the knob, on the side the first tool is not, never past its end: there it ran off a
  // phone's side on a side edge (Tai 2026-12-12: "above or below"), and on a bottom edge it sat behind the undo and
  // redo buttons over the bar (Tai 2026-12-12: "left and right instead")
  const beside = useRef(false);
  // the edge's way out runs across the screen (a side edge): a finger dragging it takes it SIDE_GAIN times as far
  const sideways = useRef(false);
  const sideTools = () => (beside.current && P.current.out ? [...P.current.along, P.current.out] : P.current.along);
  const down = useRef<number | null>(null);
  const plane = useRef<HTMLDivElement>(null);
  const adopt = useRef<(p: GripPress) => void>(() => {});
  const { scene, insets } = props;
  const { at, dir } = props.handle;

  const place = useRef(() => {});
  place.current = () => {
    const el = layer.current, g = knob.current, pl = plane.current;
    if (!el || !g || !pl) return;
    const h = P.current.handle;
    const away = () => {
      geo.current = null;
      el.classList.add('away');
    };
    // the edge's outer line (past its wall; round a hole, the edge itself): the patch's 0,0
    const wallMm = h.out?.mm ?? 0;
    const C: Pt = { x: h.at.x + h.dir.x * wallMm, y: h.at.y + h.dir.y * wallMm };
    const scr = (p: Pt) => scene.project(p.x, p.y, LIFT);
    const s0 = scr(C);
    const way = (w: Pt) => {
      const s = scr({ x: C.x + w.x * 300, y: C.y + w.y * 300 });
      const L = Math.hypot(s.x - s0.x, s.y - s0.y) || 1;
      return { x: (s.x - s0.x) / L, y: (s.y - s0.y) / L, ok: s.ok };
    };
    const u = h.dir, v = { x: -u.y, y: u.x };
    const du = way(u), dv = way(v);
    if (!s0.ok || !du.ok || !dv.ok) return away();
    // the patch's down: the floor way (out, in, or either way along the wall) running most down the screen,
    // so the words read the right way up; its across: the way along the other line running to the right
    const ways = [u, { x: -u.x, y: -u.y }, v, { x: -v.x, y: -v.y }];
    const downs = [du.y, -du.y, dv.y, -dv.y];
    let best = downs.indexOf(Math.max(...downs));
    if (down.current !== null && downs[down.current] * TURN >= downs[best]) best = down.current;
    down.current = best;
    const D = ways[best];
    const across = best < 2 ? [dv.x, v] : [du.x, u];
    const R = (across[0] as number) >= 0 ? (across[1] as Pt) : { x: -(across[1] as Pt).x, y: -(across[1] as Pt).y };
    // a patch px is a screen px across the screen there, as the 3D arrows are sized
    const sR = scr({ x: C.x + R.x * 1000, y: C.y + R.y * 1000 });
    const mmpp = 1000 / (Math.hypot(sR.x - s0.x, sR.y - s0.y) || 1);
    const floorAt = (x: number, y: number) => ({ x: C.x + (R.x * x + D.x * y) * mmpp, y: C.y + (R.y * x + D.y * y) * mmpp });
    const m = planeMatrix((x, y) => scr(floorAt(x, y)));
    if (!m) return away();
    el.classList.remove('away');
    pl.style.transform = m;
    // the capsules only while the view looks down on the floor (Tai 2026-12-10): as it tilts away and they start
    // to skew they fade, gone past FADE_DEG; back over the top, clear again. The tilt is read off the floor at
    // the middle of the view: a step down the screen covers 1/cos(tilt) of a step across
    const box = el.getBoundingClientRect(), mx = box.left + box.width / 2, my = box.top + box.height / 2;
    const fx = [scene.floorPoint(mx - 40, my), scene.floorPoint(mx + 40, my)], fy = [scene.floorPoint(mx, my - 40), scene.floorPoint(mx, my + 40)];
    const wide = fx[0] && fx[1] ? Math.hypot(fx[1].x - fx[0].x, fx[1].y - fx[0].y) : 0;
    const deep = fy[0] && fy[1] ? Math.hypot(fy[1].x - fy[0].x, fy[1].y - fy[0].y) : Infinity;
    const tilt = (Math.acos(Math.max(-1, Math.min(1, wide / deep))) * 180) / Math.PI;
    const show = Math.max(0, Math.min(1, (FADE_DEG[1] - tilt) / (FADE_DEG[1] - FADE_DEG[0])));
    el.style.setProperty('--tools', show.toFixed(2));
    el.classList.toggle('tilted', show < 0.5);
    // in the patch: out, and along the wall toward the first side tool (left, or up)
    const q = { x: Math.round(u.x * R.x + u.y * R.y), y: Math.round(u.x * D.x + u.y * D.y) };
    const e = q.x ? { x: 0, y: -1 } : { x: -1, y: 0 };
    const eS = way({ x: R.x * e.x + D.x * e.y, y: R.y * e.x + D.y * e.y });
    geo.current = { d: du, eS };
    sideways.current = !!q.x;
    beside.current = !!P.current.out && P.current.along.length < 2;
    tools.current[P.current.along.length]?.classList.toggle('tip', !!P.current.out && !beside.current);
    const lay = layoutGrip({ q, e, sides: sideTools().length, tip: !!P.current.out && !beside.current, sizes: tools.current.map((b) => ({ w: b?.offsetWidth || 96, h: b?.offsetHeight || 44 })) });
    const s = lay.knob, k = push.current;
    g.style.transform = `translate(${s.x + e.x * k}px, ${s.y + e.y * k}px) rotate(${q.x ? 90 : 0}deg)`;
    // the big head the way out: turned a quarter clockwise, up is right
    const d = q.y > 0 || q.x < 0 ? OUT_DOWN : OUT_UP;
    if (arrows.current && arrows.current.getAttribute('d') !== d) arrows.current.setAttribute('d', d);
    const near = q.x ? `translateY(${d === OUT_UP ? NEAR_PX : -NEAR_PX}px)` : '';
    const svg = arrows.current?.ownerSVGElement;
    if (svg && svg.style.transform !== near) svg.style.transform = near;
    lay.tools.forEach((p, i) => {
      const b = tools.current[i];
      if (b) b.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`;
    });
    // while dragged, how far: beside the arrow, where the second side tool was
    if (deltaRef.current) {
      const r = REACH_SMALL + GAP + 36;
      deltaRef.current.style.transform = `translate(${s.x - e.x * r}px, ${s.y - e.y * r}px)`;
    }
  };

  useLayoutEffect(() => {
    place.current();
    const off = scene.onViewChange(() => place.current());
    // the view, and each tool (its word's width settles once the font is in)
    const ro = new ResizeObserver(() => place.current());
    if (layer.current) ro.observe(layer.current);
    tools.current.forEach((b) => b && ro.observe(b));
    return () => {
      off();
      ro.disconnect();
    };
  }, [scene]);
  // the edge moved (dragged, undone, another edge): the knob goes with it
  useLayoutEffect(() => place.current(), [insets, at.x, at.y, dir.x, dir.y, props.delta]);

  // ---- one finger drives the knob (down on it, or on the arrow it came up for); a second finger anywhere gives
  // it up (two fingers are the view's, always)
  useLayoutEffect(() => {
    const g = knob.current, el = layer.current;
    if (!g || !el) return;
    // where the finger is taken to be (e: the edge goes with this, ahead of the finger on a side edge) and where it last was
    let down: { id: number; x: number; y: number; p0: Pt; mode: Mode; lit: number; e: Pt; last: Pt } | null = null;
    let frame = 0, pending: { x: number; y: number } | null = null;
    const moveTo = (x: number, y: number) => {
      const p = scene.floorPoint(x, y), h = P.current.handle;
      if (!p || !down) return;
      P.current.onMove(((p.x - down.p0.x) * h.dir.x + (p.y - down.p0.y) * h.dir.y) * (h.sign ?? 1));
    };
    const light = (i: number) => {
      if (!down || down.lit === i) return;
      down.lit = i;
      tools.current.forEach((b, j) => b?.classList.toggle('lit', j === i));
    };
    const end = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      pending = null;
      push.current = 0;
      tools.current.forEach((b) => b?.classList.remove('lit'));
      el.classList.remove('picking');
      g.classList.remove('held');
      place.current();
    };
    const start = (id: number, x: number, y: number) => {
      const p0 = scene.floorPoint(x, y);
      if (!p0) return false;
      down = { id, x, y, p0, mode: 'idle', lit: -1, e: { x, y }, last: { x, y } };
      g.classList.add('held');
      return true;
    };
    adopt.current = (p) => {
      if (!down) start(p.id, p.x, p.y);
    };
    const onDown = (e: PointerEvent) => {
      if (down || !start(e.pointerId, e.clientX, e.clientY)) return;
      e.preventDefault();
      try {
        g.setPointerCapture(e.pointerId);
      } catch {
        // not a live pointer: moves are read on the window anyway
      }
    };
    const onMove = (e: PointerEvent) => {
      if (!down || e.pointerId !== down.id) return;
      // the finger's step since the last move: as it is, or further (a side edge, dragged by a finger)
      const step = { x: e.clientX - down.last.x, y: e.clientY - down.last.y };
      const gain = down.mode === 'move' && sideways.current && e.pointerType === 'touch' ? SIDE_GAIN : 1;
      down.e = { x: down.e.x + step.x * gain, y: down.e.y + step.y * gain };
      down.last = { x: e.clientX, y: e.clientY };
      const v = { x: e.clientX - down.x, y: e.clientY - down.y };
      if (down.mode === 'idle') {
        const n = Math.hypot(v.x, v.y);
        if (n < LOCK_PX || !geo.current) return;
        const { d } = geo.current;
        // the way is read once (against the edge's own way out on screen) and held for the rest of this drag
        // with the capsules faded (a tilted view) there is nothing to the sides to pick: the edge moves
        down.mode = Math.abs((v.x * d.x + v.y * d.y) / n) >= MOVE_COS || sideTools().length === 0 || el.classList.contains('tilted') ? 'move' : 'pick';
        if (down.mode === 'move') P.current.onStart();
        else el.classList.add('picking');
      }
      if (down.mode === 'move') {
        pending = { ...down.e };
        if (!frame)
          frame = requestAnimationFrame(() => {
            frame = 0;
            if (pending) moveTo(pending.x, pending.y);
          });
        return;
      }
      // picking: the knob goes after the finger to the side, held back, as far as the tools
      const gq = geo.current;
      if (!gq) return;
      const k = v.x * gq.eS.x + v.y * gq.eS.y;
      push.current = Math.sign(k) * Math.min(PUSH_MAX, Math.abs(k) / 2);
      place.current();
      const i = k >= PICK_PX ? 0 : k <= -PICK_PX ? 1 : -1;
      light(i < sideTools().length ? i : -1);
    };
    const onUp = (e: PointerEvent) => {
      if (!down || e.pointerId !== down.id) return;
      const d = down;
      down = null;
      if (d.mode === 'move') {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        if (e.type === 'pointercancel') {
          end();
          return P.current.onCancel();
        }
        moveTo(d.e.x, d.e.y);
        end();
        return P.current.onEnd();
      }
      end();
      if (d.mode === 'pick') {
        // let go on a lit tool: it is done; back in the middle: nothing
        const t = e.type === 'pointerup' && d.lit >= 0 ? sideTools()[d.lit] : undefined;
        if (t && !t.disabled) t.onClick();
        return;
      }
      if (e.type !== 'pointerup') return;
      // pressed and let go: the knob shows again which ways it goes
      g.classList.remove('nudge');
      void g.offsetWidth;
      g.classList.add('nudge');
      P.current.onTap?.();
    };
    const other = (e: PointerEvent) => {
      if (!down || e.pointerId === down.id) return;
      const moved = down.mode === 'move';
      try {
        g.releasePointerCapture(down.id);
      } catch {
        // not held
      }
      down = null;
      end();
      if (moved) P.current.onCancel();
    };
    // the touch is read from pointer events only: the click a phone sends after the finger lifts would land on
    // whatever the knob just put under it (a door's card, a new room's)
    const noClick = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
    };
    g.addEventListener('touchend', noClick, { passive: false });
    g.addEventListener('pointerdown', onDown);
    // on the window: a finger that went down on the arrow is not over the knob
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('pointerdown', other, true);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      adopt.current = () => {};
      g.removeEventListener('touchend', noClick);
      g.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('pointerdown', other, true);
    };
  }, [scene]);
  // a finger down on the arrow: the knob is in its hand from the start
  useLayoutEffect(() => {
    if (props.press) adopt.current(props.press);
  }, [props.press]);

  const all = [...props.along, ...(props.out ? [props.out] : [])];
  const dragging = props.delta !== null;
  return (
    <div ref={layer} className={['edge-grip-layer', dragging ? 'dragging' : '', props.over ? 'over' : ''].filter(Boolean).join(' ')}>
      <div ref={plane} className="edge-grip-plane">
      <button ref={knob} type="button" className="edge-grip nudge" aria-label={T.moveEdge}>
        <span className="edge-grip-body">
          <svg viewBox="-0.5 -0.5 1 1" aria-hidden="true">
            <path ref={arrows} d={OUT_UP} />
            <circle r="0.075" />
          </svg>
        </span>
      </button>
      <span ref={deltaRef} className="edge-grip-delta num" aria-live="polite">
        {props.delta}
      </span>
      {all.map((t, i) => (
        <button
          key={t.key}
          ref={(b) => {
            tools.current[i] = b;
          }}
          type="button"
          title={t.label}
          className={[t.danger ? 'edge-tool danger' : 'edge-tool', props.out && i === all.length - 1 ? 'tip' : ''].join(' ')}
          disabled={t.disabled}
          onClick={t.onClick}
        >
          <span className="edge-tool-icon">
            <t.icon size={20} aria-hidden="true" />
          </span>
          <span className="edge-tool-label">{t.label}</span>
        </button>
      ))}
      </div>
    </div>
  );
}
