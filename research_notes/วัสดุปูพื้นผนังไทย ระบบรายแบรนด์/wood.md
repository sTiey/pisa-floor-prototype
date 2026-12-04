# วัสดุปูพื้นตระกูลไม้ในตลาดไทย (laminate / engineered / ไม้จริง-ปาร์เก้ / ไฟเบอร์ซีเมนต์ / WPC / ไม้ไผ่) — ข้อมูลสินค้าจริง ขนาด แพ็ก ราคา กฎคำนวณ

> วันที่เก็บข้อมูล: 2026-12-04 (ราคาทุกตัว "เห็นวันนี้" เว้นแต่ระบุไว้) · ไฟล์สินค้าคู่กัน: `wood_products.csv` (78 แถว: 15 laminate, 10 engineered, 8 solid, 4 parquet, 18 ไฟเบอร์ซีเมนต์, 11 WPC, 2 ไม้ไผ่, 10 อุปกรณ์เสริม)
> ข้อจำกัดของรอบนี้: โควตา WebSearch ของ session หมดระหว่างทาง จึงไม่ได้เก็บ Thai Watsadu / Boonthavorn / Global House / Dohome / Shopee / Lazada และหาตัวแทนไทยของ Kronotex, Krono Original, Quick-Step, Vohringer, Robina, Tarkett, Floorpro ไม่เจอ (ดู Gaps ในแต่ละหัวข้อ) ราคา HomePro / SCG Home ที่เป็นช่วง (เช่น 347-479) คือราคาที่ "ปรับตามพื้นที่จัดส่ง" ไม่ใช่ช่วงโปรโมชัน

## 1. ขนาดแผ่นมาตรฐานของแต่ละประเภท (ยาว x กว้าง x หนา มม.) และความยาวคงที่หรือสุ่ม

### Takeaway
ลามิเนตและ engineered ในไทยเป็นแผ่นความยาวคงที่ต่อ SKU (ลามิเนต ~1205-1288 x 192-198 มม. หนา 8/12 มม.; engineered 910 x 125 หรือ 1900 x 190 มม.) ส่วนไม้จริง/ปาร์เก้ขายตาม "ขนาดเรียกเป็นนิ้ว" (หนา 1" หน้า 2-8" ไส/เข้าลิ้นแล้วเหลือจริง ~18 x 90 มม. สำหรับ 1"x4") และความยาวเป็นช่วง (เช่น 90-150 ซม., 200-300 ซม.) ไม่ใช่ความยาวเดียว ไม้พื้นไฟเบอร์ซีเมนต์มาตรฐานคือหนา 25 มม. ยาว 3000/3050 มม. หน้า 100/150/160/200/300 มม. และ WPC deck ยาว 2400 มม. (SCG Woodsense 2900) หน้า ~100-148 มม. หนา 20-25 มม.

### Cited Findings
- Leowood Laminate 8 มม.: 1210 x 198 x 8 มม., 12 แผ่น/กล่อง, 2.87 ตร.ม./กล่อง, AC3, click-lock, HDF 830 kg/m³ — [Leowood 8mm](https://www.leowood.com/en/shop/laminate-flooring-8-mm-thickness-2-87-sq-m-box-93)
- Leowood Laminate 12 มม.: 1210 x 198 x 12 มม., 8 แผ่น/กล่อง, 1.92 ตร.ม./กล่อง, AC3 — [Leowood 12mm](https://www.leowood.com/en/shop/laminate-flooring-12-mm-thickness-1-92-sq-m-box-94)
- INOVAR FLOOR 8 มม. (ESKIMO): แผ่น 128.8 x 19.2 x 0.8 ซม., 1.98 ตร.ม./กล่อง, 10 กก. — [HomePro 1175083](https://www.homepro.co.th/p/1175083)
- CROBERN HYBRID 8 มม.: ขนาดที่ระบุ 120.5 x 19.2 x 0.8 ซม., 1.85 ตร.ม./กล่อง, แกน HDF ผิว overlay film — [HomePro 1244328](https://www.homepro.co.th/p/1244328)
- ตัวกรองความหนาในหมวดลามิเนต HomePro: 8MM (15 รายการ), 12MM (1), 7.5MM (1); ตร.ม./กล่อง: 1.85 (8), 1.98 (7), 1.09 (1), 2.23 (1) — [HomePro FLO0502](https://www.homepro.co.th/c/FLO0502)
- Engineered BUMRUNGTHAI 15 มม.: 91 x 12.5 x 1.5 ซม., 2.275 ตร.ม./แพ็ก, หน้าวีเนียร์ไม้แท้ แกนไม้อัดสลับเสี้ยน — [HomePro 1175307](https://www.homepro.co.th/p/1175307)
- Leowood iWood+ 10 มม.: 10 x 125 x 910 มม. วีเนียร์โอ๊ค 2 มม., 20 แผ่น/กล่อง 2.28 ตร.ม. — [Leowood iWood+ 10](https://www.leowood.com/en/shop/engineered-oak-flooring-10-mm-thickness-2-28-sq-m-box-193); iWood+ 12 มม.: 12 x 190 x 1900 มม. วีเนียร์ 3 มม., 6 แผ่น/กล่อง 2.17 ตร.ม. — [Leowood iWood+ 12](https://www.leowood.com/en/shop/engineered-oak-flooring-12-mm-thickness-2-17-sq-m-box-194)
- Makha engineered (Modawoods): หนา 14 มม. หน้า 145 มม. ยาว 600-1,200 มม. (ไม่ระบุว่า random) — [Modawoods](https://www.modawoods.com/product/175172-165431/makha-engineered)
- ไม้มะค่าจริง (C&N Design) ขนาด (ซม.) 1.8 x 4.5 x 30; 1.8 x 9 x 35/45/60/90-150; 1.8 x 14 x 90-150/200-300; 1.8 x 18.5 x 200-300; 2.1 x 23.5/28.5 x 180-300; Supersolid 3 ชั้น 1.4 x 9/14 x 45-150 — [C&N Makha](https://candndesign1992.com/makha-flooring/)
- ปาร์เก้มะค่า "1" x 4" x ความยาว" ยาว 30/35/45/60/100 ซม. ขนาดจริงหลังไส 1.8 x 9 ซม. เกรด 3A ความชื้น 8-12% — [Thaigoodwood](https://www.thaigoodwood.com/parquet/)
- Siam Woodup: ปาร์เก้มาตรฐาน 2"x12", 4"x14", 4"x18"; ไม้พื้นลิ้นรอบตัว 1"x4"x0.60 ม. และ 1"x4"x1.00-1.50 ม.; ไม้พื้นรางลิ้น 1"x4" / 1"x6" ยาว 2.00 ม. ขึ้นไป "ไล่ไปทุกๆ 50 เซนติเมตร"; อบแห้งความชื้น 12% — [Siam Woodup](https://www.siamwoodup.com/17727565/%E0%B8%9E%E0%B8%B7%E0%B9%89%E0%B8%99%E0%B9%84%E0%B8%A1%E0%B9%89)
- ร้านไม้สัก: ปาร์เก้สัก 4" x 36/45/60/100 ซม., 6" x 100 ซม. (หนา 1.8 ซม.); ไม้พื้นสัก 1" x 5"/6"/8" x 3 ม. — [ร้านพื้นไม้สัก](http://xn--12cm0d0a9bim4a1mxa0dh.com/index.php?route=product%2Fcategory&path=67)
- Ritta Teak Woods: ปาเก้สัก 2"x12", 4"x14", 4"x18", 4"x60/90/100/120 ซม., 6"x90/100/120/200 ซม., 8"x200 ซม. — [Ritta Teak Woods](https://www.rittateakwoods.com/category/3/%E0%B8%9E%E0%B8%B7%E0%B9%89%E0%B8%99%E0%B9%84%E0%B8%A1%E0%B9%89%E0%B8%88%E0%B8%A3%E0%B8%B4%E0%B8%87-%E0%B9%84%E0%B8%A1%E0%B9%89%E0%B8%9E%E0%B8%B7%E0%B9%89%E0%B8%99%E0%B8%A3%E0%B8%B2%E0%B8%87%E0%B8%A5%E0%B8%B4%E0%B9%89%E0%B8%99-%E0%B9%84%E0%B8%A1%E0%B9%89%E0%B8%9B%E0%B8%B2%E0%B8%A3%E0%B9%8C%E0%B9%80%E0%B8%81%E0%B9%89)
- ไม้โอ๊คแท้ก้างปลา Leowood ELEGANT 18 x 90 x 360 มม. — [Leowood herringbone](https://www.leowood.com/en/shop/1fowohno36-solid-oak-flooring-elegant-18x90x360-mm-herringbone-style-0-39-sq-m-box-182); ไม้แคมปัสลบมุม VK 1.8 x 9 x 100 ซม. — [HomePro 1176104](https://www.homepro.co.th/p/1176104)
- ไม้พื้นไฟเบอร์ซีเมนต์ใน HomePro: SHERA 10/15/20/25/30 x 300 x 2.5 ซม.; DURAONE 10/15/20 x 300 x 2.5; TPI 15/20 x 300 x 2.5; CONWOOD 30 x 305 x 2.5 (3IN1/2IN1) และ 15 x 305 / 20.3 x 305 x 2.5 — [HomePro CON0405](https://www.homepro.co.th/c/CON0405)
- SCG: รุ่นเซฟเวอร์ 10/15/20 x 300 x 2.5 ซม.; T-Clip Shield 16 และ 20 x 300 x 2.5 ซม. — [SCG Home fiber cement](https://www.scghome.com/products/subcategory/fiber_cement_flooring)
- SHERA ไม้พื้นรองพื้น/สีสำเร็จ: กว้าง 10-30 ซม. หนา 25 หรือ 30 มม. — [SHERA floor plank](https://www.shera.com/products/floor/floor-plank)
- WPC: THAISUN 13.5x240x2.5 (กลวง), 14.2x240x2.2, 14x240x2 (ตัน), 10x240x2 (กลวง หน้า 4"); INOVAR 13.8x240x2.25 และ 14.2x240x2.3; CROBERN PRIMA 10.5x240x2.2; WATSADUNIYOM 13.5/14/14.6 x 240 x 2.1-2.5 ซม. — [HomePro CON0405](https://www.homepro.co.th/c/CON0405), [SCG Home WPC](https://www.scghome.com/products/subcategory/wpc_decking_wood)
- SCG Decaar WOODSENSE WPC 14.8 x 290 x 2.5 ซม. — [SCG Home 8852404114751](https://www.scghome.com/products/8852404114751)
- ไม้ไผ่ SCG VERDI (dassoCTECH, Fused Bamboo) 15.5 x 305 x 2 ซม. และ 15.5 x 200 x 1 ซม. — [SCG Home solid wood](https://www.scghome.com/products/subcategory/solid_wood_flooring), [VERDI 8852404116250](https://www.scghome.com/products/8852404116250)

### Inferences
- ลามิเนตไทย: ความยาวแผ่นคงที่ต่อ SKU (ไม่มีแหล่งไหนพูดถึง random length) → app ใช้ L x W คงที่ต่อ SKU ได้
- ไม้จริง/ปาร์เก้: ชื่อสินค้าเป็น nominal นิ้ว (1"x4") แต่ขนาดจริงหลังไส/เข้าลิ้นเล็กกว่า (1.8 x 9 ซม.) → data model ต้องแยก `nominal_size` กับ `actual_mm` และให้ความยาวเป็นช่วง (min-max) สำหรับไม้จริงที่ขายแบบความยาวคละ
- ไฟเบอร์ซีเมนต์/WPC ขายเป็น "ชิ้น" ความยาวคงที่ 2400/2900/3000/3050 มม. → ต้องคำนวณรอยต่อหัวให้ตกบนตง

### Gaps
- ไม่มีข้อมูลยืนยันขนาดแผ่นของ INOVAR 12 มม. (1.45 และ 1.09 ตร.ม./กล่อง) และ CROBERN สีอื่น ๆ
- ประดู่ / ตะเคียน / ไม้แดง: พบแค่ชื่อชนิดไม้ในเมนู (Siam Woodup ระบุ แดง, มะค่า, ตะแบก, สัก, โอ๊ค) ไม่มีขนาด/ราคาแยกชนิดที่ยืนยันได้
- ไม่พบไม้ไผ่ปูพื้นภายในบ้าน (indoor click bamboo) ในแหล่งไทยที่เข้าถึงได้ รอบนี้เจอแค่ SCG VERDI ซึ่งเป็นงานภายนอก

## 2. หน่วยขายของแต่ละประเภท และตัวอย่าง แผ่น/กล่อง, ตร.ม./กล่อง

### Takeaway
ลามิเนต/engineered/ไม้โอ๊คสำเร็จ ขาย "ต่อกล่อง/แพ็ก" (ตร.ม./กล่อง ต่างกันมาก: 1.0-2.87); ไม้จริง/ปาร์เก้ไทยร้านไม้ส่วนใหญ่ quote "บาท/ตร.ม." หรือ "ต่อยก (12 ตร.ม.)"; ไฟเบอร์ซีเมนต์และ WPC ขาย "ต่อชิ้น" (บางรุ่นขายเป็นแพ็กที่เท่ากับ 1 ตร.ม.) ไม่พบการขายแบบ board-foot ในแหล่งที่อ่านได้

### Cited Findings
- Leowood: ลามิเนต 8 มม. 12 แผ่น = 2.87 ตร.ม.; 12 มม. 8 แผ่น = 1.92 ตร.ม.; iWood+ 10 มม. 20 แผ่น = 2.28 ตร.ม.; iWood+ 12 มม. 6 แผ่น = 2.17 ตร.ม.; engineered 14 มม. 1.00 ตร.ม./กล่อง; ก้างปลาโอ๊ค 0.39 ตร.ม./กล่อง; "Sold by the box only" — [Leowood shop](https://www.leowood.com/en/shop), [iWood+ 12](https://www.leowood.com/en/shop/engineered-oak-flooring-12-mm-thickness-2-17-sq-m-box-194)
- HomePro ลามิเนต: INOVAR 8 มม. 1.98 ตร.ม./แพ็ก, INOVAR 12 มม. 1.45 และ 1.09 ตร.ม./แพ็ก, CROBERN 8 มม. 1.85 ตร.ม./แพ็ก (หน่วยราคา "/แพค") — [HomePro FLO0502](https://www.homepro.co.th/c/FLO0502), [HomePro 1244328](https://www.homepro.co.th/p/1244328)
- BUMRUNGTHAI engineered 2.275 ตร.ม./แพ็ก — [HomePro FLO09](https://www.homepro.co.th/c/FLO09)
- VK แคมปัส: 3 ชิ้น/แพ็ก แต่หน้าเว็บระบุ "ตารางเมตรต่อกล่อง 1" (ขัดกับ 3 x 0.09 x 1.0 = 0.27 ตร.ม.) — [HomePro 1176104](https://www.homepro.co.th/p/1176104)
- ไม้พื้นสักขาย "ต่อยก (1 ยก = 12 ตร.ม.)": 1"x5"x3ม. 13,500, 1"x6"x3ม. 15,500, 1"x8"x3ม. 19,500 บาท/ยก; ปาร์เก้สักราคาต่อ ตร.ม. — [ร้านพื้นไม้สัก](http://xn--12cm0d0a9bim4a1mxa0dh.com/index.php?route=product%2Fcategory&path=67)
- ปาร์เก้มะค่า/ฮิโนกิขายต่อ ตร.ม. ~2,000-2,500 บาท — [Thaigoodwood](https://www.thaigoodwood.com/parquet/); มะค่าจริงคิดราคาต่อ ตร.ม. ตามขนาด — [C&N Makha](https://candndesign1992.com/makha-flooring/)
- ไฟเบอร์ซีเมนต์ขายต่อชิ้น: SHERA 20x300 (1 ชิ้น/หน่วย) — [HomePro 1151402](https://www.homepro.co.th/p/1151402); CONWOOD 3IN1 T-LOCK ราคาต่อชิ้น 999 (1-4 ชิ้น) / 978 (5 ชิ้นขึ้นไป) — [HomePro 1222715](https://www.homepro.co.th/p/1222715); SCG ขายต่อชิ้น (PC) — [SCG Home fiber cement](https://www.scghome.com/products/subcategory/fiber_cement_flooring)
- WPC: INOVAR ULTRA DECK ขายเป็นแพ็ก 3 ชิ้น = 1 ตร.ม. ราคา 2,407 (1-4 แพ็ก) / 2,357 (5+) — [HomePro 1158954](https://www.homepro.co.th/p/1158954); CROBERN PRIMA แพ็ก 4 ชิ้น = 1 ตร.ม. — [HomePro 1330225](https://www.homepro.co.th/p/1330225); THAISUN SWB03 ขายต่อชิ้น 0.324 ตร.ม./ชิ้น — [HomePro 1016940](https://www.homepro.co.th/p/1016940); SCG WOODSENSE ต่อชิ้น — [SCG Home WPC](https://www.scghome.com/products/subcategory/wpc_decking_wood)
- SCG VERDI ระบุ 2.11 ชิ้น/ตร.ม. — [VERDI](https://www.scghome.com/products/8852404116250)
- ฟิลด์ "ความครอบคลุม" ของ HomePro ใช้ไม่สม่ำเสมอ: SHERA 20x300 ระบุ 1.67 (ซึ่งเท่ากับ 1/0.6 = ชิ้น/ตร.ม.) แต่ SHERA clip-lock ระบุ 0.6 ตร.ม./ชิ้น; CONWOOD 30x305 ระบุ 1.09 (≈ 1/0.915 = ชิ้น/ตร.ม.) — [HomePro 1151402](https://www.homepro.co.th/p/1151402), [HomePro 1164977](https://www.homepro.co.th/p/1164977), [HomePro 1222715](https://www.homepro.co.th/p/1222715)
- (ต่างประเทศ ไม่มีราคาไทย) Robina 12 มม. 196x12x1220 / 125x12x1220 มม. ~1.2 ตร.ม./กล่อง AC4 ผลิตมาเลเซีย — [kosmos.vn (Vietnam, search snippet)](https://en.kosmos.vn/san-go-robina/)

### Inferences
- คำนวณ แผ่น/กล่อง จากขนาดได้ตรง: INOVAR 8 มม. 1.98/(1.288x0.192) = 8 แผ่น; CROBERN 1.85/(1.205x0.192) = 8 แผ่น; BUMRUNGTHAI 2.275/(0.91x0.125) = 20 แผ่น; Leowood ก้างปลา 0.39/(0.09x0.36) ≈ 12 ชิ้น (ไม่ได้ระบุบนหน้าเว็บ — ใส่ใน CSV notes เท่านั้น)
- app ต้องเก็บ `sell_unit` (box/pack/piece/m2/bundle), `m2_per_unit` และ `pcs_per_unit` แยกกัน และห้ามเชื่อฟิลด์ coverage ของร้านโดยไม่ตรวจกับ L x W

### Gaps
- kg/กล่อง แทบไม่มีใน Thai retail (มีแค่ INOVAR 10 กก., CROBERN 1.6 กก. ที่น่าจะผิด)
- ไม่พบผู้ขายไม้จริงที่คิดราคาเป็น board-foot (ลูกบาศก์ฟุต/ตารางฟุต) ในแหล่งที่อ่าน

## 3. สินค้าจริง (≥30 SKU) — สรุป ดูรายละเอียดเต็มใน wood_products.csv

### Takeaway
ได้ 68 แถวสินค้าพื้น/เด็ค + 10 อุปกรณ์ จาก Leowood, INOVAR, CROBERN, BUMRUNGTHAI, VK, Modawoods, C&N Design, Thaigoodwood, ร้านไม้สัก 2 ร้าน, SHERA, SCG, CONWOOD, DURAONE, TPI, THAISUN, WATSADUNIYOM, SCG VERDI, SCG Decaar (Woodsense) แบรนด์ลามิเนตยุโรป (Kronotex, Egger, Quick-Step, Pergo, Krono Original, Vohringer) ไม่พบหน้าขายในไทยที่มีสเปก/ราคาครบ

### Cited Findings
- Leowood (ผลิตในไทย มาตรฐานยุโรป ประกัน 15 ปี ลามิเนต; engineered ประกัน 5 ปี) — [Leowood laminate](https://www.leowood.com/en/laminate-flooring), [Leowood engineered](https://www.leowood.com/en/engineered-oak-flooring)
- รายการ SKU HomePro ลามิเนต: CROBERN HYBRID 8 มม. 1244300/1244326/1244319/1244329/1244325/1244330/1244328/1244320 ราคา 569 บาท/แพ็ก; INOVAR 8 มม. 1175083 (799), 1276185 (790), 1175057 (899), 1175096 (899), 1276194 (790), 1276195 (790), 1175113 (799); INOVAR 12 มม. 1276193 (690, 1.09 ตร.ม.) — [HomePro FLO0502](https://www.homepro.co.th/c/FLO0502)
- BUMRUNGTHAI engineered 15 มม. 1175289/1175338/1175423/1175290/1175425 ราคา 4,500 บาท/แพ็ก (final 4,171); GOLDEN THAI TEAK 1175307 ราคา 6,600 (final 5,917) — [HomePro FLO09](https://www.homepro.co.th/c/FLO09)
- ไฟเบอร์ซีเมนต์/WPC ใน HomePro มี 96 รายการ แบรนด์ CONWOOD (8), CROBERN (8), DURAONE (9), INOVAR (11), SHERA (21), THAISUN (21), TPI (2), WATSADUNIYOM (15), ตราเพชร (1) — [HomePro CON0405](https://www.homepro.co.th/c/CON0405)
- SCG Home มี SCG เซฟเวอร์ 3 ขนาด, T-Clip Shield 2 ขนาด x 5 สี, WOODSENSE 5 สี, VERDI — [SCG fiber cement](https://www.scghome.com/products/subcategory/fiber_cement_flooring), [SCG WPC](https://www.scghome.com/products/subcategory/wpc_decking_wood), [SCG solid wood](https://www.scghome.com/products/subcategory/solid_wood_flooring)
- VK Floor (LINE OA) มี Kronoswiss laminate (AC4/AC5) 840, Artureon Swiss engineered 1,840, Imondi multi-layer engineered 3,200, Boen 3-layer 4,000 (ยาวตั้งแต่ 2.2 ม.) — ไม่ระบุหน่วย — [VK Floor LINE](https://page.line.me/vkfloor)
- Pergo Thailand (บริษัท เปอร์โก้ (ไทยแลนด์) จำกัด) ขายลามิเนต/engineered/SPC แต่ไม่ลงสเปกหรือราคา — [Yellow Pages Pergo Thailand](https://www.yellowpages.co.th/lp/pergothailand/catalog/item/รับทำพื้นลามิเนต-EcjScXV)
- Kronotex: พบเพียง Kronotex Singapore ที่ทำจัดจำหน่ายในภูมิภาค ไม่พบตัวแทนไทย — [Kronotex Singapore story](https://kronotex.webflow.com/the-kronotex-story-singapore) (จาก search result)
- Egger EHL008 7 มม. พบเฉพาะบน desertcart.co.th (ตลาดข้ามประเทศ) 12,306 บาท/2.494 ตร.ม. หมดสต็อก — [desertcart](https://www.desertcart.co.th/products/333291612-egger-ehl008-multi-home-dimas-wood-laminate-floor-colourful-7.md) (search snippet ไม่ได้เปิดหน้าเต็ม)

### Inferences
- ช่องทางที่มีข้อมูลเป็นโครงสร้างดีที่สุดสำหรับ onboarding ช่วงแรก: Leowood (สเปกต่อกล่อง + ราคาวัสดุ/ราคาติดตั้ง), HomePro (SKU + ราคา + บางสเปก), SCG Home (SKU = barcode 885…, ขนาดอยู่ในชื่อ)
- แบรนด์ยุโรปในไทยขายผ่านตัวแทน/ผู้รับเหมาที่ quote ทาง LINE → ต้องขอ price list ตรงจากตัวแทน

### Gaps
- Kronotex, Krono Original/Swiss Krono, Egger (ช่องทางทางการ), Quick-Step, Pergo (ราคา), Robina, Vohringer, Tarkett, Floorpro: ไม่มีข้อมูลราคา/สเปกตลาดไทยในรอบนี้ (search budget หมด) — ต้องค้นต่อที่ Thai Watsadu, Boonthavorn, Global House, Shopee/Lazada official stores
- ประดู่ / ตะเคียน / แดง SKU จริงพร้อมราคา ยังไม่มี

## 4. ระดับราคา บาท/ตร.ม. (budget/mid/premium) และแยกราคาวัสดุกับราคารวมติดตั้ง

### Takeaway
ลามิเนตวัสดุ ~300-650 บาท/ตร.ม. (รวมติดตั้ง ~650-750); engineered วัสดุ ~2,000-3,000 (รวมติดตั้ง ~2,300-3,700); ไม้จริง/ปาร์เก้วัสดุ ~1,100-3,400 (ยังไม่รวมติดตั้ง/ทำสี); ไฟเบอร์ซีเมนต์เฉพาะแผ่น ~570-1,160 บาท/ตร.ม.; WPC เฉพาะแผ่น ~1,400-2,400; ไม้ไผ่ VERDI ~2,850-3,700 ร้านไทยหลายรายขาย "ราคารวมติดตั้ง" ที่รวมโฟม บัว ตัวจบ ซิลิโคน

### Cited Findings
- Leowood ลามิเนต 8 มม.: แผ่นเฉลี่ย 349 บาท/ตร.ม. (1,001.63/กล่อง), รวมติดตั้ง 649 บาท/ตร.ม.; 12 มม.: 449 แผ่น / 749 รวมติดตั้ง; แต่กล่องราคาบนหน้าเดียวกันแสดง 1,406.30 และ 1,209.60 บาท/กล่อง (ขัดกัน) — [Leowood 8mm](https://www.leowood.com/en/shop/laminate-flooring-8-mm-thickness-2-87-sq-m-box-93), [Leowood 12mm](https://www.leowood.com/en/shop/laminate-flooring-12-mm-thickness-1-92-sq-m-box-94)
- Leowood LINE โปรโมต "พื้นไม้ลามิเนตไทยลีโอวูด เริ่มต้น 299.-/ตร.ม." (จาก search snippet) — [Leowood LINE](https://page.line.me/oin3032f)
- Leowood iWood+ 10 มม.: 1,990 แผ่น / 2,290 ปูลอย (กาวที่ลิ้น) / 2,680 ปูกาว PU บนพื้นปูน (บาท/ตร.ม.); 12 มม.: 2,990 / 3,290 / 3,680 — [iWood+ 10](https://www.leowood.com/en/shop/engineered-oak-flooring-10-mm-thickness-2-28-sq-m-box-193), [iWood+ 12](https://www.leowood.com/en/shop/engineered-oak-flooring-12-mm-thickness-2-17-sq-m-box-194)
- Leowood โอ๊คแท้ก้างปลา: แผ่น 2,090 บาท/ตร.ม., ปูกาว 2,790 บาท/ตร.ม. — [Leowood herringbone](https://www.leowood.com/en/shop/1fowohno36-solid-oak-flooring-elegant-18x90x360-mm-herringbone-style-0-39-sq-m-box-182)
- Leowood: บริการติดตั้งแถมบัวและตัวจบ (ตามเงื่อนไข) — [Leowood laminate](https://www.leowood.com/en/laminate-flooring); Pergo Thailand: งานติดตั้งรวม บัวผนัง ตัวเชื่อมพื้น ตัวจบงาน โฟมรองพื้น ซีลแลนต์ — [Pergo Thailand](https://www.yellowpages.co.th/lp/pergothailand/catalog/item/รับทำพื้นลามิเนต-EcjScXV)
- Modawoods มะค่า engineered 1,980 บาท/ตร.ม. ค่าติดตั้งแยก: โฟม+กาว PU เหมา 10,000 (1-24 ตร.ม.) หรือ 500 บาท/ตร.ม. (>25 ตร.ม.); กาว PU อย่างเดียว เหมา 15,000 หรือ 600 บาท/ตร.ม. (หน้าเว็บไม่ลงวันที่ รูปมี stamp 2024-05 → อาจเป็นข้อมูลก่อนปี 2025) — [Modawoods](https://www.modawoods.com/product/175172-165431/makha-engineered)
- มะค่าจริง (วัสดุ ไม่รวมติดตั้งและทำสี): 1,250 (1.8x4.5x30) ถึง 3,400 (1.8x18.5x200-300) บาท/ตร.ม.; Supersolid 1,550-2,050 — [C&N Makha](https://candndesign1992.com/makha-flooring/)
- ปาร์เก้สัก 1,200-1,950 บาท/ตร.ม. (ไม่รวม VAT); ไม้พื้นสัก 13,500-19,500 บาท/ยก 12 ตร.ม. — [ร้านพื้นไม้สัก](http://xn--12cm0d0a9bim4a1mxa0dh.com/index.php?route=product%2Fcategory&path=67); ปาเก้สัก 850-3,000 (ไม่ระบุหน่วย) — [Ritta Teak Woods](https://www.rittateakwoods.com/category/3/%E0%B8%9E%E0%B8%B7%E0%B9%89%E0%B8%99%E0%B9%84%E0%B8%A1%E0%B9%89%E0%B8%88%E0%B8%A3%E0%B8%B4%E0%B8%87-%E0%B9%84%E0%B8%A1%E0%B9%89%E0%B8%9E%E0%B8%B7%E0%B9%89%E0%B8%99%E0%B8%A3%E0%B8%B2%E0%B8%87%E0%B8%A5%E0%B8%B4%E0%B9%89%E0%B8%99-%E0%B9%84%E0%B8%A1%E0%B9%89%E0%B8%9B%E0%B8%B2%E0%B8%A3%E0%B9%8C%E0%B9%80%E0%B8%81%E0%B9%89)
- ปาร์เก้/พื้นไม้จริง Siam Woodup เริ่มต้น 1,100 บาท/ตร.ม. — [Siam Woodup](https://www.siamwoodup.com/17727565/%E0%B8%9E%E0%B8%B7%E0%B9%89%E0%B8%99%E0%B9%84%E0%B8%A1%E0%B9%89)
- บทความราคา "ปี 2025": เริ่มต้น ลามิเนต 350, SPC 450, engineered แกนไม้อัด 1,100, engineered แกนไม้จริง 1,950, ไม้จริง 1,100 บาท/ตร.ม.; งบห้อง 30 ตร.ม. "รวมค่าติดตั้งแล้ว": ลามิเนต 15,000-40,000, engineered 60,000-80,000, ไม้จริง 50,000-200,000 บาท — [C&N 2025 guide](https://candndesign1992.com/wooden-flooring-prices-2025-complete-guide/)
- HomePro ราคาวัสดุ: CROBERN 569/1.85 ตร.ม.; INOVAR 8 มม. 790-899/1.98 ตร.ม. (ปกติ 1,090); INOVAR 12 มม. 690/1.45 และ 690/1.09; BUMRUNGTHAI 4,500-6,600/2.275 ตร.ม. — [HomePro FLO0502](https://www.homepro.co.th/c/FLO0502), [HomePro FLO09](https://www.homepro.co.th/c/FLO09)
- ไฟเบอร์ซีเมนต์: SHERA 20x300 399/ชิ้น (ปกติ 479); SCG เซฟเวอร์ 10/15/20x300 = 216-238 / 315-357 / 412-531; T-Clip Shield 20x300 675-695, 16x300 555-575; CONWOOD 3IN1 T-LOCK 978-999; DURAONE 15x300 348-420; TPI 15x300 255-355 บาท/ชิ้น — [HomePro CON0405](https://www.homepro.co.th/c/CON0405), [SCG fiber cement](https://www.scghome.com/products/subcategory/fiber_cement_flooring)
- WPC: THAISUN SWB03 484-494/ชิ้น (0.324 ตร.ม.); WOODSENSE 850-870/ชิ้น; INOVAR ULTRA DECK 2,357-2,407/แพ็ก 1 ตร.ม.; CROBERN PRIMA 299-355/แพ็ก 1 ตร.ม. — [HomePro 1016940](https://www.homepro.co.th/p/1016940), [SCG WPC](https://www.scghome.com/products/subcategory/wpc_decking_wood), [HomePro 1158954](https://www.homepro.co.th/p/1158954), [HomePro 1330225](https://www.homepro.co.th/p/1330225)
- VERDI ไม้ไผ่ 1,750 บาท/ชิ้น บนหน้าสินค้า (หน้า listing แสดง 1,350-1,489) 2.11 ชิ้น/ตร.ม. — [VERDI](https://www.scghome.com/products/8852404116250), [SCG solid wood](https://www.scghome.com/products/subcategory/solid_wood_flooring)
- ค่าติดตั้งพื้นของ HomePro ที่เห็นบนหน้า CONWOOD (1,000 บาท/ตร.ม.) อยู่ในหมวดงานปูกระเบื้อง อาจไม่ใช้กับไม้พื้น — [HomePro 1205578](https://www.homepro.co.th/p/1205578)

### Inferences (คำนวณจากตัวเลขข้างบน ไม่ใช่ราคาที่ร้านประกาศ)
- ลามิเนต บาท/ตร.ม. วัสดุ: budget ~300-400 (CROBERN 308, Leowood 349 ตามคำบรรยาย, INOVAR 8 มม. 399-454); mid ~450-650 (Leowood 12 มม. 449-630, INOVAR 12 มม. 476-633); premium นำเข้า: Kronoswiss 840 (หน่วยไม่ชัด), Egger grey-import ~4,900 (outlier)
- ส่วนต่างค่าติดตั้งของ Leowood คงที่: ลามิเนต +300 บาท/ตร.ม.; engineered ปูลอย +300, ปูกาว PU +690; ก้างปลาปูกาว +700 → ใช้เป็น default ค่าแรงต่อ ตร.ม. ได้ (Modawoods 500-600/ตร.ม. หรือเหมาขั้นต่ำ 10,000-15,000)
- engineered บาท/ตร.ม. วัสดุ: BUMRUNGTHAI โอ๊ค 1,978, สัก 2,901; Leowood 1,990-2,990; Modawoods มะค่า 1,980
- ไฟเบอร์ซีเมนต์ บาท/ตร.ม. หน้าแผ่น (ยังไม่รวมตง สกรู คลิป สี): TPI ~567, SHERA 20x300 ~665, SCG เซฟเวอร์ ~687-720, DURAONE ~773, CONWOOD T-LOCK ~1,069, SCG T-Clip Shield ~1,125-1,156
- WPC บาท/ตร.ม. หน้าแผ่น: WATSADUNIYOM ~1,423, THAISUN ~1,494, WOODSENSE ~1,980, INOVAR WPC 14.2 ~2,025, ULTRA DECK ~2,357-2,407; CROBERN PRIMA 299-355/ตร.ม. ต่ำผิดปกติ ควรตรวจว่าเป็นราคาต่อชิ้นหรือไม่
- ไม้ไผ่ VERDI ~2,850-3,700 บาท/ตร.ม.; ไม้พื้นสักยก 12 ตร.ม. ~1,125-1,625 บาท/ตร.ม.

### Gaps
- ไม่มีราคาติดตั้งต่อ ตร.ม. ของไฟเบอร์ซีเมนต์/WPC deck (รวมโครงตง) จากแหล่งที่เชื่อถือได้
- ราคา Leowood ในหน้าเดียวกันไม่ตรงกัน ต้องยืนยันกับร้าน
- ไม่มีข้อมูลราคา Thai Watsadu / Boonthavorn / Global House / Dohome / Shopee / Lazada

## 5. กฎคำนวณและการติดตั้งที่ใช้จริง

### Takeaway
กฎที่มีแหล่งอ้างอิงชัด: ลามิเนตเว้นขอบผนัง 8-10 มม., เหลื่อมหัว ≥200 มม. (แผ่นยาว ≥500 มม.), แถวสุดท้ายกว้าง ≥5 ซม., ทิ้งให้ปรับสภาพ 48 ชม., เผื่อเศษ +5%, พื้นปูนต้องปูแผ่นกันชื้น; ไฟเบอร์ซีเมนต์ตงห่าง 30-45 ซม. ตามรุ่น (SHERA ≤40, SCG T-Clip 30, VERDI 45) สกรูทุกตง ห่างขอบ ≥1.2 ซม.; อุปกรณ์จบงานขายเป็นเส้น 2.40 ม.; โฟมรองพื้นขายเป็นม้วน 2 มม. x 50 ม.

### Cited Findings
- (Egger, กฎทั่วไปของผู้ผลิตยุโรป) เว้นรอยต่อขอบ/ขยายตัว ≥8-10 มม. รอบสิ่งยึดติด (ผนัง วงกบ ท่อ เสา บันได), ใช้ 1.0 ซม. รอบห้องตอนคำนวณแถวสุดท้าย; เหลื่อมรอยต่อหัว ≥200 มม. (แผ่น LONG ≥500 มม.); แถวสุดท้ายต้องกว้าง ≥5.0 ซม. ถ้าน้อยกว่าให้ตัดแถวแรก; ปรับสภาพ 48 ชม.; ≥18 °C, RH 40-70%; พื้นแร่ธาตุ (ปูน กระเบื้อง) ต้องปูฟิล์มกันชื้น SD ≥75 ม. แบบขึ้นผนังเป็นถาด; ห้ามใช้ PE foam กับลามิเนต Egger (ต้องใช้ underlay CS ≥60 kPa หนา 1.5-3.0 มม.); สั่งของ = พื้นที่ + 5%; พื้นที่ปูลอยสูงสุด 10x10 ม. (บางรุ่น 15x15 ม.); ปูทับพื้นไม้เดิมให้ตั้งฉาก 90°; ปูขนานแสงดูดีกว่า — [Egger FAQ](https://www.egger.com/en/products/flooring/service-and-information/faqs?country=AM)
- เว้นช่องว่าง 1-10 มม. ระหว่างพื้นกับผนัง; ปูลอยบน foam/film underlay — [Wikipedia Laminate flooring](https://en.wikipedia.org/wiki/Laminate_flooring)
- HomePro แนะนำซื้อเผื่อเศษ ~5% (หน้า CONWOOD) — [HomePro 1222715](https://www.homepro.co.th/p/1222715)
- INOVAR 8 มม.: ระบบ Click Lock ปูลอยบนพื้นเรียบ แห้ง สะอาด — [HomePro 1175083](https://www.homepro.co.th/p/1175083)
- Engineered Leowood: ปูลอยทากาวที่ลิ้น หรือปูกาว PU บนพื้นปูน; ก้างปลาโอ๊คแท้ปูกาว PU บนพื้นปูน — [iWood+ 12](https://www.leowood.com/en/shop/engineered-oak-flooring-12-mm-thickness-2-17-sq-m-box-194), [herringbone](https://www.leowood.com/en/shop/1fowohno36-solid-oak-flooring-elegant-18x90x360-mm-herringbone-style-0-39-sq-m-box-182); ปาร์เก้มะค่าติดกาวบนพื้นปูนได้โดยตรง — [Thaigoodwood](https://www.thaigoodwood.com/parquet/)
- โฟมรองพื้น NYC PE 2 มม. x 1.3 ม. x 50 ม. 1,090 บาท (ปกติ 1,190); 2 มม. x 0.65 ม. x 50 ม. 550 บาท — [HomePro FLO0505](https://www.homepro.co.th/c/FLO0505)
- อุปกรณ์จบงาน (ทุกชิ้นยาว 240 ซม. ยกเว้น WPC 245 ซม.): ตัวจบผนัง PS CROBERN 3x3x240 ซม. 105; ฝาปิดผนัง PVC 2.5x2.5x240 ซม. 95; ตัวจบระหว่างห้อง PVC INOVAR 4x240x1 ซม. 199; ตัวจบขอบบันได PVC INOVAR 2.5x240x2.5 ซม. 199; ตัวจบต่างระดับ SMARTMATT 159; T-joint I.D.Decoration 189 บาท/ชิ้น — [HomePro FLO0501](https://www.homepro.co.th/c/FLO0501)
- SHERA 20x300x2.5: ยึดสกรู Fix-W45 ทุกตง ตรงกลางแผ่น ห่างขอบอย่างน้อย 1.2 ซม.; ตงเหล็กหรือไม้ระยะ 40 ซม.; ห้ามทาสีน้ำมัน — [HomePro 1151402](https://www.homepro.co.th/p/1151402); SHERA ภายนอก ตงได้ถึง 40 ซม.; Maestro ใช้ SS304 Clip Lock — [SHERA floor plank](https://www.shera.com/products/floor/floor-plank)
- SCG T-Clip Shield: ตง 30 ซม., ระบบ T-clip ไม่เห็นหัวสกรู; ชุดคลิป 50 ชุด/กล่อง 350 บาท (listing ระบุราว 11 ชุดต่อแผ่น) — [SCG T-Clip](https://www.scghome.com/products/8852404092271), [SCG fiber cement](https://www.scghome.com/products/subcategory/fiber_cement_flooring)
- SCG VERDI: ตง 45 ซม.; starter clip DC-06 (30x25x11 มม.), clip DC-09A (27x22x11 มม.), สกรู DS-02 (4.2x25 มม.) และ DS-03 (4.0x41 มม.); ใช้ภายนอกเท่านั้น; เคลือบซ้ำทุก 2-3 ปี — [VERDI](https://www.scghome.com/products/8852404116250)
- SCG WOODSENSE: คลิปพลาสติก (ที่ลิ้น) + Starter Clip (แผ่นริม) 50 ชิ้น/แพ็ก 1,100 บาท; ตง WPC 4x290x2.5 ซม. 351-354 บาท; สกรูพุกยึดตง 1,020 บาท/แพ็ก — [SCG WPC](https://www.scghome.com/products/subcategory/wpc_decking_wood), [WOODSENSE](https://www.scghome.com/products/8852404114751)
- อุปกรณ์ deck อื่นใน HomePro: ตง THAISUN SBB07 3x5x220 ซม. 237-259; ตง CROBERN PRIMA ตัว I 2.6x5x220 ซม. 185-245; ตงกลวง WATSADUNIYOM 5x3x220 ซม. 237-270; ตง WPC INOVAR 4.9x240x3 ซม. 280-414; คลิป SHERA 36 ชิ้น/แพ็ก 244-324; คลิป CROBERN + สกรูสแตนเลส 304 359-420; คลิปตัวเริ่ม/ตัวจบ CROBERN 8 ชิ้น 79-129; ไม้ปิดขอบ CROBERN PRIMA 1.0x7.0x300 ซม. 235-310 — [HomePro CON0405](https://www.homepro.co.th/c/CON0405)
- Siam Woodup อบแห้งความชื้น 12%; Thaigoodwood 8-12% — [Siam Woodup](https://www.siamwoodup.com/17727565/%E0%B8%9E%E0%B8%B7%E0%B9%89%E0%B8%99%E0%B9%84%E0%B8%A1%E0%B9%89), [Thaigoodwood](https://www.thaigoodwood.com/parquet/)

### Inferences
- สูตรคำนวณเบื้องต้นสำหรับ app (ลามิเนต/engineered ปูตรง): `area_net = (L_room - 2*gap) x (W_room - 2*gap)` (gap 10 มม.) → `boxes = ceil(area_room x (1 + waste) / m2_per_box)` waste 5% ห้องสี่เหลี่ยม (Egger/HomePro) — เพิ่มสำหรับห้องรูปทรงซับซ้อน/แนวทแยง/ก้างปลา (ตัวเลขยังไม่มีแหล่งไทย)
- จำลองการวางแผ่นในห้อง: แถวแรกตัดความกว้างถ้าแถวสุดท้าย <50 มม.; เหลื่อมรอยต่อหัว ≥200 มม.; ชิ้นเหลือท้ายแถวนำไปเริ่มแถวถัดไปได้ถ้ายาวพอตามกฎเหลื่อม
- บัว/ตัวจบ: `pcs = ceil(perimeter_m - door_openings_m) / 2.4` (เส้นละ 2.40 ม.); ตัวจบระหว่างห้องตามความกว้างประตู; โฟม: `rolls = ceil(area / 65)` สำหรับม้วน 1.3x50 ม. (หรือ 32.5 ตร.ม. ม้วนเล็ก) — ยังไม่รวมการทับซ้อนรอยต่อโฟม
- Deck ไฟเบอร์ซีเมนต์/WPC: `joists = ceil(span / joist_spacing) + 1` (spacing 300/400/450 มม. ตามรุ่น); สกรู/คลิป = จำนวนแผ่น x จุดตัดตงต่อแผ่น; แผ่นยาว 3000/3050/2400/2900 มม. → รอยต่อหัวต้องตกบนตง (ตงคู่ที่รอยต่อเป็นแนวปฏิบัติทั่วไป แต่ไม่มีแหล่งไทยยืนยันในรอบนี้)

### Gaps
- % เศษสำหรับก้างปลา/เชฟรอน/แนวทแยง และกฎ offcut reuse จากผู้ผลิตไทย: ไม่พบ (SHERA calculator มีแพทเทิร์นก้างปลาแต่ไม่เปิดเผยสูตร)
- ระยะร่องระหว่างแผ่นไฟเบอร์ซีเมนต์/WPC (มม.) และจำนวนคลิปต่อ ตร.ม.: หน้าเว็บไทยไม่ระบุ (ต้องเปิด installation guide PDF ของ SHERA/SCG/CONWOOD — เว็บ conwood.co.th ค้นหา DNS ไม่เจอในรอบนี้)
- ระยะตงของ WPC (THAISUN, INOVAR, CROBERN, WATSADUNIYOM): ไม่ระบุบนหน้าขาย
- เกณฑ์ AC ตาม EN 13329 (รอบ Taber IP ต่อ AC1-AC5) และ use class 21-34: ไม่ได้เปิดแหล่งต้นฉบับรอบนี้ ค่าที่อ้างกันทั่วไป (AC1 ≥900, AC2 ≥1,500, AC3 ≥2,000, AC4 ≥4,000, AC5 ≥6,000 IP) มาจากความรู้เดิม ยังไม่ยืนยัน — ห้ามใช้จนกว่าจะตรวจกับมาตรฐาน; EN 13489 (engineered) ก็ยังไม่ได้ตรวจ
- ความชื้นสัมพัทธ์ไทยมักเกิน 70% (เกณฑ์ Egger 40-70%) — ไม่มีแหล่งไทยบอกวิธีปรับ

## 6. เครื่องคำนวณที่ผู้ขาย/แบรนด์ไทยมีให้

### Takeaway
SHERA มี calculator สาธารณะ (กว้าง x ยาว ห้อง + ซีรีส์ + ขนาด + 4 แพทเทิร์น → วัสดุ + อุปกรณ์เสริม) แต่ไม่เปิดสูตร; SCG Home มี calculator บนหน้าสินค้า; Leowood/Pergo ใช้วิธีวัดหน้างานฟรีแล้ว quote ผ่าน LINE; ไม่มีใครเปิดเผยสูตรหรือ % เศษใน calculator

### Cited Findings
- SHERA calculator: input = ความกว้าง/ความยาว (ม.), สินค้า "ไม้พื้น เฌอร่า", ซีรีส์, ขนาด; แพทเทิร์น = รอยต่อหัวชนกัน, รอยต่อหัวชนแบบอิฐ, แนวเฉียง, ก้างปลา; output = แท็บ "วัสดุ" และ "อุปกรณ์เสริม"; ไม่ระบุสูตรหรือ % เศษ; ฟิลด์ "เว้นร่องกี่เซนติเมตร" อยู่ในฟอร์มแพทเทิร์นกำหนดเอง (ระแนง/รั้ว) — [SHERA calculator](https://www.shera.com/calculator)
- หน้าสินค้า SCG T-Clip Shield มี calculator แต่ไม่แสดงตัวเลขความครอบคลุม — [SCG T-Clip](https://www.scghome.com/products/8852404092271)
- Leowood: บริการสำรวจ/วัดพื้นที่ฟรี และติดต่อผ่าน LINE @leowood — [Leowood 12mm](https://www.leowood.com/en/shop/laminate-flooring-12-mm-thickness-1-92-sq-m-box-94)
- HomePro มีบริการ "ค่าวัดพื้นที่" (เช่น ของบริษัทฮอฟเฟ็น เอเชีย) เป็นสินค้าบริการแยก — [HomePro 7000194](https://www.homepro.co.th/p/7000194) (จาก search result)
- กฎสั่งของ Egger: พื้นที่ (ตร.ม.) + 5% — [Egger FAQ](https://www.egger.com/en/products/flooring/service-and-information/faqs?country=AM)

### Inferences
- calculator ของ app ควรทำให้ดีกว่าตลาดโดยแสดงสูตร: จำนวนกล่อง/ชิ้น, % เศษตามแพทเทิร์น, บัว/ตัวจบ/โฟม (ม้วน), ตง/คลิป/สกรู (deck), และแยกราคาวัสดุกับราคารวมติดตั้ง

### Gaps
- ไม่ได้ทดลองกด calculator จริง (ต้องใช้เบราว์เซอร์) จึงไม่รู้ output ตัวเลขจริงของ SHERA/SCG
- ไม่พบ calculator ของ HomePro, Thai Watsadu, Boonthavorn, CONWOOD ในรอบนี้

## 7. คุณลักษณะภาพสำหรับเรนเดอร์ 3D ให้สมจริง

### Takeaway
ข้อมูลภาพที่ผู้ขายไทยให้มีน้อย: ชื่อสี/ชนิดไม้, ขอบวี/ลบมุม, ลายผิว (ลายเสี้ยน, ลายชัยพฤกษ์), จำนวนชั้นเคลือบ UV และ "แผ่นเดียวมีหลายแถบ" ของไฟเบอร์ซีเมนต์ (Double 4", 3IN1, 2IN1) ซึ่งสำคัญมากต่อการวาด ไม่พบตัวเลขจำนวนลายพิมพ์ต่างกัน (distinct prints), EIR, หรือระดับเงา (gloss) ในแหล่งไทย

### Cited Findings
- Leowood ลามิเนต มี 12 สีต่อความหนา ตั้งชื่อตามชนิดไม้ (Oak, Teak, Makha, Walnut, Beech) — [Leowood 8mm](https://www.leowood.com/en/shop/laminate-flooring-8-mm-thickness-2-87-sq-m-box-93); "realistic wood texture" (ไม่มีรายละเอียด) — [Leowood laminate](https://www.leowood.com/en/laminate-flooring)
- iWood+ 8 สี วีเนียร์โอ๊คขาวเกรด A เคลือบ UV acrylic 8 ชั้น — [iWood+ 12](https://www.leowood.com/en/shop/engineered-oak-flooring-12-mm-thickness-2-17-sq-m-box-194); BUMRUNGTHAI วีเนียร์ไม้แท้ UV acrylic 8-11 ชั้น — [HomePro 1175307](https://www.homepro.co.th/p/1175307); มะค่า engineered ทำสีจากโรงงาน + UV lacquer — [Modawoods](https://www.modawoods.com/product/175172-165431/makha-engineered)
- ไม้มะค่าจริงขายดิบ เหมาะกับเคลือบใสหรือย้อมสีเข้ม (ราคาไม่รวมทำสี) — [C&N Makha](https://candndesign1992.com/makha-flooring/); ไม้แคมปัส VK ลบมุม สีธรรมชาติ — [HomePro 1176104](https://www.homepro.co.th/p/1176104)
- ไฟเบอร์ซีเมนต์: SHERA "ดับเบิ้ล 4 นิ้ว" หน้ากว้าง 8 นิ้ว (แผ่น 20 ซม.) — [HomePro 1151402](https://www.homepro.co.th/p/1151402); CONWOOD 3IN1 "เหมือนไม้ 3 แผ่นในแผ่นเดียว" หน้า 4 นิ้ว บนแผ่น 30 ซม. — [HomePro 1205578](https://www.homepro.co.th/p/1205578); CONWOOD 2IN1 6 นิ้ว และ 3IN1 T-LOCK หน้า 12 นิ้ว — [HomePro CON0405](https://www.homepro.co.th/c/CON0405), [HomePro 1222715](https://www.homepro.co.th/p/1222715)
- ลายผิว SHERA: ลายเสี้ยนตรง, ลายชัยพฤกษ์, ขอบวี; ColorTrue สีในเนื้อ + เคลือบ Protex 6 ด้าน + "six-layer color armor" หน้าแผ่น; มีรุ่นกันลื่น; Maestro สีในเนื้อ กันลื่น — [SHERA floor plank](https://www.shera.com/products/floor/floor-plank), [HomePro 1164977](https://www.homepro.co.th/p/1164977)
- SCG T-Clip Shield: สีจากโรงงาน Color Loc Shield 5 ชั้น + เคลือบกันลื่น 2 ชั้น ผิวลายไม้ — [SCG T-Clip](https://www.scghome.com/products/8852404092271); SCG เซฟเวอร์ "สีซีเมนต์" — [SCG fiber cement](https://www.scghome.com/products/subcategory/fiber_cement_flooring)
- WOODSENSE WPC มี 2 หน้าใช้งาน (ลายไม้ / ร่อง) กันลื่น R12 6 สี — [WOODSENSE](https://www.scghome.com/products/8852404114751); THAISUN GW008-"3D" (ชื่อบ่งว่ามีลาย 3D) — [HomePro CON0405](https://www.homepro.co.th/c/CON0405); INOVAR ULTRA DECK ผิวเรียบแบบไม้ — [HomePro 1158954](https://www.homepro.co.th/p/1158954)
- VERDI ไม้ไผ่ สีจะซีดเป็นน้ำตาล/เทาเมื่อใช้งาน — [VERDI](https://www.scghome.com/products/8852404116250)
- ลามิเนตเกรดสูงใช้ V-Fuge (ร่องวีด้านยาว) เลียนแบบปาร์เก้ และ Strukturprägung (ลายนูน) เลียนเสี้ยนไม้ — [de.wikipedia Laminat](https://de.wikipedia.org/wiki/Laminat)

### Inferences
- โมเดล 3D ต้องมีพารามิเตอร์: `visual_strips_per_board` (1/2/3), ร่องวีลึก/กว้าง, ลายผิว (straight grain vs cathedral/ลายชัยพฤกษ์ vs grooved), ความเงา (ไม่มีตัวเลข → ใช้ค่า roughness ตามประเภท: UV lacquer เงากว่า, ไฟเบอร์ซีเมนต์/กันลื่นด้าน), และสุ่มหมุน/สลับ texture ต่อแผ่นเพื่อไม่ให้ลายซ้ำ
- ไม้จริง/ไผ่ภายนอกควรมีโหมด "สีเปลี่ยนตามอายุ" (VERDI เทา/น้ำตาล)

### Gaps
- จำนวนลายพิมพ์ต่างกันต่อสี (print repeat) ของลามิเนต/engineered ไทย, EIR, gloss level, bevel ของ INOVAR/CROBERN/Leowood: ไม่มีข้อมูล
- ไม่มีแบรนด์ไทยใดแจก texture map หรือไฟล์ 3D ในแหล่งที่ตรวจ

## 8. ความครบ/โครงสร้างของข้อมูลแต่ละแบรนด์ (สำหรับ onboarding)

### Takeaway
Leowood มีข้อมูลเป็นระบบที่สุด (หน้าสินค้าแยกความหนา + ขนาด + แผ่น/กล่อง + ตร.ม./กล่อง + AC + ราคาวัสดุ/ราคาติดตั้ง + catalog PDF 2026) แต่ราคาบนหน้าขัดกันเองและไม่มี texture/BIM; SCG Home และ HomePro มี SKU + ราคา แต่สเปกฟิลด์ไม่สม่ำเสมอ; SHERA มีหน้าซีรีส์ + calculator + installation guide แต่หน้าเว็บไม่ลงความยาว/ร่อง/น้ำหนัก; แบรนด์ยุโรปในไทยแทบไม่มีข้อมูลออนไลน์

### Cited Findings
- Leowood: หน้า shop มีตัวกรอง SPC (Prestige, Ultima), Laminate 8/12 มม., Engineer (iWood, iWood+), Solid, Accessories (PVC, Foam, Adhesive & Acrylic Sealant), Service — [Leowood shop](https://www.leowood.com/en/shop); Flooring Catalog 2026 PDF 9 หน้า ~12 MB อัปเดต ก.ค. 2026 (Google Drive + fliphtml5) ไม่มีไฟล์ texture/3D/BIM แยก — [Leowood download](https://www.leowood.com/en/download-catalog); หน้า landing มี widget placeholder ("Dynamic Snippet…") ไม่มีข้อมูล — [Leowood engineered](https://www.leowood.com/en/engineered-oak-flooring); หน้าสินค้าแสดง "Not Available For Sale" และราคาสองชุดไม่ตรงกัน — [Leowood 12mm](https://www.leowood.com/en/shop/laminate-flooring-12-mm-thickness-1-92-sq-m-box-94)
- HomePro: มีตารางสเปกแต่ label มิติเป็น H x W x D และบางฟิลด์ผิด (CONWOOD 116.8 กก./ชิ้น, ขนาดกล่อง INOVAR 1.2 ซม.), ราคาเป็นช่วงตามพื้นที่จัดส่ง — [HomePro 1205578](https://www.homepro.co.th/p/1205578), [HomePro 1276159](https://www.homepro.co.th/p/1276159); หน้าค้นหาของ HomePro ตอบ 403 กับ fetch อัตโนมัติ (หน้าหมวด/สินค้าเปิดได้) — สังเกตจาก fetch รอบนี้
- SCG Home: SKU เป็นบาร์โค้ด 13 หลัก, ขนาดอยู่ในชื่อสินค้า, หน้าสินค้ามีระยะตง / ชิ้นต่อ ตร.ม. บางรุ่น, ราคาแปรตามพื้นที่จัดส่ง — [SCG fiber cement](https://www.scghome.com/products/subcategory/fiber_cement_flooring), [VERDI](https://www.scghome.com/products/8852404116250)
- SHERA: หน้า floor-plank ไม่ลงความยาว ร่อง จำนวนสกรู น้ำหนัก; มีส่วน installation guides, digital catalogs, calculator, plans & models (ไม่ชัดว่ามี BIM/CAD/texture); เอกสารรับประกัน "30 year Shera Plank and Wall" — [SHERA home](https://www.shera.com/th), [SHERA floor plank](https://www.shera.com/products/floor/floor-plank), [SHERA installation guides](https://www.shera.com/download/installation-guides)
- VK Floor / Leowood LINE OA: showcase มีแค่ชื่อ + ราคา ไม่มีหน่วย/ขนาด — [VK Floor LINE](https://page.line.me/vkfloor), [Leowood LINE](https://page.line.me/oin3032f); Pergo Thailand ไม่มีสเปก/ราคาออนไลน์ — [Pergo Thailand](https://www.yellowpages.co.th/lp/pergothailand/catalog/item/รับทำพื้นลามิเนต-EcjScXV)
- หน้า global ของ Kronotex (webflow product-overview) ตอบ 404 และหน้า Egger laminate ตอบ 410 ในรอบนี้ — สังเกตจาก fetch รอบนี้

### Inferences
- ลำดับ onboarding แนะนำ: Leowood (ขอ price list + texture จากแบรนด์ตรง), SCG (fiber cement + WPC + VERDI), SHERA (ขอ install guide PDF + ตารางขนาดเต็ม), HomePro/SCG Home เป็นแหล่งราคา retail
- ทุกแบรนด์ต้องขอ texture/ภาพสแกนลายจริงจากผู้ผลิตเอง เพราะไม่มีใครแจกสาธารณะ

### Gaps
- ยังไม่ได้เปิด catalog PDF ของ Leowood / SHERA / SCG เพื่อตรวจว่ามีตารางสเปกครบหรือไม่
- CONWOOD: เว็บไซต์ทางการเข้าไม่ได้ (DNS ไม่พบ www.conwood.co.th และ conwood.co.th ในรอบนี้)
- ไม่ได้ตรวจ Thai Watsadu, Boonthavorn, Global House, Dohome, Shopee/Lazada official stores (โควตา search หมด)
