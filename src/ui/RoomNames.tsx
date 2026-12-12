import { useEffect, useLayoutEffect, useRef } from 'react';
import { animateGlide, animateSpring, glideStop, rubber, SPRING_BACK, VelocityTracker } from './motion';
import { presetRoom, renumberRoom, roomNumbers } from '../plan/names';
import type { Plan, RoomPreset } from '../plan/types';
import { T } from '../text';
import { putAway, SheetGrab } from './Sheet';

// the rooms of a home (Tai 2026-12-09: a multipurpose room and a garage in, balcony and hallway out)
const PRESETS: RoomPreset[] = ['living', 'bed', 'kitchen', 'bath', 'multi', 'garage'];

const ROW = 40; // a wheel row (px); five rows show, the middle one is the choice
/** The band the choice sits in, from the wheel's top (px): two rows above it. */
const BAND = ROW * 2;
/** Past either end a wheel still follows the finger, ever less, at most this far (px). */
const WHEEL_STRETCH = ROW * 2;
/** The row in the band this much bigger than the ones beside it; two rows off, this much smaller again. */
const ROW_BIG = 1.16;
const ROW_SMALL = 0.08;
/** A finger that moves no more than this (px) taps a row. */
const TAP_PX = 6;

/**
 * One wheel of an iOS-style picker, moved by our own hand (Tai 2026-12-12: the browser's scrolling "ไม่ลื่นไหล", and
 * it chose on a timer however the wheel was still going): the rows follow the finger from its first pixel, past the
 * ends on a rubber band; let go, they coast at the finger's speed and come to rest on a row, and that row is chosen.
 * The row nearest the band is drawn as the choice all the way (not only once chosen). A row tapped glides to the band
 * and is chosen; the row in the band tapped is chosen as it is.
 */
function Wheel(props: { items: string[]; index: number; label: string; onChange: (i: number) => void; onGrab?: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  // how far the rows have gone (px, row i in the band at i * ROW), and the motion taking them on, if any
  const at = useRef(props.index * ROW);
  const stop = useRef<() => void>(() => {});
  const drag = useRef<{ id: number; y0: number; x0: number; vt: VelocityTracker; moved: boolean } | null>(null);
  const P = useRef(props);
  P.current = props;
  const max = (props.items.length - 1) * ROW;
  // the rows where they are now: set on the elements, no render in between
  const place = (x: number) => {
    at.current = x;
    const t = track.current;
    if (!t) return;
    t.style.transform = `translate3d(0, ${(BAND - x).toFixed(2)}px, 0)`;
    const near = Math.round(x / ROW);
    t.querySelectorAll<HTMLElement>('.wheel-row').forEach((r, i) => {
      const d = Math.min(2.5, Math.abs(i * ROW - x) / ROW);
      r.style.opacity = (1 - d * 0.26).toFixed(3);
      // the one in the band bigger than those beside it (Tai 2026-12-12), growing as it comes in
      r.style.transform = `scale(${(d <= 1 ? ROW_BIG - (ROW_BIG - 1) * d : 1 - ROW_SMALL * (Math.min(d, 2) - 1)).toFixed(3)})`;
      r.classList.toggle('near', i === near);
    });
  };
  // come to rest on row i: chosen (if it is not the one already)
  const rest = (i: number) => {
    if (i !== P.current.index) P.current.onChange(i);
  };
  const goTo = (i: number, v = 0) => {
    stop.current();
    const to = Math.max(0, Math.min(P.current.items.length - 1, i)) * ROW;
    stop.current = animateGlide(at.current, v, to, place, () => rest(to / ROW));
  };
  // to the row picked from outside (opening, a name chosen, another wheel resetting this one), unless a finger or a
  // glide has it
  useLayoutEffect(() => {
    if (drag.current) return;
    if (Math.round(at.current / ROW) !== props.index || !track.current?.style.transform) {
      stop.current();
      place(props.index * ROW);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.index, props.items.length]);
  useEffect(() => () => stop.current(), []);
  return (
    <div
      ref={box}
      className="wheel"
      role="listbox"
      aria-label={props.label}
      tabIndex={0}
      onPointerDown={(e) => {
        if (drag.current) return;
        stop.current();
        props.onGrab?.();
        const vt = new VelocityTracker();
        vt.add(e.timeStamp, at.current);
        // caught mid-stretch past an end: on from where it shows
        drag.current = { id: e.pointerId, y0: e.clientY, x0: at.current, vt, moved: false };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        const dy = e.clientY - d.y0;
        if (Math.abs(dy) > TAP_PX) d.moved = true;
        if (!d.moved) return;
        const raw = d.x0 - dy;
        const x = raw < 0 ? -rubber(-raw, WHEEL_STRETCH) : raw > max ? max + rubber(raw - max, WHEEL_STRETCH) : raw;
        d.vt.add(e.timeStamp, x);
        place(x);
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        drag.current = null;
        if (!d.moved) {
          // a tap: the row under the finger to the band (the band's own row: chosen as it is). From where the finger
          // is, not the event's target: held by the wheel, that is the wheel
          const top = e.currentTarget.getBoundingClientRect().top;
          const i = Math.max(0, Math.min(props.items.length - 1, Math.round((e.clientY - top - BAND - ROW / 2 + at.current) / ROW)));
          if (i === Math.round(at.current / ROW) && Math.abs(at.current - i * ROW) < 1) return props.onChange(i);
          return goTo(i);
        }
        const v = d.vt.speed(e.timeStamp);
        stop.current();
        // past an end: back to it on a spring; else coast to the row it would come to rest on
        const x = at.current;
        const to = x < 0 || x > max ? Math.max(0, Math.min(max, x)) : glideStop(x, v, ROW, max);
        stop.current = x < 0 || x > max ? animateSpring(x, v, to, SPRING_BACK, place, () => rest(to / ROW)) : animateGlide(x, v, to, place, () => rest(to / ROW));
      }}
      onPointerCancel={() => {
        if (!drag.current) return;
        drag.current = null;
        goTo(Math.round(at.current / ROW));
      }}
      onKeyDown={(e) => {
        const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
        if (!d) return;
        e.preventDefault();
        goTo(Math.round(at.current / ROW) + d);
      }}
    >
      <div ref={track} className="wheel-track">
        {props.items.map((t, i) => (
          <div key={t} role="option" aria-selected={i === props.index} className="wheel-row">
            {t}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * The room's name from the bar (Tai 2026-12-10: in place of the card in the 3D view; "iOS-style"): a sheet
 * over the bar with a wheel of the ready-made names and, when two or more rooms share the kind, a wheel of
 * their numbers (the room that had the number takes this one's). No OK, no close (Tai 2026-12-11): a name
 * or a number chosen (the wheel come to rest, or a row tapped) is the room's, and the sheet goes; the handle
 * puts it away unchanged.
 */
export function RoomNamePicker(props: { plan: Plan; roomId: string; onDone: (next: Plan) => void; onClose: () => void }) {
  const room = props.plan.rooms.find((r) => r.id === props.roomId);
  const at = Math.max(0, PRESETS.indexOf(room?.preset as RoomPreset));
  const nums = roomNumbers(props.plan, props.roomId);
  // chosen: the room's name now (the bar shows it), and after a moment to see it the sheet goes down; the work the
  // new name sets off is done in that moment, not while the sheet moves (Tai 2026-12-12: it went at once, and jerked)
  const later = useRef(0);
  const wait = () => window.clearTimeout(later.current);
  useEffect(() => wait, []);
  const chose = (next: Plan) => {
    props.onDone(next);
    wait();
    later.current = window.setTimeout(putAway, CHOSEN_HOLD_MS);
  };
  return (
    <div className="sheet name-picker" role="dialog" aria-label={T.roomName}>
      <SheetGrab onClose={props.onClose} />
      <div className="name-picker-wheels">
        <span className="wheel-band" aria-hidden="true" />
        <Wheel items={PRESETS.map((p) => T.presets[p])} index={at} label={T.roomName} onGrab={wait} onChange={(i) => chose(presetRoom(props.plan, props.roomId, PRESETS[i]))} />
        {nums && (
          <Wheel
            items={Array.from({ length: nums.count }, (_, i) => String(i + 1))}
            index={nums.current - 1}
            label={nums.label}
            onGrab={wait}
            onChange={(i) => chose(renumberRoom(props.plan, props.roomId, i + 1))}
          />
        )}
      </div>
    </div>
  );
}

/** A name chosen stays this long in the band before the sheet goes down (ms). */
const CHOSEN_HOLD_MS = 360;
