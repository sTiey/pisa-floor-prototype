import { Ban, BadgeCheck, Check, ChevronLeft, ChevronRight, Copy, SlidersHorizontal, X } from 'lucide-react';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { brandOf, brands, pricePerM2, products } from '../catalog/demo';
import { effectiveRules } from '../catalog/rules';
import type { Brand, Look, Product } from '../catalog/types';
import { T } from '../text';
import { boxesFor, filterCount, NO_FILTER, shopList, sizeOptions, type ShopFilter } from './shop';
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

/** The tile's close-up (public/shop, made by scripts/shop-shots.mjs); its drawn swatch until that comes, or if there is none. */
const shotUrl = (p: Product) => `${import.meta.env.BASE_URL}shop/${p.id}.jpg`;

function Pic(props: { p: Product; className: string; badge?: boolean; children?: ReactNode }) {
  const url = useSwatch(props.p);
  const [shot, setShot] = useState(true);
  const b = brandOf(props.p);
  const base = props.p.texture.kind === 'wood' ? props.p.texture.light : props.p.texture.base;
  return (
    <span className={props.className} style={{ backgroundColor: base, backgroundImage: url ? `url(${url})` : undefined }}>
      {shot && <img src={shotUrl(props.p)} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setShot(false)} />}
      {props.badge !== false && (
        <span className="shop-badge" style={{ backgroundColor: colorOf(b) }}>
          {b.name}
        </span>
      )}
      {props.children}
    </span>
  );
}

/**
 * One tile on the strip (Tai 2026-12-10, ref: a portrait card, the picture to its edges, the words on a soft
 * blur at its foot; "few frames, the pattern seen clearly", then "cleaner"): its upright close-up, its name
 * over its price, nothing else (its brand and the way to lay it in other rooms are in its details). A tap
 * lays it; the one laid has a check by its name, and a second tap opens its details.
 */
function TileCard(props: { p: Product; on: boolean; onPick: () => void; onInfo: () => void }) {
  const { p } = props;
  return (
    <div className={`shop-card${props.on ? ' on' : ''}`}>
      <button type="button" className="shop-pick" aria-pressed={props.on} aria-label={`${p.name} ${T.baht(pricePerM2(p))}${T.perM2}${props.on ? ` · ${T.shop.details}` : ''}`} onClick={props.on ? props.onInfo : props.onPick}>
        <Pic p={p} className="shop-pic" badge={false} />
        <span className="shop-veil" aria-hidden="true" />
        <span className="shop-text">
          <b className="shop-name">
            <span>{p.name}</span>
            {props.on && <BadgeCheck size={16} aria-hidden="true" />}
          </b>
          <span className="shop-sub num">
            {T.baht(pricePerM2(p))}
            <small>{T.perM2}</small>
          </span>
        </span>
      </button>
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
  const card = (p: Product) => (
    <TileCard key={p.id} p={p} on={current?.id === p.id} onPick={() => props.onChoose(p)} onInfo={() => info(p)} />
  );
  const close = (
    <button type="button" className="shop-icon" aria-label={T.close} title={T.close} onClick={props.onClose}>
      <X size={20} aria-hidden="true" />
    </button>
  );
  /** A brand page's or a tile's head: back, what it is, close. */
  const subHead = (title: string, back: () => void, sub?: string) => (
    <div className="shop-bar">
      <button type="button" className="shop-icon" aria-label={T.prev} title={T.prev} onClick={back}>
        <ChevronLeft size={20} aria-hidden="true" />
      </button>
      <span className="shop-bar-title">
        <b>{title}</b>
        {sub && <small>{sub}</small>}
      </span>
      {close}
    </div>
  );

  // the head is one row (Tai 2026-12-10: the room's name, the tabs and the actions above the tiles were in
  // the way; that height goes to the 3D view): the looks, the brands, the filter, close
  const n = filterCount(f);
  const mainHead = (
    <div className="shop-bar">
      <div className="shop-chips" role="group" aria-label={T.pickTile}>
        {/* no "all" chip (it pushed the brands off the row): a look tapped again shows every tile */}
        {(['wood', 'stone', 'plain'] as Look[]).map((v) => (
          <button key={v} type="button" className="shop-chip" aria-pressed={view.at === 'tiles' && f.look === v} onClick={() => {
            setView({ at: 'tiles' });
            setF({ ...f, look: view.at === 'tiles' && f.look === v ? 'all' : v });
          }}>
            {T.shop.looks[v]}
          </button>
        ))}
        <button type="button" className="shop-chip" aria-pressed={view.at === 'brands'} onClick={() => setView(view.at === 'brands' ? { at: 'tiles' } : { at: 'brands' })}>
          {T.shop.byBrand}
        </button>
      </div>
      <button type="button" className="shop-icon shop-filter" aria-pressed={filters} aria-label={T.shop.filter} title={T.shop.filter} onClick={() => {
        setView({ at: 'tiles' });
        setFilters(!filters);
      }}>
        <SlidersHorizontal size={18} aria-hidden="true" />
        {n > 0 && <i className="num">{n}</i>}
      </button>
      {close}
    </div>
  );

  // "not tiled": the first card on the strip, narrow (it is rarer than any tile); pressed when the room is not tiled
  const noTile = (
    <button key="none" type="button" className="shop-none-card" aria-pressed={!!props.bare} onClick={props.onNoTile}>
      <Ban size={22} aria-hidden="true" />
      <span>{props.noTileLabel ?? T.noTile}</span>
    </button>
  );

  let head = mainHead;
  let body;
  if (view.at === 'detail') {
    const p = productById(view.id);
    const b = brandOf(p);
    const spare = effectiveRules(p, b).sparePercent;
    const boxes = boxesFor(p, props.areaM2, spare);
    head = subHead(p.name, () => setView(view.back), b.name);
    body = (
      <div className="shop-detail">
        <Pic p={p} className="shop-hero" badge={false} />
        <div className="shop-detail-text">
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
        </div>
        {current?.id === p.id ? (
          props.onApply ? (
            <button type="button" className="shop-use shop-apply-btn" onClick={props.onApply}>
              <Copy size={16} aria-hidden="true" />
              {T.applyOther}
            </button>
          ) : (
            <span className="shop-inuse">
              <Check size={18} aria-hidden="true" />
              {T.shop.inUse}
            </span>
          )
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
    head = subHead(b.name, () => setView({ at: 'brands' }), `${b.tagline} · ${T.shop.count(mine.length)}`);
    // the brand's own page: its name is the head, not on every picture
    body = <div className="shop-strip">{mine.map((p) => card(p))}</div>;
  } else if (view.at === 'brands') {
    body = (
      <div className="shop-strip">
        {brands.map((b) => {
          const mine = shopList(products, { ...NO_FILTER, brands: [b.id] });
          return (
            <button key={b.id} type="button" className="shop-brand-card" onClick={() => setView({ at: 'brand', id: b.id })}>
              <Pic p={mine.find((p) => p.maps) ?? mine[0]} className="shop-pic" badge={false} />
              <span className="shop-veil" aria-hidden="true" />
              <span className="shop-text">
                <b className="shop-name">
                  <span>{b.name}</span>
                </b>
                <span className="shop-sub">
                  {b.tagline} · {T.shop.count(mine.length)}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    );
  } else if (filters) {
    body = (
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
    );
  } else {
    // the tiles tried lately first (the way back on this step, which has no undo), then the rest
    const recent = props.recent.filter((p) => p.id !== current?.id && list.some((q) => q.id === p.id));
    const rest = list.filter((p) => !recent.some((q) => q.id === p.id));
    body = (
      <div className="shop-strip">
        {noTile}
        {recent.map((p) => card(p))}
        {rest.length ? rest.map((p) => card(p)) : <p className="shop-none">{T.shop.none}</p>}
      </div>
    );
  }

  return (
    <StepSheet label={`${T.pickTile} · ${props.room}`}>
      {head}
      <div className="sheet-body shop-body">{body}</div>
    </StepSheet>
  );
}
