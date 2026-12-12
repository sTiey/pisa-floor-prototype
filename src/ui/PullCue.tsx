import type { ReactNode } from 'react';

/**
 * The one way the app shows a pull before it is let go (Tai 2026-12-12: "a swipe must say something before the
 * finger lifts", and every such cue one design, in tokens): a round icon that comes in the way the finger goes,
 * clearer the further it goes, and at the distance where letting go acts, turns navy with one short buzz. Used by
 * the tile strip's pull past its start (the catalog) and the pattern deck's swipe up (the fine settings).
 * Looks: `.pull-cue` and the `--pull-*` tokens in styles.css. Motion of the things pulled is not here.
 */

/** How far a buzz lasts where the phone has one (ms): one tick, the moment letting go would act. */
export const ARM_BUZZ_MS = 8;
/** How far (px) the cue travels in as it comes, from where it starts to where it rests. */
const CUE_TRAVEL_PX = 12;

/** How near letting go is to acting: 0 (not pulled) to 1 (it will), from how far the finger went and how far it must. */
export function pullProgress(px: number, needPx: number): number {
  return Math.max(0, Math.min(1, px / needPx));
}

/** A buzz the moment `now` crosses `needPx` on its way out (not on the way back, not again while past it). */
export function buzzOnArm(before: number, now: number, needPx: number): void {
  if (now >= needPx && before < needPx) navigator.vibrate?.(ARM_BUZZ_MS);
}

/** Where the cue is for a pull at `p` (0..1) coming from `from`: its opacity and transform. */
export function cueStyle(p: number, from: 'left' | 'below') {
  const off = Math.round((p - 1) * CUE_TRAVEL_PX);
  const move = from === 'left' ? `translateX(${off}px)` : `translateY(${-off}px)`;
  return { opacity: p, transform: `${move} scale(${0.5 + 0.5 * p})` };
}

export function PullCue(props: { progress: number; from: 'left' | 'below'; held: boolean; className?: string; children: ReactNode }) {
  const p = props.progress;
  return (
    <span
      className={`pull-cue${props.className ? ` ${props.className}` : ''}${p >= 1 ? ' armed' : ''}${props.held ? '' : ' let-go'}`}
      aria-hidden="true"
      style={cueStyle(p, props.from)}
    >
      {props.children}
    </span>
  );
}
