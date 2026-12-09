import { ArrowRight, ChevronDown, ChevronLeft } from 'lucide-react';
import { fmt, T } from '../text';

/**
 * The thin bar at the bottom, and the way between steps: back (from the second step on) beside next.
 * On the plan step it tells only the room picked: its name (with ⌄: tap, pick a name from the list) over
 * its area. No room count, no unit total, no price: while one room is being worked on the eye went to
 * those first (Tai 2026-12-09), and with no tile chosen yet a price means nothing (Tai 2026-12-08).
 * From the tile step on: the rooms, the whole area and the price (tap: the price sheet); on the tile step
 * while rooms are left, how many (Tai 2026-12-09: every room before the price), its button the next room.
 */
export function PlanBar(props: {
  rooms: number;
  areaM2: number;
  totalThb: number;
  /** the tile step: the rooms not chosen yet (tiled or not tiled), shown in place of the rooms and area */
  left?: number;
  /** the plan step: the room picked and its area, in place of the totals and the price */
  picked?: { name: string; areaM2: number };
  nextLabel: string;
  first: boolean;
  last: boolean;
  canQuote: boolean;
  onPrice(): void;
  /** the plan step: rename the room picked */
  onName(): void;
  onBack(): void;
  onNext(): void;
  onQuote(): void;
}) {
  const area = (m2: number) => `${fmt(m2)} ${T.units.m2}`;
  const { picked } = props;
  return (
    <nav className="plan-bar">
      {picked ? (
        <button type="button" className="plan-bar-sum" aria-label={`${T.roomName} ${picked.name}`} onClick={props.onName}>
          <b>
            {picked.name}
            <ChevronDown size={16} aria-hidden="true" />
          </b>
          <small className="num">{area(picked.areaM2)}</small>
        </button>
      ) : (
        <button type="button" className="plan-bar-sum" onClick={props.onPrice} aria-label={`${T.roomsCount(props.rooms)} ${T.area(fmt(props.areaM2))} ${T.baht(props.totalThb)}`}>
          <b>
            {props.left ? T.left(props.left) : `${T.roomsCount(props.rooms)} · ${area(props.areaM2)}`}
          </b>
          <small className="num">{T.baht(props.totalThb)}</small>
        </button>
      )}
      {!props.first && (
        <button type="button" className="plan-back" aria-label={T.prev} title={T.prev} onClick={props.onBack}>
          <ChevronLeft size={20} aria-hidden="true" />
        </button>
      )}
      {props.last ? (
        <button type="button" className="primary next" disabled={!props.canQuote} onClick={props.onQuote}>
          {T.requestQuote}
        </button>
      ) : (
        <button type="button" className="primary next" onClick={props.onNext}>
          {props.nextLabel}
          <ArrowRight size={20} aria-hidden="true" />
        </button>
      )}
    </nav>
  );
}
