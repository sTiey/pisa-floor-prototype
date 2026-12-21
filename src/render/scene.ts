import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { LightProbeGenerator } from 'three/examples/jsm/lights/LightProbeGenerator.js';
import { insideRoom, roomLights } from './downlights';
import { interiorUniforms, setIndoors, UNSEEN } from './interiorLight';
import type { Product, Relief } from '../catalog/types';
import { SHEET_LINES_PX } from '../ui/steps';
import { SIDE_DOT_PX } from '../ui/gripLayout';
import { bbox, nestHoles, pointInPolygon, polygonArea, rotate, signedArea } from '../engine/geometry';
import type { Door, FloorRegion, Layout, Obstacle, Piece, Polygon, Pt } from '../engine/types';
import { adjacency, roomOpenings } from '../plan/adjacency';
import { difference, FillRule, union } from 'clipper2-ts';
import { fromClip, obstaclePath, toClip } from '../engine/region';
import { placeArrows } from './arrowPlace';
import { Annotations, BASE_Y, GROUND_Y, PlanWalls, type DimSpec, type DoorSpec, type Outline, type Spots } from './annotations';
import { edgeGeom, onFloor, ringsOf } from '../plan/poly';
import type { FloorGroup } from '../plan/floors';
import { roomStatus } from '../plan/progress';
import { CEILING_MM, ceilingOf, DOOR_H_MM, DOOR_WINDOW_MODELS, PISA_DOOR_H_MM, WINDOW_H_MM, WINDOW_INSET_MM, WINDOW_SASH_MM, WINDOW_SILL_MM, type Opening, type Plan } from '../plan/types';
import { wallFaces, type WallFace, type WallPart } from '../plan/walls';
import { photoShape, seamless } from '../catalog/kindForm';
import { isSkin, wallKindOf } from '../catalog/wallKinds';
import { cutPlanes, faceMatrix, piecesOf, ribsOf } from './wallTiles';
import { applyFit, fitView, type Insets } from './fit';
import { cleanPolygon, pieceShapes, regionShapes } from './shapes';
import { surfaceUV } from './surfaceUV';
import { requestFacePixels } from './faces';
import type { FacePixels } from './textures';
import { wallSpans } from './wallSpans';
import { FloorReflection } from './reflection';
import { Twist } from './twist';
import type { RestingAO } from './ambientOcclusion';
import { exposureFor, linearOf } from './exposure';
import { gradeStill, STILL_GRADE } from './stillGrade';
import type { EyeView } from './eyeShot';
import { contactShade, footShadow, gridFloor, shadowGround, skyBackdrop, studioBackdrop, wallFootShade, PLINTH_M } from './workshop';
import { clearHeight, floorOf, lookedAt, nextGoal, type Floor, type WallGoal } from './wallCut';
import { stairOf, stepTopAt, unionOutline, type StairPlan } from '../engine/stair';
import { balconyRails, isBalcony } from '../plan/balcony';
import { balconyFrame, type BalconyFrame } from '../plan/rails';
import { mergedLayout, stairStatus, type StairFloor } from '../plan/stairs';
import { pisaProductModel, pisaRail, railsLoaded, type RailRun } from './pisaRail';

/** Draw again once a rail's parts have loaded (set by the scene). */
let railLoaded = () => {};

/*
 * Plan (mm, y into the room) -> world (m): X = x, Z = -y, Y up.
 * Walls are single planes facing into the room, so the walls between the camera and the floor
 * are back-facing and drop out: the room is always open towards the viewer.
 */

/** The rooms' height (m): the plan's own (Plan.ceilingMm), set with each plan. */
let WALL_H = CEILING_MM / 1000;
const DOOR_H = DOOR_H_MM / 1000;
/**
 * Pisa's single door, frame and all (PISA_DOOR_MM wide, PISA_DOOR_H high), set in its doorway (Tai 2026-12-11, a
 * photo: not standing out from the wall as the window's grille does): the doorway its frame's size, the frame's
 * face (PISA_DOOR_FRONT_M ahead of its origin) flush with the wall's outer face, its handle outside.
 */
const PISA_DOOR_H = PISA_DOOR_H_MM / 1000;
const PISA_DOOR_FRONT_M = 0.024;
/**
 * Pisa's window as built (spe-product-blender's window, its own frame): the top of its lower inner bar, which the
 * hole's sill meets, and how far its wall plates stand behind the grille (they sit on the wall's outer face).
 */
const WIN_SILL_AT_M = 0.631;
const WIN_PLATE_M = 0.093;
/** Height a wall drops to when it stands between the camera and the room, and when walls are switched off. */
const WALL_CUT_H = 0.3;
const WALL_DOWN_H = 0.06;
const obstacleH = (kind: Obstacle['kind']): number => ({ column: WALL_H, 'column-round': WALL_H, cabinet: 0.85, stair: 0.72, bathtub: 0.55 })[kind];
// A floor's mean roughness by its finish, every material alike (a scanned roughness picture is scaled to
// average it). matte and structured are a glazed porcelain's, not a rough stone's: at 0.55 / 0.72 a
// wood-look tile mirrored nothing at all (Tai 2026-12-09). structured is a satin wood's, after Tai's photo of
// a real floor (a broad sheen along the planks, the grain glinting): 0.3; at 0.45 it still looked flat.
const ROUGHNESS: Record<Product['finish'], number> = { polished: 0.06, gloss: 0.16, matte: 0.4, structured: 0.3 };
const NORMAL_SCALE: Record<Product['finish'], number> = { polished: 0.15, gloss: 0.3, matte: 0.6, structured: 1 };
// Scanned material images: pushed up because the room light from every side flattens fine relief
// (vault lesson ambient-light-flattens-normal-maps), less for glossy faces where it would read as ripples.
const NORMAL_SCALE_REAL: Record<Product['finish'], number> = { polished: 0.6, gloss: 1.1, matte: 2.2, structured: 3 };

/** room: a 3D look at the floor; plan: nearly straight down, the angle that reads a plan best; top: straight down. */
/** How far above level the camera looks at a wall being tiled. */
const WALL_ELEV_DEG = 24;

export type ViewMode = 'room' | 'plan' | 'top';


/**
 * A plain box (or cylinder, or a few steps) standing where the obstacle stands; `flat`: just its
 * footprint, like the walls drawn as a 2D plan. Selected ones are tinted.
 */
function obstacleMesh(o: Obstacle, selected: boolean, flat = false, plaster?: THREE.MeshStandardMaterial, stair: 'tiled' | 'bare' | 'open' = 'open'): THREE.Object3D {
  const st = stairOf(o);
  if (st) return tagged(stairMesh(o, st, selected, stair, plaster), o.id);
  const color = selected ? '#9db6d6' : flat ? '#d4d9e1' : o.kind === 'bathtub' ? '#f4f4f2' : '#d9d4ca';
  // columns and steps are built and plastered like the walls; a cabinet or a tub keeps its plain finish
  const masonry = !flat && !selected && plaster && (o.kind === 'column' || o.kind === 'column-round' || o.kind === 'stair');
  const mat = masonry ? plaster : new THREE.MeshStandardMaterial({ color, roughness: 0.75 });
  const h = flat ? 0.035 : obstacleH(o.kind);
  const r = flat ? 0.004 : EDGE_R;
  const g = new THREE.Group();
  const cx = (o.x + o.w / 2) / 1000, cz = -(o.y + o.d / 2) / 1000;
  const box = (w: number, bh: number, d: number) => planarUV(new RoundedBoxGeometry(w, bh, d, 2, r), PLASTER_M);
  if (o.kind === 'column-round') {
    const m = new THREE.Mesh(planarUV(roundedCylinder(o.w / 2000, h, r), PLASTER_M), mat);
    m.position.set(cx, 0, cz);
    g.add(m);
  } else if (o.kind === 'stair' && !flat) {
    for (let k = 0; k < 4; k++) {
      const sh = (h * (k + 1)) / 4;
      const m = new THREE.Mesh(box(o.w / 1000, sh, o.d / 4000), mat);
      m.position.set(cx, sh / 2, -(o.y + (o.d * (k + 0.5)) / 4) / 1000);
      g.add(m);
    }
  } else {
    const m = new THREE.Mesh(box(o.w / 1000, h, o.d / 1000), mat);
    m.position.set(cx, h / 2, cz);
    g.add(m);
  }
  return tagged(g, o.id);
}

/** Every mesh of a thing in a room casts and takes shadows, and picks it when tapped. */
function tagged(g: THREE.Object3D, id: string): THREE.Object3D {
  g.traverse((c) => {
    if (c instanceof THREE.Mesh) {
      c.castShadow = true;
      c.receiveShadow = true;
      c.userData.obstacleId = id;
    }
  });
  return g;
}

/** A stair's treads while its tile is not chosen yet: the grey of a room not chosen yet. */
const BOARD_OPEN = '#d3d8df';

/**
 * A stair from stair.ts (stair_project's rules): the flights built solid and plastered from the floor up
 * under each tread, and the Pisa rail on its inner side. Its treads and landings: tiled, the tiles are
 * drawn with the floors (setFloors, from the quote's own layouts, on the steps' tops); not chosen yet, a
 * grey board running past its riser by the nosing where the step in front is lower (stair_core
 * plan.nosing_intervals); not tiled, the bare concrete. It stands up whether the walls do or not: it is
 * what was asked to be seen in 3D.
 */
function stairMesh(o: Obstacle, st: StairPlan, selected: boolean, state: 'tiled' | 'bare' | 'open', plaster?: THREE.MeshStandardMaterial): THREE.Group {
  const g = new THREE.Group();
  const mat = selected || !plaster ? new THREE.MeshStandardMaterial({ color: selected ? '#9db6d6' : '#d9d4ca', roughness: 0.75 }) : plaster;
  const board = new THREE.MeshStandardMaterial({ color: selected ? '#8aa3c4' : BOARD_OPEN, roughness: 0.9 });
  const B = st.boardMm, N = st.nosingMm;
  const v2 = (x: number, y: number) => new THREE.Vector2((o.x + x) / 1000, (o.y + y) / 1000);
  st.steps.forEach((s, i) => {
    const w = (s.x1 - s.x0) / 1000, d = (s.y1 - s.y0) / 1000, h = (s.top - B) / 1000;
    if (s.poly) {
      // a landing round a corner or across a U: one block in its own outline, its board as the treads' (no nosing)
      const up = (from: number, high: number) => new THREE.ExtrudeGeometry(new THREE.Shape(s.poly!.map((p) => v2(p.x, p.y))), { depth: high, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, from, 0);
      g.add(new THREE.Mesh(planarUV(up(0, h), PLASTER_M), mat));
      if (state === 'open') g.add(new THREE.Mesh(up(h, B / 1000), board));
      return;
    }
    // square-edged, so the steps' sides meet in one flat face (rounded, each step showed as a slab of its
    // own, the seams Tai saw on the walls); the boards on top carry the rounded edges that catch the light
    const body = new THREE.Mesh(planarUV(new THREE.BoxGeometry(w, h, d), PLASTER_M), mat);
    body.position.set((o.x + (s.x0 + s.x1) / 2) / 1000, h / 2, -(o.y + (s.y0 + s.y1) / 2) / 1000);
    g.add(body);
    if (state !== 'open') return;
    // the board, with its nosing where the step in front is lower (the floor in front of the first tread)
    const alongX = s.front.y !== 0;
    const [e0, e1] = alongX ? [s.x0, s.x1] : [s.y0, s.y1];
    const edge = s.front.x > 0 ? s.x1 : s.front.x < 0 ? s.x0 : s.front.y > 0 ? s.y1 : s.y0;
    const cuts = [...new Set([e0, e1, ...st.steps.flatMap((q) => (alongX ? [q.x0, q.x1] : [q.y0, q.y1])).filter((c) => c > e0 && c < e1)])].sort((p, q) => p - q);
    const rects: [number, number, number, number][] = [[s.x0, s.x1, s.y0, s.y1]];
    cuts.slice(1).forEach((t1, k) => {
      const t0 = cuts[k], mid = (t0 + t1) / 2;
      const probe = alongX ? { x: mid, y: edge + s.front.y * 0.1 } : { x: edge + s.front.x * 0.1, y: mid };
      const below = stepTopAt(st, probe.x, probe.y);
      if (below === null ? i !== 0 : below >= s.top) return;
      const out = edge + (alongX ? s.front.y : s.front.x) * N;
      const [lo, hi] = [Math.min(edge, out), Math.max(edge, out)];
      rects.push(alongX ? [t0, t1, lo, hi] : [lo, hi, t0, t1]);
    });
    const shape = new THREE.Shape(unionOutline(rects).map((p) => v2(p.x, p.y)));
    const bev = 0.002;
    const geo = new THREE.ExtrudeGeometry(shape, { depth: B / 1000 - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelOffset: -bev, bevelSegments: 2, curveSegments: 4 });
    geo.translate(0, 0, bev);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, h, 0);
    g.add(new THREE.Mesh(geo, board));
  });
  // a U's well, its bottom closed at the floor in the stair's own plaster (engine/stair.ts well)
  for (const [x0, x1, y0, y1] of st.well) {
    const bottom = new THREE.Mesh(new THREE.PlaneGeometry((x1 - x0) / 1000, (y1 - y0) / 1000).rotateX(-Math.PI / 2), mat);
    bottom.position.set((o.x + (x0 + x1) / 2) / 1000, 0.003, -(o.y + (y0 + y1) / 2) / 1000);
    g.add(bottom);
  }
  if (o.rail) g.add(pisaRail({ kind: 'placed-stair', rail: o.rail, at: { x: o.x, y: o.y } }, railLoaded));
  else if (st.rail.length > 1) {
    const nodes = st.rail.map((n) => ({ ...n, x: o.x + n.x, y: o.y + n.y }));
    g.add(pisaRail({ kind: 'stair', nodes, mirror: o.stair?.turn === 'LEFT' }, railLoaded));
  }
  return g;
}

/**
 * Nothing real has a knife edge (Tai 2026-12-09: "บนโลกไม่มีวัตถุอะไรที่ขอบมันเป๊ะๆ"): walls, the slab, the
 * skirting and the things in the rooms are rounded by this much at every edge, so their edges catch the light.
 */
const EDGE_R = 0.005; // Tai 2026-12-09: 12 mm read as too round
/** Texture coordinates on walls and the things in the rooms are in metres (planarUV); the plaster's images repeat every SCREED_M. */
const PLASTER_M = 1;

/**
 * Texture coordinates in metres on each face, whatever its size (a box's own run 0..1 per face and would
 * stretch the plaster along a long wall): a face looking up or down reads x, z; one looking along x reads z, y;
 * the rest x, y. From the geometry's own positions, so call it again after moving them.
 */
function planarUV<G extends THREE.BufferGeometry>(geo: G, sizeM: number): G {
  const pos = geo.getAttribute('position'), nor = geo.getAttribute('normal');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i)), nz = Math.abs(nor.getZ(i));
    const [u, v] = ny >= nx && ny >= nz ? [pos.getX(i), pos.getZ(i)] : nx >= nz ? [pos.getZ(i), pos.getY(i)] : [pos.getX(i), pos.getY(i)];
    uv[i * 2] = u / sizeM;
    uv[i * 2 + 1] = v / sizeM;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

/** A round column standing on y = 0, its top edge rounded by r. */
function roundedCylinder(radius: number, h: number, r: number): THREE.BufferGeometry {
  const pts = [new THREE.Vector2(0, 0), new THREE.Vector2(radius, 0)];
  for (let k = 0; k <= 4; k++) {
    const a = (k / 4) * (Math.PI / 2);
    pts.push(new THREE.Vector2(radius - r + r * Math.cos(a), h - r + r * Math.sin(a)));
  }
  pts.push(new THREE.Vector2(0, h));
  return new THREE.LatheGeometry(pts, 40);
}

/**
 * An opening in a wall: from a to b m along it, up to `top` m (a door) or right through (an open gap: Infinity);
 * with a `bottom` (a window), a hole from there up to `top`, the wall whole below and above it.
 */
interface WallCut {
  a: number;
  b: number;
  top: number;
  bottom?: number;
}

/**
 * A run of wall as one solid (Tai 2026-12-09: "ให้มันเป็นชิ้นเดียวกันไปเลย", built from courses and pieces
 * the joins showed as layers): L long, H high, T thick (local x along it centred, y up from 0, z across
 * centred, the room at -z), its doors notched out of the bottom with the wall running on over them, an
 * opening that reaches the top splitting it. Only the two long top edges are rounded (by EDGE_R): the top
 * takes material 1 (the cut), the rest material 0. Rebuilt whole when the wall drops, so a door's
 * notch reaches the top of a low cut instead of being squashed.
 */
function wallSolid(L: number, H: number, T: number, cuts: WallCut[]): THREE.BufferGeometry {
  const eps = 1e-4, N = 3;
  const side: number[] = [], sideN: number[] = [], top: number[] = [], topN: number[] = [];
  type V = [number, number, number];
  // a polygon (convex, or fanned from the triangulation given), wound to face `n`
  const emit = (pos: number[], nor: number[], pts: V[], tris: number[][], n: V | V[]) => {
    for (const [i, j, k] of tris) {
      const a = pts[i], b = pts[j], c = pts[k];
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const cn = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      const want = Array.isArray(n[0]) ? (n as V[])[i] : (n as V);
      const order = cn[0] * want[0] + cn[1] * want[1] + cn[2] * want[2] < 0 ? [i, k, j] : [i, j, k];
      for (const q of order) {
        pos.push(...pts[q]);
        nor.push(...(Array.isArray(n[0]) ? (n as V[])[q] : (n as V)));
      }
    }
  };
  const fan = (m: number) => Array.from({ length: m - 2 }, (_, k) => [0, k + 1, k + 2]);
  const quad = (pos: number[], nor: number[], pts: V[], n: V | V[]) => emit(pos, nor, pts, [[0, 1, 2], [0, 2, 3]], n);
  // openings right through split the run into solids
  const sorted = [...cuts].sort((p, q) => p.a - q.a);
  const segs: [number, number][] = [];
  let at = 0;
  for (const c of sorted)
    if (c.top >= H - eps && !c.bottom) {
      if (c.a > at + eps) segs.push([at, c.a]);
      at = Math.max(at, c.b);
    }
  if (L > at + eps) segs.push([at, L]);
  const z0 = -T / 2, z1 = T / 2;
  for (const [x0, x1] of segs) {
    const notches = sorted.filter((c) => !c.bottom && c.top < H - eps && c.b > x0 + eps && c.a < x1 - eps).map((c) => ({ a: Math.max(c.a, x0), b: Math.min(c.b, x1), top: c.top }));
    const highest = Math.max(0, ...notches.map((c) => c.top));
    const r = Math.min(EDGE_R, (H - highest) / 2, H / 3) > 5e-4 ? Math.min(EDGE_R, (H - highest) / 2, H / 3) : 0;
    const yTop = H - r;
    const X = (x: number) => x - L / 2;
    // the bottom as spans: solid (y 0) and notched (y top), covering x0..x1
    const spans: { a: number; b: number; y: number }[] = [];
    let x = x0;
    for (const c of notches) {
      if (c.a > x + eps) spans.push({ a: x, b: c.a, y: 0 });
      spans.push({ a: Math.max(c.a, x), b: c.b, y: c.top });
      x = c.b;
    }
    if (x1 > x + eps) spans.push({ a: x, b: x1, y: 0 });
    // both faces: the profile, bottom path then the top
    const prof: [number, number][] = [];
    for (const sp of spans) prof.push([sp.a, sp.y], [sp.b, sp.y]);
    prof.push([x1, yTop], [x0, yTop]);
    const clean = prof.filter((q, k) => k === 0 || Math.abs(q[0] - prof[k - 1][0]) > eps || Math.abs(q[1] - prof[k - 1][1]) > eps);
    // windows: holes in both faces, whole under the wall's top (a wall lowered below one's head: no window)
    const wins = sorted
      .filter((c) => c.bottom && c.top < yTop - 0.01 && c.a > x0 + eps && c.b < x1 - eps)
      .map((c): [number, number][] => [[c.a, c.bottom!], [c.b, c.bottom!], [c.b, c.top], [c.a, c.top]]);
    const tris = THREE.ShapeUtils.triangulateShape(clean.map(([u, v]) => new THREE.Vector2(u, v)), wins.map((w) => w.map(([u, v]) => new THREE.Vector2(u, v))));
    const ring = [...clean, ...wins.flat()];
    for (const [z, nz] of [[z0, -1], [z1, 1]] as const) emit(side, sideN, ring.map(([u, v]): V => [X(u), v, z]), tris, [0, 0, nz]);
    // a window's reveals: the sill (up), the head (down), the two jambs (facing in)
    for (const w of wins) {
      const [xa, yb] = w[0], [xb2, yt] = w[2];
      quad(side, sideN, [[X(xa), yb, z0], [X(xb2), yb, z0], [X(xb2), yb, z1], [X(xa), yb, z1]], [0, 1, 0]);
      quad(side, sideN, [[X(xa), yt, z0], [X(xb2), yt, z0], [X(xb2), yt, z1], [X(xa), yt, z1]], [0, -1, 0]);
      quad(side, sideN, [[X(xa), yb, z0], [X(xa), yb, z1], [X(xa), yt, z1], [X(xa), yt, z0]], [1, 0, 0]);
      quad(side, sideN, [[X(xb2), yb, z0], [X(xb2), yb, z1], [X(xb2), yt, z1], [X(xb2), yt, z0]], [-1, 0, 0]);
    }
    // jambs where the bottom steps, and the soffit over each door
    for (let k = 0; k + 1 < spans.length; k++) {
      const l = spans[k], rr = spans[k + 1], xb = X(l.b);
      const lo = Math.min(l.y, rr.y), hi = Math.max(l.y, rr.y);
      quad(side, sideN, [[xb, lo, z0], [xb, lo, z1], [xb, hi, z1], [xb, hi, z0]], [l.y < rr.y ? 1 : -1, 0, 0]);
    }
    for (const sp of spans) if (sp.y > 0) quad(side, sideN, [[X(sp.a), sp.y, z0], [X(sp.b), sp.y, z0], [X(sp.b), sp.y, z1], [X(sp.a), sp.y, z1]], [0, -1, 0]);
    // the rounded top edges along both faces
    const arc = (k: number, s: -1 | 1): { z: number; y: number; n: V } => {
      const a = (k / N) * (Math.PI / 2);
      return { z: s * (T / 2 - r + r * Math.cos(a)), y: yTop + r * Math.sin(a), n: [0, Math.sin(a), s * Math.cos(a)] };
    };
    if (r > 0)
      for (const s of [-1, 1] as const)
        for (let k = 0; k < N; k++) {
          const p = arc(k, s), q = arc(k + 1, s);
          quad(side, sideN, [[X(x0), p.y, p.z], [X(x1), p.y, p.z], [X(x1), q.y, q.z], [X(x0), q.y, q.z]], [p.n, p.n, q.n, q.n]);
        }
    // the ends: the section, with its rounded top corners
    const yb0 = spans[0].y, yb1 = spans[spans.length - 1].y;
    for (const [xe, yb, nx] of [[x0, yb0, -1], [x1, yb1, 1]] as const) {
      const sec: V[] = [[X(xe), yb, z0], [X(xe), yb, z1]];
      for (let k = 0; k <= (r > 0 ? N : 0); k++) {
        const q = r > 0 ? arc(k, 1) : { z: z1, y: H };
        sec.push([X(xe), q.y, q.z]);
      }
      for (let k = r > 0 ? N : 0; k >= 0; k--) {
        const q = r > 0 ? arc(k, -1) : { z: z0, y: H };
        sec.push([X(xe), q.y, q.z]);
      }
      emit(side, sideN, sec, fan(sec.length), [nx, 0, 0]);
    }
    quad(top, topN, [[X(x0), H, z0 + r], [X(x1), H, z0 + r], [X(x1), H, z1 - r], [X(x0), H, z1 - r]], [0, 1, 0]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([...side, ...top], 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute([...sideN, ...topN], 3));
  geo.addGroup(0, side.length / 3, 0);
  geo.addGroup(side.length / 3, top.length / 3, 1);
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return planarUV(geo, PLASTER_M);
}

const VIEW_DIR: Record<ViewMode, THREE.Vector3> = {
  room: new THREE.Vector3(-0.38, 0.8, 0.95).normalize(),
  plan: new THREE.Vector3(-0.12, 1, 0.36).normalize(),
  top: new THREE.Vector3(0, 1, 0.001).normalize(),
};
/** A grab handle on the floor: an arrow pushing an edge, or a knob sliding a split point. */
export interface Handle {
  key: string;
  kind: 'edge' | 'split';
  /** Plan point (mm) it stands on, and the plan direction it points / slides along. */
  at: Pt;
  dir: Pt;
  /** The edge it belongs to: its arrow always stays beside it (arrowPlace.ts). */
  span: [Pt, Pt];
  /** Pushed out along dir by mm + screen px (each frame), so it clears the wall at any zoom. */
  out?: { mm: number; px: number };
  active?: boolean;
}

const HANDLE_PX = 58; // arrow length on screen, whatever the zoom
/** How far past the walls the arrows, and the overall sizes beyond them, reach on screen. */
/** Room in focus: the margin round its floor, enough for its walls and a little floor beyond (metres). */
const FOCUS_MARGIN_M = 0.35;
/**
 * A square of floor `side` mm across round a room's middle (Tai 2026-12-11: choosing a pattern in a big room,
 * the whole room fitted left the pattern too small to read), kept within the room's box; its middle moved to
 * the nearest point on the floor when the box's middle is not (an L's).
 */
function floorPatch(poly: Pt[], side: number) {
  const b = bbox(poly);
  const hw = Math.min(side, b.maxX - b.minX) / 2, hh = Math.min(side, b.maxY - b.minY) / 2;
  let c = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
  if (!pointInPolygon(c, poly)) {
    let best = Infinity;
    for (let i = 1; i < 16; i++)
      for (let j = 1; j < 16; j++) {
        const q = { x: b.minX + ((b.maxX - b.minX) * i) / 16, y: b.minY + ((b.maxY - b.minY) * j) / 16 };
        const d = Math.hypot(q.x - c.x, q.y - c.y);
        if (d < best && pointInPolygon(q, poly)) [best, c] = [d, q];
      }
  }
  const x = Math.min(Math.max(c.x, b.minX + hw), b.maxX - hw), y = Math.min(Math.max(c.y, b.minY + hh), b.maxY - hh);
  return { minX: x - hw, maxX: x + hw, minY: y - hh, maxY: y + hh };
}
const OVERLAY_PX = { arrows: 72, marks: 16 };
/** How long a camera move takes: slow enough to follow, short enough not to wait for. */
const CAMERA_MS = 700;
/**
 * The plan step: the room picked in the middle of the band between the bars, this share of the band left free on
 * every side (meeting 2026-12-11, Pong: "centre on the frame, not where I grabbed it, and zoom out so about 20% is
 * left round it": room to tap the arrows and add rooms; Tai 2026-12-12: the room picked, not all the rooms). Its
 * moves are quicker: Pong found the centring slow.
 */
// beyond the arrows (Tai 2026-12-12, seeing 20% taken up by the arrows themselves: "no room to drag"; and "not too
// much: the other rooms get hard to pick"): the arrows' own pixels, then this share of the band past them
const PLAN_FREE = 0.1;
const PLAN_CAMERA_MS = 380;
/**
 * The plan step's undo and redo row, laid over the view just above the bar (48 px buttons, 8 px over the bar): not in
 * the insets (it does not move the view as it comes and goes), so the fit keeps clear of it below as well (Tai
 * 2026-12-12: a bottom edge's joystick sat on the undo and redo buttons).
 */
const PLAN_UNDO_PX = 56;
/** Below a bottom edge's line, how far its joystick reaches (knob 52 px out, capsules 44 px tall) and a gap of 10. */
const PLAN_GRIP_BELOW_PX = 84;
/**
 * On the left and right, at least this much past the room's floor: a side edge's joystick has its capsules there,
 * ~105 px wide just off the wall (gripLayout SIDE_CLEAR), and they ran 3-5 px off a 360-390 px phone (measured
 * 2026-12-12, scripts/tap-audit/measure-grip.mjs), plus a little margin.
 */
const PLAN_SIDE_TOOLS_PX = 124;
const NAVY = '#1e3a5f', AMBER = '#f59e0b';
/** The grab arrows: flat black, white over a floor dark enough to swallow black (Tai 2026-12-09). */
const ARROW = '#111111', ARROW_ON_DARK = '#ffffff';
/** A floor's average linear brightness below this takes white arrows (walnut, teak, black marble ~0.05; the rest 0.17 up). */
const DARK_FLOOR = 0.12;

/** How much screed one concrete image covers (m). */
const SCREED_M = 2;
/** The walls' paint: a warm off-white, a touch below white so they frame the floor instead of glaring beside it. */
const WALL_PAINT = '#ebe6dd';
/** The plaster's picture covers this many metres; how deep its relief shows under the paint; its mean roughness (eggshell paint). */
const PLASTER_PIC_M = 1;
const PLASTER_RELIEF = 1;
const PLASTER_ROUGH = 0.8;
/** How much grout one sand image covers (m): grains under a millimetre. */
const GROUT_M = 0.3;

const PILL_H = 0.08; // arrowhead thickness (in handle units, 1 = its length on screen)

/**
 * An arrowhead pointing out along +x (away from the room): a slim triangle with a soft tip and a
 * base that curves in, raised with rounded edges. A dot behind it is where to take hold.
 */
function headsGeometry(): THREE.BufferGeometry {
  const head = (sx: number) => {
    const s = new THREE.Shape();
    const p = (x: number, y: number) => [x * sx, y] as const;
    s.moveTo(...p(0.16, -0.22));
    s.lineTo(...p(0.465, -0.03));
    s.quadraticCurveTo(...p(0.5, 0), ...p(0.465, 0.03));
    s.lineTo(...p(0.16, 0.22));
    s.quadraticCurveTo(...p(0.3, 0), ...p(0.16, -0.22)); // the base curves in towards the tip
    return s;
  };
  const g = new THREE.ExtrudeGeometry([head(1)], { depth: PILL_H - 0.03, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 3, curveSegments: 16 });
  g.rotateX(-Math.PI / 2); // shape's y -> plan "into the room" (-z), extrusion goes up
  g.translate(0, 0.015, 0);
  g.computeVertexNormals();
  return g;
}

/** The dot to take hold of, just behind the head (as in the reference: arrowhead over a dot). */
const dotGeometry = () => new THREE.SphereGeometry(0.075, 24, 12).scale(1, 0.55, 1).translate(0.04, 0.04, 0);

/**
 * Inside the rooms only their own downlights (interiorLight.ts, Tai 2026-12-09): FLOOR_LIGHT is a floor's
 * mean light from them, DOWNLIGHT_COLOUR theirs (a 4000 K "cool white", kept near white so the tiles'
 * colours stay true), ROOM_EXPOSURE the exposure the room view is drawn at over each product's metering.
 */
const FLOOR_LIGHT = 4;
const DOWNLIGHT_COLOUR = '#fff4ea';
const ROOM_EXPOSURE = 0.86;
/** The sky's light, on what is outside only. */
const SKY_LIGHT = 0.62;
/**
 * Where the sun stands, from the plan's middle (Tai 2026-12-09: the building's shadow hugged the house):
 * low, 35 degrees up, from the left of the room view (VIEW_DIR.room) and a little towards it, so the walls
 * throw their shadow well out over the ground beside the house, where the view sees it. It lights only
 * what is outside (interiorLight.ts), so a low sun costs the floors nothing. SUN_SPANS: how far off, in
 * plan spans (inside the shadow box's depth, SHADOW_DEPTH).
 */
const SUN_DIR = new THREE.Vector3(-0.996, Math.tan(THREE.MathUtils.degToRad(35)), -0.087).normalize();
const SUN_SPANS = 2.3;
/** The quote's picture of the whole unit keeps the sun it was made with: high, on the camera's side (in plan spans). */
const HERO_SUN = new THREE.Vector3(-0.6, 2, 0.9);
/**
 * The quote's stills seen as an eye sees (Tai 2026-12-10): each picture 29 degrees tall, a 50 mm lens on
 * its 4:3 (the camera comes as close as that takes, with the perspective that gives).
 */
const EYE_VFOV = 29;
/** A standing person's eye (m), for the pictures taken in the room; how far the stairwell's walls go on up past the ceiling. */
const EYE_M = 1.45;
const STAIRWELL_M = 2.4;
/** A room photographed bright, as rooms are; and how much more than the picture is drawn, to cut it lower without tilting the camera. */
const EYE_EXPOSURE = 1.18;
const EYE_ROOM = 1.25;
/** A room's own still frames its floor and the walls up to this height (m): the room, not its walls (Tai 2026-12-10). */
const ROOM_SHOT_WALL_M = 0.9;
/** How high a room's own still looks down from (degrees above the floor); a small room from higher up. */
const ROOM_SHOT_ELEV_DEG = { room: 42, small: 50 };
/** The whole unit's main picture: the camera's height above the ground (degrees) and its lens, as in the target. */
const HERO_ELEV_DEG = 32;
const HERO_FOV = 26;
/** Frames averaged for each of the quote's stills (`still`). */
const STILL_FRAMES = 16;
/** How long the view holds still before the occlusion is worked out, and how much of it is laid on. */
const AO_WAIT_MS = 200;
const AO_AMOUNT = 0.85;
/**
 * The light the room throws back (Tai 2026-12-09, more real): a probe looks round the biggest room from
 * where a person stands, its ceiling on (an unseen ceiling, there for the probe only), and sees the floor
 * and walls under the downlights; it looks twice, the second time with the first look's light on, so the
 * ceiling and the walls throw back light too. That light falls only inside (interiorLight.ts): oak warms
 * the walls, dark stone greys them, as in a real room. Looked round again only when what it sees changes.
 */
const PROBE_I = 1;
const PROBE_WAIT_MS = 120;
const PROBE_EYE_M = 1.2;
/** How many times the probe looks round, each with the last look's light on: light bouncing that many times. */
const PROBE_BOUNCES = 3;
/** How much of the colour the room throws back is kept (0 grey, 1 as it bounced). */
const PROBE_TINT = 0.25;


/** The sun's shadow box, in plan spans: half its width round the plan's middle, and its depth along the light. */
const SHADOW_HALF_W = 1.5;
const SHADOW_DEPTH = 5;
/**
 * The sun's shadow: percentage-closer (PCF), not variance (VSM). VSM let light through where two things cast
 * at different depths and at the foot of thin ones in a slanting sun: lit patches and saw-tooth stripes in
 * the walls' shadows outside (Tai 2026-12-11 "แสงลอดออกมาหรือเปล่า", "กำแพงไม่ต้องย่อมันก็มีบัค"); PCF only
 * says lit or not at each look-up, so nothing leaks. three's 5 look-ups are grainy at our blur; SHADOW_TAPS
 * spread over shadow.radius texels, the disk turned per pixel. The edge is evenly soft: no sun falls indoors
 * (interiorLight.ts), so sharp-at-the-foot (2026-12-09, for the stone floor in the sun) is not needed.
 */
const SHADOW_TAPS = 16;
{
  const five = /shadow = \(\s*texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( 0, 5, phi \)[\s\S]*?\) \* 0\.2;/;
  // once only: a hot reload runs this module again on the chunk already changed
  if (THREE.ShaderChunk.shadowmap_pars_fragment.includes('SHADOW_TAPS')) void 0;
  else if (five.test(THREE.ShaderChunk.shadowmap_pars_fragment))
    THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(
      five,
      `shadow = 0.0; // SHADOW_TAPS
				for ( int i = 0; i < ${SHADOW_TAPS}; i ++ ) shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, ${SHADOW_TAPS}, phi ) * radius, shadowCoord.z ) );
				shadow /= ${SHADOW_TAPS}.0;`,
    );
  else console.warn('scene: three changed its PCF shadow code; shadows stay grainy');
}
/**
 * A phone's screen is 3x: drawn at 2x and stretched, veins, grout lines and the labels came out soft;
 * the view is drawn at the screen's own ratio (up to 3). Drawing moving frames at 2x into a picture
 * and stretching it cost as much as 3x itself on Apple's GPUs (measured), so it is not done. The
 * reflection and the occlusion are still worked at 2x (WORK_PR): they are soft anyway.
 */
const WORK_PR = 2;

const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** One tiled wall: its tiles as laid (the quote counts the same), its tile. */
export interface WallItem {
  key: string;
  part: WallPart;
  layout: Layout;
  product: Product;
  groutHex: string;
}

export class FloorScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(40, 1, 0.05, 100);
  private controls: OrbitControls;
  private roomGroup = new THREE.Group();
  private wallGroup = new THREE.Group();
  private floorGroup = new THREE.Group();
  private cutGroup = new THREE.Group();
  /** Soft shading along the foot of the walls: shown with the walls. */
  private aoGroup = new THREE.Group();
  private grid = gridFloor();
  /** The sun: what is outside only (interiorLight.ts). */
  private sun = new THREE.DirectionalLight(0xfff1e0, 2.4);
  /** Where the sun stands for the quote's picture of the whole unit (HERO_SUN). */
  private heroSun = new THREE.Vector3();
  /** In the scene from the start (at 0 until its first look round), so no material is built again when it lights up. */
  private probe = new THREE.LightProbe(undefined, 0);
  private probeCam = new THREE.CubeCamera(0.05, 500, new THREE.WebGLCubeRenderTarget(32, { type: THREE.HalfFloatType }));
  private probeStale = false;
  private probeStaleAt = 0;
  private probeBaking = false;
  /** The room as it really stands, unseen by the view (layer UNSEEN): the ceiling, every wall at full height, the downlights' faces. */
  private ceilingGroup = new THREE.Group();
  private fullWalls = new THREE.Group();
  private plan: Plan | null = null;
  private groups: FloorGroup[] = [];
  /** Every room corner: what the view is fitted to. */
  private corners: Pt[] = [];
  private selectedRoom: string | null = null;
  private selGroup = new THREE.Group();
  private handleGroup = new THREE.Group();
  private ann = new Annotations();
  private planWalls = new PlanWalls();
  private footprint: Polygon[] = [];
  /** The building's outside outline (plan mm, counter-clockwise): the walls' outer faces. */
  private outline: Polygon[] = [];
  private handles: { h: Handle; obj: THREE.Group }[] = [];
  private skirtGroup = new THREE.Group();
  /** Each wall piece: its foot a..b on the room's edge (mid p, n pointing away from the room that built it), and whether only the ground lies beyond it (outside). */
  private walls: { mesh: THREE.Mesh; y0: number; y1: number; h: number; g: WallGoal; a: Pt; b: Pt; p: Pt; n: Pt; outside: boolean; L: number; T: number; cuts: WallCut[]; fixtures: THREE.Object3D[] }[] = [];
  /** Each room's floor as points, for what a wall hides of it (wallCut.ts). */
  private roomFloors: { poly: Polygon; holes?: Polygon[]; floor: Floor }[] = [];
  private wallSide: THREE.Material | null = null;
  private wallCap: THREE.Material | null = null;
  private wallsUp = true;
  private wallsMoving = false;
  private wallClock = 0;
  private dirty = true;
  private listeners = new Set<() => void>();
  private raf = 0;
  private resize: ResizeObserver;
  private insets: Insets = { top: 0, bottom: 0 };
  private offsetY = 0;
  private tween: { from: { p: THREE.Vector3; t: THREE.Vector3; o: number }; to: { p: THREE.Vector3; t: THREE.Vector3; o: number }; t0: number; ms?: number } | null = null;
  private selected: string | null = null;
  private fitted = false;
  private raycaster = new THREE.Raycaster();

  constructor(private host: HTMLElement) {
    railLoaded = () => {
      this.dirty = true;
      this.probeChanged();
    };
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 3));
    this.renderer.localClippingEnabled = true; // a wall's tiles cut off at the height the wall stands (setWallTiles)
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    // soft edges like light in a room, not a stamped shape (SHADOW_TAPS)
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // the shadows are laid again only when something casting one has moved (casterMoved), not every
    // frame: turning the camera leaves them as they are, and they cost most of a frame on a phone
    this.renderer.shadowMap.autoUpdate = false;
    host.appendChild(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    // less light from every side, more from the sun: shadows and fine relief read; exposure is
    // metered on each product in setFloor (exposure.ts)
    this.scene.environmentIntensity = SKY_LIGHT;
    interiorUniforms.pisaGain.value = FLOOR_LIGHT;
    interiorUniforms.pisaColor.value.set(DOWNLIGHT_COLOUR);
    for (const c of this.probeCam.children) c.layers.enable(UNSEEN);
    this.scene.background = studioBackdrop();

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.01;
    this.sun.shadow.intensity = 0.85;
    this.sun.shadow.radius = 9;
    this.scene.add(this.sun, this.sun.target, this.probe, this.ceilingGroup, this.fullWalls, this.fullTiles, this.roomGroup, this.wallGroup, this.wallTiles, this.wallPick, this.skirtGroup, this.floorGroup, this.aoGroup, this.cutGroup, this.selGroup, this.handleGroup, this.ann.group, this.planWalls.group, this.grid.mesh, this.ground);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    // no glide after the finger lifts: the view stops where it was let go (meeting 2026-12-11, like พี่สา's
    // app: "turn it and it stops", not a second finger to stop it)
    this.controls.enableDamping = false;
    // a pinch zooms toward the fingers, not the middle of the screen: what is under them stays under them
    // (Tai 2026-12-10, twisting and pinching together: "it does not stick to the fingers")
    this.controls.zoomToCursor = true;
    // no lower than about 18 degrees above the floor: lower, the floor turns to glare and tells nothing
    this.controls.maxPolarAngle = THREE.MathUtils.degToRad(72);
    this.controls.addEventListener('change', () => {
      this.dirty = true;
      // zooming toward the fingers sets the point the view turns round off the floor (26 cm in a pinch): put it
      // back on the floor along the same line of sight, so the picture stays and turning still pivots on the floor
      const t = this.controls.target, c = this.camera.position;
      if (Math.abs(t.y) > 1e-4 && c.y - t.y > 1e-3 && c.y > 0) t.lerpVectors(c, t, c.y / (c.y - t.y));
    });
    // the person turns or zooms the view: from now on it is theirs, not refitted when the bars change
    this.controls.addEventListener('start', () => (this.held = null));
    // two fingers twisting turn the view (twist.ts): the controls themselves only pinch and pan with two
    const twist = new Twist();
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', (e) => e.pointerType === 'touch' && twist.down(e.pointerId, e.clientX, e.clientY));
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'touch') return;
      const d = twist.move(e.pointerId, e.clientX, e.clientY);
      const m = twist.middle();
      // not while something is dragged (App.tsx turns rotation off then; a second finger gives the drag up first)
      if (d && m && this.controls.enabled && this.controls.enableRotate) this.turnAbout(m.x, m.y, d);
    });
    // one finger, or the mouse's left button, turns the view round the controls' own point in the middle (OrbitControls),
    // not round the floor point under the finger: Tai tried that on the iPhone (2026-12-10) and found it hard to use
    const lift = (e: PointerEvent) => twist.up(e.pointerId);
    window.addEventListener('pointerup', lift);
    window.addEventListener('pointercancel', lift);
    // the view takes taps itself: with a click handler (doing nothing; taps are read from pointer events in
    // App.tsx) Chromium on a phone counts the canvas as tappable and no longer moves a touch on it to a button
    // within 10 px ("touch adjustment"; Tai 2026-12-10: a tap on an arrow beside a room's card deleted the room)
    this.renderer.domElement.addEventListener('click', () => {});
    // a mouse over something to drag (an arrow, a door) shows a hand
    this.renderer.domElement.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const c = this.renderer.domElement.style;
      if (e.buttons) {
        if (c.cursor === 'grab') c.cursor = 'grabbing';
        return;
      }
      const over = !!this.pickHandle(e.clientX, e.clientY) || this.pickAnnotation(e.clientX, e.clientY)?.kind === 'opening';
      c.cursor = over ? 'grab' : '';
    });

    this.resize = new ResizeObserver(() => this.fit());
    this.resize.observe(host);
    this.fit();
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      if (this.tween) this.step();
      if (this.controls.update()) this.dirty = true;
      if (this.dirty || this.wallsMoving) this.wallsMoving = this.updateWalls();
      if (this.wallsMoving) this.dirty = true;
      if (this.ann.pulse(performance.now())) this.dirty = true;
      if (this.dirty) {
        this.updateClip();
        this.placeOverlays();
        this.render();
        this.dirty = false;
        this.movedAt = performance.now();
        this.aoLevel = 0;
        for (const f of this.listeners) f();
      } else this.settle(performance.now());
      if (this.probeStale && !this.probeBaking && !this.wallsMoving && performance.now() - this.probeStaleAt > PROBE_WAIT_MS) void this.bakeProbe();
    };
    loop();
    // dev only: the scene from the console, to measure the picture (window.floorScene)
    if (import.meta.env.DEV) Object.assign(window, { floorScene: this });
  }

  /** What the probe sees has changed (floors, rooms, walls, a picture loaded): it looks round again once that holds. */
  private probeChanged() {
    if (!this.halfFloat) return; // it reads half-float pictures; without, the room light alone as before
    this.probeStale = true;
    this.probeStaleAt = performance.now();
  }

  /** Looks round the biggest room from where a person stands and lights the room with what it saw. */
  private async bakeProbe() {
    this.probeStale = false;
    // indoors only: a balcony is lit by the sun and the sky
    const room = this.plan?.rooms.filter((r) => !isBalcony(r)).reduce<Plan['rooms'][number] | null>((m, r) => (!m || polygonArea(r.poly) > polygonArea(m.poly) ? r : m), null);
    if (!room) return;
    const at = insideRoom(room.poly, room.holes);
    this.probeCam.position.set(at.x / 1000, (this.roomTop.get(room.id) ?? 0) + PROBE_EYE_M, -at.y / 1000);
    this.probeBaking = true;
    try {
      // first with no light thrown back, then each time with the last look's: the light bouncing between
      // floor, walls and ceiling as in a real room (with two looks the ceiling came out very dark)
      let seen = await this.lookRound(null);
      if (this.probeStale) return; // changed meanwhile: the next look round replaces it
      for (let k = 1; k < PROBE_BOUNCES; k++) {
        seen = await this.lookRound(seen.sh);
        if (this.probeStale) return;
      }
      this.probe.sh.copy(seen.sh);
      // its colour, part way to grey: three bounces off a teak floor and warm walls dyed the whole room
      // orange (Tai 2026-12-11 "ห้องอมส้มเกินไป"); the eye (a camera's white balance) takes most of it out
      for (const c of this.probe.sh.coefficients) {
        const lum = 0.2126 * c.x + 0.7152 * c.y + 0.0722 * c.z;
        c.set(lum + (c.x - lum) * PROBE_TINT, lum + (c.y - lum) * PROBE_TINT, lum + (c.z - lum) * PROBE_TINT);
      }
      this.probe.intensity = PROBE_I;
      this.dirty = true;
    } catch {
      // no light thrown back: the downlights alone
    } finally {
      this.probeBaking = false;
    }
  }

  /** One look round from the probe's place, `thrown` as the light thrown back meanwhile (null: none); no labels, arrows or grid. */
  private lookRound(thrown: THREE.SphericalHarmonics3 | null) {
    // the room as it really stands (the whole walls, not the view's)
    const hide = [...this.overlays(), this.grid.mesh, this.wallGroup, this.wallTiles, this.planWalls.group];
    const shown = hide.map((o) => o.visible);
    for (const o of hide) o.visible = false;
    const keep = { sh: this.probe.sh.clone(), i: this.probe.intensity };
    if (thrown) this.probe.sh.copy(thrown);
    this.probe.intensity = thrown ? PROBE_I : 0;
    this.probeCam.update(this.renderer, this.scene);
    this.probe.sh.copy(keep.sh);
    this.probe.intensity = keep.i;
    hide.forEach((o, i) => (o.visible = shown[i]));
    return LightProbeGenerator.fromCubeRenderTarget(this.renderer, this.probeCam.renderTarget);
  }

  private render() {
    this.scene.updateMatrixWorld();
    if (this.casterMoved()) this.layShadows();
    if (this.mirrorY !== null) {
      // the walls as the view shows them (cut down, laid flat) left out: the mirror sees them standing whole (fullWalls)
      this.reflection.update(this.renderer, this.scene, this.camera, this.mirrorY, this.notStanding());
    }
    this.renderer.render(this.scene, this.camera);
  }

  /** Left out of the room as it really stands: the floors, the marks over them, the walls as the view shows them, the grid. */
  private notStanding(): THREE.Object3D[] {
    return [this.floorGroup, this.cutGroup, this.aoGroup, this.selGroup, this.handleGroup, this.ann.group, this.wallGroup, this.wallTiles, this.wallPick, this.planWalls.group, this.grid.mesh];
  }

  /**
   * The sun's shadows, laid by the room as it really stands: the walls standing whole (fullWalls) cast,
   * however the view shows them (cut down, laid flat, switched off), so the building's shadow on the ground
   * never moves with the view (Tai 2026-12-09). Laid in a pass of their own that draws nothing (an eye
   * looking at nothing, onto one pixel): laid in the mirror's pass, as they were, the walls were hidden
   * there and threw no shadow at all.
   */
  private layShadows() {
    const hide = this.notStanding();
    const was = hide.map((o) => o.visible);
    for (const o of hide) o.visible = false;
    const before = this.renderer.getRenderTarget();
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.setRenderTarget(this.shadowPass);
    this.renderer.render(this.scene, this.shadowEye);
    this.renderer.setRenderTarget(before);
    hide.forEach((o, i) => (o.visible = was[i]));
  }
  private shadowPass = new THREE.WebGLRenderTarget(1, 1);
  /** Whether the walls standing whole cast the sun's shadows (not in the quote's pictures, which hide the walls). */
  private castWalls(on: boolean) {
    for (const w of this.fullWalls.children) w.castShadow = on;
  }
  /** Sees the unseen room too (whose walls cast); looks down from far below the ground, at nothing. */
  private shadowEye = (() => {
    const c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 1);
    c.position.set(0, -1000, 0);
    c.lookAt(0, -2000, 0);
    c.layers.enable(UNSEEN);
    return c;
  })();

  /** Size (device pixels) the reflection and the occlusion are worked at. */
  private workSize(): THREE.Vector2 {
    const pr = this.renderer.getPixelRatio();
    return this.renderer.getDrawingBufferSize(new THREE.Vector2()).multiplyScalar(Math.min(1, WORK_PR / pr)).round();
  }

  /**
   * Whether anything that casts a shadow, or the sun, has changed since the shadows were last laid:
   * what is shown, its shape and where it stands. The light is fixed to the plan, not the camera.
   */
  private casterMoved(): boolean {
    const now: number[] = [...this.sun.matrixWorld.elements, ...this.sun.shadow.camera.projectionMatrix.elements];
    this.scene.traverseVisible((o) => {
      if (!(o instanceof THREE.Mesh) || !o.castShadow) return;
      now.push(o.id, o.geometry.id, ...o.matrixWorld.elements);
    });
    const was = this.casters;
    this.casters = now;
    return was.length !== now.length || now.some((v, i) => v !== was[i]);
  }
  private casters: number[] = [];

  /** The labels, arrows and marks drawn over the room: no occlusion on them or from them. */
  private overlays(): THREE.Object3D[] {
    return [this.ann.group, this.handleGroup, this.selGroup, this.cutGroup, this.wallPick];
  }

  /** Left out of the occlusion: the labels and arrows, the soft shading already laid, and the plan drawn flat on the ground (walls switched off, the grid, the ground's shadows), which a real room does not have. */
  private notOccluding(): THREE.Object3D[] {
    // (the walls' tiles too: this pass draws with a material of its own, which does not cut them off where their wall
    // has stepped down, so tiles standing unseen laid dark streaks on the floor; the wall 9 mm behind them does as well)
    return [...this.overlays(), this.aoGroup, this.grid.mesh, this.ground, this.planWalls.group, this.wallTiles];
  }

  /** Once the view has held still: the occlusion, faded in over a few frames. */
  private settle(now: number) {
    // the probe first: its light changes the picture, which would wipe the occlusion just laid
    if (this.aoLevel >= 1 || now - this.movedAt < AO_WAIT_MS || this.probeStale || this.probeBaking) return;
    if (!this.halfFloat || this.aoFailed) {
      this.aoLevel = 1; // no occlusion: the view stays as drawn
      return;
    }
    if (!this.ao) return this.loadAO();
    if (this.aoLevel === 0) this.ao.compute(this.renderer, this.notOccluding());
    this.aoLevel = reduceMotion() ? 1 : Math.min(1, this.aoLevel + 0.25);
    this.renderRested(this.aoLevel);
  }

  /** The room without its labels, darkened by the occlusion, then the labels over it. */
  private renderRested(level: number) {
    const marks = this.overlays();
    const shown = marks.map((o) => o.visible);
    for (const o of marks) o.visible = false;
    this.render();
    this.ao!.apply(this.renderer, level * AO_AMOUNT);
    marks.forEach((o, i) => (o.visible = shown[i]));
    // the labels alone, over the picture (its depth kept, so they still hide behind walls)
    const room = [this.roomGroup, this.wallGroup, this.skirtGroup, this.floorGroup, this.aoGroup, this.planWalls.group, this.grid.mesh, this.ground];
    const was = room.map((o) => o.visible);
    for (const o of room) o.visible = false;
    const bg = this.scene.background, autoClear = this.renderer.autoClear;
    this.scene.background = null;
    this.renderer.autoClear = false;
    this.renderer.render(this.scene, this.camera);
    this.renderer.autoClear = autoClear;
    this.scene.background = bg;
    room.forEach((o, i) => (o.visible = was[i]));
  }

  private loadAO() {
    if (this.aoLoading) return;
    this.aoLoading = true;
    import('./ambientOcclusion')
      .then((m) => {
        const size = this.workSize();
        this.ao = new m.RestingAO(this.scene, this.camera, size.x, size.y);
      })
      .catch(() => {
        this.aoFailed = true; // no occlusion then: the picture as it is
      });
  }
  private ao: RestingAO | null = null;
  /** The reflection and the occlusion draw into half-float pictures; a phone that cannot keeps the plain view. */
  private get halfFloat(): boolean {
    const ext = this.renderer.extensions;
    return ext.has('EXT_color_buffer_half_float') || ext.has('EXT_color_buffer_float');
  }
  private aoLoading = false;
  private aoFailed = false;
  private aoLevel = 0;
  private movedAt = 0;
  private ground = shadowGround();
  /** What glossy floors mirror; drawn only while one is laid (mirrorY = its tile tops). */
  private reflection = new FloorReflection();
  private mirrorY: number | null = null;

  private fit() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    const turned = Math.abs(w / h / this.camera.aspect - 1) > 0.15; // phone rotated, window reshaped
    this.renderer.setSize(w, h);
    const work = this.workSize();
    this.reflection.setSize(work.x, work.y);
    this.ao?.setSize(work.x, work.y);
    this.camera.aspect = w / h;
    this.camera.setViewOffset(w, h, 0, this.offsetY, w, h);
    this.camera.updateProjectionMatrix();
    this.dirty = true;
    // refit then, but not for the small height changes of a phone's address bar
    if (turned && this.fitted) this.setView();
  }

  private clear(g: THREE.Group) {
    g.traverse((o) => {
      // a Pisa product's meshes share their geometry and colours with every copy (pisaProduct): kept
      if (o instanceof THREE.Mesh && !o.userData.shared) {
        o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          for (const v of Object.values(m)) if (v instanceof THREE.Texture && !v.userData.keep) v.dispose();
          m.dispose();
        }
      }
    });
    g.clear();
  }

  /** A room's doors and open gaps as gaps in its own walls. */
  private gapsOf(roomId: string) {
    return this.plan ? roomOpenings(this.plan, roomId) : [];
  }

  /**
   * Solid walls with their real thickness, built round each room: a wall between two rooms is two
   * halves back to back (inner / 2 each), an outer wall is `outer` thick. Corners close by running
   * each wall on past a convex corner (and stopping short of a concave one) by the next wall's
   * thickness. Doors keep the wall over them; open gaps go up to the ceiling.
   */
  private buildWalls(plan: Plan) {
    this.walls = [];
    this.footprint = [];
    // plastered (Tai 2026-12-09), a touch below white so the walls frame the floor instead of glaring next to
    // it; dark tops read as a cut, like a plan
    this.wallSide = this.plaster();
    this.wallCap = this.plaster('#6a665f');
    const skirtMat = new THREE.MeshStandardMaterial({ color: '#fbfaf8', roughness: 0.5 });
    // a wall between two rooms is built once, whole, by the first of them (Tai 2026-12-09: built as two
    // halves, one per room, the halves showed as separate slabs and one could drop while the other stood)
    const shared = new Map<string, [number, number][]>();
    const owned = new Map<string, [number, number][]>();
    for (const sh of adjacency(plan))
      for (const sd of [sh.a, sh.b]) {
        const k = `${sd.room}:${sd.edge}`;
        shared.set(k, [...(shared.get(k) ?? []), [sd.from, sd.to]]);
        if (sd === sh.a) owned.set(k, [...(owned.get(k) ?? []), [sd.from, sd.to]]);
      }
    const half = plan.wallMm.inner / 2, outer = plan.wallMm.outer;
    for (const room of plan.rooms) {
      const P = room.poly, n = P.length;
      // a balcony's open sides have its rail, not a wall (and no skirting: a wet floor)
      const bal = isBalcony(room);
      const thick = (i: number, s: number) => ((shared.get(`${room.id}:${(i + n) % n}`) ?? []).some(([a, b]) => s > a - 0.5 && s < b + 0.5) ? half : outer);
      const gaps = this.gapsOf(room.id);
      for (let i = 0; i < n; i++) {
        const e = edgeGeom(P, i), next = edgeGeom(P, i + 1);
        const cuts = [...new Set([0, e.len, ...(shared.get(`${room.id}:${i}`) ?? []).flat()].filter((c) => c >= 0 && c <= e.len).map((c) => Math.round(c * 10) / 10))].sort((x, y) => x - y);
        const mine = (s: number, j = i) => (owned.get(`${room.id}:${(j + n) % n}`) ?? []).some(([a, b]) => s > a - 0.5 && s < b + 0.5);
        // how thick the wall along edge j really is at s (a wall between rooms is inner thick whoever builds it)
        const phys = (j: number, s: number) => (thick(j, s) === outer ? outer : plan.wallMm.inner);
        // a shared stretch: the whole wall (inner thick) if this room builds it, else nothing (the other room does)
        const stretches = cuts
          .slice(1)
          .map((c, k): [number, number, number] => {
            const mid = (cuts[k] + c) / 2;
            return [cuts[k], c, thick(i, mid) === outer ? (bal ? 0 : outer) : mine(mid) ? plan.wallMm.inner : 0];
          })
          .filter(([a, b]) => b - a > 0.5);
        if (!stretches.length) continue;
        const turn = e.t.x * next.t.y - e.t.y * next.t.x;
        // corners close by running a wall on past a convex corner (short of a concave one) by the next wall's
        // thickness; where the wall ending at a convex corner is the other room's to build, the wall leaving
        // it runs back over the corner instead (Tai 2026-12-09: gaps at the junctions)
        const tNext = phys(i + 1, 1);
        const last = stretches[stretches.length - 1];
        last[1] += turn > 0.5 ? tNext : turn < -0.5 ? -tNext : 0;
        const prev = edgeGeom(P, i - 1);
        const turnIn = prev.t.x * e.t.y - prev.t.y * e.t.x;
        const prevBuilt = thick(i - 1, prev.len - 1) === outer || mine(prev.len - 1, i - 1);
        if (turnIn > 0.5 && !prevBuilt) stretches[0][0] -= phys(i - 1, prev.len - 1);
        // a door to the outside is Pisa's single door, standing in its opening (Tai 2026-12-11)
        // (and in a door onto a balcony, on the balcony's side: the wall's far side when the balcony builds it)
        const outward = (o: Opening) => (!o.roomB ? 1 : [o.roomA, o.roomB].some((id) => plan.rooms.some((r) => r.id === id && isBalcony(r))) ? (bal ? -1 : 1) : 0);
        const holes = gaps.filter((g) => g.edge === i).map((g) => ({ a: g.offsetMm, b: g.offsetMm + g.widthMm, door: g.opening.kind === 'door', pisa: g.opening.kind === 'door' ? outward(g.opening) : 0, sashes: g.opening.kind === 'window' ? (g.opening.sashes ?? 1) : 0 }));
        // one solid per run of the same thickness (Tai 2026-12-09: no seams between pieces of one wall), its
        // doors notched out with the wall running on over them, open gaps going right through
        const runs: [number, number, number][] = [];
        for (const st of stretches) {
          const prev = runs[runs.length - 1];
          if (prev && prev[2] === st[2] && Math.abs(prev[1] - st[0]) < 0.6) prev[1] = st[1];
          else runs.push([...st]);
        }
        for (const [s0, s1, t] of runs) {
          if (s1 - s0 < 0.5 || t === 0) continue;
          const cuts = holes.filter((h) => h.b > s0 && h.a < s1).map((h) => ({ a: Math.max(h.a, s0) - s0, b: Math.min(h.b, s1) - s0, door: h.door, pisa: h.pisa, sashes: h.sashes }));
          this.addWall(e, s0, s1, t, cuts);
        }
        // skirting along the room side of the solid stretches (a wet room has none, as in the quote)
        if (bal || room.site.wet) continue;
        let at = 0;
        const at2 = (d: number) => ({ x: e.a.x + e.t.x * d, y: e.a.y + e.t.y * d });
        for (const h of holes.filter((x) => !x.sashes).sort((p, q) => p.a - q.a)) {
          if (h.a > at) this.skirtGroup.add(this.skirting(at2(at), at2(h.a), skirtMat, `${room.id}:${i}`));
          at = Math.max(at, h.b);
        }
        if (e.len > at) this.skirtGroup.add(this.skirting(at2(at), at2(e.len), skirtMat, `${room.id}:${i}`));
      }
    }
    // round a hole: an inner wall standing in the hole along each of its edges, skirting on the floor side
    for (const room of plan.rooms)
      for (const H of room.holes ?? [])
        H.forEach((_, i) => {
          const e = edgeGeom(H, i), next = edgeGeom(H, i + 1);
          const turn = e.t.x * next.t.y - e.t.y * next.t.x;
          const end = e.len + (turn > 0.5 ? plan.wallMm.inner : turn < -0.5 ? -plan.wallMm.inner : 0);
          this.addWall(e, 0, end, plan.wallMm.inner, []);
          this.skirtGroup.add(this.skirting(e.a, e.b, skirtMat));
        });
    // what the walls step down for (updateWalls): each room's floor, and which walls have only the ground
    // beyond them (no room, no other wall: a stub where a wall meets another's end is not an outer wall)
    const inRoom = (q: Pt, r: { poly: Polygon; holes?: Polygon[] }) => pointInPolygon(q, r.poly) && !(r.holes ?? []).some((h) => pointInPolygon(q, h));
    this.roomFloors = plan.rooms.map((r) => ({ poly: r.poly, holes: r.holes, floor: floorOf(r.poly, r.holes) }));
    for (const w of this.walls) {
      const off = w.T * 1000 + 40;
      const q = { x: w.p.x + w.n.x * off, y: w.p.y + w.n.y * off };
      w.outside = !plan.rooms.some((r) => inRoom(q, r)) && !this.footprint.some((f) => pointInPolygon(q, f));
    }
    this.wallsMoving = true;
    // the same walls as a 2D plan: one outline round all the blocks
    const ccw = (q: Polygon) => (signedArea(q) < 0 ? [...q].reverse() : q);
    const res = union(this.footprint.map((q) => toClip(ccw(q))), [], FillRule.NonZero).map(fromClip);
    const outers = res.filter((q) => signedArea(q) > 0), holes = res.filter((q) => signedArea(q) < 0);
    this.planWalls.set(nestHoles(outers, holes));
    this.outline = outers;
  }

  /** One run of wall along edge e from s0 to s1 mm, t mm thick on the outer side, with its openings (mm from s0). */
  /** (`pisa`: Pisa's door in that opening, on the wall's outer side (1) or its room side (-1); 0 none.) */
  private addWall(e: ReturnType<typeof edgeGeom>, s0: number, s1: number, t: number, openings: { a: number; b: number; door: boolean; pisa?: number; sashes?: number }[]) {
    const L = (s1 - s0) / 1000;
    if (L <= 0) return;
    // its footprint, the openings left out, for the walls drawn as a 2D plan
    const p = (s: number, k: number) => ({ x: e.a.x + e.t.x * s + e.normal.x * k, y: e.a.y + e.t.y * s + e.normal.y * k });
    let at = s0;
    for (const o of openings.filter((x) => !x.sashes).sort((u, v) => u.a - v.a)) {
      if (s0 + o.a > at) this.footprint.push([p(at, 0), p(s0 + o.a, 0), p(s0 + o.a, t), p(at, t)]);
      at = Math.max(at, s0 + o.b);
    }
    if (s1 > at) this.footprint.push([p(at, 0), p(s1, 0), p(s1, t), p(at, t)]);
    // walls stand on the workshop ground, not on the floor slab's top
    const y0 = -PLINTH_M;
    const cuts: WallCut[] = openings.map((o) =>
      o.sashes
        ? { a: (o.a + WINDOW_INSET_MM) / 1000, b: (o.b - WINDOW_INSET_MM) / 1000, bottom: WINDOW_SILL_MM / 1000 - y0, top: (WINDOW_SILL_MM + WINDOW_H_MM) / 1000 - y0 }
        : { a: o.a / 1000, b: o.b / 1000, top: o.pisa ? PISA_DOOR_H + 0.004 - y0 : o.door ? DOOR_H - y0 : Infinity },
    );
    const mid = (s0 + s1) / 2;
    const cx = e.a.x + e.t.x * mid + (e.normal.x * t) / 2, cy = e.a.y + e.t.y * mid + (e.normal.y * t) / 2;
    const T = t / 1000;
    const mesh = new THREE.Mesh(wallSolid(L, WALL_H - y0, T, cuts), [this.wallSide!, this.wallCap!]);
    mesh.position.set(cx / 1000, y0, -cy / 1000);
    mesh.rotation.y = Math.atan2(e.t.y, e.t.x);
    mesh.receiveShadow = true;
    this.wallGroup.add(mesh);
    // Pisa's door in each door out of the house, on the floor, flush with the wall's outer face; it goes with the wall
    // (hidden with it, and while the wall is lowered below it)
    const fixtures: THREE.Object3D[] = [];
    for (const o of openings)
      if (!DOOR_WINDOW_MODELS) break;
      else if (o.pisa) {
        const d = pisaProductModel('door', () => (this.dirty = true));
        d.position.set((o.a + o.b) / 2000 - L / 2, -y0, o.pisa * (T / 2 - PISA_DOOR_FRONT_M));
        if (o.pisa < 0) d.rotation.y = Math.PI;
        d.userData.need = PISA_DOOR_H - y0;
        mesh.add(d);
        fixtures.push(d);
      } else if (o.sashes) {
        // Pisa's window: its sashes side by side, a grille on the outside of the wall (Tai 2026-12-11: "it holds on
        // to the outer wall"), its plates on the wall's outer face, its lower inner bar at the hole's sill
        for (let k = 0; k < o.sashes; k++) {
          const w = pisaProductModel('win1', () => (this.dirty = true));
          w.position.set(o.a / 1000 + (k + 0.5) * (WINDOW_SASH_MM / 1000) - L / 2, WINDOW_SILL_MM / 1000 - WIN_SILL_AT_M - y0, T / 2 + WIN_PLATE_M);
          w.userData.need = (WINDOW_SILL_MM + WINDOW_H_MM) / 1000 - y0;
          mesh.add(w);
          fixtures.push(w);
        }
      }
    // the same wall standing whole, for the mirror, the probe and the sun's shadows, however the view shows this one
    const whole = new THREE.Mesh(mesh.geometry.clone(), mesh.material);
    whole.position.copy(mesh.position);
    whole.rotation.copy(mesh.rotation);
    whole.castShadow = true;
    whole.layers.set(UNSEEN);
    this.fullWalls.add(whole);
    const foot = (s: number) => ({ x: e.a.x + e.t.x * s, y: e.a.y + e.t.y * s });
    this.walls.push({ mesh, y0, y1: WALL_H, h: WALL_H, g: { goal: WALL_H * 1000, hold: null }, a: foot(s0), b: foot(s1), p: foot(mid), n: e.normal, outside: false, L, T, cuts, fixtures });
  }

  /**
   * Walls step out of the way like in a game, each piece on its own (wallCut.ts, Tai 2026-12-09): a piece
   * steps down when it hides some of the floor of the room the view looks at (the room under the spot the
   * camera turns round), only as far as that floor needs (Tai 2026-12-21), or to a low cut when it is an
   * outer wall the camera sees from outside; the rest stand, so the other rooms keep their walls. Down at
   * once, up only when clearly free and held a moment (nextGoal: no bouncing). Looking down from above, or
   * with the walls switched off, every wall is a low line. Heights ease towards their target; true while
   * moving or waiting to rise.
   */
  private updateWalls(everyRoom = false, own?: { poly: Polygon; walls: Set<number> }): boolean {
    if (!this.walls.length) return false;
    const cam = { x: this.camera.position.x * 1000, y: -this.camera.position.z * 1000 };
    const camH = this.camera.position.y * 1000;
    const tgt = { x: this.controls.target.x * 1000, y: -this.controls.target.z * 1000 };
    // a wall being tiled: its room is the one looked at, wherever the camera's own point lies
    const mine = this.faceView ? this.plan?.rooms.find((r) => r.id === this.picked[0].roomId)?.poly : undefined;
    const room = this.roomFloors.find((f) => f.poly === mine) ?? lookedAt(tgt, this.roomFloors);
    // (the whole room picked: the near walls still step down, or they would hide the far ones)
    const keep = new Set((this.faceView ? this.picked : []).flatMap((f) => piecesOf(f, this.walls).map((p) => p.wall)));
    const ownFloor = own && this.roomFloors.find((f) => f.poly === own.poly);
    const topDown = this.controls.getPolarAngle() < 0.35;
    const now = performance.now();
    // a still sets its walls at once (view() in shots): no easing, no waiting to rise
    const instant = this.wallClock < -1e8;
    const k = Math.min(1, (now - this.wallClock) / 140);
    this.wallClock = now;
    let moving = false;
    for (const [i, w] of this.walls.entries()) {
      const top = w.y1 * 1000;
      const seenOutside = w.outside && (cam.x - w.p.x) * w.n.x + (cam.y - w.p.y) * w.n.y > 50;
      const clear = (f: Floor) => clearHeight(w.a, w.b, top, cam, camH, f);
      // (the whole unit's still: out of the way of every room's floor, not just the one looked at)
      // (a room's still: the finish on its own walls is the picture: those step down only out of its own way)
      const wanted = !this.wallsUp ? WALL_DOWN_H * 1000 : keep.has(i) ? top : topDown || seenOutside ? WALL_CUT_H * 1000
        : ownFloor && own.walls.has(i) ? clear(ownFloor.floor)
        : everyRoom ? Math.min(top, ...this.roomFloors.map((f) => clear(f.floor)))
        : room ? clear(room.floor) : top;
      // (walls switched back on come straight up: the hold is for turning the view, not for the switch)
      w.g = instant || w.g.goal < WALL_CUT_H * 1000 ? { goal: wanted, hold: null } : nextGoal(w.g, wanted, top, now);
      if (w.g.hold) moving = true;
      const goal = w.g.goal / 1000;
      const h = Math.abs(goal - w.h) < 0.002 || reduceMotion() ? goal : w.h + (goal - w.h) * k;
      if (h !== w.h) moving = true;
      w.h = h;
      const shown = Math.min(h, w.y1) - w.y0;
      w.mesh.visible = shown > 0.001;
      if (w.mesh.visible && w.mesh.userData.shown !== shown) {
        w.mesh.geometry.dispose();
        w.mesh.geometry = wallSolid(w.L, shown, w.T, w.cuts);
        w.mesh.userData.shown = shown;
      }
      for (const f of w.fixtures) f.visible = shown >= f.userData.need - 0.01;
    }
    for (const c of this.wallCuts) {
      const w = this.walls[c.wall];
      c.top.constant = w ? Math.min(w.h, w.y1) : 0;
      c.mesh.visible = !!w && w.mesh.visible;
    }
    return moving;
  }

  /** The rooms of a plan: walls round each room with gaps for its openings, the slab under the floors, the things standing in the rooms. */
  setPlan(plan: Plan, groups: FloorGroup[]) {
    this.plan = plan;
    this.groups = groups;
    WALL_H = ceilingOf(plan) / 1000;
    const was = this.corners.map((c) => `${c.x},${c.y}`).join(' ');
    this.corners = plan.rooms.flatMap((r) => r.poly);
    if (this.planFit && this.fitted && this.corners.map((c) => `${c.x},${c.y}`).join(' ') !== was) this.setView(this.held?.mode);
    this.clear(this.roomGroup);
    this.clear(this.wallGroup);
    this.clear(this.fullWalls);
    this.clear(this.skirtGroup);
    if (this.picked.length) {
      const room = plan.rooms.find((r) => r.id === this.picked[0].roomId), on = new Set(this.picked.flatMap((f) => f.edges));
      this.picked = room ? wallFaces(plan, room).filter((f) => f.edges.some((e) => on.has(e))) : [];
      this.drawWallPick();
    }
    this.buildWalls(plan);
    this.layFeet();
    for (const room of plan.rooms) for (const o of room.obstacles) this.roomGroup.add(obstacleMesh(o, o.id === this.selected, !this.wallsUp, this.plaster(), stairStatus(room, o)));
    // a balcony's Pisa rail round its open sides (balcony.ts); it stands whether the walls do or not
    for (const room of plan.rooms) {
      const f = balconyFrame(plan, room.id);
      if (!f) continue;
      this.roomGroup.add(pisaRail({ kind: 'placed-balcony', rail: f.rail, origin: f.at(f.floor.origin), out: f.out }, railLoaded));
      // the sides with no rail are walls, the house's own going on out (unless a room stands there already)
      for (const w of f.floor.walls) this.wingWall(plan, f, w);
    }
    for (const room of plan.rooms.filter((r) => isBalcony(r) && !r.rail))
      for (const run of balconyRails(plan, room.id)) {
        // the rail's frame has the balcony on the right of the run: turn the run round if it is on the left
        const [a, b] = run.nodes, d = Math.hypot(b.x - a.x, b.y - a.y);
        const right = { x: (a.x + b.x) / 2 + ((b.y - a.y) / d) * 200, y: (a.y + b.y) / 2 - ((b.x - a.x) / d) * 200 };
        const nodes = pointInPolygon(right, room.poly) ? run.nodes : [...run.nodes].reverse();
        const rail: RailRun = { kind: 'balcony', nodes, closed: run.closed };
        this.roomGroup.add(pisaRail(rail, railLoaded));
      }
    // the floors' base: a slab with a light edge, like an architect's model on the workshop table;
    // a room left bare shows just the slab
    // the base is under the floors only; walls drawn as a plan lie flat on the ground beside it
    const ccwP = (q: Polygon) => (signedArea(q) < 0 ? [...q].reverse() : q);
    // a room not chosen yet on the tile step (no tile, not "not tiled") shows a plain light grey floor, so
    // the rooms left show at a glance, apart from a room left bare (the screed) (Tai 2026-12-09)
    const isOpen = (r: (typeof plan.rooms)[number]) => roomStatus(r) === 'open';
    const parts = [...groups.flatMap((g) => [g.region.outer, ...g.region.islands]), ...plan.rooms.filter((r) => !r.finish && !isOpen(r)).map((r) => r.poly)];
    const openParts = plan.rooms.filter(isOpen).map((r) => r.poly);
    // a room's holes go right through it: no slab there
    const voids = plan.rooms.flatMap((r) => r.holes ?? []).map((q) => toClip(ccwP(q)));
    const v2 = (p: Pt) => new THREE.Vector2(p.x / 1000, p.y / 1000);
    const slabOf = (polys: Polygon[], top: THREE.Material) => {
      const ps = polys.filter((q) => q.length >= 3);
      if (!ps.length) return;
      const joined = union(ps.map((q) => toClip(ccwP(q))), [], FillRule.NonZero);
      const baseRes = (voids.length ? difference(joined, voids, FillRule.NonZero) : joined).map(fromClip);
      const shapes = nestHoles(baseRes.filter((q) => signedArea(q) > 0), baseRes.filter((q) => signedArea(q) < 0)).map(({ outer, holes }) => {
        const s = new THREE.Shape(outer.map(v2));
        s.holes = holes.map((h) => new THREE.Path(h.map(v2)));
        return s;
      });
      // its edges rounded inside its outline (bevelOffset), so the floor and the walls still meet it where they did
      const slabGeo = new THREE.ExtrudeGeometry(shapes, {
        depth: PLINTH_M - 2 * EDGE_R,
        bevelEnabled: true,
        bevelThickness: EDGE_R,
        bevelSize: EDGE_R,
        bevelOffset: -EDGE_R,
        bevelSegments: 3,
        curveSegments: 12,
      });
      slabGeo.translate(0, 0, EDGE_R);
      slabGeo.rotateX(-Math.PI / 2);
      slabGeo.translate(0, -PLINTH_M, 0);
      const slab = new THREE.Mesh(slabGeo, [
        top,
        this.plaster(), // sides
      ]);
      slab.receiveShadow = true;
      slab.castShadow = true;
      this.roomGroup.add(slab);
    };
    // one slab under every floor (two slabs side by side showed a groove between their rounded edges); the
    // rooms not chosen yet get their grey as a sheet on it, pulled forward in depth (polygonOffset) rather
    // than lifted, so it stays under the door swings and lengths drawn 2 mm up
    slabOf([...parts, ...openParts], this.screed()); // screed under the tiles, and a bare room's floor
    const grey = new THREE.MeshStandardMaterial({ color: '#d3d8df', roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
    for (const r of plan.rooms.filter(isOpen)) {
      const shp = new THREE.Shape(ccwP(r.poly).map(v2));
      shp.holes = (r.holes ?? []).map((h) => new THREE.Path(ccwP(h).reverse().map(v2)));
      const geo = new THREE.ShapeGeometry(shp);
      geo.rotateX(-Math.PI / 2);
      const sheet = new THREE.Mesh(geo, grey);
      sheet.receiveShadow = true;
      this.roomGroup.add(sheet);
    }

    const b = bbox(this.corners.length ? this.corners : [{ x: 0, y: 0 }]);
    const cx = (b.minX + b.maxX) / 2000, cz = -(b.minY + b.maxY) / 2000;
    const span = Math.max(1, Math.max(b.maxX - b.minX, b.maxY - b.minY) / 1000);
    this.sun.target.position.set(cx, 0, cz);
    this.sun.position.copy(this.sun.target.position).addScaledVector(SUN_DIR, span * SUN_SPANS);
    this.heroSun.copy(this.sun.target.position).addScaledVector(HERO_SUN, span);
    const sc = this.sun.shadow.camera;
    // wide enough for the walls' shadows on the ground outside the rooms
    sc.left = sc.bottom = -span * SHADOW_HALF_W;
    sc.right = sc.top = span * SHADOW_HALF_W;
    sc.near = 0.1;
    sc.far = span * SHADOW_DEPTH;
    sc.updateProjectionMatrix();
    // inside: each room's downlights and the map of the rooms (a room reaching over its walls' thickness)
    // (the downlights' faces are not drawn into the floor's mirror: a few very bright pixels sampled over a
    // rough floor's wide blur came out speckled and flickered; their highlights are worked out in the light)
    setIndoors(plan, WALL_H, plan.wallMm.outer);
    // the ceiling at the walls' height, facing down: unseen by the view, seen by the floor's mirror and
    // the probe (plan y = -z: drawn mirrored, turned face down)
    for (const c of this.ceilingGroup.children) (c as THREE.Mesh).geometry.dispose();
    this.ceilingGroup.clear();
    for (const r of plan.rooms.filter((q) => !isBalcony(q))) {
      const s = new THREE.Shape(r.poly.map((p) => new THREE.Vector2(p.x / 1000, -p.y / 1000)));
      s.holes = (r.holes ?? []).map((h) => new THREE.Path(h.map((p) => new THREE.Vector2(p.x / 1000, -p.y / 1000))));
      const ceiling = new THREE.Mesh(new THREE.ShapeGeometry(s).rotateX(Math.PI / 2).translate(0, WALL_H, 0), this.plaster());
      ceiling.layers.set(UNSEEN);
      this.ceilingGroup.add(ceiling);
    }

    this.grid.place(cx, cz, span);
    this.drawSelection();
    this.probeChanged();
    this.dirty = true;
  }

  /** A balcony's side with no rail (rail/balcony.ts): a plastered wall from the house out, painted, for the picture only. */
  private wingWall(plan: Plan, f: BalconyFrame, w: { side: 'left' | 'right'; y0: number; y1: number }) {
    const T = plan.wallMm.inner, x = w.side === 'left' ? -T / 2 : f.floor.w + T / 2;
    const a = f.at({ x, y: w.y0 }), b = f.at({ x, y: w.y1 }), m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    // another room's wall stands there
    if (plan.rooms.some((r) => r.id !== f.room.id && pointInPolygon(f.at({ x: w.side === 'left' ? -T * 1.5 : f.floor.w + T * 1.5, y: (w.y0 + w.y1) / 2 }), r.poly))) return;
    const L = Math.hypot(b.x - a.x, b.y - a.y) / 1000;
    const mesh = new THREE.Mesh(planarUV(new RoundedBoxGeometry(L, WALL_H, T / 1000, 2, EDGE_R), PLASTER_M), this.plaster());
    mesh.position.set(m.x / 1000, WALL_H / 2, -m.y / 1000);
    mesh.rotation.y = Math.atan2(b.y - a.y, b.x - a.x);
    mesh.castShadow = mesh.receiveShadow = true;
    this.roomGroup.add(mesh);
  }

  /** The selected room's outline, drawn on its floor. */
  private drawSelection(grow = false) {
    // a plain edge round the picked room, lying on its floor
    const room = this.plan?.rooms.find((r) => r.id === this.selectedRoom);
    this.ann.setGlow(room ? ringsOf(room) : null, (this.roomTop.get(room?.id ?? '') ?? 0) + 0.004, grow);
    this.dirty = true;
  }
  private roomTop = new Map<string, number>();
  /** Each tiled room's product (for the arrows' colour over it). */
  private roomProduct = new Map<string, string>();

  /** Outline one room as selected (or none). */
  setSelectedRoom(id: string | null) {
    if (id === this.selectedRoom) return;
    this.selectedRoom = id;
    this.drawSelection(true);
    this.dirty = true;
    // the plan step frames the room picked: another room picked, the view goes to it
    if (this.planFit && this.fitted) this.setView(this.held?.mode);
  }

  /** Skirting along plan edge a->b on the room side (left of a->b): a strip 8 cm high, 12 mm off the wall, its edges rounded. */
  private skirting(a: Pt, b: Pt, mat: THREE.Material, wall?: string): THREE.Mesh {
    const L = Math.hypot(b.x - a.x, b.y - a.y) / 1000;
    const T = 0.012, H = 0.08;
    const m = new THREE.Mesh(new RoundedBoxGeometry(Math.max(L, 0.01), H, T, 2, 0.003), mat);
    const tx = (b.x - a.x) / 1000 / (L || 1), ty = (b.y - a.y) / 1000 / (L || 1);
    const mx = (a.x + b.x) / 2000 - ty * (T / 2), my = (a.y + b.y) / 2000 + tx * (T / 2);
    m.position.set(mx, H / 2, -my);
    m.rotation.y = Math.atan2(ty, tx);
    m.userData.wall = wall; // `<room>:<edge>` (setWallTiles)
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  /**
   * Plaster, painted (Tai 2026-12-09: "กำแพงต้องมีวัสดุปูนด้วย", then "ไม่ได้ให้มันดูเก่า … กำแพงปูนที่ดูเป็น
   * กำแพงปูนจริงๆ"): a wall plastered smooth and painted, as in a home: one even paint colour, no stains or
   * patches (the concrete's colour image read as old, peeling render); only the faintest trowel relief under
   * the paint (the screed's normals, a third as deep), a soft eggshell sheen. `tint` sets the colour (the
   * walls' cut tops). Faces need planarUV.
   */
  private plaster(tint = WALL_PAINT): THREE.MeshStandardMaterial {
    const mat = this.plasterMats.get(tint);
    if (mat) return mat;
    // the plaster's own surface (Tai 2026-12-09: Concrete016, ambientCG, CC0; walls and ceiling): its trowel
    // relief and the uneven sheen of a painted wall (its roughness picture, scaled to average PLASTER_ROUGH);
    // the colour stays the one even paint (its colour picture was not used: a wall must not look stained)
    const at = (f: string) => {
      const t = this.texture(`${import.meta.env.BASE_URL}textures/wall/plaster/${f}.jpg`, f === 'color', (img) => {
        // the roughness picture scaled to average PLASTER_ROUGH
        if (f === 'roughness') made.roughness = PLASTER_ROUGH / Math.max(0.02, FloorScene.average(img));
        this.dirty = true;
      });
      t.repeat.set(1 / PLASTER_PIC_M, 1 / PLASTER_PIC_M);
      return t;
    };
    // one even paint colour: the colour picture, even brought to the paint's brightness, came out blotchy (Tai 2026-12-09)
    const made = new THREE.MeshStandardMaterial({ color: tint, normalScale: new THREE.Vector2(PLASTER_RELIEF, PLASTER_RELIEF), roughness: PLASTER_ROUGH });
    made.normalMap = at('normal');
    made.roughnessMap = at('roughness');
    this.plasterMats.set(tint, made);
    return made;
  }
  private plasterMats = new Map<string, THREE.MeshStandardMaterial>();

  /** Grout's sand face (Concrete006, dyed near white; Tai 2026-12-09 "ยาแนวก็ควรมี texture"): UVs in metres, one image = GROUT_M. */
  private groutMaps() {
    const at = (f: string, c: boolean) => {
      const t = this.texture(`${import.meta.env.BASE_URL}textures/grout/sand/${f}.jpg`, c);
      t.repeat.set(1 / GROUT_M, 1 / GROUT_M);
      return t;
    };
    return { map: at('color', true), normalMap: at('normal', false), normalScale: new THREE.Vector2(1.5, 1.5), roughnessMap: at('roughness', false) };
  }

  /** The bare screed: Concrete024 (ambientCG, CC0) moved to the old plain #77746e. The slab's top UVs are in metres. */
  private screed(): THREE.MeshStandardMaterial {
    const at = (f: string, c: boolean) => {
      const t = this.texture(`${import.meta.env.BASE_URL}textures/screed/concrete/${f}.jpg`, c);
      t.repeat.set(1 / SCREED_M, 1 / SCREED_M);
      return t;
    };
    return new THREE.MeshStandardMaterial({ map: at('color', true), normalMap: at('normal', false), roughnessMap: at('roughness', false), roughness: 1 });
  }

  /** A material image, loaded once and kept while the page is open (switching products back is instant). */
  private texture(url: string, color: boolean, onReady?: (img: CanvasImageSource) => void): THREE.Texture {
    let t = this.textures.get(url);
    if (t?.image) onReady?.(t.image as CanvasImageSource);
    else if (onReady) this.waiting.set(url, [...(this.waiting.get(url) ?? []), onReady]);
    if (!t) {
      t = new THREE.TextureLoader().load(url, (loaded) => {
        this.probeChanged();
        this.dirty = true;
        for (const f of this.waiting.get(url) ?? []) f(loaded.image as CanvasImageSource);
        this.waiting.delete(url);
      });
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      t.userData.keep = true;
      this.textures.set(url, t);
    }
    return t;
  }
  private textures = new Map<string, THREE.Texture>();
  private waiting = new Map<string, ((img: CanvasImageSource) => void)[]>();

  /** A data picture's average value, 0..1 (its red: a grey picture such as roughness), from a 16 x 16 sample. */
  private static average(img: CanvasImageSource): number {
    const c = document.createElement('canvas');
    c.width = c.height = 16;
    const g = c.getContext('2d')!;
    g.drawImage(img, 0, 0, 16, 16);
    const d = g.getImageData(0, 0, 16, 16).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += d[i];
    return sum / (d.length / 4) / 255;
  }

  /** Linear brightness of a picture's average colour (a 16 x 16 sample is plenty). */
  private static brightness(img: CanvasImageSource): number {
    const c = document.createElement('canvas');
    c.width = c.height = 16;
    const g = c.getContext('2d')!;
    g.drawImage(img, 0, 0, 16, 16);
    const d = g.getImageData(0, 0, 16, 16).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += 0.2126 * linearOf(d[i]) + 0.7152 * linearOf(d[i + 1]) + 0.0722 * linearOf(d[i + 2]);
    return sum / (d.length / 4);
  }
  private metered = new Map<string, number>();
  private static canvasOf(rgba: Uint8ClampedArray, w: number, h: number): HTMLCanvasElement {
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
    c.getContext('2d')!.putImageData(new ImageData(rgba as Uint8ClampedArray<ArrayBuffer>, w, h), 0, 0);
    return c;
  }

  /** A face's pixels as a texture, set up as a canvas texture would be (same picture on the floor). */
  private faceTexture(rgba: Uint8ClampedArray, w: number, h: number, color: boolean): THREE.Texture {
    const t = new THREE.DataTexture(rgba, w, h);
    t.flipY = true;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    if (color) {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    }
    t.needsUpdate = true;
    return t;
  }

  /** Expose for the product on the floor (once its picture is known). */
  private meter(p: Product, done?: () => void) {
    const set = (albedo: number) => {
      this.metered.set(p.id, albedo);
      done?.();
      if (this.product === p.id) {
        this.renderer.toneMappingExposure = exposureFor(albedo) * ROOM_EXPOSURE;
        this.dirty = true;
      }
    };
    const known = this.metered.get(p.id);
    if (known !== undefined) return set(known);
    if (!p.maps && p.materialType === 'wall-coat') {
      const c = new THREE.Color(p.texture.kind === 'wood' ? p.texture.light : p.texture.base);
      return set(0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b);
    }
    if (!p.maps) return requestFacePixels(p, 0, (px) => set(FloorScene.brightness(FloorScene.canvasOf(px.color, px.w, px.h))));
    this.texture(p.maps.color, true, (img) => set(FloorScene.brightness(img)));
  }
  private product = '';

  /** Lays every floor, metering the exposure on the largest one. */
  setFloors(items: { group: FloorGroup; layout: Layout; product: Product; groutHex: string }[], showCuts: boolean, stairs: { floor: StairFloor; layouts: Layout[]; product: Product; groutHex: string }[] = []) {
    this.clear(this.floorGroup);
    this.clear(this.cutGroup);
    this.clear(this.aoGroup);
    const main = items.reduce<(typeof items)[number] | null>((m, it) => (!m || it.group.region.areaMm2 > m.group.region.areaMm2 ? it : m), null);
    if (main) {
      this.product = main.product.id;
      this.meter(main.product);
    }
    const top = new Map<string, number>();
    const floorOf = new Map<string, string>();
    this.mirrorY = null;
    // every product metered, not only the largest: the quote's detail pictures take each one's own
    for (const it of items) this.meter(it.product);
    for (const it of items) {
      this.addTiles(it.group.region, it.layout, it.product, it.groutHex, showCuts);
      for (const id of it.group.roomIds) {
        top.set(id, it.product.thicknessMm / 1000);
        floorOf.set(id, it.product.id);
      }
    }
    // a stair's treads and landings: each step's tiles on its concrete, laid as the quote counts them
    for (const s of stairs) {
      this.meter(s.product);
      const lift = new Map<Piece, number>();
      s.layouts.forEach((l, k) => l.pieces.forEach((pc) => lift.set(pc, s.floor.steps[k].baseMm / 1000)));
      const grout = s.floor.steps.map((st) => ({ region: st.region, lift: st.baseMm / 1000 }));
      this.addTiles(s.floor.steps[0].region, mergedLayout(s.layouts), s.product, s.groutHex, false, { liftOf: (pc) => lift.get(pc) ?? 0, grout });
    }
    this.roomTop = top;
    this.roomProduct = floorOf;
    this.drawSelection();
    // soft shading where the walls and the things in each room meet its floor
    for (const room of this.plan?.rooms ?? []) {
      const y = (top.get(room.id) ?? 0) + 0.0008;
      const n = room.poly.length;
      const doors: Door[] = this.gapsOf(room.id).filter((g) => g.opening.kind !== 'window').map((g) => ({ id: g.opening.id, edge: g.edge, offsetMm: g.offsetMm, widthMm: g.widthMm, otherFloor: false }));
      // a balcony's open sides have no wall to shade the floor (its rail's own shadow does)
      const wallEdges = (isBalcony(room) ? [] : wallSpans(room.poly, doors)).flatMap((spans) =>
        spans.map((sp): [Pt, Pt] => {
          const a = room.poly[sp.wall], b = room.poly[(sp.wall + 1) % n];
          const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
          const at = (d: number) => ({ x: a.x + ((b.x - a.x) * d) / L, y: a.y + ((b.y - a.y) * d) / L });
          return [at(sp.from), at(sp.to)];
        }),
      );
      const wallShade = contactShade(wallEdges, 260, y, 0.2);
      if (wallShade) this.aoGroup.add(wallShade);
      const around = room.obstacles.flatMap((o): [Pt, Pt][] => {
        // edges going clockwise, so the shading falls outside the obstacle
        const ring: Pt[] = stairOf(o)
          ? [...obstaclePath(o)].reverse() // a stair's own outline (an L is not its box)
          : o.kind === 'column-round'
            ? Array.from({ length: 20 }, (_, k) => {
                const ang = (-k / 20) * Math.PI * 2;
                return { x: o.x + o.w / 2 + (Math.cos(ang) * o.w) / 2, y: o.y + o.d / 2 + (Math.sin(ang) * o.d) / 2 };
              })
            : [{ x: o.x, y: o.y }, { x: o.x, y: o.y + o.d }, { x: o.x + o.w, y: o.y + o.d }, { x: o.x + o.w, y: o.y }];
        return ring.map((q, k) => [q, ring[(k + 1) % ring.length]]);
      });
      const obstacleShade = contactShade(around, 160, y, 0.16);
      if (obstacleShade) this.floorGroup.add(obstacleShade);
    }
    this.probeChanged();
    this.dirty = true;
  }

  /** Every floor mirrors the room (reflection.ts): a polished one sharp, a matte one blurred by its roughness. */
  private mirror(mat: THREE.MeshStandardMaterial, p: Product) {
    if (!this.halfFloat) return;
    this.reflection.apply(mat);
    this.mirrorY = Math.max(this.mirrorY ?? -Infinity, p.thicknessMm / 1000);
  }

  /**
   * The pieces as solid tiles, lying flat as they were laid (x, y in the plane, their faces up z, m): one merged
   * geometry for real material images (each tile reads its own part of the image), or one per printed face for
   * faces drawn in code. `liftOf`: how far each piece stands off the plane (a stair's steps).
   */
  private tileGeometries(layout: Layout, p: Product, liftOf?: (pc: Piece) => number): (THREE.BufferGeometry | null)[] {
    const t = p.thicknessMm / 1000;
    const L = p.tile.lengthMm, W = p.tile.widthMm;
    // a tile's edge is rounded (two steps), wide enough to catch the light along every joint (Tai 2026-12-09)
    // (an upholstered panel's is its padding, rounded right over)
    const soft = p.relief?.kind === 'soft' ? p.relief.softMm / 1000 : 0;
    const bevel = soft || Math.min(p.rectified ? 0.0015 : 0.0025, t / 3);
    const real = p.maps;
    const byFace: THREE.BufferGeometry[][] = Array.from({ length: real ? 1 : p.faces }, () => []);
    for (const piece of layout.pieces) {
      if (cleanPolygon(piece.poly).length < 3) continue;
      const face = real ? 0 : piece.key % p.faces;
      const flip = ((piece.key >>> 7) & 1) === 1;
      const toUV = (x: number, y: number) => {
        const l = rotate({ x: x * 1000 - piece.cx, y: y * 1000 - piece.cy }, -piece.rotDeg);
        if (real) return new THREE.Vector2(...surfaceUV(l, p.tile, real.sizeMm, piece.key));
        const u = (l.x + L / 2) / L, v = (l.y + W / 2) / W;
        return flip ? new THREE.Vector2(1 - u, 1 - v) : new THREE.Vector2(u, v);
      };
      const g = new THREE.ExtrudeGeometry(pieceShapes(piece), {
        depth: t - bevel * 2,
        bevelEnabled: true,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelOffset: -bevel,
        bevelSegments: soft ? 8 : 2,
        curveSegments: 1,
        UVGenerator: {
          generateTopUV: (_g, v, a, b, c) => [a, b, c].map((i) => toUV(v[i * 3], v[i * 3 + 1])),
          generateSideWallUV: (_g, v, a, b, c, d) => [a, b, c, d].map((i) => toUV(v[i * 3], v[i * 3 + 1])),
        },
      });
      g.translate(0, 0, bevel + (liftOf?.(piece) ?? 0));
      byFace[face].push(g);
    }
    return byFace.map((list) => {
      if (!list.length) return null;
      const merged = mergeGeometries(list);
      for (const g of list) g.dispose();
      return merged;
    });
  }

  /** A board's colour in the shade of its grooves. */
  private static darker(p: Product): string {
    return `#${new THREE.Color(p.texture.kind === 'wood' ? p.texture.dark : p.texture.base).multiplyScalar(0.45).getHexString()}`;
  }

  /** A slatted board's ribs, each reading its own part of the material along its grain. */
  private ribGeometry(layout: Layout, p: Product, r: Extract<Relief, { kind: 'ribs' }>): THREE.BufferGeometry | null {
    const depth = (p.thicknessMm - r.baseMm) / 1000, bevel = 0.0022, size = p.maps?.sizeMm, W = p.tile.widthMm;
    const all = layout.pieces.flatMap((piece) =>
      ribsOf(piece, p.tile, r.count, r.gapMm).flatMap(({ outer, holes, rib }) => {
        const shape = new THREE.Shape(cleanPolygon(outer).map((q) => new THREE.Vector2(q.x / 1000, q.y / 1000)));
        if (cleanPolygon(outer).length < 3) return [];
        shape.holes = holes.map((h) => new THREE.Path(cleanPolygon(h).map((q) => new THREE.Vector2(q.x / 1000, q.y / 1000))));
        const at = (x: number, y: number) => {
          const l = rotate({ x: x * 1000 - piece.cx, y: y * 1000 - piece.cy }, -piece.rotDeg);
          // no material picture: its photo, or what is drawn for it, shows the board's width, each rib its own part of
          // it, and runs on along the board (from another place on each). A photo is of the board standing up
          return size ? new THREE.Vector2(...surfaceUV(l, p.tile, size, piece.key * 31 + rib)) : (([along, across]) => (p.faceImages?.length ? new THREE.Vector2(across, along) : new THREE.Vector2(along, across)))([l.x / W + (piece.key % 17) * 0.37, (l.y + W / 2) / W]);
        };
        const g = new THREE.ExtrudeGeometry(shape, {
          depth: depth - bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 1,
          UVGenerator: {
            generateTopUV: (_g, v, a, b, c) => [a, b, c].map((i) => at(v[i * 3], v[i * 3 + 1])),
            generateSideWallUV: (_g, v, a, b, c, d) => [a, b, c, d].map((i) => at(v[i * 3], v[i * 3 + 1])),
          },
        });
        return [g];
      }),
    );
    if (!all.length) return null;
    const merged = mergeGeometries(all);
    for (const g of all) g.dispose();
    return merged;
  }

  /** `n` materials for one face of a tile (a wall's pieces are each cut off at their own height, so each has its own). */
  private tileMaterials(p: Product, face: number, n = 1): THREE.MeshStandardMaterial[] {
    const real = p.maps;
    if (real) {
      // As rough as its finish says, the same scale as every other floor (Tai 2026-12-09: "every material
      // meets the same physics"): the scanned roughness picture keeps its pattern but is scaled so it
      // averages ROUGHNESS[finish]. It was finish x 1.4 x the picture, which left a structured teak at 0.33
      // (varnished wood: each downlight a big bright blot on it) and a gloss stone at 0.03 (a mirror).
      return Array.from({ length: n }, () => {
        const mat = new THREE.MeshStandardMaterial({
          map: this.texture(real.color, true),
          normalMap: this.texture(real.normal, false),
          normalScale: new THREE.Vector2(NORMAL_SCALE_REAL[p.finish], NORMAL_SCALE_REAL[p.finish]),
          roughness: ROUGHNESS[p.finish],
        });
        mat.roughnessMap = this.texture(real.roughness, false, (img) => {
          // may well be over 1 (the shader keeps each pixel's roughness to 1 itself)
          mat.roughness = ROUGHNESS[p.finish] / Math.max(0.02, FloorScene.average(img));
          this.dirty = true;
        });
        return mat;
      });
    }
    // the face is drawn in a worker: the tiles show the product's plain colour until it comes
    const mats = Array.from({ length: n }, () => new THREE.MeshStandardMaterial({
      color: p.texture.kind === 'wood' ? p.texture.light : p.texture.base,
      normalScale: new THREE.Vector2(NORMAL_SCALE[p.finish], NORMAL_SCALE[p.finish]),
      roughness: ROUGHNESS[p.finish],
    }));
    // a colour and nothing more: no picture to wait for
    if (p.materialType === 'wall-coat') return mats;
    const wrap = wallKindOf(p) === 'roll' ? THREE.RepeatWrapping : THREE.MirroredRepeatWrapping;
    let gone = false;
    for (const m of mats) m.addEventListener('dispose', () => (gone = true));
    requestFacePixels(p, face, (px: FacePixels) => {
      if (gone) return; // laid again meanwhile: these materials are gone
      const map = this.faceTexture(px.color, px.w, px.h, true), normal = this.faceTexture(px.normal, px.w, px.h, false);
      // it covers more than one picture's worth: a wallpaper's repeats edge to edge, a material's is turned over at
      // each edge so that none shows
      if (seamless(p)) for (const t of [map, normal]) (t.wrapS = wrap), (t.wrapT = wrap);
      for (const mat of mats) {
        mat.map = map;
        mat.normalMap = normal;
        mat.color.set('#ffffff');
        mat.needsUpdate = true;
      }
      this.probeChanged();
      this.dirty = true;
    });
    return mats;
  }

  /** The bed of grout seen in the joints: pushed back in depth (it sits 1.2 mm under the tile tops and must never show through them), a sand face (grout/sand, near white) in the grout colour picked. */
  private groutMaterial(hex: string) {
    return new THREE.MeshStandardMaterial({ color: hex, ...this.groutMaps(), roughness: 1, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 });
  }

  /** The cut pieces coloured over the tiles (amber, slivers red), in the plane they were laid in. */
  private cutMarks(layout: Layout): THREE.Mesh[] {
    const cut = layout.pieces.filter((q) => q.kind === 'cut');
    const mk = (pieces: typeof cut, color: string) =>
      pieces.length
        ? [new THREE.Mesh(mergeGeometries(pieces.map((q) => new THREE.ShapeGeometry(pieceShapes(q)))), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }))]
        : [];
    return [...mk(cut.filter((q) => !q.sliver), '#f59e0b'), ...mk(cut.filter((q) => q.sliver), '#dc2626')];
  }

  /**
   * One floor's tiles, grout and (when asked) its cut pieces. `steps`: tiles up on a stair's steps, each
   * piece raised by its step's height (m), the grout under each step's tiles; not in the floor's mirror
   * (it mirrors at the floor's height).
   */
  private addTiles(region: FloorRegion, layout: Layout, p: Product, groutHex: string, showCuts: boolean, steps?: { liftOf: (pc: Piece) => number; grout: { region: FloorRegion; lift: number }[] }) {
    const t = p.thicknessMm / 1000;
    const groutShape = (r: FloorRegion, lift: number) => new THREE.ShapeGeometry(regionShapes(r)).rotateX(-Math.PI / 2).translate(0, lift, 0);
    const grout = new THREE.Mesh(steps ? mergeGeometries(steps.grout.map((s) => groutShape(s.region, s.lift))) : groutShape(region, 0), this.groutMaterial(groutHex));
    grout.position.y = t - 0.0012;
    grout.receiveShadow = true;
    this.floorGroup.add(grout);
    this.tileGeometries(layout, p, steps?.liftOf).forEach((g, face) => {
      if (!g) return;
      g.rotateX(-Math.PI / 2);
      const [mat] = this.tileMaterials(p, face);
      if (!steps) this.mirror(mat, p);
      const mesh = new THREE.Mesh(g, mat);
      mesh.receiveShadow = true;
      this.floorGroup.add(mesh);
    });
    if (showCuts)
      for (const m of this.cutMarks(layout)) {
        m.geometry.rotateX(-Math.PI / 2);
        m.position.y = t + 0.002;
        this.cutGroup.add(m);
      }
  }

  /**
   * The tiled walls (spec 2026-12-19): each wall's tiles laid flat as the quote counts them, stood up on it.
   * A wall is one or more solid pieces that step out of the camera's way on their own (updateWalls), so its
   * tiles are drawn once for each, cut off at that piece's ends and at the height it stands now. The mirror,
   * the probe and the shadows see them whole, as they see the walls.
   */
  setWallTiles(items: WallItem[], showCuts: boolean) {
    this.clear(this.wallTiles);
    this.clear(this.fullTiles);
    this.wallCuts = [];
    for (const it of items) {
      const { face, region } = it.part;
      const t = it.product.thicknessMm / 1000;
      this.meter(it.product);
      const at = faceMatrix(face);
      const on = piecesOf(face, this.walls);
      const put = (g: THREE.BufferGeometry, mats: THREE.Material[], lift: number) => {
        const stand = (mat: THREE.Material, group: THREE.Group) => {
          const m = new THREE.Mesh(g, mat);
          m.applyMatrix4(at);
          m.translateZ(lift);
          m.receiveShadow = true;
          group.add(m);
          return m;
        };
        on.forEach((pc, i) => {
          const planes = cutPlanes(face, pc);
          mats[i].clippingPlanes = planes;
          const mesh = stand(mats[i], this.wallTiles);
          this.wallCuts.push({ mesh, wall: pc.wall, top: planes[0] });
        });
        const whole = mats[on.length];
        if (whole) stand(whole, this.fullTiles).layers.set(UNSEEN);
      };
      const n = on.length + 1;
      const kind = wallKindOf(it.product);
      // a plain board with no material picture is one rib as wide as it is: its photo runs on along it just the same
      const relief: Relief | undefined = it.product.relief ?? (kind === 'slat' && !it.product.maps ? { kind: 'ribs', count: 1, gapMm: 0, baseMm: 1 } : undefined);
      const flat = () => new THREE.ShapeGeometry(regionShapes(region));
      if (isSkin(kind)) {
        // wallpaper and paint: one skin over the wall, its picture running on across it from the left end and the
        // floor (a roll is as wide as its picture, so the strips meet in pattern)
        const g = flat(), pos = g.getAttribute('position'), uv = g.getAttribute('uv'), size = (it.product.maps?.sizeMm ?? photoShape(it.product)?.widthMm ?? 1000) / 1000;
        for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / size, pos.getY(i) / size);
        put(g, this.tileMaterials(it.product, 0, n), 0.001);
      } else if (relief?.kind === 'ribs') {
        // slats: their back over the whole wall, the ribs standing on it
        const base = relief.baseMm / 1000;
        const back = relief.baseHex ?? (it.product.maps ? undefined : FloorScene.darker(it.product));
        const backs = back ? Array.from({ length: n }, () => new THREE.MeshStandardMaterial({ color: back, roughness: 0.95 })) : this.tileMaterials(it.product, 0, n);
        put(flat(), backs, base);
        const g = this.ribGeometry(it.layout, it.product, relief);
        if (g) put(g, this.tileMaterials(it.product, 0, n), base);
      } else {
        put(flat(), Array.from({ length: n }, () => this.groutMaterial(it.groutHex)), Math.max(0.0008, t - 0.0012));
        this.tileGeometries(it.layout, it.product).forEach((g, f) => g && put(g, this.tileMaterials(it.product, f, n), 0));
      }
      if (showCuts) for (const m of this.cutMarks(it.layout)) put(m.geometry, on.map(() => (m.material as THREE.Material).clone()), t + 0.002);
    }
    // no skirting on a wall tiled from the floor, as the quote has none there
    // (wallpaper and paint go down behind it)
    this.tiledFeet = new Set(items.filter((it) => it.part.band.from < 1 && !isSkin(wallKindOf(it.product))).flatMap((it) => it.part.face.edges.map((e) => `${it.part.face.roomId}:${e}`)));
    this.layFeet();
    if (!this.groups.length && items.length) {
      const main = items.reduce((m, it) => (it.part.region.areaMm2 > m.part.region.areaMm2 ? it : m));
      this.product = main.product.id;
      this.meter(main.product);
    }
    this.wallsMoving = true;
    this.probeChanged();
    this.dirty = true;
  }
  /** Walls tiled from the floor, `<room>:<edge>`: no skirting on them (the walls are built again now and then with the same tiles on). */
  private tiledFeet = new Set<string>();
  private layFeet() {
    for (const m of this.skirtGroup.children) m.visible = !this.tiledFeet.has(m.userData.wall as string);
  }
  private wallTiles = new THREE.Group();
  private fullTiles = new THREE.Group();
  /** Each wall's tiles on one piece of it (an index into `walls`), and the plane that cuts them off at the height it stands. */
  private wallCuts: { mesh: THREE.Mesh; wall: number; top: THREE.Plane }[] = [];

  /**
   * The walls picked on the wall step, framed in amber (`frame`). `face`: one wall, kept standing, the camera turned to
   * look straight at it from inside the room; else the whole room, seen as the step sees it.
   */
  setWallPick(pick: { roomId: string; edges: number[]; face: boolean; frame: boolean; spanM?: number } | null) {
    const { roomId, edges, face, frame, spanM = 0 } = pick ?? { roomId: null, edges: [] as number[], face: false, frame: false };
    this.wallSpan = spanM;
    const key = `${roomId}:${edges.join()}:${face}:${spanM}`, turn = key !== this.pickKey;
    this.pickKey = key;
    this.framed = frame;
    const room = this.plan?.rooms.find((r) => r.id === roomId);
    this.picked = room && this.plan ? wallFaces(this.plan, room).filter((f) => f.edges.some((e) => edges.includes(e))) : [];
    this.faceView = face && this.picked.length === 1;
    this.drawWallPick();
    this.wallsMoving = true;
    this.dirty = true;
    // straight at one wall; the whole room, into it from above
    if (turn && this.picked.length && this.fitted) this.setView('room');
  }
  private pickKey = '';
  /** The picked walls' amber frame is drawn (while their tile is being chosen). */
  private framed = false;
  /** How much of the picked wall's width fills the view (m, from its middle; 0: all of it): close enough to read a pattern. */
  private wallSpan = 0;
  private picked: WallFace[] = [];
  private faceView = false;
  private wallPick = new THREE.Group();
  private drawWallPick() {
    this.clear(this.wallPick);
    if (!this.framed) return;
    const W = 0.03, off = 0.02;
    for (const f of this.picked) {
      const L = f.len / 1000, H = WALL_H;
      const bar = (w: number, h: number, x: number, y: number) => new THREE.PlaneGeometry(w, h).translate(x, y, off);
      const g = mergeGeometries([bar(L, W, L / 2, W / 2), bar(L, W, L / 2, H - W / 2), bar(W, H, W / 2, H / 2), bar(W, H, L - W / 2, H / 2)]);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: AMBER, toneMapped: false }));
      m.applyMatrix4(faceMatrix(f));
      this.wallPick.add(m);
    }
  }

  /** The wall under the finger, seen from inside a room and nearer than anything else there; none, null. */
  pickWall(clientX: number, clientY: number): { roomId: string; edge: number } | null {
    if (!this.wallsUp || !this.plan) return null;
    const ray = this.ray(clientX, clientY);
    const stands = ray.intersectObjects(this.walls.filter((w) => w.mesh.visible).map((w) => w.mesh), false)[0];
    if (!stands?.face) return null;
    const thing = ray.intersectObjects(this.roomGroup.children, true).find((h) => h.object.userData.obstacleId);
    if (thing && thing.distance < stands.distance) return null;
    const n = stands.face.normal.clone().transformDirection(stands.object.matrixWorld);
    const q = { x: stands.point.x * 1000, y: -stands.point.z * 1000 };
    for (const room of this.plan.rooms)
      for (const f of wallFaces(this.plan, room)) {
        // the side of the wall that faces this room
        if (n.x * -f.normal.x + -n.z * -f.normal.y < 0.9) continue;
        const off = (q.x - f.a.x) * f.normal.x + (q.y - f.a.y) * f.normal.y, s = (q.x - f.a.x) * f.t.x + (q.y - f.a.y) * f.t.y;
        if (Math.abs(off) < 8 && s > -1 && s < f.len + 1) return { roomId: room.id, edge: f.edges[0] };
      }
    return null;
  }

  /** Bars and sheets covering the top and bottom of the view, in CSS pixels. The next fit keeps the floor between them. */
  /**
   * The bars and sheets over the view, measured after they have drawn. A view the app fitted (not
   * since moved by the person) is fitted again to the band they leave: the view is often asked for in
   * the same moment a sheet opens or closes, and was fitted to the old band (Tai 2026-12-08: back from
   * the price sheet, the room sat small and high in the band a 446 px sheet had left, the sheet long gone).
   */
  setInsets(insets: Insets) {
    const d = Math.max(Math.abs(insets.top - this.insets.top), Math.abs(insets.bottom - this.insets.bottom));
    this.insets = insets;
    if (d && this.held && !(this.steady && d < SHEET_LINES_PX)) this.setView(this.held.mode);
  }
  /** While set, a sheet a line or two taller or shorter leaves the view where it is (the pattern step: a pattern tapped brings or takes a warning). */
  private steady = false;
  setSteady(on: boolean) {
    this.steady = on;
  }
  /** The view the app last fitted, while the person has not moved it since (mode undefined: the direction it had). */
  private held: { mode?: ViewMode } | null = null;
  /** The room the view is fitted to in place of the whole plan (the tile step: the room being chosen for), or none. */
  private focus: string | null = null;

  /**
   * Fit the view to one room, not the whole plan (Tai 2026-12-10: on the tile step the room being worked on
   * should be big, not the whole unit). Another room (the next one, a room tapped) is fitted at once, from the
   * direction the view has; null (leaving the step): the whole plan again.
   */
  setFocus(id: string | null, spanM = 0) {
    if (id === this.focus && spanM === this.focusSpan) return;
    this.focus = id;
    this.focusSpan = spanM;
    if (this.fitted) this.setView(this.held?.mode);
  }
  /** With a room in focus, how many metres of its floor fill the view (0: the whole room): the pattern step. */
  private focusSpan = 0;

  /**
   * The plan step's own fitting (on while the rooms may be reshaped and no finger is dragging): the room picked centred
   * with PLAN_FREE round it, fitted again whenever a room changes shape (let go, undo, typed, added, taken away) or
   * another room is picked, from
   * the direction the app last chose, or the person's if they turned it since. Turned on: fitted at once (a drag let
   * go with nothing changed still comes back to the middle).
   */
  private planFit = false;
  setPlanFit(on: boolean) {
    const was = this.planFit;
    this.planFit = on;
    if (on && !was && this.fitted) this.setView(this.held?.mode);
  }

  /** Show the whole floor from a preset direction, or (no mode) from where the camera looks now. */
  setView(mode?: ViewMode) {
    const h = this.host.clientHeight, w = this.host.clientWidth;
    if (!w || !h || !this.corners.length) return;
    this.held = { mode };
    let dir = mode ? VIEW_DIR[mode] : this.camera.position.clone().sub(this.controls.target).normalize();
    if (!Number.isFinite(dir.x) || dir.lengthSq() < 0.5) dir = VIEW_DIR.room;
    const opts = { fovDeg: this.camera.fov, aspect: w / h, heightPx: h, dir, insets: this.insets };
    // the arrows sit a set number of pixels outside the walls all round: keep that many pixels free at
    // the screen's edges; with no arrows (the tile step, a sheet up) only a little, so the floor being
    // tried on stays big (Tai 2026-12-08)
    const arrows = this.handles.length > 0, marks = arrows || this.ann.hasMarks();
    const px = arrows ? OVERLAY_PX.arrows : marks ? OVERLAY_PX.marks : 0;
    const whole = fitView(bbox(this.corners), {
      ...opts,
      marginM: marks ? 0.25 : 0.6,
      padPx: px ? { left: px, bottom: px, right: px, top: px } : undefined,
    });
    // the plan step: the room picked, its arrows, then PLAN_FREE of the band free past them on every side
    const picked = this.planFit ? this.plan?.rooms.find((r) => r.id === this.selectedRoom) : undefined;
    const top = Math.min(this.insets.top, h * 0.4), band = h - top - Math.min(this.insets.bottom, h * 0.6);
    const free = (n: number) => px + Math.round(n * PLAN_FREE);
    const side = Math.max(free(w), PLAN_SIDE_TOOLS_PX);
    // below: the usual room, or what a bottom edge's joystick needs to clear the undo row, whichever is more (not both
    // added: Tai 2026-12-12, that zoomed a long room out further than it needed)
    const pad = { left: side, right: side, top: free(band), bottom: Math.max(free(band), PLAN_GRIP_BELOW_PX + PLAN_UNDO_PX) };
    const planned = picked ? fitView(bbox(picked.poly), { ...opts, marginM: 0, padPx: pad }) : whole;
    // one room in focus: that room fills the band, its walls just inside the edges
    const room = this.focus ? this.plan?.rooms.find((r) => r.id === this.focus) : undefined;
    let f = !room ? planned
      : this.focusSpan ? fitView(floorPatch(room.poly, this.focusSpan * 1000), { ...opts, marginM: 0.1 })
      : this.tall ? fitView(bbox(room.poly), { ...opts, marginM: 0, solid: this.roomSolid(room.poly) })
      : fitView(bbox(room.poly), { ...opts, marginM: FOCUS_MARGIN_M });
    // a wall being tiled: straight at it from inside its room, a little from above, the whole of it in the band
    const wall = this.faceView && mode !== 'top' ? this.picked[0] : undefined;
    if (wall) f = this.fitWall(wall, opts);
    const to = { p: f.position, t: f.target, o: f.offsetY };
    // zoom out at most to 3x the whole-plan view: further, the plan is a dot
    this.controls.maxDistance = whole.position.distanceTo(whole.target) * 3;
    this.controls.minDistance = 0.8;
    if (!this.fitted || reduceMotion()) {
      this.fitted = true;
      this.tween = null;
      this.apply(to);
      return;
    }
    this.tween = { from: { p: this.camera.position.clone(), t: this.controls.target.clone(), o: this.offsetY }, to, t0: performance.now(), ms: picked && !room ? PLAN_CAMERA_MS : undefined };
    this.dirty = true;
  }

  /** The wall steps: a room in focus is fitted with its walls, not its floor alone (they ran up under the step pill). */
  setTall(on: boolean) {
    if (on === this.tall) return;
    this.tall = on;
    if (this.fitted && this.focus) this.setView(this.held?.mode);
  }
  private tall = false;
  private roomSolid(poly: Polygon) {
    const b = bbox(poly), M = 250;
    const at = (x: number, y: number, h: number) => new THREE.Vector3(x / 1000, h, -y / 1000);
    const corners = [[b.minX - M, b.minY - M], [b.maxX + M, b.minY - M], [b.maxX + M, b.maxY + M], [b.minX - M, b.maxY + M]];
    return { points: corners.flatMap(([x, y]) => [at(x, y, 0), at(x, y, WALL_H)]), at: at((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, WALL_H / 4) };
  }

  /** The camera that shows a wall whole, from inside its room. */
  private fitWall(wall: WallFace, opts: { fovDeg: number; aspect: number; heightPx: number; insets: Insets }) {
    const M = 0.15, up = THREE.MathUtils.degToRad(WALL_ELEV_DEG);
    const at = faceMatrix(wall);
    const L = wall.len / 1000;
    const w = this.wallSpan ? Math.min(L, this.wallSpan) : L, x0 = (L - w) / 2 - M, x1 = (L + w) / 2 + M;
    const points = [[x0, -M], [x1, -M], [x1, WALL_H + M], [x0, WALL_H + M]].map(([x, y]) => new THREE.Vector3(x, y, 0).applyMatrix4(at));
    const dir = new THREE.Vector3(-wall.normal.x * Math.cos(up), Math.sin(up), wall.normal.y * Math.cos(up));
    return fitView({ minX: 0, maxX: 0, minY: 0, maxY: 0 }, { ...opts, dir, marginM: 0, solid: { points, at: new THREE.Vector3(L / 2, WALL_H / 2, 0).applyMatrix4(at) } });
  }

  /**
   * Near and far follow the zoom, so depth precision is spent where the camera is: with a fixed near of
   * 5 cm, layers a millimetre apart (grout under tile tops) fought when zoomed far out (Tai, 2026-12-07).
   */
  private updateClip() {
    const d = this.camera.position.distanceTo(this.controls.target);
    const near = Math.max(0.05, d * 0.03), far = Math.max(60, d * 6);
    if (Math.abs(near / this.camera.near - 1) > 0.05 || Math.abs(far / this.camera.far - 1) > 0.05) {
      this.camera.near = near;
      this.camera.far = far;
      this.camera.updateProjectionMatrix();
    }
  }

  private apply(v: { p: THREE.Vector3; t: THREE.Vector3; o: number }) {
    this.offsetY = v.o;
    this.controls.target.copy(v.t);
    applyFit(this.camera, { position: v.p, target: v.t, offsetY: v.o }, this.host.clientWidth, this.host.clientHeight);
    this.controls.update();
    this.dirty = true;
  }

  /**
   * One frame of a camera move: eased in and out over CAMERA_MS, swinging round the spot it looks at.
   * Tilt, compass turn and distance each go from start to end together, so going to the view from
   * above tilts down and turns north-up in one movement (turned as a direction, the compass turn
   * would all come at the end, where looking straight down makes it snap round).
   */
  private step() {
    const tw = this.tween!;
    const k = Math.min(1, (performance.now() - tw.t0) / (tw.ms ?? CAMERA_MS));
    const e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
    const t = tw.from.t.clone().lerp(tw.to.t, e);
    const a = new THREE.Spherical().setFromVector3(tw.from.p.clone().sub(tw.from.t));
    const b = new THREE.Spherical().setFromVector3(tw.to.p.clone().sub(tw.to.t));
    let dTheta = b.theta - a.theta;
    dTheta = Math.atan2(Math.sin(dTheta), Math.cos(dTheta)); // the short way round
    const now = new THREE.Spherical(a.radius + (b.radius - a.radius) * e, a.phi + (b.phi - a.phi) * e, a.theta + dTheta * e);
    this.apply({ p: t.clone().add(new THREE.Vector3().setFromSpherical(now)), t, o: tw.from.o + (tw.to.o - tw.from.o) * e });
    if (k >= 1) this.tween = null;
  }

  /** Walls up (stepping out of the camera's way), or down to a low line that still shows where they stand. */
  setWalls(on: boolean) {
    const changed = on !== this.wallsUp;
    this.wallsUp = on;
    // off: the walls are a 2D plan drawn at floor level, and nothing stands between the eye and the floor
    this.wallGroup.visible = this.wallTiles.visible = this.wallPick.visible = on;
    this.planWalls.group.visible = !on;
    this.aoGroup.visible = on;
    this.skirtGroup.visible = on;
    this.wallsMoving = true;
    this.probeChanged();
    this.dirty = true;
    // columns and cabinets stand up with the walls, and lie flat with them
    if (changed && this.plan) this.setPlan(this.plan, this.groups);
  }

  /** Tint one obstacle as selected (or none). */
  setSelected(id: string | null) {
    if (id === this.selected) return;
    this.selected = id;
    if (this.plan) this.setPlan(this.plan, this.groups);
  }

  /** Which way the view looks, flat on the plan (a unit vector in plan axes). */
  viewDir(): Pt {
    const dx = this.controls.target.x - this.camera.position.x, dz = this.controls.target.z - this.camera.position.z;
    const L = Math.hypot(dx, dz) || 1;
    return { x: dx / L, y: -dz / L };
  }

  /**
   * Turn the view by `angle` (radians, clockwise on screen) round the upright line through the floor under the
   * screen point: what lies under the fingers turns with them, as a map does.
   */
  private turnAbout(clientX: number, clientY: number, angle: number) {
    const r = this.ray(clientX, clientY);
    const hit = r.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    const pivot = hit ?? this.controls.target.clone();
    const up = new THREE.Vector3(0, 1, 0);
    // seen from above, the view turning one way makes the floor turn the other on screen
    for (const v of [this.camera.position, this.controls.target]) v.sub(pivot).applyAxisAngle(up, angle).add(pivot);
    this.held = null;
    this.controls.update();
    this.dirty = true;
  }

  /**
   * Turn finger rotation off while something is being dragged. Only turning and panning: the controls still
   * follow every finger, so a second finger coming down makes a pinch with the one on the arrow (App.tsx
   * gives the drag up then).
   */
  setOrbit(on: boolean) {
    this.controls.enableRotate = on;
    this.controls.enablePan = on;
  }

  private ray(clientX: number, clientY: number) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.raycaster.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), this.camera);
    return this.raycaster;
  }

  /** Grab handles on the floor (rebuilt when the list changes). */
  setHandles(list: Handle[]) {
    this.clear(this.handleGroup);
    this.handles = [];
    const heads = headsGeometry();
    const dot = dotGeometry();
    const knob = new THREE.CylinderGeometry(0.22, 0.22, 0.08, 40).translate(0, 0.04, 0);
    const hit = new THREE.CircleGeometry(0.62, 24).rotateX(-Math.PI / 2);
    for (const h of list) {
      const obj = new THREE.Group();
      const geo = h.kind === 'edge' ? heads.clone() : knob.clone();
      // arrowheads and dot flat, no light or shadow on them (Tai 2026-12-09: no material); black, white on a
      // dark floor (placeOverlays), the picked edge's amber
      const color = h.kind === 'split' ? '#ffffff' : h.active ? AMBER : ARROW;
      const flat = () => new THREE.MeshBasicMaterial({ color, toneMapped: false });
      const solid = new THREE.Mesh(geo, h.kind === 'edge' ? flat() : new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0 }));
      solid.castShadow = h.kind !== 'edge';
      // a faint copy drawn over everything, so a handle behind a wall still shows where it is
      const ghost = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: NAVY, transparent: true, opacity: 0.18, depthTest: false, depthWrite: false, toneMapped: false }));
      ghost.renderOrder = 10;
      const top =
        h.kind === 'edge'
          ? new THREE.Mesh(dot.clone(), flat())
          : new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 10, 40).rotateX(Math.PI / 2).translate(0, 0.08, 0), new THREE.MeshStandardMaterial({ color: NAVY, roughness: 0.4 }));
      top.castShadow = h.kind !== 'edge';
      const pad = new THREE.Mesh(hit, new THREE.MeshBasicMaterial({ visible: false }));
      pad.userData.handleKey = h.key;
      obj.add(ghost, solid, pad, top);
      if (h.kind === 'edge') obj.userData.paint = [solid.material, top.material];
      obj.position.set(h.at.x / 1000, 0.03, -h.at.y / 1000);
      obj.rotation.y = Math.atan2(h.dir.y, h.dir.x);
      this.handleGroup.add(obj);
      this.handles.push({ h, obj });
    }
    this.dirty = true;
  }

  /** Millimetres one screen pixel covers at the spot the camera looks at. */
  mmPerPx() {
    const H = this.host.clientHeight || 1;
    return ((2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / H) * this.camera.position.distanceTo(this.controls.target) * 1000;
  }

  /** Handles and drawing marks for this view: sizes and clearances held in screen pixels. */
  private placeOverlays() {
    this.camera.updateMatrixWorld();
    const mpp = this.mmPerPx();
    const H = this.host.clientHeight || 1;
    const k = (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / H;
    // every edge keeps its arrow beside it, placed from the plan and the zoom only: turning the view moves none (arrowPlace.ts)
    const edges = this.handles.filter((x) => x.h.kind === 'edge');
    // an arrow whose way out runs across the screen (a side edge: a phone is narrow that way) sits by the wall, its
    // dot where the joystick's is once pressed (Tai 2026-12-12)
    const W = this.host.clientWidth || 1;
    const across = (h: Handle) => {
      const a = new THREE.Vector3(h.at.x / 1000, 0, -h.at.y / 1000).project(this.camera);
      const b = new THREE.Vector3((h.at.x + h.dir.x * 1000) / 1000, 0, -(h.at.y + h.dir.y * 1000) / 1000).project(this.camera);
      return Math.abs((b.x - a.x) * W) > Math.abs((b.y - a.y) * H);
    };
    const outPx = (h: Handle) => (h.out ? (across(h) ? Math.min(h.out.px, SIDE_DOT_PX) : h.out.px) : 0);
    const spots = placeArrows(
      edges.map(({ h }) => ({ span: h.span, at: h.at, dir: h.dir, outMm: h.out ? h.out.mm + outPx(h) * mpp : 0, active: !!h.active })),
      mpp,
      HANDLE_PX,
    );
    const spot = new Map(edges.map((x, i) => [x.obj, spots[i]]));
    for (const { h, obj } of this.handles) {
      const place = spot.get(obj);
      // arrows lie outside the walls, on the ground; split knobs sit on the wall line, on the base
      // an arrow lies on whatever is under it: a room's floor (its own hole's side, or the room beyond a
      // shared wall), else the ground outside; under another room's tiles it would only show as a ghost
      const at = place ? place.at : h.at;
      const under = h.kind === 'edge' ? this.plan?.rooms.find((r) => onFloor(at, r)) : undefined;
      const y = under ? (this.roomTop.get(under.id) ?? 0) + 0.004 : h.kind === 'edge' ? GROUND_Y : BASE_Y;
      obj.position.set(at.x / 1000, y, -at.y / 1000);
      obj.userData.base = place?.base ?? h.at;
      const d = this.camera.position.distanceTo(obj.position);
      obj.scale.setScalar(d * k * (h.kind === 'edge' ? HANDLE_PX * (place?.scale ?? 1) : HANDLE_PX * 0.55));
      obj.visible = true;
      if (h.kind === 'edge' && !h.active) {
        // black, unless the floor under it is dark enough to swallow it
        const pid = under && this.roomProduct.get(under.id);
        const albedo = pid ? this.metered.get(pid) : undefined;
        const color = albedo !== undefined && albedo < DARK_FLOOR ? ARROW_ON_DARK : ARROW;
        for (const m of obj.userData.paint as THREE.MeshBasicMaterial[]) m.color.set(color);
      }
    }
    this.ann.update(mpp, (x, y) => this.project(x, y, 0.03));
    this.planWalls.update(mpp);
  }

  /** The drawing marks on the floor: dimensions and length labels, door swings. */
  setAnnotations(dims: DimSpec[], doors: DoorSpec[], outline: Outline | null = null, spots: Spots | null = null) {
    this.ann.set(dims, doors, outline, spots);
    this.dirty = true;
  }

  /** The length label or door under the finger, if any. */
  pickAnnotation(clientX: number, clientY: number) {
    return this.ann.pick(this.ray(clientX, clientY));
  }

  /** The handle under the finger, if any. */
  pickHandle(clientX: number, clientY: number): string | null {
    const pads = this.handles.filter((x) => x.obj.visible).map((x) => x.obj.children[2]);
    const hit = this.ray(clientX, clientY).intersectObjects(pads, false)[0];
    return hit ? (hit.object.userData.handleKey as string) : null;
  }

  /** The obstacle under the finger, if any. */
  pickObstacle(clientX: number, clientY: number): string | null {
    const hit = this.ray(clientX, clientY).intersectObjects(this.roomGroup.children, true).find((h) => h.object.userData.obstacleId);
    return hit ? (hit.object.userData.obstacleId as string) : null;
  }

  /** The room under the finger, if any. */
  pickRoom(clientX: number, clientY: number): string | null {
    const p = this.floorPoint(clientX, clientY);
    return (p && this.plan?.rooms.find((r) => onFloor(p, r))?.id) || null;
  }

  /**
   * Where the tappable marks are drawn on screen (client px), for the tap audit: each grab handle as drawn
   * (its arrow or knob, not the wider pad that takes the finger), each length label and door swing that
   * `pickAnnotation` can hit, and each column, cabinet or stair.
   */
  tapMarks(): { kind: 'handle' | 'dim' | 'opening' | 'obstacle'; key: string; rect: { x: number; y: number; w: number; h: number } }[] {
    this.camera.updateMatrixWorld();
    const r = this.renderer.domElement.getBoundingClientRect();
    const box = new THREE.Box3(), v = new THREE.Vector3();
    const rectOf = (objs: THREE.Object3D[]) => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const o of objs) {
        o.updateWorldMatrix(true, true);
        box.setFromObject(o);
        if (box.isEmpty()) continue;
        for (let i = 0; i < 8; i++) {
          v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(this.camera);
          if (v.z < -1 || v.z > 1) continue;
          const sx = r.left + ((v.x + 1) / 2) * r.width, sy = r.top + ((1 - v.y) / 2) * r.height;
          x0 = Math.min(x0, sx);
          y0 = Math.min(y0, sy);
          x1 = Math.max(x1, sx);
          y1 = Math.max(y1, sy);
        }
      }
      return x0 <= x1 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
    };
    const out: ReturnType<FloorScene['tapMarks']> = [];
    for (const { h, obj } of this.handles) {
      const rect = obj.visible ? rectOf([obj.children[1], obj.children[3]]) : null;
      if (rect) out.push({ kind: 'handle', key: h.key, rect });
    }
    for (const m of this.ann.marks()) {
      const rect = rectOf([m.obj]);
      if (rect) out.push({ kind: m.kind, key: m.key, rect });
    }
    const things = new Map<string, THREE.Object3D[]>();
    this.roomGroup.traverseVisible((o) => {
      const id = o.userData.obstacleId as string | undefined;
      if (id && o instanceof THREE.Mesh) things.set(id, [...(things.get(id) ?? []), o]);
    });
    for (const [key, objs] of things) {
      const rect = rectOf(objs);
      if (rect) out.push({ kind: 'obstacle', key, rect });
    }
    return out;
  }

  /** Plan point (mm) on the floor under the finger, or null when the finger is above the horizon. */
  floorPoint(clientX: number, clientY: number): Pt | null {
    const p = this.ray(clientX, clientY).ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    return p ? { x: p.x * 1000, y: -p.z * 1000 } : null;
  }

  /**
   * Where a grab arrow is on screen (px in the view), and the screen direction from its edge out to it;
   * null when it is not shown.
   */
  handleOnScreen(key: string): { x: number; y: number; dx: number; dy: number } | null {
    const it = this.handles.find((x) => x.h.key === key);
    if (!it || !it.obj.visible) return null;
    const p = it.obj.position;
    const o = this.project(p.x * 1000, -p.z * 1000, p.y);
    const at = (it.obj.userData.base as Pt | undefined) ?? it.h.at;
    const base = this.project(at.x, at.y, p.y);
    if (!o.ok) return null;
    const L = Math.hypot(o.x - base.x, o.y - base.y) || 1;
    const dx = (o.x - base.x) / L, dy = (o.y - base.y) / L;
    // the handle stands on its dot; the arrowhead's middle is a little further out
    const head = HANDLE_PX * 0.3;
    return { x: o.x + dx * head, y: o.y + dy * head, dx, dy };
  }

  /** A plan point (mm) on screen, on the floor of the room it is in (or the ground), as a card anchor. */
  pointOnScreen(p: Pt, lift = 0): { x: number; y: number; dx: number; dy: number } | null {
    const under = this.plan?.rooms.find((r) => onFloor(p, r));
    const s = this.project(p.x, p.y, (under ? this.roomTop.get(under.id) ?? 0 : 0) + lift);
    return s.ok ? { x: s.x, y: s.y, dx: 0, dy: 0 } : null;
  }

  /** A room's box on screen (px), from its corners on its floor; null when it is off screen. */
  roomBoxOnScreen(roomId: string): { cx: number; cy: number; w: number; h: number } | null {
    const room = this.plan?.rooms.find((r) => r.id === roomId);
    if (!room) return null;
    const y = this.roomTop.get(room.id) ?? 0;
    const pts = room.poly.map((q) => this.project(q.x, q.y, y));
    if (pts.some((q) => !q.ok)) return null;
    const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const W = this.host.clientWidth, H = this.host.clientHeight;
    if (x1 < 0 || y1 < 0 || x0 > W || y0 > H) return null;
    return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
  }

  /** Called after every frame that moved; for HTML labels that follow the floor. */
  onViewChange(fn: () => void): () => void {
    this.listeners.add(fn);
    this.dirty = true;
    return () => this.listeners.delete(fn);
  }

  /** Plan point (mm) at height h (m) -> CSS pixels inside the host. */
  /** The whole room is on screen, clear of the bars at the top and bottom. */
  roomInView(roomId: string | null): boolean {
    const room = this.plan?.rooms.find((r) => r.id === roomId);
    if (!room) return true;
    const w = this.host.clientWidth, h = this.host.clientHeight;
    return room.poly.every((p) => {
      const s = this.project(p.x, p.y);
      return s.ok && s.x >= 0 && s.x <= w && s.y >= this.insets.top && s.y <= h - this.insets.bottom;
    });
  }

  project(x: number, y: number, h = 0): { x: number; y: number; ok: boolean } {
    const v = new THREE.Vector3(x / 1000, h, -y / 1000).project(this.camera);
    return {
      x: ((v.x + 1) / 2) * this.host.clientWidth,
      y: ((1 - v.y) / 2) * this.host.clientHeight,
      ok: v.z > -1 && v.z < 1,
    };
  }

  /** Camera position on the plan (mm), and whether it looks nearly straight down. */
  cameraPlan(): { x: number; y: number; topDown: boolean } {
    return { x: this.camera.position.x * 1000, y: -this.camera.position.z * 1000, topDown: this.controls.getPolarAngle() < 0.35 };
  }

  /** The part of the view the rooms take (CSS px), walls included when shown, a little room round them. */
  private roomsRect(): { x: number; y: number; w: number; h: number } | null {
    const pts = this.corners.flatMap((q) => [this.project(q.x, q.y, 0), ...(this.wallsUp && this.wallGroup.visible ? [this.project(q.x, q.y, WALL_H)] : [])]).filter((q) => q.ok);
    if (!pts.length) return null;
    const pad = 24, W = this.host.clientWidth, H = this.host.clientHeight;
    const x0 = Math.max(0, Math.min(...pts.map((q) => q.x)) - pad), x1 = Math.min(W, Math.max(...pts.map((q) => q.x)) + pad);
    const y0 = Math.max(0, Math.min(...pts.map((q) => q.y)) - pad), y1 = Math.min(H, Math.max(...pts.map((q) => q.y)) + pad);
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  /** A part of what was just drawn (CSS px), as a picture at most `maxPx` wide. */
  private cut(r: { x: number; y: number; w: number; h: number }, maxPx = 1200, type = 'image/png'): string {
    const src = this.renderer.domElement;
    const k = src.width / (this.host.clientWidth || 1);
    const sw = Math.max(1, r.w * k), sh = Math.max(1, r.h * k);
    const s = Math.min(1, maxPx / sw);
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(sw * s));
    out.height = Math.max(1, Math.round(sh * s));
    out.getContext('2d')!.drawImage(src, r.x * k, r.y * k, sw, sh, 0, 0, out.width, out.height);
    return out.toDataURL(type, 0.9);
  }

  /**
   * The view drawn STILL_FRAMES times, each a fraction of a pixel off (a Halton 2,3 pattern), averaged in
   * floating point: a still with clean edges and the tiles' fine pattern, where one frame shimmers.
   */
  /**
   * How the quote's stills differ from the live view (Tai 2026-12-10, the target: docs/ref-img/quote-hero-target-nb3.jpg):
   * the light thrown back round the rooms less coloured (bounced three times off cream walls it turned the
   * walls peach), the wall tops a light taupe, the building's shadow on the ground lighter, tighter framing;
   * an early evening (Tai 2026-12-10: evening, the outside not that dark): the sun and the sky (the outside
   * only: inside is lit by its downlights alone) turned down and cooler, the ground a mid blue grey, so the
   * rooms glow against it.
   */
  stillLook = {
    probeSat: 0.3,
    grade: { ...STILL_GRADE },
    cap: '#6e665b',
    // the building's shadow kept (Tai 2026-12-10 "where did it go"), but softer than on screen: the blur
    // `sunBlur` texels (screen: 9) so it fades off instead of ending in a cut edge
    groundShadow: 0.24,
    sunBlur: 24,
    exposure: 0.92,
    pad: 0.035,
    dusk: { world: 1, sun: '#fff6ec', ground: null as string | null },
    base: { layers: [{ blurMm: 110, alpha: 0.4 }, { blurMm: 650, alpha: 0.2 }], wallM: 0.34, wall: 0.22 },
  };

  private still(): HTMLCanvasElement {
    const src = this.renderer.domElement;
    const w = this.host.clientWidth, h = this.host.clientHeight;
    const px = src.width / (w || 1);
    const out = document.createElement('canvas');
    out.width = src.width;
    out.height = src.height;
    const g = out.getContext('2d', { willReadFrequently: true })!;
    const sum = new Float32Array(src.width * src.height * 4);
    const halton = (i: number, b: number) => {
      let f = 1, r = 0;
      for (let k = i; k > 0; k = Math.floor(k / b)) {
        f /= b;
        r += f * (k % b);
      }
      return r;
    };
    for (let i = 0; i < STILL_FRAMES; i++) {
      // up to half a device pixel either way, in CSS px
      const jx = (halton(i + 1, 2) - 0.5) / px, jy = (halton(i + 1, 3) - 0.5) / px;
      this.camera.setViewOffset(w, h, jx, this.offsetY + jy, w, h);
      this.camera.updateProjectionMatrix();
      this.aoLevel = 0;
      this.drawFull();
      g.drawImage(src, 0, 0);
      const d = g.getImageData(0, 0, out.width, out.height).data;
      for (let k = 0; k < d.length; k++) sum[k] += d[k];
    }
    this.camera.setViewOffset(w, h, 0, this.offsetY, w, h);
    this.camera.updateProjectionMatrix();
    const img = g.createImageData(out.width, out.height);
    for (let k = 0; k < sum.length; k++) img.data[k] = Math.round(sum[k] / STILL_FRAMES);
    g.putImageData(img, 0, 0);
    return out;
  }

  /** A part (CSS px) of a picture as large as the canvas, at most `maxPx` wide. */
  private cutFrom(src: HTMLCanvasElement, r: { x: number; y: number; w: number; h: number }, maxPx: number, type: string): string {
    const k = src.width / (this.host.clientWidth || 1);
    const sw = Math.max(1, r.w * k), sh = Math.max(1, r.h * k);
    const s = Math.min(1, maxPx / sw);
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(sw * s));
    out.height = Math.max(1, Math.round(sh * s));
    const g = out.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, r.x * k, r.y * k, sw, sh, 0, 0, out.width, out.height);
    // finished like a photograph: contrast, colour, a faint vignette (stillGrade.ts)
    const img = g.getImageData(0, 0, out.width, out.height);
    gradeStill(img.data, out.width, out.height, this.stillLook.grade);
    g.putImageData(img, 0, 0);
    return out.toDataURL(type, 0.92);
  }

  /** The view drawn in full, occlusion and all. */
  private drawFull() {
    this.updateClip();
    if (this.ao) {
      this.ao.compute(this.renderer, this.notOccluding());
      this.renderRested(1);
      this.aoLevel = 1;
    } else this.render();
  }

  /** Picture of the plan: the view cropped to the rooms (walls included when shown), not the whole screen. */
  snapshot(): string {
    this.drawFull();
    const r = this.roomsRect();
    return r ? this.cut(r) : this.renderer.domElement.toDataURL('image/png');
  }

  /**
   * Pictures for the quote (Tai 2026-12-09): the whole unit from a set three-quarter view (not wherever the
   * person left the camera), and each floor close up, from low over a point in its biggest room, so its
   * tiles, joints and sheen show as laid. Drawn on the live canvas with the camera moved for the moment
   * (the quote page covers it), labels, arrows and walls hidden, each close-up at its own product's
   * exposure; then all put back as it was.
   */
  async shots(samples: { key: string; region: FloorRegion; layout: Layout; product: Product; groutHex: string }[], faces: { key: string; face: WallFace }[] = [], eyes: { key: string; view: EyeView }[] = []): Promise<{ hero: string | null; views: string[]; floors: Record<string, string>; rooms: Record<string, string>; walls: Record<string, string>; eyes: Record<string, string> }> {
    // the light thrown back round the rooms looked at first: taken before it, the walls came out dark,
    // each downlight a bright scallop on them
    await railsLoaded();
    if (this.probeStale) await this.bakeProbe();
    while (this.probeBaking) await new Promise((r) => setTimeout(r, 30));
    const W = this.host.clientWidth, H = this.host.clientHeight;
    if (!W || !H || !this.corners.length || !this.plan) return { hero: null, views: [], floors: {}, rooms: {}, walls: {}, eyes: {} };
    const keep = { p: this.camera.position.clone(), t: this.controls.target.clone(), o: this.offsetY };
    const exposure = this.renderer.toneMappingExposure;
    const range = [this.controls.minDistance, this.controls.maxDistance];
    this.controls.minDistance = 0;
    this.controls.maxDistance = Infinity;
    this.tween = null;

    // The whole unit and each room as the view shows them at their best (Tai 2026-12-10: the realtime
    // picture, made as fine as a still can be): walls standing and stepping out of the camera's way, the
    // rooms under their own downlights, the mirror and the occlusion; no labels, arrows or plan lines, on
    // a plain ground the colour of the page. Each drawn STILL_FRAMES times a fraction of a pixel apart and
    // averaged: the edges and the tiles' fine pattern come out clean.
    const sl = this.stillLook;
    const capMat = this.wallCap as THREE.MeshStandardMaterial | null;
    const kept2 = { sh: this.probe.sh.clone(), cap: capMat?.color.clone(), shadow: (this.ground.material as THREE.ShadowMaterial).opacity };
    for (const c of this.probe.sh.coefficients) {
      const grey = 0.2126 * c.x + 0.7152 * c.y + 0.0722 * c.z;
      c.set(grey + (c.x - grey) * sl.probeSat, grey + (c.y - grey) * sl.probeSat, grey + (c.z - grey) * sl.probeSat);
    }
    capMat?.color.set(sl.cap);
    (this.ground.material as THREE.ShadowMaterial).opacity = sl.groundShadow;
    this.renderer.toneMappingExposure = exposure * sl.exposure;
    const world = { sun: this.sun.intensity, sunColor: this.sun.color.clone(), sky: this.scene.environmentIntensity };
    this.sun.intensity *= sl.dusk.world;
    this.sun.color.set(sl.dusk.sun);
    this.scene.environmentIntensity *= sl.dusk.world;
    const marks = [...this.overlays(), this.planWalls.group];
    const marksShown = marks.map((o) => o.visible);
    for (const o of marks) o.visible = false;
    const walls = { up: this.wallsUp, shown: this.wallGroup.visible, skirt: this.skirtGroup.visible, ao: this.aoGroup.visible };
    this.wallsUp = true;
    this.wallGroup.visible = this.wallTiles.visible = this.skirtGroup.visible = this.aoGroup.visible = true;
    const bg = this.scene.background;
    if (sl.dusk.ground) this.scene.background = new THREE.Color(sl.dusk.ground);
    const gridShown = this.grid.mesh.visible;
    this.grid.mesh.visible = false;

    const view = (box: { minX: number; minY: number; maxX: number; maxY: number }, marginM: number, dir = VIEW_DIR.room, everyRoom = false, own?: { poly: Polygon; walls: Set<number> }, tall = false) => {
      // walls with a finish on them: fitted to their tops, not the floor alone (they ran out of the picture)
      const f = fitView(box, { fovDeg: this.camera.fov, aspect: W / H, heightPx: H, dir, insets: { top: 0, bottom: 0 }, marginM, ...(tall ? { solid: this.roomSolid([{ x: box.minX, y: box.minY }, { x: box.maxX, y: box.maxY }]) } : {}) });
      this.apply({ p: f.position, t: f.target, o: 0 });
      // the walls straight to where this view puts them (no easing)
      for (let i = 0; i < 3; i++) {
        this.wallClock = -1e9;
        this.updateWalls(everyRoom, own);
      }
      this.aoLevel = 0;
    };
    // a picture 4:3 round what `pts` take on screen (CSS px), as far as the view goes
    const frame = (pts: { x: number; y: number }[]) => {
      if (!pts.length) return null;
      // room round it (Tai 2026-12-10: cut tight, the shadow at the building's foot ended at the picture's edge)
      const pad = sl.pad * Math.max(Math.max(...pts.map((q) => q.x)) - Math.min(...pts.map((q) => q.x)), Math.max(...pts.map((q) => q.y)) - Math.min(...pts.map((q) => q.y)));
      const r = { x: Math.max(0, Math.min(...pts.map((q) => q.x)) - pad), y: Math.max(0, Math.min(...pts.map((q) => q.y)) - pad), w: 0, h: 0 };
      r.w = Math.min(W, Math.max(...pts.map((q) => q.x)) + pad) - r.x;
      r.h = Math.min(H, Math.max(...pts.map((q) => q.y)) + pad) - r.y;
      const want = 4 / 3;
      if (r.w / r.h < want) {
        const w = Math.min(W, r.h * want);
        r.x = Math.max(0, Math.min(W - w, r.x - (w - r.w) / 2));
        r.w = w;
      } else {
        const h = Math.min(H, r.w / want);
        r.y = Math.max(0, Math.min(H - h, r.y - (h - r.h) / 2));
        r.h = h;
      }
      return r;
    };
    const onScreen = (poly: Pt[], topM = WALL_H) =>
      poly.flatMap((q) => [this.project(q.x, q.y, 0), this.project(q.x, q.y, topM)]).filter((q) => q.ok);
    // the building standing on the ground, not floating over it (Tai 2026-12-10): no sun's shadow on the
    // ground (the walls cast it full height, the near ones cut low on screen, so it came out a hard block
    // that matched nothing seen, and dusk has no hard shadows), a soft shadow round its foot instead, and
    // its outside walls darker towards the ground, as the sky's light is kept off both there
    const base = new THREE.Group();
    const foot = footShadow(this.outline, sl.base.layers, -PLINTH_M - 0.002);
    const wallFoot = wallFootShade(this.outline, sl.base.wallM, -PLINTH_M, sl.base.wall);
    for (const m of [foot, wallFoot]) if (m) base.add(m);
    // with the floors' own contact shading, which the occlusion pass leaves out: it draws everything solid,
    // and these sheets drawn solid at the walls' foot turned it into a black band (Tai 2026-12-10)
    this.aoGroup.add(base);
    const blur0 = this.sun.shadow.radius;
    this.sun.shadow.radius = sl.sunBlur;
    this.layShadows();
    // a picture of what `pts` puts on screen, at the eye's field of view: the camera's widened or narrowed
    // until the 4:3 cut round them is EYE_VFOV tall, the view fitted again each time
    // the whole unit on screen: its floors and wall tops, and the ground strip round its foot
    const unitOnScreen = () => [
      ...onScreen(this.corners),
      ...this.outline.flat().flatMap((q) => [this.project(q.x, q.y, -PLINTH_M), this.project(q.x, q.y, WALL_H)]).filter((q) => q.ok),
    ];
    const fov0 = this.camera.fov;
    const setFov = (f: number) => {
      this.camera.fov = f;
      this.camera.updateProjectionMatrix();
    };
    const shoot = (box: { minX: number; minY: number; maxX: number; maxY: number }, marginM: number, dir: THREE.Vector3, everyRoom: boolean, pts: () => { x: number; y: number }[], own?: { poly: Polygon; walls: Set<number> }, tall = false) => {
      setFov(fov0);
      let rect: ReturnType<typeof frame> = null;
      for (let i = 0; i < 4; i++) {
        view(box, marginM, dir, everyRoom, own, tall);
        rect = frame(pts());
        if (!rect || i === 3) break;
        const want = THREE.MathUtils.radToDeg(2 * Math.atan((Math.tan(THREE.MathUtils.degToRad(EYE_VFOV / 2)) * H) / rect.h));
        if (Math.abs(want - this.camera.fov) < 0.2) break;
        setFov(THREE.MathUtils.clamp(want, 12, 100));
      }
      return rect;
    };

    // the main picture as the target was made from it (docs/ref-img/quote-hero-target-nb3.jpg, Tai 2026-12-10
    // "like the first picture"): the app's own lens, from further off, the walls standing tall over flatter
    // floors; the eye's field of view is for the other pictures
    // measured on the target: lower than the app's room view (its walls as tall on the picture as its floors
    // are deep) and from further off (upright edges near parallel)
    setFov(HERO_FOV);
    const heroUp = THREE.MathUtils.degToRad(HERO_ELEV_DEG);
    const heroDir = new THREE.Vector3(VIEW_DIR.room.x, 0, VIEW_DIR.room.z).normalize().multiplyScalar(Math.cos(heroUp)).setY(Math.sin(heroUp));
    const finished = this.plan.rooms.some((r) => r.walls?.length);
    view(bbox(this.corners), 0.6, heroDir, true, undefined, finished);
    const heroRect = frame(unitOnScreen());
    const hero = heroRect ? this.cutFrom(this.still(), heroRect, 1600, 'image/jpeg') : null;
    // the unit from the other corners too (Tai 2026-12-10: several views): turned a quarter each way
    const views: string[] = [];
    for (const deg of [90, -90]) {
      const dir = VIEW_DIR.room.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(deg));
      const rect = shoot(bbox(this.corners), 0.6, dir, true, () => unitOnScreen(), undefined, finished);
      if (rect) views.push(this.cutFrom(this.still(), rect, 1100, 'image/jpeg'));
    }

    // each room on its own: framed on it, its walls out of the way
    const rooms: Record<string, string> = {};
    for (const r of this.plan.rooms) {
      if ((!r.finish || r.noTile) && !r.walls?.length) continue;
      const done = r.walls?.length ? wallFaces(this.plan, r).filter((f) => r.walls!.some((w) => f.edges.includes(w.edge))) : [];
      const own = done.length ? { poly: r.poly, walls: new Set(done.flatMap((f) => piecesOf(f, this.walls).map((p) => p.wall))) } : undefined;
      // a small room (a bathroom) seen from a little further: framed tight it was all walls
      const b = bbox(r.poly);
      const side = Math.min(b.maxX - b.minX, b.maxY - b.minY) / 1000;
      // and from higher up, the smaller the room the steeper: the walls standing round it took the picture
      const flat = this.wallsWay(r.id, new THREE.Vector3(VIEW_DIR.room.x, 0, VIEW_DIR.room.z).normalize());
      // (Tai 2026-12-10: 62/52 looked down too steeply) and any wall in the way of any room's floor cut low,
      // as in the whole unit's pictures: a small room's neighbour's wall stood tall over half its picture
      const up = THREE.MathUtils.degToRad(side < 2.5 ? ROOM_SHOT_ELEV_DEG.small : ROOM_SHOT_ELEV_DEG.room);
      const rect = shoot(b, side < 2.5 ? 0.7 : 0.5, flat.multiplyScalar(Math.cos(up)).setY(Math.sin(up)), true, () => onScreen(r.poly, own ? WALL_H : ROOM_SHOT_WALL_M), own, !!own);
      if (rect) rooms[r.id] = this.cutFrom(this.still(), rect, 1100, 'image/jpeg');
    }

    // each finish on the walls, its wall looked straight at from inside the room, as the wall step shows it
    const wallPics: Record<string, string> = {};
    const step = { picked: this.picked, faceView: this.faceView, span: this.wallSpan };
    setFov(fov0);
    this.faceView = true;
    this.wallSpan = 0;
    for (const { key, face } of faces) {
      this.picked = [face];
      const f = this.fitWall(face, { fovDeg: this.camera.fov, aspect: W / H, heightPx: H, insets: { top: 0, bottom: 0 } });
      this.apply({ p: f.position, t: f.target, o: 0 });
      for (let i = 0; i < 3; i++) {
        this.wallClock = -1e9;
        this.updateWalls();
      }
      this.aoLevel = 0;
      const rect = frame(onScreen([face.a, face.b]));
      if (rect) wallPics[key] = this.cutFrom(this.still(), rect, 900, 'image/jpeg');
    }
    Object.assign(this, { picked: step.picked, faceView: step.faceView, wallSpan: step.span });
    const eyePics: Record<string, string> = {};
    for (const { key, view: v } of eyes) eyePics[key] = this.eyePic(v, W, H);

    setFov(fov0);
    this.aoGroup.remove(base);
    this.sun.shadow.radius = blur0;
    this.layShadows();
    for (const m of base.children as THREE.Mesh[]) {
      m.geometry.dispose();
      const mat = m.material as THREE.MeshBasicMaterial;
      if (mat.map && !mat.map.userData.keep) mat.map.dispose();
      mat.dispose();
    }
    this.scene.background = bg;
    this.grid.mesh.visible = gridShown;
    marks.forEach((o, i) => (o.visible = marksShown[i]));
    this.sun.intensity = world.sun;
    this.sun.color.copy(world.sunColor);
    this.scene.environmentIntensity = world.sky;
    this.probe.sh.copy(kept2.sh);
    if (kept2.cap) capMat?.color.copy(kept2.cap);
    (this.ground.material as THREE.ShadowMaterial).opacity = kept2.shadow;
    this.renderer.toneMappingExposure = exposure;
    this.wallsUp = walls.up;
    this.wallGroup.visible = this.wallTiles.visible = walls.shown;
    this.skirtGroup.visible = walls.skirt;
    this.aoGroup.visible = walls.ao;

    const floors = this.closeUpPass(samples, exposure, W, H);
    this.grid.mesh.visible = gridShown;
    this.renderer.toneMappingExposure = exposure;
    [this.controls.minDistance, this.controls.maxDistance] = range;
    this.apply(keep);
    this.aoLevel = 0;
    this.wallClock = -1e9;
    this.updateWalls();
    this.dirty = true;
    return { hero, views, floors, rooms, walls: wallPics, eyes: eyePics };
  }


  /**
   * A stair or a balcony as a person standing in the room sees it (spec 2026-12-19 stair-balcony §7): the room whole,
   * its walls full height and its ceiling on (the one the mirror sees, layer UNSEEN), open over a stair with the
   * stairwell's walls going on up, the sky outside. The camera level, so upright things stay upright.
   */
  private eyePic(v: EyeView, W: number, H: number): string {
    const cw = Math.min(W, (H * 4) / 3), ch = (cw * 3) / 4;
    const cam = this.camera, kept = { fov: cam.fov, bg: this.scene.background, target: this.controls.target.clone() };
    cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(v.fovDeg / 2)) * (H / ch) * EYE_ROOM));
    cam.position.set(v.from.x / 1000, EYE_M, -v.from.y / 1000);
    cam.lookAt(v.to.x / 1000, EYE_M, -v.to.y / 1000);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    this.controls.target.set(v.to.x / 1000, EYE_M, -v.to.y / 1000);
    this.offsetY = 0;
    cam.layers.enable(UNSEEN);
    const exposure = this.renderer.toneMappingExposure;
    this.renderer.toneMappingExposure = exposure * EYE_EXPOSURE;
    const cut = [this.wallGroup, this.wallTiles, this.ceilingGroup];
    const shown = cut.map((g) => g.visible);
    for (const g of cut) g.visible = false;
    // the ceilings, whole but for the stairwell, and its walls going up out of sight
    const top = new THREE.Group(), white = this.plaster().clone();
    // a painted ceiling under its own lamps reads white: lit by what the room throws back alone it came out grey
    white.color.set('#f6f3ee');
    white.emissive.set('#fff6ea');
    white.emissiveIntensity = 0.16;
    for (const r of this.plan!.rooms.filter((q) => !isBalcony(q))) {
      const P = (p: Pt) => new THREE.Vector2(p.x / 1000, -p.y / 1000);
      const s = new THREE.Shape(r.poly.map(P));
      s.holes = (r.holes ?? []).map((h) => new THREE.Path(h.map(P)));
      const k = v.shaft;
      if (k && pointInPolygon({ x: (k.x0 + k.x1) / 2, y: (k.y0 + k.y1) / 2 }, r.poly)) {
        const b = bbox(r.poly), m = 4;
        const x0 = Math.max(k.x0, b.minX + m), x1 = Math.min(k.x1, b.maxX - m), y0 = Math.max(k.y0, b.minY + m), y1 = Math.min(k.y1, b.maxY - m);
        s.holes.push(new THREE.Path([P({ x: x0, y: y0 }), P({ x: x1, y: y0 }), P({ x: x1, y: y1 }), P({ x: x0, y: y1 })]));
        const w = (x1 - x0) / 1000, d = (y1 - y0) / 1000;
        const well = new THREE.Mesh(planarUV(new THREE.BoxGeometry(w, STAIRWELL_M, d), PLASTER_M), new THREE.MeshBasicMaterial({ color: '#d9d4ca', side: THREE.BackSide }));
        well.position.set((x0 + x1) / 2000, WALL_H + STAIRWELL_M / 2, -(y0 + y1) / 2000);
        top.add(well);
      }
      top.add(new THREE.Mesh(new THREE.ShapeGeometry(s).rotateX(Math.PI / 2).translate(0, WALL_H, 0), white));
      const lamp = new THREE.MeshBasicMaterial({ color: '#fffaf2', toneMapped: false });
      for (const l of roomLights(r.poly, r.holes ?? [], WALL_H)) {
        if (k && l.x > k.x0 && l.x < k.x1 && l.y > k.y0 && l.y < k.y1) continue;
        const disc = new THREE.Mesh(new THREE.CircleGeometry(0.045, 24).rotateX(Math.PI / 2), lamp);
        disc.position.set(l.x / 1000, WALL_H - 0.002, -l.y / 1000);
        top.add(disc);
      }
    }
    this.scene.add(top);
    this.scene.background = skyBackdrop();
    // cut a little below the middle: more floor, less ceiling, the camera still level
    const w = cw / EYE_ROOM, h = ch / EYE_ROOM;
    const pic = this.cutFrom(this.still(), { x: (W - w) / 2, y: (H - h) / 2 + Math.min((H - h) / 2, h * 0.11), w, h }, 1600, 'image/jpeg');
    (this.scene.background as THREE.Texture).dispose();
    this.scene.background = kept.bg;
    this.scene.remove(top);
    top.traverse((m) => m instanceof THREE.Mesh && m.geometry.dispose());
    white.dispose();
    this.renderer.toneMappingExposure = exposure;
    cut.forEach((g, i) => (g.visible = shown[i]));
    cam.layers.disable(UNSEEN);
    cam.fov = kept.fov;
    cam.updateProjectionMatrix();
    this.controls.target.copy(kept.target);
    return pic;
  }

  /** The way to look into a room (along the floor, from the room to the eye): as given, or turned a quarter or two to face most of its walls' finish. */
  private wallsWay(roomId: string, usual: THREE.Vector3): THREE.Vector3 {
    const room = this.plan?.rooms.find((r) => r.id === roomId);
    if (!room?.walls?.length) return usual;
    const done = wallFaces(this.plan!, room).filter((f) => room.walls!.some((w) => f.edges.includes(w.edge)));
    const seen = (d: THREE.Vector3) => done.reduce((s, f) => s + Math.max(0, -(f.normal.x * d.x - f.normal.y * d.z)) * f.len, 0);
    const ways = [0, 90, -90, 180].map((deg) => usual.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(deg)));
    return ways.reduce((a, b) => (seen(b) > seen(a) * 1.05 ? b : a));
  }

  /** The floor close-ups (the quote's detail pictures, the shop's tiles): each sample laid and shot the same way. */
  private closeUpPass(samples: { key: string; region: FloorRegion; layout: Layout; product: Product; groutHex: string }[], exposure: number, W: number, H: number, maxPx = 900, aspect = 4 / 3): Record<string, string> {
    // the close-ups: lit by the sun and the sky as they were made (no downlights, nor the room's light
    // thrown back: a downlight on a polished floor close up shone as a white blot), the walls (hidden here)
    // casting nothing; the exposure makes up the room's light
    const hide = [...this.overlays(), this.wallGroup, this.skirtGroup, this.planWalls.group];
    const shown = hide.map((o) => o.visible);
    for (const o of hide) o.visible = false;
    const indoors = interiorUniforms.pisaOn.value;
    interiorUniforms.pisaOn.value = 0;
    const noLamp = 1 / ROOM_EXPOSURE;
    this.renderer.toneMappingExposure = exposure * noLamp;
    const sun = { p: this.sun.position.clone(), t: this.sun.target.position.clone(), i: this.sun.intensity };
    this.castWalls(false);

    // each floor as a detail picture, not a room (Tai 2026-12-09: "ดีเทลกระเบื้อง มุมเดิม pattern เดิม",
    // the relief and the light it gives back showing): a sample of it laid as chosen (tile, pattern, joint,
    // grout), the room's floors set aside for the moment, seen the same way every time, close, with a low
    // light across it from the far side: the relief casts and the sheen comes back to the eye
    const cw = Math.min(W, H * aspect), ch = cw / aspect;
    const hfov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * (cw / H));
    const pitch = THREE.MathUtils.degToRad(40);
    const dist = 0.55 / Math.tan(hfov / 2); // 1.1 m of floor across the picture
    const look = new THREE.Vector3(1, 0, -0.55).normalize(); // the eye's way, along the floor
    const others = [this.roomGroup, this.aoGroup, this.grid.mesh, this.ground];
    const othersShown = others.map((o) => o.visible);
    for (const o of others) o.visible = false;
    const kept = { floor: [...this.floorGroup.children], cut: [...this.cutGroup.children], mirrorY: this.mirrorY };
    // add()/remove() with nothing spread in is add(undefined): three logs an error (cut pieces switched off)
    if (kept.floor.length) this.floorGroup.remove(...kept.floor);
    if (kept.cut.length) this.cutGroup.remove(...kept.cut);
    const floors: Record<string, string> = {};
    for (const s of samples) {
      this.mirrorY = null;
      this.addTiles(s.region, s.layout, s.product, s.groutHex, false);
      const b = bbox(s.region.outer);
      const t = new THREE.Vector3((b.minX + b.maxX) / 2000, s.product.thicknessMm / 1000, -(b.minY + b.maxY) / 2000);
      this.apply({ p: t.clone().addScaledVector(look, -Math.cos(pitch) * dist).add(new THREE.Vector3(0, Math.sin(pitch) * dist, 0)), t, o: 0 });
      // the sun low (30 degrees) beyond the floor, a little to the side, near where a gloss tile mirrors it
      // back to the eye: the sheen lies across the far part of the picture; brighter, as it falls flatter
      const sunWay = look.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(12));
      const elev = THREE.MathUtils.degToRad(30);
      this.sun.position.copy(t).addScaledVector(sunWay, Math.cos(elev) * 10).add(new THREE.Vector3(0, Math.sin(elev) * 10, 0));
      this.sun.target.position.copy(t);
      this.sun.target.updateMatrixWorld();
      this.sun.intensity = sun.i * 1.3;
      const albedo = this.metered.get(s.product.id);
      this.renderer.toneMappingExposure = (albedo !== undefined ? exposureFor(albedo) * ROOM_EXPOSURE : exposure) * noLamp;
      this.drawFull();
      floors[s.key] = this.cut({ x: (W - cw) / 2, y: (H - ch) / 2, w: cw, h: ch }, maxPx, 'image/jpeg');
      this.clear(this.floorGroup);
      this.clear(this.cutGroup);
    }
    if (kept.floor.length) this.floorGroup.add(...kept.floor);
    if (kept.cut.length) this.cutGroup.add(...kept.cut);
    this.mirrorY = kept.mirrorY;
    others.forEach((o, i) => (o.visible = othersShown[i]));
    this.sun.position.copy(sun.p);
    this.sun.target.position.copy(sun.t);
    this.sun.target.updateMatrixWorld();
    this.sun.intensity = sun.i;
    this.castWalls(true);

    hide.forEach((o, i) => (o.visible = shown[i]));
    interiorUniforms.pisaOn.value = indoors;
    return floors;
  }

  /**
   * Close-ups alone, as the quote takes them (Tai 2026-12-10: the shop shows each tile this way): every
   * product metered first, the view put back after. Drawn on the view's own canvas, so for a page that is
   * not being looked at (scripts/shop-shots.mjs), not in front of a customer.
   */
  async closeUps(samples: { key: string; region: FloorRegion; layout: Layout; product: Product; groutHex: string }[], maxPx = 900, aspect = 4 / 3): Promise<Record<string, string>> {
    await Promise.all(samples.map((s) => new Promise<void>((done) => {
      if (this.metered.has(s.product.id)) return done();
      this.meter(s.product, done);
      setTimeout(done, 5000);
    })));
    const W = this.host.clientWidth, H = this.host.clientHeight;
    if (!W || !H) return {};
    const keep = { p: this.camera.position.clone(), t: this.controls.target.clone(), o: this.offsetY };
    const exposure = this.renderer.toneMappingExposure;
    const range = [this.controls.minDistance, this.controls.maxDistance];
    this.controls.minDistance = 0;
    this.controls.maxDistance = Infinity;
    this.tween = null;
    const gridShown = this.grid.mesh.visible;
    const floors = this.closeUpPass(samples, exposure, W, H, maxPx, aspect);
    this.grid.mesh.visible = gridShown;
    this.renderer.toneMappingExposure = exposure;
    [this.controls.minDistance, this.controls.maxDistance] = range;
    this.apply(keep);
    this.aoLevel = 0;
    this.dirty = true;
    return floors;
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.resize.disconnect();
    this.controls.dispose();
    this.clear(this.floorGroup);
    this.clear(this.cutGroup);
    this.clear(this.roomGroup);
    this.clear(this.wallGroup);
    this.clear(this.skirtGroup);
    this.clear(this.aoGroup);
    this.clear(this.selGroup);
    this.clear(this.handleGroup);
    this.ann.clear();
    this.planWalls.clear();
    for (const t of this.textures.values()) t.dispose();
    this.reflection.dispose();
    this.probeCam.renderTarget.dispose();
    this.shadowPass.dispose();
    for (const c of this.ceilingGroup.children) (c as THREE.Mesh).geometry.dispose();
    this.ao?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
