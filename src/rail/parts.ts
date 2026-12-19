import type { RailKind, RailLook, RailPattern } from './design';
import PARTS from './parts.json';

/*
 * Which of Pisa's part files this build has (public/rail, scripts/rail-parts.mjs). A design whose pickets are not among
 * them is drawn with the plain round picket in their place, and says so; its posts' upgrades are drawn as the plain
 * post (spec 2026-12-19 stair-balcony §6: never an empty rail).
 */

const have = new Set<string>(PARTS as string[]);
export const hasPart = (code: string) => have.has(code);
/** The plain round picket of each bar thickness: it stands in for any that is missing. */
export const PLAIN = 'KN-003RD';

/** A picket's files: a stair's slanted runs take the one made for a slope ("(S)"). */
const drawable = (id: string, kind: RailKind) => hasPart(id) && (kind === 'balcony' || hasPart(`${id}(S)`));

export function patternsFor(look: RailLook, kind: RailKind): RailPattern[] {
  const out = look.patterns.filter((p) => p.id !== 'NONE').map((p): RailPattern => (drawable(p.id, kind) ? p : { id: PLAIN }));
  return out.length ? out : [{ id: PLAIN }];
}
/** Something of the design is drawn as a standard part instead. */
export const standsIn = (look: RailLook, kind: RailKind): boolean => look.upgradeMode !== 'NONE' || look.patterns.some((p) => p.id !== 'NONE' && !drawable(p.id, kind));
