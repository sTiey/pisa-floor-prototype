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

/**
 * Outside, seen from a room: a bright hazy sky over tree tops far off, all out of focus. Drawn very small and shown
 * large, which is the blur (a canvas filter is not there in Safari). The horizon is half way down, the camera being level.
 */
export function skyBackdrop(): THREE.Texture {
  const W = 72, H = 72;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#9fc2e2');
  grad.addColorStop(0.3, '#cfe1ef');
  grad.addColorStop(0.48, '#f6f4ee');
  grad.addColorStop(0.56, '#dfe6d6');
  grad.addColorStop(1, '#8fa07f');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  // tree tops, the far ones paler and higher; the same every time
  let seed = 7;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const [y, size, n, tone] of [[0.525, 3.2, 34, '#b9c9ad'], [0.57, 4.2, 30, '#93ab83'], [0.64, 5.5, 26, '#72906a'], [0.76, 8, 22, '#587650']] as const)
    for (let k = 0; k < n; k++) {
      g.globalAlpha = 0.5 + 0.35 * r();
      g.fillStyle = tone;
      g.beginPath();
      g.arc(((k + r()) / n) * W, H * y + size * (0.6 + 0.8 * r()), size * (0.7 + 0.6 * r()), 0, 7);
      g.fill();
    }
  const big = document.createElement('canvas');
  big.width = big.height = 1024;
  const b = big.getContext('2d')!;
  b.imageSmoothingQuality = 'high';
  // twice enlarged: smooth, no squares
  const mid = document.createElement('canvas');
  mid.width = mid.height = 256;
  const m = mid.getContext('2d')!;
  m.imageSmoothingQuality = 'high';
  m.drawImage(c, 0, 0, 256, 256);
  b.drawImage(mid, 0, 0, 1024, 1024);
  const t = new THREE.CanvasTexture(big);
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
/** Thickness of the slab the room stands on; the workshop ground is just below it. */
export const PLINTH_M = 0.04;

/** The drafting grid on the ground. Call `place` when the room moves or changes size. */
export function gridFloor() {
  const uniforms = { uColor: { value: new THREE.Color('#1e3a5f') }, uCenter: { value: new THREE.Vector2() }, uRadius: { value: 12 } };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(GROUND, GROUND).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({ uniforms, vertexShader: GRID_VERT, fragmentShader: GRID_FRAG, transparent: true, depthWrite: false, toneMapped: false }),
  );
  mesh.position.y = -PLINTH_M - 0.004;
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

/** Ground that shows only the shadows falling on it (walls and columns casting outside the room): the building's shadow in the sun, plainly there (Tai 2026-12-09). */
export function shadowGround(): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(GROUND, GROUND).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: '#1b2433', opacity: 0.28, depthWrite: false }));
  m.position.y = -PLINTH_M - 0.003;
  m.receiveShadow = true;
  m.renderOrder = 2;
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
  const mat = new THREE.MeshBasicMaterial({ map: stripFade(), transparent: true, opacity: strength, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 4;
  return m;
}

/**
 * A soft shadow round a building's foot on the ground (the sky's light kept off near it), drawn as the
 * outline blurred: smooth all round, corners included (strips along each edge overlap at one corner and
 * part at another). `outline`: plan mm; `layers`: blur (mm, about one standard deviation) and darkness,
 * a tight dark one and a wide faint one, each moved `dx`, `dy` mm off the outline (away from the light);
 * laid at height `y` m.
 */
export function footShadow(outline: Pt[][], layers: { blurMm: number; alpha: number; dx?: number; dy?: number }[], y: number): THREE.Mesh | null {
  const pts = outline.flat();
  if (!pts.length) return null;
  const reach = Math.max(...layers.map((l) => l.blurMm * 3 + Math.hypot(l.dx ?? 0, l.dy ?? 0)));
  const minX = Math.min(...pts.map((p) => p.x)) - reach, maxX = Math.max(...pts.map((p) => p.x)) + reach;
  const minY = Math.min(...pts.map((p) => p.y)) - reach, maxY = Math.max(...pts.map((p) => p.y)) + reach;
  const mmPerPx = Math.max(20, Math.max(maxX - minX, maxY - minY) / 1024);
  const W = Math.ceil((maxX - minX) / mmPerPx), H = Math.ceil((maxY - minY) / mmPerPx);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  // the shape is drawn a canvas-width off to the left and only its shadow (shadowBlur: works everywhere,
  // canvas filters do not) is thrown back onto the canvas; canvas rows run down from the plan's top
  const off = W + reach / mmPerPx + 10;
  for (const l of layers) {
    g.save();
    g.shadowColor = `rgba(0,0,0,${l.alpha})`;
    g.shadowBlur = (2 * l.blurMm) / mmPerPx;
    g.shadowOffsetX = off + (l.dx ?? 0) / mmPerPx;
    g.shadowOffsetY = -(l.dy ?? 0) / mmPerPx;
    g.fillStyle = '#000';
    g.beginPath();
    for (const ring of outline)
      ring.forEach((p, i) => {
        const x = (p.x - minX) / mmPerPx - off, yy = (maxY - p.y) / mmPerPx;
        if (i) g.lineTo(x, yy);
        else g.moveTo(x, yy);
      });
    g.fill('nonzero');
    g.restore();
  }
  // nothing under the building itself: drawn over the walls' outside faces (the walls fade, so they are
  // not all in the depth) it turned them black
  g.globalCompositeOperation = 'destination-out';
  g.beginPath();
  for (const ring of outline)
    ring.forEach((p, i) => {
      const x = (p.x - minX) / mmPerPx, yy = (maxY - p.y) / mmPerPx;
      if (i) g.lineTo(x, yy);
      else g.moveTo(x, yy);
    });
  g.fill('nonzero');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const w = (maxX - minX) / 1000, d = (maxY - minY) / 1000;
  const geo = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
  // plane +y turned to world -z = plan +y: the canvas's top row (texture v = 1) is the plan's top
  geo.translate((minX + maxX) / 2000, y, -(minY + maxY) / 2000);
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 1;
  return m;
}

/**
 * The same on the building itself: its outside walls darker towards the ground they stand on, fading out
 * `heightM` up (from `y0` m). `outline`: plan mm, counter-clockwise; laid a hair outside the walls.
 */
export function wallFootShade(outline: Pt[][], heightM: number, y0: number, strength: number): THREE.Mesh | null {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const ring of outline)
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
      if (len < 1) continue;
      const ox = (dy / len) * 1.5, oy = (-dx / len) * 1.5; // 1.5 mm out (the right of a ccw edge)
      const k = pos.length / 3;
      for (const [p, top] of [[a, 0], [b, 0], [b, 1], [a, 1]] as [Pt, number][]) {
        pos.push((p.x + ox) / 1000, y0 + top * heightM, -(p.y + oy) / 1000);
        uv.push(0.5, 1 - top);
      }
      idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
  if (!pos.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const mat = new THREE.MeshBasicMaterial({ map: stripFade(), transparent: true, opacity: strength, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 4;
  return m;
}
