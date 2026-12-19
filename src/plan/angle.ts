import type { PatternId } from '../engine/types';
import type { Dir } from '../project/model';

/** Room-relative direction -> pattern angle. Herringbone's spine runs at 45 deg to its planks. */
export function angleFor(pattern: PatternId, dir: Dir, roomWider: boolean): number {
  if (pattern === 'herringbone') {
    if (dir === 'diagonal') return 0;
    const spineAlongX = (dir === 'along') === roomWider;
    return spineAlongX ? -45 : 45;
  }
  if (dir === 'diagonal') return 45;
  const alongX = (dir === 'along') === roomWider;
  return alongX ? 0 : 90;
}
