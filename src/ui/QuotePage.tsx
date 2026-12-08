import { useState } from 'react';
import { brandOf } from '../catalog/demo';
import { bbox } from '../engine/geometry';
import type { Layout } from '../engine/types';
import { transitions, type FloorGroup } from '../plan/floors';
import { edgeGeom } from '../plan/poly';
import type { PlanQuote } from '../plan/quote';
import type { Plan } from '../plan/types';
import { fmt, T } from '../text';
import { ContactDealer } from './ContactDealer';
import { accessoryName, groutName, productOf, seenDate } from './SummaryStep';

/** Top view of the whole unit: every floor's pieces (cut ones amber), room names and areas, transition strips. */
function PlanSvg(props: { plan: Plan; floors: { group: FloorGroup; layout: Layout }[]; areaM2: Record<string, number> }) {
  const pts = props.plan.rooms.flatMap((r) => r.poly);
  const b = bbox(pts);
  const pad = 300;
  const w = b.maxX - b.minX + pad * 2, h = b.maxY - b.minY + pad * 2;
  const pt = (p: { x: number; y: number }) => `${p.x - b.minX + pad},${b.maxY - p.y + pad}`;
  const strips = new Set(transitions(props.plan).map((t) => t.openingId));
  const font = Math.max(160, Math.min(w, h) / 28);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="plan" role="img" aria-label={T.planUnit}>
      {props.floors.flatMap(({ group, layout }) => {
        const p = productOf(group.finish.productId);
        const fill = p.texture.kind === 'wood' ? p.texture.light : p.texture.base;
        return layout.pieces.flatMap((q, i) =>
          [q.poly, ...(q.extra ?? [])].map((poly, j) => (
            <polygon key={`${group.key}-${i}-${j}`} points={poly.map(pt).join(' ')} fill={q.kind === 'cut' ? '#f59e0b' : fill} stroke="#8d8a84" strokeWidth={8} />
          )),
        );
      })}
      {props.floors.flatMap(({ group }) =>
        group.region.holes.map((hole, i) => <polygon key={`${group.key}h${i}`} points={hole.map(pt).join(' ')} fill="#cfcac0" stroke="#0f172a" strokeWidth={12} />),
      )}
      {props.plan.rooms.map((r) => (
        <polygon key={r.id} points={r.poly.map(pt).join(' ')} fill={r.finish ? 'none' : '#ece8e1'} stroke="#0f172a" strokeWidth={30} />
      ))}
      {props.plan.rooms.flatMap((r) => (r.holes ?? []).map((h, i) => <polygon key={`${r.id}h${i}`} points={h.map(pt).join(' ')} fill="#fff" stroke="#0f172a" strokeWidth={30} />))}
      {props.plan.openings
        .filter((o) => strips.has(o.id))
        .map((o) => {
          const room = props.plan.rooms.find((r) => r.id === o.roomA);
          if (!room) return null;
          const e = edgeGeom(room.poly, o.edgeA);
          const at = (s: number) => ({ x: e.a.x + e.t.x * s + e.normal.x * 50, y: e.a.y + e.t.y * s + e.normal.y * 50 });
          const [s, t] = [at(o.offsetMm), at(o.offsetMm + o.widthMm)];
          return <polyline key={o.id} points={`${pt(s)} ${pt(t)}`} stroke="#b45309" strokeWidth={70} />;
        })}
      {props.plan.rooms.map((r) => {
        const rb = bbox(r.poly);
        const c = { x: (rb.minX + rb.maxX) / 2, y: (rb.minY + rb.maxY) / 2 };
        const [x, y] = pt(c).split(',').map(Number);
        return (
          <text key={`t${r.id}`} x={x} y={y} textAnchor="middle" fontSize={font} fill="#0f172a" stroke="#fff" strokeWidth={font / 8} paintOrder="stroke">
            <tspan x={x}>{r.name}</tspan>
            <tspan x={x} dy={font * 1.2}>
              {r.finish ? `${fmt(props.areaM2[r.id] ?? 0)} ${T.units.m2}` : T.notTiled}
            </tspan>
          </text>
        );
      })}
    </svg>
  );
}

export function QuotePage(props: { pq: PlanQuote; plan: Plan; floors: { group: FloorGroup; layout: Layout }[]; snapshot: string | null; onClose: () => void }) {
  const { pq, plan } = props;
  const [contact, setContact] = useState(false);
  const today = new Date();
  const until = new Date(today.getTime() + 7 * 86400000);
  const d = (x: Date) => x.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
  const brandNames = [...new Set(pq.materials.map((m) => brandOf(productOf(m.productId)).name))];
  const firstBrand = pq.materials.length ? brandOf(productOf(pq.materials[0].productId)) : null;
  const strips = transitions(plan).length;
  return (
    <div className="quote-page" role="dialog" aria-label={T.quoteTitle}>
      <div className="quote-sheet">
        <header className="quote-head">
          <div>
            <b>Pisa</b>
            <span>{brandNames.join(' · ')}</span>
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
        <PlanSvg plan={plan} floors={props.floors} areaM2={Object.fromEntries(pq.rooms.map((r) => [r.roomId, r.areaM2]))} />
        {strips > 0 && <p className="hint">{T.transitionsAt(strips)}</p>}
        <table className="quote-table">
          <tbody>
            <tr className="sec">
              <td colSpan={3}>{T.blocks.materials}</td>
            </tr>
            {pq.materials.map((m) => {
              const p = productOf(m.productId);
              return (
                <tr key={m.productId}>
                  <td>
                    {p.name} {T.sizeCm(p.tile.lengthMm, p.tile.widthMm)}
                  </td>
                  <td className="num">
                    {m.qty} {T.units.box}
                  </td>
                  <td className="num">{T.baht(m.costThb)}</td>
                </tr>
              );
            })}
            <tr className="sec">
              <td colSpan={3}>{T.blocks.supplies}</td>
            </tr>
            {pq.supplies.map((s) => (
              <tr key={`${s.brandId}${s.id}${s.groutId ?? ''}`}>
                <td>
                  {s.id === 'grout' ? T.groutLine(s.qty, groutName(s.brandId, s.groutId)) : accessoryName(s.brandId, s.id)}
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
            {pq.rooms.map((r) => [
              <tr key={r.roomId} className="room-row">
                <td colSpan={3}>
                  <b>{r.name}</b> {r.finish ? T.area(fmt(r.areaM2)) : T.notTiled}
                </td>
              </tr>,
              ...r.labor.map((l) => (
                <tr key={`${r.roomId}${l.id}`}>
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
              )),
            ])}
            <tr className="total">
              <td colSpan={2}>{T.total}</td>
              <td className="num">{T.baht(pq.totals.all)}</td>
            </tr>
          </tbody>
        </table>
        <p className="hint">{T.vat(pq.vatIncluded)}</p>
        <p className="hint">{T.priceNote}</p>
        <p className="hint">
          {T.sourcesTitle}{' '}
          {[...new Set(pq.labor.filter((l) => l.source !== 'none').map((l) => `${l.source.split(':')[0]} (${T.rateSeen(seenDate(l.seen))})`))].join(', ')}
        </p>
        <p className="hint">{T.simulatedNote}</p>
      </div>
      <div className="quote-actions">
        <button type="button" className="ghost" onClick={props.onClose}>
          {T.close}
        </button>
        <button type="button" className="ghost" onClick={() => window.print()}>
          {T.printSave}
        </button>
        <button type="button" className="primary" disabled={!firstBrand} onClick={() => setContact(true)}>
          {T.askDealer}
        </button>
      </div>
      {contact && firstBrand && <ContactDealer brandId={firstBrand.id} onClose={() => setContact(false)} />}
    </div>
  );
}
