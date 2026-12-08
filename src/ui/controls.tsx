import { Minus, Plus } from 'lucide-react';
import type { ReactNode } from 'react';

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

export function Stepper(props: { label: string; value: number; min: number; max: number; step: number; format: (v: number) => string; onChange: (v: number) => void }) {
  const set = (v: number) => props.onChange(Math.min(props.max, Math.max(props.min, Math.round(v * 10) / 10)));
  return (
    <div className="stepper" role="group" aria-label={props.label}>
      <button type="button" aria-label="ลด" disabled={props.value <= props.min} onClick={() => set(props.value - props.step)}>
        <Minus size={18} aria-hidden="true" />
      </button>
      <output>{props.format(props.value)}</output>
      <button type="button" aria-label="เพิ่ม" disabled={props.value >= props.max} onClick={() => set(props.value + props.step)}>
        <Plus size={18} aria-hidden="true" />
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
