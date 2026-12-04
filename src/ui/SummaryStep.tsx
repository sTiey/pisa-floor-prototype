import type { Brand, GroutColor } from '../catalog/types';
import type { Estimate } from '../engine/estimate';
import { fmt, T } from '../text';
import { Stepper } from './controls';

export function SummaryStep(props: {
  e: Estimate;
  brand: Brand;
  grout: GroutColor;
  spare: number;
  showCuts: boolean;
  onSpare: (v: number) => void;
  onShowCuts: (v: boolean) => void;
}) {
  const { e, brand } = props;
  const c = e.count;
  return (
    <div className="step">
      <div className="receipt">
        <div className="row">
          <span>{T.roomArea}</span>
          <span>{fmt(e.areaM2)} ตร.ม.</span>
        </div>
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
        <div className="row">
          <span>{T.spare}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)' }}>
            <Stepper label={T.spare} value={props.spare} min={0} max={20} step={1} format={(v) => `${v}%`} onChange={props.onSpare} />
            <span>+{c.spareTiles}</span>
          </span>
        </div>
        <div className="row strong">
          <span>
            {T.buy}
            <small>{T.boxDetail(fmt(e.purchasedM2), e.extraTiles)}</small>
          </span>
          <b>{T.boxes(e.boxes)}</b>
        </div>
      </div>

      <div className="receipt">
        <span className="label">{T.materials}</span>
        <div className="row">
          <span>
            {T.tileLine}
            <small>{T.boxes(e.boxes)}</small>
          </span>
          <span>{T.baht(e.tileCostThb)}</span>
        </div>
        <div className="row">
          <span>
            {T.adhesiveLine(e.adhesive.units)}
            <small>{brand.accessories.find((a) => a.kind === 'adhesive')?.name}</small>
          </span>
          <span>{T.baht(e.adhesive.costThb)}</span>
        </div>
        <div className="row">
          <span>{T.groutLine(e.grout.units, props.grout.name)}</span>
          <span>{T.baht(e.grout.costThb)}</span>
        </div>
        <div className="row total">
          <span>{T.total}</span>
          <span>{T.baht(e.totalThb)}</span>
        </div>
      </div>
      <div className="notes">
        <p className="hint">{T.perM2Avg(fmt(e.costPerM2, 0))}</p>
        <p className="hint">{T.waste(fmt(e.wastePercent, 1))}</p>
        <p className="hint">
          {T.vat(brand.vatIncluded)} {T.noLabour}
        </p>
      </div>
    </div>
  );
}
