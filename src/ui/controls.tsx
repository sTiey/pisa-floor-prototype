import { useEffect, useState, type ReactNode } from 'react';
import { parseLength, parseShort } from './parse';

export function Seg<V extends string | number>(props: {
  label: string;
  value: V;
  options: { value: V; label: ReactNode }[];
  onChange: (v: V) => void;
}) {
  return (
    <div className="seg" role="group" aria-label={props.label}>
      {props.options.map((o) => (
        <button key={String(o.value)} type="button" aria-pressed={o.value === props.value} onClick={() => props.onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A length shown in metres; accepts "420" (cm) or "4.20" (m). Keeps the typing until it parses. */
/** commitOnBlur: apply only when the person finishes typing (for values where a half-typed number reshapes the room). */
/** short: offsets and small sizes, where a whole number is centimetres and 0 is allowed. */
export function NumField(props: { label: string; unit: string; valueMm: number; minMm: number; maxMm: number; onChange: (mm: number) => void; hideLabel?: boolean; commitOnBlur?: boolean; short?: boolean }) {
  const parse = props.short ? parseShort : parseLength;
  const show = (mm: number) => (mm / 1000).toFixed(2);
  const [text, setText] = useState(show(props.valueMm));
  useEffect(() => setText(show(props.valueMm)), [props.valueMm]);
  const ok = (mm: number | null): mm is number => mm !== null && mm >= props.minMm && mm <= props.maxMm;
  return (
    <label className="num-field">
      <span className={props.hideLabel ? 'sr-only' : undefined}>{props.label}</span>
      <div>
        <input
          inputMode="decimal"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (props.commitOnBlur) return;
            const mm = parse(e.target.value);
            if (ok(mm)) props.onChange(mm);
          }}
          onBlur={(e) => {
            const mm = parse(e.target.value);
            if (ok(mm)) props.onChange(mm);
            else setText(show(props.valueMm));
          }}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        />
        <em>{props.unit}</em>
      </div>
    </label>
  );
}

export function Stepper(props: { label: string; value: number; min: number; max: number; step: number; format: (v: number) => string; onChange: (v: number) => void }) {
  const set = (v: number) => props.onChange(Math.min(props.max, Math.max(props.min, Math.round(v * 10) / 10)));
  return (
    <div className="stepper" role="group" aria-label={props.label}>
      <button type="button" aria-label="ลด" disabled={props.value <= props.min} onClick={() => set(props.value - props.step)}>
        −
      </button>
      <output>{props.format(props.value)}</output>
      <button type="button" aria-label="เพิ่ม" disabled={props.value >= props.max} onClick={() => set(props.value + props.step)}>
        +
      </button>
    </div>
  );
}

export function Switch(props: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="switch">
      <span>
        {props.label}
        {props.hint && <small>{props.hint}</small>}
      </span>
      <input type="checkbox" role="switch" checked={props.checked} onChange={(e) => props.onChange(e.target.checked)} />
      <i aria-hidden="true" />
    </label>
  );
}
