// copied from D:/ระบบคำนวนการจัดวางสินค้า/1-คำนวณ/6-คำนวณระเบียงแบบไฟล์Pisa.mjs by scripts/sync-rail-system.mjs: do not edit here
// ตัวคำนวณระเบียงแบบใช้ไฟล์ 3D ของ Pisa (ระบบใหม่ · ไท้เลือกทาง 1 เมื่อ 2026-09-21 13:05)
// ถอดจาก Viewer3D ของ Pisa: ฟังก์ชัน Rt (หนึ่งด้าน) + ส่วนระเบียงของ No (ทรง / เสามุม)
// ⛔ ล็อก 2026-09-21 13:33 (ไท้: "ผ่าน ล็อกไว้เลย") — สร้างใหม่ต้องเหมือนเดิมเป๊ะ ห้ามแก้ค่า/วิธีคิดโดยไม่มีคำสั่ง
// ⛔ ล็อกเพิ่ม 2026-09-21 13:45 หัวเสา (ไท้: "ผ่าน ล็อกไว้เลย") — หัวเสากลางเสา + บนยอดเสา
// ⛔ ล็อกเพิ่ม 2026-09-21 14:35 ลายซี่ตัวเลือกย่อย + กฎแท่งกว้างเกินช่อง = เพลทคร่อม (ไท้: "ผ่าน ล็อกไว้เลย")
// ⛔ ระเบียง H6 ที่ล็อกไว้ (4-คำนวณระเบียงแบบPisa.mjs + 7-ประกอบ...py ชิ้นส่วนของเรา) ไม่เกี่ยวกับไฟล์นี้
// ใช้:  node "6-คำนวณระเบียงแบบไฟล์Pisa.mjs" <โจทย์.json> <ผล.json>  →  ประกอบด้วย 2-ประกอบใน-blender/8-ประกอบบันไดแบบPisa.py
// โจทย์: { "sets": [ { "name", "shape": "STRAIGHT|L_SHAPE|U_SHAPE", "handrail": "H6", "spec": "12", "pillar": "3",
//                    "pillarCount": 2, "segments": [4], "mode": "ปกติ|คร่อม|ประธาน", "y": 200 } ] }
import { readData } from './data.mjs'
import { Rs, fo, ko } from './core.mjs'
import { arrange, modePatterns } from './patterns.mjs'

const DATA = (f) => readData('./ข้อมูล/' + f)   // ข้อมูลของระบบเรา (ไม่อ่านไฟล์โค้ด Pisa)
const PARTS = DATA('ราว-ชิ้นส่วน.json').parts
const RS = DATA('ราว-3ชั้น.json').railStructures
const OFF = DATA('ค่าปรับ-ชิ้น.json')
const SERVER = OFF.server, AT = OFF.at, CE = OFF.ce

// ค่าตั้งของแอป (App _t) · เสา 2 นิ้วใช้ค่า *_2
const S3 = { rail_top_z_bal: 0.885, rail_bot_z_bal: 0.1, bal_lx: -0.07, bal_rx: 0.07, bal_post_y: 0, picket_z_bal: 0.125,
  bal_conn_top_x: 0.001, bal_conn_top_y: 0, bal_conn_top_z: -0.001, bal_conn_bot_x: 0, bal_conn_bot_y: 0, bal_conn_bot_z: 0 }
const S2 = { rail_top_z_bal: 0.885, rail_bot_z_bal: 0.1, bal_lx: -0.064, bal_rx: 0.063, bal_post_y: 0, picket_z_bal: 0.125,
  bal_conn_top_x: 0.009, bal_conn_top_y: 0, bal_conn_top_z: -0.001, bal_conn_bot_x: 0.009, bal_conn_bot_y: 0, bal_conn_bot_z: -0.001 }
const K = { kno_top_x: 0, kno_top_y: 0, kno_top_z: -0.002, kno_bot_x: 0.055, kno_bot_y: 0, kno_bot_z: -0.0018, picket_step: 0.122 }
const MID_H = 0.877                     // G0(M, false): เสากลางที่ไม่ใช่รุ่นสูง ย่อให้สูง 0.877 (Z0 ของ Pisa)
const MID_PROTO_H = { 'STC-2KN2T': 0.98 }   // ความสูงไฟล์เสากลาง (วัดจากไฟล์ Pisa)

// ⭐ ค่าที่ไท้จัด: ราว 3 ชั้น ยกราวชั้นบนสุด (role top) + ข้อต่อปลายของมันขึ้น 9.33 มม. ทุกราว ทุกความหนา ทุกขนาดเสา
//    (ไท้จัดบนระเบียงตรง 4 ม. 13 ชุด แล้วเคาะ 2026-09-21 13:33 "ผ่าน ล็อกไว้เลย")
const TIE_3LAYER_TOP_UP = 0.0093347
const RD = 'KN-003RD', DLE = 'KN-75DLE'
// หัวเสา (POST_CAPS ของ Pisa): รหัสตามขนาดเสา + ค่าเลื่อนแต่ละแบบ (dx → ตามแนวราว · dz → สูง · dy → ลึก ตามที่ Rt ใช้)
const CAP = { ROUND: { 2: ['STC-PHJ', 0, -0.003, -0.006], 3: ['STC-PHJ3', 0, 0, 0] },
  SMOOTH: { 2: ['STC-PHB', 0, -0.004, -0.008], 3: ['STC-PHB3', 0, 0, 0] },
  SQUARE: { 2: ['STC-LJ', 0, -0.004, -0.008], 3: ['STC-LJ3', 0, 0, -0.005] } }
const CAP_XYZ = { bal_cap_x: { 2: 0, 3: 0 }, bal_cap_y: { 2: 0.005, 3: 0 }, bal_cap_z: { 2: 0.93, 3: 0.93 } }   // App _t
// เสาอัปเกรด (BOM UG-<รุ่น>) · กฎเดียวกับบันได: STC-<รุ่น>(B) ขนาดเดียวทั้งเสา 2 และ 3 นิ้ว (…2T = แบบเสากลาง ไม่ใช่ 2 นิ้ว · แก้ 16:40)
//   fitTo = เสาปกติที่แทน → ตัวประกอบย่อ/ยืดช่วงเรียบให้สูงเท่า (ไท้ 2026-09-21 16:36)
const upPost = (code, set) => (set.postUpgrade ? `STC-${set.postUpgrade}${code.endsWith('B') ? 'B' : ''}` : code)
const fitOf = (code, set) => (set.postUpgrade ? { fitTo: code } : {})
const capOf = (set) => { const c = set.postCap && set.postCap !== 'NONE' ? CAP[set.postCap]?.[set.pillar === '2' ? 2 : 3] : null
  if (!c) return null; const st = RS[`${set.handrail}|${set.spec}`]
  return { code: set.postCap === 'ROUND' && st?.capCode ? st.capCode : c[0], dx: c[1], dy: c[2], dz: c[3] } }
const slotOf = (id) => (id === DLE ? 2 : 1)
const midPostsBal = (r) => (r > 8 ? 3 + Math.ceil((r - 8) / 2) : r > 6 ? 3 : r > 2 ? 2 : 0)   // midPostCount(len, false)
const ve = (code, h, e) => { if (!e) return code; const o = e.endsWith('B') ? e.slice(0, -1) : e; return h === 'TALL' ? o + 'B' : o }
const St = (st, key, def) => (st?.[key] === 'TALL' ? 'TALL' : st?.[key] === 'SHORT' ? 'STD' : def)

// ---- หนึ่งด้าน = Rt ของ Pisa · ตำแหน่งในกรอบของด้าน แล้วหมุน/เลื่อนทั้งกรอบ (baseX, baseY, -baseRotZ) ----
function side(set, o, k, opt) {
  const { baseX = 0, baseY = 0, baseRotZ = 0, hasLeftPost = true, hasRightPost = true, midPostId } = opt
  const rail = `${set.handrail}_${set.spec}`, I = `${set.shape}_${rail}`, seg = `seg${k}`
  const ST = RS[`${set.handrail}|${set.spec}`], Pt = PARTS[set.handrail] || PARTS.H4, t = Pt[set.spec] || Pt[12]
  const y4 = !PARTS[set.handrail] && ST ? `H4_${set.spec}` : null, z4 = y4 && `${set.shape}_${y4}`
  const e = set.pillar === '2' ? S2 : S3
  // Z = ค่าปรับเต็มสาย (เซิร์ฟเวอร์ → at → Ce) · C = เฉพาะเซิร์ฟเวอร์  (ตามที่ Rt ใช้แยกกัน)
  const dZ = (m) => SERVER[`${I}_${seg}_${m}`] ?? AT[`${I}_${seg}_${m}`] ?? CE[`${I}_${seg}_${m}`] ?? CE[`${rail}_${seg}_${m}`]
    ?? (z4 ? SERVER[`${z4}_${seg}_${m}`] ?? AT[`${z4}_${seg}_${m}`] ?? CE[`${z4}_${seg}_${m}`] ?? CE[`${y4}_${seg}_${m}`] : undefined)
  const dC = (m) => SERVER[`${I}_${seg}_${m}`] ?? (z4 ? SERVER[`${z4}_${seg}_${m}`] : undefined)
  const pick = (d) => (S, fb) => { const U = (ax) => d(`${S}_${ax}`) ?? (fb ? d(`${fb}_${ax}`) : undefined) ?? 0; return [U('x'), U('y'), U('z')] }
  const Z = pick(dZ), C = pick(dC)
  const cs = Math.cos(baseRotZ), sn = Math.sin(baseRotZ), out = []
  // ตำแหน่งในกรอบด้าน (x, สูง, ลึก) → พิกัด three ของทั้งชุด (กรอบหมุน y = -baseRotZ)
  const put = (code, pieceId, x, y, z, more = {}) => out.push({ code, pieceId,
    pos: [baseX + x * cs - z * sn, y, baseY + x * sn + z * cs], ...more, addRotY: (more.addRotY ?? 0) - baseRotZ })
  const W = e.rail_top_z_bal, V = e.rail_bot_z_bal
  const members = ST?.members?.balcony || []
  if (members.length) {
    for (const m of members) {
      const top = m.role.startsWith('top'), d = C(`rail_${m.role}`), up = m.role === 'top' ? TIE_3LAYER_TOP_UP : 0
      put(m.railCode, `rail_${m.role}`, d[0], m.zM + d[1] + up, d[2], { scaleLen: o })
      if (m.connCode) {
        const mx = top ? e.bal_conn_top_x : e.bal_conn_bot_x, vy = top ? e.bal_conn_top_y : e.bal_conn_bot_y, mz = top ? e.bal_conn_top_z : e.bal_conn_bot_z
        for (const [f, G, s] of [['L', 0, -1], ['R', Math.PI, 1]]) {
          const s_ = top ? (f === 'L' ? 'conn_top_l' : 'conn_top_r') : (f === 'L' ? 'conn_bot_l' : 'conn_bot_r')
          const E = m.role === 'top' || m.role === 'bottom' ? Z(s_) : Z(`conn_${m.role}_${f === 'L' ? 'l' : 'r'}`, s_)
          const Vv = top ? (f === 'L' ? vy : -vy) : (f === 'L' ? -vy : vy)
          put(m.connCode, s_, s * (o / 2 + mx) + E[0], m.zM + mz + E[1] + up, -Vv + E[2], { addRotY: G })
        }
      }
    }
  } else {
    const S = C('beam_top'), X = C('beam_bot')
    put(t.bal_top, 'beam_top', S[0], W + S[1], S[2], { scaleLen: o })
    put(t.bal_bot, 'beam_bot', X[0], V + X[1], X[2], { scaleLen: o })
    for (const [f, G, s] of [['L', 0, -1], ['R', Math.PI, 1]]) {
      const q = Z(f === 'L' ? 'conn_top_l' : 'conn_top_r')
      put(t.conn_top, f === 'L' ? 'conn_top_l' : 'conn_top_r', s * (o / 2 + e.bal_conn_top_x) + q[0], W + e.bal_conn_top_z + q[1],
        -(f === 'L' ? e.bal_conn_top_y : -e.bal_conn_top_y) + q[2], { addRotY: G })
    }
    for (const [f, G, s] of [['L', 0, -1], ['R', Math.PI, 1]]) {
      const q = Z(f === 'L' ? 'conn_bot_l' : 'conn_bot_r')
      put(t.conn_bot, f === 'L' ? 'conn_bot_l' : 'conn_bot_r', s * (o / 2 + e.bal_conn_bot_x) + q[0], V + e.bal_conn_bot_z + q[1],
        -(f === 'L' ? -e.bal_conn_bot_y : e.bal_conn_bot_y) + q[2], { addRotY: G })
    }
  }
  // เสาปลาย
  const base = set.pillar === '2' ? 'STC-2KN1' : 'STC-KN1', X0 = ST?.postCode, re = St(ST, 'postHeight', 'STD')
  const postCode = X0 || re !== 'STD' ? ve(base, re, X0 || base) : base
  for (const [has, px, pid] of [[hasLeftPost, -o / 2 + e.bal_lx, 'post_bot'], [hasRightPost, o / 2 + e.bal_rx, 'post_top']]) {
    if (!has) continue
    const A = C(pid); put(upPost(postCode, set), pid, px + A[0], A[1], e.bal_post_y + A[2], fitOf(postCode, set))
    const cp = capOf(set)
    if (cp) { const pl = set.pillar === '2' ? 2 : 3, Kc = C(pid === 'post_bot' ? 'cap_bot' : 'cap_top')
      put(cp.code, pid === 'post_bot' ? 'cap_bot' : 'cap_top', px + CAP_XYZ.bal_cap_x[pl] + cp.dx + Kc[0], CAP_XYZ.bal_cap_z[pl] + cp.dz + Kc[1],
        e.bal_post_y + CAP_XYZ.bal_cap_y[pl] + cp.dy + Kc[2]) }
  }
  // ซี่ + เสากลาง
  const slots = Rs(o * 100), posts = midPostsBal(o)
  // ลายซี่แบบ Pisa (pisa-patterns.mjs) · skipPicketSegN = ไม่ใส่ซี่และเสากลางในด้านนั้น
  const seqs = set[`skipPicketSeg${k}`] ? []
    : arrange({ patterns: set.patterns || modePatterns(set.mode, k, posts), seg: k, slots, posts, map: (id) => (!id || id === 'NONE' ? null : id) }) || []
  const { xs, pIds } = ko(seqs, K.picket_step)
  const midTall = St(ST, 'midPostHeight', 'STD') === 'TALL'
  for (let i = 0; i < xs.length; i++) {
    const d = xs[i]
    if (pIds[i] === 'POST_MARKER') {
      const v = C('mid_post'), h = MID_PROTO_H[midPostId]
      put(midPostId, 'mid_post', d + v[0], v[1], v[2], !midTall && h && Math.abs(h - MID_H) / MID_H > 0.05 ? { scaleY: MID_H / h } : {})
      const f = C('kno_top')
      put(ST?.midKnoCode || t.kno_mid, 'kno_top', d + K.kno_top_x + f[0], W + K.kno_top_z + f[1], K.kno_top_y + f[2])
      for (const [ry, dx, dz, pid] of [[Math.PI, -K.kno_bot_x, K.kno_bot_y, 'kno_bot_l'], [0, K.kno_bot_x, -K.kno_bot_y, 'kno_bot_r']]) {
        const q = C(pid); put(t.conn_bot, pid, d + dx + q[0], V + K.kno_bot_z + q[1], dz + q[2], { addRotY: ry })
      }
    } else {
      const f = Z('picket')
      put(pIds[i], 'picket', d + f[0], e.picket_z_bal + f[1], f[2], { centerY: true, mirrorZ: true })
    }
  }
  const cnt = (id) => pIds.filter((x) => x === id).length
  console.log(`${set.name} ด้าน ${k} ยาว ${o} ม.: ช่อง ${slots} · เสากลาง ${posts} · ซี่กลม ${cnt(RD)} · วงรี ${cnt(DLE)}`)
  return { o, slope: 0, parts: out }
}

// ---- ทรง (No ของ Pisa) ----
function buildSet(s) {
  const oe = 0.07, [a, b, c] = s.segments, pc = s.pillarCount ?? 2
  const sub = { STRAIGHT: 0, L_SHAPE: 1, U_SHAPE: 2 }[s.shape] ?? 0
  const pe = Math.max(0, pc - sub), de = pe >= 1, Oe = pe >= 2
  const ST = RS[`${s.handrail}|${s.spec}`]
  const mc = ST?.midPostCode, mh = St(ST, 'midPostHeight', 'STD')
  const midPostId = mc || mh !== 'STD' ? ve('STC-2KN2T', mh, mc || 'STC-2KN2T') : 'STC-2KN2T'
  const base = s.pillar === '2' ? 'STC-2KN1' : 'STC-KN1', X0 = ST?.postCode, re = St(ST, 'postHeight', 'STD')
  const cornerCode = X0 || re !== 'STD' ? ve(base, re, X0 || base) : base
  const corner = (x, k) => { const rail = `${s.shape}_${s.handrail}_${s.spec}_seg${k}`
    const y4 = !PARTS[s.handrail] && ST ? `${s.shape}_H4_${s.spec}_seg${k}` : null
    const H = (ax) => SERVER[`${rail}_post_corner_${ax}`] ?? (y4 ? SERVER[`${y4}_post_corner_${ax}`] : undefined) ?? 0
    const parts = [{ code: upPost(cornerCode, s), pieceId: 'post_corner', pos: [x + H('x'), H('y'), H('z')], ...fitOf(cornerCode, s) }]
    const cp = capOf(s)
    if (cp) { const pl = s.pillar === '2' ? 2 : 3, Hc = (ax) => SERVER[`${rail}_cap_corner_${ax}`] ?? (y4 ? SERVER[`${y4}_cap_corner_${ax}`] : undefined) ?? 0
      parts.push({ code: cp.code, pieceId: 'cap_corner', pos: [x + CAP_XYZ.bal_cap_x[pl] + cp.dx + Hc('x'), CAP_XYZ.bal_cap_z[pl] + cp.dz + Hc('y'),
        CAP_XYZ.bal_cap_y[pl] + cp.dy + Hc('z')] }) }
    return { o: 0, slope: 0, parts } }
  if (s.shape === 'STRAIGHT') return [side(s, a, 1, { hasLeftPost: de, hasRightPost: Oe, midPostId })]
  if (s.shape === 'L_SHAPE') {
    const out = [side(s, a, 1, { baseX: -oe - a / 2, hasLeftPost: de, hasRightPost: false, midPostId }),
      side(s, b, 2, { baseY: oe + b / 2, baseRotZ: Math.PI / 2, hasLeftPost: false, hasRightPost: Oe, midPostId })]
    if (pc > 0 && pc >= 1) out.push(corner(0, 1))
    return out
  }
  if (s.shape === 'U_SHAPE') {
    const out = [side(s, b, 2, { hasLeftPost: false, hasRightPost: false, midPostId }),
      side(s, a, 1, { baseX: -b / 2 - oe, baseY: oe + a / 2, baseRotZ: -Math.PI / 2, hasLeftPost: de, hasRightPost: false, midPostId }),
      side(s, c, 3, { baseX: b / 2 + oe, baseY: oe + c / 2, baseRotZ: Math.PI / 2, hasLeftPost: false, hasRightPost: Oe, midPostId })]
    if (pc >= 1) out.push(corner(-b / 2 - oe, 1))
    if (pc >= 2) out.push(corner(b / 2 + oe, 3))
    return out
  }
  throw new Error(`ไม่รู้จักทรง ${s.shape}`)
}


export { buildSet }
