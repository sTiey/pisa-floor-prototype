import type { ReactNode } from 'react';
import { T } from '../text';

/** Panel that slides up over the lower part of the 3D view; "ย่อ" puts it away. */
export function Sheet(props: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="sheet" role="dialog" aria-label={props.title}>
      <div className="sheet-head">
        <b>{props.title}</b>
        <button type="button" className="chip" onClick={props.onClose}>
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {T.collapse}
        </button>
      </div>
      <div className="sheet-body">{props.children}</div>
    </div>
  );
}
