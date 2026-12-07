/** What the number pad shows. `fresh`: nothing typed yet, so the first key replaces the value. */
export interface KeypadState {
  text: string;
  fresh: boolean;
}

const MAX_CHARS = 6;

export const start = (shown: string): KeypadState => ({ text: shown, fresh: true });

/** One key: a digit, '.' (only when `decimal`) or '⌫'. */
export function press(s: KeypadState, key: string, decimal: boolean): KeypadState {
  const base = s.fresh ? '' : s.text;
  if (key === '⌫') return { text: base.slice(0, -1), fresh: false };
  if (key === '.') {
    if (!decimal || base.includes('.')) return s;
    return { text: (base || '0') + '.', fresh: false };
  }
  if (!/^\d$/.test(key) || base.length >= MAX_CHARS) return { text: base, fresh: false };
  return { text: base + key, fresh: false };
}

export function valueOf(s: KeypadState): number | null {
  if (!s.text || s.text === '.') return null;
  const v = Number(s.text);
  return Number.isFinite(v) ? v : null;
}
