import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { RailLayout } from '../engine/rail';

/*
 * The Pisa rail as plain steel shapes, sized from Pisa's own models (stair_project pisa_rules/model_bbox.json):
 * a 3" square post (STC-KN1, 130 mm base plate) with a ball cap, a narrower mid post (STC-2KN2T) up to the
 * handrail, an H4 handrail (50 x 32 mm), an H22 bottom rail (25 x 25 mm) and 12 mm pickets. One merged mesh
 * per run, black (Pisa S_BLACK). Not Pisa's GLB models: their placement tables are a later round.
 * Plan mm -> world m: X = x, Z = -y, Y up.
 */

const POST_M = 0.075, PLATE_M = 0.13, PLATE_H_M = 0.016, CAP_R_M = 0.032, POST_OVER_M = 0.03;
const MID_M = 0.05;
const HAND = { w: 0.05, h: 0.032 }, BOTTOM = { w: 0.025, h: 0.025 };
const PICKET_M = 0.012;

let steel: THREE.MeshStandardMaterial | null = null;
/** Pisa S_BLACK: powder-coated steel, a soft sheen. */
export function railMaterial(): THREE.MeshStandardMaterial {
  steel ??= new THREE.MeshStandardMaterial({ color: '#2a2c30', metalness: 0.3, roughness: 0.45 });
  return steel;
}

const at = (x: number, y: number, z: number) => new THREE.Vector3(x / 1000, z / 1000, -y / 1000);

/** A bar of section w x h (m) from p to q, its height kept upright (a handrail on a slope tilts, never rolls). */
function bar(p: THREE.Vector3, q: THREE.Vector3, w: number, h: number, rounded: boolean): THREE.BufferGeometry {
  const L = p.distanceTo(q);
  const g = rounded ? new RoundedBoxGeometry(L, h, w, 2, Math.min(w, h) * 0.45) : new THREE.BoxGeometry(L, h, w);
  const x = q.clone().sub(p).normalize();
  const side = new THREE.Vector3().crossVectors(x, new THREE.Vector3(0, 1, 0));
  if (side.lengthSq() < 1e-9) side.set(0, 0, 1);
  side.normalize();
  const up = new THREE.Vector3().crossVectors(side, x).normalize();
  const m = new THREE.Matrix4().makeBasis(x, up, side).setPosition(p.clone().add(q).multiplyScalar(0.5));
  return g.applyMatrix4(m);
}

/** A vertical box from y0 to y1 m standing at (x, z) m. */
function upright(x: number, z: number, y0: number, y1: number, w: number, rounded = true): THREE.BufferGeometry {
  const h = Math.max(0.001, y1 - y0);
  const g = rounded ? new RoundedBoxGeometry(w, h, w, 2, Math.min(0.006, w / 4)) : new THREE.BoxGeometry(w, h, w);
  return g.translate(x, y0 + h / 2, z);
}

/** Merge pieces of mixed kinds on the attributes they all share. */
function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const clean = parts.map((g) => {
    const out = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'uv']) out.setAttribute(k, g.getAttribute(k).clone());
    if (g.index) out.setIndex(g.index.clone());
    g.dispose();
    return out.index ? out.toNonIndexed() : out;
  });
  return mergeGeometries(clean) ?? new THREE.BufferGeometry();
}

/** One run of rail: posts with caps, mid posts, handrail, bottom rail and pickets, `lift` mm above the heights given. */
export function railMesh(r: RailLayout, lift = 0): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  const up = (v: number) => (v + lift) / 1000;
  for (const p of r.posts) {
    const c = at(p.x, p.y, 0);
    const foot = up(p.foot), top = up(p.top) + HAND.h / 2 + POST_OVER_M;
    parts.push(upright(c.x, c.z, foot, foot + PLATE_H_M, PLATE_M));
    parts.push(upright(c.x, c.z, foot, top, POST_M));
    parts.push(new THREE.CylinderGeometry(0.018, 0.024, 0.016, 16).translate(c.x, top + 0.008, c.z));
    parts.push(new THREE.SphereGeometry(CAP_R_M, 20, 12).translate(c.x, top + 0.016 + CAP_R_M * 0.9, c.z));
  }
  for (const m of r.mids) {
    const c = at(m.x, m.y, 0);
    parts.push(upright(c.x, c.z, up(m.foot), up(m.top) - HAND.h / 2, MID_M));
    parts.push(upright(c.x, c.z, up(m.foot), up(m.foot) + 0.008, MID_M + 0.03));
  }
  for (const s of r.spans) {
    parts.push(bar(at(s.a.x, s.a.y, s.a.top + lift), at(s.b.x, s.b.y, s.b.top + lift), HAND.w, HAND.h, true));
    parts.push(bar(at(s.a.x, s.a.y, s.a.bottom + lift), at(s.b.x, s.b.y, s.b.bottom + lift), BOTTOM.w, BOTTOM.h, false));
  }
  for (const k of r.pickets) {
    const c = at(k.x, k.y, 0);
    parts.push(upright(c.x, c.z, up(k.bottom) + BOTTOM.h / 2, up(k.top) - HAND.h / 2, PICKET_M, false));
  }
  const mesh = new THREE.Mesh(merge(parts), railMaterial());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
