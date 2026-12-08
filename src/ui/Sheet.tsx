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
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <div className="sheet-head">
        <b>{props.title}</b>
      </div>
      <div className="sheet-body">{props.children}</div>
    </div>
  );
}
