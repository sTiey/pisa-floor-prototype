import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildSet as balconySet } from '../vendor/railSystem/balcony.mjs';
import { buildSet as stairSet } from '../vendor/railSystem/stair.mjs';
import { readData } from '../vendor/railSystem/data.mjs';
import type { Piece, Seg } from '../vendor/railSystem';
import { stairOf, stepTopAt } from '../engine/stair';
import { pillarsOf } from '../rail/balcony';
import type { PlacedBalcony, PlacedStair } from '../rail/design';
import { hasPart, patternsFor } from '../rail/parts';
import type { RailStairPlan } from '../rail/stairBody';
import type { RailRun } from './pisaRail';
import { faceTheEye, railLight, steelMaterial } from './steel';
import { lightIndoors } from './interiorLight';

/*
 * The company's real rail (Tai 2026-12-11: "เอาพวกโมเดลสินค้าจริงมา"): Tai's locked calculators
 * (src/vendor/railSystem, copied by scripts/sync-rail-system.mjs) say which Pisa part goes where, and the
 * parts are Pisa's own GLB files (public/rail). This file only does what the Blender assembler
 * (D:\ระบบคำนวนการจัดวางสินค้า\2-ประกอบใน-blender\8-ประกอบบันไดแบบPisa.py) does with the calculators' result,
 * in three.js, where the files load in the calculators' own frame (x along the run, y up, z deep): the
 * placement (root_matrix), the joints stretched and cut in two (stretch_copy, split_end) and the colours.
 * Loaded on its own chunk: the calculators' tables are ~0.6 MB.
 */

/** The default rail until customers pick their own (Tai 2026-12-11): H4 handrail, 12 mm, 3" posts. */
const SPEC = {
  handrail: 'H4',
  spec: '12',
  pillar: '3',
  // round pickets between ovals on a straddling plate (Pisa's "คร่อม"), black with sahara: a sahara handrail and
  // rings on the pickets (Tai 2026-12-11, from a picture of Pisa's own: "ลายแท่งประดับเอาลายนี้สีนี้เลย")
  patterns: [{ id: 'KN-003RD' }, { id: 'KN-75DLE', usePlat: true }],
  colorTheme: 'ดำ+ซาฮาร่า',
} as const;
/** The rail's pitch on a stair (the calculators' default; stair.ts locks the stair's own pitch to it). */
export const RAIL_SLOPE = 32.71;

// ---- the run's lengths from the app's posts: a post-to-post distance is linear in the calculators' length ----
const quiet = <T>(f: () => T): T => {
  const log = console.log;
  console.log = () => {};
  try {
    return f();
  } finally {
    console.log = log;
  }
};
const post = (segs: Seg[], id: string) => segs.flatMap((s) => s.parts).find((p) => p.pieceId === id)!.pos;
const flatDist = (a: number[], b: number[]) => Math.hypot(b[0] - a[0], b[2] - a[2]);
/** Post spacing = k·length + c, for a balcony side and for a stair flight (measured from the calculators once). */
function fitLine(build: (o: number) => Seg[]): { k: number; c: number } {
  const d = (o: number) => {
    const s = build(o);
    return flatDist(post(s, 'post_bot'), post(s, 'post_top'));
  };
  const d2 = d(2), d4 = d(4);
  return { k: (d4 - d2) / 2, c: d2 - (d4 - d2) };
}
let sideLine: { k: number; c: number } | null = null;
let flightLine: { k: number; c: number } | null = null;
const side = () => (sideLine ??= quiet(() => fitLine((o) => balconySet({ ...SPEC, name: 'fit', shape: 'STRAIGHT', segments: [o], pillarCount: 2 }))));
const flight = () => (flightLine ??= quiet(() => fitLine((o) => stairSet({ ...SPEC, name: 'fit', shape: 'I_STAIR', segments: [o], slope: RAIL_SLOPE }))));
const lengthOf = (d: number, l: { k: number; c: number }) => Math.max(0.1, (d - l.c) / l.k);

type Pt3 = { x: number; y: number; foot: number };
const dist = (a: Pt3, b: Pt3) => Math.hypot(b.x - a.x, b.y - a.y) / 1000;

// the stair's going is fitted to the rail (engine/stair.ts railGoing): the posts' run gives each length
const stairSets = (n: Pt3[]) => {
  const o = (i: number) => lengthOf(dist(n[i], n[i + 1]), flight());
  const set =
    n.length === 2 ? { shape: 'I_STAIR', segments: [o(0)] }
    : n.length === 3 ? { shape: 'L_STAIR', segments: [o(0), o(1)] }
    : {
        shape: 'U_STAIR',
        segments: [o(0), dist(n[1], n[2]), o(2)],
        // the short level run across the landing takes plain pickets: an oval there read as a capsule (Tai 2026-12-11)
        patterns: SPEC.patterns.map((p) => (p.id === 'KN-75DLE' ? { ...p, segments: [1, 3] } : p)),
      };
  return quiet(() => stairSet({ ...SPEC, name: 'stair', ...set, slope: RAIL_SLOPE }));
};
/** The calculators' sets for a run, each with the app post its first post stands on and the post it runs to. */
export function setsOf(run: Extract<RailRun, { nodes: unknown }>): { segs: Seg[]; from: Pt3; to: Pt3; mirror: boolean }[] {
  const n = run.nodes;
  if (run.kind === 'balcony') {
    // one straight side per edge, each with the post at its start; an open run's last side has both
    // (the calculators' L and U shapes hold only one or two corners; a balcony can have more)
    const count = run.closed ? n.length : n.length - 1;
    return Array.from({ length: count }, (_, i) => {
      const a = n[i], b = n[(i + 1) % n.length];
      const segs = quiet(() =>
        balconySet({ ...SPEC, name: `b${i}`, shape: 'STRAIGHT', segments: [lengthOf(dist(a, b), side())], pillarCount: !run.closed && i === count - 1 ? 2 : 1 }),
      );
      return { segs, from: a, to: b, mirror: false };
    });
  }
  return [{ segs: stairSets(n), from: n[0], to: n[1], mirror: run.mirror }];
}

// ---- parts ----
interface Part {
  geo: THREE.BufferGeometry;
  /** Width along x and middle height (root_matrix: scaleLen, centerY). */
  wx: number;
  cy: number;
  /** Its lowest point (a post's foot). */
  minY: number;
}
const loader = new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath(`${import.meta.env.BASE_URL}rail/draco/`));
const parts = new Map<string, Promise<Part>>();
const keepNormals = (g: THREE.BufferGeometry) => {
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', g.getAttribute('position'));
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  out.setAttribute('normal', g.getAttribute('normal'));
  if (g.index) out.setIndex(g.index);
  return out.index ? out.toNonIndexed() : out;
};
/** A Pisa file as one geometry in its own frame (each node's transform applied), the accent faces as group 1. */
function part(code: string): Promise<Part> {
  let p = parts.get(code);
  if (!p) {
    p = loader.loadAsync(`${import.meta.env.BASE_URL}rail/${code.replace(/[^\w().-]/g, '_')}.glb`).then((gltf) => {
      gltf.scene.updateMatrixWorld(true);
      const base: THREE.BufferGeometry[] = [], accent: THREE.BufferGeometry[] = [];
      gltf.scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        const isAccent = /accent/i.test(o.name) || mats.some((m) => /accent/i.test(m.name));
        (isAccent ? accent : base).push(keepNormals(o.geometry.clone().applyMatrix4(o.matrixWorld)));
      });
      const groups = [base, accent].filter((g) => g.length).map((g) => mergeGeometries(g)!);
      const geo = groups.length > 1 ? mergeGeometries(groups, true)! : groups[0];
      if (groups.length === 1) geo.addGroup(0, geo.getAttribute('position').count, accent.length ? 1 : 0);
      geo.computeBoundingBox();
      const b = geo.boundingBox!;
      return { geo, wx: b.max.x - b.min.x, cy: (b.min.y + b.max.y) / 2, minY: b.min.y };
    });
    parts.set(code, p);
  }
  return p;
}

/** stretch_copy + split_end: a joint drawn for a 1 m rail, its two ends moved apart to the rail's length, one end kept. */
function jointEnd(src: THREE.BufferGeometry, len: number, slopeDeg: number, end: 'ล่าง' | 'บน'): THREE.BufferGeometry {
  const g = src.clone();
  const h = (Math.abs(len) - 1) / 2, s = (slopeDeg * Math.PI) / 180, a = h * Math.cos(s), n = h * Math.sin(s);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    if (x > 0.05) pos.setXY(i, x + a, pos.getY(i) + n);
    else if (x < -0.05) pos.setXY(i, x - a, pos.getY(i) - n);
  }
  // the faces left once the other end's points are gone (bmesh delete VERTS)
  const keep = (x: number) => (end === 'ล่าง' ? x <= 0 : x >= 0);
  const nor = g.getAttribute('normal') as THREE.BufferAttribute;
  const P: number[] = [], N: number[] = [];
  const groups: { start: number; count: number; materialIndex: number }[] = [];
  for (const grp of g.groups.length ? g.groups : [{ start: 0, count: pos.count, materialIndex: 0 }]) {
    const start = P.length / 3;
    for (let t = grp.start; t < grp.start + grp.count; t += 3) {
      if (![t, t + 1, t + 2].every((i) => keep(pos.getX(i)))) continue;
      for (const i of [t, t + 1, t + 2]) {
        P.push(pos.getX(i), pos.getY(i), pos.getZ(i));
        N.push(nor.getX(i), nor.getY(i), nor.getZ(i));
      }
    }
    groups.push({ start, count: P.length / 3 - start, materialIndex: grp.materialIndex ?? 0 });
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  for (const grp of groups) if (grp.count) out.addGroup(grp.start, grp.count, grp.materialIndex);
  g.dispose();
  return out;
}

/** A part mirrored in its own z, its faces turned round to face out again. */
function mirrored(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = src.clone();
  for (const name of ['position', 'normal']) {
    const a = g.getAttribute(name) as THREE.BufferAttribute;
    for (let i = 0; i < a.count; i++) a.setZ(i, -a.getZ(i));
  }
  // non-indexed triangles (keepNormals): swap each triangle's last two corners
  for (const name of ['position', 'normal']) {
    const a = g.getAttribute(name) as THREE.BufferAttribute;
    for (let t = 0; t + 2 < a.count; t += 3) {
      const x = a.getX(t + 1), y = a.getY(t + 1), z = a.getZ(t + 1);
      a.setXYZ(t + 1, a.getX(t + 2), a.getY(t + 2), a.getZ(t + 2));
      a.setXYZ(t + 2, x, y, z);
    }
  }
  return g;
}

/** root_matrix: where a part stands in its set. */
function rootMatrix(p: Piece, info: Part): THREE.Matrix4 {
  const [x, y0, z] = p.pos;
  const y = p.centerY ? y0 - info.cy : y0;
  const sx = p.scaleLen ? p.scaleLen / info.wx : 1;
  const S = new THREE.Matrix4().makeScale(sx, (p.mirrorY ? -1 : 1) * (p.scaleY ?? 1), p.mirrorZ ? -1 : 1);
  const R = new THREE.Matrix4().makeRotationY(p.addRotY ?? 0).multiply(new THREE.Matrix4().makeRotationZ(p.rotZ ?? 0));
  return new THREE.Matrix4().makeTranslation(x, y, z).multiply(R).multiply(S);
}

// ---- colours: Pisa's own values (color_role, pisa_material of the assembler) ----
const COLORS = readData('./ข้อมูล/สี-วัสดุ.json').colors;
const THEMES = readData('./ข้อมูล/สี-ชุดสำเร็จรูป.json').themes;
type Role = 'post' | 'picket' | 'topRail' | 'botRail';
const roleOf = (pid: string): Role =>
  /^(post_|mid_post|cap_)/.test(pid) ? 'post'
  : pid.startsWith('picket') ? 'picket'
  : pid.startsWith('kno_bot') ? 'botRail'
  : pid.includes('top') || /^(kno_top|decor)/.test(pid) ? 'topRail'
  : 'botRail';
const themeColors = (name: string): Record<Role, string> => {
  const t = THEMES.find((x: { name: string }) => x.name === name);
  return { topRail: t.top_rail, botRail: t.bot_rail, picket: t.picket, post: t.post };
};
const mats = new Map<string, THREE.Material>();
function material(code: string, accent: boolean): THREE.Material {
  // black (Pisa's black is #4b4b50, the base of the two-tone P_B_* too): the steel (steel.ts) in place of Pisa's web values
  const hex = ((accent && (COLORS[code].accent_hex ?? '').trim()) || COLORS[code].hex || '').toLowerCase();
  if (hex === '#4b4b50') return steelMaterial();
  // every other colour: that colour, at Pisa's metalness, on the steel's surface (steel.ts)
  const met = accent && (COLORS[code].accent_hex ?? '').trim() ? (COLORS[code].accent_metalness ?? 0.8) : (COLORS[code].metalness ?? 0.65);
  if (hex) return steelMaterial(hex, met);
  const key = `${code}|${accent}`;
  let m = mats.get(key);
  if (!m) {
    const C = COLORS[code];
    const two = !!(C.accent_hex ?? '').trim();
    const a = accent && two;
    const met = a ? (C.accent_metalness ?? 0.8) : (C.metalness ?? 0.65);
    m = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(a ? C.accent_hex.trim() : C.hex || '#030303'),
      metalness: met,
      roughness: a ? (C.accent_roughness ?? 0.3) : (C.roughness ?? 0.3),
      clearcoat: a ? 0.15 : two ? (met > 0.5 ? 0.1 : 0) : (C.clearcoat ?? 0.1),
      clearcoatRoughness: a ? 0.3 : two ? 0.4 : (C.clearcoat_roughness ?? 0.4),
      ior: a ? (C.accent_ior ?? 1.5) : (C.ior ?? 1.5),
      emissive: new THREE.Color(a ? (C.accent_emissive_hex ?? '#000000') : (C.emissive_hex ?? '#000000')),
      emissiveIntensity: a ? (C.accent_emissive_intensity ?? 0) : (C.emissive_intensity ?? 0),
      side: THREE.DoubleSide, // as Pisa's files ask (see steel.ts)
    });
    m.onBeforeCompile = (shader) => {
      lightIndoors(shader);
      faceTheEye(shader);
      railLight(shader);
    };
    m.customProgramCacheKey = () => 'pisa-rail';
    mats.set(key, m);
  }
  return m;
}

/** A post's foot moved down (or up) by `by` metres, its top where it was: cut on site to the step it stands on. */
function cutFoot(src: THREE.BufferGeometry, by: number): THREE.BufferGeometry {
  const g = src.clone(), pos = g.getAttribute('position') as THREE.BufferAttribute;
  g.computeBoundingBox();
  const low = g.boundingBox!.min.y + 0.3;
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) < low) pos.setY(i, pos.getY(i) - by);
  return g;
}

/**
 * Pieces as meshes, instanced, set on the plan by `frame`. `floorAt`: the height (m) of what a post stands on at a spot
 * of the plan's world, where posts are cut to it (a stair's steps); none: as the calculators leave them.
 */
async function assemble(all: { p: Piece; slope: number }[], frame: THREE.Matrix4, colors: Record<Role, string>, castShadow: boolean, floorAt?: (x: number, z: number) => number | null): Promise<THREE.Group> {
  const out = new THREE.Group();
  const infos = new Map(await Promise.all([...new Set(all.map((a) => a.p.code))].map(async (c) => [c, await part(c)] as const)));
  const batches = new Map<string, { geo: THREE.BufferGeometry; role: Role; at: THREE.Matrix4[] }>();
  for (const { p, slope } of all) {
    const info = infos.get(p.code)!;
    const role = roleOf(p.pieceId);
    const root = rootMatrix(p, info);
    for (const end of p.jointLen ? (['ล่าง', 'บน'] as const) : [null]) {
      const eo = (end && p.endOff?.[end]) || [0, 0, 0];
      const m = frame.clone().multiply(new THREE.Matrix4().makeTranslation(eo[0], eo[1], eo[2] ?? 0)).multiply(root);
      let cut = 0;
      if (floorAt && /^(post_|mid_post)/.test(p.pieceId)) {
        const foot = new THREE.Vector3(0, info.minY, 0).applyMatrix4(m), on = floorAt(foot.x, foot.z);
        if (on !== null && Math.abs(foot.y - on) > 0.0005) cut = Math.round((foot.y - on) * 1e4) / 1e4;
      }
      // a mirrored part (every picket is: mirrorZ; a stair turning left): three turns a mesh's faces round
      // for a mirrored object, never for one instance, so its faces showed inside out (pale grey pickets);
      // the mirror goes into a copy of the part instead
      const flip = m.determinant() < 0;
      const key = (end ? `${p.code}|${p.jointLen}|${slope}|${end}|${role}` : `${p.code}|${role}`) + (flip ? '|mirror' : '') + (cut ? `|${cut}` : '');
      let b = batches.get(key);
      if (!b) {
        const whole = end ? jointEnd(info.geo, p.jointLen!, slope, end) : info.geo;
        const geo = cut ? cutFoot(whole, cut) : whole;
        batches.set(key, (b = { geo: flip ? mirrored(geo) : geo, role, at: [] }));
      }
      b.at.push(flip ? m.multiply(new THREE.Matrix4().makeScale(1, 1, -1)) : m);
    }
  }
  for (const b of batches.values()) {
    const code = colors[b.role];
    const mesh = new THREE.InstancedMesh(b.geo, [material(code, false), material(code, true)], b.at.length);
    b.at.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.computeBoundingSphere();
    // the sun's shadow only from a balcony's rail, out in the sun: a stair's rail stands inside, where no
    // sun falls (interiorLight.ts), and cast through the walls' own shadow its pickets lit stripes into it
    // (Tai 2026-12-11 "แสงลอดออกมาหรือเปล่า")
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    out.add(mesh);
  }
  return out;
}

/** A run's rail as meshes, in the plan's world (metres, X = x, Z = -y), its parts instanced. */
export async function buildRail(run: RailRun): Promise<THREE.Group> {
  if (run.kind === 'placed-stair') return placedStair(run);
  if (run.kind === 'placed-balcony') return placedBalcony(run);
  const out = new THREE.Group();
  const colors = themeColors(SPEC.colorTheme);
  for (const set of setsOf(run)) {
    const all = set.segs.flatMap((seg) => seg.parts.map((p) => ({ p, slope: seg.slope })));
    // the set's frame onto the plan: its first post on the run's first post, its run along the run
    const p0 = post(set.segs, 'post_bot');
    const foot0 = (await part(set.segs[0].parts.find((p) => p.pieceId === 'post_bot')!.code)).minY;
    const dx = set.to.x - set.from.x, dy = set.to.y - set.from.y;
    const frame = new THREE.Matrix4()
      .makeTranslation(set.from.x / 1000, set.from.foot / 1000, -set.from.y / 1000)
      .multiply(new THREE.Matrix4().makeRotationY(Math.atan2(dy, dx)))
      .multiply(new THREE.Matrix4().makeScale(1, 1, set.mirror ? -1 : 1))
      .multiply(new THREE.Matrix4().makeTranslation(-p0[0], -p0[1] - foot0, -p0[2]));
    out.add(await assemble(all, frame, colors, run.kind === 'balcony'));
  }
  return out;
}

// ---- a rail as designed in Pisa (rail/design.ts): the calculators given its own shape, lengths and parts ----

/** The calculators' set for a placed rail: exactly what Pisa builds for it, but for parts there is no file of. */
export function segsOf(rail: PlacedStair | PlacedBalcony): Seg[] {
  const stair = 'rot' in rail, { look, shape } = rail;
  // the standard oval on a short level run across a landing read as a capsule (Tai 2026-12-11): plain pickets there;
  // a design from Pisa says where its pickets go (`segments`) and keeps it
  const short = (shape === 'U_STAIR' || shape === 'U_STEP') && rail.lengths[1] < 100;
  const patterns = patternsFor(look, stair ? 'stair' : 'balcony').map((p) => (short && p.usePlat && p.segments === undefined ? { ...p, segments: [1, 3] } : p));
  const set = {
    name: 'rail', shape, handrail: look.handrail, spec: look.spec, pillar: look.pillarSize, postCap: look.postCap, patterns,
    segments: rail.lengths.map((l) => l / 100), slope: RAIL_SLOPE,
    ...Object.fromEntries((rail.skipPicket ?? []).flatMap((v, i) => (v ? [[`skipPicketSeg${i + 1}`, true]] : []))),
  };
  const segs = quiet(() => (stair ? stairSet(set) : balconySet({ ...set, pillarCount: pillarsOf(rail as PlacedBalcony) })));
  // whatever else there is no file of is left out rather than stopping the whole rail
  return segs.map((s) => ({ ...s, parts: s.parts.filter((p) => hasPart(p.code)) }));
}
const colorsOf = (c: PlacedStair['look']['colors']): Record<Role, string> => {
  const std = themeColors(SPEC.colorTheme);
  return { topRail: COLORS[c.topRail] ? c.topRail : std.topRail, botRail: COLORS[c.botRail] ? c.botRail : std.botRail, picket: COLORS[c.picket] ? c.picket : std.picket, post: COLORS[c.post] ? c.post : std.post };
};

async function placedStair({ rail, at }: Extract<RailRun, { kind: 'placed-stair' }>): Promise<THREE.Group> {
  const segs = segsOf(rail), st = stairOf({ kind: 'stair', rail })! as RailStairPlan;
  const p0 = post(segs, 'post_bot');
  const foot0 = (await part(segs[0].parts.find((p) => p.pieceId === 'post_bot')!.code)).minY;
  const { run } = st;
  const frame = new THREE.Matrix4()
    .makeTranslation((at.x + run.at.x) / 1000, run.foot / 1000, -(at.y + run.at.y) / 1000)
    .multiply(new THREE.Matrix4().makeRotationY(Math.atan2(run.dir.y, run.dir.x)))
    .multiply(new THREE.Matrix4().makeScale(1, 1, rail.turn === 'LEFT' ? -1 : 1))
    .multiply(new THREE.Matrix4().makeTranslation(-p0[0], -p0[1] - foot0, -p0[2]));
  return assemble(segs.flatMap((s) => s.parts.map((p) => ({ p, slope: s.slope }))), frame, colorsOf(rail.look.colors), false, (x, z) => {
    const top = stepTopAt(st, x * 1000 - at.x, -z * 1000 - at.y);
    return top === null ? null : top / 1000;
  });
}

async function placedBalcony({ rail, origin, out }: Extract<RailRun, { kind: 'placed-balcony' }>): Promise<THREE.Group> {
  const segs = segsOf(rail), m = rail.mirrored ? -1 : 1;
  // their x along the front (to the right for one looking out), their z back to the house
  const frame = new THREE.Matrix4().makeBasis(new THREE.Vector3(m * out.y, 0, m * out.x), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-out.x, 0, out.y)).setPosition(origin.x / 1000, 0, -origin.y / 1000);
  return assemble(segs.flatMap((s) => s.parts.map((p) => ({ p, slope: s.slope }))), frame, colorsOf(rail.look.colors), true);
}

/**
 * A Pisa product built whole by the company's recipe (spe-product-blender: the single door, one window sash;
 * public/pisa-products, made as scripts/pisa-product-glb.py says): one geometry per colour, coloured as the rails
 * are. Its own frame: metres, x across it (centred), y up from its foot, z through it (front: +z).
 * Its materials are named for their Pisa colour, "สีPisa·<code>", the accent "·ปัด" after it.
 */
const products = new Map<string, Promise<THREE.Group>>();
export function pisaProduct(name: 'door' | 'win1'): Promise<THREE.Group> {
  let p = products.get(name);
  if (!p) {
    p = loader.loadAsync(`${import.meta.env.BASE_URL}pisa-products/${name}.glb`).then((gltf) => {
      gltf.scene.updateMatrixWorld(true);
      const by = new Map<string, THREE.BufferGeometry[]>();
      gltf.scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const m = (Array.isArray(o.material) ? o.material[0] : o.material) as THREE.Material;
        const key = m.name.replace(/^สีPisa·/, '');
        by.set(key, [...(by.get(key) ?? []), keepNormals(o.geometry.clone().applyMatrix4(o.matrixWorld))]);
      });
      const g = new THREE.Group();
      for (const [key, geos] of by) {
        const accent = key.endsWith('·ปัด');
        const code = key.replace(/·ปัด$/, '');
        const mesh = new THREE.Mesh(mergeGeometries(geos)!, material(COLORS[code] ? code : 'BLACK', accent));
        // no sun shadow: the shadows are laid only when a caster moves, and a door goes with its wall as the view turns
        mesh.receiveShadow = true;
        mesh.userData.shared = true;
        g.add(mesh);
      }
      return g;
    });
    products.set(name, p);
  }
  return p.then((g) => g.clone());
}
