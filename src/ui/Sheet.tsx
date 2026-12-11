import { useRef, useState, type ReactNode } from 'react';
import { T } from '../text';

/**
 * The handle at the top of every sheet that comes up (Tai 2026-12-11: they all work the same, a bar to pull
 * up and down; no close buttons, the bar is there anyway). Pulled up: taller (where the sheet can be);
 * pulled down: shorter, and from its short height, away. A tap does what a pull would: taller and back, or
 * (a sheet that does not grow) away.
 */
export function SheetGrab(props: { tall?: boolean; onTall?: (tall: boolean) => void; onClose: () => void }) {
  const from = useRef<number | null>(null);
  const dragged = useRef(false);
  const down = () => (props.tall && props.onTall ? props.onTall(false) : props.onClose());
  return (
    <button
      type="button"
      className="sheet-grab"
      aria-label={props.onTall && !props.tall ? T.expand : T.collapse}
      aria-expanded={props.onTall ? !!props.tall : undefined}
      onPointerDown={(e) => {
        from.current = e.clientY;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerUp={(e) => {
        const dy = from.current === null ? 0 : e.clientY - from.current;
        from.current = null;
        dragged.current = Math.abs(dy) > 20;
        if (dy > 20) down();
        else if (dy < -20) props.onTall?.(true);
      }}
      onClick={() => {
        // a tap (or a key) does what a pull would; a pull has already done it
        if (!dragged.current) props.onTall ? props.onTall(!props.tall) : props.onClose();
        dragged.current = false;
      }}
    />
  );
}

/** A sheet with a title over the lower part of the 3D view: the handle, the title, what it holds. */
export function Sheet(props: { title: string; onClose: () => void; children: ReactNode }) {
  const [tall, setTall] = useState(false);
  return (
    <div className={`sheet shop${tall ? ' tall' : ''}`} role="dialog" aria-label={props.title}>
      <SheetGrab tall={tall} onTall={setTall} onClose={props.onClose} />
      <div className="sheet-head">
        <b>{props.title}</b>
      </div>
      <div className="sheet-body">{props.children}</div>
    </div>
  );
}
