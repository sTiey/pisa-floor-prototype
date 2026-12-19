import { stairOf } from '../engine/stair';
import type { Pt } from '../engine/types';
import { edgeCount, insideRing, roomEdge } from '../plan/poly';
import type { Plan, PlanRoom } from '../plan/types';
import { onWalls, STEP } from './steps';

/** On the 3D view, these take a touch themselves: it is not a tap on the view. */
export const NOT_THE_VIEW = 'button, .float-card, .more-menu, .coach-tip';

/** A tap this close to an edge of the picked room (mm, on the floor) picks the edge. */
export const EDGE_TAP_MM = 220;

/** What a tap on the 3D view lands on. */
export type TapTarget =
  | { kind: 'coach' }
  | { kind: 'handle'; key: string }
  | { kind: 'dim'; key: string }
  | { kind: 'opening'; key: string }
  | { kind: 'obstacle'; key: string }
  | { kind: 'stair'; key: string }
  | { kind: 'edge'; index: number; hole: number | null }
  | { kind: 'hole'; index: number }
  /** `<room>:<edge>` */
  | { kind: 'wall'; key: string }
  | { kind: 'room'; key: string }
  | { kind: 'none' };

/** What the scene can tell about a spot on the screen (FloorScene has them all). */
export interface Pickers {
  pickHandle(x: number, y: number): string | null;
  pickAnnotation(x: number, y: number): { kind: 'dim' | 'opening'; key: string } | null;
  pickObstacle(x: number, y: number): string | null;
  pickRoom(x: number, y: number): string | null;
  pickWall(x: number, y: number): { roomId: string; edge: number } | null;
  floorPoint(x: number, y: number): Pt | null;
}

export interface TapState {
  step: number;
  plan: Plan;
  /** The picked room: its edges answer a tap near them. */
  room: PlanRoom;
  /** The number pad is up: a tap on the view does nothing, but a grab arrow is still taken. */
  pad: boolean;
  /** The first-run guide is up: any touch closes it, and does nothing else. */
  coach: boolean;
}

const isStair = (plan: Plan, id: string) => plan.rooms.some((r) => r.obstacles.some((o) => o.id === id && stairOf(o)));

/** The picked room's edge nearest a floor point, and how far it is (mm). */
export function nearestEdge(room: PlanRoom, q: Pt): { edge: number; dist: number } {
  let best = { edge: 0, dist: Infinity };
  Array.from({ length: edgeCount(room) }, (_, i) => i).forEach((i) => {
    const e = roomEdge(room, i);
    const s = Math.max(0, Math.min(e.len, (q.x - e.a.x) * e.t.x + (q.y - e.a.y) * e.t.y));
    const dist = Math.hypot(e.a.x + e.t.x * s - q.x, e.a.y + e.t.y * s - q.y);
    if (dist < best.dist) best = { edge: i, dist };
  });
  return best;
}

/**
 * What a tap at (x, y) on the 3D view lands on: the one place this is decided, for the app's taps and for
 * the tap audit alike. In order, the first that answers: on the plan step a grab arrow (taken as the finger
 * goes down, so even with the number pad up), a length label or door, a column or cabinet, the picked
 * room's edge near its wall, a hole, a room; on the stair and
 * balcony step a picked balcony's arrow, a door or what stands in a room (a stair), then a room;
 * on the tile step a stair, then a room; on the wall steps the wall that stands there, then a room; on the
 * other steps a room.
 */
export function tapTarget(p: Pickers, s: TapState, x: number, y: number): TapTarget {
  if (s.step === STEP.plan) {
    if (s.coach) return { kind: 'coach' };
    const hk = p.pickHandle(x, y);
    if (hk) return { kind: 'handle', key: hk };
  }
  if (s.pad) return { kind: 'none' };
  // a balcony picked: its edges' arrows, as on the plan step
  if (s.step === STEP.extras) {
    const hk = p.pickHandle(x, y);
    if (hk) return { kind: 'handle', key: hk };
  }
  if (s.step === STEP.plan || s.step === STEP.extras) {
    // a door, a stair or a column: the extras step picks what was put on the plan, not edges or holes
    const mark = p.pickAnnotation(x, y);
    if (mark) return mark;
    const oid = p.pickObstacle(x, y);
    // a stair belongs to the stair and balcony step: on the plan step a tap on it is a tap on its room
    if (oid && (s.step === STEP.extras || !isStair(s.plan, oid))) return { kind: 'obstacle', key: oid };
  }
  if (s.step === STEP.plan) {
    const q = p.floorPoint(x, y);
    const near = q ? nearestEdge(s.room, q) : null;
    const inHole = q ? (s.room.holes ?? []).findIndex((h) => insideRing(q, h)) : -1;
    if (near && near.dist < EDGE_TAP_MM) return { kind: 'edge', index: near.edge, hole: inHole >= 0 ? inHole : null };
    if (inHole >= 0) return { kind: 'hole', index: inHole };
  }
  if (s.step === STEP.tile) {
    const oid = p.pickObstacle(x, y);
    if (oid && isStair(s.plan, oid)) return { kind: 'stair', key: oid };
  }
  if (onWalls(s.step)) {
    const w = p.pickWall(x, y);
    if (w) return { kind: 'wall', key: `${w.roomId}:${w.edge}` };
  }
  const rid = p.pickRoom(x, y);
  return rid ? { kind: 'room', key: rid } : { kind: 'none' };
}

/** The kinds `tapTarget` can give in a state (the tap audit lists only things that can answer a tap). */
export function tapKinds(s: Pick<TapState, 'step' | 'pad' | 'coach'>): TapTarget['kind'][] {
  if (s.step === STEP.plan && s.coach) return ['coach'];
  if (s.pad) return s.step === STEP.plan ? ['handle', 'none'] : ['none'];
  if (s.step === STEP.plan) return ['handle', 'dim', 'opening', 'obstacle', 'edge', 'hole', 'room', 'none'];
  if (s.step === STEP.extras) return ['handle', 'dim', 'opening', 'obstacle', 'room', 'none'];
  if (onWalls(s.step)) return ['wall', 'room', 'none'];
  return s.step === STEP.tile ? ['stair', 'room', 'none'] : ['room', 'none'];
}

/** A short name for a target: 'handle:e2', 'room:r1', 'edge:3', 'none'. */
export function targetId(t: TapTarget): string {
  switch (t.kind) {
    case 'coach':
    case 'none':
      return t.kind;
    case 'edge':
    case 'hole':
      return `${t.kind}:${t.index}`;
    default:
      return `${t.kind}:${t.key}`;
  }
}
