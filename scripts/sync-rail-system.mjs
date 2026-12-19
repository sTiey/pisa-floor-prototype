// Copies Tai's locked rail calculators (D:\ระบบคำนวนการจัดวางสินค้า\1-คำนวณ) into src/vendor/railSystem so the
// browser runs the very same code, and the Pisa GLB parts they place into public/rail. Only the file I/O is
// rewritten (fs reads → bundled JSON, the CLI tail → `export { buildSet }`); every formula and value stays as
// it is. Run again after Tai changes the system:  node scripts/sync-rail-system.mjs
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

const SRC = 'D:/ระบบคำนวนการจัดวางสินค้า/1-คำนวณ';
const OUT = path.resolve('src/vendor/railSystem');
const GLB_OUT = path.resolve('public/rail');
const PISA = 'D:/ชิ้นส่วน 3D/pisa-glb';
const X = ['X:/App PISA/GLB/Picket', 'X:/App PISA/GLB/STC'];

// source name -> vendored (ASCII) name
const FILES = {
  'สูตรหลัก.mjs': 'core.mjs',
  'pisa-patterns.mjs': 'patterns.mjs',
  '5-คำนวณบันไดแบบPisa.mjs': 'stair.mjs',
  '6-คำนวณระเบียงแบบไฟล์Pisa.mjs': 'balcony.mjs',
};
const DATA = {
  'ค่าปรับ-ชิ้น.json': 'offsets.json',
  'ราว-3ชั้น.json': 'rail3.json',
  'ราว-ชิ้นส่วน.json': 'parts.json',
  'สี-ชุดสำเร็จรูป.json': 'themes.json',
  'สี-วัสดุ.json': 'colors.json',
  'แท่ง-ความกว้าง.json': 'picketWidth.json',
  'แท่ง-ช่อง.json': 'picketSlots.json',
};

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'data'), { recursive: true });
for (const [from, to] of Object.entries(DATA)) fs.copyFileSync(path.join(SRC, 'ข้อมูล', from), path.join(OUT, 'data', to));
fs.writeFileSync(
  path.join(OUT, 'data.mjs'),
  `// made by scripts/sync-rail-system.mjs: the system's ข้อมูล/ files, bundled\n` +
    Object.values(DATA).map((f, i) => `import d${i} from './data/${f}';`).join('\n') +
    `\nconst FILES = { ${Object.keys(DATA).map((f, i) => `'${f}': d${i}`).join(', ')} };\n` +
    `export const readData = (rel) => { const d = FILES[rel.replace('./ข้อมูล/', '')]; if (!d) throw new Error('rail data: ' + rel); return d; };\n`,
);

const once = (src, find, repl, file) => {
  const n = src.split(find).length - 1;
  if (n !== 1) throw new Error(`${file}: expected "${find}" once, found ${n} (the system changed: update this script)`);
  return src.replace(find, repl);
};
for (const [from, to] of Object.entries(FILES)) {
  let s = fs.readFileSync(path.join(SRC, from), 'utf8').replace(/\r\n/g, '\n');
  if (to !== 'core.mjs') s = once(s, "import fs from 'node:fs'", "import { readData } from './data.mjs'", from);
  s = s.replace(/JSON\.parse\(fs\.readFileSync\(new URL\((.+?), import\.meta\.url\), 'utf8'\)\)/g, 'readData($1)');
  for (const [a, b] of Object.entries(FILES)) s = s.replaceAll(`'./${a}'`, `'./${b}'`);
  // a test switch read from the shell: unset in the browser, as it is in Tai's runs
  if (to === 'patterns.mjs') s = once(s, 'process.env.PLAT_RULE', 'undefined', from);
  if (to === 'stair.mjs' || to === 'balcony.mjs') {
    s = once(s, 'const [inp, outp] = process.argv.slice(2)\n', '', from);
    s = once(s, "const job = JSON.parse(fs.readFileSync(inp, 'utf8'))\n", '', from);
    s = s.replace(/^const res = \{ system: 'three'.*\n/m, '').replace(/^fs\.writeFileSync\(outp.*\n?/m, '');
    s += '\nexport { buildSet }\n';
  }
  if (/\bfs\.|process\./.test(s)) throw new Error(`${from}: file I/O left after the rewrite`);
  fs.writeFileSync(path.join(OUT, to), `// copied from ${SRC}/${from} by scripts/sync-rail-system.mjs: do not edit here\n` + s);
}
fs.writeFileSync(
  path.join(OUT, 'index.d.ts'),
  `// made by scripts/sync-rail-system.mjs\nexport interface Piece { code: string; pieceId: string; pos: [number, number, number]; addRotY?: number; rotZ?: number;\n` +
    `  scaleLen?: number; scaleY?: number; centerY?: boolean; mirrorY?: boolean; mirrorZ?: boolean; jointLen?: number; fitTo?: string;\n` +
    `  endOff?: Record<string, number[]> }\nexport interface Seg { o: number; slope: number; parts: Piece[] }\n`,
);
for (const f of ['stair', 'balcony'])
  fs.writeFileSync(path.join(OUT, `${f}.d.mts`), `import type { Seg } from './index';\nexport function buildSet(set: Record<string, unknown>): Seg[];\n`);
fs.writeFileSync(path.join(OUT, 'data.d.mts'), `export function readData(rel: string): any;\n`);

// ---- the GLB parts: every code the default rail places on the shapes and lengths the app makes ----
// the app's default rail (render/pisaRailBuild.ts SPEC)
const SPEC = { handrail: 'H4', spec: '12', pillar: '3', patterns: [{ id: 'KN-003RD' }, { id: 'KN-75DLE', usePlat: true }] };
const lens = [0.5, 1, 1.5, 2, 3, 4, 5, 6.5, 8.5, 11];
const jobs = {
  balcony: lens.flatMap((a, i) => [
    { ...SPEC, name: `s${i}`, shape: 'STRAIGHT', segments: [a], pillarCount: 2 },
    { ...SPEC, name: `l${i}`, shape: 'L_SHAPE', segments: [a, a], pillarCount: 2 },
    { ...SPEC, name: `u${i}`, shape: 'U_SHAPE', segments: [a, a, a], pillarCount: 2 },
  ]),
  stair: lens.flatMap((a, i) => [
    { ...SPEC, name: `i${i}`, shape: 'I_STAIR', segments: [a], slope: 32.71 },
    { ...SPEC, name: `l${i}`, shape: 'L_STAIR', segments: [a, a], slope: 32.71 },
    { ...SPEC, name: `u${i}`, shape: 'U_STAIR', segments: [a, a, a], slope: 32.71 },
  ]),
};
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rail-'));
const codes = new Set();
for (const [kind, sets] of Object.entries(jobs)) {
  const inp = path.join(tmp, `${kind}.json`), outp = path.join(tmp, `${kind}-out.json`);
  fs.writeFileSync(inp, JSON.stringify({ sets }));
  const calc = path.join(SRC, kind === 'stair' ? '5-คำนวณบันไดแบบPisa.mjs' : '6-คำนวณระเบียงแบบไฟล์Pisa.mjs');
  execFileSync(process.execPath, [calc, inp, outp], { stdio: 'ignore' });
  for (const s of JSON.parse(fs.readFileSync(outp, 'utf8')).sets) for (const g of s.segs) for (const p of g.parts) codes.add(p.code);
}
const find = (code) => {
  for (const d of ['Knm', 'Accessories', 'Stc', 'Picket']) if (fs.existsSync(`${PISA}/${d}/${code}.glb`)) return `${PISA}/${d}/${code}.glb`;
  for (const d of X) if (fs.existsSync(`${d}/${code}.glb`)) return `${d}/${code}.glb`;
  throw new Error(`no GLB for ${code}`);
};
// the assembler's own picks (8-ประกอบบันไดแบบPisa.py FILES) come first
const EXPLICIT = { 'KN-003RD': 'X:/App PISA/GLB/Picket/KN-003RD.glb', 'KN-75DLE': 'X:/App PISA/GLB/Picket/KN-75DLE.glb' };
fs.rmSync(GLB_OUT, { recursive: true, force: true });
fs.mkdirSync(GLB_OUT, { recursive: true });
let bytes = 0;
for (const code of [...codes].sort()) {
  const from = EXPLICIT[code] ?? find(code);
  // a file name a static server serves as is ('+' does not survive every one): the app's loader names it the same way
  fs.copyFileSync(from, path.join(GLB_OUT, `${code.replace(/[^\w().-]/g, '_')}.glb`));
  bytes += fs.statSync(from).size;
}
// and the parts of every other rail Pisa makes (designs brought in from Pisa, 2026-12-19): the frames, posts, caps and
// the pickets there are files for; src/rail/parts.json lists them
execFileSync(process.execPath, ['scripts/rail-parts.mjs', PISA], { stdio: 'inherit' });
const copied = fs.readdirSync(GLB_OUT).filter((f) => f.endsWith('.glb'));
// the posts' corners rounded, so the rim lights run down them (scripts/round-posts.py, on these copies only)
const BLENDER = process.env.BLENDER || 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe';
const posts = copied.filter((f) => f.startsWith('STC-')).map((f) => path.join(GLB_OUT, f));
execFileSync(BLENDER, ['-b', '--factory-startup', '--python', path.resolve('scripts/round-posts.py'), '--', ...posts], { stdio: 'ignore' });
// big parts (the oval picket, 13 MB) Draco-compressed for phones (scripts/compress-glb.py, on these copies only)
const big = copied.map((f) => path.join(GLB_OUT, f)).filter((f) => fs.statSync(f).size > 3e6);
if (big.length) execFileSync(BLENDER, ['-b', '--factory-startup', '--python', path.resolve('scripts/compress-glb.py'), '--', ...big], { stdio: 'ignore' });
// some parts are Draco-compressed: three's decoder, served beside them
fs.mkdirSync(path.join(GLB_OUT, 'draco'));
for (const f of ['draco_decoder.wasm', 'draco_wasm_wrapper.js']) fs.copyFileSync(`node_modules/three/examples/jsm/libs/draco/gltf/${f}`, path.join(GLB_OUT, 'draco', f));

// ---- a flight of the rail, for the stair to be fitted to (engine/stair.ts: the rail leads, the steps follow) ----
// How far a part's lowest point is below its origin (the file's nodes applied), from the accessors' min/max.
function minY(file) {
  const b = fs.readFileSync(file), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString('utf8'));
  const mul = (a, c) => Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((s, k) => s + a[(i % 4) + k * 4] * c[k + Math.floor(i / 4) * 4], 0));
  const local = (nd) => {
    if (nd.matrix) return nd.matrix;
    const [x, y, z, w] = nd.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = nd.scale ?? [1, 1, 1], [tx, ty, tz] = nd.translation ?? [0, 0, 0];
    return [
      (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
      2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
      2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
      tx, ty, tz, 1,
    ];
  };
  const parent = new Map();
  j.nodes.forEach((nd, i) => (nd.children ?? []).forEach((c) => parent.set(c, i)));
  const world = (i) => {
    let m = local(j.nodes[i]);
    for (let p = parent.get(i); p !== undefined; p = parent.get(p)) m = mul(local(j.nodes[p]), m);
    return m;
  };
  let lo = Infinity;
  j.nodes.forEach((nd, i) => {
    if (nd.mesh === undefined) return;
    const m = world(i);
    for (const prim of j.meshes[nd.mesh].primitives) {
      const { min, max } = j.accessors[prim.attributes.POSITION];
      for (const x of [min[0], max[0]]) for (const y of [min[1], max[1]]) for (const z of [min[2], max[2]]) lo = Math.min(lo, m[1] * x + m[5] * y + m[9] * z + m[13]);
    }
  });
  return lo;
}
// seg 1 of each shape: its bottom post's foot to its top post's foot, along (run) and up (rise), against its length o
const flight = {};
for (const shape of ['I_STAIR', 'L_STAIR', 'U_STAIR']) {
  const at = (o) => {
    const inp = path.join(tmp, 'f.json'), outp = path.join(tmp, 'f-out.json');
    fs.writeFileSync(inp, JSON.stringify({ sets: [{ ...SPEC, name: 'f', shape, segments: [o, 1, 1], slope: 32.71 }] }));
    execFileSync(process.execPath, [path.join(SRC, '5-คำนวณบันไดแบบPisa.mjs'), inp, outp], { stdio: 'ignore' });
    const parts = JSON.parse(fs.readFileSync(outp, 'utf8')).sets[0].segs[0].parts;
    const [b, t] = ['post_bot', 'post_top'].map((id) => parts.find((p) => p.pieceId === id));
    const foot = (p) => p.pos[1] + minY(path.join(GLB_OUT, `${p.code.replace(/[^\w().-]/g, '_')}.glb`));
    return { run: Math.hypot(t.pos[0] - b.pos[0], t.pos[2] - b.pos[2]), rise: foot(t) - foot(b) };
  };
  const a = at(2), c = at(4);
  flight[shape] = { run: [(c.run - a.run) / 2, 2 * a.run - c.run], rise: [(c.rise - a.rise) / 2, 2 * a.rise - c.rise] };
}
fs.writeFileSync(
  path.join(OUT, 'flight.json'),
  JSON.stringify({ _about: 'made by scripts/sync-rail-system.mjs · seg 1 of each stair shape at 32.71°: post foot to post foot = [k, c] · k·o + c metres', ...flight }, null, 1),
);
// where every rail's main posts stand, for the steps and the balcony floors (src/rail/posts.json)
execFileSync(process.execPath, ['scripts/rail-posts.mjs', `${PISA}/Stc`], { stdio: 'inherit' });
console.log(`rail system synced: ${Object.keys(FILES).length} files · ${codes.size} parts (${(bytes / 1e6).toFixed(1)} MB): ${[...codes].sort().join(' ')}`);
