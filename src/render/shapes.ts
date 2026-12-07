import * as THREE from 'three';
import { nestHoles } from '../engine/geometry';
import type { FloorRegion, Piece, Polygon, Pt } from '../engine/types';

/*
 * Plan polygons (mm) -> three.js shapes (m) for the floor, its slab and every tile. Kept apart from
 * the scene so tests can triangulate exactly what the screen draws (src/project/roomFuzz.test.ts).
 */

export function cleanPolygon(p: Polygon): Polygon {
  const out: Pt[] = [];
  for (const q of p) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(q.x - last.x, q.y - last.y) > 0.01) out.push(q);
  }
  if (out.length > 1 && Math.hypot(out[0].x - out[out.length - 1].x, out[0].y - out[out.length - 1].y) <= 0.01) out.pop();
  return out;
}

const toShape = (p: Polygon, holes: Polygon[] = []) => {
  const s = new THREE.Shape(p.map((q) => new THREE.Vector2(q.x / 1000, q.y / 1000)));
  for (const h of holes) s.holes.push(new THREE.Path(cleanPolygon(h).map((q) => new THREE.Vector2(q.x / 1000, q.y / 1000))));
  return s;
};

/** Outlines and holes as shapes, each hole with the outline around it; nothing too small to draw. */
const shapesOf = (outers: Polygon[], holes: Polygon[]) =>
  nestHoles(outers.map(cleanPolygon), holes.map(cleanPolygon)).map((part) => toShape(part.outer, part.holes));

/** The floor as shapes: outline with cut-outs, plus any islands. Empty when things cover the whole floor. */
export const regionShapes = (f: FloorRegion) => shapesOf([f.outer, ...f.islands], f.holes);

/** A piece of tile as shapes: its main part and split-off bits, with their holes. */
export const pieceShapes = (p: Piece) => shapesOf([p.poly, ...(p.extra ?? [])], p.holes ?? []);

/** Area (mm2) of what three.js actually draws for these shapes: the sum of its triangles. */
export function drawnArea(shapes: THREE.Shape[]): number {
  const g = new THREE.ShapeGeometry(shapes, 12);
  const pos = g.getAttribute('position');
  const idx = g.getIndex();
  let sum = 0;
  const n = idx ? idx.count : pos.count;
  for (let i = 0; i < n; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => (idx ? idx.getX(i + k) : i + k));
    sum += Math.abs((pos.getX(b) - pos.getX(a)) * (pos.getY(c) - pos.getY(a)) - (pos.getX(c) - pos.getX(a)) * (pos.getY(b) - pos.getY(a))) / 2;
  }
  g.dispose();
  return sum * 1e6;
}
