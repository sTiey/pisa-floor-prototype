import * as THREE from 'three';
import { FillRule, intersect } from 'clipper2-ts';
import { nestHoles, rotate, signedArea } from '../engine/geometry';
import { fromClip, toClip } from '../engine/region';
import type { Piece, Polygon, Pt, TileSize } from '../engine/types';
import type { WallFace } from '../plan/walls';

/*
 * Where a wall's tiles stand: laid flat (plan/walls.ts: x from the wall's left end as seen from the room, y up,
 * mm), drawn in metres, turned up onto the wall with their faces into the room.
 */

/** The wall's own plane (x, y, out of the wall, in metres) to the world (plan y is the world's -z). */
export function faceMatrix(f: WallFace): THREE.Matrix4 {
  return new THREE.Matrix4()
    .makeBasis(new THREE.Vector3(-f.t.x, 0, f.t.y), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-f.normal.x, 0, f.normal.y))
    .setPosition(f.b.x / 1000, 0, -f.b.y / 1000);
}

/** A solid piece of wall as the scene builds it: its foot on the room's edge (mm) and its thickness (m). */
export interface WallPiece {
  a: Pt;
  b: Pt;
  T: number;
}

/** A stretch of a wall standing on one solid piece: which, and from where to where along the wall (mm from its left end). */
export interface Stretch {
  wall: number;
  x0: number;
  x1: number;
}

/**
 * The solid pieces behind a wall, each with the stretch of it the wall takes. The wall between two rooms is
 * built by one of them, its foot on that room's side: the other's side is its thickness away.
 */
export function piecesOf(f: WallFace, walls: WallPiece[]): Stretch[] {
  const out: Stretch[] = [];
  walls.forEach((w, wall) => {
    const off = (p: Pt) => (p.x - f.a.x) * f.normal.x + (p.y - f.a.y) * f.normal.y;
    const [oa, ob] = [off(w.a), off(w.b)];
    if (Math.abs(oa - ob) > 1 || (Math.abs(oa) > 1 && Math.abs(oa - w.T * 1000) > 1)) return;
    const x = (p: Pt) => (f.b.x - p.x) * f.t.x + (f.b.y - p.y) * f.t.y;
    const x0 = Math.max(0, Math.min(x(w.a), x(w.b))), x1 = Math.min(f.len, Math.max(x(w.a), x(w.b)));
    if (x1 - x0 > 1) out.push({ wall, x0, x1 });
  });
  return out.sort((p, q) => p.x0 - q.x0);
}

/** Cuts a wall's tiles off at a piece's top (the first plane: set its constant to the height, m) and, where another piece carries on, at its ends. */
export function cutPlanes(f: WallFace, s: Stretch): THREE.Plane[] {
  const at = (x: number) => new THREE.Vector3((f.b.x - f.t.x * x) / 1000, 0, -(f.b.y - f.t.y * x) / 1000);
  const along = new THREE.Vector3(-f.t.x, 0, f.t.y);
  return [
    new THREE.Plane(new THREE.Vector3(0, -1, 0), 0),
    ...(s.x0 > 1 ? [new THREE.Plane().setFromNormalAndCoplanarPoint(along, at(s.x0))] : []),
    ...(s.x1 < f.len - 1 ? [new THREE.Plane().setFromNormalAndCoplanarPoint(along.clone().negate(), at(s.x1))] : []),
  ];
}

/**
 * A ribbed board's ribs (catalog Relief): `count` of them across its width, half a gap at each edge so the gaps
 * run on evenly from board to board. Each is what is left of it once the board is cut round a door or at the
 * ceiling: an outline with its holes, in the wall's plane (mm).
 */
export function ribsOf(piece: Piece, tile: TileSize, count: number, gapMm: number): { outer: Polygon; holes: Polygon[]; rib: number }[] {
  const pitch = tile.widthMm / count, L = tile.lengthMm / 2;
  const ccw = (p: Polygon) => (signedArea(p) < 0 ? [...p].reverse() : p);
  const board = [piece.poly, ...(piece.extra ?? [])].map((p) => toClip(ccw(p))).concat((piece.holes ?? []).map((h) => toClip([...ccw(h)].reverse())));
  return Array.from({ length: count }, (_, rib) => {
    const v0 = -tile.widthMm / 2 + rib * pitch + gapMm / 2, v1 = v0 + pitch - gapMm;
    const strip = [[-L, v0], [L, v0], [L, v1], [-L, v1]].map(([x, y]) => {
      const q = rotate({ x, y }, piece.rotDeg);
      return { x: q.x + piece.cx, y: q.y + piece.cy };
    });
    const res = intersect([toClip(ccw(strip))], board, FillRule.NonZero).map(fromClip);
    return nestHoles(res.filter((p) => signedArea(p) > 0), res.filter((p) => signedArea(p) < 0)).map((x) => ({ ...x, rib }));
  }).flat();
}
