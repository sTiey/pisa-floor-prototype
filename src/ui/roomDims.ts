import type { Door, Obstacle, Pt, Polygon } from '../engine/types';
import { partOf, type AddedPart, type Room } from '../project/model';
import { T } from '../text';
import type { DimDef } from './DimOverlay';

/** Labels for a room entered as a template with added parts. Keys: w d a b, e<i>len e<i>depth e<i>offset. */
export function partDims(room: Room): DimDef[] {
  if (room.shape.mode !== 'parts') return [];
  const { template: t, dims, extra } = room.shape;
  const { w, d, a, b } = dims;
  const out: DimDef[] = [];
  if (t === 'T') out.push({ key: 'w', label: T.dimLabel.w, a: { x: w, y: d }, b: { x: 0, y: d }, valueMm: w });
  else out.push({ key: 'w', label: T.dimLabel.w, a: { x: 0, y: 0 }, b: { x: w, y: 0 }, valueMm: w });
  out.push({ key: 'd', label: T.dimLabel.d, a: { x: 0, y: d }, b: { x: 0, y: 0 }, valueMm: d });
  if (t === 'L') {
    out.push({ key: 'a', label: T.dimLabel.a.L, a: { x: w, y: d - b }, b: { x: w - a, y: d - b }, valueMm: a, inside: true });
    out.push({ key: 'b', label: T.dimLabel.b.L, a: { x: w - a, y: d - b }, b: { x: w - a, y: d }, valueMm: b, inside: true });
  }
  if (t === 'U') {
    out.push({ key: 'a', label: T.dimLabel.a.U, a: { x: (w + a) / 2, y: d - b }, b: { x: (w - a) / 2, y: d - b }, valueMm: a, inside: true });
    out.push({ key: 'b', label: T.dimLabel.b.U, a: { x: (w + a) / 2, y: d }, b: { x: (w + a) / 2, y: d - b }, valueMm: b, inside: true });
  }
  if (t === 'T') {
    out.push({ key: 'a', label: T.dimLabel.a.T, a: { x: (w - a) / 2, y: 0 }, b: { x: (w + a) / 2, y: 0 }, valueMm: a });
    out.push({ key: 'b', label: T.dimLabel.b.T, a: { x: w, y: d - b }, b: { x: w, y: d }, valueMm: b });
  }
  extra.forEach((e, i) => out.push(...addedPartDims(e, i)));
  return out;
}

function addedPartDims(e: AddedPart, i: number): DimDef[] {
  const p = partOf(e);
  const x0 = p.x, x1 = p.x + p.w, y0 = p.y, y1 = p.y + p.d;
  const wallStart: Pt = e.along === 'x' ? { x: e.wallMin, y: e.wallAt } : { x: e.wallAt, y: e.wallMin };
  const partStart: Pt = e.along === 'x' ? { x: x0, y: e.wallAt } : { x: e.wallAt, y: y0 };
  let far: [Pt, Pt], side: [Pt, Pt];
  if (e.along === 'x') {
    far = e.out > 0 ? [{ x: x1, y: y1 }, { x: x0, y: y1 }] : [{ x: x0, y: y0 }, { x: x1, y: y0 }];
    side = [{ x: x1, y: y0 }, { x: x1, y: y1 }];
  } else {
    far = e.out > 0 ? [{ x: x1, y: y0 }, { x: x1, y: y1 }] : [{ x: x0, y: y1 }, { x: x0, y: y0 }];
    side = [{ x: x1, y: y1 }, { x: x0, y: y1 }];
  }
  return [
    { key: `e${i}len`, label: T.dimLabel.len, a: far[0], b: far[1], valueMm: e.len },
    { key: `e${i}depth`, label: T.dimLabel.depth, a: side[0], b: side[1], valueMm: e.depth },
    { key: `e${i}offset`, label: T.dimLabel.offset, a: wallStart, b: partStart, valueMm: e.offset, inside: true },
  ];
}

/** Detail mode: every wall's measured length on its edge. Keys wall<i>. */
export function wallDims(poly: Polygon, lengths: number[]): DimDef[] {
  return poly.map((a, i) => ({ key: `wall${i}`, label: T.wallN(i + 1), a, b: poly[(i + 1) % poly.length], valueMm: lengths[i] ?? 0 }));
}

/** "+" spots in the middle of each straight wall of the outline, for adding a part there. */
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
