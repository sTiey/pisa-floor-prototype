import { useLayoutEffect, useRef } from 'react';
import { presetRoom, renumberRoom, roomNumbers } from '../plan/names';
import type { Plan, RoomPreset } from '../plan/types';
import { T } from '../text';
import { SheetGrab } from './Sheet';

// the rooms of a home (Tai 2026-12-09: a multipurpose room and a garage in, balcony and hallway out)
const PRESETS: RoomPreset[] = ['living', 'bed', 'kitchen', 'bath', 'multi', 'garage'];

const ROW = 40; // a wheel row (px); five rows show, the middle one is the choice

/**
 * One wheel of an iOS-style picker: rows scroll and snap, the one in the middle band is chosen (on the
 * scroll settling, or a row tapped glides there). Fades toward its top and bottom edges.
 */
function Wheel(props: { items: string[]; index: number; label: string; onChange: (i: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const settle = useRef(0);
  // a finger still on the wheel: not chosen yet, however long it rests (choosing now closes the sheet)
  const holding = useRef(false);
  // to the row picked from outside (opening, another wheel resetting this one), without a glide
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && Math.round(el.scrollTop / ROW) !== props.index) el.scrollTop = props.index * ROW;
  }, [props.index, props.items.length]);
  const read = () => {
    const el = ref.current;
    if (!el) return;
    const i = Math.max(0, Math.min(props.items.length - 1, Math.round(el.scrollTop / ROW)));
    if (i !== props.index) props.onChange(i);
  };
  return (
    <div
      ref={ref}
      className="wheel"
      role="listbox"
      aria-label={props.label}
      tabIndex={0}
      onScroll={() => {
        window.clearTimeout(settle.current);
        if (!holding.current) settle.current = window.setTimeout(read, 120);
      }}
      onTouchStart={() => {
        holding.current = true;
        window.clearTimeout(settle.current);
      }}
      onTouchEnd={() => {
        holding.current = false;
        window.clearTimeout(settle.current);
        settle.current = window.setTimeout(read, 160);
      }}
      onKeyDown={(e) => {
        const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
        if (!d) return;
        e.preventDefault();
        const i = Math.max(0, Math.min(props.items.length - 1, props.index + d));
        ref.current?.scrollTo({ top: i * ROW, behavior: 'smooth' });
      }}
    >
      {props.items.map((t, i) => (
        <button
          key={t}
          type="button"
          role="option"
          aria-selected={i === props.index}
          className="wheel-row"
          tabIndex={-1}
          // the row in the band tapped: chosen as it is (an unnamed room taking the name shown first)
          onClick={() => (i === props.index ? props.onChange(i) : ref.current?.scrollTo({ top: i * ROW, behavior: 'smooth' }))}
        >
          {t}
        </button>
      ))}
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
  return (
    <div className="sheet name-picker" role="dialog" aria-label={T.roomName}>
      <SheetGrab onClose={props.onClose} />
      <div className="name-picker-wheels">
        <span className="wheel-band" aria-hidden="true" />
        <Wheel items={PRESETS.map((p) => T.presets[p])} index={at} label={T.roomName} onChange={(i) => props.onDone(presetRoom(props.plan, props.roomId, PRESETS[i]))} />
        {nums && (
          <Wheel
            items={Array.from({ length: nums.count }, (_, i) => String(i + 1))}
            index={nums.current - 1}
            label={nums.label}
            onChange={(i) => props.onDone(renumberRoom(props.plan, props.roomId, i + 1))}
          />
        )}
      </div>
    </div>
  );
}
