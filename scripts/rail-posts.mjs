// Where a stair rail's main posts stand, as straight lines in its runs' lengths (they are: measured 2026-12-19), for
// every handrail, bar and post Pisa makes: src/rail/posts.json. From Tai's locked calculators as vendored and the
// post files' own feet, so the plan can lay a stair's steps at once without loading the calculators (0.6 MB).
//   node scripts/rail-posts.mjs [folder of Pisa's GLBs: default public/rail]
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';

const GLB = process.argv[2] ?? 'public/rail';
/** A GLB's lowest point with its nodes' places applied (from each mesh's stated box). */
function foot(code) {
  const b = fs.readFileSync(path.join(GLB, `${code}.glb`)), n = b.readUInt32LE(12), g = JSON.parse(b.subarray(20, 20 + n).toString('utf8'));
  let low = Infinity;
  const mul = (a, c) => Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((s, k) => s + a[k * 4 + (i % 4)] * c[Math.floor(i / 4) * 4 + k], 0));
  const local = (d) => {
    if (d.matrix) return d.matrix;
    const [x, y, z, w] = d.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = d.scale ?? [1, 1, 1], [tx, ty, tz] = d.translation ?? [0, 0, 0];
    return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0, 2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0, 2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
  };
  const walk = (i, m) => {
    const d = g.nodes[i], M = mul(m, local(d));
    if (d.mesh !== undefined)
      for (const p of g.meshes[d.mesh].primitives) {
        const { min, max } = g.accessors[p.attributes.POSITION];
        for (const x of [min[0], max[0]]) for (const y of [min[1], max[1]]) for (const z of [min[2], max[2]]) low = Math.min(low, M[1] * x + M[5] * y + M[9] * z + M[13]);
      }
    for (const c of d.children ?? []) walk(c, M);
  };
  for (const r of g.scenes[g.scene ?? 0].nodes) walk(r, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  return low;
}
const feet = new Map();
const footOf = (c) => feet.get(c) ?? (feet.set(c, foot(c)), feet.get(c));

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', configFile: false });
const { buildSet } = await vite.ssrLoadModule('/src/vendor/railSystem/stair.mjs');
const { HANDRAILS, STAIR_RAILS, runsOf } = await vite.ssrLoadModule('/src/rail/design.ts');
const log = console.log;
const posts = (handrail, spec, pillar, shape, segments) => {
  console.log = () => {};
  const out = buildSet({ name: 'p', handrail, spec, pillar, shape, segments, slope: 32.71, patterns: [{ id: 'KN-003RD' }] }).flatMap((s) => s.parts).filter((p) => /^post_/.test(p.pieceId)).map((p) => [p.pos[0], p.pos[1] + footOf(p.code), p.pos[2]]);
  console.log = log;
  return out.map((p) => p.map((v, a) => v - out[0][a]));
};
const r5 = (v) => Math.round(v * 1e5) / 1e5;
const table = {};
for (const [h, specs] of Object.entries(HANDRAILS))
  for (const spec of specs)
    for (const pillar of ['2', '3'])
      for (const shape of STAIR_RAILS) {
        const n = runsOf(shape), base = Array(n).fill(2), at0 = posts(h, spec, pillar, shape, base);
        const steps = base.map((_, k) => posts(h, spec, pillar, shape, base.map((v, i) => (i === k ? 3 : v))));
        // per post after the first, per axis (along, up, across): [constant, then m per m of each run]
        (table[`${h}|${spec}|${pillar}`] ??= {})[shape] = at0.slice(1).map((p, i) => p.map((v, a) => {
          const k = steps.map((s) => s[i + 1][a] - v);
          return [r5(v - k.reduce((s, x) => s + 2 * x, 0)), ...k.map(r5)];
        }));
      }
fs.writeFileSync('src/rail/posts.json', JSON.stringify(table));
await vite.close();
log(Object.keys(table).length, 'rails,', fs.statSync('src/rail/posts.json').size, 'bytes; feet', [...feet].map(([c, v]) => `${c} ${v.toFixed(3)}`).join(' '));
