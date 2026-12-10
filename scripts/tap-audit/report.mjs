// The tap audit's report, in Thai for Tai: from results.json to report.md, worst first.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Below this share of taps landing on it, a target needs work: what a 44 px button with nothing round it gets
 * with this finger (sigma 12 px: per axis erf(22 / (12·√2)) = 0.933, both 0.87). The spec's first line was 90%,
 * which every Apple-sized button fails; tied to the 44 px rule instead.
 */
const P_OK = 0.87;
/** A tap that lands on something else that acts (not a panel, empty ground, off screen or a disabled button). */
const acts = (id) => !/^(dead:|disabled:|none$|off$|coach$)/.test(id);
/** At least this share of taps doing something else: worth fixing, whatever its own share. */
const WRONG = 0.05;
/** Finger room under this (px) is less than Apple's 44 pt. */
const MIN_PX = 44;

const match = (pattern, id) => new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`).test(id);
const pct = (p) => `${Math.round(p * 100)}%`;

/** A target's name for a person, its id kept for finding it again. */
function label(id, rooms = {}) {
  let m;
  const base = id.replace(/#\d+$/, '');
  const tag = (s) => `${s} \`${id}\``;
  if ((m = /^dom:step:(\d)$/.exec(base))) return tag(`ป้ายขั้น ${Number(m[1]) + 1}`);
  if ((m = /^dom:(.*)$/.exec(base))) return tag(`ปุ่ม "${m[1]}"`);
  if ((m = /^disabled:(.*)$/.exec(base))) return tag(`ปุ่มที่ปิดอยู่ "${m[1]}"`);
  if ((m = /^dead:(.*)$/.exec(base))) return tag(`พื้นแผง ${m[1]} (แตะแล้วไม่เกิดอะไร)`);
  if ((m = /^handle:e(\d+)$/.exec(base))) return tag(`ลูกศรขอบ ${Number(m[1]) + 1}`);
  if ((m = /^handle:s(\d+)$/.exec(base))) return tag(`จุดแบ่ง ${Number(m[1]) + 1}`);
  if ((m = /^edge:(\d+)$/.exec(base))) return tag(`เส้นผนังขอบ ${Number(m[1]) + 1}`);
  if ((m = /^dim:door:(.*)$/.exec(base))) return tag(`ตัวเลขกว้างประตู ${m[1]}`);
  if ((m = /^dim:edge(\d+)$/.exec(base))) return tag(`ตัวเลขยาวขอบ ${Number(m[1]) + 1}`);
  if ((m = /^dim:(.*)$/.exec(base))) return tag(`ตัวเลข ${m[1]}`);
  if ((m = /^opening:(.*)$/.exec(base))) return tag(`ประตู/ช่องเปิด ${m[1]}`);
  if ((m = /^obstacle:(.*)$/.exec(base))) return tag(`ของในห้อง ${m[1]}`);
  if ((m = /^stair:(.*)$/.exec(base))) return tag(`บันได ${m[1]}`);
  if ((m = /^room:(.*)$/.exec(base))) return tag(`พื้น${rooms[m[1]] ?? m[1]}`);
  if (base === 'none') return tag('พื้นว่าง (หมุนกล้อง)');
  if (base === 'off') return tag('นอกจอ');
  if (base === 'coach') return tag('คำแนะนำ (แตะแล้วปิด)');
  return `\`${id}\``;
}

export async function writeReport(out, { meta, notes = [], runs, checks }) {
  const sizes = meta.sizes;
  const short = (s) => s.split('x')[0];
  const rows = new Map();
  for (const r of runs)
    for (const t of r.result.targets) {
      const key = `${r.scenario}|${t.id}`;
      const row = rows.get(key) ?? { scenario: r.scenario, title: r.title, id: t.id, layer: t.layer, next: r.next.some((p) => match(p, t.id)), by: {}, rooms: r.state.rooms };
      row.by[r.size] = t;
      rows.set(key, row);
    }
  const all = [...rows.values()].map((row) => {
    const ts = Object.entries(row.by);
    const worst = ts.reduce((a, b) => (b[1].pHit < a[1].pHit ? b : a));
    // the share that lands on something else that acts, at its worst size (from the three biggest: at least)
    const wrongBy = ts.map(([s, t]) => [s, t.others.filter((o) => acts(o.id)).reduce((a, o) => a + o.p, 0)]);
    const wrong = wrongBy.reduce((a, b) => (b[1] > a[1] ? b : a));
    return {
      ...row,
      wrong: wrong[1],
      wrongSize: wrong[0],
      minP: worst[1].pHit,
      worstSize: worst[0],
      worstOthers: worst[1].others,
      minIn: Math.min(...ts.map(([, t]) => t.inscribedPx)),
      missAim: ts.filter(([, t]) => t.atAim !== row.id).map(([s, t]) => `${short(s)}: ${label(t.atAim, row.rooms)}`),
      blocked: ts.some(([, t]) => t.blocked),
      top: ts.some(([, t]) => t.top25),
    };
  });
  // Chromium on a phone: a touch on the 3D view within reach of a button goes to the button
  const pulledRows = [];
  for (const r of runs)
    for (const t of r.result.targets) {
      if (t.layer !== '3d' || t.id.startsWith('edge:')) continue;
      const drop = t.pHit - t.pulled.pHit;
      const to = t.pulled.others.filter((o) => /^(dom|disabled):/.test(o.id) && o.p >= 0.01);
      if (drop >= 0.01 || t.pulled.atAim !== t.atAim) pulledRows.push({ r, t, drop, to });
    }
  pulledRows.sort((a, b) => b.drop - a.drop || a.r.scenario.localeCompare(b.r.scenario));
  const danger = pulledRows.filter((x) => x.t.pulled.atAim !== x.t.atAim || x.to.some((o) => /ลบ/.test(o.id)));
  const walls = all.filter((r) => r.id.startsWith('edge:'));
  const things = all.filter((r) => !r.id.startsWith('edge:'));
  const byP = (a, b) => a.minP - b.minP || a.scenario.localeCompare(b.scenario) || a.id.localeCompare(b.id);
  const pCells = (r) => sizes.map((s) => (r.by[s] ? pct(r.by[s].pHit) : '–')).join(' | ');
  const instead = (r) => r.worstOthers.filter((o) => o.p >= 0.01).map((o) => `${label(o.id, r.rooms)} ${pct(o.p)}`).join(', ') || '–';
  const head = `| สถานการณ์ | สิ่งที่จะแตะ | ${sizes.map((s) => `โดน @${short(s)}`).join(' | ')} | ไปโดนของอื่น | รับนิ้ว (px) | โดนอะไรแทน (จอ ${'ที่แย่สุด'}) |`;
  const sep = `|${'---|'.repeat(5 + sizes.length)}`;
  const line = (r) => `| ${r.title} | ${label(r.id, r.rooms)}${r.next ? ' ★' : ''} | ${pCells(r)} | ${r.wrong >= 0.01 ? `**${pct(r.wrong)}**` : '–'} | ${Math.round(r.minIn)} | ${instead(r)} (${short(r.worstSize)}) |`;
  const table = (list) => (list.length ? [head, sep, ...list.map(line)].join('\n') : '_ไม่มี_');

  const missAim = things.filter((r) => r.missAim.length).sort(byP);
  const lowP = things.filter((r) => r.minP < P_OK).sort(byP);
  const byWrong = (a, b) => b.wrong - a.wrong || byP(a, b);
  const risky = things.filter((r) => r.wrong >= WRONG).sort(byWrong);
  const nextBad = things.filter((r) => r.next && (r.minP < P_OK || r.wrong >= WRONG)).sort(byWrong);
  const narrow = things.filter((r) => r.minIn < MIN_PX && r.minP >= P_OK).sort((a, b) => a.minIn - b.minIn);
  // Material asks 48 dp: how many of all the targets reach neither (finger room under 48)
  const under48 = things.filter((r) => r.minIn < 48).length;
  const blocked = things.filter((r) => r.blocked).sort(byP);
  const topBad = things.filter((r) => r.top && r.next).sort(byP);

  // what gets hit instead, most often: the pairs to pull apart
  const pairs = new Map();
  for (const r of runs)
    for (const t of r.result.targets) {
      if (t.id.startsWith('edge:')) continue;
      for (const o of t.others) {
        if (o.p < 0.05) continue;
        const key = `${t.id.replace(/#\d+$/, '')} → ${o.id.replace(/#\d+$/, '')}`;
        const p = pairs.get(key) ?? { a: t.id, b: o.id, rooms: r.state.rooms, screens: 0, max: 0, where: new Set() };
        p.screens++;
        p.max = Math.max(p.max, o.p);
        p.where.add(r.title);
        pairs.set(key, p);
      }
    }
  const pairList = [...pairs.values()].sort((a, b) => b.screens - a.screens || b.max - a.max).slice(0, 15);

  const deadRows = [];
  for (const sc of [...new Set(runs.map((r) => r.scenario))]) {
    const rs = runs.filter((r) => r.scenario === sc);
    const ids = [...new Set(rs.flatMap((r) => r.result.dead.map((d) => d.id)))];
    for (const id of ids)
      deadRows.push(
        `| ${rs[0].title} | ${label(id)} | ${sizes
          .map((s) => {
            const r = rs.find((x) => x.size === s);
            const d = r?.result.dead.find((x) => x.id === id);
            return d ? `${Math.round(d.areaPx / 100) / 10}k px² (${((100 * d.areaPx) / (r.result.w * r.result.h)).toFixed(1)}%)` : '–';
          })
          .join(' | ')} |`,
      );
  }

  const screens = runs.length;
  const md = [
    `# ผลตรวจการแตะบนมือถือ — ${meta.date}`,
    '',
    'สร้างจาก `npm run tap-audit` (`scripts/tap-audit.mjs`) · วิธีและเหตุผล: `docs/superpowers/specs/2026-12-10-tap-audit-design.md` · ตัวเลขดิบ: `results.json`',
    '',
    '**วัดยังไง:** เปิดแอปใน Edge จำลองจอสัมผัส ไปถึงแต่ละสถานการณ์ด้วยการแตะจริง แล้วถามทุก 2 px ของจอว่า "แตะตรงนี้ได้อะไร" ด้วยตัวตัดสินชุดเดียวกับที่แอปใช้ (ปุ่มบนจอ = เบราว์เซอร์ตัดสินเอง · ภาพ 3D = `tapTarget`)',
    `- **โดน @จอ** = เล็งนิ้วชี้กลางสิ่งที่ตาเห็น นิ้วพลาดแบบ Gaussian σ ${meta.sigmaPx} px ต่อแกน (2.0 มม., Bi/Li/Zhai CHI 2013) → กี่ % ของการแตะลงที่มันจริง · ปุ่ม ${MIN_PX} px ที่ไม่มีอะไรรอบข้างได้ ${pct(P_OK)} ต่ำกว่านั้น = ควรแก้ · นิ้วโป้งมือเดียวพลาดมากกว่านี้ ตัวเลขจริงจะแย่กว่า`,
    `- **ไปโดนของอื่น** = ส่วนที่ไปลงบนของอื่นที่ทำงาน (เปิดการ์ด เลือกห้อง กดปุ่ม) ไม่นับพื้นแผง/พื้นว่าง/ปุ่มที่ปิดอยู่ (แตะแล้วแค่ไม่เกิดอะไร) · นับจาก 3 อันดับแรก จึงเป็น "อย่างน้อย"`,
    `- **รับนิ้ว** = วงกลมใหญ่สุดที่วางในพื้นที่แตะได้ของมัน (ไม่ใช่ขนาดที่วาด) · Apple แนะนำ ≥ ${MIN_PX}`,
    '- **★** = ปุ่มที่ผมเดาว่าน่าจะกดต่อในสถานการณ์นั้น (ใน `scripts/tap-audit/scenarios.mjs` ไว้ใช้ตอนออกแบบ ยังไม่ใช่ข้อตัดสิน)',
    '- **วัดไม่ได้:** นิ้วจริงบนเครื่องจริง · ขอบจอ iPhone (รอยบาก แถบโฮม) · การลาก/กดค้าง · ความลื่น',
    '',
    '## สรุป',
    `- ${new Set(runs.map((r) => r.scenario)).size} สถานการณ์ × ${sizes.length} จอ (${sizes.join(', ')}) = ${screens} หน้าจอ · สิ่งที่แตะได้ ${things.length} อย่าง (ไม่นับเส้นผนัง ${walls.length})`,
    `- **ไปโดนของอื่นที่ทำงาน ≥ ${pct(WRONG)}** (แตะแล้วเกิดอย่างอื่นแทน): **${risky.length}** (★ ${risky.filter((r) => r.next).length}) · กดกลางแล้วไม่โดน: **${missAim.length}** · โดนน้อยกว่าปุ่ม ${MIN_PX} px โล่ง ๆ (${pct(P_OK)}): **${lowP.length}** · โดนพอแต่รับนิ้วแคบกว่า ${MIN_PX} px: **${narrow.length}** · รับนิ้วแคบกว่า 48 px (Material): **${under48}**/${things.length} · ถูกบัง: **${blocked.length}**`,
    `- Chromium ดึงการแตะ: สิ่งบนภาพ 3D ที่โดนน้อยลงเพราะถูกปุ่มดึง **${pulledRows.length}** แถว · แตะกลางแล้วไปลงปุ่ม/มีปุ่มลบในระยะ **${danger.length}**`,
    checks ? `- ตรวจตัวตรวจ: แตะจริงที่กลางสิ่งบนภาพ 3D ${checks.length} ครั้ง (จอ 390) นิ้วลงและแอปทำตามที่ตัวตรวจบอก **${checks.filter((c) => c.ok).length}/${checks.length}**` : '- ตรวจตัวตรวจ: ไม่ได้รันรอบนี้ (`--verify`)',
    '',
    '## ระหว่างพาไปแต่ละสถานการณ์ (แตะจริงแล้วไม่โดนที่ตั้งใจ)',
    notes.length ? [...new Set(notes)].map((n) => `- ${n}`).join('\n') : '_ไม่มี_',
    '',
    `## 1. ปุ่มที่น่าจะกดต่อ (★) ที่ไปโดนของอื่น ≥ ${pct(WRONG)} หรือโดนต่ำกว่า ${pct(P_OK)} (เรียงตามไปโดนของอื่น)`,
    table(nextBad),
    '',
    `## 1b. ทุกอย่างที่ไปโดนของอื่น ≥ ${pct(WRONG)}`,
    table(risky.filter((r) => !r.next)),
    '',
    '## 2. กดกลางแล้วไม่โดน (จุดกลางที่ตาเห็นเป็นของอื่น)',
    missAim.length ? missAim.map((r) => `- ${r.title}: ${label(r.id, r.rooms)}${r.next ? ' ★' : ''} → ${r.missAim.join(' · ')}`).join('\n') : '_ไม่มี_',
    '',
    '## 3. คู่ที่ชนกันบ่อยสุด (เล็ง A แล้วโดน B ≥ 5%)',
    pairList.length ? ['| เล็ง | โดนแทน | กี่หน้าจอ | มากสุด | ที่ไหน |', '|---|---|---|---|---|', ...pairList.map((p) => `| ${label(p.a, p.rooms)} | ${label(p.b, p.rooms)} | ${p.screens} | ${pct(p.max)} | ${[...p.where].slice(0, 3).join(' · ')}${p.where.size > 3 ? ` +${p.where.size - 3}` : ''} |`)].join('\n') : '_ไม่มี_',
    '',
    '## 3b. Chromium (Edge โหมดมือถือ) ดึงการแตะไปหาปุ่มใกล้ ๆ',
    'Chromium ย้ายการแตะที่ไม่ได้ลงบนปุ่ม ไปให้ปุ่มที่ห่างไม่ถึง 10 px (วัดใน Edge โหมดมือถือบนคอม: ดึงที่ 9.5 ไม่ดึงที่ 10 · ทุกขนาดนิ้วที่ส่ง · ปุ่มที่ปิดอยู่ก็ดึง · แผงและการ์ดเองไม่ดึง) · บนมือถือ Android จริงอาจดึงไกลกว่านี้ตามขนาดนิ้วที่จอรายงาน ยังไม่ได้วัด · iOS Safari ยังไม่ได้วัด · ตัวเลขในหัวข้ออื่นทั้งหมดคือแบบไม่ดึง',
    danger.length ? `**แตะกลางแล้วไปลงปุ่ม (หรือปุ่มลบอยู่ในระยะ):**\n${danger.map(({ r, t }) => `- ${r.title} @${short(r.size)}: ${label(t.id, r.state.rooms)} → ${label(t.pulled.atAim, r.state.rooms)} · โดนเหลือ ${pct(t.pulled.pHit)} (ไม่ดึง ${pct(t.pHit)}) · ${t.pulled.others.slice(0, 2).map((o) => `${label(o.id, r.state.rooms)} ${pct(o.p)}`).join(', ')}`).join('\n')}` : '_ไม่มีที่แตะกลางแล้วถูกดึง_',
    '',
    pulledRows.length ? ['| สถานการณ์ | จอ | สิ่งที่จะแตะ | โดน (ไม่ดึง → ดึง) | ปุ่มที่ดึงไป |', '|---|---|---|---|---|', ...pulledRows.slice(0, 40).map(({ r, t, to }) => `| ${r.title} | ${short(r.size)} | ${label(t.id, r.state.rooms)} | ${pct(t.pHit)} → ${pct(t.pulled.pHit)} | ${to.map((o) => `${label(o.id, r.state.rooms)} ${pct(o.p)}`).join(', ') || '–'} |`)].join('\n') + (pulledRows.length > 40 ? `\n\n_และอีก ${pulledRows.length - 40} แถวใน results.json_` : '') : '_ไม่มี_',
    '',
    `## 4. ทั้งหมดที่โดนต่ำกว่า ${pct(P_OK)}`,
    table(lowP),
    '',
    `## 5. โดนดี แต่รับนิ้วแคบกว่า ${MIN_PX} px`,
    table(narrow),
    '',
    '## 6. ถูกบัง (เห็นอยู่ แต่แตะได้ไม่ถึง 10% ของที่เห็น)',
    table(blocked),
    '',
    '## 7. ★ ที่อยู่ 25% บนของจอ (นิ้วโป้งมือเดียวเอื้อมยาก)',
    table(topBad),
    '',
    '## 8. พื้นที่ตาย (แผงที่บังภาพ แตะแล้วไม่เกิดอะไร)',
    deadRows.length ? [`| สถานการณ์ | แผง | ${sizes.map(short).join(' | ')} |`, `|${'---|'.repeat(2 + sizes.length)}`, ...deadRows].join('\n') : '_ไม่มี_',
    '',
    '## 9. เส้นผนัง (แตะใกล้ผนังห้องที่เลือก = เลือกขอบ เหมือนแตะลูกศร)',
    table(walls.filter((r) => r.minP < P_OK).sort(byP)),
    '',
    checks && checks.some((c) => !c.ok)
      ? `## ตรวจตัวตรวจ: ที่ไม่ตรง\n${checks.filter((c) => !c.ok && c.went === (/^(dom|disabled|dead):/.test(c.said) ? c.said : 'view')).map((c) => `- **นิ้วลงถูก แต่แอปทำอย่างอื่นต่อ** ${c.scenario}: ${label(c.target)} → ${JSON.stringify(c.got)} (เช่น การ์ดเด้งขึ้นใต้นิ้ว แล้ว click ที่ตามหลังการแตะไปโดนปุ่มบนการ์ด)`).join('\n')}\n${checks.filter((c) => !c.ok && c.went !== (/^(dom|disabled|dead):/.test(c.said) ? c.said : 'view')).map((c) => `- **นิ้วไปลงที่อื่น** ${c.scenario}: ${label(c.target)} ตัวตรวจบอก ${c.said} · นิ้วลงจริงที่ ${c.went}`).join('\n')}\n`
      : '',
    '## ซ่อนใต้แผงทั้งชิ้น (ไม่นับเป็นสิ่งที่แตะได้)',
    runs.some((r) => r.result.hidden.length) ? runs.filter((r) => r.result.hidden.length).map((r) => `- ${r.title} @${short(r.size)}: ${r.result.hidden.map((id) => label(id, r.state.rooms)).join(', ')}`).join('\n') : '_ไม่มี_',
    '',
    '## ภาพแผนที่การแตะ',
    'สีโปร่ง = พื้นที่แตะของแต่ละอย่าง · เส้นดำ = รอยต่อ · เทา = พื้นที่ตาย · จุดดำ = จุดเล็ง (จุดแดง = กดกลางแล้วไม่โดน)',
    '',
    ...[...new Set(runs.map((r) => r.scenario))].map((sc) => {
      const rs = runs.filter((r) => r.scenario === sc);
      return `- ${rs[0].title}: ${rs.map((r) => `[${short(r.size)}](${r.img})`).join(' · ')}`;
    }),
    '',
  ].join('\n');
  await writeFile(path.join(out, 'report.md'), md);
}

// node scripts/tap-audit/report.mjs [dir]: the report again from results.json (and verify.json) in dir, no new run
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = path.resolve(process.argv[2] ?? 'docs/usability/tap-audit');
  const { meta, notes, runs } = JSON.parse(await readFile(path.join(dir, 'results.json'), 'utf8'));
  const checks = await readFile(path.join(dir, 'verify.json'), 'utf8').then(JSON.parse, () => null);
  await writeReport(dir, { meta, notes, runs, checks });
  console.log(`written: ${path.join(dir, 'report.md')}`);
}
