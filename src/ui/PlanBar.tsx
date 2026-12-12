import { ArrowRight, ChevronLeft, PencilLine } from 'lucide-react';
import { fmt, T } from '../text';
import type { CardTool } from './FloatCard';
import { afterPress, pressFeedback } from './press';

/**
 * The thin bar at the bottom, and the way between steps: back (from the second step on) beside next.
 * On the plan step it tells only the room picked: its name (with ⌄: tap, pick a name from the list) over
 * its area. No room count, no unit total, no price: while one room is being worked on the eye went to
 * those first (Tai 2026-12-09), and with no tile chosen yet a price means nothing (Tai 2026-12-08).
 * The tile and pattern steps: the room being chosen for, its area and how many rooms are left (a note,
 * Tai 2026-12-11); the price step: the rooms, the whole area and the price (tap: the price sheet).
 */
export function PlanBar(props: {
  rooms: number;
  areaM2: number;
  totalThb: number;
  /** the plan step: the room picked and its area, in place of the totals and the price */
  picked?: { name: string; areaM2: number; renamable?: boolean };
  /** the extras step: what is in hand and where to tap, in place of the room and the totals */
  note?: { title: string; sub: string };
  /** the plan step: what can be done to the room picked (a hole, take it away), beside its name (Tai 2026-12-10) */
  tools?: CardTool[];
  nextLabel: string;
  /** Next cannot go on yet (the tile step: the room's patterns are up and none is chosen): grey until it can. */
  nextBlocked?: boolean;
  first: boolean;
  last: boolean;
  canQuote: boolean;
  /** The price step: the bar shows the total and opens the price sheet; before it, no price at all (Tai 2026-12-11). */
  priced: boolean;
  onPrice(): void;
  /** the plan step: rename the room picked */
  onName(): void;
  onBack(): void;
  onNext(): void;
  onQuote(): void;
}) {
  const area = (m2: number) => `${fmt(m2)} ${T.units.m2}`;
  const { picked } = props;
  const press = pressFeedback();
  return (
    <nav className="plan-bar">
      {props.note ? (
        <div className="plan-bar-sum plan-bar-note" aria-live="polite">
          <b>{props.note.title}</b>
          <small>{props.note.sub}</small>
        </div>
      ) : picked ? (
        <button type="button" className="plan-bar-sum" aria-label={`${T.roomName} ${picked.name}`} disabled={picked.renamable === false} onClick={props.onName}>
          <b>
            {picked.name}
            {/* a pen: this is where the room's name is changed (Tai 2026-12-10) */}
            {picked.renamable !== false && <PencilLine size={15} aria-hidden="true" />}
          </b>
          <small className="num">{area(picked.areaM2)}</small>
        </button>
      ) : props.priced ? (
        <button type="button" className="plan-bar-sum" onClick={props.onPrice} aria-label={`${T.roomsCount(props.rooms)} ${T.area(fmt(props.areaM2))} ${T.baht(props.totalThb)}`}>
          <b>{`${T.roomsCount(props.rooms)} · ${area(props.areaM2)}`}</b>
          <small className="num">{T.baht(props.totalThb)}</small>
        </button>
      ) : (
        // before the price step the price is not shown nor opened: that step is where it comes (Tai 2026-12-11)
        <div className="plan-bar-sum plan-bar-note">
          <b>{T.roomsCount(props.rooms)}</b>
          <small className="num">{area(props.areaM2)}</small>
        </div>
      )}
      {props.tools?.length ? (
        <div className="plan-bar-tools">
          {props.tools.map((t) => (
            <button key={t.key} type="button" className={`bar-tool${t.danger ? ' danger' : ''}${t.pressed ? ' on' : ''}`} aria-label={t.label} title={t.label} aria-pressed={t.pressed} disabled={t.disabled} onClick={t.onClick}>
              <t.icon size={20} aria-hidden="true" />
            </button>
          ))}
        </div>
      ) : null}
      {!props.first && (
        <button type="button" className="plan-back" aria-label={T.prev} title={T.prev} onClick={props.onBack}>
          <ChevronLeft size={20} aria-hidden="true" />
        </button>
      )}
      {props.last ? (
        <button type="button" className="primary next" disabled={!props.canQuote} onClick={afterPress(props.onQuote)} {...press}>
          {T.requestQuote}
        </button>
      ) : (
        <button type="button" className="primary next" disabled={props.nextBlocked} onClick={afterPress(props.onNext)} {...press}>
          {props.nextLabel}
          <ArrowRight size={20} aria-hidden="true" />
        </button>
      )}
    </nav>
  );
}
