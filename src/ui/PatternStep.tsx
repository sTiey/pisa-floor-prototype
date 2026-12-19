import { Check, ChevronLeft, SlidersHorizontal } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { rulesOf } from '../catalog/active';
import type { GroutColor, Product } from '../catalog/types';
import { patternWarnings } from '../engine/layout';
import type { PatternId, StartMode } from '../engine/types';
import { T } from '../text';
import { Seg, Stepper } from './controls';
import { Overlay } from './Overlay';
import { PatternThumb } from './PatternThumb';
import { wallKindOf } from '../catalog/wallKinds';
import { BOARD_MM } from '../plan/walls';
import { cardsOf, WALL_HALF_OFFSET_MM } from './wallCards';
import { buzzOnArm, PullCue, pullProgress } from './PullCue';

import { angleFor } from '../plan/angle';
import type { Dir } from '../project/model';

export type { Dir };
export { angleFor };

export function dirOptions(product: Product, pattern: PatternId): Dir[] {
  const square = product.tile.lengthMm === product.tile.widthMm;
  return square || pattern === 'basketweave' ? ['along', 'diagonal'] : ['along', 'across', 'diagonal'];
}

/** The fine settings: direction, start, joint and grout colour (what the pattern sheet kept behind one row). */
export type FineProps = {
  product: Product;
  groutColors: GroutColor[];
  pattern: PatternId;
  dir: Dir;
  start: StartMode;
  joint: number;
  groutId: string;
  /** None on a wall: which way the tile lies is part of the pattern picked there. */
  onDir?: (d: Dir) => void;
  /** A wall's words for where the laying starts, in place of a room's. */
  wall?: boolean;
  onStart: (s: StartMode) => void;
  onJoint: (j: number) => void;
  onGrout: (id: string) => void;
};

// the deck (Tai 2026-12-12, after a visionOS carousel): the pattern laid in the middle, big; the others smaller
// behind it to each side; a swipe left or right brings the next one to the middle, a tap on a side card too, and
// the floor follows the one in the middle. No wrapping round (Tai): the ends give a little and spring back.
/** px up at which letting go opens the fine settings: the middle card follows the finger 1:1 this far, leaving
 *  room under it for the cue (Tai 2026-12-12: the card rises with the finger and the cue comes out from behind
 *  its bottom edge); past it the card gives a third as much (a rubber band). Also sets the cue's place (CSS
 *  --deck-lift). */
const FINE_PX = 56;
/** How far (px) the middle card rises for a finger `up` px up. */
export function deckLift(up: number): number {
  return up <= FINE_PX ? up : FINE_PX + (up - FINE_PX) / 3;
}
/** px of a swipe that moves the deck one card on */
const STEP_PX = 80;
/** where a card sits, by how many places it is off the middle: x (px from the middle), scale, at 0..3 places.
 *  Tai 2026-12-12: spread out, only the middle one bigger, the others all one size and side by side (no
 *  overlap): side cards 72% of the 96 px middle one (69 px), 10 px apart */
const SIDE = 0.72, GAP = 10, MID_W = 96;
const SIDE_STEP = MID_W * SIDE + GAP;
const FIRST = MID_W / 2 + GAP + (MID_W * SIDE) / 2;
const XS = [0, FIRST, FIRST + SIDE_STEP, FIRST + 2 * SIDE_STEP];
const SCALES = [1, SIDE, SIDE, SIDE];

/** The tile's shape, for which set of pattern pictures it gets: square tiles, planks (20 cm wide or less), or
 *  rectangles (60 x 120 and the like). */
export type TileShape = 'square' | 'plank' | 'rect';
export function tileShape(tile: { lengthMm: number; widthMm: number }): TileShape {
  const short = Math.min(tile.lengthMm, tile.widthMm), long = Math.max(tile.lengthMm, tile.widthMm);
  if (short === long) return 'square';
  return short <= 250 ? 'plank' : 'rect';
}
// the pictures made in Google Flow (Tai 2026-12-12, docs/design/pattern-flow/approved): one set per tile shape,
// each from one master picture; a pattern a set does not have shows the planks' picture of it (rectangles' 1/3
// offset: Flow could not draw it, Tai: use the planks')
const PICS: Record<TileShape, Partial<Record<PatternId | 'diagonal', string>>> = {
  plank: { straight: 'plank-straight', 'offset-half': 'plank-offset-half', 'offset-third': 'plank-offset-third', 'offset-random': 'plank-offset-random', herringbone: 'plank-herringbone', basketweave: 'plank-basketweave' },
  square: { straight: 'square-straight', 'offset-half': 'square-offset-half', diagonal: 'square-diagonal' },
  rect: { straight: 'rect-straight', 'offset-half': 'rect-offset-half', diagonal: 'rect-diagonal' },
};
/** The picture for a pattern on this tile, laid this way (a straight lay turned diagonal has its own picture). */
export function patternPic(tile: { lengthMm: number; widthMm: number }, pattern: PatternId, dir: Dir): string {
  const set = PICS[tileShape(tile)];
  const name = (pattern === 'straight' && dir === 'diagonal' && set.diagonal) || set[pattern] || PICS.plank[pattern] || PICS.plank.straight!;
  return `${import.meta.env.BASE_URL}patterns/${name}.jpg`;
}
const lerp = (ys: number[], t: number) => {
  const a = Math.min(ys.length - 2, Math.floor(t));
  const f = Math.min(1, t - a);
  return ys[a] + (ys[a + 1] - ys[a]) * f;
};
/** A card's place for a deck offset t (0: the middle; negative: left). */
export function deckPlace(t: number) {
  const a = Math.abs(t);
  return { x: Math.sign(t) * lerp(XS, a), scale: lerp(SCALES, a), opacity: a <= 2 ? 1 : Math.max(0, 1 - (a - 2) * 2), z: 100 - Math.round(a * 10) };
}
/** Where a swipe of dx px (v px/ms as it let go) ends, from card i of n: a flick goes one more. */
export function deckLand(i: number, n: number, dx: number, v: number) {
  const shift = -dx / STEP_PX + (Math.abs(v) > 0.45 ? -Math.sign(v) * 0.5 : 0);
  return Math.max(0, Math.min(n - 1, Math.round(i + shift)));
}

/** The floor's patterns as a deck: the ones this tile may be laid in. */
export function PatternDeck(props: {
  product: Product;
  pattern: PatternId;
  /** The room's pattern was chosen: until then the middle card has no tick. */
  patternSet: boolean;
  dir: Dir;
  onPattern: (p: PatternId) => void;
  onFine: () => void;
  away?: boolean;
}) {
  const { product: p } = props;
  const patterns = rulesOf(p).patterns;
  return (
    <CardDeck
      cards={patterns.map((id) => ({ id, label: T.patterns[id], pic: <img className="deck-pic" src={patternPic(p.tile, id, props.dir)} alt="" draggable={false} /> }))}
      at={patterns.indexOf(props.pattern)}
      chosen={props.patternSet}
      warn={patternWarnings(p.tile, props.pattern).length ? T.warnOffset : null}
      onPick={(j) => props.onPattern(patterns[j])}
      onFine={props.onFine}
      away={props.away}
    />
  );
}

/** A wall's patterns as a deck (spec 2026-12-19): lying down and standing up are cards of their own, each drawn in the tile picked. */
export function WallPatternDeck(props: {
  product: Product;
  pattern: PatternId;
  dir: Dir;
  patternSet: boolean;
  onPattern: (p: PatternId, d: Dir) => void;
  onFine: () => void;
  away?: boolean;
}) {
  const { product: p } = props;
  const cards = cardsOf(p, rulesOf(p).patterns), kind = wallKindOf(p);
  const fill = p.texture.kind === 'wood' ? p.texture.light : p.texture.base;
  return (
    <CardDeck
      cards={cards.map((c) => ({
        id: c.id,
        label: c.label,
        pic: (
          <span className="deck-pic deck-drawn">
            {p.tile.lengthMm > BOARD_MM ? (
              // boards: the material with its joints (a slat's grooves), standing up or lying down
              <span className={`finish-pic ${kind}${c.dir === 'along' ? ' flat' : ''}`} style={{ backgroundColor: fill, backgroundImage: p.maps ? `url(${p.maps.color})` : undefined, '--back': p.relief?.kind === 'ribs' ? (p.relief.baseHex ?? 'rgb(var(--black-rgb) / 0.22)') : undefined } as React.CSSProperties} />
            ) : (
              <PatternThumb tile={p.tile} pattern={c.pattern} angleDeg={angleFor(c.pattern, c.dir, true)} fill={fill} material={p.maps} />
            )}
          </span>
        ),
      }))}
      at={cards.findIndex((c) => c.pattern === props.pattern && c.dir === props.dir)}
      chosen={props.patternSet}
      warn={kind === 'tile' && patternWarnings(p.tile, props.pattern, WALL_HALF_OFFSET_MM).length ? T.walls.warnHalf : null}
      onPick={(j) => props.onPattern(cards[j].pattern, cards[j].dir)}
      onFine={props.onFine}
      away={props.away}
    />
  );
}

/** Pattern cards to swipe through, the one laid in the middle. */
function CardDeck(props: {
  cards: { id: string; label: string; pic: ReactNode }[];
  /** Which card is laid now. */
  at: number;
  /** It was chosen, not just what came with the tile. */
  chosen: boolean;
  /** Said over the deck while this card is in the middle. */
  warn: string | null;
  onPick: (j: number) => void;
  /** A swipe up on the middle card, or a tap on it once it is chosen (Tai 2026-12-12): the fine settings. */
  onFine: () => void;
  /** the fine panel is up over it: out of sight (still holding its room, so the view does not reframe) */
  away?: boolean;
}) {
  const { cards, warn } = props;
  const i = Math.max(0, props.at);
  const n = cards.length;
  // the finger: where it went down, on which card, and how far it has gone sideways (the deck follows it)
  const down = useRef<{ x: number; y: number; t: number; card: number; id: number } | null>(null);
  const [drag, setDrag] = useState(0);
  // how far the finger has gone up on the deck (px): the cue over the middle card says what letting go will open
  const [up, setUp] = useState(0);
  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (down.current) return;
    const c = (e.target as HTMLElement).closest<HTMLElement>('[data-i]');
    down.current = { x: e.clientX, y: e.clientY, t: e.timeStamp, card: c ? Number(c.dataset.i) : -1, id: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = down.current;
    if (!d || d.id !== e.pointerId) return;
    let dx = e.clientX - d.x;
    // past either end the deck gives a third as much (a rubber band)
    const t = i - dx / STEP_PX;
    if (t < 0) dx = i * STEP_PX + (dx - i * STEP_PX) / 3;
    else if (t > n - 1) dx = -(n - 1 - i) * STEP_PX + (dx + (n - 1 - i) * STEP_PX) / 3;
    const dy = e.clientY - d.y;
    const vertical = Math.abs(dy) > Math.abs(e.clientX - d.x);
    setDrag(vertical ? 0 : dx);
    // up, mostly straight, anywhere on the deck (as before): the cue over the middle card comes, and buzzes once
    // when letting go would open the fine settings
    const nowUp = vertical && dy < 0 && Math.abs(dy) > 1.5 * Math.abs(e.clientX - d.x) ? -dy : 0;
    buzzOnArm(up, nowUp, FINE_PX);
    setUp(nowUp);
  };
  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = down.current;
    if (!d || d.id !== e.pointerId) return;
    down.current = null;
    setDrag(0);
    const armed = up >= FINE_PX;
    setUp(0);
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (armed) return props.onFine();
    // a tap: the card under it comes to the middle (chosen); the middle one, not chosen yet, is chosen as it is;
    // the middle one tapped again, once chosen, opens the fine settings (Tai 2026-12-12: "tap the chosen one
    // again, or swipe up")
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) {
      if (d.card >= 0) tapCard(d.card);
      return;
    }
    if (Math.abs(dx) < Math.abs(dy)) return;
    const to = deckLand(i, n, dx, dx / Math.max(1, e.timeStamp - d.t));
    if (to !== i) props.onPick(to);
  };
  const tapCard = (j: number) => (j === i && props.chosen ? props.onFine() : props.onPick(j));
  const onCancel = () => {
    down.current = null;
    setDrag(0);
    setUp(0);
  };
  // a few words over the deck for two seconds: how to get to the fine settings when it opens; the long-tile
  // warning whenever the pattern in the middle earns it
  const [opened, setOpened] = useState(true);
  useEffect(() => {
    const t = window.setTimeout(() => setOpened(false), 2400);
    return () => window.clearTimeout(t);
  }, []);
  const hint = up ? null : warn ? warn : opened ? T.swipeFine : null;
  return (
    <div className={`deck-float${props.away ? ' away' : ''}`} role="group" aria-label={T.pattern} aria-hidden={props.away || undefined}>
      {hint && (
        <span key={`${cards[i]?.id}${!!warn}`} className={`shop-hint deck-hint${warn ? ' warn' : ''}`} aria-live="polite">
          {hint}
        </span>
      )}
      <div className={`deck${drag || up ? ' dragging' : ''}`} style={{ '--deck-lift': `${FINE_PX}px` } as React.CSSProperties} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel}>
        <PullCue className="deck-pull" progress={pullProgress(up, FINE_PX)} from="below" held={!!down.current}>
          <SlidersHorizontal size={18} />
        </PullCue>
        {cards.map((c, j) => {
          const at = deckPlace(j - i + drag / STEP_PX);
          const mid = j === i;
          return (
            <button
              key={c.id}
              type="button"
              data-i={j}
              className={`deck-card${mid ? ' mid' : j > i ? ' right' : ''}`}
              aria-pressed={mid && props.chosen}
              aria-label={c.label}
              tabIndex={at.opacity ? 0 : -1}
              style={{ transform: `translateX(-50%) translateX(${at.x.toFixed(1)}px)${mid && up ? ` translateY(${-deckLift(up).toFixed(1)}px)` : ''} scale(${at.scale.toFixed(3)})`, opacity: at.opacity, zIndex: at.z }}
              // a keyboard's Enter or Space (the finger's taps are read off the deck itself)
              onClick={(e) => e.detail === 0 && tapCard(j)}
            >
              {c.pic}
              <span className="shop-veil" />
              <span className="deck-name">
                <span className="deck-label">{c.label}</span>
                {mid && props.chosen && <Check size={12} strokeWidth={3} aria-hidden="true" />}
              </span>
              {mid && <span className="deck-count num">{T.ofN(j + 1, n)}</span>}
            </button>
          );
        })}
      </div>
      <button type="button" className="sr-only" onClick={props.onFine}>
        {T.fineTune}
      </button>
    </div>
  );
}

/** The fine settings, in the catalog's panel (the same white panel in the middle of the screen, the dim round it puts it away). */
export function PatternFine(props: FineProps & { sub: string; onClose: () => void }) {
  const { product: p } = props;
  const dirLabel: Record<Dir, string> = { along: T.dirAlong, across: T.dirAcross, diagonal: T.dirDiagonal };
  const grout = props.groutColors.find((g) => g.id === props.groutId);
  return (
    <Overlay>
    <div
      className="cat"
      role="dialog"
      aria-modal="true"
      aria-label={T.fineTune}
      onClick={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
    >
      <div className="cat-panel">
        <div className="cat-head">
          <button type="button" className="cat-btn" aria-label={T.prev} title={T.prev} onClick={props.onClose}>
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <span className="cat-title">
            <b>{T.fineTune}</b>
            <small>{props.sub}</small>
          </span>
        </div>
        <div className="cat-body pt">
          {props.onDir && (
            <div className="pt-row">
              <span className="pt-label">{T.direction}</span>
              <Seg label={T.direction} value={props.dir} onChange={props.onDir} options={dirOptions(p, props.pattern).map((d) => ({ value: d, label: dirLabel[d] }))} />
            </div>
          )}
          <div className="pt-row">
            <span className="pt-label">{T.start}</span>
            <Seg label={T.start} value={props.start} onChange={props.onStart} options={(['auto', 'center', 'corner'] as StartMode[]).map((s) => ({ value: s, label: (props.wall ? T.walls.starts : T.starts)[s] }))} />
            <p className="pt-hint">{(props.wall ? T.walls.startHint : T.startHint)[props.start]}</p>
          </div>
          {(!props.wall || wallKindOf(p) === 'tile') && (<>
          <div className="pt-row pt-inline">
            <span className="pt-label">
              {T.joint}
              <small>{T.jointHint(p.recommendedJointMm)}</small>
            </span>
            <Stepper label={T.joint} value={props.joint} min={1} max={10} step={1} format={(v) => `${v} ${T.mm}`} onChange={props.onJoint} />
          </div>
          <div className="pt-row">
            <span className="pt-label">
              {T.groutColor}
              <small>{grout?.name}</small>
            </span>
            <div className="pt-grouts" role="group" aria-label={T.groutColor}>
              {props.groutColors.map((g) => (
                <button key={g.id} type="button" aria-label={g.name} title={g.name} aria-pressed={g.id === props.groutId} onClick={() => props.onGrout(g.id)}>
                  <i style={{ background: g.hex }} />
                </button>
              ))}
            </div>
          </div>
          </>)}
        </div>
      </div>
    </div>
    </Overlay>
  );
}
