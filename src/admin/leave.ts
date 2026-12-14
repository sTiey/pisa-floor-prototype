/*
 * A page with changes not saved holds the back office in place (code review I9): leaving it through the menu, the
 * address or the person/shop switch asks first, and "cancel" really stays. The page sets the guard while it is
 * dirty; the back office's router asks `mayLeave` before it moves.
 */

let message: string | null = null;

export function setLeaveGuard(m: string | null): void {
  message = m;
}

export function mayLeave(ask: (m: string) => boolean = (m) => window.confirm(m)): boolean {
  return message === null || ask(message);
}
