import { useEffect, useRef, useState, type ReactNode } from 'react';
import { reduced } from './motion';

/** A duration token on :root (e.g. --dur-base), in ms. */
export function tokenMs(name: string): number {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v.endsWith('ms') ? parseFloat(v) : v.endsWith('s') ? parseFloat(v) * 1000 : 0;
}

/**
 * Something that goes with a motion of its own rather than at once (Tai 2026-12-12: "motion in every use"): while
 * `show`, it is drawn as `children(false)`; once not, what it last drew is drawn as `children(true)` (its leaving look:
 * the stylesheet's animation) for `ms`, then it is gone. Shown again meanwhile: back at once.
 */
export function Presence(props: { show: boolean; ms: number; children: (leaving: boolean) => ReactNode }) {
  const last = useRef(props.children);
  const [leaving, setLeaving] = useState(false);
  const was = useRef(props.show);
  if (props.show) last.current = props.children;
  if (was.current !== props.show) {
    was.current = props.show;
    // during render: the leaving look is in the same commit in which it would otherwise have gone
    setLeaving(!props.show && !reduced());
  }
  useEffect(() => {
    if (!leaving) return;
    const t = window.setTimeout(() => setLeaving(false), props.ms);
    return () => window.clearTimeout(t);
  }, [leaving, props.ms]);
  if (props.show) return <>{props.children(false)}</>;
  return leaving ? <>{last.current(true)}</> : null;
}
