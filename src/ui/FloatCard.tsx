import { ChevronDown, ChevronUp, type LucideIcon } from 'lucide-react';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import type { FloorScene } from '../render/scene';
import { T } from '../text';
import { placeCard, type Anchor, type Side } from './cardPlace';

export interface CardTool {
  key: string;
  label: string;
  icon: LucideIcon;
  danger?: boolean;
  /** A switch: shown pressed when true. */
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

/**
 * A small card of tools floating by what was picked in the 3D view, its tail pointing at it (with `pin`,
 * at a dot drawn there: a room has no arrow or line of its own to point at). Steady, not chasing: while the view is held and turned the card is out of the
 * way; let go, it is back at once, riding along, on the side it had while that still fits
 * (`placeCard` decides where).
 */
export function FloatCard(props: {
  scene: FloorScene;
  anchor: () => Anchor | null;
  /** Draw a dot where the tail points. */
  pin?: boolean;
  caption: string;
  title: string;
  /** With `body`, unused. */
  tools?: CardTool[];
  insets: { top: number; bottom: number };
  /** A card of its own in place of the head and its row of tools (the tile step's room). */
  body?: ReactNode;
  /**
   * The head is a button that renames what was picked: a room's name, bold with ⌄ (a list to pick from,
   * not text to type), over its area (Tai 2026-12-09: the pencil by the numbers read as editing them).
   * Tapped, the card turns to the names in place of its tools (`renaming`, `row`), and back.
   */
  onRename?: () => void;
  /** The card shows its names, not its tools: the head's ⌄ turns ⌃. */
  renaming?: boolean;
  /** In place of the row of tools (the room's names while renaming). */
  row?: ReactNode;
  /** In place of the title under a renamed room's name (its kind's numbers, Tai 2026-12-09: no third row). */
  sub?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const { scene, insets } = props;
  // the anchor functions change every render; the effect reads the latest through a ref
  const get = useRef(props.anchor);
  get.current = props.anchor;

  useLayoutEffect(() => {
    let side: Side | null = null; // kept while the card is up, so it never jumps from place to place
    let pressed = false; // a finger or mouse button down on the view: it is being turned
    const place = () => {
      const el = ref.current;
      if (!el) return;
      const at = pressed ? null : get.current();
      const parent = el.offsetParent as HTMLElement | null;
      const spot = placeCard({
        at,
        card: { w: el.offsetWidth, h: el.offsetHeight },
        view: { W: parent?.clientWidth ?? window.innerWidth, H: parent?.clientHeight ?? window.innerHeight, top: insets.top, bottom: insets.bottom },
        keep: side,
      });
      const pin = pinRef.current;
      if (pin) {
        pin.classList.toggle('away', !spot);
        if (spot && at) pin.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px)`;
      }
      if (!spot) {
        el.classList.add('away');
        if (!pressed) side = null;
        return;
      }
      side = spot.side;
      el.style.transform = `translate(${Math.round(spot.x)}px, ${Math.round(spot.y)}px)`;
      el.dataset.side = spot.side;
      el.style.setProperty('--tail', `${Math.round(spot.tail)}px`);
      if (el.classList.contains('away')) {
        // coming (back) into view: it grows out of its tail
        el.classList.remove('away');
        const card = el.firstElementChild as HTMLElement | null;
        card?.classList.remove('pop');
        void card?.offsetWidth;
        card?.classList.add('pop');
      }
    };
    // out of the way only while the view is held and turned; back the moment it is let go
    const view = (ref.current?.offsetParent as HTMLElement | null) ?? document.body;
    const down = (e: PointerEvent) => {
      if ((e.target as Element).closest('.float-card, button')) return;
      pressed = true;
    };
    const up = () => {
      if (!pressed) return;
      pressed = false;
      place();
    };
    view.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    place();
    const off = scene.onViewChange(place);
    // a card that grows or shrinks (a room's tools turned to its names) is placed again, its tail kept on the room
    const grown = new ResizeObserver(() => place());
    if (ref.current) grown.observe(ref.current);
    return () => {
      off();
      grown.disconnect();
      view.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [scene, insets]);

  return (
    <>
    {props.pin && <div ref={pinRef} className="float-pin away" aria-hidden="true" />}
    <div ref={ref} className="float-card away" role="toolbar" aria-label={`${props.caption} ${props.title}`}>
      {props.body ? (
        <div className="float-card-card float-card-body">{props.body}</div>
      ) : (
      <div className="float-card-card">
      {props.onRename && props.sub ? (
        <div className="float-card-head float-card-name">
          <button type="button" className="float-card-rename" aria-label={`${T.roomName} ${props.caption}`} aria-expanded={!!props.renaming} onClick={props.onRename}>
            <b>
              {props.caption}
              {props.renaming ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
            </b>
          </button>
          {props.sub}
        </div>
      ) : props.onRename ? (
        <button type="button" className="float-card-head float-card-name" aria-label={`${T.roomName} ${props.caption}`} aria-expanded={!!props.renaming} onClick={props.onRename}>
          <b>
            {props.caption}
            {props.renaming ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
          </b>
          <small className="num">{props.title}</small>
        </button>
      ) : (
        <div className="float-card-head">
          <small>{props.caption}</small>
          <b className="num">{props.title}</b>
        </div>
      )}
      {props.row ?? (
      <div className="float-card-row">
        {props.tools?.map((t) => (
          <button key={t.key} type="button" title={t.label} className={t.danger ? 'danger' : undefined} aria-pressed={t.pressed} disabled={t.disabled} onClick={t.onClick}>
            <span className="float-card-icon">
              <t.icon size={20} aria-hidden="true" />
            </span>
            {t.label}
          </button>
        ))}
      </div>
      )}
      </div>
      )}
    </div>
    </>
  );
}
