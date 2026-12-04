import { T } from '../text';
import { NumField } from './controls';

/**
 * Bar at the top of the 3D view: change one size with -10 -1 +1 +10 cm buttons, no keyboard needed.
 * It sits at the top because the label being changed is usually near the bottom.
 */
export function DimEditor(props: { label: string; valueMm: number; minMm: number; maxMm: number; onChange: (mm: number) => void; onDone: () => void }) {
  const set = (mm: number) => props.onChange(Math.round(Math.min(props.maxMm, Math.max(props.minMm, mm))));
  const step = (cm: number, text: string) => (
    <button
      type="button"
      className="big-step"
      aria-label={`${props.label} ${text} ${T.cmUnit}`}
      disabled={cm < 0 ? props.valueMm <= props.minMm : props.valueMm >= props.maxMm}
      onClick={() => set(props.valueMm + cm * 10)}
    >
      {text}
    </button>
  );
  return (
    <div className="dim-editor" role="dialog" aria-label={props.label}>
      <div className="dim-editor-head">
        <span>{props.label}</span>
        <button type="button" className="primary small" onClick={props.onDone}>
          {T.done}
        </button>
      </div>
      <div className="dim-editor-row">
        {step(-10, T.minus10)}
        {step(-1, T.minus1)}
        <NumField label={props.label} unit={T.metre} valueMm={props.valueMm} minMm={props.minMm} maxMm={props.maxMm} onChange={set} hideLabel />
        {step(1, T.plus1)}
        {step(10, T.plus10)}
      </div>
      <p className="hint">{T.typeHint}</p>
    </div>
  );
}
