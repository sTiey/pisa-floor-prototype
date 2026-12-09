import { PhoneCall, Printer, X } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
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

/** The quote page's width (styles.css .quote-sheet): the page as printed, zoomed down to fit a phone. */
const SHEET_PX = 860;

/** The pictures the 3D view takes for the quote: the whole unit, and each floor close up (by its group's key). */
export interface QuoteShots {
  hero: string | null;
  floors: Record<string, string>;
}

/**
 * Top view of the whole unit: every floor in its own tile's colour, piece by piece (cut pieces hatched:
 * an amber fill read as whole rooms of orange, Tai 2026-12-09), room names and areas large enough to read,
 * transition strips.
 */
function PlanSvg(props: { plan: Plan; floors: { group: FloorGroup; layout: Layout }[]; areaM2: Record<string, number> }) {
  const pts = props.plan.rooms.flatMap((r) => r.poly);
  const b = bbox(pts);
  const pad = 300;
  const w = b.maxX - b.minX + pad * 2, h = b.maxY - b.minY + pad * 2;
  const pt = (p: { x: number; y: number }) => `${p.x - b.minX + pad},${b.maxY - p.y + pad}`;
  const strips = new Set(transitions(props.plan).map((t) => t.openingId));
  const font = Math.max(200, Math.min(w, h) / 17);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="plan" role="img" aria-label={T.planUnit}>
      <defs>
        {/* a cut piece: its tile's colour under fine white hatching (a lighter fill turned grey on the grey ground) */}
        <pattern id="cut-hatch" patternUnits="userSpaceOnUse" width={120} height={120} patternTransform="rotate(45)">
          <line x1={0} y1={0} x2={0} y2={120} stroke="#fff" strokeOpacity={0.55} strokeWidth={34} />
        </pattern>
      </defs>
      {props.floors.flatMap(({ group, layout }) => {
        const p = productOf(group.finish.productId);
        const fill = p.texture.kind === 'wood' ? p.texture.light : p.texture.base;
        return layout.pieces.flatMap((q, i) =>
          [q.poly, ...(q.extra ?? [])].map((poly, j) => (
            <g key={`${group.key}-${i}-${j}`}>
              <polygon points={poly.map(pt).join(' ')} fill={fill} stroke="#8d8a84" strokeWidth={8} />
              {q.kind === 'cut' && <polygon points={poly.map(pt).join(' ')} fill="url(#cut-hatch)" />}
            </g>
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
          return <polyline key={o.id} points={`${pt(s)} ${pt(t)}`} stroke="#1e3a5f" strokeWidth={50} />;
        })}
      {props.plan.rooms.map((r) => {
        const rb = bbox(r.poly);
        const c = { x: (rb.minX + rb.maxX) / 2, y: (rb.minY + rb.maxY) / 2 };
        const [x, y] = pt(c).split(',').map(Number);
        return (
          <text key={`t${r.id}`} x={x} y={y} textAnchor="middle" fontSize={font} fill="#0f172a" stroke="#fff" strokeWidth={font / 6} paintOrder="stroke" fontWeight={600}>
            <tspan x={x}>{r.name}</tspan>
            <tspan x={x} dy={font * 1.2} fontWeight={400}>
              {r.finish ? `${fmt(props.areaM2[r.id] ?? 0)} ${T.units.m2}` : T.notTiled}
            </tspan>
          </text>
        );
      })}
    </svg>
  );
}

/**
 * The quote (Tai 2026-12-09: the product-sheet one was closest, its tile cards right; its head, plan and
 * price hard to read, things hard to find). Each part answers one question, in the order asked:
 *  - the head: from whom, what, when, until when;
 *  - the answer: how much in all, for which rooms and how much floor, and the three parts of the sum;
 *  - the unit in 3D;
 *  - each tile as a product sheet (its detail picture, its facts, its price);
 *  - the plan beside a list of the rooms: which tile goes where, how much floor;
 *  - the price, every line in the same three columns (what, how much, baht), each group's sum on its head,
 *    labour room by room; then the sum again, full width, with its parts;
 *  - the small print.
 */
export function QuotePage(props: { pq: PlanQuote; plan: Plan; floors: { group: FloorGroup; layout: Layout }[]; shots: QuoteShots; onClose: () => void }) {
  const { pq, plan, shots } = props;
  const [contact, setContact] = useState(false);
  // one layout, the computer's (it becomes a PDF, Tai 2026-12-09): a narrower screen sees the page whole,
  // zoomed down to its width, as a PDF viewer shows it
  const sheet = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const el = sheet.current, page = el?.parentElement;
      if (!el || !page) return;
      const cs = getComputedStyle(page);
      const room = page.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      el.style.zoom = String(Math.min(1, room / SHEET_PX));
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  const today = new Date();
  const until = new Date(today.getTime() + 7 * 86400000);
  const d = (x: Date) => x.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
  const brandNames = [...new Set(pq.materials.map((m) => brandOf(productOf(m.productId)).name))];
  const firstBrand = pq.materials.length ? brandOf(productOf(pq.materials[0].productId)) : null;
  const areaOf = (id: string) => pq.rooms.find((r) => r.roomId === id)?.areaM2 ?? 0;
  const roomName = (id: string) => plan.rooms.find((r) => r.id === id)?.name ?? '';
  const tiledRooms = pq.rooms.filter((r) => r.finish);
  const tiledArea = tiledRooms.reduce((t, r) => t + r.areaM2, 0);
  const swatch = (productId: string) => {
    const p = productOf(productId);
    return p.texture.kind === 'wood' ? p.texture.light : p.texture.base;
  };
  const parts: [string, number][] = [
    [T.blocks.materials, pq.totals.materials],
    [T.blocks.supplies, pq.totals.supplies],
    [T.blocks.labor, pq.totals.labor],
  ];
  return (
    <div className="quote-page" role="dialog" aria-label={T.quoteTitle}>
      <article className="quote-sheet" ref={sheet}>
        <header className="quote-band">
          <div>
            <b>Pisa</b>
            <span>{brandNames.join(', ')}</span>
          </div>
          <div className="quote-band-doc">
            <h1>{T.quoteTitle}</h1>
            <span>
              {T.quoteDate(d(today))}
              <br />
              {T.q.valid} {d(until)}
            </span>
          </div>
        </header>

        <section className="quote-answer" aria-label={T.q.grandTotal}>
          <div className="quote-answer-what">
            <p className="quote-answer-rooms">
              {tiledRooms.map((r, i) => (
                <span key={r.roomId} className="nb">
                  {r.name}
                  {i < tiledRooms.length - 1 ? ', ' : ''}
                </span>
              ))}
            </p>
            <p>
              {T.q.rooms} {fmt(tiledArea)} {T.units.m2}
            </p>
          </div>
          <div className="quote-answer-sum">
            <p>{T.q.grandTotal}</p>
            <b className="num">{T.baht(pq.totals.all)}</b>
            <small>{T.vat(pq.vatIncluded)}</small>
          </div>
          <dl className="quote-answer-parts">
            {parts.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd className="num">{T.baht(v)}</dd>
              </div>
            ))}
          </dl>
        </section>

        {shots.hero && <img src={shots.hero} alt={T.viewRoom} className="quote-hero" />}

        <section className="quote-section quote-tiles">
          <h2>{T.chosenTiles}</h2>
          {props.floors.map(({ group }) => {
            const p = productOf(group.finish.productId);
            const shot = shots.floors[group.key];
            const area = group.roomIds.reduce((t, id) => t + areaOf(id), 0);
            const grout = groutName(p.brandId, group.finish.groutId);
            const boxes = pq.materials.find((m) => m.productId === p.id);
            const rows: [string, string][] = [
              [T.q.size, T.sizeCm(p.tile.lengthMm, p.tile.widthMm)],
              [T.q.surface, T.finish[p.finish]],
              [T.q.pattern, T.patterns[group.finish.pattern]],
              [T.q.grout, grout ? T.q.groutValue(grout, fmt(group.finish.jointMm, 0)) : `${fmt(group.finish.jointMm, 0)} ${T.mm}`],
              [T.q.where, group.roomIds.map(roomName).join(', ')],
              [T.q.area, `${fmt(area)} ${T.units.m2}`],
            ];
            return (
              <div key={group.key} className="quote-tile">
                {shot ? <img src={shot} alt={p.name} /> : <span className="quote-tile-pic" style={{ backgroundColor: swatch(p.id) }} />}
                <div className="quote-tile-text">
                  <p className="quote-tile-brand">{brandOf(p).name}</p>
                  <h3>{p.name}</h3>
                  <dl>
                    {rows.map(([k, v]) => (
                      <div key={k}>
                        <dt>{k}</dt>
                        <dd>{v}</dd>
                      </div>
                    ))}
                    {boxes && (
                      <div className="quote-tile-price">
                        <dt>{T.q.qty}</dt>
                        <dd>
                          {T.boxes(boxes.qty)}
                          <b className="num">{T.baht(boxes.costThb)}</b>
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>
              </div>
            );
          })}
        </section>

        <section className="quote-section">
          <h2>{T.planUnit}</h2>
          <div className="quote-planwrap">
            <PlanSvg plan={plan} floors={props.floors} areaM2={Object.fromEntries(pq.rooms.map((r) => [r.roomId, r.areaM2]))} />
            <ul className="quote-roomlist">
              {pq.rooms.map((r) => (
                <li key={r.roomId}>
                  <i style={r.finish ? { backgroundColor: swatch(r.finish.productId) } : undefined} />
                  <span>
                    <b>{r.name}</b>
                    <small>{r.finish ? productOf(r.finish.productId).name : T.notTiled}</small>
                  </span>
                  <span className="num">{r.finish ? `${fmt(r.areaM2)} ${T.units.m2}` : ''}</span>
                </li>
              ))}
              <li className="quote-roomlist-key">
                <i className="hatch" />
                <span>
                  <small>{T.cutPieces}</small>
                </span>
              </li>
            </ul>
          </div>
        </section>

        <section className="quote-section">
          <h2>{T.steps[2]}</h2>
          <div className="quote-lines">
            <div className="quote-lines-group">
              <h3>
                <span>{T.blocks.materials}</span>
                <b className="num">{T.baht(pq.totals.materials)}</b>
              </h3>
              {pq.materials.map((m) => (
                <p key={m.productId}>
                  <span>{productOf(m.productId).name}</span>
                  <span className="qty">{T.boxes(m.qty)}</span>
                  <span className="num">{T.baht(m.costThb)}</span>
                </p>
              ))}
            </div>
            <div className="quote-lines-group">
              <h3>
                <span>{T.blocks.supplies}</span>
                <b className="num">{T.baht(pq.totals.supplies)}</b>
              </h3>
              {pq.supplies.map((s) => (
                <p key={`${s.brandId}${s.id}${s.groutId ?? ''}`}>
                  <span>
                    {s.id === 'grout' ? T.groutLine(s.qty, groutName(s.brandId, s.groutId)) : accessoryName(s.brandId, s.id)}
                    {s.estimate && <em className="tag">{T.estimateTag}</em>}
                  </span>
                  <span className="qty">
                    {s.qty} {T.units[s.unit]}
                  </span>
                  <span className="num">{T.baht(s.costThb)}</span>
                </p>
              ))}
            </div>
            <div className="quote-lines-group">
              <h3>
                <span>{T.blocks.labor}</span>
                <b className="num">{T.baht(pq.totals.labor)}</b>
              </h3>
              {pq.rooms
                .filter((r) => r.labor.length > 0)
                .map((r) => (
                  <div key={r.roomId} className="quote-lines-room">
                    <p className="quote-lines-roomhead">
                      <span>{r.name}</span>
                      <span className="qty">{T.area(fmt(r.areaM2))}</span>
                      <span className="num">{T.baht(r.labor.reduce((t, l) => t + l.costThb, 0))}</span>
                    </p>
                    {r.labor.map((l) => (
                      <p key={l.id} className="sub">
                        <span>{T.labor[l.id]}</span>
                        <span className="qty">
                          {fmt(l.qty, l.unit === 'm' ? 1 : 2)} {T.units[l.unit]}
                        </span>
                        <span className="num">{T.baht(l.costThb)}</span>
                      </p>
                    ))}
                  </div>
                ))}
            </div>
          </div>
          <div className="quote-total">
            <dl>
              {parts.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd className="num">{T.baht(v)}</dd>
                </div>
              ))}
            </dl>
            <div className="quote-total-all">
              <p>{T.q.grandTotal}</p>
              <b className="num">{T.baht(pq.totals.all)}</b>
              <small>{T.vat(pq.vatIncluded)}</small>
            </div>
          </div>
        </section>

        <footer className="quote-notes">
          <p>{T.priceNote}</p>
          <p>{T.simulatedNote}</p>
          <p>
            {T.sourcesTitle}{' '}
            {[...new Set(pq.labor.filter((l) => l.source !== 'none').map((l) => `${l.source.split(':')[0]} (${T.rateSeen(seenDate(l.seen))})`))].join(', ')}
          </p>
        </footer>
      </article>
      {/* a bar kept at the foot of the screen while the page scrolls under it, as a viewer's: close at the
          left, out of the way; save or print, then the one thing asked for, the shop calling back (Tai 2026-12-09) */}
      <div className="quote-actions">
        <button type="button" className="quote-act quote-act-close" aria-label={T.close} onClick={props.onClose}>
          <X size={20} aria-hidden="true" />
          <span>{T.close}</span>
        </button>
        <button type="button" className="quote-act" onClick={() => window.print()}>
          <Printer size={18} aria-hidden="true" />
          <span>{T.printSave}</span>
        </button>
        <button type="button" className="quote-act quote-act-main" disabled={!firstBrand} onClick={() => setContact(true)}>
          <PhoneCall size={18} aria-hidden="true" />
          <span>{T.askDealer}</span>
        </button>
      </div>
      {contact && firstBrand && <ContactDealer brandId={firstBrand.id} onClose={() => setContact(false)} />}
    </div>
  );
}
