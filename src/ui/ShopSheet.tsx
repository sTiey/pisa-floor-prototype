import { BadgeCheck, Check, ChevronLeft, ChevronRight, CircleCheck, Copy, LayoutGrid } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { brandOf, catalog as shopCatalog, pricePerBox, rulesOf } from '../catalog/active';
import type { Brand, Look, Product, UsedOn } from '../catalog/types';
import { isSkin, wallKindOf } from '../catalog/wallKinds';
import { mouldingOf, type MouldStyle } from '../plan/moldings';
import { T } from '../text';
import { boxesFor, brandLine, lookOf, lookRows, NO_FILTER, shopList, shopLooks, type ShopFilter, type ShopLook } from './shop';
import { useSwatch } from './swatch';
import { Overlay } from './Overlay';
import { buzzOnArm, PullCue, pullProgress } from './PullCue';
import { animateSpring, rubber, SPRING_BACK } from './motion';
import { afterPress, pressFeedback } from './press';

/** How far a swipe up or down moves the strip, at most (px), and over how far it fades to its least. */
const LIFT_PX = 40;
const LIFT_FADE_PX = 90;
/** The catalog going away, its panel and dim (ms): the stylesheet's --dur-base and a frame or two, so it is gone once faded. */
const CAT_LEAVE_MS = 250;
/** A tile card's answer to a finger: pressed after a moment (the strip slides sideways under it). */
const CARD_PRESS = pressFeedback({ delayMs: 70 });

/*
 * The tile shop (Tai 2026-12-08): a sheet over the 3D view, two ways in, by tile and by brand. A tap
 * puts the tile on the room's floor at once (undo takes it back); the laying pattern opens only once
 * the room has a tile. Few words: the tile, its brand on it, its price.
 */

/** What the catalog shows; `back: null`, a tile's details opened from the strip: back closes the catalog. */
type View = { at: 'tiles' } | { at: 'brand'; id: string } | { at: 'detail'; id: string; back: View | null };

/** A brand's mark until brands send their logos: its letter on its colour (the demo brands are "แบรนด์ A"…). */
const markOf = (b: Brand) => b.name.replace(/^แบรนด์\s*/, '').slice(0, 2);

const NAVY = '#1e3a5f';
const colorOf = (b: Brand) => b.color ?? NAVY;
const productById = (id: string) => shopCatalog().products.find((p) => p.id === id)!;

/** The tile's close-up (public/shop, made by scripts/shop-shots.mjs); its drawn swatch until that comes, or if there is none. */
/** The card's picture: the shot the back office made (cardImage), else the one made ahead for a demo tile. */
const shotUrl = (p: Product) => p.cardImage ?? `${import.meta.env.BASE_URL}shop/${p.id}.jpg`;

function Pic(props: { p: Product; className: string; badge?: boolean; children?: ReactNode }) {
  // a wall finish that is not tiles: its own material, not a floor of it (slats show their grooves)
  if (wallKindOf(props.p) !== 'tile') return <FinishPic {...props} />;
  return <TilePic {...props} />;
}

function FinishPic({ p, className, children }: { p: Product; className: string; children?: ReactNode }) {
  const kind = wallKindOf(p);
  if (p.mould) return <MouldPic style={p.mould} className={className}>{children}</MouldPic>;
  return (
    <span className={`${className} finish-pic ${kind}${p.relief?.kind === 'soft' ? ' soft' : ''}`} style={{ backgroundColor: p.texture.kind === 'wood' ? p.texture.light : p.texture.base, backgroundImage: p.maps ? `url(${p.maps.color})` : undefined, '--back': p.relief?.kind === 'ribs' ? (p.relief.baseHex ?? 'rgb(var(--black-rgb) / 0.22)') : undefined } as CSSProperties}>
      {children}
    </span>
  );
}

/** A moulding's card: how it goes on a plain wall, drawn from what the 3D puts up (plan/moldings.ts). */
function MouldPic({ style, className, children }: { style: MouldStyle; className: string; children?: ReactNode }) {
  const W = 2080, H = 2600;
  const face = { id: '', roomId: '', edges: [], a: { x: 0, y: 0 }, b: { x: W, y: 0 }, t: { x: 1, y: 0 }, normal: { x: 0, y: -1 }, len: W, cuts: [] };
  const m = mouldingOf(style, face, {});
  return (
    <span className={`${className} finish-pic mould-pic`}>
      {/* the half frames sit low on the wall: the picture moved down to them, or the card's words covered them */}
      <svg viewBox={`0 ${style === 'half' ? 1000 : 0} ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        {m.frames.map((r, i) => <rect key={`f${i}`} className="mould-line" x={r.x + 14} y={H - r.y - r.h + 14} width={r.w - 28} height={r.h - 28} />)}
        {m.rails.map((r, i) => <rect key={`r${i}`} className="mould-rail" x={r.x} y={H - r.y - r.h} width={r.w} height={r.h} />)}
      </svg>
      {children}
    </span>
  );
}

function TilePic(props: { p: Product; className: string; badge?: boolean; children?: ReactNode }) {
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
function TileCard(props: { p: Product; i: number; on: boolean; onPick: () => void; onInfo: () => void; onBrand?: () => void }) {
  const { p } = props;
  const b = brandOf(p);
  return (
    // --i: its place in the strip, for the cards coming and going one after another (the first few; the rest at once)
    <div className={`shop-card${props.on ? ' on' : ''}`} style={{ '--i': Math.min(props.i, 6) } as CSSProperties}>
      <button
        type="button"
        className="shop-pick"
        aria-pressed={props.on}
        aria-label={`${p.name} ${T.baht(pricePerBox(p))}${T.per[p.pack ?? 'box']}${props.on ? ` · ${T.shop.details}` : ''}`}
        // pressed it sinks (a moment late: a finger about to slide the strip must not press it), let go it springs;
        // what it does waits a frame so the spring is under way first (laying a tile is heavy work)
        {...CARD_PRESS}
        onClick={afterPress(props.on ? props.onInfo : props.onPick)}
      >
        <Pic p={p} className="shop-pic" badge={false} />
        <span className="shop-veil" aria-hidden="true" />
        <span className="shop-text">
          <b className="shop-name">
            <span>{p.name}</span>
            {props.on && <BadgeCheck size={16} aria-hidden="true" />}
          </b>
          <span className="shop-sub num">
            {T.baht(pricePerBox(p))}
            <small>{T.per[p.pack ?? 'box']}</small>
          </span>
        </span>
      </button>
      {/* its brand as a logo at the top corner (Tai 2026-12-11, in place of the brands tab): a tap, the brand's page */}
      {props.onBrand && (
        <button type="button" className="shop-logo" style={{ backgroundColor: colorOf(b) }} aria-label={b.name} title={b.name} onClick={props.onBrand}>
          {markOf(b)}
        </button>
      )}
    </div>
  );
}

/**
 * One tile in the catalog (Tai 2026-12-11, "lookbook": a home-decor magazine's rhythm): its picture whole, nothing
 * over it, and under it its name (the serif of the catalog's titles), its size and finish, its price a box. Big: the
 * picture the panel's width; else half of it, upright. A tap lays it; the one laid has a navy ring and a check, and a
 * second tap opens its details.
 */
function LookItem(props: { p: Product; big: boolean; on: boolean; onPick: () => void; onInfo: () => void }) {
  const { p } = props;
  return (
    <button
      type="button"
      className={`lb-item${props.big ? ' big' : ''}${props.on ? ' on' : ''}`}
      aria-pressed={props.on}
      aria-label={`${p.name} ${T.baht(pricePerBox(p))}${T.per[p.pack ?? 'box']}${props.on ? ` · ${T.shop.details}` : ''}`}
      onClick={props.on ? props.onInfo : props.onPick}
    >
      <Pic p={p} className="lb-pic" badge={false} />
      <span className="lb-cap">
        <b className="lb-name">
          <span>{p.name}</span>
          {props.on && <CircleCheck size={16} aria-hidden="true" />}
        </b>
        <span className="lb-price num">
          {T.baht(pricePerBox(p))}
          <small>{T.per[p.pack ?? 'box']}</small>
        </span>
        <span className="lb-meta">
          {wallKindOf(p) !== 'coat' && <>{T.sizeCm(p.tile.lengthMm, p.tile.widthMm)}&ensp;</>}{T.finish[p.finish]}
        </span>
      </span>
    </button>
  );
}

/** How far the strip follows a finger pulling past its start: half its speed up to where letting go opens the
 *  filter (36 px there: the 40 px icon then sits 12 from the screen's edge and 12 from the first card), a tenth of
 *  it beyond, never past 52. */
export const pullShift = (px: number, open: number) =>
  px <= open ? px / 2 : Math.min(open / 2 + 16, open / 2 + (px - open) / 10);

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
  onClose: () => void;
  /** What is being tiled: a wall's shop has the wall tiles first (Tai 2026-12-19), and no words over the strip (its tools are there). */
  on?: UsedOn;
  /** The group it opens on with nothing chosen yet (a bathroom its tiles, a living room its slats). */
  startLook?: ShopLook;
  /** The moulding on this wall: on over its finish, so its card is lit beside the finish's; picked again, it comes off. */
  trim?: Product | null;
  /** Goes before the groups in the row over a wall's strip. */
  lead?: ReactNode;
  /** Going (its leaving look, a moment before it is gone; ui/Presence.tsx): the cards drop away, nothing answers. */
  leaving?: boolean;
}) {
  const { current, on = 'floor' } = props;
  // the looks, in the order a swipe up goes through them (Tai 2026-12-11: up and down change the look)
  const LOOKS = shopLooks(shopCatalog().products, on);
  const [view, setView] = useState<View>({ at: 'tiles' });
  // always one look (a swipe goes from it to the next): the room's tile's, else wood
  const [f, setF] = useState<ShopFilter>(() => ({ ...NO_FILTER, on, look: current ? lookOf(current, on) : props.startLook && LOOKS.includes(props.startLook) ? props.startLook : LOOKS[0] }));
  // which way the last look change went, for the strip's slide in
  const [went, setWent] = useState<'up' | 'down' | null>(null);
  // the whole catalog, in the middle of the screen (Tai 2026-12-11): what a pull past the strip's start opens
  const [full, setFull] = useState(false);
  const list = useMemo(() => shopList(shopCatalog().products, f), [f]);
  const info = (p: Product) => {
    setView({ at: 'detail', id: p.id, back: full ? view : null });
    setFull(true);
  };
  const closeFull = () => {
    setFull(false);
    setView({ at: 'tiles' });
  };
  // out of the catalog with no close button (Tai 2026-12-11): a swipe down on the panel, as an iOS card is put
  // away (only from the top of what is in it, so it never fights scrolling the tiles), or a tap on the dim round it.
  // The panel follows the finger down and the dim lifts with it; let go past 80 px or with a flick, it slides away;
  // short of that it goes back up.
  const panelRef = useRef<HTMLDivElement>(null);
  const [drop, setDrop] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const dragged = useRef(false);
  const closeRef = useRef(closeFull);
  closeRef.current = closeFull;
  // away, the panel sliding down and the dim lifting (a swipe, or a tap on the dim: Tai 2026-12-12, motion every way)
  const leaveCat = () => {
    if (leaving) return;
    setLeaving(true);
    window.setTimeout(() => {
      setLeaving(false);
      setDrop(0);
      closeRef.current();
    }, CAT_LEAVE_MS);
  };
  const leaveRef = useRef(leaveCat);
  leaveRef.current = leaveCat;
  // re-checks, after the catalog's page changes, whether the swipe-down may hold the finger (set in the effect below)
  const atTopRef = useRef<() => void>(() => {});
  useEffect(() => {
    const el = panelRef.current;
    if (!el) return;
    let x0 = 0, y0 = 0, lastY = 0, lastT = 0, vy = 0, dy = 0;
    let armed = false, on = false;
    const start = (x: number, y: number) => {
      x0 = x;
      y0 = lastY = y;
      lastT = performance.now();
      vy = dy = 0;
      on = false;
      armed = (el.querySelector<HTMLElement>('.cat-body')?.scrollTop ?? 0) <= 0;
    };
    const move = (x: number, y: number, e: Event) => {
      if (!armed) return;
      const d = y - y0;
      if (!on) {
        // mostly down, from the top: the panel's; up or sideways first: the tiles' (scroll), not a swipe
        if (d > 8 && d > Math.abs(x - x0)) {
          on = true;
          dragged.current = true;
          setDragging(true);
        } else {
          if (d < -8 || Math.abs(x - x0) > 12) armed = false;
          return;
        }
      }
      if (e.cancelable) e.preventDefault();
      const now = performance.now();
      vy = (y - lastY) / Math.max(1, now - lastT);
      lastY = y;
      lastT = now;
      dy = Math.max(0, d - 8);
      setDrop(dy);
    };
    const end = () => {
      armed = false;
      if (!on) return;
      on = false;
      setDragging(false);
      // the click that comes with this release is not a tap on a tile
      window.setTimeout(() => (dragged.current = false), 60);
      if (dy > 80 || vy > 0.6) leaveRef.current();
      else setDrop(0);
    };
    const ts = (e: TouchEvent) => e.touches.length === 1 && start(e.touches[0].clientX, e.touches[0].clientY);
    const tm = (e: TouchEvent) => move(e.touches[0].clientX, e.touches[0].clientY, e);
    const md = (e: MouseEvent) => start(e.clientX, e.clientY);
    const mm = (e: MouseEvent) => e.buttons === 1 && move(e.clientX, e.clientY, e);
    el.addEventListener('touchstart', ts, { passive: true });
    // A touchmove that may stop the scroll makes iOS wait for it on every move before it scrolls, and the tiles stick
    // (Tai 2026-12-11, "scrolling is hard"). The swipe-down only ever starts at the top of the list, so it holds the
    // finger only then: scrolled down, nothing waits and the list scrolls on its own.
    let holding = false;
    const atTop = () => {
      const top = (el.querySelector<HTMLElement>('.cat-body')?.scrollTop ?? 0) <= 0;
      if (top === holding) return;
      holding = top;
      if (top) el.addEventListener('touchmove', tm, { passive: false });
      else el.removeEventListener('touchmove', tm);
    };
    atTopRef.current = atTop;
    atTop();
    // the looks' heads held at the top get a light rule under them (their own rule above is lost in the panel's
    // corner): looked at once a frame at most, not on every scroll event
    let frame = 0;
    const heads = () => {
      frame = 0;
      const body = el.querySelector<HTMLElement>('.cat-body');
      if (!body) return;
      const top = body.getBoundingClientRect().top;
      body.querySelectorAll<HTMLElement>('.lb-head').forEach((h) => h.classList.toggle('stuck', body.scrollTop > 0 && h.getBoundingClientRect().top - top < 1));
    };
    const scrolled = () => {
      atTop();
      if (!frame) frame = requestAnimationFrame(heads);
    };
    el.addEventListener('scroll', scrolled, { capture: true, passive: true });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    el.addEventListener('mousedown', md);
    window.addEventListener('mousemove', mm);
    window.addEventListener('mouseup', end);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('scroll', scrolled, { capture: true });
      el.removeEventListener('touchstart', ts);
      el.removeEventListener('touchmove', tm);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
      el.removeEventListener('mousedown', md);
      window.removeEventListener('mousemove', mm);
      window.removeEventListener('mouseup', end);
    };
  }, [full]);
  const isOn = (p: Product) => current?.id === p.id || props.trim?.id === p.id;
  const pageKey = view.at === 'tiles' ? 'tiles' : `${view.at}:${view.id}`;
  // a new page of the catalog starts at its top: the swipe-down may hold the finger again
  useLayoutEffect(() => atTopRef.current(), [pageKey, full]);
  const card = (p: Product, i: number) => (
    <TileCard key={p.id} p={p} i={i} on={isOn(p)} onPick={() => props.onChoose(p)} onInfo={() => (p.mould ? props.onChoose(p) : info(p))} />
  );
  const lookbook = (items: Product[]) =>
    lookRows(items).map((row) => (
      <div key={row[0].id} className={row.length === 1 ? 'lb-row' : 'lb-row pair'}>
        {row.map((p) => (
          <LookItem key={p.id} p={p} big={row.length === 1} on={isOn(p)} onPick={() => props.onChoose(p)} onInfo={() => (p.mould ? props.onChoose(p) : info(p))} />
        ))}
      </div>
    ));
  /** A brand's page's or a tile's head: back to where it came from, and what it is (no close: a swipe down, or a tap
   *  round the panel, puts the catalog away). */
  const catHead = (title: string, back: () => void, sub?: string) => (
    <div className="cat-head">
      <button type="button" className="cat-btn" aria-label={T.prev} title={T.prev} onClick={back}>
        <ChevronLeft size={20} aria-hidden="true" />
      </button>
      <span className="cat-title">
        <b>{title}</b>
        {sub && <small>{sub}</small>}
      </span>
    </div>
  );

  const look = (v: ShopLook, dir: 'up' | 'down' | null = null) => {
    setWent(dir);
    setF({ ...f, look: v });
  };
  /** A swipe up on the strip: the next look; down: the one before (Tai 2026-12-11; sideways still slides the tiles). */
  /** The look one step on (+1: a swipe up) or back (-1: a swipe down) from the one shown. */
  const lookStep = (d: 1 | -1) => LOOKS[(Math.max(0, LOOKS.indexOf(f.look as ShopLook)) + d + LOOKS.length) % LOOKS.length];
  const swipe = (dy: number) => look(lookStep(dy < 0 ? 1 : -1), dy < 0 ? 'up' : 'down');
  // the strip opens on the tiles: the one laid if it is there, else the first; what is left of them (the looks,
  // the filter, "not tiled") is a slide to the left away
  const stripRef = useRef<HTMLDivElement>(null);
  const onStrip = !full;
  // the wall group shown, in sight in its row
  const tabsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = tabsRef.current, tab = row?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!row || !tab) return;
    const r = row.getBoundingClientRect(), t = tab.getBoundingClientRect();
    if (t.left < r.left + 12 || t.right > r.right - 12) row.scrollTo({ left: row.scrollLeft + t.left - r.left - (r.width - t.width) / 2, behavior: 'smooth' });
  }, [f.look]);
  useLayoutEffect(() => {
    const s = stripRef.current;
    if (!s) return;
    const on = s.querySelector<HTMLElement>('.shop-card.on');
    // the strip's start (the looks at the left edge); the one laid at the edge instead if it would be off screen
    s.scrollLeft = on && on.offsetLeft - s.offsetLeft + on.offsetWidth > s.clientWidth - 24 ? on.offsetLeft - s.offsetLeft - parseFloat(getComputedStyle(s).paddingLeft || '0') : 0;
  }, [onStrip, f.look]);
  // the filter is out of sight (meeting 2026-12-11, Tai: "only the tiles on this face; hidden, a pull to the very
  // end opens it, like pulling a feed to refresh"): a finger that pulls the strip on past its start shows the
  // filter's icon coming, and let go far enough, opens the filter
  const PULL_PX = 72;
  // how far the finger has pulled, in px; `pull` is how near letting go opens the filter (1: it will)
  const [pullPx, setPullPx] = useState(0);
  const pull = pullProgress(pullPx, PULL_PX);
  const setPull = (v: number) => setPullPx(v);
  const pulling = useRef<{ x: number; y: number; ok: boolean } | null>(null);
  const pullMove = (x: number, y: number) => {
    const p0 = pulling.current;
    if (!p0) return;
    const dx = x - p0.x, dy = y - p0.y;
    // only past the start, and mostly sideways
    if (!p0.ok || (stripRef.current?.scrollLeft ?? 0) > 1 || dx <= 0 || Math.abs(dy) > Math.abs(dx)) return setPull(0);
    // a buzz where the phone has one, the moment letting go would open it
    buzzOnArm(pullPx, dx, PULL_PX);
    setPull(dx);
  };
  // a pull is not a tap: the click a mouse sends after it does not lay the tile it began on
  const pulled = useRef(false);
  const pullEnd = () => {
    const opened = pull >= 1;
    pulled.current = pull > 0.1;
    // only the click that comes with this release: gone by the next tap, whatever this one opened
    if (pulled.current) window.setTimeout(() => (pulled.current = false), 60);
    pulling.current = null;
    setPull(0);
    if (opened) setFull(true);
  };
  const pullable = {
    onTouchStart: (e: React.TouchEvent<HTMLDivElement>) => {
      const t = e.touches[0];
      pulling.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, ok: e.currentTarget.scrollLeft <= 1 } : null;
    },
    onTouchMove: (e: React.TouchEvent<HTMLDivElement>) => pullMove(e.touches[0].clientX, e.touches[0].clientY),
    onTouchEnd: pullEnd,
    onTouchCancel: () => {
      pulling.current = null;
      setPull(0);
    },
    // a mouse: drag the strip's start to the right the same way
    onMouseDown: (e: React.MouseEvent<HTMLDivElement>) => {
      pulling.current = { x: e.clientX, y: e.clientY, ok: e.currentTarget.scrollLeft <= 1 };
    },
    onMouseMove: (e: React.MouseEvent<HTMLDivElement>) => e.buttons === 1 && pullMove(e.clientX, e.clientY),
    onMouseUp: pullEnd,
    onMouseLeave: () => pulling.current && pullEnd(),
    onClickCapture: (e: React.MouseEvent) => {
      if (!pulled.current) return;
      pulled.current = false;
      e.stopPropagation();
      e.preventDefault();
    },
  };
  const from = useRef<{ x: number; y: number } | null>(null);
  // a swipe up or down moves the strip with the finger (Tai 2026-12-12: motion every way), a little and less the further
  // (a rubber band), fading as it goes; let go short of a swipe, it springs back
  const vert = useRef<{ on: boolean; y: number; stop: () => void }>({ on: false, y: 0, stop: () => {} });
  const lift = (y: number) => {
    const el = stripRef.current;
    if (!el) return;
    vert.current.y = y;
    el.style.transition = y ? 'none' : '';
    el.style.transform = y ? `translateY(${y.toFixed(1)}px)` : '';
    el.style.opacity = y ? String(Math.max(0.35, 1 - Math.abs(y) / LIFT_FADE_PX)) : '';
  };
  const swipeable = {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      // pulled up, the strip is two columns that scroll up and down: no swiping then
      from.current = e.currentTarget.closest('.tall') ? null : { x: e.clientX, y: e.clientY };
      vert.current.stop();
      vert.current.on = false;
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      const s0 = from.current;
      if (!s0) return;
      const dx = e.clientX - s0.x, dy = e.clientY - s0.y;
      if (!vert.current.on) {
        if (Math.abs(dy) < 8 || Math.abs(dy) < 1.5 * Math.abs(dx)) return;
        vert.current.on = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      lift(Math.sign(dy) * rubber(Math.abs(dy), LIFT_PX));
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      const s0 = from.current;
      from.current = null;
      if (!s0) return;
      const dx = e.clientX - s0.x, dy = e.clientY - s0.y;
      if (Math.abs(dy) > 36 && Math.abs(dy) > 1.5 * Math.abs(dx)) return swipe(dy);
      if (vert.current.on) vert.current.stop = animateSpring(vert.current.y, 0, 0, SPRING_BACK, lift);
    },
    onPointerCancel: () => {
      from.current = null;
      if (vert.current.on) vert.current.stop = animateSpring(vert.current.y, 0, 0, SPRING_BACK, lift);
    },
  };

  // the catalog (Tai 2026-12-11: "a page to choose from at full size, every product, like a catalogue"; no filters,
  // no "not tiled" (that is on the bar); in the middle of the screen with room at its sides, a white panel with
  // tight spacing): every tile by look, cheapest first; a tile's details and a brand's page come up in it the same
  // way. A tap on a tile lays it and the shop goes; a tap on the dim round it closes it, back to the strip.
  let catalog: ReactNode = null;
  if (full) {
    let head: ReactNode;
    let body: ReactNode;
    if (view.at === 'detail') {
      const p = productById(view.id);
      const b = brandOf(p);
      const spare = rulesOf(p).sparePercent;
      const boxes = boxesFor(p, props.areaM2, spare);
      const back = view.back;
      head = catHead(p.name, back ? () => setView(back) : closeFull, b.name);
      body = (
        <div className="shop-detail">
          <Pic p={p} className="shop-hero" badge={false} />
          <div className="shop-detail-text">
            <b className="shop-price-big num">
              {T.baht(pricePerBox(p))}
              <small>{T.per[p.pack ?? 'box']}</small>
            </b>
            {boxes > 0 && on === 'floor' && <span className="shop-room">{T.shop.forRoom(boxes, T.baht(boxes * pricePerBox(p)))}</span>}
            <div className="shop-facts">
              <span>{wallKindOf(p) === 'tile' ? T.shop.boxHolds(p.pcsPerBox, p.m2PerBox) : T.walls.covers(String(p.m2PerBox))}</span>
              {wallKindOf(p) !== 'coat' && <span>{T.sizeCm(p.tile.lengthMm, p.tile.widthMm)}</span>}
              <span>{T.finish[p.finish]}</span>
              {!isSkin(wallKindOf(p)) && <span>{T.shop.thick(p.thicknessMm)}</span>}
              {!!p.leadDays && <span>{T.shop.orderIn(p.leadDays)}</span>}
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
      const b = shopCatalog().brands.find((x) => x.id === view.id)!;
      const mine = shopList(shopCatalog().products, { ...NO_FILTER, on, brands: [b.id] });
      head = catHead(b.name, () => setView({ at: 'tiles' }), brandLine(b.tagline, T.shop.count(mine.length)));
      body = lookbook(mine);
    } else {
      head = null;
      body = LOOKS.map((v) => {
        const items = shopList(shopCatalog().products, { ...NO_FILTER, on, look: v });
        return items.length ? (
          <section key={v} className="cat-sec" aria-label={on === 'wall' ? T.shop.looks[v] : T.looks[v as Look]}>
            <header className="lb-head">
              <h3>{on === 'wall' ? T.shop.looks[v] : T.looks[v as Look]}</h3>
              <span>{T.shop.count(items.length)}</span>
            </header>
            {lookbook(items)}
          </section>
        ) : null;
      });
    }
    catalog = (
      <div
        // going (a swipe, a tap on the dim, or the whole shop going with a tile laid): the dim lifts with the panel
        className={`cat${leaving || props.leaving ? ' leaving' : ''}`}
        style={drop || leaving ? { backgroundColor: `rgba(15, 23, 42, ${leaving ? 0 : 0.32 * Math.max(0, 1 - drop / 400)})` } : undefined}
        role="dialog"
        aria-modal="true"
        aria-label={`${T.pickTile} · ${props.room}`}
        onClick={(e) => {
          // a tap on the dim round the panel: back to the strip
          if (e.target === e.currentTarget) leaveCat();
        }}
      >
        <div
          ref={panelRef}
          className={`cat-panel${view.at === 'tiles' ? ' bare' : ''}${dragging ? ' dragging' : ''}${leaving || props.leaving ? ' leaving' : ''}`}
          style={drop && !leaving ? { transform: `translateY(${Math.round(drop)}px)` } : undefined}
          onClickCapture={(e) => {
            if (!dragged.current) return;
            dragged.current = false;
            e.stopPropagation();
            e.preventDefault();
          }}
        >
        {head}
        {/* a new page slides up in place; the dim behind stays */}
        <div
          key={pageKey}
          className="cat-body"
        >
          {body}
        </div>
        </div>
      </div>
    );
  }

  // the shop's first face (meeting 2026-12-11, Tai: as little of the screen as can be, no frame of any kind, no
  // row on top): small tile cards floating over the 3D view, nothing round them; the catalog is a pull past the
  // strip's start away. A tile tapped is laid and the strip goes; the one laid tapped again opens its details
  const recent = props.recent.filter((p) => p.id !== current?.id && list.some((q) => q.id === p.id));
  const rest = list.filter((p) => !recent.some((q) => q.id === p.id));
  return (
    <>
      <div className={`shop-float${props.leaving ? ' leaving' : ''}`} role="dialog" aria-label={`${T.pickTile} · ${props.room}`} inert={props.leaving}>
        {/* the looks, quietly (Tai 2026-12-11: the capsule was clutter): a few words for two seconds when the strip
            opens or the look changes, then only three dots at the left edge, the look shown the long one, in the
            order a swipe goes (up: the one below) */}
        {on === 'wall' ? (
          // a wall's groups by name (Tai 2026-12-19: wallpaper, slats and the rest): six kinds of thing, not three looks
          // of one, so they are read and tapped, not found by swiping (a swipe up or down still goes through them)
          <div className="wall-tools" ref={tabsRef}>
            {props.lead}
            <div className="wall-groups" role="tablist" aria-label={T.walls.tiles}>
              {LOOKS.map((v) => (
                <button key={v} type="button" role="tab" aria-selected={v === f.look} onClick={() => look(v, LOOKS.indexOf(v) > LOOKS.indexOf(f.look as ShopLook) ? 'up' : 'down')}>
                  {T.shop.looks[v]}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <span key={`hint-${f.look}`} className="shop-hint" aria-live="polite">
            {T.shop.swipeLooks(T.shop.looks[f.look as ShopLook])}
          </span>
        )}
        <span className="shop-dots" aria-hidden="true" style={pull ? { opacity: Math.max(0, 1 - 3 * pull) } : undefined}>
          {LOOKS.map((v) => (
            <i key={v} className={v === f.look ? 'on' : undefined} />
          ))}
        </span>
        {/* shown only while the strip is pulled past its start: what letting go opens (the catalog: a grid). The
            cards give way at half the finger's speed, enough at the point of opening for the icon to sit 12 from the
            edge and 12 from the first card, and past it they hardly move (a rubber band, as iOS pulls past an end);
            the icon comes up in the room they leave, the dots fading out of its way, and turns navy once letting go
            will open it */}
        <PullCue className="shop-pull" progress={pull} from="left" held={!!pulling.current}>
          <LayoutGrid size={18} />
        </PullCue>
        <div ref={stripRef} key={`strip-${f.look}`} className={`shop-strip mini${went ? ` went-${went}` : ''}${pulling.current && pullPx ? ' pulling' : ''}`} style={pullPx ? { transform: `translateX(${Math.round(pullShift(pullPx, PULL_PX))}px)` } : undefined} {...swipeable} {...pullable}>
          {recent.map((p, i) => card(p, i))}
          {rest.length ? rest.map((p, i) => card(p, recent.length + i)) : <p className="shop-none">{T.shop.none}</p>}
        </div>
        {/* the keyboard's and a screen reader's way to what the pull opens (out of sight) */}
        <button type="button" className="sr-only" onClick={() => setFull(true)}>
          {T.shop.seeAll}
        </button>
      </div>
      {catalog && <Overlay>{catalog}</Overlay>}
    </>
  );
}
