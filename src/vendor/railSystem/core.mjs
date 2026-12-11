// copied from D:/ระบบคำนวนการจัดวางสินค้า/1-คำนวณ/สูตรหลัก.mjs by scripts/sync-rail-system.mjs: do not edit here
// สูตรหลักของระบบเรา — จำนวนช่อง · แบ่งแผง · เรียงลายในแผง · เรียงทั้งแถว · ตำแหน่งแท่ง
// เขียนใหม่เป็นโค้ดของเราเอง 2026-09-21 (เรียนรู้จาก Pisa แล้วไม่พึ่งไฟล์โค้ดของ Pisa อีก — ไท้สั่ง 15:10 / เคาะ 15:45)
// ผลต้องเท่ากับสูตรเดิมทุกค่า: ตรวจด้วยชุดอ้างอิงที่ล็อกไว้ทั้งหมดก่อนใช้

// ---- จำนวนช่อง ----
// ระเบียง: ช่องละ 12.2 ซม. (สั้นมาก ≤ 18.3 ซม. = 1 ช่อง)
export const slotsBalcony = (cm) => (cm <= 18.3 ? 1 : Math.ceil((cm - 6.1) / 12.2))
// บันได: 7 ช่องต่อ 1 ม. ตามแนวเอียง (อย่างน้อย 1)
export const slotsStair = (cm) => Math.max(1, Math.round(cm * 7 / 100))

// ---- แบ่งช่องเป็นแผง (เสากลางกินช่องละ 1) ----
// เศษ 1 → แผงกลาง · เศษ 2 → แผงหัว+ท้าย · เศษ 3 → หัว+ท้าย+กลาง · มากกว่านั้น → กระจายเท่า ๆ
export function splitPanels(total, posts) {
  if (posts === 0) return [total]
  const free = total - posts, n = posts + 1, base = Math.floor(free / n), rem = free % n
  const p = Array(n).fill(base)
  if (rem === 1) p[Math.floor(n / 2)] += 1
  else if (rem === 2) { p[0] += 1; p[n - 1] += 1 }
  else if (rem === 3) { p[0] += 1; p[n - 1] += 1; p[Math.floor(n / 2)] += 1 }
  else if (rem > 3) for (let i = 0; i < rem; i++) p[Math.floor(i * n / rem)] += 1
  return p
}

// ---- เรียงลายใน 1 แผง ----
// center = ลายประธาน (วางกลางแผง ลายอื่นไล่ออกสองข้าง) · ไม่มีประธาน = ลองเริ่มจากลายแต่ละตัว เลือกแบบที่
// สมมาตรสุด (กลับหัวแล้วเหมือนเดิม +5000 · หัวท้ายเหมือนกัน +1000) เติมแท่งหลักน้อยสุด (−500/แท่ง) เริ่มจากลายแรก ๆ ก่อน
export function fillPanel(slots, patterns, filler, center = null, slotOf = () => 1) {
  if (slots <= 0) return []
  const fillerSlot = Math.max(1, slotOf(filler) || 1)
  const runFrom = (cycle, start, n) => {   // วางลายวนตาม cycle จนเต็ม n ช่อง · เหลือไม่พอ → เติมแท่งหลัก
    const out = []; let r = n, i = start, fills = 0
    while (r > 0) {
      const id = cycle[i % cycle.length], s = slotOf(id)
      if (r >= s) { out.push(id); r -= s; i++ } else { while (r >= fillerSlot) { out.push(filler); r -= fillerSlot; fills++ } break }
    }
    return { out, fills }
  }
  if (center) {
    const cs = slotOf(center)
    if (slots >= cs) {
      const rest = slots - cs, left = Math.floor(rest / 2), right = rest - left
      const others = patterns.filter((p) => p !== center), cycle = others.length > 0 ? others : [filler]
      return runFrom(cycle, 0, left).out.reverse().concat([center], runFrom(cycle, 0, right).out)
    }
  }
  let best = [], bestScore = -999999
  for (let start = 0; start < patterns.length; start++) {
    const { out, fills } = runFrom(patterns, start, slots)
    let score = 0
    if (out.length > 0 && JSON.stringify(out) === JSON.stringify([...out].reverse())) score += 5000
    else if (out.length > 0 && out[0] === out[out.length - 1]) score += 1000
    score -= fills * 500
    score -= start
    if (score > bestScore) { bestScore = score; best = [...out] }
  }
  return best
}

// ---- เรียงทั้งแถว: แบ่งแผง → เรียงแต่ละแผง (แผงคู่กลับด้านให้สมมาตรรอบเสากลาง) → คั่นด้วยเสากลาง ----
//   centerOf(แผง) = ลายประธานของแผงนั้น · slotOf(รหัส, แผง) · opt.centerPatternId = ลายประธาน (ห้ามใช้เป็นลายเติมในแผงที่ไม่มีประธาน)
//   opt.allowedForPanel(แผง) = ชุดลายที่ใช้ได้ในแผงนั้น
export function arrangeRow(total, patterns, posts, filler, centerOf = null, slotOf = () => 1, opt = {}) {
  const valid = patterns.filter((p) => p && p !== 'NONE'), base = valid.length > 0 ? valid : [filler]
  const panels = splitPanels(total, posts), out = []
  for (let l = 0; l < panels.length; l++) {
    const k = l + 1
    let center = typeof centerOf === 'function' ? centerOf(k) : centerOf
    const slot = (id) => slotOf(id, k)
    let use = base, fill = filler
    if (opt.allowedForPanel && panels.length > 1) {
      const allowed = opt.allowedForPanel(k)
      if (center && !allowed.has(center)) center = null
      const f = use.filter((x) => allowed.has(x))
      if (f.length > 0) { use = f; if (!use.includes(fill)) fill = use.find((x) => slot(x) === 1) || use[0] }
    }
    if (opt.centerPatternId && !center) {
      use = use.filter((x) => x !== opt.centerPatternId)
      if (use.length === 0) use = [filler]
      if (fill === opt.centerPatternId) fill = use[0]
    }
    let seq = fillPanel(panels[l], use, fill, center, slot)
    if (l % 2 !== 0) seq = [...seq].reverse()
    for (const id of seq) out.push({ id, slot: slot(id), panel: k })
    if (l < panels.length - 1) out.push({ id: 'POST_MARKER', slot: 1, panel: 0 })
  }
  return out
}

// ---- ตำแหน่งกึ่งกลางแต่ละแท่ง (วางชิดกันตามจำนวนช่อง · ทั้งแถวอยู่กลางที่ 0) ----
export function positions(seq, step) {
  const xs = [], pIds = []
  let x = -(seq.reduce((a, s) => a + (s.slot || 1) * step, 0) / 2)
  for (const s of seq) { const n = s.slot || 1; xs.push(x + n / 2 * step); pIds.push(s.id); x += n * step }
  return { xs, pIds }
}

// ชื่อสั้นที่ไฟล์เดิมใช้
export { slotsBalcony as Rs, slotsStair as Y0, splitPanels as V0, fillPanel as q0, arrangeRow as fo, positions as ko }
