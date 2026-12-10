import { stepAt } from '../ui/StepPill';

/** What a tap on the page (not the 3D view) lands on. */
export type DomHit = { kind: 'view' } | { kind: 'coach' } | { kind: 'dom' | 'disabled' | 'dead'; name: string };

/** What the page says about the element under the finger (read from the DOM by the tap probe). */
export interface DomFacts {
  /** On the first-run guide: any touch closes it. */
  coach: boolean;
  /** On the step pill: its row of steps (a tap goes to the step under it, `stepAt`). */
  pill: { left: number; width: number; steps: number } | null;
  /** The nearest button-like element. */
  target: { name: string; disabled: boolean } | null;
  /** The 3D view itself: the stage, not a card on it. */
  view: boolean;
  /** The panel it is on (its first class), for a tap that lands on no button and does nothing. */
  surface: string;
}

/** A button's name: its aria-label, else its title, else its words (spaces collapsed, at most 24 letters). */
export function nameOf(a: { label: string | null; title: string | null; text: string | null }): string {
  const t = a.label || a.title || (a.text ?? '').replace(/\s+/g, ' ').trim();
  return [...t].slice(0, 24).join('');
}

export function classify(f: DomFacts, x: number): DomHit {
  if (f.coach) return { kind: 'coach' };
  if (f.pill) return { kind: 'dom', name: `step:${stepAt(x, f.pill.left, f.pill.width, f.pill.steps)}` };
  if (f.target) return { kind: f.target.disabled ? 'disabled' : 'dom', name: f.target.name };
  if (f.view) return { kind: 'view' };
  return { kind: 'dead', name: f.surface };
}

/** 'dom:ถัดไป', 'disabled:ทำซ้ำ', 'dead:float-card', 'coach'; '' for the 3D view (its own decision follows). */
export function hitId(h: DomHit): string {
  return h.kind === 'view' ? '' : h.kind === 'coach' ? 'coach' : `${h.kind}:${h.name}`;
}
