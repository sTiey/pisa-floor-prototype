import type { Project } from './model';

const KEY = 'pisa-floor:v1';

export function loadProject(s: Pick<Storage, 'getItem'>): Project | null {
  try {
    const raw = s.getItem(KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Project;
    return p && Array.isArray(p.rooms) && p.rooms.length ? p : null;
  } catch {
    return null;
  }
}

export function saveProject(s: Pick<Storage, 'setItem'>, p: Project): void {
  s.setItem(KEY, JSON.stringify(p));
}
