import type { DoorSpec } from '../render/annotations';
import { edgeGeom } from '../plan/poly';
import type { Opening, Plan } from '../plan/types';

/**
 * How a door, open gap or window is drawn: hinged at the start of its gap (or, turned round, at the far end)
 * and swinging into room A (a window: its sill along the wall).
 */
export function doorSpecOf(plan: Plan, o: Opening, y: number, active: boolean): DoorSpec | null {
  const A = plan.rooms.find((r) => r.id === o.roomA);
  if (!A) return null;
  const e = edgeGeom(A.poly, o.edgeA);
  const s = o.hingeEnd ? o.offsetMm + o.widthMm : o.offsetMm;
  return {
    key: o.id,
    hinge: { x: e.a.x + e.t.x * s, y: e.a.y + e.t.y * s },
    along: o.hingeEnd ? { x: -e.t.x || 0, y: -e.t.y || 0 } : e.t,
    into: { x: -e.normal.x, y: -e.normal.y },
    widthMm: o.widthMm,
    kind: o.kind,
    active,
    y,
  };
}
