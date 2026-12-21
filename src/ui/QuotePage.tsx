import { LoaderCircle, PhoneCall, Printer, X } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { brandOf, catalog, rulesOf } from '../catalog/active';
import { validUntil } from '../catalog/settings';
import { bbox } from '../engine/geometry';
import type { Layout } from '../engine/types';
import { sameFinish, transitions, type FloorGroup } from '../plan/floors';
import { edgeGeom } from '../plan/poly';
import { wallLabor, type PlanQuote } from '../plan/quote';
import type { Plan } from '../plan/types';
import { wallFaces } from '../plan/walls';
import { fmt, T } from '../text';
import { ContactDealer } from './ContactDealer';
import { QuoteRails } from './QuoteRails';
import { railPieces } from '../plan/rails';
import { PISA_LOGO_ON_NAVY } from './brand';
import { hand, quotePdf } from './quotePdf';
import { accessoryName, groutName, materialsName, productOf, seenDate, TILING } from './SummaryStep';
import { cardsOf } from './wallCards';

/** The quote page's width (styles.css .quote-sheet): the page as printed, zoomed down to fit a phone. */
const SHEET_PX = 860;

/** The pictures the 3D view takes for the quote: the whole unit, and each floor close up (by its group's key). */
export interface QuoteShots {
  hero: string | null;
  /** The whole unit from other corners. */
  views: string[];
  floors: Record<string, string>;
  /** Each tiled room on its own (by room id), as the whole unit's picture is made. */
  rooms: Record<string, string>;
  /** Each finish on a room's walls, looked straight at (by its set's key). */
  walls: Record<string, string>;
  /** Each stair and balcony seen by a person standing in the room (by the stair's id, the balcony's room id). */
  eyes: Record<string, string>;
}

/**
 * Top view of the whole unit: every floor in its own tile's colour, piece by piece (cut pieces hatched:
 * an amber fill read as whole rooms of orange, Tai 2026-12-09), room names and areas large enough to read,
 * transition strips.
 */
/**
 * The pictures laid out as a catalogue spread (Tai 2026-12-10: "แคตตาล็อกแมกกาซีน", the pictures only; the
 * information sections keep the layout already passed): the rooms biggest first, numbered, the biggest
 * large on the left with the next two stacked beside it, the rest and the unit's other views in a row
 * under them; each room's name, tile and area laid over its picture's foot.
 */
function Lookbook(props: { rooms: { id: string; src: string; name: string; tile: string; areaM2: number }[]; views: string[] }) {
  const rooms = [...props.rooms].sort((a, b) => b.areaM2 - a.areaM2);
  if (!rooms.length && !props.views.length) return null;
  const lead = rooms.slice(0, 3);
  const rest = [...rooms.slice(3).map((r) => ({ room: r, src: r.src })), ...props.views.map((src) => ({ room: null, src }))];
  const no = (r: { id: string }) => String(rooms.indexOf(r as (typeof rooms)[number]) + 1).padStart(2, '0');
  const card = (r: (typeof rooms)[number], cls: string) => (
    <figure key={r.id} className={`quote-look-pic ${cls}`}>
      <img src={r.src} alt={r.name} />
      <figcaption>
        <span className="quote-look-no">{no(r)}</span>
        <b>{r.name}</b>
        <small>
          {r.tile} · {fmt(r.areaM2)} {T.units.m2}
        </small>
      </figcaption>
    </figure>
  );
  return (
    <div className="quote-look">
      {lead.length > 0 && (
        <div className={`quote-look-lead quote-look-lead-${lead.length}`}>{lead.map((r, i) => card(r, i === 0 ? 'quote-look-big' : ''))}</div>
      )}
      {rest.length > 0 && (
        <div className="quote-look-rest" style={{ gridTemplateColumns: `repeat(${Math.min(3, rest.length)}, 1fr)` }}>
          {rest.map((x, i) =>
            x.room ? (
              card(x.room, '')
            ) : (
              <figure key={`v${i}`} className="quote-look-pic">
                <img src={x.src} alt={T.viewRoom} />
              </figure>
            ),
          )}
        </div>
      )}
    </div>
  );
}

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
  const [saving, setSaving] = useState(false);
  // a real PDF file (quotePdf.ts); the browser's print only if that fails
  const save = async () => {
    if (!sheet.current || saving) return;
    setSaving(true);
    try {
      const blob = await quotePdf(sheet.current, SHEET_PX);
      await hand(blob, `pisa-quote-${new Date().toISOString().slice(0, 10)}.pdf`);
    } catch (e) {
      console.error('quote: the PDF failed, printing instead', e);
      window.print();
    } finally {
      setSaving(false);
    }
  };
  // one layout, the computer's (it becomes a PDF, Tai 2026-12-09): a narrower screen sees the page whole,
  // scaled down to its width, as a PDF viewer shows it. Scaled as a picture (transform), the page laid out
  // at its full width everywhere; CSS zoom (as it was) lays the page out again at the small size, which
  // each browser does its own way: on some phones the sections' rules came out broken or doubled and the
  // page overran its frame (Tai 2026-12-10). The frame round it takes the scaled size, so the page scrolls
  // as tall as it looks.
  const sheet = useRef<HTMLElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = sheet.current, box = frame.current, page = box?.parentElement;
    if (!el || !box || !page) return;
    const fit = () => {
      const cs = getComputedStyle(page);
      const room = page.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const k = Math.min(1, room / SHEET_PX);
      el.style.transform = k < 1 ? `scale(${k})` : '';
      box.style.width = `${SHEET_PX * k}px`;
      box.style.height = `${el.offsetHeight * k}px`;
      // a rule stays at least one screen pixel thick, however small the page is shown
      el.style.setProperty('--rule', `${Math.max(1, 1 / (k * devicePixelRatio))}px`);
    };
    fit();
    const seen = new ResizeObserver(fit);
    seen.observe(el);
    window.addEventListener('resize', fit);
    return () => {
      seen.disconnect();
      window.removeEventListener('resize', fit);
    };
  }, []);
  const today = new Date();
  const until = validUntil(today, catalog().settings.quoteValidDays);
  const d = (x: Date) => x.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
  const { shop } = catalog();
  const rails = railPieces(plan).length > 0;
  const areaOf = (id: string) => pq.rooms.find((r) => r.roomId === id)?.areaM2 ?? 0;
  const roomName = (id: string) => plan.rooms.find((r) => r.id === id)?.name ?? '';
  const wallsOf = (id: string) => pq.walls.filter((w) => w.roomId === id);
  const tiledRooms = pq.rooms.filter((r) => r.finish || wallsOf(r.roomId).length);
  const tiledArea = tiledRooms.reduce((t, r) => t + (r.finish ? r.areaM2 : 0), 0);
  const wallArea = pq.walls.reduce((t, w) => t + w.areaM2, 0);
  // a finish on the walls of several rooms is one card
  const wallCards = pq.walls.reduce<PlanQuote['walls'][]>((cards, w) => {
    const c = cards.find(([x]) => sameFinish(x.finish, w.finish));
    if (c) c.push(w);
    else cards.push([w]);
    return cards;
  }, []);
  /** Walls as one sees them: the halves of a split side are one. */
  const sidesOf = (w: PlanQuote['walls'][number]) => {
    const r = plan.rooms.find((x) => x.id === w.roomId);
    return r ? wallFaces(plan, r).filter((f) => f.edges.some((e) => w.edges.includes(e))).length : 0;
  };
  const swatch = (productId: string) => {
    const p = productOf(productId);
    return p.texture.kind === 'wood' ? p.texture.light : p.texture.base;
  };
  const parts: [string, number][] = [
    [materialsName(pq), pq.totals.materials],
    [T.blocks.supplies, pq.totals.supplies],
    [T.blocks.labor, pq.totals.labor],
  ];
  return (
    <div className="quote-page" role="dialog" aria-label={T.quoteTitle}>
      <div className="quote-frame" ref={frame}>
      <article className="quote-sheet" ref={sheet}>
        <header className="quote-band">
          <div>
            <img className="quote-band-pisa" src={PISA_LOGO_ON_NAVY} alt="Pisa" />
            <span className="quote-band-shop">
              {shop.logo && <img src={shop.logo} alt="" />}
              {shop.name}
            </span>
            {(shop.address || shop.phone || shop.line) && <span>{[shop.address, shop.phone, shop.line && `LINE ${shop.line}`].filter(Boolean).join(' · ')}</span>}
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
              {wallArea > 0 ? T.walls.floorAnd(fmt(tiledArea), fmt(wallArea)) : `${T.q.rooms} ${fmt(tiledArea)} ${T.units.m2}`}
            </p>
          </div>
          <div className="quote-answer-sum">
            <p>{T.q.grandTotal}</p>
            <b className="num">{T.baht(pq.totals.all)}</b>
            <small>{T.vat(pq.vatIncluded)}</small>
            {rails && <small>{T.rail.notIn}</small>}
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
        <Lookbook
          rooms={pq.rooms
            .filter((r) => shots.rooms[r.roomId])
            .map((r) => ({
              id: r.roomId,
              src: shots.rooms[r.roomId],
              name: r.name,
              // a floor left bare: what its walls have
              tile: productOf((r.finish ?? wallsOf(r.roomId)[0].finish).productId).name,
              areaM2: r.finish ? r.areaM2 : wallsOf(r.roomId).reduce((t, w) => t + w.areaM2, 0),
            }))}
          views={shots.views}
        />

        <QuoteRails plan={plan} eyes={shots.eyes} />

        <section className="quote-section quote-tiles">
          <h2>{wallCards.length ? T.walls.chosen : T.chosenTiles}</h2>
          {props.floors.map(({ group }) => {
            const p = productOf(group.finish.productId);
            const shot = shots.floors[group.key];
            const area = group.roomIds.reduce((t, id) => t + areaOf(id), 0);
            const grout = groutName(group.finish.groutId);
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
          {wallCards.map((sets) => {
            const { finish: f, kind, key } = sets[0], p = productOf(f.productId);
            const shot = sets.map((w) => shots.walls[w.key]).find(Boolean);
            const bought = pq.materials.find((m) => m.productId === p.id);
            const way = cardsOf(p, rulesOf(p).patterns).find((c) => c.pattern === f.pattern && c.dir === f.dir)?.label;
            const grout = kind === 'tile' ? groutName(f.groutId) : '';
            const rows: [string, string][] = [
              ...(kind === 'coat' ? [] : [[T.q.size, T.sizeCm(p.tile.lengthMm, p.tile.widthMm)] as [string, string]]),
              [T.q.surface, T.finish[p.finish]],
              ...(way ? [[kind === 'tile' ? T.q.pattern : T.q.way, way] as [string, string]] : []),
              ...(grout ? [[T.q.grout, T.q.groutValue(grout, fmt(f.jointMm, 0))] as [string, string]] : []),
              [T.q.where, sets.map((w) => `${roomName(w.roomId)} (${T.walls.sides(sidesOf(w))})`).join(', ')],
              [T.walls.area, `${fmt(sets.reduce((t, w) => t + w.areaM2, 0))} ${T.units.m2}`],
            ];
            return (
              <div key={key} className="quote-tile">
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
                    {bought && (
                      <div className="quote-tile-price">
                        <dt>{T.q.qty}</dt>
                        <dd>
                          {bought.qty} {T.units[bought.unit]}
                          <b className="num">{T.baht(bought.costThb)}</b>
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
              {pq.rooms.flatMap((r) => [
                <li key={r.roomId}>
                  <i style={r.finish ? { backgroundColor: swatch(r.finish.productId) } : undefined} />
                  <span>
                    <b>{r.name}</b>
                    <small>{r.finish ? productOf(r.finish.productId).name : T.notTiled}</small>
                  </span>
                  <span className="num">{r.finish ? `${fmt(r.areaM2)} ${T.units.m2}` : ''}</span>
                </li>,
                ...wallsOf(r.roomId).map((w) => (
                  <li key={w.key} className="quote-roomlist-wall">
                    <i style={{ backgroundColor: swatch(w.finish.productId) }} />
                    <span>
                      <small>
                        {T.walls.short} · {productOf(w.finish.productId).name}
                      </small>
                    </span>
                    <span className="num">
                      {fmt(w.areaM2)} {T.units.m2}
                    </span>
                  </li>
                )),
              ])}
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
          <h2>{T.steps[T.steps.length - 1]}</h2>
          <div className="quote-lines">
            <div className="quote-lines-group">
              <h3>
                <span>{materialsName(pq)}</span>
                <b className="num">{T.baht(pq.totals.materials)}</b>
              </h3>
              {pq.materials.map((m) => (
                <p key={m.productId}>
                  <span>{productOf(m.productId).name}</span>
                  <span className="qty">
                    {m.qty} {T.units[m.unit]}
                  </span>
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
                <p key={`${s.id}${s.priceThb}${s.groutId ?? ''}`}>
                  <span>
                    {s.id === 'grout' ? T.groutLine(s.qty, groutName(s.groutId)) : accessoryName(s.id)}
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
                .map((r) => ({ ...r, floorLines: r.labor.length, labor: [...r.labor, ...wallLabor(pq, r.roomId)] }))
                .filter((r) => r.labor.length > 0)
                .map((r) => (
                  <div key={r.roomId} className="quote-lines-room">
                    <p className="quote-lines-roomhead">
                      <span>{r.name}</span>
                      <span className="qty">{r.finish ? T.area(fmt(r.areaM2)) : ''}</span>
                      <span className="num">{T.baht(r.labor.reduce((t, l) => t + l.costThb, 0))}</span>
                    </p>
                    {r.labor.map((l, i) => (
                      <p key={i} className="sub">
                        <span>
                          {T.labor[l.id]}
                          {i >= r.floorLines && TILING.has(l.id) && ` · ${T.walls.short}`}
                        </span>
                        <span className="qty">
                          {fmt(l.qty, l.unit === 'm' ? 1 : 2)} {T.units[l.unit]}
                        </span>
                        <span className="num">{T.baht(l.costThb)}</span>
                      </p>
                    ))}
                  </div>
                ))}
              {pq.jobLabor.map((l) => (
                <p key={l.id}>
                  <span>{T.labor[l.id]}</span>
                  <span className="qty">{l.unit === 'roll' ? `${l.qty} ${T.units.roll}` : ''}</span>
                  <span className="num">{T.baht(l.costThb)}</span>
                </p>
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
              {rails && <small>{T.rail.notIn}</small>}
            </div>
          </div>
        </section>

        <footer className="quote-notes">
          <p>{T.priceNote}</p>
          {pq.walls.length > 0 && <p>{T.walls.note}</p>}
          <p>{T.simulatedNote}</p>
          <p>
            {T.sourcesTitle}{' '}
            {[...new Set(pq.labor.filter((l) => l.source !== 'none').map((l) => `${l.source.split(':')[0]} (${T.rateSeen(seenDate(l.seen))})`))].join(', ')}
          </p>
        </footer>
      </article>
      </div>
      {/* a bar kept at the foot of the screen while the page scrolls under it, as a viewer's: close at the
          left, out of the way; save or print, then the one thing asked for, the shop calling back (Tai 2026-12-09) */}
      <div className="quote-actions">
        <button type="button" className="quote-act quote-act-close" aria-label={T.close} onClick={props.onClose}>
          <X size={20} aria-hidden="true" />
          <span>{T.close}</span>
        </button>
        <button type="button" className="quote-act" onClick={save} disabled={saving} aria-busy={saving}>
          {saving ? <LoaderCircle size={18} aria-hidden="true" className="spin" /> : <Printer size={18} aria-hidden="true" />}
          <span>{T.printSave}</span>
        </button>
        <button type="button" className="quote-act quote-act-main" disabled={!pq.materials.length} onClick={() => setContact(true)}>
          <PhoneCall size={18} aria-hidden="true" />
          <span>{T.askDealer}</span>
        </button>
      </div>
      {contact && <ContactDealer onClose={() => setContact(false)} />}
    </div>
  );
}
