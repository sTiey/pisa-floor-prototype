import { useEffect, useRef } from 'react';
import { T } from '../text';

/** The ⋯ menu: the views and the things used now and then, out of the way of the floor. */
export function MoreMenu(props: {
  top: boolean;
  walls: boolean;
  cuts: boolean;
  canRedo: boolean;
  /** Only on the plan step. */
  coach: boolean;
  onTop(): void;
  onWalls(): void;
  onCuts(): void;
  onRedo(): void;
  onCoach(): void;
  onRestart(): void;
  onClose(): void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(props.onClose);
  close.current = props.onClose;
  useEffect(() => {
    // a tap anywhere else, or Esc, closes it
    const down = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node) && !(e.target as Element).closest('.more-btn')) close.current();
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('keydown', key);
    };
  }, []);
  const item = (label: string, on: () => void, pressed?: boolean, cls?: string) => (
    <button
      type="button"
      role={pressed === undefined ? 'menuitem' : 'menuitemcheckbox'}
      aria-checked={pressed}
      className={cls}
      onClick={() => {
        on();
        props.onClose();
      }}
    >
      {label}
      {pressed !== undefined && <span className={pressed ? 'sw on' : 'sw'} aria-hidden="true" />}
    </button>
  );
  return (
    <div ref={ref} className="more-menu" role="menu">
      {item(T.toolTop, props.onTop, props.top)}
      {item(T.toolWalls, props.onWalls, props.walls)}
      {item(T.toolCuts, props.onCuts, props.cuts)}
      {props.canRedo && item(T.redo, props.onRedo)}
      {props.coach && item(T.coachAgain, props.onCoach)}
      {item(T.restart, props.onRestart, undefined, 'danger')}
    </div>
  );
}
