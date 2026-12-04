import { useState } from 'react';
import type { Brand, GroutColor, Product } from '../catalog/types';
import type { Quote } from '../engine/estimate';
import { bbox } from '../engine/geometry';
import type { Layout, Polygon } from '../engine/types';
import { fmt, T } from '../text';
import { ContactDealer } from './ContactDealer';
import { seenDate } from './SummaryStep';

/** Top view of the laid floor, cut pieces in amber: the same pieces the quote counted. */
function PlanSvg(props: { outline: Polygon; holes: Polygon[]; layout: Layout; fill: string }) {
  const b = bbox(props.outline);
  const pad = 200;
  const w = b.maxX - b.minX + pad * 2, h = b.maxY - b.minY + pad * 2;
  const pt = (p: { x: number; y: number }) => `${p.x - b.minX + pad},${b.maxY - p.y + pad}`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="plan" role="img" aria-label={T.planTitle}>
      {props.layout.pieces.flatMap((p, i) =>
        [p.poly, ...(p.extra ?? [])].map((poly, j) => (
          <polygon key={`${i}-${j}`} points={poly.map(pt).join(' ')} fill={p.kind === 'cut' ? '#f59e0b' : props.fill} stroke="#8d8a84" strokeWidth={8} />
        )),
      )}
      {props.holes.map((h, i) => (
        <polygon key={`h${i}`} points={h.map(pt).join(' ')} fill="#cfcac0" stroke="#0f172a" strokeWidth={12} />
      ))}
      <polygon points={props.outline.map(pt).join(' ')} fill="none" stroke="#0f172a" strokeWidth={30} />
    </svg>
  );
}

export function QuotePage(props: {
  q: Quote;
  product: Product;
  brand: Brand;
  grout: GroutColor;
  outline: Polygon;
  holes: Polygon[];
  layout: Layout | null;
  snapshot: string | null;
  onClose: () => void;
}) {
  const { q, product, brand } = props;
  const [contact, setContact] = useState(false);
  const today = new Date();
  const until = new Date(today.getTime() + 7 * 86400000);
  const d = (x: Date) => x.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
  const accName = (id: string) => brand.accessories.find((a) => a.kind === id)?.name ?? id;
  const fill = product.texture.kind === 'wood' ? product.texture.light : product.texture.base;
  return (
    <div className="quote-page" role="dialog" aria-label={T.quoteTitle}>
      <div className="quote-sheet">
        <header className="quote-head">
          <div>
            <b>Pisa</b>
            <span>{brand.name}</span>
          </div>
          <div className="num">
            {T.quoteTitle}
            <small>
              {T.quoteDate(d(today))}
              <br />
              {T.validUntil(d(until))}
            </small>
          </div>
        </header>
        {props.snapshot && <img src={props.snapshot} alt={T.viewRoom} className="quote-img" />}
        {props.layout && <PlanSvg outline={props.outline} holes={props.holes} layout={props.layout} fill={fill} />}
        <p className="hint">
          {product.name} {T.sizeCm(product.tile.lengthMm, product.tile.widthMm)}, {T.area(fmt(q.areaM2))}
        </p>
        <table className="quote-table">
          <tbody>
            <tr className="sec">
              <td colSpan={3}>{T.blocks.materials}</td>
            </tr>
            <tr>
              <td>{T.tileLine}</td>
              <td className="num">
                {q.boxes} {T.units.box}
              </td>
              <td className="num">{T.baht(q.totals.materials)}</td>
            </tr>
            <tr className="sec">
              <td colSpan={3}>{T.blocks.supplies}</td>
            </tr>
            {q.supplies.map((s) => (
              <tr key={s.id}>
                <td>
                  {s.id === 'grout' ? T.groutLine(s.qty, props.grout.name) : accName(s.id)}
                  {s.estimate && <em className="tag">{T.estimateTag}</em>}
                </td>
                <td className="num">
                  {s.qty} {T.units[s.unit]}
                </td>
                <td className="num">{T.baht(s.costThb)}</td>
              </tr>
            ))}
            <tr className="sec">
              <td colSpan={3}>{T.blocks.labor}</td>
            </tr>
            {q.labor.map((l) => (
              <tr key={l.id}>
                <td>
                  {T.labor[l.id]}
                  <em className="tag">{T.estimateTag}</em>
                  {l.source === 'none' && <small> ({T.noSource})</small>}
                </td>
                <td className="num">
                  {fmt(l.qty, l.unit === 'm' ? 1 : 2)} {T.units[l.unit]}
                </td>
                <td className="num">{T.baht(l.costThb)}</td>
              </tr>
            ))}
            <tr className="total">
              <td colSpan={2}>{T.total}</td>
              <td className="num">{T.baht(q.totals.all)}</td>
            </tr>
          </tbody>
        </table>
        <p className="hint">{T.vat(q.vatIncluded)}</p>
        <p className="hint">{T.priceNote}</p>
        <p className="hint">
          {T.sourcesTitle}{' '}
          {[...new Set(q.labor.filter((l) => l.source !== 'none').map((l) => `${l.source.split(':')[0]} (${T.rateSeen(seenDate(l.seen))})`))].join(', ')}
        </p>
        {!q.byLayout && <p className="hint">{T.byFormula}</p>}
        <p className="hint">{T.simulatedNote}</p>
      </div>
      <div className="quote-actions">
        <button type="button" className="ghost" onClick={props.onClose}>
          {T.close}
        </button>
        <button type="button" className="ghost" onClick={() => window.print()}>
          {T.printSave}
        </button>
        <button type="button" className="primary" onClick={() => setContact(true)}>
          {T.askDealer}
        </button>
      </div>
      {contact && <ContactDealer brandId={brand.id} onClose={() => setContact(false)} />}
    </div>
  );
}
