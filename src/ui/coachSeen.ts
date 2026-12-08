/** Whether this phone has seen the first-run guide (kept in the browser). */
const KEY = 'pisa-floor:coach-v1';

export function coachSeen(s: Pick<Storage, 'getItem'>): boolean {
  try {
    return s.getItem(KEY) === '1';
  } catch {
    return true; // no storage: showing it on every visit would be worse than never
  }
}

export function markCoachSeen(s: Pick<Storage, 'setItem'>): void {
  try {
    s.setItem(KEY, '1');
  } catch {
    // nothing to keep it in
  }
}
