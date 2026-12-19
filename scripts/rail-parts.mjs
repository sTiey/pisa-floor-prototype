// The parts of every rail Pisa makes (14 handrails, 2 and 3 inch posts, the caps), copied into public/rail where they
// are not there yet, and the list of what there is (src/rail/parts.json: rail/parts.ts says which designs can be drawn
// whole). Pickets: those in the folder. Pisa's own files are never touched.
//   node scripts/rail-parts.mjs "<ชิ้นส่วน 3D/pisa-glb>"
import fs from 'node:fs';
import path from 'node:path';

const FROM = process.argv[2], TO = 'public/rail';
const FRAME = ('KNK+KNO4H21B KNK+KNO4H4MT KNK+KNOBLT KNK+KNOH22 KNK+KNOH6T KNK-4BLA KNK-4H21A KNK-4H4MA KNK-BLA KNK-H22A KNK-H4A KNK-H6A KNM-4BL KNM-4BLB KNM-4H21 KNM-4H21B KNM-4H4M KNM-4H4MB '
  + 'KNM-BL KNM-BLB KNM-H22 KNM-H22B KNM-H4 KNM-H4B KNM-H6 KNM-H6B KNO+KNKB KNO+KNKT KNO-4H216 KNO-4H21NK KNO-4H4M6 KNO-BL6 KNO-H226 KNO-H22NK KNO-H46 KNO-H66 '
  + 'STC-2KN1 STC-2KN1B STC-2KN2T STC-2KN2TB STC-KN1 STC-KN1B STC-LJ STC-LJ3 STC-PHB STC-PHB3 STC-PHJ STC-PHJ3').split(' ');
const name = (code) => `${code.replace(/[^\w().-]/g, '_')}.glb`;
const files = new Map(fs.readdirSync(FROM, { recursive: true }).filter((f) => /^(Accessories|Knm|Picket|Stc)\//.test(f) && f.endsWith('.glb')).map((f) => [path.basename(f, '.glb'), path.join(FROM, f)]));
let added = 0;
for (const code of [...FRAME, ...[...files.keys()].filter((k) => k.startsWith('KN-'))]) {
  if (fs.existsSync(path.join(TO, name(code)))) continue;
  if (!files.has(code)) throw new Error(`no file for ${code}`);
  fs.copyFileSync(files.get(code), path.join(TO, name(code)));
  added += fs.statSync(files.get(code)).size;
}
// back to codes: the name drops a "+"
const codeOf = new Map(FRAME.map((c) => [name(c), c]));
const list = fs.readdirSync(TO).filter((f) => f.endsWith('.glb')).map((f) => codeOf.get(f) ?? path.basename(f, '.glb')).sort();
fs.writeFileSync('src/rail/parts.json', JSON.stringify(list));
console.log(list.length, 'parts,', Math.round(added / 1024), 'KB added');
