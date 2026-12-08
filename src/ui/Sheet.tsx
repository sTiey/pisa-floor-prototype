import { ChevronDown } from 'lucide-react';
import { useRef, type ReactNode } from 'react';
import { T } from '../text';

/**
 * Panel that slides up over the lower part of the 3D view. A chevron centred at its top puts it away:
 * a tap, or a swipe down on it (Tai 2026-12-08: an icon is enough, no word, in the middle at the top).
 */
export function Sheet(props: { title: string; onClose: () => void; children: ReactNode }) {
  const from = useRef<number | null>(null);
  return (
    <div className="sheet" role="dialog" aria-label={props.title}>
      <button
        type="button"
        className="sheet-fold"
        aria-label={T.collapse}
        title={T.collapse}
        onPointerDown={(e) => {
          from.current = e.clientY;
        }}
        onPointerUp={(e) => {
          // a swipe down that starts on the chevron closes it as a tap does
          if (from.current !== null && e.clientY - from.current > 24) props.onClose();
          from.current = null;
        }}
        onClick={props.onClose}
      >
        <ChevronDown size={22} aria-hidden="true" />
      </button>
      <div className="sheet-head">
        <b>{props.title}</b>
      </div>
      <div className="sheet-body">{props.children}</div>
    </div>
  );
}
