import { seamless } from '../catalog/kindForm';
import type { Finish, Product } from '../catalog/types';

/*
 * Demo face images drawn in code (no brand artwork). A real brand sends one scanned image per face;
 * faceMaps() is the only place that would change.
 */

function hash2(x: number, y: number, s: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function vnoise(x: number, y: number, s: number): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, y: number, s: number, oct = 4): number {
  let sum = 0, amp = 0.5, f = 1, norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += amp * vnoise(x * f, y * f, s + i * 17);
    norm += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return sum / norm;
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);

const NORMAL_STRENGTH: Record<Finish, number> = { polished: 0.15, gloss: 0.4, matte: 1.2, structured: 3 };

export interface FaceMaps {
  color: HTMLCanvasElement;
  normal: HTMLCanvasElement;
}

const cache = new Map<string, FaceMaps>();

/** A 2D canvas: a page element on the page, an OffscreenCanvas in a worker (the shop's swatches are drawn in one). */
export type Canvas2D = HTMLCanvasElement | OffscreenCanvas;
function canvas(w: number, h: number): { c: Canvas2D; ctx: CanvasRenderingContext2D } {
  const c: Canvas2D = typeof document === 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  return { c, ctx: c.getContext('2d') as CanvasRenderingContext2D };
}

export function faceMaps(p: Product, face: number): FaceMaps {
  const key = `${p.id}#${face}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const { color, height, w, h } = draw(p, face, 768);
  // faceMaps runs on the page only, where draw makes page canvases
  const maps = { color: color as HTMLCanvasElement, normal: normalMap(height, w, h, NORMAL_STRENGTH[p.finish]) };
  cache.set(key, maps);
  return maps;
}

/** A face's full-size colour and relief as RGBA pixels (top row first), w x h. */
export interface FacePixels {
  w: number;
  h: number;
  color: Uint8ClampedArray;
  normal: Uint8ClampedArray;
}

/** The same face as faceMaps, as pixels and not kept: drawn in a worker and sent to the page (faces.ts). */
export function facePixels(p: Product, face: number): FacePixels {
  const { color, height, w, h } = draw(p, face, 768);
  const read = (c: Canvas2D) => (c.getContext('2d') as CanvasRenderingContext2D).getImageData(0, 0, w, h).data;
  return { w, h, color: read(color), normal: read(normalMap(height, w, h, NORMAL_STRENGTH[p.finish])) };
}

/**
 * Just a face's colour, at most maxPx across and not kept: for small pictures such as the shop's
 * cards, which need neither the full-size face nor its relief (drawing every face of every product
 * full size held the phone up for seconds and kept 150 MB of canvases).
 */
export function faceColor(p: Product, face: number, maxPx: number): Canvas2D {
  const hit = cache.get(`${p.id}#${face}`);
  return hit ? hit.color : draw(p, face, maxPx).color;
}

function draw(p: Product, face: number, maxPx: number): { color: Canvas2D; height: Float32Array; w: number; h: number } {
  const L = p.tile.lengthMm, W = p.tile.widthMm;
  const ppm = Math.min(1, maxPx / L);
  const w = Math.max(8, Math.round(L * ppm)), h = Math.max(8, Math.round(W * ppm));
  const seed = [...p.id].reduce((s, c) => (s * 31 + c.charCodeAt(0)) | 0, 7) + face * 101;
  const col = new Uint8ClampedArray(w * h * 4);
  const height = new Float32Array(w * h);
  const r = p.texture;
  // Face-to-face tone spread: real wood-look prints differ plank to plank much more than stone prints.
  const spread = r.kind === 'wood' ? 0.26 : 0.1;
  const tone = 1 - spread / 2 + hash2(face, 3, seed) * spread;
  // Edge shade: the eased edge of the tile catches less light (about 1 mm rectified, 3 mm pressed).
  // (a skin over the whole wall has no edges; nor has the piece of a board drawn here along its length)
  const edge = seamless(p) ? 0 : p.rectified ? 1.2 : 3;

  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = x / ppm, v = y / ppm; // mm on the tile
      let c: number[];
      let ht = 0;
      if (r.kind === 'wood') {
        // Flat-sawn look: growth rings bent into long arches along the plank, plus fine pores.
        const arch = fbm(u * 0.0009, v * 0.004, seed) * 2.2 + fbm(u * 0.004, v * 0.02, seed + 5) * 0.5;
        const t = (v / W) * r.rings * 0.55 + arch;
        const ring = Math.pow(0.5 + 0.5 * Math.sin(t * Math.PI * 2), 3);
        const pore = vnoise(u * 0.08, v * 1.4, seed + 9);
        const big = fbm(u * 0.0012, v * 0.01, seed + 11);
        c = mix(rgb(r.light), rgb(r.dark), clamp01(ring * 0.55 + (pore - 0.5) * 0.3 + (big - 0.5) * 0.6));
        ht = ring * 0.6 + pore * 0.4;
      } else if (r.kind === 'marble') {
        // A few bold veins with a soft halo, sparse fine veins in patches, cloudy ground.
        const a = hash2(face, 1, seed) * Math.PI;
        const n = fbm(u * 0.0012, v * 0.0012, seed, 5);
        const t = (u * Math.cos(a) + v * Math.sin(a)) * 0.0011 * r.veins + n * 3.2;
        const s1 = 1 - Math.abs(Math.sin(t * Math.PI));
        const v1 = Math.pow(s1, 12) + Math.pow(s1, 3) * 0.12;
        const a2 = a + 0.7;
        const n2 = fbm(u * 0.004, v * 0.004, seed + 4, 4);
        const t2 = (u * Math.cos(a2) + v * Math.sin(a2)) * 0.004 + n2 * 4;
        const patch = clamp01((fbm(u * 0.0015, v * 0.0015, seed + 8) - 0.5) * 4);
        const v2 = Math.pow(1 - Math.abs(Math.sin(t2 * Math.PI)), 45) * 0.45 * patch;
        const cloud = fbm(u * 0.002, v * 0.002, seed + 3);
        const base = rgb(r.base).map((k) => k * (0.96 + cloud * 0.08));
        c = mix(base, rgb(r.vein), clamp01(v1 * 0.8 + v2));
        ht = v1 * 0.2;
      } else if (r.kind === 'cement') {
        const n = fbm(u * 0.003, v * 0.003, seed, 5);
        const speck = vnoise(u * 0.6, v * 0.6, seed + 2);
        const k = 1 + (n - 0.5) * r.spread * 2 + (speck - 0.5) * 0.05;
        c = rgb(r.base).map((q) => q * k);
        ht = speck;
      } else {
        const n = fbm(u * 0.004, v * 0.004, seed, 3);
        c = rgb(r.base).map((q) => q * (0.97 + n * 0.06));
        ht = n * 0.2;
      }
      const dEdge = Math.min(u, v, L - u, W - v);
      const k = tone * (dEdge < edge ? 0.8 + 0.2 * (dEdge / edge) : 1);
      const i = (y * w + x) * 4;
      col[i] = c[0] * k;
      col[i + 1] = c[1] * k;
      col[i + 2] = c[2] * k;
      col[i + 3] = 255;
      height[y * w + x] = ht;
    }

  const { c: color, ctx } = canvas(w, h);
  ctx.putImageData(new ImageData(col, w, h), 0, 0);

  if (r.kind === 'terrazzo') {
    // Stone chips, 3-14 mm across, about one per 30 x 30 mm.
    const n = Math.round((L * W) / 900);
    for (let k = 0; k < n; k++) {
      const cx = hash2(k, 1, seed) * w, cy = hash2(k, 2, seed) * h;
      const size = (3 + hash2(k, 3, seed) ** 2 * 11) * ppm;
      ctx.fillStyle = r.chips[Math.floor(hash2(k, 4, seed) * r.chips.length)];
      ctx.beginPath();
      const sides = 5 + Math.floor(hash2(k, 5, seed) * 3);
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * Math.PI * 2 + hash2(k, 6 + s, seed);
        const rr = size * (0.6 + 0.4 * hash2(k, 20 + s, seed));
        ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      ctx.fill();
    }
  }

  return { color, height, w, h };
}

/** A height field (0..1) as normal-map pixels: the tilt at each pixel from its neighbours, `strength` times. */
function normalPixels(hgt: Float32Array, w: number, h: number, strength: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4);
  const at = (x: number, y: number) => hgt[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      out[i] = (-dx / len) * 127.5 + 127.5;
      out[i + 1] = (dy / len) * 127.5 + 127.5;
      out[i + 2] = (1 / len) * 127.5 + 127.5;
      out[i + 3] = 255;
    }
  return out;
}

function normalMap(hgt: Float32Array, w: number, h: number, strength: number): HTMLCanvasElement {
  const { c, ctx } = canvas(w, h);
  ctx.putImageData(new ImageData(normalPixels(hgt, w, h, strength) as ImageDataArray, w, h), 0, 0);
  return c as HTMLCanvasElement;
}

/** A photo's relief is guessed from its light and dark: half the drawn faces' strength, so a print does not look carved. */
const PHOTO_RELIEF = 0.5;

/**
 * A face photo the shop uploaded (spec 2026-12-12 §9), as the floor draws a face: its colours as they are, and a
 * relief read from its brightness at the finish's strength (no normal or roughness picture to upload).
 */
export function photoFacePixels(rgba: Uint8ClampedArray, w: number, h: number, finish: Finish): FacePixels {
  const hgt = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) hgt[i] = (rgba[i * 4] * 0.2126 + rgba[i * 4 + 1] * 0.7152 + rgba[i * 4 + 2] * 0.0722) / 255;
  return { w, h, color: new Uint8ClampedArray(rgba), normal: normalPixels(hgt, w, h, NORMAL_STRENGTH[finish] * PHOTO_RELIEF) };
}

/** A picture's average colour, as #rrggbb: the tile's plain colour until its photo loads. */
export function averageHex(rgba: Uint8ClampedArray): string {
  let r = 0, g = 0, b = 0;
  const n = rgba.length / 4;
  for (let i = 0; i < rgba.length; i += 4) (r += rgba[i]), (g += rgba[i + 1]), (b += rgba[i + 2]);
  const hex = (v: number) => Math.round(v / n).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}
