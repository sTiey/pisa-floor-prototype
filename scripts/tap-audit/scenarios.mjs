// The tap audit's screens: which phones, how a finger misses, and the situations to reach on each.
// Spec: docs/superpowers/specs/2026-12-10-tap-audit-design.md

/** Phones, upright (CSS px): common Android, iPhone SE (the shortest), iPhone 12-16, Pro Max. */
export const SIZES = [
  [360, 780],
  [375, 667],
  [390, 844],
  [430, 932],
  // a computer (2026-12-12: the fine panel came out 46 px tall there, the phones were fine): a mouse, not a phone
  [1280, 800],
];

/** The tap map's grid (px). */
export const STEP_PX = 2;

/**
 * How far a finger lands from where it aims, per axis: 2.0 mm (Bi, Li & Zhai, "FFitts Law", CHI 2013, table 3:
 * index finger on a phone, 2D targets of 7.2 mm, sigma 1.97-1.98 mm) at 6 CSS px a mm (iPhone, 460 ppi at 3x).
 */
export const SIGMA_PX = 12;

/**
 * Each situation: a test plan (`src/dev/tapPlans.ts`), the taps or camera moves that reach it (target ids as
 * the probe names them, `*` for any), and `next`: the targets most likely tapped next there. `next` is my
 * guess from today's flow, to rank what to fix first; it is where the next-tap design starts, not a decision.
 */
// dom:step:N = the Nth step on the pill: 0 plan · 1 stair and balcony · 2 tile · 3 pattern · 4 wall tile · 5 wall pattern · 6 price
export const SCENARIOS = [
  { id: 'one', title: 'ห้องเดียว ยังไม่แตะอะไร', plan: 'one', steps: [], next: ['handle:*', 'room:r1', 'dom:บันได·ระเบียง'] },
  { id: 'one-card', title: 'ห้องเดียว แตะพื้นห้อง (การ์ดห้องขึ้น)', plan: 'one', steps: [['tap', 'room:r1']], next: ['dom:ชื่อห้อง*', 'handle:*', 'dom:บันได·ระเบียง'] },
  { id: 'one-edge', title: 'ห้องเดียว แตะลูกศร (การ์ดขอบขึ้น)', plan: 'one', steps: [['tap', 'handle:e0']], next: ['handle:*', 'dom:แบ่งขอบ', 'dom:เพิ่มห้อง'] },
  // a side edge: its joystick reaches far across a phone (the view keeps room for it, Tai 2026-12-12)
  { id: 'one-edge-side', title: 'ห้องเดียว แตะลูกศรขอบข้าง (จอยขอบข้าง)', plan: 'one', steps: [['tap', 'handle:e1']], next: ['handle:*', 'dom:แบ่งขอบ', 'dom:เพิ่มห้อง'] },
  { id: 'condo-edge-side', title: 'คอนโด แตะลูกศรขอบข้างของห้องนั่งเล่น', plan: 'condo', steps: [['tap', 'handle:e3']], next: ['handle:*', 'dom:แบ่งขอบ', 'dom:เพิ่มห้อง', 'room:*'] },
  { id: 'one-top', title: 'ห้องเดียว มองจากด้านบน (⋯ → ด้านบน)', plan: 'one', steps: [['tap', 'dom:ตัวเลือกเพิ่ม'], ['tap', 'dom:ด้านบน']], next: ['handle:*', 'room:r1'] },
  { id: 'one-tilt', title: 'ห้องเดียว กล้องเอียงสุด (72°)', plan: 'one', steps: [['camera', { tiltDeg: 72 }]], next: ['handle:*', 'room:r1'] },
  { id: 'keypad', title: 'แป้นตัวเลขเปิด (แตะตัวเลขขอบ)', plan: 'one', steps: [['tap', 'dim:edge0']], next: ['dom:*'] },
  { id: 'coach', title: 'คำแนะนำครั้งแรก', plan: 'one', coach: true, steps: [], next: ['coach'] },
  { id: 'condo', title: 'คอนโด 4 ห้อง ยังไม่แตะอะไร', plan: 'condo', steps: [], next: ['room:*', 'handle:*', 'dom:บันได·ระเบียง'] },
  { id: 'condo-card', title: 'คอนโด แตะห้องนอน (การ์ดห้องขึ้น)', plan: 'condo', steps: [['tap', 'room:r2']], next: ['dom:ชื่อห้อง*', 'handle:*', 'room:*'] },
  { id: 'condo-door', title: 'คอนโด แตะประตู (การ์ดประตูขึ้น)', plan: 'condo', steps: [['tap', 'opening:o1']], next: ['dom:*', 'opening:*'] },
  { id: 'condo-zoomout', title: 'คอนโด ซูมออก 2.5 เท่า', plan: 'condo', steps: [['camera', { zoom: 2.5 }]], next: ['room:*', 'handle:*'] },
  { id: 'menu', title: 'คอนโด เปิดเมนู ⋯', plan: 'condo', steps: [['tap', 'dom:ตัวเลือกเพิ่ม']], next: ['dom:มุม 3D', 'dom:ด้านบน', 'dom:ผนัง'] },
  { id: 'bath', title: 'ห้องน้ำเล็ก 1.2×1.5 ม.', plan: 'bath', steps: [], next: ['handle:*', 'room:r1'] },
  { id: 'hall', title: 'ทางเดินแคบ 1.0×6.0 ม.', plan: 'hall', steps: [], next: ['handle:*', 'room:r1'] },
  { id: 'things', title: 'ห้องมีเสา ตู้ บันได และช่อง', plan: 'things', steps: [], next: ['handle:*', 'obstacle:*', 'room:r1'] },
  { id: 'rail-tray', title: 'ขั้นบันได·ระเบียง ยังไม่วางอะไร', plan: 'condo', steps: [['tap', 'dom:step:1']], next: ['dom:บันได', 'dom:ระเบียง', 'dom:ข้าม'] },
  { id: 'rail-sheet', title: 'ขั้นบันได·ระเบียง แผ่นเลือกทรงและแบบ', plan: 'condo', steps: [['tap', 'dom:step:1'], ['tap', 'dom:บันได']], next: ['dom:ตรง', 'dom:ตัว L', 'dom:ตัว U'] },
  { id: 'rail-stair', title: 'บันไดราว Pisa ที่วางแล้ว แตะเลือก (เครื่องมือ + ความยาว)', plan: 'rails', steps: [['tap', 'dom:step:1'], ['tap', 'obstacle:*']], next: ['dom:*'] },
  { id: 'rail-balcony', title: 'ระเบียงราว Pisa แตะเลือก (ลูกศร + ความยาว)', plan: 'rails', steps: [['tap', 'dom:step:1'], ['tap', 'room:r2']], next: ['dom:*', 'handle:*'] },
  { id: 'things-tile', title: 'ขั้นกระเบื้อง ห้องมีบันได (แตะบันไดเลือกลายขั้นบันได)', plan: 'things', tiles: true, steps: [['tap', 'dom:step:2']], next: ['stair:*', 'room:r1', 'dom:*'] },
  { id: 'tile-shop', title: 'ขั้นกระเบื้อง ร้านเปิดเอง (ห้องยังไม่เลือกลาย)', plan: 'condo', steps: [['tap', 'dom:step:2']], next: ['dom:*'] },
  { id: 'tile-pattern', title: 'ขั้นแพทเทิร์น มีลายแล้ว แพทเทิร์นยังไม่เลือก', plan: 'condo', tiles: 'unset', steps: [['tap', 'dom:step:3']], next: ['dom:*'] },
  { id: 'pattern-fine', title: 'ขั้นแพทเทิร์น ปัดการ์ดขึ้น (ปรับละเอียด)', plan: 'condo', tiles: 'unset', steps: [['tap', 'dom:step:3'], ['swipeUp', '.deck-card[aria-pressed="true"], .deck-card']], next: ['dom:*'] },
  { id: 'tile-card', title: 'ขั้นกระเบื้อง ครบแล้ว แตะห้องนอน (แถบลาย)', plan: 'condo', tiles: true, steps: [['tap', 'dom:step:2'], ['tap', 'room:r2']], next: ['dom:*', 'room:*'] },
  { id: 'price', title: 'ขั้นสรุปราคา', plan: 'condo', tiles: true, steps: [['tap', 'dom:step:6']], next: ['dom:*'] },
];
