import { useEffect, useRef, useState } from 'react';
import { T } from '../text';
import { press, start, valueOf } from './keypadInput';

export interface KeypadSpec {
  id: string;
  title: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  /** Areas and angles take a decimal point; lengths are whole centimetres. */
  decimal?: boolean;
  /** Small line under the value, e.g. the length in metres. */
  note?: (v: number) => string;
  /** One more thing to do with what is being sized, next to the close button (e.g. take a split out). */
  extra?: { label: string; onClick: () => void };
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

/**
 * Number pad in a sheet over the 3D view (no phone keyboard). The first key replaces the value.
 * `onOk` returns an error to show instead of closing, when the value cannot be used.
 */
export function Keypad(props: KeypadSpec & { onOk: (v: number) => string | null; onClose: () => void }) {
  const decimal = !!props.decimal;
  const [s, setS] = useState(() => start(decimal ? String(props.value) : String(Math.round(props.value))));
  // keys can arrive faster than renders (a hardware keyboard): always act on the latest text
  const latest = useRef(s);
  const [err, setErr] = useState<string | null>(null);
  const fits = (x: number | null): x is number => x !== null && x >= props.min && x <= props.max;
  const v = valueOf(s);
  const inRange = fits(v);
  const key = (k: string) => {
    setErr(null);
    latest.current = press(latest.current, k, decimal);
    setS(latest.current);
  };
  const ok = () => {
    const x = valueOf(latest.current);
    if (fits(x)) setErr(props.onOk(x));
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key) || e.key === '.') key(e.key);
      else if (e.key === 'Backspace') key('⌫');
      else if (e.key === 'Enter') ok();
      else if (e.key === 'Escape') props.onClose();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const fmtBound = (n: number) => n.toLocaleString('th-TH');
  const line = err ?? (inRange ? props.note?.(v) ?? '' : T.range(fmtBound(props.min), fmtBound(props.max), props.unit));
  return (
    <div className="sheet keypad" role="dialog" aria-label={props.title}>
      <div className="sheet-head">
        <b>{props.title}</b>
        {props.extra && (
          <button type="button" className="chip kp-extra" onClick={props.extra.onClick}>
            {props.extra.label}
          </button>
        )}
        <button type="button" className="round-btn" aria-label={T.close} onClick={props.onClose}>
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      <div className="kp-value">
        <output className={s.fresh ? 'num fresh' : 'num'} aria-live="polite">
          {s.text || '0'}
        </output>
        <span>{props.unit}</span>
      </div>
      <p className={inRange && !err ? 'kp-note' : 'kp-note bad'}>{line}</p>
      <div className="kp-keys">
        {KEYS.map((k) => (
          <button key={k} type="button" onClick={() => key(k)}>
            {k}
          </button>
        ))}
        {decimal ? (
          <button type="button" onClick={() => key('.')}>
            .
          </button>
        ) : (
          <span />
        )}
        <button type="button" onClick={() => key('0')}>
          0
        </button>
        <button type="button" aria-label={T.backspace} onClick={() => key('⌫')}>
          <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 5h11v14H9l-6-7z M12 9l5 6M17 9l-5 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      <button type="button" className="primary kp-ok" disabled={!inRange} onClick={ok}>
        {T.ok}
      </button>
    </div>
  );
}
