import type { Brand, GroutColor } from '../catalog/types';
import type { Quote } from '../engine/estimate';
import { fmt, T } from '../text';
import { Stepper } from './controls';

const shortSource = (s: string) => (s === 'none' ? T.noSource : s.split(':')[0].replace(/\s*\(.*\)/, ''));
export const seenDate = (iso: string) => new Date(iso).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });

export function SummaryStep(props: {
  error?: string;
  q: Quote;
  brand: Brand;
  grout: GroutColor;
  spare: number;
  showCuts: boolean;
  onSpare: (v: number) => void;
  onShowCuts: (v: boolean) => void;
}) {
  const { q, brand } = props;
  const c = q.count;
  const accName = (id: string) => brand.accessories.find((a) => a.kind === id)?.name ?? id;
  return (
    <div className="step">
      {props.error && <p className="warn">{props.error}</p>}
      <div className="receipt">
        <div className="row">
          <span>{T.roomArea}</span>
          <span>{fmt(q.areaM2)} ตร.ม.</span>
        </div>
        {c ? (
          <>
            <div className="row">
              <span>{T.fullTiles}</span>
              <span>{T.tiles(c.fullTiles)}</span>
            </div>
            <button type="button" className="row tap" aria-pressed={props.showCuts} onClick={() => props.onShowCuts(!props.showCuts)}>
              <span>
                <i className="dot" style={{ background: 'var(--c-cut)' }} />
                {T.cutPieces}
                <small>{T.reused(c.reusedPieces)}</small>
              </span>
              <b>{T.pieces(c.cutPieces)}</b>
            </button>
            {c.slivers > 0 && (
              <button type="button" className="row tap" onClick={() => props.onShowCuts(true)}>
                <span>
                  <i className="dot" style={{ background: 'var(--c-sliver)' }} />
                  {T.slivers}
                </span>
                <b style={{ color: 'var(--c-sliver)' }}>{T.pieces(c.slivers)}</b>
              </button>
            )}
            <div className="row">
              <span>{T.tilesUsed}</span>
              <span>{T.tiles(c.tilesNeeded)}</span>
            </div>
          </>
        ) : (
          <p className="warn">{T.byFormula}</p>
        )}
        <div className="row">
          <span>{T.spare}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)' }}>
            <Stepper label={T.spare} value={props.spare} min={0} max={20} step={1} format={(v) => `${v}%`} onChange={props.onSpare} />
            {c && <span>+{c.spareTiles}</span>}
          </span>
        </div>
        <div className="row strong">
          <span>
            {T.buy}
            <small>{c ? T.boxDetail(fmt(q.purchasedM2), q.extraTiles) : `${fmt(q.purchasedM2)} ${T.units.m2}`}</small>
          </span>
          <b>{T.boxes(q.boxes)}</b>
        </div>
      </div>

      <div className="receipt">
        <span className="label block-title">{T.blocks.materials}</span>
        <div className="row">
          <span>
            {T.tileLine}
            <small>
              {T.boxes(q.boxes)} × {T.baht(q.materials[0].priceThb)}
            </small>
          </span>
          <span>{T.baht(q.totals.materials)}</span>
        </div>

        <span className="label block-title">{T.blocks.supplies}</span>
        {q.supplies.map((s) => (
          <div key={s.id} className="row">
            <span>
              {s.id === 'grout' ? T.groutLine(s.qty, props.grout.name) : accName(s.id)}
              <small>
                {s.qty} {T.units[s.unit]} × {T.baht(s.priceThb)}
                {s.estimate && <em className="tag">{T.estimateTag}</em>}
              </small>
            </span>
            <span>{T.baht(s.costThb)}</span>
          </div>
        ))}

        <span className="label block-title">{T.blocks.labor}</span>
        {q.labor.map((l) => (
          <div key={l.id} className="row">
            <span>
              {T.labor[l.id]}
              <small>
                {fmt(l.qty, l.unit === 'm' ? 1 : 2)} {T.units[l.unit]} × {T.baht(l.rateThb)}
                <em className={l.source === 'none' ? 'tag none' : 'tag'}>{T.estimateTag}</em>
                <br />
                {shortSource(l.source)}
                {l.source !== 'none' && ` ${T.rateSeen(seenDate(l.seen))}`}
              </small>
            </span>
            <span>{T.baht(l.costThb)}</span>
          </div>
        ))}

        <div className="row total">
          <span>{T.total}</span>
          <span>{T.baht(q.totals.all)}</span>
        </div>
      </div>
      <div className="notes">
        <p className="hint">{T.perM2Avg(fmt(q.costPerM2, 0))}</p>
        <p className="hint">{T.waste(fmt(q.wastePercent, 1))}</p>
        <p className="hint">{T.vat(q.vatIncluded)}</p>
        <p className="hint">{T.priceNote}</p>
      </div>
    </div>
  );
}
