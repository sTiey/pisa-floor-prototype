/*
 * Every on-screen word lives here. Words are trade terms Thai tilers and the big retailers use;
 * they still go through the Gemini word review (vault rule) before this ships in Pisa.
 */
import type { Look } from './catalog/types';
import type { PatternId, StartMode } from './engine/types';

export const T = {
  title: 'ออกแบบพื้นกระเบื้อง',
  back: 'กลับ',
  viewRoom: 'มุมห้อง',
  viewTop: 'มองจากบน',
  showCuts: 'ดูชิ้นที่ต้องตัด',
  hideCuts: 'ซ่อนชิ้นที่ต้องตัด',
  steps: ['ห้อง', 'กระเบื้อง', 'วิธีปู', 'สรุปราคา'],

  // room
  roomShape: 'รูปห้อง',
  shapeRect: 'สี่เหลี่ยม',
  shapeL: 'ตัว L',
  roomWidth: 'กว้าง',
  roomDepth: 'ยาว',
  cutWidth: 'ส่วนที่หักออก กว้าง',
  cutDepth: 'ส่วนที่หักออก ยาว',
  metre: 'ม.',
  area: (m2: string) => `พื้นที่ ${m2} ตร.ม.`,
  cutTooBig: 'ส่วนที่หักออกต้องเล็กกว่าตัวห้องอย่างน้อย 30 ซม.',
  dimName: { w: 'กว้าง', d: 'ยาว', cw: 'ส่วนที่หักออก กว้าง', cd: 'ส่วนที่หักออก ยาว' },
  dimHint: 'แตะตัวเลขเพื่อแก้ขนาดห้อง',
  done: 'เสร็จ',
  minus10: '−10 ซม.',
  plus10: '+10 ซม.',

  // tiles
  looks: { wood: 'ลายไม้', stone: 'ลายหิน', plain: 'ทั่วไป' } satisfies Record<Look, string>,
  allBrands: 'ทุกแบรนด์',
  sizeCm: (l: number, w: number) => `${w / 10} × ${l / 10} ซม.`,
  perM2: '/ตร.ม.',
  faces: (n: number) => (n > 1 ? `${n} ลายในกล่อง` : 'ลายเดียว'),
  finish: { polished: 'ขัดเงา', gloss: 'ผิวมัน', matte: 'ผิวด้าน', structured: 'ผิวมีลอน' },
  rectified: 'ขอบตัดตรง',
  pack: (pcs: number, m2: number) => `กล่องละ ${pcs} แผ่น (${m2} ตร.ม.)`,
  demoNote: 'สินค้าตัวอย่าง: ขนาด จำนวนต่อกล่อง และราคา อิงสินค้าจริงในตลาด (ธ.ค. 2569) ชื่อแบรนด์สมมติ',

  // pattern
  pattern: 'ลายปู',
  patterns: {
    straight: 'ปูตรง',
    'offset-half': 'เหลื่อมครึ่งแผ่น',
    'offset-third': 'เหลื่อม 1/3',
    'offset-random': 'เหลื่อมสุ่มแบบพื้นไม้',
    herringbone: 'ก้างปลา',
    basketweave: 'ลายสาน',
  } satisfies Record<PatternId, string>,
  direction: 'แนวปู',
  dirAlong: 'ตามยาวห้อง',
  dirAcross: 'ขวางห้อง',
  dirDiagonal: 'ทแยง 45°',
  start: 'จุดเริ่มปู',
  starts: { auto: 'อัตโนมัติ', center: 'กลางห้อง', corner: 'มุมห้อง' } satisfies Record<StartMode, string>,
  startHint: {
    auto: 'ระบบลองจุดเริ่มให้ เลือกแบบที่ไม่มีเศษชิ้นเล็กกว่า 5 ซม. และใช้แผ่นน้อยที่สุด',
    center: 'เริ่มจากเส้นกลางห้อง เศษขอบสองฝั่งเท่ากัน',
    corner: 'เริ่มจากมุมห้องด้านหน้าซ้าย แผ่นเต็มชิดมุม เศษไปตกอีกฝั่ง',
  } satisfies Record<StartMode, string>,
  joint: 'ร่องยาแนว',
  mm: 'มม.',
  jointHint: (mm: number) => `ผู้ผลิตแนะนำ ${mm} มม.`,
  groutColor: 'สียาแนว',
  warnOffset: 'แผ่นยาวเกิน 45 ซม. ควรเหลื่อมไม่เกิน 1/3 แผ่น (แผ่นใหญ่มักโก่งกลางแผ่น ปูเหลื่อมครึ่งจะเห็นขอบสูงต่ำ)',

  // summary
  roomArea: 'พื้นที่ห้อง',
  fullTiles: 'แผ่นเต็ม',
  cutPieces: 'ชิ้นที่ต้องตัด',
  reused: (n: number) => `ใช้เศษที่ตัดเหลือได้ ${n} ชิ้น`,
  slivers: 'เศษเล็กกว่า 5 ซม. (ตัดยาก)',
  tilesUsed: 'ใช้จริง',
  spare: 'เผื่อแตก',
  buy: 'ต้องซื้อ',
  boxes: (n: number) => `${n} กล่อง`,
  boxDetail: (m2: string, extra: number) => `${m2} ตร.ม. เหลือในกล่อง ${extra} แผ่น`,
  tiles: (n: number) => `${n} แผ่น`,
  pieces: (n: number) => `${n} ชิ้น`,
  materials: 'ค่าวัสดุ',
  tileLine: 'กระเบื้อง',
  adhesiveLine: (bags: number) => `กาวซีเมนต์ ${bags} ถุง`,
  groutLine: (kg: number, color: string) => `ยาแนวสี${color} ${kg} กก.`,
  total: 'รวม',
  perM2Avg: (v: string) => `เฉลี่ย ${v} บาท/ตร.ม.`,
  vat: (inc: boolean) => (inc ? 'ราคารวม VAT แล้ว' : 'ราคายังไม่รวม VAT'),
  noLabour: 'ยังไม่รวมค่าแรงปู',
  waste: (p: string) => `ซื้อเกินพื้นที่ห้อง ${p}%`,
  addToCart: 'ใส่ตะกร้า',
  baht: (n: number) => `฿${Math.round(n).toLocaleString('th-TH')}`,
};

export const fmt = (n: number, d = 2) => n.toLocaleString('th-TH', { minimumFractionDigits: d, maximumFractionDigits: d });
