import type { RoomPreset } from '../plan/types';
import { T } from '../text';

const PRESETS: RoomPreset[] = ['living', 'bed', 'kitchen', 'bath', 'balcony', 'hall'];

/** Ready-made room names; a bathroom or balcony turns the wet-room lines on by itself. */
export function RoomNameSheet(props: { preset?: RoomPreset; onPick: (p: RoomPreset) => void }) {
  return (
    <div className="choices name-grid">
      {PRESETS.map((p) => (
        <button key={p} type="button" className="choice" aria-pressed={props.preset === p} onClick={() => props.onPick(p)}>
          {T.presets[p]}
        </button>
      ))}
    </div>
  );
}
