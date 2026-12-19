/*
 * The demo's wallpapers and paints (2026-12-19), drawn here from scratch: each a tileable square (color, normal,
 * roughness) under public/textures/walls/. One wallpaper image is one roll's width (52 cm). Needs macOS `sips`
 * for the JPEGs. Run: node scripts/wall-textures.mjs
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const OUT = 'public/textures/walls';
const N = 1024;
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x, y, s = 0) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
/** Value noise repeating every `px` by `py` cells over the square. */
const noise = (u, v, px, py, s) => {
  const x = u * px, y = v * py, x0 = Math.floor(x), y0 = Math.floor(y), fx = smooth(0, 1, x - x0), fy = smooth(0, 1, y - y0);
  const at = (i, j) => hash(((i % px) + px) % px, ((j % py) + py) % py, s);
  return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
};

function png(w, h, at) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0, o = 0; y < h; y++) {
    raw[o++] = 0;
    for (let x = 0; x < w; x++) for (const c of at(x, y)) raw[o++] = Math.max(0, Math.min(255, Math.round(c)));
  }
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), l = Buffer.alloc(4), e = Buffer.alloc(4); l.writeUInt32BE(d.length); e.writeUInt32BE(crc(b)); return Buffer.concat([l, b, e]); };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** A material from a function of (u, v): its colour, its height (0..1) and how rough it is. */
function make(name, f, { n = N, relief = 1 } = {}) {
  const dir = `${OUT}/${name}`;
  mkdirSync(dir, { recursive: true });
  const px = Array.from({ length: n * n }, (_, i) => f(((i % n) + 0.5) / n, (Math.floor(i / n) + 0.5) / n));
  const h = (x, y) => px[(((y % n) + n) % n) * n + (((x % n) + n) % n)].h;
  const files = {
    color: png(n, n, (x, y) => px[y * n + x].c),
    normal: png(n, n, (x, y) => {
      const dx = (h(x - 1, y) - h(x + 1, y)) * relief * 4, dy = (h(x, y + 1) - h(x, y - 1)) * relief * 4, l = Math.hypot(dx, dy, 1);
      return [(dx / l) * 127 + 128, (dy / l) * 127 + 128, (1 / l) * 127 + 128];
    }),
    roughness: png(n, n, (x, y) => { const r = px[y * n + x].r * 255; return [r, r, r]; }),
  };
  for (const [k, b] of Object.entries(files)) {
    writeFileSync(`${dir}/${k}.png`, b);
    execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '86', `${dir}/${k}.png`, '--out', `${dir}/${k}.jpg`], { stdio: 'ignore' });
    rmSync(`${dir}/${k}.png`);
  }
  console.log(name);
}

/** Woven thread: fine slubby yarns both ways. */
const weave = (u, v, t = 128) => {
  const a = Math.sin(u * Math.PI * 2 * t), b = Math.sin(v * Math.PI * 2 * t);
  const slubH = noise(u, v, 9, t, 1), slubV = noise(u, v, t, 9, 2);
  return 0.5 + 0.18 * a * b + 0.34 * (slubH - 0.5) + 0.26 * (slubV - 0.5);
};

make('linen', (u, v) => {
  const w = weave(u, v);
  return { c: mix(hex('#bfb198'), hex('#ece3d2'), w), h: w, r: 0.9 };
}, { relief: 0.5 });

make('stripe', (u, v) => {
  const w = weave(u, v, 160), x = (u * 4) % 1;
  const on = smooth(0.24, 0.25, x) * (1 - smooth(0.74, 0.75, x));
  const pin = smooth(0.14, 0.145, x) * (1 - smooth(0.16, 0.165, x)) + smooth(0.83, 0.835, x) * (1 - smooth(0.85, 0.855, x));
  const base = mix(hex('#efe9dd'), hex('#c3cbc4'), Math.min(1, on + pin));
  return { c: mix(base, [255, 255, 255], (w - 0.5) * 0.16), h: w * 0.5 + on * 0.1, r: 0.82 };
}, { relief: 0.25 });

// leaves on arching stems, half dropped so the repeat does not line up across rolls
const leaves = [];
for (let s = 0; s < 4; s++)
  for (let k = 0; k < 8; k++) {
    const y = k / 8 + (s % 2) / 16, x = (s + 0.5) / 4 + 0.035 * Math.sin((k / 8) * Math.PI * 2 + s);
    for (const side of [-1, 1]) leaves.push({ x, y: y + (side > 0 ? 1 / 32 : 0), a: -Math.PI / 2 + side * (0.95 + 0.18 * hash(s, k, side)), l: 0.098 + 0.026 * hash(k, s, 5), t: hash(s, k, side + 9) });
  }
const wrap = (d) => d - Math.round(d);
make('leaf', (u, v) => {
  const w = weave(u, v, 150);
  let c = mix(hex('#2f463c'), hex('#355044'), w), h = w * 0.3;
  for (let s = 0; s < 4; s++) {
    const sx = (s + 0.5) / 4 + 0.035 * Math.sin(v * Math.PI * 2 + s - ((s % 2) / 16) * Math.PI * 2);
    const d = Math.abs(wrap(u - sx));
    const on = 1 - smooth(0.0014, 0.0026, d);
    c = mix(c, hex('#8d9f7d'), on);
    h += on * 0.2;
  }
  for (const f of leaves) {
    const dx = wrap(u - f.x), dy = wrap(v - f.y);
    if (Math.abs(dx) > 0.14 || Math.abs(dy) > 0.14) continue;
    const along = dx * Math.cos(f.a) + dy * Math.sin(f.a), off = -dx * Math.sin(f.a) + dy * Math.cos(f.a);
    const p = along / f.l;
    if (p < 0 || p > 1) continue;
    const half = 0.021 * Math.sin(Math.PI * Math.pow(p, 0.72)) * (1 - 0.12 * p);
    const on = 1 - smooth(half - 0.0012, half + 0.0004, Math.abs(off));
    if (on <= 0) continue;
    const rib = 1 - smooth(0.0005, 0.0014, Math.abs(off)), vein = 1 - smooth(0.06, 0.2, Math.abs(((p * 9 - Math.abs(off) * 190) % 1 + 1) % 1 - 0.5));
    const tone = mix(hex('#6f8a6c'), hex('#a9b88f'), f.t * 0.6 + p * 0.4);
    c = mix(c, mix(mix(tone, hex('#4d6650'), off > 0 ? 0.2 : 0), hex('#d2d8b4'), Math.max(rib * 0.8, vein * 0.22)), on);
    h = h * (1 - on) + on * (0.75 + rib * 0.2);
  }
  return { c, h, r: 0.78 };
}, { relief: 0.35 });

// fans: rows of scales, three fine gold lines in each
make('fan', (u, v) => {
  const R = 1 / 8, rows = 16, w = weave(u, v, 150);
  let c = mix(hex('#2a3a49'), hex('#314455'), w), h = w * 0.25;
  for (let j = Math.floor(v * rows) + 2; j >= Math.floor(v * rows) - 1; j--) {
    const cy = j / rows, shift = ((j % 2) + 2) % 2 ? R / 2 : 0;
    const cx = Math.round((u - shift) / R) * R + shift;
    const d = Math.hypot(u - cx, (v - cy) * 1) / (R / 2);
    if (v > cy || d > 1.0) continue;
    const line = Math.max(...[0.96, 0.68, 0.4].map((r) => 1 - smooth(0.018, 0.042, Math.abs(d - r))));
    c = mix(mix(hex('#2a3a49'), hex('#314455'), w), hex('#c8a76a'), line);
    h = w * 0.25 + line * 0.6;
    break;
  }
  return { c, h, r: 0.72 };
}, { relief: 0.35 });

// paints: one even colour, rolled on (the faint orange peel of a roller)
for (const [name, colour] of [['paint-sage', '#a7b19a'], ['paint-clay', '#c28a6c'], ['paint-fog', '#c4c6c5'], ['paint-ink', '#3d4a57']])
  make(name, (u, v) => {
    const p = 0.6 * noise(u, v, 90, 90, 3) + 0.4 * noise(u, v, 170, 170, 4);
    return { c: mix(hex(colour), [255, 255, 255], (p - 0.5) * 0.02), h: p, r: 0.85 };
  }, { n: 512, relief: 0.12 });
