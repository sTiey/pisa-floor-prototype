import { fmt, T } from '../text';

/**
 * The thin bar at the bottom, and the way between steps: back (from the second step on) beside next.
 * On the plan step it tells the floor being measured (the room picked, its area; with more rooms, the
 * whole unit's too) and no price: with no tile chosen yet the price means nothing, and the first one seen
 * sticks (Tai 2026-12-08). From the tile step on: the price as well (tap: the price sheet).
 */
export function PlanBar(props: {
  rooms: number;
  areaM2: number;
  totalThb: number;
  /** the plan step: the room picked and its area, in place of the price */
  picked?: { name: string; areaM2: number };
  nextLabel: string;
  first: boolean;
  last: boolean;
  canQuote: boolean;
  onPrice(): void;
  onBack(): void;
  onNext(): void;
  onQuote(): void;
}) {
  const area = (m2: number) => `${fmt(m2)} ${T.units.m2}`;
  const { picked } = props;
  return (
    <nav className="plan-bar">
      {picked ? (
        <div className="plan-bar-sum">
          {props.rooms > 1 ? (
            <>
              <b>
                {T.roomsCount(props.rooms)} · {area(props.areaM2)}
              </b>
              <small className="num">
                {picked.name} · {area(picked.areaM2)}
              </small>
            </>
          ) : (
            <b>
              {picked.name} · {area(picked.areaM2)}
            </b>
          )}
        </div>
      ) : (
        <button type="button" className="plan-bar-sum" onClick={props.onPrice} aria-label={`${T.roomsCount(props.rooms)} ${T.area(fmt(props.areaM2))} ${T.baht(props.totalThb)}`}>
          <b>
            {T.roomsCount(props.rooms)} · {area(props.areaM2)}
          </b>
          <small className="num">{T.baht(props.totalThb)}</small>
        </button>
      )}
      {!props.first && (
        <button type="button" className="plan-back" aria-label={T.prev} title={T.prev} onClick={props.onBack}>
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
      {props.last ? (
        <button type="button" className="primary next" disabled={!props.canQuote} onClick={props.onQuote}>
          {T.requestQuote}
        </button>
      ) : (
        <button type="button" className="primary next" onClick={props.onNext}>
          {props.nextLabel}
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
    </nav>
  );
}
