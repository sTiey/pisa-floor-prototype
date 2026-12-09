# realism-effects (0beqz) เทียบกับภาพ 3D ของเรา

ที่มา: https://github.com/0beqz/realism-effects · อ่านผ่าน `gh api` (โค้ด branch `main`, issue/PR ทั้งหมด, branch, fork) + `npm view realism-effects` · อ่าน 2026-12-09 · เรา: three r187 `WebGLRenderer` ไม่มี composer
ไม่ได้ clone / ติดตั้ง / รันโค้ดของเขา · ไม่ได้เปิด demo · ✓ = อ่านเจอในโค้ด/ข้อมูลจริง · (คาด) = อนุมานเอง ยังไม่ได้ลอง
รอบก่อน: `docs/threejs-100-tips.md` (หมวด 4 = node TSL ของ r187) — ไฟล์นี้ไม่ซ้ำ

## สรุปก่อน

- **ไม่เอาตัว library มาใช้** — เอาไอเดียมาอย่างเดียว เหตุผลหลัก:
  - เลิกดูแลแล้ว ✓: commit ล่าสุด 2024-02-03 · npm `1.1.2` ออก 2023-05-12 (โค้ดใน `main` ใหม่กว่าที่อยู่บน npm แต่ไม่เคยปล่อย) · ไม่มี release/tag · open issue 32 · ผู้เขียนตอบเมษา 2024 ว่า "ไม่ค่อยมีเวลา" · fork ที่ push ล่าสุดก็ไม่มีโค้ดใหม่
  - ใช้กับ r187 ตรง ๆ ไม่ได้ ✓: เรียก `WebGLMultipleRenderTargets` (ไม่มีแล้วใน r187 — เช็ก build แล้ว) และ `copyFramebufferToTexture(position, texture)` สลับลำดับกับ r187 (`texture, position`) · PR #52 แก้ให้ r178 ค้างไม่ merge · issue ปี 2025 ยัง "shader compile ไม่ผ่าน / จอดำ"
  - มือถือไม่เคยแน่น ✓: issue #22 "iOS Safari ไม่ทำงาน" (2023) · Android แก้ด้วย `highp` แต่ไม่เคยปล่อย npm
  - หนักเกินงบมือถือเรา (คาด): ต่อเฟรมวาดฉากเพิ่ม 3 รอบ + target float เต็มจอ ~10 ใบ (หมวด 3)
- three r187 ที่ลงไว้มีของรุ่นใหม่กว่าที่คิดแบบเดียวกันอยู่แล้ว (`SSGINode` `SSRNode` `TemporalReprojectNode` `RecurrentDenoiseNode` `TRAANode`) และอัปเดตตาม three ทุกเดือน → ถ้าจะไปทาง SSGI/SSR ให้ไปทาง TSL ตามรอบ 1 หมวด 4 ไม่ใช่ทางนี้
- ไอเดียที่เอามาใช้กับ WebGL ของเราได้เลย (หมวด 5): **สะสมเฟรมตอนกล้องนิ่ง** (ขยับกล้องไม่ถึง 1 px แล้วเฉลี่ย = ภาพนิ่งคมแบบ supersample) โดยเฉพาะภาพใบเสนอราคา · **AO สะสมหลายเฟรมแทนเบลอกว้าง**

## 1. มีอะไรบ้าง ทำงานยังไง ✓

ทุกตัวเป็น `Effect`/`Pass` ของ `postprocessing` (pmndrs) ต้องมี `EffectComposer` · ตัวกลางคือ `VelocityDepthNormalPass` (วาดฉากอีกรอบเก็บ velocity + depth + normal) ที่ทุกตัวแชร์กัน

| effect | ทำยังไง | หมายเหตุ |
|---|---|---|
| `SSGIEffect` | วาด G-buffer (วาดฉากอีกรอบด้วยวัสดุที่ clone จาก `MeshPhysicalMaterial`) → ต่อพิกเซลยิง 1 ray specular (GGX) ทุกเฟรม + 1 ray diffuse ตามโอกาส · ray march เส้นตรง `steps` 20 + binary search `refineSteps` 5 · สีที่ ray ชน = ภาพผลลัพธ์เฟรมก่อน reproject มา (เลยได้แสงเด้งหลายทอดสะสมตามเวลา) · ray พลาด → env map (importance sampling + MIS) | ต้อง tune `distance`/`thickness` ตามสเกลฉาก (README บอกเองว่าค่าตั้งต้นมักไม่เห็นผล) |
| `SSREffect` | คือ SSGI โหมด specular อย่างเดียว | ผู้เขียนยืนยันใน #41 |
| denoiser | temporal reproject (blend 1/(n+1), neighborhood clamp 5×5, ทำใน log space) + Poisson 8 จุดหมุนด้วย blue noise ต่อพิกเซล ตัดขอบด้วย depth/normal/roughness/luma · พิกเซลที่ประวัติน้อย (เพิ่งโผล่) เบลอแรงกว่า | specular reproject ด้วย "ระยะ ray" (จุดที่สะท้อน) ไม่ใช่ผิว → เงาสะท้อนเลื่อนถูกที่ตอนหมุน |
| `TRAAEffect` | jitter กล้องตามลำดับ R2 ผ่าน `camera.setViewOffset` + reproject ด้วย velocity + clamp · `fullAccumulate` = กล้องนิ่งแล้วเฉลี่ยไม่จำกัด | |
| `TAAPass` | แบบง่าย: jitter **เฉพาะตอนกล้องนิ่ง** แล้ว `mix(สะสม, เฟรมนี้, 1/(n+1))` · ขยับ = ล้างทิ้ง | ตัวที่เหมาะกับเราที่สุด (หมวด 5.1) |
| `HBAOEffect` | สุ่ม hemisphere (cosine) ใน world space + Poisson denoise | มี issue จุดดำ/NaN (#15, #36) ค้าง · SSAO ถูกถอดออก ผู้เขียนให้ไปใช้ N8AO แทน (#22) · `GTAOEffect` ใน main เขียนไม่เสร็จ (ส่ง argument ผิด ไม่ได้ export) |
| `MotionBlurEffect` | เบลอตาม velocity 16 sample + blue noise | |
| `SharpnessEffect` | unsharp 3×3 (demo ใช้ 0.75 หลัง TRAA) | |
| อื่น ๆ | `GradualBackgroundEffect` (ฉากจางเข้าสีพื้นหลังตามระยะ) · `LensDistortionEffect` · `SparkleEffect` (ระยิบบนผิวที่หันหากล้อง) | |

demo ของเขา (`example/main.js` ✓): ปิด MSAA · composer HalfFloat · ACES + exposure 1.5 · LUT · **vignette darkness 0.8** · bloom · pixel ratio ≤ 2 · `detect-gpu` ปรับตามเครื่อง · วาดทุกเฟรม (rAF)

## 2. เวอร์ชันและสถานะ ✓

- npm `realism-effects@1.1.2` (2023-05-12) peer: `postprocessing >=6.30.1`, `three >=0.148.0` · `main` เปลี่ยน peer เป็น `three ^0.151.3` และ constructor ไม่เหมือน README บน npm (`new SSGIEffect(composer, scene, camera, options)`)
- `postprocessing` ล่าสุด 6.39.6 รับ `three >=0.168 <0.188` → ตัว pmndrs เองยังรับ r187 ได้ ปัญหาอยู่ที่ realism-effects
- License MIT · SSAO/Poisson denoise ให้เครดิต N8programs · velocity shader จาก gkjohnson
- Issue ที่เกี่ยวกับเรา:
  - #22 มือถือ: iOS Safari ไม่ทำงาน, iPhone 13 Pro iOS 17 พัง แต่ iPhone 8 ใช้ได้ · Android depth ต้อง `highp`
  - #46 ภาพค่อย ๆ ดำ: diffuse GI ล้นเกิน 1 → มีคนแก้ด้วย clamp
  - #42 แพตช์ `ShaderChunk` ทั้งโปรแกรม ทำให้ env map ของ renderer อื่นดำ
  - #11 ฉากใหญ่/ไกล ภาพลากเป็นหาง (ความละเอียด depth ใน reproject) → แปลน 100 ม. ของเราเข้าข่าย
  - #6 ภาพลากถ้าไม่ `camera.updateMatrixWorld()` ก่อน velocity pass
  - #2 วัสดุโปร่งใสไม่รองรับ · #10 OrthographicCamera ไม่รองรับ (เราใช้ Perspective ไม่โดน)
  - #54/#53/#51 (2025) shader compile ไม่ผ่านกับ three ใหม่ ไม่มีใครตอบ
- ไม่มี WebGPU เลย ทั้งโค้ดและ issue

## 3. ถ้าจะเอามาใส่แอปเรา ต้องแก้อะไร (คาด เว้นที่ติด ✓)

- **ต้องมี composer ทั้งสาย**: ฉากวาดลง target HDR แทน canvas → MSAA ของ canvas หาย (ต้องพึ่ง TRAA) · tone mapping (Neutral + exposure ตามสินค้า) ต้องย้ายไปท้ายสาย · ป้าย/ลูกศรที่เราวาดทับทีหลังต้องหาที่ใหม่
- **แพตช์ทั้งโปรแกรม** ✓: เขียนทับ `RenderPass.prototype.render`, `ShaderChunk.envmap_physical_pars_fragment`, `UniformsUtils.clone` · ปิด IBL specular ของทุก `MeshStandardMaterial` แล้วเปิดคืนด้วย rAF 2 เฟรมถัดไป → ชนกับ `reflection.ts` (เราแทน `radiance` ของพื้นเงา) และภาพที่วาดนอก loop (`scene.shots`, เงาสะท้อน) อาจได้ env ดับ
- **jitter ทับ offset ของเรา** ✓: TRAA เรียก `camera.setViewOffset(w, h, jx, jy, w, h)` และ `clearViewOffset()` → ลบ `offsetY` ที่ `fit()`/`fit.ts` ใช้ดันพื้นให้อยู่ระหว่างแถบ · `TemporalReprojectPass` ยังปิด `camera.view` ชั่วคราวทุกเฟรม
- **env map**: SSGI รับ equirect (cube แปลงให้) · ของเราเป็น PMREM (CubeUV ไม่ใช่ `isCubeTexture`) → น่าจะถูกอ่านผิดเป็น equirect ต้องทำ env HDR HalfFloat แยกให้มัน (โค้ดเตือนเองว่า Float32 ดำบน Apple ✓)
- **วัสดุ shader เอง**: `ShaderMaterial` ไม่รองรับ (เป็น to-do ✓) → grid ใน `workshop.ts` · ของที่ `depthWrite:false` ถูกข้ามใน G-buffer ✓ (แถบจางรอบพื้น)
- **วาดตามต้องการไม่ได้ตรง ๆ**: ต้องวาดต่อเนื่องหลายสิบเฟรมให้ภาพนิ่งหายเม็ด → ต้องเพิ่มช่วง "สะสม" แบบเดียวกับ AO ตอนนิ่ง
- **ต้นทุน**:
  - ขนาด: `realism-effects` dist ~260 KB ต่อไฟล์ก่อนย่อ มีภาพ blue noise 65 KB ฝังเป็น base64 (คาดจาก npm unpackedSize 540 KB สองไฟล์) + `postprocessing` ทั้งแพ็กเกจ 327 KB min / 113 KB gzip (bundlephobia, tree-shake แล้วจะน้อยลง) · เทียบ: RectAreaLight +110 KB gzip เราเคยไม่เอา
  - หน่วยความจำ: นับจากโค้ด target เต็มจอ ~200 byte/พิกเซล (G-buffer RGBA32F + depth float, velocity RGBA32F, SSGI RGBA32F, reproject MRT 2 ใบ float + สำเนา, Poisson 2×2 ใบ half, compose float, TRAA, composer 2 ใบ) → iPhone ที่ 2x (~1.3 ล้านพิกเซล) ≈ 250 MB · ที่ 3x ≈ 600 MB · ตอนนี้ canvas MSAA ของเรา ~36 byte/พิกเซล · บวกกับ cache texture ที่เสี่ยงอยู่แล้ว (รอบ 1 หมวด 3.1) = iOS ฆ่าแท็บง่าย
  - GPU ต่อเฟรม: วาดฉาก 3 รอบ (G-buffer, velocity, แสงตรง) + เงาสะท้อนของเรา + ray march ≤2 ray × ~25 ครั้งอ่าน depth + reproject 5×5 + Poisson 2 รอบ + TRAA · ตอนนี้เฟรมขยับของเรา = วาดฉาก 1 รอบ (+ กระจกครึ่งจอ) → น่าจะแพงกว่า 4–6 เท่า ยังไม่ได้วัด

## 4. เทียบกับ node TSL ใน r187 ✓ (อ่านหัวไฟล์ใน `node_modules/three/examples/jsm/tsl/display/`)

| | realism-effects | r187 TSL |
|---|---|---|
| renderer | `WebGLRenderer` + pmndrs `postprocessing` | `WebGPURenderer` (ถอยไป WebGL2 เอง) |
| GI | ยิง ray สุ่ม + สะสมหลายเฟรม (หลายทอดตามเวลา) + env MIS | `SSGINode`: horizon/visibility bitmask (SSRT3) ได้ AO + GI ทอดเดียวในตัว · กำหนดตายตัว slice × step × 2 sample · preset มีใน doc (ใช้ TRAA: ต่ำ 1×12, กลาง 2×8, สูง 3×16) |
| เงาสะท้อน | อยู่ใน SSGI โหมด SSR | `SSRNode` (`stochastic` GGX, `reflectNonMetals` สำหรับหินอ่อน) + `TemporalReprojectNode` (reproject ด้วยจุดที่สะท้อน แบบเดียวกัน) + `RecurrentDenoiseNode` (Vogel 8 จุด ตัดขอบด้วย albedo/normal/roughness) + `ImportanceSampledEnvironment` (จาก three-gpu-pathtracer) |
| AA | `TRAAEffect` | `TRAANode`, `TAAUNode` |
| ดูแล | หยุด 2024-02 | ออกพร้อม three ทุกรุ่น |
| ใช้กับ r187 | ต้องแพตช์เอง | ใช้ได้เลย |
| แก้โค้ดเรา | เพิ่ม composer ทั้งสาย + แก้ชนแพตช์ + env แยก | เขียน `reflection.ts` / `ambientOcclusion.ts` / grid ใหม่เป็น TSL (รอบ 1) |

- ไม่เจอบรรทัดเครดิต realism-effects ในไฟล์ของ three (grep แล้ว) แต่แนวคิดเดียวกันหลายจุด: ระยะ ray สำหรับ specular, Vogel/Poisson หมุนต่อพิกเซล, สะสมแบบ 1/(n+1), clamp เพื่อนบ้าน
- ทางไหนดีกว่าสำหรับเรา: **TSL** — ได้ของที่ดูแลอยู่ ไม่มีแพตช์ทั้งโปรแกรม `SSGINode` ถูกกว่าการยิง ray สุ่มและนิ่งกว่า (ไม่ต้องรอสะสม) · แต่ทั้งสองทางยังไม่รู้ราคาบน iPhone จริง → ทำหน้าทดลองแยกวัดก่อนตามรอบ 1

## 5. ที่ควรลอง (เรียงตามผลต่อภาพ)

### 5.1 สะสมเฟรมตอนกล้องนิ่ง — ภาพนิ่งคมแบบ supersample (จาก `TAAPass`)
- ตอนนี้: MSAA เก็บแค่ขอบรูปทรง ลายหินเส้นเล็ก ร่องยาแนวไกล ๆ ประกายบนขอบ bevel/normal map ยังหยาบ
- ทำ: หลังกล้องนิ่ง (จังหวะเดียวกับ AO) วาด N เฟรม แต่ละเฟรมเลื่อนกล้องไม่ถึง 1 พิกเซลตามลำดับ R2 แล้วเฉลี่ย `mix(สะสม, เฟรมนี้, 1/(n+1))` · ขยับ = ล้าง · ประมาณ 8–16 เฟรมก็เนียน
- ⚠️ ของเรา: `setViewOffset` ใช้หน่วย CSS px (`fit()` ส่ง `clientWidth`) และมี `offsetY` อยู่แล้ว → jitter ต้องหาร pixel ratio และบวกเข้ากับ offsetY ไม่ใช่ทับ
  ```ts
  const pr = renderer.getPixelRatio();
  camera.setViewOffset(w, h, jx / pr, offsetY + jy / pr, w, h); // jx,jy = R2 − 0.5 (พิกเซลจริง)
  ```
- ลำดับ: สะสมเฉพาะห้อง (ไม่มีป้าย) → คูณ AO ครั้งเดียวบนภาพสะสม → วาดป้ายทับ (ป้ายไม่สั่น)
- ต้องวาดลง target แทน canvas ตรง ๆ (ต้อง `samples` ถ้ายังอยากได้ MSAA ด้วย) · ที่เคยไม่เอา "วาดลง target แพง" เป็นเรื่องเฟรมขยับ — อันนี้ทำเฉพาะตอนนิ่ง
- **ใช้กับภาพใบเสนอราคา (`scene.shots`) ก่อน**: ภาพนิ่งล้วน ไม่มีใครรอดูเฟรม ใช้ 16–32 เฟรมได้เลย ภาพดีเทลกระเบื้องจะคมขึ้นชัดที่สุด และเสี่ยงต่ำสุด
- ลำดับ R2 (ของเขา ✓): `x = (1.1127756842787055 + n / 1.3247179572447460) % 1`, `y = (… + n / 1.3247179572447460²) % 1`

### 5.2 AO: สะสมหลายเฟรมแทนเบลอกว้าง
- ตอนนี้: GTAO 16 sample + Poisson ของ GTAOPass + gaussian 5×5 ที่ไม่ดู depth → เงามุมเลยข้ามขอบตู้/ผนังได้นิดหน่อย
- ของเขา: AO noise เปลี่ยนทุกเฟรม (`animatedNoise`) แล้วให้ตัวสะสมเฉลี่ย → เม็ดหายโดยไม่ต้องเบลอกว้าง
- ของเรา: `GTAOPass` ใช้ noise ตายตัว (`gtaoMaterial.uniforms.tNoise`) → เตรียม noise 4 แบบ สลับ 4 เฟรมแรกที่ AO ค่อย ๆ ขึ้นอยู่แล้ว (fade 4 เฟรม) แล้วเฉลี่ย · ถ้าทำ 5.1 ด้วย jitter ก็ช่วยเฉลี่ย noise ให้เอง
- หรือถูกกว่า: ให้ blur 5×5 ใน `blendMaterial` ถ่วงด้วย depth (แบบ `depthPhi` ใน Poisson ของเขา) ขอบจะไม่ซึม

### 5.3 ถ้าวันหนึ่งไปทาง TSL (SSGI/SSR) — บทเรียนจาก issue/โค้ดเขา
- ตั้ง `distance`/`thickness` ตามหน่วยเมตรของเรา + มีแผงปรับค่าเฉพาะ dev (README ย้ำว่าค่าตั้งต้นมักไม่เห็นผล)
- clamp ค่า GI ไม่ให้เกิน (ภาพค่อย ๆ ดำ #46) · จำกัดความสว่าง env ที่ ray พลาดไปเจอ (เขาตัดที่ 25) กันจุดขาวกะพริบ
- ขอบจอ 15% ค่อย ๆ ถอยไปใช้ env แทนผล screen-space (ไม่มีรอยตัดที่ขอบจอ)
- ผิวมันมาก (roughness < 0.1) ลดการสะสมตอนขยับ ไม่งั้นเงาสะท้อนบนพื้นขัดเงาลากเป็นหาง
- SSR กับ `reflection.ts`: อย่าให้พื้นได้สองชั้น (เขาปิด IBL specular เมื่อ SSR คำนวณแทน)
- หลัง TRAA ภาพนิ่มลง → ใส่ sharpen เบา ๆ (เขา 0.75; r187 มี `SharpenNode`)
- แปลนใหญ่ ระวังหางตอนหมุนไกล ๆ (#11) → ทดสอบที่แปลน 100 ม.
- Android: sampler ของ depth ต้อง `highp` · env HDR ใช้ HalfFloat ไม่ใช่ Float (Apple ดำ)

## 6. ข้าม

- Motion blur — แอปหมุนดูสินค้าด้วยนิ้ว เบลอแล้วดูลายไม่ออก
- Lens distortion / chromatic aberration — ทำเส้นยาแนวตรงให้โค้ง ขัดกับแอปที่ให้คนดูการปู
- Vignette ใน demo (0.8) — ไท้ไม่เอาขอบมืด
- LUT + ACES แบบ demo — เปลี่ยนสีสินค้า · เราใช้ Neutral เพื่อให้สีกระเบื้องตรง
- `GradualBackgroundEffect` — `workshop.ts` จางพื้นรอบห้องอยู่แล้ว
- `SparkleEffect` — ระยิบปลอมบนผิว ไม่ใช่ของจริงของสินค้า
- `HBAOEffect` — มี issue จุดดำค้าง GTAO ที่ใช้อยู่ดีกว่า

## 7. ที่ยังไม่รู้

- ราคา GPU / หน่วยความจำจริงบน iPhone — ตัวเลขหมวด 3 นับจากโค้ด ไม่ได้รัน
- npm `1.1.2` (ตัวเก่า) โหลดกับ r187 ได้ไหม — คาดว่าไม่ (ใช้ `WebGLMultipleRenderTargets` เหมือน main) ไม่ได้ลอง
- demo ของเขา (vercel `realism-effects-git-v2-obeqz`) ยังเปิดบน iPhone ได้ไหม ภาพเป็นยังไง — ไม่ได้เปิด
- ขนาด bundle จริงของ realism-effects — bundlephobia ตอบ 429 ใช้ค่าคาดจาก npm
- 5.1 กับ MSAA target บน iPhone ใช้เวลากี่ ms ต่อเฟรมสะสม — ต้องวัด
- N8AO (ที่ผู้เขียนแนะนำแทน SSAO) ดีกว่า GTAOPass ของเราไหม — ไม่ได้อ่าน
