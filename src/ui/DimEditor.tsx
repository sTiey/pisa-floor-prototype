import { T } from '../text';
import { NumField } from './controls';

const STEP = 0.1;

/**
 * One-row bar at the top of the 3D view: change one room size with big +/- buttons, no keyboard
 * needed. It sits at the top because the label being changed is usually near the bottom.
 */
export function DimEditor(props: { label: string; value: number; min: number; max: number; onChange: (v: number) => void; onDone: () => void }) {
  const set = (v: number) => props.onChange(Math.round(Math.min(props.max, Math.max(props.min, v)) * 100) / 100);
  return (
    <div className="dim-editor" role="dialog" aria-label={props.label}>
      <button type="button" className="big-step" aria-label={`${props.label} ${T.minus10}`} disabled={props.value <= props.min} onClick={() => set(props.value - STEP)}>
        {T.minus10}
      </button>
      <div className="dim-editor-value">
        <span>{props.label}</span>
        <NumField label={props.label} unit={T.metre} value={props.value} min={props.min} max={props.max} onChange={set} hideLabel />
      </div>
      <button type="button" className="big-step" aria-label={`${props.label} ${T.plus10}`} disabled={props.value >= props.max} onClick={() => set(props.value + STEP)}>
        {T.plus10}
      </button>
      <button type="button" className="primary small" onClick={props.onDone}>
        {T.done}
      </button>
    </div>
  );
}
