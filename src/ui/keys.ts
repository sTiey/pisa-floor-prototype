/** The keyboard shortcuts on a computer. */
export type Shortcut = 'undo' | 'redo' | 'delete' | 'close';

export function shortcutOf(e: { key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }): Shortcut | null {
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === 'z') return e.shiftKey ? 'redo' : 'undo';
  if (mod) return null;
  if (e.key === 'Delete' || e.key === 'Backspace') return 'delete';
  if (e.key === 'Escape') return 'close';
  return null;
}

/** A key pressed while typing (a field, or the number pad) belongs to the typing, not to a shortcut. */
export function isTypingTarget(t: EventTarget | null): boolean {
  const el = t as (HTMLElement & { closest?: (s: string) => unknown }) | null;
  if (!el || typeof el.tagName !== 'string') return false;
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName) || el.isContentEditable) return true;
  return !!el.closest?.('.keypad');
}
