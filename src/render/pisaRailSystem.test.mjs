// a .mjs test: it runs Tai's originals with node, which the app's TypeScript (no node types) does not check
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildSet as balconySet } from '../vendor/railSystem/balcony.mjs';
import { buildSet as stairSet } from '../vendor/railSystem/stair.mjs';

const SRC = 'D:/ระบบคำนวนการจัดวางสินค้า/1-คำนวณ';
const SPEC = { handrail: 'H4', spec: '12', pillar: '3', patterns: [{ id: 'KN-003RD' }] };
const quiet = (f) => {
  const log = console.log;
  console.log = () => {};
  try {
    return f();
  } finally {
    console.log = log;
  }
};

describe('the copied rail calculators (scripts/sync-rail-system.mjs)', () => {
  // Tai's originals on this machine: the copy must give what they give, value for value
  it.skipIf(!fs.existsSync(SRC))('give what the originals give', () => {
    const jobs = {
      '6-คำนวณระเบียงแบบไฟล์Pisa.mjs': [
        { ...SPEC, name: 'a', shape: 'STRAIGHT', segments: [2.72], pillarCount: 2 },
        { ...SPEC, name: 'b', shape: 'L_SHAPE', segments: [3, 2], pillarCount: 2, handrail: 'H22' },
        { ...SPEC, name: 'c', shape: 'U_SHAPE', segments: [2, 6.5, 2], pillarCount: 2, handrail: '3H4' },
      ],
      '5-คำนวณบันไดแบบPisa.mjs': [
        { ...SPEC, name: 'i', shape: 'I_STAIR', segments: [4.3], slope: 33.4 },
        { ...SPEC, name: 'l', shape: 'L_STAIR', segments: [2, 2], slope: 32.71 },
        { ...SPEC, name: 'u', shape: 'U_STAIR', segments: [1.7, 0.34, 1.7], slope: 32.71 },
      ],
    };
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rail-'));
    for (const [file, sets] of Object.entries(jobs)) {
      const inp = path.join(tmp, 'in.json'), outp = path.join(tmp, 'out.json');
      fs.writeFileSync(inp, JSON.stringify({ sets }));
      execFileSync(process.execPath, [path.join(SRC, file), inp, outp], { stdio: 'ignore' });
      const want = JSON.parse(fs.readFileSync(outp, 'utf8')).sets.map((s) => s.segs);
      const build = file.startsWith('5') ? stairSet : balconySet;
      expect(JSON.parse(JSON.stringify(quiet(() => sets.map((s) => build(s)))))).toEqual(want);
    }
  });
});
