// copied from D:/ระบบคำนวนการจัดวางสินค้า/1-คำนวณ/pisa-patterns.mjs by scripts/sync-rail-system.mjs: do not edit here
// ตัวจัดลายซี่แบบ Pisa (ตัวเลือกย่อยครบ) — ถอดจาก We / Rt ของ Viewer3D + ho · eo · xo · Ro (2026-09-21)
// ⛔ ล็อกเพิ่ม 2026-09-21 14:35 ลายซี่ตัวเลือกย่อย (ไท้: "ผ่าน ล็อกไว้เลย") · 15:45 กฎเพลทเปลี่ยนเป็น "ชนจริง" (ไท้: "เคาะ 2 ข้อนี้เลย") แล้วล็อกผลใหม่
// ใช้ร่วมกันทั้งบันได (5-…) และระเบียงไฟล์ Pisa (6-…)
//
// ลายในโจทย์ใช้รูปแบบเดียวกับ Pisa (ใส่ได้ถึง 5 ลาย):
//   { id: "KN-75DLE", usePlat: true|false, center: true|false, slotNormal: 1,
//     segments: "all" | [1,3],               // ใช้ลายนี้กับช่วง/ด้านไหน
//     centerPanels: "all" | [2] | {"2":[1]}, // ลายประธานอยู่แผงไหน (array = ช่วง 1 เท่านั้น · object = แยกช่วง)
//     platPanels: [] | [1,3] | {"2":[2]},    // เพลทคร่อมเฉพาะแผงที่เลือก
//     panels: "all" | [1] | {"2":[1]} }      // ลายนี้ใช้ได้เฉพาะแผงที่เลือก
// หรือใช้ "mode" แบบเดิม (ปกติ / คร่อม / ประธาน) ตามที่ล็อกไว้ — แปลงเป็นลายด้วย modePatterns()
import { readData } from './data.mjs'
import { fo } from './core.mjs'

const T = readData('./ข้อมูล/แท่ง-ช่อง.json')
const yt = T.slot, it = T.slotPlat
export const gt = (id) => (!id ? 1 : yt[id] ?? yt[id.replace('(S)', '')] ?? 1)
// ⭐ กฎไท้ 2026-09-21 14:06: "แท่งประดับบางชิ้นไม่ควรเป็นเพลทปกติ ควรเป็นเพลทคร่อมเท่านั้น ไม่งั้นงานซ้อนกันทำไม่ได้"
//    ปรับ 15:45 (ไท้เคาะ หลังเจอ BOM ที่ KN-4AL8RD กว้าง 15.7 ซม. แต่กินช่องเดียวได้): บังคับเพลทคร่อมเฉพาะแท่งที่ **ชนแท่งข้าง ๆ จริง**
//    ชน = (กว้างซ้าย + กว้างขวา)/2 > ระยะกลาง–กลาง ((ช่องซ้าย+ช่องขวา)/2 × 12.2 ซม.) · ความกว้างวัดจาก GLB (3-เครื่องมือ/วัดความกว้างแท่ง.py)
const W = readData('./ข้อมูล/แท่ง-ความกว้าง.json').width
const PITCH = 0.122
const widthOf = (code, id) => W[code] ?? W[id] ?? W[(id || '').replace('(S)', '')] ?? 0
export const mustPlat = (code, id, normalSlots) => widthOf(code, id) > normalSlots * PITCH

const ho = (ps, seg) => (ps || []).filter((e) => { if (!e || e.id === 'NONE') return false
  const o = e.segments; return !o || o === 'all' ? true : Array.isArray(o) ? o.includes(seg) : true })
const eo = (v, seg) => { if (!v || v === 'all') return 'all'; if (Array.isArray(v)) return seg === 1 ? v : 'all'
  if (typeof v === 'object') { const e = v[seg]; return e === undefined ? 'all' : e } return 'all' }
const xo = (v, seg) => { if (!v) return []; if (Array.isArray(v)) return seg === 1 ? v : []
  if (typeof v === 'object') { const e = v[seg]; return Array.isArray(e) ? e : [] } return [] }
const Ro = (ps, seg, map) => { const o = []; let s = false
  for (const a of ps) { const n = typeof a === 'string' ? a : a?.id; if (!n || n === 'NONE') continue
    const i = map(n); if (!i || i === 'NONE') continue
    const b = typeof a === 'object' ? eo(a.panels, seg) : 'all'; o.push([i, b]); if (b !== 'all') s = true }
  return s ? (p) => { const n = new Set(); for (const [i, b] of o) if (b === 'all' || (Array.isArray(b) && b.includes(p))) n.add(i); return n } : null }

// โหมดเดิมที่ล็อกไว้ → ลายแบบ Pisa (ผลต้องเท่าเดิมทุกค่า) · ประธาน = แผงกลาง ceil((เสากลาง+1)/2) ของช่วงนั้น + เพลทคร่อม
export function modePatterns(mode, seg, posts, RD = 'KN-003RD', DLE = 'KN-75DLE') {
  if (mode === 'ปกติ') return [{ id: RD }]
  if (mode === 'คร่อม') return [{ id: RD }, { id: DLE, usePlat: true }]
  if (mode === 'ประธาน') return [{ id: RD }, { id: DLE, usePlat: true, center: true, centerPanels: { [seg]: [Math.ceil((posts + 1) / 2)] } }]
  throw new Error(`ไม่รู้จักโหมดลาย ${mode}`)
}

// จัดลาย 1 ช่วง/ด้าน → ลำดับชิ้นของ fo (หรือ null = ไม่ใส่ซี่ · Pisa ข้ามทั้งซี่และเสากลาง)
//   map = แปลงรหัสลายเป็นรหัสไฟล์ (บันได +"(S)" · ระเบียง = เดิม · ชานพักราบ = Ft)
// จัดแล้วเช็คชนกัน → แท่งที่ชนและยังกินช่องปกติ บังคับเพลทคร่อม แล้วจัดใหม่ (วนจนไม่ชน · สูงสุด 6 รอบ)
//   (PLAT_RULE=width = กฎเก่าก่อน 15:45 "กว้างเกินช่อง = เพลท" ไว้เทียบย้อนหลังเท่านั้น)
export function arrange(args) {
  if (undefined === 'width') return arrangeOnce(args)
  const force = new Set()
  for (let round = 0; round < 6; round++) {
    const seq = arrangeOnce({ ...args, noWidthRule: true, force })
    if (!seq) return seq
    const hit = new Set()
    for (let i = 0; i + 1 < seq.length; i++) {
      const a = seq[i], b = seq[i + 1]
      if (a.id === 'POST_MARKER' || b.id === 'POST_MARKER') continue
      if ((widthOf(a.id, a.id) + widthOf(b.id, b.id)) / 2 > ((a.slot || 1) + (b.slot || 1)) / 2 * PITCH + 1e-9) {
        for (const x of [a, b]) if ((x.slot || 1) === gt(x.id)) hit.add(x.id.replace('(S)', ''))
      }
    }
    const add = [...hit].filter((x) => !force.has(x))
    if (!add.length) return seq
    add.forEach((x) => force.add(x))
  }
  return arrangeOnce({ ...args, noWidthRule: true, force })
}

function arrangeOnce({ patterns, seg, slots, posts, map, noWidthRule = false, force = new Set() }) {
  let J = ho(patterns, seg)
  if (J.length === 0) { const D = (patterns || []).find((p) => p?.id && p.id !== 'NONE'); if (D) J = [D] }
  const d = {}
  const forced = []
  const ids = J.map((D) => { const id = typeof D === 'string' ? D : D?.id
    const sn = (typeof D === 'object' && D?.slotNormal) || 1, P = map(id)
    let plat = (typeof D === 'object' && D?.usePlat) || false
    if (!plat && P && P !== 'NONE' && (noWidthRule ? force.has(id) : mustPlat(P, id, sn > 1 ? sn : gt(P)))) { plat = true; forced.push(id) }   // กฎไท้: กว้างเกินช่อง → เพลทคร่อม
    if (P && P !== 'NONE') { if (plat && id) d[P] = it[id] || (sn > 0 ? sn + 1 : 2); else if (sn > 1) d[P] = sn }
    return P }).filter((x) => x && x !== 'NONE')
  if (forced.length) arrange.forced = [...new Set([...(arrange.forced || []), ...forced])]
  const ae = (F) => d[F] || gt(F)
  const first = ids.find((F) => ae(F) === 1) || ids[0] || null
  if (!first) return null
  let center = null, cp = 'all'
  for (const D of J) if (typeof D === 'object' && D?.center && D?.id && D.id !== 'NONE') { center = map(D.id); cp = eo(D.centerPanels, seg); break }
  const plat = new Map()
  J.forEach((D) => { if (D?.id && D.id !== 'NONE') { const p = xo(D.platPanels, seg); if (p.length) plat.set(map(D.id), { panels: p, src: D }) } })
  const centerFn = (pn) => (center && (cp === 'all' || (Array.isArray(cp) && cp.includes(pn))) ? center : null)
  const slotFn = (D, pn) => { if (pn) { const B = plat.get(D)
      if (B && B.panels.includes(pn)) { const le = B.src?.slotNormal || 1, pt = (B.src?.id || '').replace('(S)', ''); return it[pt] || le + 1 } }
    return d[D] || gt(D) }
  return fo(slots, ids, posts, first, centerFn, slotFn, { centerPatternId: center, allowedForPanel: Ro(J, seg, map) })
}
