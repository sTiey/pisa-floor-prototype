// copied from D:/ระบบคำนวนการจัดวางสินค้า/1-คำนวณ/5-คำนวณบันไดแบบPisa.mjs by scripts/sync-rail-system.mjs: do not edit here
// ตัวคำนวณราวบันไดแบบ Pisa (ช่วงลาด) — ถอดจาก Viewer3D ฟังก์ชัน We (2026-09-21)
// ⛔ ล็อก 2026-09-21 11:26 (ไท้: "ผ่าน ล็อกระบบบันได I ไว้เลย")
// ⛔ ล็อกเพิ่ม 2026-09-21 11:49 ทรง L (ไท้: "ผ่าน ล็อกระบบบันได L ไว้เลย") — เพิ่มทรงใหม่ได้ แต่ผลของ I และ L ต้องเท่าเดิมทุกค่า — สร้างใหม่ต้องเหมือนเดิมเป๊ะ ห้ามแก้ค่าหรือวิธีคิดโดยไม่มีคำสั่ง
// ⛔ ล็อกเพิ่ม 2026-09-21 12:54 ทรง U · U ชานพักขั้น · บ่อเปิด (ไท้: "1") — ผลของทุกทรงที่ล็อกต้องเท่าเดิมทุกค่า
// ⛔ ล็อกเพิ่ม 2026-09-21 13:23 ราวทุกแบบ (2/3 ชั้น) × 12/10 มม. × เสา 2/3 นิ้ว (ไท้: "ผ่าน ล็อกไว้เลย")
// ⛔ ล็อกเพิ่ม 2026-09-21 13:45 หัวเสา (ไท้: "ผ่าน ล็อกไว้เลย") — หัวเสากลางเสา + บนยอดเสา
// ⛔ ล็อกเพิ่ม 2026-09-21 14:35 ลายซี่ตัวเลือกย่อย + กฎแท่งกว้างเกินช่อง = เพลทคร่อม (ไท้: "ผ่าน ล็อกไว้เลย")
// ใช้:  node "5-คำนวณบันไดแบบPisa.mjs" <โจทย์.json> <ผล.json>
// โจทย์: { "sets": [ { "name": "บันไดI-4ม", "shape": "I_STAIR", "handrail": "H6", "spec": "12",
//                    "segments": [4], "mode": "ปกติ|คร่อม|ประธาน", "slope": 32.71, "y": 20 } ] }
// ผล = ตำแหน่งทุกชิ้นในพิกัดของ Pisa (three.js: x = แนววิ่ง · y = ขึ้น · z = ลึก) ยังไม่แปลงเป็น Blender
import { readData } from './data.mjs'
import { Rs, Y0, fo, ko } from './core.mjs'
import { arrange, modePatterns } from './patterns.mjs'
const GS = { 'KN-013RD': 'KN-TK6L' }   // Ft ของ Pisa (ชานพักราบ)
// ลายซี่: ใช้ patterns แบบ Pisa ถ้ามี ไม่งั้นแปลงจาก mode เดิม · skipPicketSegN = ไม่ใส่ซี่ (Pisa ข้ามเสากลางด้วย)
const picketSeq = (set, seg, slots, posts, map) => (set[`skipPicketSeg${seg}`] ? []
  : arrange({ patterns: set.patterns || modePatterns(set.mode, seg, posts), seg, slots, posts, map }) || [])

// ---- ค่าตั้งต้นของแอป (App _t · เสา 3 นิ้ว) + ค่าคงที่ในฟังก์ชัน We ----
const E = { beam_top_z_stair: 1.074, beam_bot_z_stair: 0.325, bot_z: -0.37, top_z: -0.1, bot_x: 0.175, top_x: 0.173,
  mid_z: -0.17, mid_y: 0, picket_z_stair: 0.05, picket_y: -0.008, picket_h_stair: 0.735,
  joint_top_x: 0, joint_top_y: 0, joint_top_z: -0.312, joint_bot_x: 0, joint_bot_y: 0, joint_bot_z: -0.285,
  kno_top_x: 0, kno_top_y: 0, kno_top_z: -0.002, kno_bot_x: 0.055, kno_bot_y: 0, kno_bot_z: -0.0018 }
const T_ = 0.295, X_ = -0.01, Z_ = -0.015, Y = -0.015
const STEP = 0.145
const DATA = (f) => readData('./ข้อมูล/' + f)   // ข้อมูลของระบบเรา (ไม่อ่านไฟล์โค้ด Pisa)
// ชิ้นส่วนของราวทุกแบบ · คีย์ PARTS[ราว][spec]
const PARTS = DATA('ราว-ชิ้นส่วน.json').parts
// ราว 3 ชั้น · คีย์ "3BL|12"
const RS = DATA('ราว-3ชั้น.json').railStructures
const OFF = DATA('ค่าปรับ-ชิ้น.json')
// รหัสเสา (bo · ve · St ของ Pisa) · pillar '3' = STC-KN1(B) · '2' = STC-2KN1(B)
const bo = (type, pillar) => (type === 'TALL' ? (pillar === '3' ? 'STC-KN1B' : 'STC-2KN1B') : (pillar === '3' ? 'STC-KN1' : 'STC-2KN1'))
const ve = (code, h, e) => { if (!e) return code; const o = e.endsWith('B') ? e.slice(0, -1) : e; return h === 'TALL' ? o + 'B' : o }
const St = (st, key, def) => (st?.[key] === 'TALL' ? 'TALL' : st?.[key] === 'SHORT' ? 'STD' : def)
const postCodeOf = (st, type, pillar, up) => { const O = st?.postCode, K = St(st, 'postHeight', type), b = bo(type, pillar)
  const c = O || K !== type ? ve(b, K, O || b) : b
  return up ? upgradePost(c, up, pillar) : c }
// เสาอัปเกรด (BOM เขียน UG-<รุ่น>) · ไฟล์ X:\App PISA\GLB\STC · STC-<รุ่น>(B) · B = เสาสูง · มีขนาดเดียว ใช้ทั้งเสา 2 และ 3 นิ้ว
//   (แก้ 16:40: STC-<รุ่น>2T(B) คือแบบเสากลาง ไม่ใช่ 2 นิ้ว — ไฟล์ S42TB ตัวเสากว้าง 8.6 ซม. เท่า S2B)
//   ไท้ 2026-09-21 16:04 (BOM UG-S2B = STC-S2B) · โจทย์ใส่ "postUpgrade": "S2" · ไม่ใส่ = เสาปกติเหมือนเดิม
const upgradePost = (code, up) => `STC-${up}${code.endsWith('B') ? 'B' : ''}`
const Z0 = { 'KNO-4H21NK': Math.PI }   // z0 ของ Pisa: หมุนเพิ่มรอบแกนตั้ง
// หัวเสา (POST_CAPS ของ Pisa) · CAP[แบบ][ขนาดเสา] · ความสูงวาง: เสาสูง 1.2 · เสาธรรมดา 0.93 (bot_cap_z / top_cap_z)
export const CAP = { ROUND: { 2: 'STC-PHJ', 3: 'STC-PHJ3' }, SMOOTH: { 2: 'STC-PHB', 3: 'STC-PHB3' }, SQUARE: { 2: 'STC-LJ', 3: 'STC-LJ3' } }
const CAPZ = { TALL: 1.2, STD: 0.93 }
// เสา 2 นิ้ว: ค่าปรับหัวเสา cap2 → lt
const CAP2 = OFF.cap2, LT = OFF.lt
// ค่าตั้งของชานพักราบ (App _t ของ Pisa)
const EF = { conn_top_x: 0.012, conn_top_y: 0, conn_top_z: -5e-4, conn_bot_x: 0, conn_bot_y: 0, conn_bot_z: 0, picket_h_bal: 0.755 }
// ตารางปรับละเอียด at / ce ใช้ได้ทุกทรง
const AT = OFF.at, CE = OFF.ce
// ค่าตั้งเสาตามทรง (B0 ของ Pisa) · TALL = STC-KN1B (ฐานต่ำ bot_z) · STD = STC-KN1 (ฐาน top_z)
const POST = { TALL: 'STC-KN1B', STD: 'STC-KN1' }
const S_PANEL_LIFT = 0.27   // X.s_panel_lift ของ Pisa (ไม่มีค่าในเซิร์ฟเวอร์ → ใช้ค่าตั้งต้น .27)

// ⭐ ค่าจูนจากเซิร์ฟเวอร์ (/api/render-settings → pieceOffsets) มีลำดับก่อนตาราง at ในโค้ด (ฟังก์ชัน Te ของ Pisa)
const SERVER = OFF.server
// ⭐ ค่าที่ไท้จัดเอง (2026-09-21 11:23 · บันได I 4 ม. เอียง 32.71°) — ใช้ต่อจากค่าของ Pisa · หน่วย ม. · [ตามแนววิ่ง x, ขึ้น y]
//    ไท้เคาะ: เก็บเป็นค่าเลื่อนคงที่ ใช้ทุกความยาว (ยังต้องลอง 6/8 ม. ว่าพอดีไหม)
const TIE = { post_bot: [-0.00209, 0], post_top: [-0.00315, 0], beam_bot: [0.00302, -0.00002],
  kno_top: [-0.00255, -0.00301], kno_bot_l: [0, -0.00358], kno_bot_r: [0, -0.00391],
  'picket:KN-75DLE(S)': [0, 0.00118] }
// ข้อต่อแขน+องศาถูกตัดเป็น 2 ปลายตอนประกอบ → ค่าเลื่อนแยกปลาย
const TIE_END = { joint_bot: { 'ล่าง': [-0.00974, -0.00470], 'บน': [-0.00255, 0] } }
// ⭐ ค่าที่ไท้จัดเองของทรงอื่น แยกทรง/ช่วง · หน่วย ม. · [ตามแนวราวของช่วงนั้น, ขึ้น] (หมุนตามช่วงให้เองในโค้ด)
//    L_STAIR: ไท้จัด 2026-09-21 11:40 ที่ 2+2 ม. แล้วเคาะ 11:41 "ใช่ เก็บค่าแล้วลอง 3+3 กับ 4+4"
const TIE_SHAPE = {
  L_STAIR: {
    seg1: { piece: {}, end: { joint_top: { 'ล่าง': [-0.00070, 0] },
                              joint_bot: { 'ล่าง': [-0.00081, 0.00145], 'บน': [0.00624, 0.00628] } } },
    seg2: { piece: { beam_bot: [-0.02515, -0.01194] },
            end: { joint_bot: { 'ล่าง': [-0.00404, 0], 'บน': [0.00155, 0.00329] } } },
  },
  // U / U ชานพักขั้น / บ่อเปิด: ไท้จัดที่ 2+2+2 ม. 2026-09-21 12:01 ("ทรงประมาณนี้ก็พอ") เคาะ 12:54 "1" = เก็บค่าแล้วล็อก
  U_STAIR: {
    seg1: { end: { joint_bot: { 'ล่าง': [-0.00395, -0.00770] } } },
    seg3: { end: { joint_bot: { 'ล่าง': [-0.00757, -0.00350] } } },
  },
  U_STEP: {
    seg1: { end: { joint_bot: { 'บน': [0.00806, 0.00654] } } },
    seg3: { end: { joint_bot: { 'ล่าง': [-0.00495, -0.00144] } } },
  },
  OPEN_WELL: {
    seg1: { end: { joint_bot: { 'ล่าง': [-0.00077, 0], 'บน': [0.00772, 0.00728] } } },
    seg3: { end: { joint_bot: { 'ล่าง': [-0.00557, -0.00483], 'บน': [0.00181, 0] } } },
  },
}
// ⭐ ค่าที่ไท้จัดแยกตามราว/ความหนา/เสา — คีย์ "ทรง|ราว|spec|เสา|segN" · [ตามแนวราว, ขึ้น] หน่วย ม.
//    ไท้จัดในชุดทุกราว (บันได I 4 ม.) แล้วเคาะ 2026-09-21 13:23 "ผ่าน ล็อกไว้เลย" · picket@N = ซี่ในแผงที่ N (นับจากล่าง คั่นด้วยเสากลาง)
const TIE_RAIL = {
  'I_STAIR|3BL|10|2|seg1': { piece: { picket: [0, -0.00436] } },
  'I_STAIR|3H22|12|2|seg1': { piece: { picket: [0, -0.00882] } },
  'I_STAIR|3H6|12|3|seg1': {
    piece: { kno_top: [0, -0.01683], 'picket@1': [0, -0.01851], 'picket@2': [0, -0.01805] },
    end: { joint_top: { 'บน': [0.00606, 0.00245] }, joint_top2: { 'บน': [0.00465, 0.00144] }, joint_mid2: { 'ล่าง': [-0.00784, -0.00273] } },
  },
}
const RD = 'KN-003RD(S)', DLE = 'KN-75DLE(S)'
const RD_F = 'KN-003RD', DLE_F = 'KN-75DLE'   // ซี่รุ่นราบ (ชานพัก)
const slotOf = (id) => (id === DLE || id === DLE_F ? 2 : 1)
const midPostsFlat = (r) => (r > 8 ? 3 + Math.ceil((r - 8) / 2) : r > 6 ? 3 : r > 2 ? 2 : 0)   // midPostCount(len, false)
// จำนวนเสากลางบันได — midPostCount(len, true)
const midPostsStair = (r) => (r > 8 ? 3 + Math.ceil((r - 8) / 2) : r > 6 ? 3 : r > 4 ? 2 : r > 2 ? 1 : 0)

function stairSegment(set, o, segIndex, g = {}) {
  const slope = g.slope ?? set.slope
  const V = slope * Math.PI / 180, oc = Math.cos(V), os = Math.sin(V)
  const Be = o / 2 * os, qe = o / 2 * oc, a_ = -(T_ - Be + E.bot_z)
  const rail = `${set.handrail}_${set.spec}`, key = `${set.shape}_${rail}_seg${segIndex}`
  const ST = RS[`${set.handrail}|${set.spec}`], pillar = set.pillar || '3'
  if (!PARTS[set.handrail] && !ST) throw new Error(`ไม่มีราว ${set.handrail} spec ${set.spec} ใน Pisa`)
  const Pt = PARTS[set.handrail] || PARTS.H4, P = Pt[set.spec] || Pt[12]          // f0 ของ Pisa
  const fbRail = !PARTS[set.handrail] && ST ? `H4_${set.spec}` : null            // ราว 3 ชั้น → ค่าปรับสำรองของ H4
  const fkey = fbRail && `${set.shape}_${fbRail}_seg${segIndex}`
  const Te = (e) => SERVER[`${key}_${e}`] ?? AT[`${key}_${e}`] ?? CE[`${key}_${e}`] ?? CE[`${rail}_seg${segIndex}_${e}`]
    ?? (fkey ? SERVER[`${fkey}_${e}`] ?? AT[`${fkey}_${e}`] ?? CE[`${fkey}_${e}`] ?? CE[`${fbRail}_seg${segIndex}_${e}`] : undefined)
  const TeCap2 = (e) => CAP2[`${key}_${e}`] ?? LT[`${key}_${e}`] ?? LT[`${rail}_seg${segIndex}_${e}`]
    ?? (fkey ? CAP2[`${fkey}_${e}`] ?? LT[`${fkey}_${e}`] ?? LT[`${fbRail}_seg${segIndex}_${e}`] : undefined)
  const off = (pid, ax, fb) => (pillar === '2' && pid.startsWith('cap_') ? TeCap2(`${pid}_${ax}`) : undefined)
    ?? Te(`${pid}_${ax}`) ?? (fb ? Te(`${fb}_${ax}`) : undefined) ?? 0
  // เสาอัปเกรด: ไฟล์ X: สูงกว่าเสาปกติ → บอกตัวประกอบให้ย่อช่วงเรียบด้านล่างจนสูงเท่าเสาปกติที่แทน (ไท้ 2026-09-21 16:10)
  const fitOf = (type) => (set.postUpgrade ? { fitTo: postCodeOf(ST, type, pillar) } : {})
  const cap = set.postCap && set.postCap !== 'NONE' ? (ST?.capCode && set.postCap === 'ROUND' ? ST.capCode : CAP[set.postCap]?.[pillar]) : null
  // ตำแหน่งฐานของช่วง (We: baseX · baseZ(สูง) · baseY(ลึก) · baseRotZ) — ทรง I = 0 หมด
  const { bx = 0, bh = 0, bd = 0, c = 0, hasBot = true, hasTop = true, topType = 'STD', panelZ = 0, topPostZ = 0 } = g
  const cc = Math.cos(c), sc = Math.sin(c), isH6 = set.handrail === 'H6', useTie = isH6 && set.shape === 'I_STAIR'
  const tieS = (isH6 && TIE_SHAPE[set.shape]?.[`seg${segIndex}`]) || TIE_RAIL[`${set.shape}|${set.handrail}|${set.spec}|${set.pillar || '3'}|seg${segIndex}`] || {}   // ค่าที่ไท้จัด = จัดบนราว H6 → ราวอื่นยังไม่ใส่
  const out = []
  // N(code, x, zArg, y, opts) → ตำแหน่ง three: (x, y, -zArg) + ค่าปรับละเอียด
  const N = (code, pieceId, x, zArg, y, opt = {}) => {
    const isPanel = opt.isPanel ?? true, fb = opt.fb, pnl = opt.pnl; delete opt.isPanel; delete opt.fb; delete opt.pnl
    const t = useTie ? (TIE[pieceId] ?? TIE[`${pieceId}:${code}`] ?? [0, 0])
      : (tieS.piece?.[`${pieceId}@${pnl}`] ?? tieS.piece?.[pieceId] ?? [0, 0])
    if (Z0[code]) opt.addRotY = (opt.addRotY ?? 0) + Z0[code]
    const X = bx + x * cc - zArg * sc, D = bd + x * sc - zArg * cc, H = bh + y + (isPanel ? panelZ : 0)
    const endS = tieS.end?.[pieceId]   // ปลายข้อต่อของทรงอื่น → [x, ขึ้น, ลึก] ในพิกัด three (หมุนตามช่วงแล้ว)
    const endOff = useTie ? TIE_END[pieceId]
      : endS && Object.fromEntries(Object.entries(endS).map(([k, [a, u]]) => [k, [a * cc, u, a * sc]]))
    out.push({ code, pieceId, pos: [X + off(pieceId, 'x', fb) + t[0] * cc, H + off(pieceId, 'y', fb) + t[1], D + off(pieceId, 'z', fb) + t[0] * sc],
      ...(endOff ? { endOff } : {}), ...opt,
      ...(c ? { addRotY: (opt.addRotY ?? 0) - c } : {}) })
  }
  if (slope === 0) return flatSegment()
  // ---- ชานพักราบ = กิ่ง s === 0 ของฟังก์ชัน We (ชิ้นชุดระเบียง · ช่อง 12.2 ซม. · นับเสากลางแบบระเบียง) ----
  function flatSegment() {
    const e0 = -o / 2, e1 = o / 2, a0 = e0 + 0.07, a1 = e1 - 0.07, tt = a1 - a0, Lc = (a0 + a1) / 2
    if (ST?.members?.stair?.length) {   // ราว 3 ชั้น: ใช้ชิ้นของชั้นระเบียง แต่ความสูง zM ของชั้นบันได
      const Jb = Object.fromEntries((ST.members.balcony || []).map((m) => [m.role, m]))
      for (const m of ST.members.stair) {
        const top = m.role.startsWith('top'), f = Jb[m.role] || m, T2 = m.role === 'top' || m.role === 'bottom'
        const jid = (sd) => (T2 ? `conn_${top ? 'top' : 'bot'}_${sd}` : `conn_${m.role}_${sd}`)
        N(f.railCode, `rail_${m.role}`, Lc, 0, m.zM + a_, { scaleLen: tt, fb: T2 ? (top ? 'beam_top' : 'beam_bot') : undefined })
        if (f.connCode) {
          const nx = top ? EF.conn_top_x : EF.conn_bot_x, py = top ? EF.conn_top_y : EF.conn_bot_y, dz = top ? EF.conn_top_z : EF.conn_bot_z
          N(f.connCode, jid('l'), a0 - nx, top ? py : -py, m.zM + a_ + dz, { isPanel: false })
          N(f.connCode, jid('r'), a1 + nx, top ? -py : py, m.zM + a_ + dz, { isPanel: false, addRotY: Math.PI })
        }
      }
    } else {
      N(P.bal_top, 'beam_top', Lc, 0, E.beam_top_z_stair + a_, { scaleLen: tt })
      N(P.bal_bot, 'beam_bot', Lc, 0, E.beam_bot_z_stair + a_, { scaleLen: tt })
      N(P.conn_top, 'conn_top_l', a0 - EF.conn_top_x, EF.conn_top_y, E.beam_top_z_stair + a_ + EF.conn_top_z, { isPanel: false })
      N(P.conn_top, 'conn_top_r', a1 + EF.conn_top_x, -EF.conn_top_y, E.beam_top_z_stair + a_ + EF.conn_top_z, { isPanel: false, addRotY: Math.PI })
      N(P.conn_bot, 'conn_bot_l', a0 - EF.conn_bot_x, -EF.conn_bot_y, E.beam_bot_z_stair + a_ + EF.conn_bot_z, { isPanel: false })
      N(P.conn_bot, 'conn_bot_r', a1 + EF.conn_bot_x, EF.conn_bot_y, E.beam_bot_z_stair + a_ + EF.conn_bot_z, { isPanel: false, addRotY: Math.PI })
    }
    if (hasBot) {
      N(postCodeOf(ST, 'TALL', pillar, set.postUpgrade), 'post_bot', e0, 0, T_ + E.bot_z + a_, { isPanel: false, ...fitOf('TALL') })
      if (cap) N(cap, 'cap_bot', e0, 0, T_ + E.bot_z + a_ + CAPZ.TALL, { isPanel: false })
    }
    if (hasTop) {
      const hz = T_ + (topType === 'TALL' ? E.bot_z : E.top_z) + a_ + topPostZ
      N(postCodeOf(ST, topType, pillar, set.postUpgrade), 'post_top', e1, 0, hz, { isPanel: false, ...fitOf(topType) })
      if (cap) N(cap, 'cap_top', e1, 0, hz + CAPZ[topType], { isPanel: false })
    }
    const tt2 = Rs(o * 100), be = midPostsFlat(o)
    const seq = picketSeq(set, segIndex, tt2, be, (id) => (!id || id === 'NONE' ? null : GS[id] || id))
    const { xs, pIds } = ko(seq, 0.122)
    for (let k = 0; k < xs.length; k++) {
      const ke = xs[k] + Lc
      if (pIds[k] === 'POST_MARKER') {
        const mh = St(ST, 'midPostHeight', 'STD'), mc = ST?.midPostCode
        N(mc || mh !== 'STD' ? ve('STC-2KN2T', mh, mc || 'STC-2KN2T') : 'STC-2KN2T', 'mid_post', ke, E.mid_y, T_ + E.mid_z + a_)
        N(ST?.midKnoCode || P.kno_mid, 'kno_top', ke + E.kno_top_x, E.kno_top_y, E.beam_top_z_stair + E.kno_top_z + a_)
        N(P.conn_bot, 'kno_bot_l', ke - E.kno_bot_x, E.kno_bot_y, T_ + E.kno_bot_z + a_, { addRotY: Math.PI })
        N(P.conn_bot, 'kno_bot_r', ke + E.kno_bot_x, -E.kno_bot_y, T_ + E.kno_bot_z + a_)
      } else {
        N(pIds[k], 'picket', ke, E.picket_y, T_ + E.picket_z_stair + a_ + 0.02, { centerY: true, mirrorZ: true })
      }
    }
    const cnt = (id) => pIds.filter((x) => x === id).length
    console.log(`${set.name} ช่วง ${segIndex} ชานพักราบ ยาว ${o} ม.: ช่อง ${tt2} · เสากลาง ${be} · ซี่กลม ${cnt(RD_F)} · วงรี ${cnt(DLE_F)}`)
    return { o, slope: 0, parts: out, endH: bh }
  }
  if (ST?.members?.stair?.length) {   // ราว 3 ชั้น (members.stair ของ Pisa)
    for (const m of ST.members.stair) {
      const top = m.role.startsWith('top')
      if (m.jointCode) N(m.jointCode, `joint_${m.role}`, top ? E.joint_top_x : E.joint_bot_x, top ? E.joint_top_y : E.joint_bot_y,
        m.zM + (top ? E.joint_top_z : E.joint_bot_z) + a_, { jointLen: o, isPanel: false, fb: m.role === 'bottom' ? 'joint_bot' : undefined })
    }
    for (const m of ST.members.stair) {
      const top = m.role.startsWith('top')
      N(m.railCode, `rail_${m.role}`, 0, 0, m.zM + a_ + (top ? X_ : Z_), { scaleLen: o, rotZ: V })
    }
  } else {
    N(P.joint_top, 'joint_top', E.joint_top_x, E.joint_top_y, E.beam_top_z_stair + E.joint_top_z + a_, { jointLen: o, isPanel: false })
    N(P.joint_bot, 'joint_bot', E.joint_bot_x, E.joint_bot_y, E.beam_bot_z_stair + E.joint_bot_z + a_, { jointLen: o, isPanel: false })
    N(P.stair_top, 'beam_top', 0, 0, E.beam_top_z_stair + a_ + X_, { scaleLen: o, rotZ: V })
    N(P.stair_bot, 'beam_bot', 0, 0, E.beam_bot_z_stair + a_ + Z_, { scaleLen: o, rotZ: V })
  }
  if (hasBot && set.postBottom !== false) {
    N(postCodeOf(ST, 'TALL', pillar, set.postUpgrade), 'post_bot', -(qe + E.bot_x), 0, T_ - Be + E.bot_z + a_, { isPanel: false, ...fitOf('TALL') })
    if (cap) N(cap, 'cap_bot', -(qe + E.bot_x), 0, T_ - Be + E.bot_z + a_ + CAPZ.TALL, { isPanel: false })
  }
  if (hasTop && set.postTop !== false)
  {
    const hz = T_ + Be + (topType === 'TALL' ? E.bot_z : E.top_z) + a_ + topPostZ
    N(postCodeOf(ST, topType, pillar, set.postUpgrade), 'post_top', qe + E.top_x, 0, hz, { isPanel: false, ...fitOf(topType) })
    if (cap) N(cap, 'cap_top', qe + E.top_x, 0, hz + CAPZ[topType], { isPanel: false })
  }
  const tt = Y0(o * 100), be = midPostsStair(o)
  const seq = picketSeq(set, segIndex, tt, be, (id) => (!id || id === 'NONE' ? null : id + '(S)'))
  const { xs, pIds } = ko(seq, STEP)
  let pnl = 1
  for (let k = 0; k < xs.length; k++) {
    const D = xs[k], ie = D * oc, ce = D * os
    if (pIds[k] === 'POST_MARKER') {
      pnl++
      const mh = St(ST, 'midPostHeight', 'TALL'), mc = ST?.midPostCode
      N(mc || mh !== 'TALL' ? ve('STC-2KN2TB', mh, mc || 'STC-2KN2TB') : 'STC-2KN2TB', 'mid_post', ie, E.mid_y, T_ + ce + E.mid_z + a_)
      N(ST?.midKnoCode || P.kno_mid, 'kno_top', ie + E.kno_top_x, E.kno_top_y, E.beam_top_z_stair + ce + E.kno_top_z + a_, { rotZ: V })
      N(P.nk_bot, 'kno_bot_l', ie - E.kno_bot_x, E.kno_bot_y, T_ + ce + E.kno_bot_z + a_)
      N(P.nk_bot, 'kno_bot_r', ie + E.kno_bot_x, -E.kno_bot_y, T_ + ce + E.kno_bot_z + a_, { mirrorY: true, addRotY: Math.PI })
    } else {
      N(pIds[k], 'picket', ie, E.picket_y, T_ + ce + E.picket_z_stair + a_ + Y, { centerY: true, mirrorZ: true, pnl })
    }
  }
  const cnt = (id) => pIds.filter((x) => x === id).length
  console.log(`${set.name} ช่วง ${segIndex} ยาว ${o} ม. (ตามแนวเอียง): ช่อง ${tt} · เสากลาง ${be} · ซี่กลม ${cnt(RD)} · วงรี ${cnt(DLE)}`)
  return { o, slope, parts: out, endH: bh + 2 * Be }
}

function buildSet(s) {
  if (s.shape === 'I_STAIR') return s.segments.map((o, i) => stairSegment(s, o, i + 1))
  if (s.shape === 'L_STAIR') {   // No ของ Pisa: ช่วง 1 เสาบน = เสามุมสูง · ช่วง 2 หมุน 90° ต่อจากความสูงปลายช่วง 1 ไม่มีเสาล่าง ชุดราวยก .27
    const [a, b] = s.segments, L = s.slope * Math.PI / 180
    const s1 = stairSegment(s, a, 1, { topType: 'TALL' })
    const K = a / 2 * Math.cos(L) + 0.173, y = -(b / 2) * Math.cos(L) - 0.175
    const s2 = stairSegment(s, b, 2, { bx: K + (s.topOffsetX || 0) / 100, bd: 0 - y + (s.topOffsetY || 0) / 100, bh: s1.endH,
      c: Math.PI / 2, hasBot: false, topType: 'STD', panelZ: S_PANEL_LIFT, topPostZ: (s.topPostZ || 0) / 100 })
    return [s1, s2]
  }
  if (s.shape === 'U_STAIR' || s.shape === 'U_STEP' || s.shape === 'OPEN_WELL') {
    // No ของ Pisa · ชนิดเสา (B0): U_STAIR ชานพัก STD/TALL · U_STEP TALL/TALL · OPEN_WELL TALL/TALL · เสาบนสุด STD
    const [a, b, c3] = s.segments, L = s.slope * Math.PI / 180, cL = Math.cos(L)
    const tx = (s.topOffsetX || 0) / 100, ty = (s.topOffsetY || 0) / 100, tz = (s.topPostZ || 0) / 100
    const land1 = s.shape === 'U_STAIR' ? 'STD' : 'TALL', land2 = 'TALL', open = s.shape === 'OPEN_WELL'
    const s1 = stairSegment(s, a, 1, { topType: land1 })
    const U = a / 2 * cL + 0.173
    const m = open ? (b / 2) * cL + 0.175 : b / 2
    const s2 = stairSegment(s, b, 2, { slope: open ? s.slope : 0, bx: U, bd: m, bh: s1.endH + 0, c: Math.PI / 2, hasBot: false,
      topType: land2, panelZ: 0, topPostZ: open ? 0 : 0.27 })
    const S_ = -(c3 / 2) * cL - 0.175
    const bx3 = open ? U + S_ + tx : U + S_ + tx
    const bd3 = open ? m + (b / 2 * cL + 0.173) + ty : m + b / 2 + ty
    const s3 = stairSegment(s, c3, 3, { bx: bx3, bd: bd3, bh: s2.endH, c: Math.PI, hasBot: false, topType: 'STD',
      panelZ: S_PANEL_LIFT, topPostZ: tz })
    return [s1, s2, s3]
  }
  throw new Error(`ยังไม่รองรับทรง ${s.shape}`)
}

export { buildSet }
