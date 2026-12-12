import { useEffect, useRef, useState, type ReactElement } from 'react';
import { reduced } from './motion';

/**
 * The bar's content from one step to the next (Tai 2026-12-12: a new step should feel like one): what was there slides
 * out to the left as the new step's slides in from the right (going back, the other way). The capsule stays; only
 * what is in it moves. The leaving one is the same element as it was (its button's press still springing), kept a
 * moment, not clickable, and gone when its slide ends.
 */
export function BarSwap(props: { step: number; children: ReactElement }) {
  // the step on show and what it showed last; those leaving, and which way
  const shown = useRef({ step: props.step, el: props.children });
  const [leaving, setLeaving] = useState<{ key: number; el: ReactElement; back: boolean }[]>([]);
  const [fwd, setFwd] = useState(true);
  // the new one still sliding in (the capsule clips both until it is in place)
  const [entering, setEntering] = useState(false);
  if (shown.current.step !== props.step) {
    const was = shown.current;
    const back = props.step < was.step;
    // during render: the leaving one is on screen in the same commit that brings the new one
    setLeaving((l) => [...l.filter((x) => x.key !== props.step), { key: was.step, el: was.el, back }]);
    setFwd(!back);
    setEntering(true);
    shown.current = { step: props.step, el: props.children };
  } else shown.current.el = props.children;
  // with reduced motion there is no slide to end: gone at once
  useEffect(() => {
    if ((!leaving.length && !entering) || !reduced()) return;
    const t = window.setTimeout(() => {
      setLeaving([]);
      setEntering(false);
    }, 0);
    return () => window.clearTimeout(t);
  }, [leaving, entering]);
  const gone = (key: number) => setLeaving((l) => l.filter((x) => x.key !== key));
  return (
    <div className={`bar-swap${leaving.length || entering ? ' swapping' : ''}`}>
      <div key={props.step} className={`bar-slot${entering ? ` in ${fwd ? 'fwd' : 'back'}` : ''}`} onAnimationEnd={(e) => e.target === e.currentTarget && setEntering(false)}>
        {props.children}
      </div>
      {leaving.map((x) => (
        <div key={x.key} className={`bar-slot out ${x.back ? 'back' : 'fwd'}`} inert aria-hidden="true" onAnimationEnd={(e) => e.target === e.currentTarget && gone(x.key)}>
          {x.el}
        </div>
      ))}
    </div>
  );
}
