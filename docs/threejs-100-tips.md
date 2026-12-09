# ความรู้ three.js สำหรับภาพ 3D ของเรา

ที่มา: [100 Three.js Tips That Actually Improve Performance (2026)](https://www.utsubo.com/blog/threejs-best-practices-100-tips) — Utsubo, อัปเดต 2026-09, เขียนตาม r186 · อ่านและเทียบกับโค้ดเรา 2026-12-09 (เรา: three r187, `WebGLRenderer`)
เลขในวงเล็บ (tip N) = เลขข้อในบทความ · งานวิจัยเรื่องความสมจริงที่ทำไว้ก่อน (วัสดุ แสง หน่วยความจำ iOS ทางเลือกเงาสะท้อน): `research_notes/วัสดุปูพื้นผนังไทย ระบบรายแบรนด์/3d_realism_tech.md` — ไฟล์นี้ไม่ซ้ำของในนั้น

## สรุปก่อน

- บทความเกือบทั้งหมดเป็นเรื่อง **ความเร็ว** ไม่ใช่ความสวย · แต่ความเร็วคืองบที่เอาไปซื้อความสมจริง: ทุก ms ที่ประหยัดได้บนมือถือ = ใส่ AO / เงาสะท้อน / แสงสะท้อนเพิ่มได้
- ข้อหลักที่บทความเน้น เราทำไปแล้วเกือบครบ (หมวด 1) · บางข้อเราจงใจไม่ทำตาม มีเหตุผล (หมวด 2)
- ของที่ได้ภาพดีขึ้นจริงและยังไม่ทำ: **KTX2** (ภาพวัสดุ 2048 ในหน่วยความจำเท่าเดิม) · **reversed depth** (ชั้นบางที่ซ้อนกันไม่กะพริบ) — หมวด 3
- ประตูใหญ่ขั้นต่อไปของความสมจริงคือ **WebGPURenderer + TSL**: r187 ที่เราลงไว้มี SSGI (แสงสะท้อนระหว่างผิว) · SSR แบบรู้ roughness · contact shadows · TRAA ซึ่งฝั่ง WebGL ไม่มี · ต้นทุน = เขียน reflection / AO / grid ใหม่ — หมวด 4

## 1. ที่เราทำแล้ว (ตรงกับบทความ)

| เรื่อง | ของเรา |
|---|---|
| เงาไม่วาดใหม่ทุกเฟรม (tip 61) | `shadowMap.autoUpdate = false` + `casterMoved()` วาดใหม่เฉพาะตอนของที่ทอดเงาขยับ (`scene.ts`) |
| shadow camera พอดีฉาก ไม่ใช้ค่าตั้งต้น (tip 60) | กว้าง ±1.5 เท่าของแปลน ตั้งใหม่ทุกครั้งที่แปลนเปลี่ยน |
| แสงรอบตัวจาก environment map (tip 59) | PMREM จาก `RoomEnvironment` ความแรง 0.62 |
| รวม geometry ลด draw call (tip 34) | แผ่นทั้งผืนรวมเป็น mesh เดียวต่อวัสดุ (`mergeGeometries`) |
| ใช้วัสดุ/ภาพร่วมกัน (tip 33, 40) | `textures` cache ตาม url · `plasterMats` ต่อสี |
| anisotropy แทนการเพิ่มความละเอียดภาพ (tip 27) | ภาพพื้นทุกภาพตั้ง max anisotropy |
| วาดเฉพาะตอนมีอะไรเปลี่ยน (tip 64) | loop ใช้ธง `dirty` |
| near/far แน่น ลดอาการ z-fight (tip 48) | ตั้ง near/far ตามแปลนทุกครั้ง |
| แยก chunk โหลดทีหลัง (tip 84) | AO โหลดแยก chunk ตอนกล้องนิ่งครั้งแรก |
| งานหนักไปไว้ใน worker (tip 87) | ลายวาดด้วยโค้ดใน `face.worker.ts` · การ์ดร้านใน `swatch.worker.ts` |
| เงาปลอมราคาถูก (tip 62) | `aoGroup` เงานุ่มตามมุมผนัง/เสา |
| เลือกเฉพาะที่ทอด/รับเงา (tip 58) | แผ่นกระเบื้องรับอย่างเดียว · ผนัง เสา ตู้ ทอดเงา |
| dispose ของบน GPU (tip 37, 41) | geometry / material / texture / render target มี dispose ครบ |

## 2. ที่จงใจไม่ทำตามบทความ (อย่าแก้กลับ)

- **pixel ratio ไม่เกิน 2 (tip 80)** → เราใช้ถึง 3 เพราะ iPhone 3x ที่ 2x ลายกับป้ายเบลอ (ไท้ 2026-12-08) · ส่วนหนักทำตามครึ่งหลังของข้อเดียวกันอยู่แล้ว: เงาสะท้อนคิดครึ่งความละเอียด AO คิดที่ 2x (`WORK_PR`)
- **shadow map มือถือ 512–1024 (tip 57)** → เราใช้ 2048 เพราะวาดใหม่เฉพาะตอนของขยับ ค่าใช้จ่ายเหลือแค่หน่วยความจำ ไม่ใช่ทุกเฟรม
- **ปิด antialias แล้วใส่ SMAA ท้าย chain (tip 74, 78)** → เราไม่มี post chain เต็ม ใช้ MSAA ของ canvas (`antialias: true`) · ถ้าวันไหนเพิ่ม chain (bloom, color grade) ต้องคิดใหม่: MSAA หายเมื่อวาดลง render target ต้องตั้ง `samples` หรือใส่ SMAA ท้าย และย้าย tone mapping ไปท้าย chain (tip 76)
- **Cascaded shadows / `SunLight` ใหม่ใน r186 (tip 56)** → ไม่ใช้ · three เขียนไว้เองใน `SunLight.js` ว่าไม่เหมาะกับห้องเดียว/โมเดลวางโชว์ เพราะของเกือบทั้งหมดตกอยู่ชั้นที่หยาบสุด · แปลนใหญ่ 100 ม. เงาเราหยาบลง (~15 ซม. ต่อ texel) รับได้เพราะเงา VSM เบลออยู่แล้ว
- **bake lightmap/AO (tip 55)** → ทำไม่ได้ แปลนเปลี่ยนตลอด

## 3. ที่ควรลอง (เรียงตามผลต่อภาพ)

### 3.1 KTX2 แทน jpg — ภาพวัสดุคมขึ้นในหน่วยความจำเท่าเดิม (tip 22, 25, 28)
- ตอนนี้: jpg 1024² ชุดละ 3 ภาพ (color / normal / roughness) · jpg บีบแค่ตอนโหลด บน GPU คลายเต็ม: ภาพละ ~5.6 MB (รวม mipmap) ชุดละ ~17 MB · cache เก็บทุกชุดที่เคยลองไว้จนปิดหน้า (`userData.keep`) → ลองครบ ~21 ชุด ≈ 350 MB บนมือถือ · iOS ฆ่าหน้าเว็บที่ใช้ texture เยอะโดยไม่เตือน (WebKit bug 300782 ใน research_notes) → เรื่องนี้เป็นความเสี่ยงอยู่แล้วแม้ไม่ขยายภาพ
- KTX2 (Basis Universal) อยู่บน GPU แบบบีบ ใช้หน่วยความจำน้อยลง 4–8 เท่า → ขยับเป็น 2048² ได้ ลายใกล้ ๆ คมขึ้นโดยไม่เพิ่มภาระ · ทางเลือกที่ถูกกว่าถ้ายังไม่ทำ KTX2: จำกัด cache เหลือลายปัจจุบัน + ลายก่อนหน้า (research_notes เสนอไว้) แต่จะเสียการสลับกลับทันที
- สูตร: UASTC สำหรับ normal + roughness (ต้องแม่น) · ETC1S สำหรับ color (เล็กกว่าแต่มี artifact) · ต้องลง KTX-Software ให้ `scripts/prepare-textures.py` เรียก · ฝั่งเว็บใช้ `KTX2Loader` + ไฟล์ transcoder ใน `public/` + `detectSupport(renderer)` (ลืมบรรทัดนี้ = พังบ่อยสุด)
- ⚠️ กับดักของเรา: วัดแสงตามสินค้า (`meter` → `brightness()`) อ่านพิกเซลภาพ color ผ่าน canvas · ภาพ KTX2 วาดลง canvas ไม่ได้ → ต้องคำนวณค่าสว่างเฉลี่ยไว้ตอนเตรียมภาพ (เก็บใน catalog) หรือมีภาพเล็กแยก
- ⚠️ ETC1S อาจทำลายหินอ่อนเส้นเล็กเป็นก้อน → เทียบด้วยตาก่อนใช้ (glTF Compressor ของ Khronos / gltf-compressor ของ Shopify เทียบข้างกันได้)

### 3.2 Reversed depth buffer — ชั้นบางที่ซ้อนกันไม่กะพริบ (tip 48)
- เรามีชั้นบางซ้อนหลายจุด: ยาแนวต่ำกว่าผิวแผ่น 1.2 มม. · เส้นประตู/ตัวเลขที่ 2 มม. · แผ่นเทาห้องยังไม่เลือก (polygonOffset) · มองไกลหรือแปลนใหญ่ ความละเอียด depth ไม่พอแยก
- r187: `new THREE.WebGLRenderer({ reversedDepthBuffer: true })` ใช้ได้เฉพาะเครื่องที่มี `EXT_clip_control` · ไม่มีจะเตือนแล้วกลับไปใช้ depth ปกติเอง (`WebGLCapabilities.js`) ไม่พัง
- ยังไม่รู้: Safari บน iPhone มี `EXT_clip_control` ไหม → เช็กบนเครื่องจริงก่อน ถ้าไม่มี ได้ผลแค่ Chrome/Android
- ต้องเช็กหลังเปิด: `polygonOffset` ที่ตั้งไว้ยังดันถูกทางไหม · ผิวที่สูงเท่ากันเป๊ะ (เคส 2 มม. ชน 2 มม.) depth แบบไหนก็แก้ไม่ได้ ต้องแยกความสูงเหมือนเดิม
- อย่าใช้ `logarithmicDepthBuffer` แทน: เขียน depth จาก fragment shader ปิด early-z เปลือง fill rate

### 3.3 compile shader ล่วงหน้า — กันกระตุกครั้งแรก (tip 5)
- shader ใหม่เกิดตอนแสดงครั้งแรก: พื้นเงา (`reflection.ts` แก้ shader ด้วย `onBeforeCompile`) · ลายวาดด้วยโค้ด vs ภาพจริง · AO
- `renderer.compileAsync(scene, camera)` (WebGL ใช้ parallel compile ถ้าเครื่องรองรับ) → เรียกตอนร้านเปิด หรือหลังฉากแรกขึ้น

### 3.4 วัดก่อนเพิ่มของสวย (tip 91, 94, 97)
- `renderer.info.render.calls` / `.triangles` / `info.memory.textures` — ทำแผงเล็กเฉพาะ dev · `info.memory` นับจำนวน ไม่ใช่ไบต์ ต้องประมาณไบต์เอง
- `stats-gl` (`trackGPU: true`) วัด GPU ms ต่อเฟรมได้ตรง ๆ (เราเคยวัดเงาสะท้อน +0.9 ms ด้วยมือ) · ใช้ได้ทั้ง WebGL และ WebGPU
- ตัวเลขควรนิ่ง ไม่ไต่ · texture ไต่ตามลายที่ลอง = ตั้งใจ (cache) แต่ต้องรู้เพดาน (ดู 3.1)

### 3.5 GPU context หาย (tip 98) — ไม่ใช่ความสวย แต่จอดำบนมือถือ
- สลับแอปนานหรือหน่วยความจำตึง WebGL context หายได้ · เรายังไม่ได้รับ `webglcontextlost` / `webglcontextrestored`
- ทดสอบ: `renderer.getContext().getExtension('WEBGL_lose_context')` → `loseContext()` แล้ว `restoreContext()` ดูว่าภาพกลับมาครบไหม (ลายที่วาดใน worker เป็น DataTexture, เงาสะท้อน, AO)
- บน iOS บางเคสไม่มี event ให้รับ หน้าเว็บโดนฆ่าแล้วโหลดใหม่เลย (research_notes) → กันด้วยการคุมหน่วยความจำ (3.1) มากกว่ารอ event

### 3.6 ห้องใหญ่สร้างช้า (tip 31) — ถ้าเจอ
- แผ่นเต็มทุกแผ่นรูปเดียวกัน แต่ตอนนี้ extrude + bevel ทีละแผ่นแล้วรวม · แปลน 100 ม. = หลายหมื่นแผ่น
- `InstancedMesh` ลดหน่วยความจำ vertex และเวลาสร้าง (draw call เท่าเดิม เพราะรวมอยู่แล้ว) · ติดที่ UV ต่างกันทุกแผ่น (`surfaceUV`) ต้องส่ง offset ต่อแผ่นเป็น instanced attribute + แก้ shader
- ทำเมื่อวัดแล้วช้าจริงเท่านั้น · แก้การวางแผ่นต้องผ่าน `roomFuzz` / `planFuzz`

## 4. ทางใหญ่: WebGPURenderer + TSL (ยังไม่ตัดสินใจ)

r187 ที่ลงไว้มี node ใน `three/addons/tsl/display/` ที่ทำภาพสมจริงขึ้นแบบที่ฝั่ง WebGL ไม่มี:

| node | ได้อะไรกับภาพเรา |
|---|---|
| `SSGINode` | แสงสะท้อนจากผิวหนึ่งไปอีกผิว: พื้นไม้อุ่นสะท้อนสีขึ้นผนัง มุมห้องไม่แบน ห้องดูมีอากาศ — ตัวที่ใกล้ภาพเรนเดอร์ที่สุด |
| `SSRNode` | เงาสะท้อนจากจอ มีโหมด stochastic GGX เบลอตาม roughness จริง (`reflectNonMetals` สำหรับหินอ่อน/ไม้เงา) · ทางเลือกแทน `reflection.ts` ที่สะท้อนแบบกระจกเรียบ · environment ของมันต้องเป็น equirect HDR ไม่ใช่ PMREM แบบที่เราใช้ · research_notes: มีคนในฟอรัมว่ายังเป็นของเล่น (ความเห็น รุ่นก่อน stochastic) ต้องลองเอง |
| `SSSNode` | contact shadows: เงาคมใกล้จุดสัมผัส ขาเสา/ตู้กับพื้น · ใช้เสริม shadow map ไม่ใช่แทน · ขอบแข็ง ต้องเบลอก่อนผสม |
| `GTAONode` | AO แบบเดิมแต่เป็น node (แทน `GTAOPass`) |
| `TRAANode` / `TAAUNode` | AA สะสมหลายเฟรม เส้นลายละเอียดและร่องยาแนวไม่ระยิบตอนหมุน · ต้องปิด MSAA · TAAU วาดความละเอียดต่ำแล้วขยาย (ช่วยงบที่ 3x) |
| `DenoiseNode`, `Lut3DNode`, `BloomNode` | ลด noise ของ SSGI/SSR · color grade · แสงฟุ้ง (ระวัง: หลอดเพดานบนพื้นเงาเป็นจุดขาวอยู่แล้ว) |

- เข้ากับสิ่งที่เราทำอยู่: ตอนนี้ AO ขึ้นหลังกล้องนิ่ง 0.2 วิ · แนวเดียวกันขยายได้ = ตอนนิ่งค่อยสะสม SSGI/TRAA หลายเฟรมให้ภาพสวยขึ้นเรื่อย ๆ ตอนหมุนใช้แบบเบา (ความคิดเรา ยังไม่ได้ลอง)
- ต้นทุน: WebGPURenderer ไม่รับ `onBeforeCompile` / `ShaderMaterial` → ต้องเขียนใหม่เป็น TSL: `reflection.ts`, `ambientOcclusion.ts` (GTAOPass + ShaderMaterial), grid ใน `workshop.ts` · `MeshStandardMaterial` ใช้ต่อได้ (แปลงเป็น node เอง) · import จาก `three/webgpu`
- ได้ fallback WebGL 2 อัตโนมัติ แต่ effect หนักบน fallback อาจช้า · บทความเตือนเองว่า WebGPU ไม่ได้เร็วกว่าทุกฉาก มีคนเจอช้ากว่า → วัดก่อน
- ทางที่เสี่ยงน้อย: ทำหน้าทดลองแยก (ฉากเดียวกัน WebGPU + SSGI + TRAA) วัด GPU ms บน iPhone จริงเทียบกับตอนนี้ แล้วให้ไท้ดูภาพเทียบ ก่อนตัดสินใจย้ายทั้งแอป
- ถ้าย้าย: เริ่ม loop ด้วย `setAnimationLoop` (รอ `init()` ให้เอง) · ถ้าวาดก่อน loop (เช่นภาพดีเทลใบเสนอราคา `scene.shots`) ต้อง `await renderer.init()` ก่อน · `renderAsync` เลิกใช้ตั้งแต่ r181 · ดีบักด้วย `Inspector` ที่มากับ three (r181+)

## 5. ข้อที่เปลี่ยนใน three รุ่นใหม่ (กันพลาดตอนอัปเดต)

- `PCFSoftShadowMap` ถูกเอาออก r186 (กลายเป็น `PCFShadowMap` ที่นุ่มอยู่แล้ว) → เราใช้ VSM ไม่โดน · ถ้าเปลี่ยนไป PCF ต้องตั้ง bias ใหม่
- `Clock` เลิกใช้ r183 → ใช้ `Timer` (เราใช้ `performance.now()` ไม่โดน)
- `PostProcessing` เปลี่ยนชื่อเป็น `RenderPipeline` r183 (เฉพาะฝั่ง WebGPU)

## 6. ข้ามได้ (ไม่เกี่ยวกับงานเรา)

particles / compute / physics / terrain (tip 4, 13, 17–20) · glTF + Draco/Meshopt/quantize (21, 23, 24, 29 — ทุกอย่างของเราสร้างด้วยโค้ด ไม่มีไฟล์โมเดล) · React Three Fiber (63–72, 90 — เราใช้ three ตรง ๆ) · LOD, occlusion query, streaming, three-mesh-bvh (12, 26, 88, 95 — ฉากเราเล็กและเลือกห้องจากรูปแปลน) · mediump / varyings / branch (43–47 — ไม่ได้เขียน shader เอง ยกเว้นถ้าย้ายไป TSL)
