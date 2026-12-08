import { useEffect, useRef } from 'react';
import { T } from '../text';

const Icon = ({ d }: { d: string }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
    <path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const ICON = {
  room: 'M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zM12 12l8-4.5M12 12v9M12 12L4 7.5',
  top: 'M4 4h16v16H4zM9 9h6v6H9z',
  walls: 'M3 6h18v12H3zM3 12h18M9 6v6M15 12v6',
  cuts: 'M4 4h16v16H4zM15 4v16M15 9l5-5M15 15l5-5M15 20l5-5',
  help: 'M12 21a9 9 0 100-18 9 9 0 000 18zM9.5 9.5a2.5 2.5 0 015 0c0 1.5-2.5 2-2.5 3.5M12 17h.01',
  restart: 'M4 12a8 8 0 108-8 8.3 8.3 0 00-5.7 2.3L4 8.5M4 4v4.5h4.5',
};

/**
 * The ⋯ menu (Tai 2026-12-08: icons, not a list of switches).
 * - The two views are things to do, not settings: each turns the camera to the whole plan from there
 *   (the app turns the view by itself too, so a "from above" switch showed on when nobody set it), and
 *   either one brings the plan back to the middle after the person has turned or zoomed away.
 * - Walls and cut tiles are things shown or not: icons that stay pressed while on, and the menu stays
 *   open to see them change. Cut tiles only once tiles are being chosen.
 * - Less used, under a line: the first-run guide again (plan step), start a new plan (undo takes it back).
 */
export function MoreMenu(props: {
  walls: boolean;
  /** undefined: not offered on this step */
  cuts?: boolean;
  /** Only on the plan step. */
  coach: boolean;
  onView(mode: 'room' | 'top'): void;
  onWalls(): void;
  onCuts(): void;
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
  const tile = (key: string, label: string, icon: string, act: () => void, pressed?: boolean) => (
    <button
      key={key}
      type="button"
      role={pressed === undefined ? 'menuitem' : 'menuitemcheckbox'}
      aria-checked={pressed}
      aria-pressed={pressed}
      onClick={() => {
        act();
        // a view is done once chosen; a thing shown or hidden is watched change with the menu still up
        if (pressed === undefined) props.onClose();
      }}
    >
      <span className="float-card-icon">
        <Icon d={icon} />
      </span>
      {label}
    </button>
  );
  const row = (label: string, icon: string, act: () => void, cls?: string) => (
    <button
      type="button"
      role="menuitem"
      className={cls}
      onClick={() => {
        act();
        props.onClose();
      }}
    >
      <Icon d={icon} />
      {label}
    </button>
  );
  return (
    <div ref={ref} className="more-menu" role="menu">
      <div className="float-card-row more-tiles">
        {tile('room', T.toolRoom, ICON.room, () => props.onView('room'))}
        {tile('top', T.toolTop, ICON.top, () => props.onView('top'))}
        {tile('walls', T.toolWalls, ICON.walls, props.onWalls, props.walls)}
        {props.cuts !== undefined && tile('cuts', T.toolCuts, ICON.cuts, props.onCuts, props.cuts)}
      </div>
      <div className="more-rows">
        {props.coach && row(T.coachAgain, ICON.help, props.onCoach)}
        {row(T.restart, ICON.restart, props.onRestart, 'danger')}
      </div>
    </div>
  );
}
