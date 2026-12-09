import { Ban, Check, ChevronLeft, ChevronRight, Copy, Info, SlidersHorizontal, X } from 'lucide-react';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { brandOf, brands, pricePerM2, products } from '../catalog/demo';
import { effectiveRules } from '../catalog/rules';
import type { Brand, Look, Product } from '../catalog/types';
import { T } from '../text';
import { boxesFor, filterCount, NO_FILTER, shopList, sizeKey, sizeOptions, type ShopFilter } from './shop';
import { useSwatch } from './swatch';

/*
 * The tile shop (Tai 2026-12-08): a sheet over the 3D view, two ways in, by tile and by brand. A tap
 * puts the tile on the room's floor at once (undo takes it back); the laying pattern opens only once
 * the room has a tile. Few words: the tile, its brand on it, its price.
 */

type View = { at: 'tiles' } | { at: 'brands' } | { at: 'brand'; id: string } | { at: 'detail'; id: string; back: View };

const NAVY = '#1e3a5f';
const colorOf = (b: Brand) => b.color ?? NAVY;
const productById = (id: string) => products.find((p) => p.id === id)!;

function Pic(props: { p: Product; className: string; badge?: boolean }) {
  const url = useSwatch(props.p);
  const b = brandOf(props.p);
  const base = props.p.texture.kind === 'wood' ? props.p.texture.light : props.p.texture.base;
  return (
    <span className={props.className} style={{ backgroundColor: base, backgroundImage: url ? `url(${url})` : undefined }}>
      {props.badge !== false && (
        <span className="shop-badge" style={{ backgroundColor: colorOf(b) }}>
          {b.name}
        </span>
      )}
    </span>
  );
}

/** One tile in a list: a tap lays it; the picked one also offers its details. */
function TileCard(props: { p: Product; on: boolean; big?: boolean; onPick: () => void; onInfo: () => void }) {
  const { p } = props;
  return (
    <div className={`shop-tile${props.big ? ' big' : ''}${props.on ? ' on' : ''}`}>
      <button type="button" className="shop-pick" aria-pressed={props.on} onClick={props.onPick}>
        <Pic p={p} className="shop-pic" badge={!props.big} />
        {props.big && <b className="shop-price-big num">{T.baht(pricePerM2(p))}<small>{T.perM2}</small></b>}
        <span className="shop-name">{p.name}</span>
        {props.big ? (
          <span className="shop-meta">{p.look === 'plain' ? '' : `${T.looks[p.look]} · `}{sizeKey(p).replace("x", "×")} {T.cmUnit}</span>
        ) : (
          <span className="shop-price num">
            {T.baht(pricePerM2(p))}
            <small>{T.perM2}</small>
          </span>
        )}
      </button>
      {props.on && (
        <button type="button" className="shop-info" aria-label={T.shop.details} title={T.shop.details} onClick={props.onInfo}>
          <Info size={18} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

function Chips<V extends string>(props: { options: { value: V; label: string }[]; on: (v: V) => boolean; onTap: (v: V) => void; label: string }) {
  return (
    <div className="shop-chips" role="group" aria-label={props.label}>
      {props.options.map((o) => (
        <button key={o.value} type="button" className="shop-chip" aria-pressed={props.on(o.value)} onClick={() => props.onTap(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * A step 2 sheet, sitting on the screen's bottom edge with the bar below it. Its handle pulls it up to
 * see more (or tap it), and back down to see more of the room.
 */
export function StepSheet(props: { label: string; children: ReactNode }) {
  const [tall, setTall] = useState(false);
  const from = useRef<number | null>(null);
  const dragged = useRef(false);
  return (
    <div className={`sheet shop${tall ? ' tall' : ''}`} role="dialog" aria-label={props.label}>
      <button
        type="button"
        className="sheet-grab"
        aria-label={tall ? T.collapse : T.expand}
        aria-expanded={tall}
        onPointerDown={(e) => {
          from.current = e.clientY;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerUp={(e) => {
          const dy = from.current === null ? 0 : e.clientY - from.current;
          from.current = null;
          dragged.current = Math.abs(dy) > 20;
          if (dragged.current) setTall(dy < 0);
        }}
        onClick={() => {
          // a tap (or a key) flips it; a drag has already settled it
          if (!dragged.current) setTall((t) => !t);
          dragged.current = false;
        }}
      />
      {props.children}
    </div>
  );
}

/** The head of the step 2 sheets: back (when there is somewhere to go back to), what it is about, close. */
export function SheetHead(props: { title: string; onBack?: () => void; onClose: () => void; children?: ReactNode }) {
  return (
    <div className="shop-head">
      {props.onBack && (
        <button type="button" className="shop-icon" aria-label={T.prev} onClick={props.onBack}>
          <ChevronLeft size={20} aria-hidden="true" />
        </button>
      )}
      <b>{props.title}</b>
      {props.children}
      <button type="button" className="shop-icon" aria-label={T.close} onClick={props.onClose}>
        <X size={20} aria-hidden="true" />
      </button>
    </div>
  );
}

const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

export function ShopSheet(props: {
  room: string;
  areaM2: number;
  current: Product | null;
  /** Tiles just tried (in any room), newest first: one tap back to one of them (no undo on this step). */
  recent: Product[];
  onChoose: (p: Product) => void;
  /** The way on to the laying patterns; none for a stair (its steps are laid straight). */
  onPattern?: () => void;
  /** The room has its tile but its pattern is not set yet: the way to the patterns stands out (Tai 2026-12-09). */
  patternDue?: boolean;
  /** Use this room's tile and pattern in others too; undefined with one room. */
  onApply?: () => void;
  /** The room is not tiled already: no "not tiled" to offer. */
  bare?: boolean;
  onNoTile: () => void;
  /** The "not tiled" button's words (a stair's are its own). */
  noTileLabel?: string;
  onClose: () => void;
}) {
  const { current } = props;
  const [view, setView] = useState<View>({ at: 'tiles' });
  const [f, setF] = useState<ShopFilter>(NO_FILTER);
  const [filters, setFilters] = useState(false);
  const list = useMemo(() => shopList(products, f), [f]);
  const sizes = useMemo(() => sizeOptions(products), []);
  const info = (p: Product) => setView({ at: 'detail', id: p.id, back: view });
  const card = (p: Product, big = false) => (
    <TileCard key={p.id} p={p} big={big} on={current?.id === p.id} onPick={() => props.onChoose(p)} onInfo={() => info(p)} />
  );

  const sub = view.at === 'brand' || view.at === 'detail';
  const head = (
    <SheetHead title={props.room} onBack={sub ? () => setView(view.at === 'detail' ? view.back : { at: 'brands' }) : undefined} onClose={props.onClose}>
      {props.onPattern && (
        <button type="button" className={props.patternDue ? 'shop-next due' : 'shop-next'} disabled={!current} onClick={props.onPattern} aria-label={props.patternDue ? `${T.shop.toPattern} · ${T.patternUnset}` : undefined}>
          {props.patternDue && <span className="due-dot" aria-hidden="true" />}
          {T.shop.toPattern}
          <ChevronRight size={14} aria-hidden="true" />
        </button>
      )}
    </SheetHead>
  );

  let body;
  if (view.at === 'detail') {
    const p = productById(view.id);
    const b = brandOf(p);
    const spare = effectiveRules(p, b).sparePercent;
    const boxes = boxesFor(p, props.areaM2, spare);
    body = (
      <div className="shop-detail">
        <Pic p={p} className="shop-hero" />
        <b className="shop-detail-name">{p.name}</b>
        <b className="shop-price-big num">
          {T.baht(pricePerM2(p))}
          <small>{T.perM2}</small>
        </b>
        {boxes > 0 && <span className="shop-room">{T.shop.forRoom(boxes, T.baht(boxes * (p.priceUnit === 'box' ? p.priceThb : p.priceThb * p.m2PerBox)))}</span>}
        <div className="shop-facts">
          <span>{T.sizeCm(p.tile.lengthMm, p.tile.widthMm)}</span>
          <span>{T.finish[p.finish]}</span>
          <span>{T.shop.thick(p.thicknessMm)}</span>
        </div>
        <button type="button" className="shop-link" onClick={() => setView({ at: 'brand', id: b.id })}>
          {T.shop.moreOf(b.name)}
          <ChevronRight size={14} aria-hidden="true" />
        </button>
        {current?.id === p.id ? (
          <span className="shop-inuse">
            <Check size={18} aria-hidden="true" />
            {T.shop.inUse}
          </span>
        ) : (
          <button type="button" className="primary shop-use" onClick={() => props.onChoose(p)}>
            {T.shop.use}
          </button>
        )}
      </div>
    );
  } else if (view.at === 'brand') {
    const b = brands.find((x) => x.id === view.id)!;
    const mine = shopList(products, { ...NO_FILTER, brands: [b.id] });
    body = (
      <div className="shop-brand">
        <div className="shop-cover" style={{ backgroundColor: colorOf(b) }}>
          <Pic p={mine.find((p) => p.maps) ?? mine[0]} className="shop-cover-pic" badge={false} />
          <div className="shop-cover-text">
            <b>{b.name}</b>
            <span>{b.tagline}</span>
          </div>
        </div>
        <div className="shop-carousel">{mine.map((p) => card(p, true))}</div>
      </div>
    );
  } else if (view.at === 'brands') {
    body = (
      <div className="shop-brands">
        {brands.map((b) => {
          const mine = products.filter((p) => p.brandId === b.id);
          return (
            <button key={b.id} type="button" className="shop-brand-card" style={{ backgroundColor: colorOf(b) }} onClick={() => setView({ at: 'brand', id: b.id })}>
              <Pic p={mine.find((p) => p.maps) ?? mine[0]} className="shop-cover-pic" badge={false} />
              <span className="shop-cover-text">
                <b>{b.name}</b>
                <span>
                  {b.tagline} · {T.shop.count(mine.length)}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    );
  } else {
    const n = filterCount(f);
    const recent = props.recent.filter((p) => p.id !== current?.id);
    body = (
      <>
        {recent.length > 0 && (
          <div className="shop-recent">
            <small>{T.shop.recent}</small>
            <div className="shop-recent-row">{recent.map((p) => card(p))}</div>
          </div>
        )}
        <div className="shop-row">
          <Chips
            label={T.pickTile}
            options={[{ value: 'all' as const, label: T.shop.all }, ...(['wood', 'stone', 'plain'] as Look[]).map((v) => ({ value: v, label: T.shop.looks[v] }))]}
            on={(v) => f.look === v}
            onTap={(v) => setF({ ...f, look: v })}
          />
          <button type="button" className="shop-chip shop-filter" aria-pressed={filters} aria-label={T.shop.filter} title={T.shop.filter} onClick={() => setFilters(!filters)}>
            <SlidersHorizontal size={16} aria-hidden="true" />
            {n > 0 && <i className="num">{n}</i>}
          </button>
        </div>
        {filters && (
          <div className="shop-filters">
            <small>{T.shop.brands}</small>
            <Chips label={T.shop.brands} options={brands.map((b) => ({ value: b.id, label: b.name }))} on={(v) => f.brands.includes(v)} onTap={(v) => setF({ ...f, brands: toggle(f.brands, v) })} />
            <small>{T.shop.sizes}</small>
            <Chips label={T.shop.sizes} options={sizes.map((s) => ({ value: s, label: s.replace('x', '×') }))} on={(v) => f.sizes.includes(v)} onTap={(v) => setF({ ...f, sizes: toggle(f.sizes, v) })} />
            <small>{T.shop.order}</small>
            <Chips
              label={T.shop.order}
              options={[
                { value: 'price-asc' as const, label: T.shop.cheapFirst },
                { value: 'price-desc' as const, label: T.shop.dearFirst },
              ]}
              on={(v) => f.sort === v}
              onTap={(v) => setF({ ...f, sort: v })}
            />
            <div className="shop-filter-foot">
              <button type="button" className="shop-link" onClick={() => setF({ ...NO_FILTER, look: f.look })}>
                {T.shop.clear}
              </button>
              <button type="button" className="primary" onClick={() => setFilters(false)}>
                {T.shop.showN(list.length)}
              </button>
            </div>
          </div>
        )}
        {list.length ? <div className="shop-grid">{list.map((p) => card(p))}</div> : <p className="shop-none">{T.shop.none}</p>}
      </>
    );
  }

  return (
    <StepSheet label={T.pickTile}>
      {head}
      {!sub && !props.bare && (
        // the rarer two, moved off the room's card (Tai 2026-12-08); "not tiled" for a room not chosen
        // yet too, so it can be passed on the walk through every room (Tai 2026-12-09)
        <div className="shop-acts">
          {current && props.onApply && (
            <button type="button" className="shop-chip" onClick={props.onApply}>
              <Copy size={16} aria-hidden="true" />
              {T.applyOther}
            </button>
          )}
          <button type="button" className="shop-chip" onClick={props.onNoTile}>
            <Ban size={16} aria-hidden="true" />
            {props.noTileLabel ?? T.noTile}
          </button>
        </div>
      )}
      {!sub && (
        <div role="tablist" className="shop-tablist">
          {(['tiles', 'brands'] as const).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={view.at === t} onClick={() => setView({ at: t })}>
              {t === 'tiles' ? T.shop.byTile : T.shop.byBrand}
            </button>
          ))}
        </div>
      )}
      <div className="sheet-body shop-body">{body}</div>
    </StepSheet>
  );
}
