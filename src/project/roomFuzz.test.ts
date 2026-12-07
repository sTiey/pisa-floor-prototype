/*
 * Random rooms, checked end to end against rules that must hold for every room a person can build:
 * the outline never crosses itself, the floor three.js draws has exactly the room's area (no missing
 * triangles), enclosed gaps are never floor, and the tiles fill the floor - no tile outside it, in a
 * gap or under a column, and every tile drawn whole. Made after Tai found a U room whose added part
 * closed the notch: the gap was counted as floor and the floor drew with holes (2026-12-07).
 *
 * FUZZ=3000 npx vitest run src/project/roomFuzz.test.ts  runs a longer search.
 */
import { difference, EndType, FillRule, inflatePaths, JoinType, union } from 'clipper2-ts';
import { describe, expect, it } from 'vitest';
import { products } from '../catalog/demo';
import { bbox, polygonArea, signedArea } from '../engine/geometry';
import { allowedPatterns, layoutRoom } from '../engine/layout';
import { DOOR_TONGUE_MM, fromClip, templateParts, toClip, type Template } from '../engine/region';
import type { Door, FloorRegion, Obstacle, ObstacleKind, PatternId, Piece, Polygon, StartMode } from '../engine/types';
import { drawnArea, pieceShapes, regionShapes } from '../render/shapes';
import { addTargets, newPartOnWall } from '../ui/roomDims';
import { enterDetail, partOf, roomOutline, roomRegion, type AddedPart, type Room } from './model';

const N = Number((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.FUZZ ?? 400);
const N_LAYOUT = Math.max(40, Math.round(N / 8));

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const KINDS: ObstacleKind[] = ['column', 'column-round', 'cabinet', 'stair', 'bathtub'];

/** A room as a person could build it on the screen: template, added parts, things, doors. */
function randomRoom(seed: number): Room {
  const r = rng(seed);
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  const step = (lo: number, hi: number, s = 100) => lo + Math.round((r() * (hi - lo)) / s) * s;
  const template = pick<Template>(['rect', 'L', 'U', 'T']);
  const dims = { w: step(600, 9000), d: step(600, 9000), a: step(300, 6000), b: step(300, 6000) };
  const extra: AddedPart[] = [];
  for (let k = Math.floor(r() * 4); k > 0; k--) {
    const u = roomOutline({ shape: { mode: 'parts', template, dims, extra } } as Room);
    if ('error' in u) break;
    const targets = addTargets(u);
    if (!targets.length) break;
    const t = pick(targets);
    const p = newPartOnWall(t.a, t.b);
    // sizes and offsets the number pad allows, often lined up exactly with walls and corners
    const len = r() < 0.3 ? p.wallLen : step(300, 6000);
    const offset = r() < 0.3 ? 0 : r() < 0.2 ? Math.max(0, p.wallLen - len) : step(0, p.wallLen + 1500);
    extra.push({ ...p, len, depth: step(300, 4000), offset });
  }
  const shape = { mode: 'parts' as const, template, dims, extra };
  const outline = roomOutline({ shape } as Room);
  const box = 'error' in outline ? { minX: 0, minY: 0, maxX: dims.w, maxY: dims.d } : bbox(outline);
  const obstacles: Obstacle[] = [];
  for (let k = Math.floor(r() * 4); k > 0; k--) {
    const kind = pick(KINDS);
    const w = step(100, 2500, 50), d = kind === 'column-round' ? w : step(100, 2500, 50);
    // sometimes flush with the box walls, like a column dragged to a wall
    const x = r() < 0.3 ? pick([box.minX, box.maxX - w]) : step(box.minX, Math.max(box.minX, box.maxX - w), 10);
    const y = r() < 0.3 ? pick([box.minY, box.maxY - d]) : step(box.minY, Math.max(box.minY, box.maxY - d), 10);
    obstacles.push({ id: `o${k}`, kind, x, y, w, d, tiledUnder: r() < 0.2 });
  }
  const doors: Door[] = [];
  if (!('error' in outline))
    for (let k = Math.floor(r() * 3); k > 0; k--)
      doors.push({ id: `d${k}`, edge: Math.floor(r() * outline.length), offsetMm: step(0, 4000, 10), widthMm: step(400, 2000, 10), otherFloor: r() < 0.3 });
  return {
    id: 'r',
    name: 'r',
    shape,
    obstacles,
    doors,
    site: { floor: 'flat', wet: false },
    finish: { productId: '', pattern: 'straight', dir: 'along', start: 'auto', jointMm: 2, groutId: '', sparePercent: 5 },
  };
}

/** Segments that cross or touch away from their shared corner: the outline is not one clean loop. */
function selfTouches(p: Polygon): boolean {
  const n = p.length;
  const orient = (a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
  const onSeg = (a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }) =>
    Math.min(a.x, b.x) - 1e-6 <= c.x && c.x <= Math.max(a.x, b.x) + 1e-6 && Math.min(a.y, b.y) - 1e-6 <= c.y && c.y <= Math.max(a.y, b.y) + 1e-6;
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      const a = p[i], b = p[(i + 1) % n], c = p[j], d = p[(j + 1) % n];
      const o1 = orient(a, b, c), o2 = orient(a, b, d), o3 = orient(c, d, a), o4 = orient(c, d, b);
      if (o1 !== o2 && o3 !== o4) return true;
      if ((o1 === 0 && onSeg(a, b, c)) || (o2 === 0 && onSeg(a, b, d)) || (o3 === 0 && onSeg(c, d, a)) || (o4 === 0 && onSeg(c, d, b))) return true;
    }
  return false;
}

const rectPath = (x: number, y: number, w: number, d: number): Polygon => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + d },
  { x, y: y + d },
];
const area = (paths: { x: number; y: number }[][]) => paths.map(fromClip).reduce((s, p) => s + signedArea(p), 0);

/** The floor worked out again from the raw parts with clipper: parts + door tongues, minus untiled things. */
function expectedFloorArea(room: Room, outline: Polygon): number {
  if (room.shape.mode !== 'parts') throw new Error('parts only');
  const parts = [...templateParts(room.shape.template, room.shape.dims), ...room.shape.extra.map(partOf)].filter((p) => p.w > 0 && p.d > 0);
  const n = outline.length;
  const tongues = room.doors.flatMap((dr) => {
    const e = ((dr.edge % n) + n) % n;
    const a = outline[e], b = outline[(e + 1) % n];
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    const w = Math.min(Math.max(dr.widthMm, 0), L), off = Math.min(Math.max(dr.offsetMm, 0), L - w);
    if (!(w > 0)) return [];
    const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
    const s = { x: a.x + ux * off, y: a.y + uy * off }, t = { x: a.x + ux * (off + w), y: a.y + uy * (off + w) };
    const nx = uy * DOOR_TONGUE_MM, ny = -ux * DOOR_TONGUE_MM;
    return [[s, t, { x: t.x + nx, y: t.y + ny }, { x: s.x + nx, y: s.y + ny }]];
  });
  const base = union([...parts.map((p) => rectPath(p.x, p.y, p.w, p.d)), ...tongues].map(toClip), [], FillRule.NonZero);
  const cuts = room.obstacles
    .filter((o) => !o.tiledUnder && o.w > 0 && o.d > 0)
    .map((o) =>
      o.kind === 'column-round'
        ? Array.from({ length: 48 }, (_, i) => ({ x: o.x + o.w / 2 + (o.w / 2) * Math.cos((i / 48) * Math.PI * 2), y: o.y + o.w / 2 + (o.w / 2) * Math.sin((i / 48) * Math.PI * 2) }))
        : rectPath(o.x, o.y, o.w, o.d),
    )
    .map(toClip);
  return area(cuts.length ? difference(base, cuts, FillRule.NonZero) : base);
}

const regionPaths = (f: FloorRegion) => [f.outer, ...f.holes.map((h) => [...h].reverse()), ...f.islands].map(toClip);
const pieceArea = (p: Piece) => polygonArea(p.poly) - (p.holes ?? []).reduce((s, h) => s + polygonArea(h), 0) + (p.extra ?? []).reduce((s, e) => s + polygonArea(e), 0);
const ccwOf = (q: Polygon) => (signedArea(q) < 0 ? [...q].reverse() : q);
const piecePaths = (p: Piece) => [ccwOf(p.poly), ...(p.holes ?? []).map((h) => [...ccwOf(h)].reverse()), ...(p.extra ?? []).map(ccwOf)].map(toClip);

/** A random room taken into detail mode, then a few walls and corners changed on the number pad. */
function randomMeasuredRoom(seed: number): Room | null {
  const room = enterDetail(randomRoom(seed));
  if (room.shape.mode !== 'walls') return null;
  const r = rng(seed ^ 0x5bd1e995);
  const walls = room.shape.walls.map((w) => ({ ...w }));
  for (let k = 1 + Math.floor(r() * 3); k > 0; k--) {
    const i = Math.floor(r() * walls.length);
    if (r() < 0.5) walls[i].lengthMm = Math.max(300, walls[i].lengthMm + Math.round((r() - 0.5) * 3000));
    else walls[i].turnDeg = Math.max(-90, Math.min(150, walls[i].turnDeg + Math.round((r() - 0.5) * 60)));
  }
  return { ...room, shape: { ...room.shape, walls } };
}

describe(`measured rooms (${Math.round(N / 2)} with walls and corners changed)`, () => {
  it('floor drawn = floor counted, tiles drawn whole and only on the floor', () => {
    const bad: string[] = [];
    for (let seed = 1; seed <= Math.round(N / 2); seed++) {
      const room = randomMeasuredRoom(seed);
      if (!room) continue;
      const res = roomRegion(room);
      if (!('region' in res)) continue;
      const f = res.region;
      const drawn = drawnArea(regionShapes(f));
      if (Math.abs(drawn - f.areaMm2) > Math.max(2000, f.areaMm2 * 1e-5)) bad.push(`seed ${seed}: drawn ${(drawn / 1e6).toFixed(3)} vs counted ${(f.areaMm2 / 1e6).toFixed(3)} m2`);
      if (seed % 8 || f.areaMm2 < 1e5) continue;
      const layout = layoutRoom(f, { tile: { lengthMm: 600, widthMm: 600 }, jointMm: 2, pattern: 'straight', angleDeg: 45, start: 'auto', seed: 11 });
      for (const p of layout.pieces)
        if (Math.abs(drawnArea(pieceShapes(p)) - pieceArea(p)) > Math.max(5, pieceArea(p) * 1e-4)) {
          bad.push(`seed ${seed}: a tile draws wrong`);
          break;
        }
      const tiled = union(layout.pieces.flatMap(piecePaths), [], FillRule.NonZero);
      const outside = area(difference(tiled, regionPaths(f), FillRule.NonZero));
      if (outside > 2000) bad.push(`seed ${seed}: ${(outside / 1e6).toFixed(4)} m2 of tile off the floor`);
      const bare = area(difference(regionPaths(f), inflatePaths(tiled, 300, JoinType.Miter, EndType.Polygon, 4), FillRule.NonZero));
      if (bare > 2000) bad.push(`seed ${seed}: ${(bare / 1e6).toFixed(4)} m2 of floor without tile`);
    }
    expect(bad.slice(0, 12)).toEqual([]);
  }, 120_000);
});

describe(`random rooms (${N} shapes, ${N_LAYOUT} laid with tiles)`, () => {
  it('outline is one clean loop, floor drawn = floor counted = floor worked out from the parts', () => {
    const bad: string[] = [];
    for (let seed = 1; seed <= N; seed++) {
      const room = randomRoom(seed);
      const outline = roomOutline(room);
      if ('error' in outline) continue;
      if (selfTouches(outline)) bad.push(`seed ${seed}: outline touches itself`);
      const res = roomRegion(room);
      if (!('region' in res)) continue;
      const f = res.region;
      const counted = f.areaMm2;
      const drawn = drawnArea(regionShapes(f));
      const expected = expectedFloorArea(room, outline);
      const tol = Math.max(2000, counted * 1e-5);
      if (Math.abs(drawn - counted) > tol) bad.push(`seed ${seed}: drawn ${(drawn / 1e6).toFixed(3)} m2 vs counted ${(counted / 1e6).toFixed(3)} m2`);
      if (Math.abs(expected - counted) > tol) bad.push(`seed ${seed}: counted ${(counted / 1e6).toFixed(3)} m2 vs parts ${(expected / 1e6).toFixed(3)} m2`);
    }
    expect(bad.slice(0, 12)).toEqual([]);
  });

  it('tiles: each drawn whole, none off the floor, together they cover it', () => {
    const bad: string[] = [];
    const tiles = [...new Map(products.map((p) => [`${p.tile.lengthMm}x${p.tile.widthMm}`, p.tile])).values()];
    for (let seed = 1; seed <= N_LAYOUT; seed++) {
      const room = randomRoom(seed * 7919);
      const res = roomRegion(room);
      if (!('region' in res) || res.region.areaMm2 < 1e5) continue;
      const f = res.region;
      const r = rng(seed);
      const tile = tiles[Math.floor(r() * tiles.length)];
      const patterns = allowedPatterns(tile);
      const pattern: PatternId = patterns[Math.floor(r() * patterns.length)];
      const start: StartMode = (['auto', 'center', 'corner'] as StartMode[])[Math.floor(r() * 3)];
      const layout = layoutRoom(f, { tile, jointMm: 2, pattern, angleDeg: [0, 45, 90][Math.floor(r() * 3)], start, seed: 11 });
      for (const p of layout.pieces) {
        const a = pieceArea(p);
        const drawn = drawnArea(pieceShapes(p));
        if (Math.abs(drawn - a) > Math.max(5, a * 1e-4)) {
          bad.push(`seed ${seed}: a tile draws ${(drawn / 1e6).toFixed(4)} m2 of ${(a / 1e6).toFixed(4)} m2`);
          break;
        }
      }
      const tiled = union(layout.pieces.flatMap(piecePaths), [], FillRule.NonZero);
      const outside = area(difference(tiled, regionPaths(f), FillRule.NonZero));
      if (outside > 2000) bad.push(`seed ${seed}: ${(outside / 1e6).toFixed(4)} m2 of tile off the floor`);
      // what the tiles leave bare must be joints only: widen every tile by 3 mm (covers joints up to
      // 6 mm: the 2 mm joint, or 4 mm where a basketweave block meets the next) and nothing may be left
      const widened = inflatePaths(tiled, 3 * 100, JoinType.Miter, EndType.Polygon, 4);
      const bare = area(difference(regionPaths(f), widened, FillRule.NonZero));
      if (bare > 2000) bad.push(`seed ${seed}: ${(bare / 1e6).toFixed(4)} m2 of floor without tile (${pattern} ${tile.lengthMm}x${tile.widthMm} ${start})`);
    }
    expect(bad.slice(0, 12)).toEqual([]);
  }, 120_000);
});
