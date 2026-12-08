import type { Door, Obstacle, Pt, Polygon } from '../engine/types';
import type { AddedPart } from '../project/model';
import { T } from '../text';

/** A size shown on the plan and typed on the number pad. */
export interface DimDef {
  key: string;
  /** What the size is, for the number pad title and screen readers. */
  label: string;
  /** Line being measured, plan mm, in the room's counter-clockwise direction. */
  a: Pt;
  b: Pt;
  valueMm: number;
  /** Label on the room side (left of a->b) rather than outside. */
  inside?: boolean;
  /** Distance from the measured line to the dimension line. */
  offsetMm?: number;
}

/** Labels for a room entered as a template with added parts. Keys: w d a b, e<i>len e<i>depth e<i>offset. */
export function addTargets(outer: Polygon): { edge: number; a: Pt; b: Pt }[] {
  return outer
    .map((a, i) => ({ edge: i, a, b: outer[(i + 1) % outer.length] }))
    .filter(({ a, b }) => (Math.abs(a.x - b.x) < 0.5 || Math.abs(a.y - b.y) < 0.5) && Math.hypot(b.x - a.x, b.y - a.y) >= 600);
}

/** A 1 x 1 m part (or shorter on a short wall) centred on wall a->b, sticking out of the room. */
export function newPartOnWall(a: Pt, b: Pt): AddedPart {
  const along = Math.abs(a.y - b.y) < 0.5 ? 'x' : 'y';
  const ux = Math.sign(b.x - a.x), uy = Math.sign(b.y - a.y);
  const out = (along === 'x' ? -ux : uy) as 1 | -1; // outward = right of a->b for a counter-clockwise room
  const wallMin = along === 'x' ? Math.min(a.x, b.x) : Math.min(a.y, b.y);
  const wallLen = along === 'x' ? Math.abs(b.x - a.x) : Math.abs(b.y - a.y);
  const len = Math.min(1000, wallLen);
  return { along, wallAt: along === 'x' ? a.y : a.x, out, wallMin, wallLen, offset: Math.round((wallLen - len) / 2), len, depth: 1000 };
}

type Box = { minX: number; maxX: number; minY: number; maxY: number };

/** A selected obstacle: its size (outside its front and left sides) and its distance from the left and front walls. Keys ow od ox oy. */
export function obstacleDims(o: Obstacle, box: Box): DimDef[] {
  const cx = o.x + o.w / 2, cy = o.y + o.d / 2;
  const out: DimDef[] = [
    { key: 'ow', label: o.kind === 'column-round' ? T.diameter : T.width, a: { x: o.x + o.w, y: o.y }, b: { x: o.x, y: o.y }, valueMm: o.w, inside: true, offsetMm: 250 },
  ];
  if (o.kind !== 'column-round') out.push({ key: 'od', label: T.depth, a: { x: o.x, y: o.y }, b: { x: o.x, y: o.y + o.d }, valueMm: o.d, inside: true, offsetMm: 250 });
  out.push(
    { key: 'ox', label: T.fromLeft, a: { x: box.minX, y: cy }, b: { x: o.x, y: cy }, valueMm: o.x - box.minX, inside: true, offsetMm: 0 },
    { key: 'oy', label: T.fromFront, a: { x: cx, y: box.minY }, b: { x: cx, y: o.y }, valueMm: o.y - box.minY, inside: true, offsetMm: 0 },
  );
  return out;
}

/** Point `t` mm along wall `edge` of the outline, and the wall's length. */
export function alongWall(outline: Polygon, edge: number, t: number): { p: Pt; len: number; dir: Pt } {
  const n = outline.length;
  const a = outline[((edge % n) + n) % n], b = outline[(((edge + 1) % n) + n) % n];
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const dir = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
  return { p: { x: a.x + dir.x * t, y: a.y + dir.y * t }, len, dir };
}

/** A selected door: its width on the wall, and how far it starts from the wall's corner. Keys dw doff. */
export function doorDims(door: Door, outline: Polygon): DimDef[] {
  const at = (t: number) => alongWall(outline, door.edge, t).p;
  return [
    { key: 'dw', label: T.width, a: at(door.offsetMm), b: at(door.offsetMm + door.widthMm), valueMm: door.widthMm, inside: true },
    { key: 'doff', label: T.fromWallStart, a: at(0), b: at(door.offsetMm), valueMm: door.offsetMm, inside: true, offsetMm: 700 },
  ];
}
