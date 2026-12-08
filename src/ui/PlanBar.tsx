import { fmt, T } from '../text';

/** The thin bar at the bottom: how many rooms, the floor area and the price (tap: the price sheet), and the next step. */
export function PlanBar(props: { rooms: number; areaM2: number; totalThb: number; last: boolean; canQuote: boolean; onPrice(): void; onNext(): void; onQuote(): void }) {
  return (
    <nav className="plan-bar">
      <button type="button" className="plan-bar-sum" onClick={props.onPrice} aria-label={`${T.roomsCount(props.rooms)} ${T.area(fmt(props.areaM2))} ${T.baht(props.totalThb)}`}>
        <b>
          {T.roomsCount(props.rooms)} · {fmt(props.areaM2)} {T.units.m2}
        </b>
        <small className="num">{T.baht(props.totalThb)}</small>
      </button>
      {props.last ? (
        <button type="button" className="primary next" disabled={!props.canQuote} onClick={props.onQuote}>
          {T.requestQuote}
        </button>
      ) : (
        <button type="button" className="primary next" onClick={props.onNext}>
          {T.next}
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
    </nav>
  );
}
