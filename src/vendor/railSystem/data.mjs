// made by scripts/sync-rail-system.mjs: the system's ข้อมูล/ files, bundled
import d0 from './data/offsets.json';
import d1 from './data/rail3.json';
import d2 from './data/parts.json';
import d3 from './data/themes.json';
import d4 from './data/colors.json';
import d5 from './data/picketWidth.json';
import d6 from './data/picketSlots.json';
const FILES = { 'ค่าปรับ-ชิ้น.json': d0, 'ราว-3ชั้น.json': d1, 'ราว-ชิ้นส่วน.json': d2, 'สี-ชุดสำเร็จรูป.json': d3, 'สี-วัสดุ.json': d4, 'แท่ง-ความกว้าง.json': d5, 'แท่ง-ช่อง.json': d6 };
export const readData = (rel) => { const d = FILES[rel.replace('./ข้อมูล/', '')]; if (!d) throw new Error('rail data: ' + rel); return d; };
