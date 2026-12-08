import { useRef, useState } from 'react';
import { T } from '../text';

/** Which step a point at clientX on a row [left, left + width) of n equal parts falls in. */
export function stepAt(clientX: number, left: number, width: number, n: number): number {
  if (width <= 0) return 0;
  return Math.min(n - 1, Math.max(0, Math.floor(((clientX - left) / width) * n)));
}

/**
 * Where you are among the steps (Tai 2026-12-08): the step's name over a bar in as many parts as there
 * are steps. A tap on a part goes to that step; a finger drawn along the bar shows each step's name as
 * it passes and goes there when it lifts (not on the way: every step change moves the view and opens
 * sheets). Keyboard: each part is a button.
 */
export function StepPill(props: { step: number; names: readonly string[]; onGo(i: number): void }) {
  const { step, names } = props;
  const row = useRef<HTMLDivElement>(null);
  const [aim, setAim] = useState<number | null>(null);
  const shown = aim ?? step;
  const at = (x: number) => {
    const r = row.current!.getBoundingClientRect();
    return stepAt(x, r.left, r.width, names.length);
  };
  const end = (go: boolean) => {
    if (go && aim !== null && aim !== step) props.onGo(aim);
    setAim(null);
  };
  return (
    <div
      className={aim === null ? 'step-pill' : 'step-pill aiming'}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        setAim(at(e.clientX));
      }}
      onPointerMove={(e) => aim !== null && setAim(at(e.clientX))}
      onPointerUp={() => end(true)}
      onPointerCancel={() => end(false)}
    >
      <b aria-live="polite">{names[shown]}</b>
      <div className="dashes" ref={row} role="group" aria-label={T.stepsNav}>
        {names.map((s, i) => (
          <button
            key={s}
            type="button"
            className={i <= shown ? 'on' : undefined}
            aria-current={i === step ? 'step' : undefined}
            aria-label={T.stepOf(i + 1, names.length, s)}
            // pointers go through the pill above; this is the keyboard's way (detail 0: not a pointer click)
            onClick={(e) => e.detail === 0 && i !== step && props.onGo(i)}
          />
        ))}
      </div>
    </div>
  );
}
