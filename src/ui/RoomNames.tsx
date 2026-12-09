import type { RoomPreset } from '../plan/types';
import { T } from '../text';

// the rooms of a home (Tai 2026-12-09: a multipurpose room and a garage in, balcony and hallway out)
const PRESETS: RoomPreset[] = ['living', 'bed', 'kitchen', 'bath', 'multi', 'garage'];

/**
 * Ready-made room names, on the room's card in place of its tools (Tai 2026-12-09: the eye stays by the
 * room, no sheet rising from below); a bathroom turns the wet-room lines on by itself.
 */
export function RoomNames(props: { preset?: RoomPreset; onPick: (p: RoomPreset) => void }) {
  return (
    <div className="float-card-names">
      {PRESETS.map((p) => (
        <button key={p} type="button" className="choice" aria-pressed={props.preset === p} onClick={() => props.onPick(p)}>
          {T.presets[p]}
        </button>
      ))}
    </div>
  );
}

/**
 * A kind's numbers as small circles under the room's name in the card's head, the room's own filled: tap
 * one, this room takes it and the room that had it takes this one's (Tai 2026-12-09: the big bedroom as 1;
 * a row of numbered names under the names was one row too many).
 */
export function RoomNumbers(props: { label: string; count: number; current: number; onPick: (n: number) => void }) {
  return (
    <div className="float-card-nums">
      {Array.from({ length: props.count }, (_, i) => i + 1).map((n) => (
        <button key={n} type="button" aria-label={`${props.label} ${n}`} aria-pressed={props.current === n} onClick={() => props.onPick(n)}>
          {n}
        </button>
      ))}
    </div>
  );
}
