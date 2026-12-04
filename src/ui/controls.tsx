import { useEffect, useState, type ReactNode } from 'react';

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

/** Metres with two decimals; keeps what the user is typing until it parses. */
export function NumField(props: { label: string; unit: string; value: number; min: number; max: number; onChange: (v: number) => void; hideLabel?: boolean }) {
  const [text, setText] = useState(props.value.toFixed(2));
  useEffect(() => setText(props.value.toFixed(2)), [props.value]);
  const commit = (s: string) => {
    const v = Number(s.replace(',', '.'));
    if (Number.isFinite(v) && v >= props.min && v <= props.max) props.onChange(Math.round(v * 100) / 100);
    else setText(props.value.toFixed(2));
  };
  return (
    <label className="num-field">
      <span className={props.hideLabel ? 'sr-only' : undefined}>{props.label}</span>
      <div>
        <input
          inputMode="decimal"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            const v = Number(e.target.value.replace(',', '.'));
            if (Number.isFinite(v) && v >= props.min && v <= props.max) props.onChange(Math.round(v * 100) / 100);
          }}
          onBlur={(e) => commit(e.target.value)}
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
