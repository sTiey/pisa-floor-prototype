import { Check, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { T } from '../text';

export interface ToastMsg {
  n: number;
  text: string;
  bad?: boolean;
  /** A button in the toast: try a failed save again, or go where the result is. */
  act?: { label: string; run: () => void };
}

/**
 * A word at the foot of the screen that the page did something, then gone; with a button it stays longer and waits
 * while pointed at or focused; a failure stays until closed and says what was not done. Rendered in <body>: the page's rise-in animation would hold a fixed box inside it.
 */
export function Toast(props: { toast: ToastMsg | null; onClose: () => void }) {
  const t = props.toast;
  if (!t) return null;
  return createPortal(
    <div className={t.bad ? 'adm-toast bad' : t.act ? 'adm-toast act' : 'adm-toast'} key={t.n} role={t.bad ? 'alert' : 'status'} onAnimationEnd={(e) => e.animationName === 'adm-toast-out' && props.onClose()}>
      {!t.bad && <Check size={16} aria-hidden="true" />}
      <span>{t.text}</span>
      {t.act && (
        <button type="button" className="adm-toast-act" onClick={t.act.run}>
          {t.act.label}
        </button>
      )}
      {t.bad && (
        <button type="button" className="adm-toast-x" aria-label={T.close} onClick={props.onClose}>
          <X size={16} aria-hidden="true" />
        </button>
      )}
    </div>,
    document.body,
  );
}
