import type { Project, Room } from './model';

const KEY = 'pisa-floor:v1';

const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);

/** Saved rooms from an older build can have another shape: check before the screens touch them. */
function validRoom(r: Room): boolean {
  const s = r?.shape as Room['shape'] | undefined;
  if (!s) return false;
  const shapeOk =
    (s.mode === 'parts' && ['rect', 'L', 'U', 'T'].includes(s.template) && num(s.dims?.w) && num(s.dims?.d) && Array.isArray(s.extra)) ||
    (s.mode === 'walls' && Array.isArray(s.walls) && s.walls.every((w) => num(w?.lengthMm) && num(w?.turnDeg)) && num(s.origin?.x) && num(s.startDeg)) ||
    (s.mode === 'area' && num(s.areaM2) && s.areaM2 > 0);
  return !!shapeOk && Array.isArray(r.obstacles) && Array.isArray(r.doors) && !!r.site && typeof r.finish?.productId === 'string';
}

export function loadProject(s: Pick<Storage, 'getItem'>): Project | null {
  try {
    const raw = s.getItem(KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Project;
    return p && Array.isArray(p.rooms) && p.rooms.length && p.rooms.every(validRoom) ? p : null;
  } catch {
    return null;
  }
}

export function saveProject(s: Pick<Storage, 'setItem'>, p: Project): void {
  s.setItem(KEY, JSON.stringify(p));
}
