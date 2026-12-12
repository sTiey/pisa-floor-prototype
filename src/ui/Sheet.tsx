import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { animateSpring, rubber, SPRING_AWAY, SPRING_BACK, SPRING_OPEN, VelocityTracker } from './motion';
import { T } from '../text';

/** What letting go of a sheet's handle does, from how far it was pulled (y px, down +) and how fast (v px/ms). */
export function sheetRelease(o: { y: number; v: number; h: number; tall?: boolean; canTall: boolean }): 'away' | 'short' | 'tall' | 'back' {
  // where it would come to rest if left going: a flick counts as far as a long pull
  const ahead = o.y + o.v * 120;
  if (ahead > Math.min(o.h * 0.33, 140) || (o.v > 0.6 && o.y > 8)) return o.tall && o.canTall ? 'short' : 'away';
  if (o.canTall && !o.tall && (ahead < -48 || (o.v < -0.6 && o.y < -8))) return 'tall';
  return 'back';
}
/** How far a sheet stretches up past its height, at most (px). */
const STRETCH_PX = 120;
/** A sheet put away is aimed this far past where it is gone (px), so it leaves at speed. */
const AWAY_PAST_PX = 40;
/** A finger that moves no more than this (px) is a tap. */
const TAP_PX = 6;

/**
 * The handle at the top of every sheet that comes up (Tai 2026-12-11: they all work the same, a bar to pull
 * up and down; no close buttons, the bar is there anyway). Pulled up: taller (where the sheet can be);
 * pulled down: shorter, and from its short height, away. A tap does what a pull would: taller and back, or
 * (a sheet that does not grow) away.
 *
 * Stuck to the finger (Tai 2026-12-12: "quick, smooth, with give and stretch"): the sheet moves with the finger
 * from its first pixel, set straight on the element (no render in between); down it slides, up it stretches,
 * ever less (a rubber band). Let go, it carries on at the finger's speed on a spring: back with a little give,
 * or away out of sight and then closed. A finger down again catches it where it is.
 */
export function SheetGrab(props: { tall?: boolean; onTall?: (tall: boolean) => void; onClose: () => void }) {
  const drag = useRef<{ id: number; y0: number; y: number; h: number; el: HTMLElement; vt: VelocityTracker; moved: boolean } | null>(null);
  // where the sheet is now (px, down +) and the spring moving it, if any
  const at = useRef(0);
  const stop = useRef<() => void>(() => {});
  const dragged = useRef(false);
  const P = useRef(props);
  P.current = props;
  // In the box with the bar (.dock-card): pulled down, the sheet gets shorter, so the one box does (what is in it goes
  // down with its top edge and out of sight at the line over the bar); pulled up, taller by a rubber band's worth.
  // A sheet on its own (the keypad): slid down and cut off where its bottom was.
  const place = (el: HTMLElement, y: number, h: number) => {
    at.current = y;
    const card = cardOf(el);
    if (card) {
      if (!y) return settle(el);
      const now = Math.max(0, h - y);
      el.classList.toggle('sinking', y > 0);
      el.style.minHeight = '0';
      el.style.maxHeight = 'none';
      el.style.height = `${now.toFixed(1)}px`;
      // the line over the bar too, at the very end (the box is then the capsule, to the pixel)
      el.style.borderBottomWidth = now < 1 ? '0' : '';
      // the box's top corners: the sheet's, down to the capsule's as the sheet goes (never past what the box's height
      // allows, or the browser shrinks every corner, the capsule's too)
      const r = Math.min(rootPx('--r-14'), rootPx('--r-bar') + now);
      card.style.borderTopLeftRadius = card.style.borderTopRightRadius = `${r.toFixed(1)}px`;
      return;
    }
    if (y >= 0) {
      el.style.transform = y ? `translateY(${y.toFixed(1)}px)` : '';
      el.style.clipPath = y ? sinkClip(el, y) : '';
      el.style.minHeight = el.style.maxHeight = el.style.boxSizing = '';
    } else {
      el.style.transform = el.style.clipPath = '';
      // exactly this tall (a sheet with more in it than shows must not jump to all of it)
      el.style.boxSizing = 'border-box';
      el.style.maxHeight = el.style.minHeight = `${(h - y).toFixed(1)}px`;
    }
  };
  const self = useRef<HTMLButtonElement>(null);
  const going = useRef(false);
  // slid down out of sight from where it is (at speed v), then closed: the same whether pulled, tapped, or put away
  // from outside (a name chosen, a tap on the view)
  const away = (el: HTMLElement, v: number, h = el.getBoundingClientRect().height + (cardOf(el) ? at.current : 0)) => {
    if (going.current) return;
    going.current = true;
    stop.current();
    hold(el, true);
    const end = awayAt(el, h);
    const gone = () => {
      stop.current();
      el.style.willChange = '';
      hold(el, false);
      // left as it is, out of sight, until it is taken away: put back to the stylesheet's height first, it showed at
      // full height for the few frames before React took it away (Tai 2026-12-12: "กระพริบ")
      P.current.onClose();
      // still here a moment on (closing did not take it away): back as it was
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (!el.isConnected) return;
          going.current = false;
          at.current = 0;
          settle(el);
        }),
      );
    };
    // aimed past the end and done on reaching it: out at speed, not easing in over the last few pixels
    stop.current = animateSpring(at.current, Math.max(v, 0.4), end + AWAY_PAST_PX, SPRING_AWAY, (x) => (x >= end ? gone() : place(el, x, h)), gone);
  };
  // In the box with the bar: up out of it on a spring, a little past its height and back (Tai 2026-12-12: it came all
  // at once). Before the first paint, so it never shows at full height first.
  useLayoutEffect(() => {
    const el = self.current?.closest<HTMLElement>('.sheet');
    if (!el || !cardOf(el)) return;
    // its height as the stylesheet has it (run twice in development: not the 0 the first run left)
    settle(el);
    const h = el.getBoundingClientRect().height;
    place(el, h, h);
    hold(el, true);
    stop.current = animateSpring(h, 0, 0, SPRING_OPEN, (x) => place(el, x, h), () => hold(el, false));
    const off = () => away(el, 0.4);
    el.addEventListener(AWAY, off);
    return () => {
      stop.current();
      el.removeEventListener(AWAY, off);
      // the box's corners, as the stylesheet has them, in the same commit that takes the sheet away
      const card = cardOf(el);
      if (card) card.style.borderTopLeftRadius = card.style.borderTopRightRadius = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => () => stop.current(), []);
  const down = () => (props.tall && props.onTall ? props.onTall(false) : props.onClose());
  return (
    <button
      ref={self}
      type="button"
      className="sheet-grab"
      aria-label={props.onTall && !props.tall ? T.expand : T.collapse}
      aria-expanded={props.onTall ? !!props.tall : undefined}
      onPointerDown={(e) => {
        const el = e.currentTarget.closest<HTMLElement>('.sheet');
        if (!el || drag.current) return;
        stop.current();
        // caught mid-way: the pull goes on from where the sheet is
        const y = at.current;
        // its height when let be: in the box it is drawn h - y tall either way; on its own, only a stretch changes it
        const h = el.getBoundingClientRect().height + (cardOf(el) ? y : Math.min(0, y));
        const vt = new VelocityTracker();
        vt.add(e.timeStamp, y);
        drag.current = { id: e.pointerId, y0: e.clientY - (y >= 0 ? y : -inverseRubber(-y)), y, h, el, vt, moved: false };
        if (!cardOf(el)) el.style.willChange = 'transform';
        hold(el, true);
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        const raw = e.clientY - d.y0;
        if (Math.abs(raw - d.y) > TAP_PX) d.moved = true;
        const y = raw >= 0 ? raw : -rubber(-raw, STRETCH_PX);
        d.vt.add(e.timeStamp, y);
        place(d.el, y, d.h);
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        drag.current = null;
        dragged.current = d.moved;
        const v = d.vt.speed(e.timeStamp), y = at.current, el = d.el, h = d.h;
        const end = () => {
          el.style.willChange = '';
          hold(el, false);
        };
        if (!d.moved) {
          // a tap: back where it was (it may have moved a pixel or two), and the click does the rest
          stop.current = animateSpring(y, 0, 0, SPRING_BACK, (x) => place(el, x, h), end);
          return;
        }
        const go = sheetRelease({ y, v, h, tall: P.current.tall, canTall: !!P.current.onTall });
        if (go === 'away') away(el, v, h);
        else {
          if (go === 'short') P.current.onTall?.(false);
          if (go === 'tall') P.current.onTall?.(true);
          // taller or shorter with more in it than shows: from where it is, the sheet's own height change takes it on
          // (a spring back to the old height first would dip before it grew)
          if (go !== 'back' && cardOf(el) && el.scrollHeight > h - y + 1) {
            handOff(el, h - y);
            end();
            return;
          }
          stop.current = animateSpring(y, v, 0, SPRING_BACK, (x) => place(el, x, h), end);
        }
      }}
      onPointerCancel={() => {
        const d = drag.current;
        if (!d) return;
        drag.current = null;
        stop.current = animateSpring(at.current, 0, 0, SPRING_BACK, (x) => place(d.el, x, d.h), () => {
          d.el.style.willChange = '';
          hold(d.el, false);
        });
      }}
      onClick={(e) => {
        // a tap (or a key) does what a pull would; a pull has already done it
        const was = dragged.current;
        dragged.current = false;
        if (was) return;
        if (props.onTall) return props.onTall(!props.tall);
        if (props.tall) return down();
        // away the same way a pull sends it: slid down out of sight, then closed
        const el = e.currentTarget.closest<HTMLElement>('.sheet');
        if (!el) return props.onClose();
        away(el, 0.4);
      }}
    />
  );
}

const AWAY = 'sheet:away';
/**
 * Puts away the sheet that is up out of the bar, the way its handle does (slid down, then closed): a name chosen, a
 * tap on the view (Tai 2026-12-12). False when there is none.
 */
export function putAway(): boolean {
  const el = document.querySelector('.dock-card > .sheet');
  if (!el) return false;
  el.dispatchEvent(new Event(AWAY));
  return true;
}

/** The box a sheet shares with the bar, if it is in one. */
const cardOf = (el: HTMLElement) => (el.parentElement?.classList.contains('dock-card') ? el.parentElement : null);
/** A length token on :root, in px. */
const rootPx = (name: string) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0;
/** Where a sheet is all the way down: in the box with the bar, no height left; on its own, past its bottom. */
const awayAt = (el: HTMLElement, h: number) => (cardOf(el) ? h : h + 24);

/** A sheet and its box as the stylesheet has them (after a pull). */
function settle(el: HTMLElement) {
  el.classList.remove('sinking');
  el.style.height = el.style.minHeight = el.style.maxHeight = el.style.transform = el.style.clipPath = el.style.boxSizing = el.style.borderBottomWidth = '';
  const card = cardOf(el);
  if (card) card.style.borderTopLeftRadius = card.style.borderTopRightRadius = '';
}

/** From `px` tall to the height the stylesheet gives it now, by the sheet's own transition. */
function handOff(el: HTMLElement, px: number) {
  settle(el);
  el.style.maxHeight = `${px.toFixed(1)}px`;
  void el.offsetHeight;
  requestAnimationFrame(() => (el.style.maxHeight = ''));
}

/** Marks the dock while a sheet in it is held or springing: what the sheet does then is not the dock's size. */
function hold(el: HTMLElement, on: boolean) {
  const dock = el.closest<HTMLElement>('.dock');
  if (!dock) return;
  if (on) dock.dataset.held = '1';
  else {
    delete dock.dataset.held;
    // the size it came to while held went unmeasured
    dock.dispatchEvent(new Event('settled'));
  }
}

/**
 * A sheet on its own (the keypad) slid y px down is cut off where its bottom was, round its bottom corners as it was:
 * it sinks out of sight there. A polygon, out past the top and sides so its shadow stays
 * (Safari cut the shadow to the box with an inset(), leaving dark square corners: Tai 2026-12-12).
 */
function sinkClip(el: HTMLElement, y: number): string {
  const w = el.offsetWidth, b = el.offsetHeight - y;
  // the corner as drawn wherever the sheet has got to (not made smaller when little of it is left: then it no longer
  // matched the bar's corner, and a sliver showed under it, Tai 2026-12-12)
  const r = Math.min(parseFloat(getComputedStyle(el).borderBottomLeftRadius) || 0, w / 2);
  const side = b - r;
  const out = 60, pts: string[] = [`${-out}px ${-out}px`, `${w + out}px ${-out}px`, `${w + out}px ${side}px`, `${w}px ${side}px`];
  for (let k = 0; k <= 8; k++) {
    const t = (k / 8) * (Math.PI / 2);
    pts.push(`${(w - r + r * Math.cos(t)).toFixed(1)}px ${(b - r + r * Math.sin(t)).toFixed(1)}px`);
  }
  for (let k = 0; k <= 8; k++) {
    const t = (k / 8) * (Math.PI / 2);
    pts.push(`${(r - r * Math.sin(t)).toFixed(1)}px ${(b - r + r * Math.cos(t)).toFixed(1)}px`);
  }
  pts.push(`0px ${side}px`, `${-out}px ${side}px`);
  return `polygon(${pts.join(', ')})`;
}

/** The finger's pull that shows as `y` px of stretch (rubber's inverse), so a sheet caught mid-stretch does not jump. */
function inverseRubber(y: number, dim = STRETCH_PX, c = 0.55): number {
  if (y <= 0) return 0;
  const f = Math.min(0.999, y / dim);
  return (dim / c) * (1 / (1 - f) - 1);
}

/** A sheet with a title over the lower part of the 3D view: the handle, the title, what it holds. */
export function Sheet(props: { title: string; onClose: () => void; children: ReactNode }) {
  const [tall, setTall] = useState(false);
  return (
    <div className={`sheet shop${tall ? ' tall' : ''}`} role="dialog" aria-label={props.title}>
      <SheetGrab tall={tall} onTall={setTall} onClose={props.onClose} />
      <div className="sheet-head">
        <b>{props.title}</b>
      </div>
      <div className="sheet-body">{props.children}</div>
    </div>
  );
}
