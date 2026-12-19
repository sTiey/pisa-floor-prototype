import { Box, BrickWall, CircleHelp, Proportions, RotateCcw, Scissors, type LucideIcon } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { T } from '../text';

const ICON = { room: Box, top: Proportions, walls: BrickWall, cuts: Scissors, help: CircleHelp, restart: RotateCcw };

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
  /** undefined: not offered (the wall steps: the walls always stand). */
  onWalls?(): void;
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
  const tile = (key: string, label: string, Icon: LucideIcon, act: () => void, pressed?: boolean) => (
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
        <Icon size={20} aria-hidden="true" />
      </span>
      {label}
    </button>
  );
  const row = (label: string, Icon: LucideIcon, act: () => void, cls?: string) => (
    <button
      type="button"
      role="menuitem"
      className={cls}
      onClick={() => {
        act();
        props.onClose();
      }}
    >
      <Icon size={20} aria-hidden="true" />
      {label}
    </button>
  );
  return (
    <div ref={ref} className="more-menu" role="menu">
      <div className="float-card-row more-tiles">
        {tile('room', T.toolRoom, ICON.room, () => props.onView('room'))}
        {tile('top', T.toolTop, ICON.top, () => props.onView('top'))}
        {props.onWalls && tile('walls', T.toolWalls, ICON.walls, props.onWalls, props.walls)}
        {props.cuts !== undefined && tile('cuts', T.toolCuts, ICON.cuts, props.onCuts, props.cuts)}
      </div>
      <div className="more-rows">
        {props.coach && row(T.coachAgain, ICON.help, props.onCoach)}
        {row(T.restart, ICON.restart, props.onRestart, 'danger')}
      </div>
    </div>
  );
}
