import * as THREE from 'three';
import type { Pt } from '../engine/types';

/*
 * The designer's workshop around the room: a light studio backdrop, a fine drafting grid on the
 * ground that fades away from the room, the room's shadows on that ground, and soft contact
 * shading where walls and furniture meet the floor (what a renderer's ambient occlusion would add).
 */

/** Light studio backdrop: brighter behind the room, a little deeper towards the edges of the screen. */
export function studioBackdrop(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(256, 210, 30, 256, 256, 400);
  grad.addColorStop(0, '#f7f8fa');
  grad.addColorStop(1, '#dce2ea');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const GRID_VERT = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

// Lines are drawn by distance in screen pixels (fwidth), so they stay one crisp hairline at any zoom.
// The 10 cm lines fade out before they get dense enough to shimmer; everything fades away from the room.
const GRID_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform vec2 uCenter;
uniform float uRadius;
varying vec3 vWorld;
float hairline(vec2 p, float cell, float px) {
  vec2 q = p / cell;
  vec2 g = abs(fract(q - 0.5) - 0.5) / fwidth(q);
  return 1.0 - smoothstep(px - 0.5, px + 0.5, min(g.x, g.y));
}
void main() {
  vec2 p = vWorld.xz;
  float mpp = max(fwidth(p.x), fwidth(p.y)); // metres per pixel here
  float minor = hairline(p, 0.1, 0.5) * smoothstep(10.0, 22.0, 0.1 / mpp);
  float major = hairline(p, 1.0, 0.8) * smoothstep(2.5, 6.0, 1.0 / mpp);
  float fade = 1.0 - smoothstep(uRadius * 0.3, uRadius, length(p - uCenter));
  float a = max(minor * 0.06, major * 0.15) * fade;
  if (a < 0.002) discard;
  gl_FragColor = vec4(uColor, a);
  #include <colorspace_fragment>
}`;

const GROUND = 400; // m: big enough to reach the horizon at the angles the camera allows

/** The drafting grid on the ground. Call `place` when the room moves or changes size. */
export function gridFloor() {
  const uniforms = { uColor: { value: new THREE.Color('#1e3a5f') }, uCenter: { value: new THREE.Vector2() }, uRadius: { value: 12 } };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(GROUND, GROUND).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({ uniforms, vertexShader: GRID_VERT, fragmentShader: GRID_FRAG, transparent: true, depthWrite: false, toneMapped: false }),
  );
  mesh.position.y = -0.004;
  mesh.renderOrder = 1;
  return {
    mesh,
    place(cx: number, cz: number, spanM: number) {
      uniforms.uCenter.value.set(cx, cz);
      uniforms.uRadius.value = Math.max(7, spanM * 1.8);
      mesh.position.x = cx;
      mesh.position.z = cz;
    },
  };
}

/** Ground that shows only the shadows falling on it (walls and columns casting outside the room). */
export function shadowGround(): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(GROUND, GROUND).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: '#1b2433', opacity: 0.16, depthWrite: false }));
  m.position.y = -0.003;
  m.receiveShadow = true;
  m.renderOrder = 2;
  return m;
}

/** A soft dark pad under the room's box, so the room sits on the ground instead of floating. */
export function groundPad(widthM: number, depthM: number): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const pad = 44; // px of blur around the room's box (canvas covers box + 2 * margin)
  // draw the box off canvas and keep only its shadow: a blur every browser supports
  g.shadowColor = 'rgba(0,0,0,0.55)';
  g.shadowBlur = 36;
  g.shadowOffsetX = 1000;
  g.fillRect(pad - 1000, pad, 256 - pad * 2, 256 - pad * 2);
  const t = new THREE.CanvasTexture(c);
  const margin = 0.9;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(widthM + margin * 2, depthM + margin * 2).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false }),
  );
  m.position.y = -0.002;
  m.renderOrder = 3;
  return m;
}

let fadeTex: THREE.Texture | null = null;
/** 0..1 across the strip: dark at the edge it hugs, nothing at the far side (eased like real occlusion). */
function stripFade(): THREE.Texture {
  if (fadeTex) return fadeTex;
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 128;
  const g = c.getContext('2d')!;
  for (let y = 0; y < 128; y++) {
    const t = y / 127;
    g.fillStyle = `rgba(0,0,0,${Math.pow(1 - t, 2.2).toFixed(3)})`;
    g.fillRect(0, y, 4, 1);
  }
  fadeTex = new THREE.CanvasTexture(c);
  fadeTex.userData.keep = true;
  return fadeTex;
}

/**
 * Soft shading on the floor along plan edges a->b, reaching `widthMm` to the left of each edge
 * (into the room for a counter-clockwise outline), at height `y` m just above the tiles.
 */
export function contactShade(edges: [Pt, Pt][], widthMm: number, y: number, strength: number): THREE.Mesh | null {
  if (!edges.length) return null;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const [a, b] of edges) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 1) continue;
    const nx = (-dy / len) * widthMm, ny = (dx / len) * widthMm;
    const k = pos.length / 3;
    for (const [p, v] of [[a, 0], [b, 0], [{ x: b.x + nx, y: b.y + ny }, 1], [{ x: a.x + nx, y: a.y + ny }, 1]] as [Pt, number][]) {
      pos.push(p.x / 1000, y, -p.y / 1000);
      uv.push(0.5, 1 - v);
    }
    idx.push(k, k + 2, k + 1, k, k + 3, k + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const mat = new THREE.MeshBasicMaterial({ map: stripFade(), transparent: true, opacity: strength, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 4;
  return m;
}
