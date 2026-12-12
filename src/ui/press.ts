import type { AnimationEvent as ReactAnimationEvent, PointerEvent as ReactPointerEvent } from 'react';

/** A press shows at least this long (ms), however quick the tap: a quick tap's press was never drawn. */
export const MIN_PRESS_MS = 90;

/**
 * A button that answers the finger (Tai 2026-12-12: the next button gave nothing back): down, it sinks (`.pressing`:
 * smaller, darker, quickly); up, it springs back a little past its size and what is in it moves on (`.released`,
 * once). The look is the stylesheet's; this only says when. Spread on the button.
 */
export function pressFeedback(opts: { delayMs?: number } = {}) {
  // in a strip that scrolls sideways, a finger that is about to scroll must not press first (iOS waits the same way):
  // the press shows only once the finger has stayed a moment; a quick tap still shows it, then lets go
  const delay = opts.delayMs ?? 0;
  const press = (el: HTMLElement) => {
    window.clearTimeout(Number(el.dataset.pressWait || 0));
    delete el.dataset.pressWait;
    el.dataset.pressAt = String(performance.now());
    el.classList.remove('released');
    el.classList.add('pressing');
  };
  const up = (e: ReactPointerEvent<HTMLElement>) => {
    const el = e.currentTarget;
    const waiting = el.dataset.pressWait;
    if (waiting) {
      // let go before the press showed: a tap shows it now (and lets go after the least press); a scroll, not at all
      window.clearTimeout(Number(waiting));
      delete el.dataset.pressWait;
      if (e.type !== 'pointerup') return;
      press(el);
    }
    const since = Number(el.dataset.pressAt || 0);
    if (!since) return;
    delete el.dataset.pressAt;
    const go = () => {
      el.classList.remove('pressing');
      // only a press that ended on the button goes on; a finger slid off just comes back
      if (e.type !== 'pointerup') return;
      el.classList.remove('released');
      void el.offsetWidth; // from the start again on a second press
      el.classList.add('released');
    };
    const left = MIN_PRESS_MS - (performance.now() - since);
    if (left > 0) window.setTimeout(go, left);
    else go();
  };
  return {
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      const el = e.currentTarget;
      if ((el as HTMLButtonElement).disabled) return;
      if (!delay) return press(el);
      el.dataset.pressWait = String(window.setTimeout(() => press(el), delay));
    },
    onPointerUp: up,
    onPointerCancel: up,
    onPointerLeave: up,
    onAnimationEnd: (e: ReactAnimationEvent<HTMLElement>) => {
      // the button's own spring done (not the arrow's step, which ends with it)
      if (e.target === e.currentTarget) e.currentTarget.classList.remove('released');
    },
  };
}

/**
 * What a pressed button does, once its spring back is on the screen: the step it opens is heavy work (a whole render,
 * ~200 ms on a phone), and done in the same moment it held the button down and still until it was over. A frame
 * later, the spring is already running on its own (a transform), and goes on smoothly while the work is done.
 */
export function afterPress(act: () => void): () => void {
  return () => afterFrame(act);
}

/** Once what is set now is on the screen (and its motions under way on their own): a frame on, then the work. */
export function afterFrame(act: () => void) {
  requestAnimationFrame(() => window.setTimeout(act, 0));
}
