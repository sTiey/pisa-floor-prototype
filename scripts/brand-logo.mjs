// Pisa's logo for the web, from the original (Tai 2026-12-14: "this one, the real one"; "on blue, the word Pisa and
// the line under it are white"). Two files in public/brand/, cut to the drawing with a margin and made 480 px wide:
//   pisa.png          as drawn: the tower in colour, the wordmark dark (for white)
//   pisa-on-navy.png  the wordmark and its swoosh white, the tower as drawn (for the navy quote head)
// The tower is told from the wordmark by its colours: the convex hull of its coloured pixels, grown by its outline's
// width; every dark pixel outside it is the wordmark's. Plain Node, no image library.
//   node scripts/brand-logo.mjs ["/Volumes/EMPIRE/ออกแบบ/LOGO/08 App Pisa/Pisa.png"]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { crc32, deflateSync, inflateSync } from 'node:zlib';

const SRC = process.argv[2] ?? '/Volumes/EMPIRE/ออกแบบ/LOGO/08 App Pisa/Pisa.png';
const OUT = new URL('../public/brand/', import.meta.url);
const WIDTH = 480;
const MARGIN = 24; // px of the original around the drawing (the swoosh under the tower is the lowest of it)
const OUTLINE = 18; // px of the original: the tower's black outline outside its colours

function decode(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let at = 8, w = 0, h = 0;
  const idat = [];
  while (at < buf.length) {
    const len = buf.readUInt32BE(at), type = buf.toString('latin1', at + 4, at + 8), body = buf.subarray(at + 8, at + 8 + len);
    if (type === 'IHDR') {
      w = body.readUInt32BE(0);
      h = body.readUInt32BE(4);
      if (body[8] !== 8 || body[9] !== 6 || body[12] !== 0) throw new Error('only 8-bit RGBA, not interlaced');
    } else if (type === 'IDAT') idat.push(body);
    at += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat)), stride = w * 4, px = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), row = y * stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= 4 ? px[row + i - 4] : 0, b = y ? px[row - stride + i] : 0, c = y && i >= 4 ? px[row - stride + i - 4] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const pred = f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      px[row + i] = (src[i] + pred) & 255;
    }
  }
  return { w, h, px };
}

function encode({ w, h, px }) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) px.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  const chunk = (type, body) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(body.length, 0);
    head.write(type, 4, 'latin1');
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), body])) >>> 0, 0);
    return Buffer.concat([head, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const img = decode(readFileSync(SRC));
const { w, h, px } = img;
const alpha = (i) => px[i * 4 + 3];
const coloured = (i) => alpha(i) > 128 && Math.max(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]) > 120;

// the tower: the convex hull of its coloured pixels (each row's first and last)
const pts = [];
for (let y = 0; y < h; y++) {
  let lo = -1, hi = -1;
  for (let x = 0; x < w; x++) if (coloured(y * w + x)) (lo < 0 && (lo = x), (hi = x));
  if (lo >= 0) pts.push([lo, y], [hi, y]);
}
pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
const half = (list) => list.reduce((s, p) => {
  while (s.length >= 2 && cross(s[s.length - 2], s[s.length - 1], p) <= 0) s.pop();
  return s.push(p), s;
}, []);
const hull = [...half(pts).slice(0, -1), ...half([...pts].reverse()).slice(0, -1)];
const inside = (x, y) => hull.every((a, i) => {
  const b = hull[(i + 1) % hull.length];
  return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) >= 0;
});
const away = (x, y) => Math.min(...hull.map((a, i) => {
  const b = hull[(i + 1) % hull.length], vx = b[0] - a[0], vy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (y - a[1]) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(a[0] + t * vx - x, a[1] + t * vy - y);
}));

// the drawing's extent, with its margin
let x0 = w, y0 = h, x1 = -1, y1 = -1;
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (alpha(y * w + x) > 8) ((x0 = Math.min(x0, x)), (x1 = Math.max(x1, x)), (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y)));
x0 = Math.max(0, x0 - MARGIN), y0 = Math.max(0, y0 - MARGIN), x1 = Math.min(w - 1, x1 + MARGIN), y1 = Math.min(h - 1, y1 + MARGIN);

const onNavy = Buffer.from(px);
let whitened = 0;
for (let y = y0; y <= y1; y++)
  for (let x = x0; x <= x1; x++) {
    const i = y * w + x;
    if (!alpha(i) || coloured(i) || Math.max(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]) > 120) continue;
    if (inside(x, y) || away(x, y) <= OUTLINE) continue;
    onNavy.fill(255, i * 4, i * 4 + 3);
    whitened++;
  }

/** The cut, made `WIDTH` wide by averaging each output pixel's area (colour weighted by alpha, so edges stay clean). */
function shrink(src) {
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1, k = cw / WIDTH, ow = WIDTH, oh = Math.round(ch / k), out = Buffer.alloc(ow * oh * 4);
  for (let oy = 0; oy < oh; oy++)
    for (let ox = 0; ox < ow; ox++) {
      const sx0 = x0 + ox * k, sx1 = sx0 + k, sy0 = y0 + oy * k, sy1 = sy0 + k;
      let r = 0, g = 0, b = 0, a = 0, area = 0;
      for (let y = Math.floor(sy0); y < Math.ceil(sy1); y++)
        for (let x = Math.floor(sx0); x < Math.ceil(sx1); x++) {
          const wgt = (Math.min(x + 1, sx1) - Math.max(x, sx0)) * (Math.min(y + 1, sy1) - Math.max(y, sy0));
          const i = (Math.min(y, h - 1) * w + Math.min(x, w - 1)) * 4, al = src[i + 3] * wgt;
          r += src[i] * al, g += src[i + 1] * al, b += src[i + 2] * al, a += al, area += wgt;
        }
      const o = (oy * ow + ox) * 4;
      if (a > 0) ((out[o] = Math.round(r / a)), (out[o + 1] = Math.round(g / a)), (out[o + 2] = Math.round(b / a)));
      out[o + 3] = Math.round(a / area);
    }
  return { w: ow, h: oh, px: out };
}

mkdirSync(OUT, { recursive: true });
const plain = shrink(px), navy = shrink(onNavy);
writeFileSync(new URL('pisa.png', OUT), encode(plain));
writeFileSync(new URL('pisa-on-navy.png', OUT), encode(navy));
console.log(`cut ${x0},${y0}–${x1},${y1} of ${w}×${h} · tower hull ${hull.length} points · ${whitened} px made white · ${plain.w}×${plain.h}`);
