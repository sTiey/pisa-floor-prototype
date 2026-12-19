import { catalog, productOf } from '../catalog/active';
import type { FloorGroup } from '../plan/floors';
import { wallLabor, type PlanQuote } from '../plan/quote';
import type { Plan } from '../plan/types';
import { coatOf } from '../catalog/wallKinds';
import { COATS } from '../engine/wallWork';
import { fmt, T } from '../text';
import { Stepper } from './controls';

/** Work a floor has as well: a wall's says it is the wall's. */
export const TILING = new Set<string>(['lay', 'layLarge', 'herringbone', 'diagonal', 'grouting']);
const shortSource = (s: string) => (s === 'none' ? T.noSource : s.split(':')[0].replace(/\s*\(.*\)/, ''));
export const seenDate = (iso: string) => new Date(iso).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
export { productOf } from '../catalog/active';
export const accessoryName = (kind: string) => (kind === 'delivery' ? T.delivery : ([...catalog().supplies.accessories, ...(catalog().supplies.walls ?? [])].find((a) => a.kind === kind)?.name ?? kind));
/** What the first part of the price is called: tiles, or more than tiles once a wall has slats, paper or paint. */
export const materialsName = (pq: PlanQuote) => (pq.walls.some((w) => w.kind !== 'tile') ? T.walls.buy : T.blocks.materials);
export const groutName = (groutId?: string) => catalog().supplies.groutColors.find((g) => g.id === groutId)?.name ?? '';

/** The whole unit: each floor's counts, then one receipt (materials per product, supplies, labour room by room). */
export function SummaryStep(props: {
  pq: PlanQuote;
  plan: Plan;
  groups: FloorGroup[];
  showCuts: boolean;
  onShowCuts: (v: boolean) => void;
  onSpare: (groupKey: string, v: number) => void;
  onWallSpare: (roomId: string, edges: number[], v: number) => void;
}) {
  const { pq, plan } = props;
  const roomName = (id: string) => plan.rooms.find((r) => r.id === id)?.name ?? '';
  return (
    <div className="step">
      {pq.floors.map(({ key, quote: q }) => {
        const g = props.groups.find((x) => x.key === key);
        if (!g) return null;
        const c = q.count;
        return (
          <div key={key} className="receipt">
            <span className="label block-title">
              {g.roomIds.map(roomName).join(' + ')} · {productOf(g.finish.productId).name}
            </span>
            <div className="row">
              <span>{T.roomArea}</span>
              <span>
                {fmt(q.areaM2)} {T.units.m2}
              </span>
            </div>
            {c && (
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
            )}
            <div className="row">
              <span>{T.spare}</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)' }}>
                <Stepper label={T.spare} value={g.finish.sparePercent} min={0} max={20} step={1} format={(v) => `${v}%`} onChange={(v) => props.onSpare(key, v)} />
                {c && <span>+{c.spareTiles}</span>}
              </span>
            </div>
          </div>
        );
      })}

      {pq.walls.map((w) => {
        const p = productOf(w.finish.productId), c = w.count;
        return (
          <div key={w.key} className="receipt">
            <span className="label block-title">
              {roomName(w.roomId)} · {T.walls.short} · {p.name}
            </span>
            <div className="row">
              <span>{T.walls.area}</span>
              <span>
                {fmt(w.areaM2)} {T.units.m2}
              </span>
            </div>
            {w.kind === 'coat' && COATS[coatOf(p)] > 1 && (
              <div className="row">
                <span>{T.walls.coats(COATS[coatOf(p)])}</span>
                <span>
                  {fmt(w.areaM2 * COATS[coatOf(p)])} {T.units.m2}
                </span>
              </div>
            )}
            {c && w.kind !== 'roll' && (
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
              </>
            )}
            {c && (
              <div className="row">
                <span>{T.tilesUsed}</span>
                <span>
                  {c.tilesNeeded} {w.kind === 'roll' ? T.units.roll : T.units.sheet}
                </span>
              </div>
            )}
            <div className="row">
              <span>{T.spare}</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)' }}>
                <Stepper label={T.spare} value={w.finish.sparePercent} min={0} max={20} step={1} format={(v) => `${v}%`} onChange={(v) => props.onWallSpare(w.roomId, w.edges, v)} />
                {c && <span>+{c.spareTiles}</span>}
              </span>
            </div>
          </div>
        );
      })}

      <div className="receipt">
        <span className="label block-title">{materialsName(pq)}</span>
        {pq.materials.map((m) => (
          <div key={m.productId} className="row">
            <span>
              {productOf(m.productId).name}
              <small>
                {m.qty} {T.units[m.unit]} × {T.baht(m.priceThb)}
              </small>
            </span>
            <span>{T.baht(m.costThb)}</span>
          </div>
        ))}

        <span className="label block-title">{T.blocks.supplies}</span>
        {pq.supplies.map((s) => (
          <div key={`${s.id}${s.priceThb}${s.groutId ?? ''}`} className="row">
            <span>
              {s.id === 'grout' ? T.groutLine(s.qty, groutName(s.groutId)) : accessoryName(s.id)}
              <small>
                {s.qty} {T.units[s.unit]} × {T.baht(s.priceThb)}
                {s.estimate && <em className="tag">{T.estimateTag}</em>}
              </small>
            </span>
            <span>{T.baht(s.costThb)}</span>
          </div>
        ))}

        <span className="label block-title">{T.blocks.labor}</span>
        {pq.rooms.map((r) => (
          <div key={r.roomId}>
            <div className="row room-head">
              <b>{r.name}</b>
              <small className="num">{r.finish ? T.area(fmt(r.areaM2)) : T.notTiled}</small>
            </div>
            {[...r.labor, ...wallLabor(pq, r.roomId)].map((l, i) => (
              <div key={i} className="row">
                <span>
                  {T.labor[l.id]}
                  {i >= r.labor.length && TILING.has(l.id) && ` · ${T.walls.short}`}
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
          </div>
        ))}
        {pq.jobLabor.map((l) => (
          <div key={l.id} className="row">
            <span>
              {T.labor[l.id]}
              <small>
                {l.unit === 'roll' && (
                  <>
                    {l.qty} {T.units.roll}
                    <em className="tag">{T.estimateTag}</em>
                    <br />
                  </>
                )}
                {shortSource(l.source)}
              </small>
            </span>
            <span>{T.baht(l.costThb)}</span>
          </div>
        ))}

        <div className="row total">
          <span>{T.total}</span>
          <span>{T.baht(pq.totals.all)}</span>
        </div>
      </div>
      <div className="notes">
        {pq.floors.map(({ key, quote: q }) => (
          <p key={key} className="hint">
            {T.waste(fmt(q.wastePercent, 1))}
          </p>
        ))}
        <p className="hint">{T.vat(pq.vatIncluded)}</p>
        <p className="hint">{T.priceNote}</p>
        {pq.walls.length > 0 && <p className="hint">{T.walls.note}</p>}
      </div>
    </div>
  );
}
