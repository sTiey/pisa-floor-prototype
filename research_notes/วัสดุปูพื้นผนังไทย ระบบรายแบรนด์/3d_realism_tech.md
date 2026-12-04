# Realistic floors and wall finishes in a mobile-first Three.js house scene, plus real-brand material assets (state as of Dec 2026)

Scope note: research done 2026-12-04 with generic web searches only. "Fact" lines carry a source. "Inferences" are the researcher's own engineering judgement, not from a source. Items older than 2024 are flagged **[pre-2024]**.

---

## 1. Materials: PBR sets, real scale, anti-repetition, grout, bevels, polished-stone reflections

### Takeaway
A convincing floor needs base colour + normal + roughness (+ AO, optional height), mapped at true physical size, with per-tile variation (several printed "faces" per tile design, random assignment, rotation where the product allows). Repetition inside one texture can be hidden with shader tricks (Quilez-style random tile transforms, hex tiling, stochastic tiling). Glossy stone needs a reflection solution. Planar reflection is the most convincing on a flat floor but costs a second render. Box-projected cube maps are cheap. SSR in Three.js WebGPU is still immature.

### Cited Findings
**Tile "faces" (real-world variation that the renderer must reproduce)**
- In ceramic/porcelain, "number of faces" means how many different patterns are printed at random on the tiles. Basic tiles may have a single face and premium ranges about 3–4; the source also shows a 69-face sample. Fewer faces means the same pattern repeats more visibly. — [FEA Ceramics](https://feaceramics.com/it/what-are-tile-faces-in-ceramics-and-porcelain-tiles)
- Retail listings show concrete counts, for example a porcelain tile with "twenty one different faces" and another line with 17 patterns mixed at random in each box. — [Wayfair listing](https://www.wayfair.com/-/pdp/-EML11427.html); [AllModern listing](https://www.allmodern.com/wall-decor-mirrors/pdp/merola-tile-eml11429.html)
- Digital inkjet printing lets a production pattern go unrepeated for 180 ft or more. This is a vendor claim. — [The Evolution of Tile Printing (PDF)](https://cdn.shopify.com/s/files/1/0416/7847/1329/files/The_Evolution_of_Tile_Printing.pdf)
- Rotating square tiles by 90° adds apparent randomness, and some "random" tiles turn out to be repeating patterns. (Forum discussion, not authoritative.) — [Physics Forums](https://physicsforums.com/threads/ceramic-tile-how-random-are-random-patterns.957615)

**Anti-repetition shader techniques**
- Inigo Quilez describes three techniques. (1) A random offset and mirroring per tile via a hash: 4 texture samples, blended at tile borders. (2) Smooth-Voronoi blending of randomly offset copies: 9 samples, best quality, heaviest on bandwidth. (3) "Virtual pattern" index from a low-frequency noise texture: 2 samples plus a cheap lookup, the cheapest. All three break mipmapping unless derivatives from the original UVs are passed to `textureGrad()`. — [Inigo Quilez, Texture repetition](https://iquilezles.org/articles/texturerepetition/)
- Heitz/Deliot-style procedural stochastic texturing in Unity needs only 3 texture samples per fragment plus a small LUT fetch. It works best for stochastic or near-stochastic textures such as natural materials. **[pre-2024; the technique is still valid]** — [Unity blog](https://unity.com/blog/engine-platform/procedural-stochastic-texturing-in-unity)
- `three-hex-tiling` patches Three.js built-in materials (MeshStandardMaterial and MeshPhysicalMaterial only) to give non-repeating hex-cell tiling. It was tested with Three.js 0.151–0.158, and other versions are not guaranteed. **[pre-2024 versions]** — [three.js forum](https://discourse.threejs.org/t/three-hex-tiling-infinite-non-repeating-seamless-texture-tiling-for-three-js/58251); [npm](https://www.npmjs.com/package/three-hex-tiling)
- Texture bombing divides UV space into a grid of cells and places an image at a pseudo-random location in each cell. — [Obsidian note on texture bombing](https://publish.obsidian.md/xybre/permalink/8129bf8c-d11a-4315-99b2-124483dd23fb); [Babylon.js forum](https://forum.babylonjs.com/t/texture-bombing/57833)

**Grout and per-tile ID in a shader**
- The usual shader approach scales the UVs by the tile repeat and uses `floor`/`mod` to get a cell ID, offsetting alternate rows for brick or stagger. A hash of the cell ID gives per-tile random values. Grout is a `fract`-based edge mask. Grout lines alias at distance unless the edge is anti-aliased (for example with `fwidth`). — [three.js forum, grout lines thread](https://discourse.threejs.org/t/texture-repetition-and-grout-lines-generation-issue/68687); [three.js forum, GLSL tile lines](https://discourse.threejs.org/t/texture-repetition-drawing-lines-issue-with-glsl-shaders/68829); [GameDev.net shaderlab: repeating/tiling UVs](https://gamedev.net/shaderlab/19-repeating-and-tiling-uvs/)
- Offline renderers' procedural tile nodes generate a unique value per tile for colour variation and have a grout-width control. A wider grout makes each tile look smaller. — [Maxon Redshift Tile shader docs](https://help.maxon.net/r3d/houdini/en-us/Content/html/Texture+Tile+Shader.html); [Superhive procedural tiles pack](https://superhivemarket.com/products/procedural-textures-pack---tiles/docs)

**Polished-stone / glossy reflections in Three.js**
- drei's `MeshReflectorMaterial` (React Three Fiber) renders a planar reflection. The mesh must be flat or planar. The reflection render-target resolution (default 256 in the older Reflector docs) and `mixBlur` are the main performance levers. One user reports that adding post-processing on top of the reflector "dramatically" reduces performance. No mobile benchmarks were found. — [drei docs](https://drei.docs.pmnd.rs/shaders/mesh-reflector-material); [three.js forum](https://discourse.threejs.org/t/having-problem-with-using-meshreflectormaterial/44171); [drei README](https://cdn.jsdelivr.net/gh/pmndrs/drei@master/README.md)
- Box-projected (parallax-corrected) cube maps for interiors: community shader code corrects the reflection vector with the env-map box size and position (`BOX_PROJECTED_ENV_MAP`, `envMapPosition`, `envMapSize`). It was written for the WebGL shader-injection path, so it does not carry over directly to WebGPU node materials. — [three.js forum, box-projected cubemap example](https://discourse.threejs.org/t/box-projected-cubemap-example/32201); [glodrei useBoxProjectedEnv source](https://cdn.jsdelivr.net/npm/glodrei@0.0.2/src/core/useBoxProjectedEnv.tsx); [three.js forum, interior dynamic reflections](https://discourse.threejs.org/t/interior-dynamic-reflections/47209)
- `SSRNode` exists for the WebGPU renderer, but a forum user called it "a toy". That is opinion only. — [three.js forum, Shade thread](https://discourse.threejs.org/t/shade-webgpu-graphics/66969/43)
- In three.js 0.184 WebGPU, a rotating environment map reflected correctly on only one object, while the same setup worked in WebGL. — [three.js forum](https://discourse.threejs.org/t/why-does-only-one-object-correctly-reflect-the-rotating-environment-map-in-webgpu/92138)
- Releases r186–r187 reworked PMREM: spiral blur in r186; in r187 the minimal roughness was restored, the roughness ramp improved, and the CubeUV atlas was replaced with cube render targets. This affects how rough and glossy reflections look after an upgrade. — [three.js GitHub releases](https://www.github.com/mrdoob/three.js/releases)

### Inferences
- **Texture set per product (recommended minimum):** base colour (sRGB), normal (linear), and an ORM pack (R = AO, G = roughness, B = metalness, the glTF convention) for every face. Height/displacement is rarely worth it on mobile. Use the normal map for relief (stone texture, wood grain, embossed-in-register vinyl) and keep geometry flat.
- **Physical scale:** store each texture's real-world size in mm (for example "this 2048 px image = one 600×600 mm tile face" or "= one 1220×180 mm plank"). Derive UVs from world position ÷ physical size, never from "repeat N times". Then layout and render share one unit system, which matters for piece counting.
- **Repetition strategy for tiles and planks:** do not tile one big texture. Model each tile or plank as its own piece, holding (faceIndex, rotation, flip). Choose faceIndex at random from the brand's real face set, and allow rotation only where the product allows it: 0/90/180/270° for many square tiles, 0/180° for planks, none for directional patterns. That reproduces real-world randomness exactly, and the same piece list can drive counting. Quilez/hex/stochastic tiling is only needed inside a single large-format face (for example a 1200×2400 slab or a continuous wallpaper/wall panel), or for grout-free surfaces like microcement.
- **Grout:** with per-piece geometry, the simplest correct approach is to shrink each piece polygon by half the joint width and lay all pieces over a grout-coloured base plane. The joint then appears automatically, at the true width, and cut pieces get joints correctly. A shader grout mask is cheaper but harder to make exact at clipped edges and around obstacles. A grout texture baked into the tile image is the worst option, because grout width and colour then cannot change.
- **Bevelled planks / tile edge relief:** no source found on web-specific practice. Likely options: (a) put a bevel strip at the edge of each plank's normal map (cheap; works if each plank is a separate UV island); (b) real bevel geometry (more triangles; acceptable with instancing for full planks, awkward for cut planks); (c) a shader edge darkening and normal tilt from distance-to-piece-edge. Option (c) fits the per-piece layout best.
- **Reflections, choice by device tier:** (1) baseline: env map + box-projected cube map captured from the room centre (cheap, all devices); (2) "high" tier: planar reflector on the floor only, at low resolution with blur, mixed in by roughness (polished porcelain/marble only); (3) avoid SSR on phones for now (immature and costly). With WebGPURenderer the WebGL `onBeforeCompile` box-projection code must be re-written in TSL.
- `three-hex-tiling` modifies built-in materials, presumably through WebGL shader patching. That technique does not work in WebGPURenderer, which does not support `onBeforeCompile` (see section 3).

### Gaps
- No mobile frame-time benchmarks were found for planar reflection vs box-projected env maps vs SSR.
- No authoritative source was found on bevelled-plank rendering practice for real-time web.
- No public data was found on how many faces typical Thai-market tile SKUs have. This must be requested from each brand.

---

## 2. Layout generation on an arbitrary room polygon + per-piece list

### Takeaway
No ready-made open-source JS library was found that lays tiles or planks in grid, offset, diagonal and herringbone patterns on a room polygon, clips them, and outputs a cut list. The standard build is: generate the pattern in a local frame (origin, angle, offset), clip each piece against the room polygon minus obstacles with a robust polygon-boolean library (Clipper2 ports), then classify each piece as full or cut. Academic work (2019–2025) covers waste minimisation and offcut reuse, mostly in BIM/Grasshopper rather than JS.

### Cited Findings
- **Clipping libraries.** `clipper2-ts` is a faithful TypeScript port of Clipper2's C# implementation. It does intersection, union, difference, XOR, offsetting and triangulation, uses JS numbers rather than BigInt, and is under the Boost licence. A WASM build (`clipper2-wasm`) is faster. `clipper2-js` is another port. — [clipper2-ts README](https://cdn.jsdelivr.net/npm/clipper2-ts@2.0.1-17/README.md); [clipper2-js README](https://cdn.jsdelivr.net/npm/clipper2-js@1.2.4/README.md); [clipper2-wasm README](https://cdn.jsdelivr.net/npm/clipper2-wasm@0.2.1/README.md)
- polybooljs performs boolean operations on complex 2D polygons quickly. It was used in a room-layout system. **[pre-2024 article]** — [Social Tables engineering](https://medium.com/social-tables-tech/whats-in-a-room-55b7cfdc469e)
- **Installer practice.** Tile setters usually start from the room centre and set out the grid so the perimeter gets roughly half tiles all round. Cuts under about 50 mm are generally avoided. An existing SketchUp tool's "minimum cut" option checks only the base grid's edge pieces, so small pieces can still appear around openings. — [SketchUp forum](https://forums.sketchup.com/t/how-do-you-align-tile-joints-to-design-axes-around-openings/350225.md)
- **Herringbone geometry.** In a 45° layout the seamless repeat depends on plank size. In a 90° layout the planks are square to the walls and the zigzag runs on the diagonal. — [Wikipedia: Herringbone pattern](https://en.wikipedia.org/wiki/Herringbone_pattern). Manufacturer installation guides set out herringbone from a centre line: [Shaw herringbone layout guidelines](https://pdmsview.shawinc.com/Shaw-Contract-Group-PDMS/SCG-Installation/Installation-Guidelines-Hard-Surface/Glue-Down/Herringbone-Design-layout-Guidelines); [Wood Floor Business: herringbone layout](https://www.woodfloorbusiness.com/installation/techniques/article/15132125/howto-a-herringbone-floor-part-1-planning-layout)
- A web wood-floor planner describes a tiling engine that clips every tile to the room boundary and calculates cuts. Its algorithm is not published. — [Herringbone layout tool](https://herron-e0e.pages.dev/tools/herringbone-layout-tool)
- **Papers.**
  - Buildings (Feb 2022): a formal tiling algorithm combined with an evolutionary algorithm in BIM/Grasshopper to minimise material waste, including arc-shaped boundaries. — [MDPI Buildings 12(2):250](https://www.mdpi.com/2075-5309/12/2/250/htm)
  - ASCE Computing in Civil Engineering: BIM/Revit dynamic algorithm; discarded tile area fell 4–17% across the tile sizes tested. — [ASCE Library](https://ascelibrary.com/doi/10.1061/9780784485231.036)
  - Bettemir & Zafer, Automation in Construction (2025), "BIM-driven software and algorithm for optimal floor tile layout minimizing material waste". Its Turkish precursor reuses cut tiles at the maximum rate. (Full text not verified.) — [DergiPark precursor](https://dergipark.org.tr/en/download/article-cite-file/1501300/type/6)
  - A comparison of greedy, Monte Carlo and genetic algorithms for 2D tiling layout optimisation. — [arXiv 1606.05927](https://arxiv.org/pdf/1606.05927)
- **Open-source polygon helpers.** `polygon-tools` provides area, centroid, winding, triangulation with holes, and booleans. `geometric` provides point-in-polygon. — [polygon-tools](https://gh.r-mj.com/floorplanner/polygon-tools); [geometric on npm](https://www.npmjs.com/package/geometric)

### Inferences
**Proposed algorithm** (one layout object drives both the render and the counting):
1. **Input:** room polygon (outer ring plus holes for columns, cabinets and stairs), product (W×L, joint width, faces, allowed rotations), pattern (grid, offset with stagger ratio 1/2, 1/3 or random ≥ X mm, diagonal 45°, herringbone, chevron), origin point, angle, and an optional shift.
2. **Generate the pattern** in pattern-local coordinates over the rotated bounding box of the room, plus a margin of one piece. Grid is a simple loop. Offset shifts row k by k·s mod L. Herringbone places paired L-shaped units on a lattice with vectors (L, L) and (W, −W)-type offsets; derive them for 90° and 45° from plank W and L.
3. **Clip** each piece rectangle (shrunk by joint/2) against the room minus obstacles with Clipper2. The result can be empty (discard), equal to the original (FULL), or one or more polygons (CUT). A piece split into two islands by a column is still one tile but two fragments.
4. **Classify and measure:** cut type (straight cut along one side, L-cut/notch, diagonal, multi-cut), the remaining dimension, and the smallest dimension. Flag slivers below the minimum (for example 50 mm, or 1/3 of plank length for stagger). Optionally search shifts or origins to maximise the minimum perimeter cut (centre-out by default, as installers do).
5. **Offcut reuse:** treat each cut as consuming a rectangle from a new piece and leaving an offcut. Match later cuts to offcuts that are large enough, which is a 1D/2D bin-packing heuristic: first-fit decreasing. For planks, the offcut of row end n typically starts row n+1, so model it explicitly. Also respect face and direction: for tiles with a face pattern an offcut can be reused anywhere; for directional planks the cut end matters.
6. **Output:**
   - piece list: id, FULL/CUT, polygon, faceIndex, rotation, source (new #k or offcut of #j);
   - totals: full pieces, new pieces consumed by cuts, waste %;
   - boxes: ceil(pieces ÷ pieces per box), plus the user-selected safety margin.
   - For walls, the same algorithm runs per wall face (2D in wall-local coordinates) with openings (doors, windows) as holes.
- **Rendering from the same list:** build one merged BufferGeometry per material (or per face texture) from the clipped polygons (triangulated). Set UV = (piece-local position ÷ physical size), rotated by the piece rotation, and add a per-vertex face index. This gives 1–3 draw calls per surface regardless of piece count. InstancedMesh suits only full pieces. Cut pieces need unique geometry anyway, so a merged mesh is simpler.
- **Accuracy limits:** stagger rules, expansion gaps at walls (common for floating SPC/laminate; the gap width was not researched here and must come from each manufacturer's instructions) and minimum-piece rules are product-specific. Store them per product from the brand's installation guide; do not hard-code them.

### Gaps
- No maintained open-source JS/TS "tile layout + cut list" library was found. The papers are BIM-oriented, and their full texts were not verified.
- No public description was found of how commercial visualizers produce counts. Most appear to estimate from area × waste factor rather than from the layout (unverified).

---

## 3. Performance on phones

### Takeaway
On phones the binding limit is memory, especially on iOS, where the per-page memory budget is set by policy and is not documented. Use KTX2/Basis textures (4–8× less GPU memory than JPEG/PNG/WebP), keep per-product texture sets small (1K–2K), lazy-load per product and dispose aggressively, and keep draw calls low with merged or instanced geometry. WebGPU is now available in all major browsers, including iOS 26 Safari and Android Chrome. Three.js still labels WebGPURenderer "experimental", although it falls back to WebGL 2 automatically.

### Cited Findings
**Texture memory**
- PNG, JPEG and WebP are decompressed and uploaded uncompressed: size ≈ width × height × 4 × 1.333 (with mipmaps). A 4096×4096 texture uses about 90 MB regardless of file size. GPU-compressed formats (via KTX2/Basis) cut memory by 4–8× and upload 4–8× faster. Use ETC1S for colour textures (JPEG-like file size) and UASTC for data textures such as normal maps. glTF Transform CLI applies these compressions. — [Don McCurdy, "Choosing texture formats for WebGL and WebGPU applications" (Feb 2024)](https://www.donmccurdy.com/2024/02/11/web-texture-formats/)
- The Basis transcoder picks the target GPU format per device (for example ETC2 on one reported phone, BPTC on desktop). One forum estimate: a lightmap takes about 21 MB as JPEG vs about 5 MB as UASTC. Spector.js has a bug that mis-reports compressed texture sizes. On mobile, RAM and GPU memory may be shared. — [three.js forum](https://discourse.threejs.org/t/compressed-textures-using-more-memory-than-uncompressed-textures/30077); [KTX2Loader docs](https://threejs.org/docs/pages/KTX2Loader.html)
- On a Quest 2 browser, loading and disposing several KTX2 textures caused random WASM crashes, and 8K textures were not expected to work on some mobile devices. — [three.js forum](https://discourse.threejs.org/t/loading-multiple-ktx2-files-causes-random-crash-quest2-oculus-browser-not-on-firefox/28559.md)

**iOS Safari memory**
- WebKit bug 300782 (filed 2025-10-15, iOS/Safari 18): texture-heavy WebGL pages are killed under memory pressure and then reloaded in a loop. JavaScript gets no warning and no `webglcontextlost` event. A commenter says Android devices handle "like 4 or 16 times more memory" (informal). A WebKit engineer (2026-03-11) called it possibly a bug and asked for a reproduction. Status: NEW. — [WebKit Bugzilla 300782](https://bugs.webkit.org/show_bug.cgi?id=300782)
- An Apple engineer says the memory limit "is not a set number"; it depends on device RAM and system load. — [Apple Developer Forums](https://developer.apple.com/forums/thread/741624)
- "Total canvas memory use exceeds the maximum limit (224 MB)" was reported from iOS 12 **[pre-2024]**. A Babylon.js post cites a 256 MB cap. Setting canvas width and height to 0 before dropping references avoids a leak. — [Apple forum 112218](https://developer.apple.com/forums/thread/112218); [Babylon.js forum](https://forum.babylonjs.com/t/ios-cannot-open-an-app-on-ios-browsers-memory-limit/40698); [WebKit bug 195325](https://bugs.webkit.org/show_bug.cgi?id=195325)

**WebGPU and Three.js renderer status**
- WebGPU, as of web.dev on 2025-11-25:
  - Chrome/Edge 113+ on desktop.
  - Chrome 121+ on Android 12+ with Qualcomm or ARM GPUs.
  - Safari 26 on iOS, iPadOS, macOS and visionOS.
  - Firefox 141+ on Windows and 145+ on ARM macOS; Firefox Android not yet supported.
  — [web.dev](https://web.dev/blog/webgpu-supported-major-browsers)
- The Three.js manual says WebGPURenderer "is still in an experimental state although its maturity level has been greatly improved". It may lack features, and some scenes may perform better on WebGLRenderer. It falls back to WebGL 2 automatically (`forceWebGL: true` for testing). `ShaderMaterial`, `RawShaderMaterial` and `onBeforeCompile()` are **not supported**; custom shading must be ported to node materials/TSL. `EffectComposer` is replaced by a new post-processing stack. WebGLRenderer "is still maintained and the recommended choice for pure WebGL 2 applications", with no large new features planned. — [three.js manual: WebGPURenderer](https://threejs.org/manual/pages/webgpurenderer.html)
- Latest Three.js release seen: r187, dated "30 October" (the page shows no year; presumably 2026). Changes:
  - r185: WebXR support for WebGPU.
  - r186: SunLight with cascaded shadow maps; PMREM spiral blur.
  - r187: parallel pipeline compilation in `compileAsync()`; BatchedMesh fixes.
  — [three.js releases](https://www.github.com/mrdoob/three.js/releases)

**Draw calls**
- InstancedMesh renders many objects with the same geometry and material but different transforms. It reduces draw calls, and per-instance colour is available through `setColorAt`/`instanceColor`. — [three.js docs: InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html.md)
- BatchedMesh with WebGPURenderer is covered in a Codrops tutorial (not read in detail). — [Codrops](https://tympanus.net/codrops/?p=81678)

### Inferences
- **Memory budget, worked example from McCurdy's formula:** one material with 3 maps (base colour, normal, ORM) at 2048²:
  - as JPEG/PNG: ≈ 3 × 22 MB ≈ 67 MB of GPU memory;
  - as KTX2 (ETC1S colour + UASTC normal/ORM): roughly 8–17 MB.
  - So a scene with a floor, two wall finishes and a furnished shell can stay in the low hundreds of MB only with KTX2.
  - Practical guide: 1K per face for walls and small tiles, 2K for large-format tiles and plank faces, never 4K on phones. Keep only the active product plus one previous product in memory, call `texture.dispose()` on swap, and preload thumbnails, not full sets.
- **Geometry:** a floor of a few hundred pieces as one merged mesh per material is trivial for the GPU. The cost is CPU time for clipping and triangulation, which should run in a Web Worker and only when the layout changes.
- **Renderer choice for this app (inference):** the existing railing configurator is WebGL-based. Moving to WebGPURenderer gives TSL and better post-processing, but means rewriting any `ShaderMaterial`/`onBeforeCompile` code (grout masks, box projection, anti-tiling). A low-risk path is to stay on WebGLRenderer for production now, write new custom shading so it can be ported to TSL, and test WebGPURenderer (with WebGL 2 fallback) behind a flag. This must be verified on real iPhones (iOS 26) and mid-range Android phones.
- **iOS stability:** watch total texture memory yourself. Three.js `renderer.info.memory` counts textures but not bytes, so keep your own byte estimate. Cap `devicePixelRatio` at about 2 on phones, avoid repeated canvas resizes, and degrade (lower texture tier) before iOS kills the page, since you get no warning.

### Gaps
- No official per-device memory numbers exist for iOS Safari or Android Chrome. They must be measured on target devices.
- No 2025–2026 benchmarks were found comparing WebGPURenderer and WebGLRenderer on phones for this kind of scene.
- The exact release date of r187 could not be confirmed from the fetched page.

---

## 4. Lighting for realism in a rotatable scene

### Takeaway
Web interior viewers that look photoreal mostly use **baked lighting** (lightmaps/AO baked offline) plus an HDR environment for reflections, and render only cheap real-time shading on the device. Use the **Khronos PBR Neutral** tone mapper (three.js `NeutralToneMapping`) when faithful product colour matters. AgX/ACES change hue and saturation. A "render a nice photo" button can use progressive path tracing with three-gpu-pathtracer. It is still WebGL 2-based, and its WebGPU port is in progress.

### Cited Findings
**Tone mapping and colour**
- Khronos PBR Neutral, released May 2024, is designed to reproduce a product's base colour, hue and saturation faithfully under grey lighting while handling HDR highlights. It targets e-commerce and complements filmic mappers like ACES rather than replacing them. Three.js, Filament, Babylon.js and model-viewer adopted it at launch. — [GameDev.net news on Khronos release](https://gamedev.net/news/khronos-pbr-neutral-tone-mapper-released-for-true-to-life-color-rendering-of-3d-objects-r2733); [Khronos press release](https://www.khronos.org/news/cn/khronos-pbr-3d)
- The three.js constant is `NeutralToneMapping`. The three.js AgX is not 100% identical to Blender's, and is expected to be less saturated than ACES Filmic. Saturated lights can produce odd (negative) shadows with Neutral. Three.js ignores `renderer.toneMapping` when rendering to a render target, so post-processing needs an explicit OutputPass/ToneMappingPass. — [three.js forum: Tone Mapping Overview](https://discourse.threejs.org/t/tone-mapping-overview/75204); [three.js forum: AgX](https://discourse.threejs.org/t/is-agx-tonemapping-implemented-correctly/60609); [Blender devtalk on PBR Neutral](https://devtalk.blender.org/t/adding-pbr-neutral-tone-mapper/33602/17)

**Baked lightmaps**
- glTF has no standard lightmap slot. The common workflow is to bake in Blender on a second, non-overlapping UV set, export the lightmap image separately, and assign `material.lightMap` in three.js. Wrong-UV-set problems are the most common failure. A 2026 forum thread still asks for a standard workflow. — [three.js forum: Blender lightmap to glTF](https://discourse.threejs.org/t/how-to-setup-lightmap-bake-from-blender-to-gltf/34924); [three.js forum: Unity lightmaps 2026](https://discourse.threejs.org/t/how-can-lightmaps-baked-in-unity-be-used-in-three-js-is-there-currently-a-workflow-for-exporting-lightmaps-from-unity-for-use-in-three-js/92706.md); [three.js forum: wrong UVs](https://discourse.threejs.org/t/applying-lightmap-to-gltf-model-uses-the-wrong-uvs/32636)
- Since about r151/r152, three.js no longer hard-wires aoMap and lightMap to `uv2`. `texture.channel` selects the UV set (0 = uv, 1 = uv1, 2 = uv2, 3 = uv3), and up to 4 UV sets are supported. Forum sources differ on whether this landed in r151 or r152. Older tutorials that use `uv2` are outdated. — [three.js forum: texture.channel](https://discourse.threejs.org/t/documentation-what-exactly-is-texture-channel-for/81168); [three.js forum: r151 UVs](https://discourse.threejs.org/t/change-uvs-in-the-shader-three-js-v151/64018)
- Shapespark (a commercial web archviz tool) bakes lighting for "realism and smooth presentation performance" (GPU/cloud bake), generates lightmap UVs automatically, runs on phones via WebGL, and supports switchable objects and a material picker for client configurators. A forum critic questioned how physically accurate it is. — [shapespark.com](https://shapespark.com/); [SketchUp forum](https://forums.sketchup.com/t/shapespark-real-time-archviz-in-a-browser/35395); [ArchDaily](https://www.archdaily.com/973977/online-3d-walkthroughs-are-taking-over-from-image-and-video-renderings/{{url}})
- A three.js forum discussion on realistic ambience in architectural scenes exists (not read in detail). — [three.js forum](https://discourse.threejs.org/t/achieving-realistic-ambience-in-architectural-three-js-scenes/89753)

**Path-traced stills**
- three-gpu-pathtracer is a path tracer built on three-mesh-bvh and WebGL 2. It is progressive: each `renderSample()` call in the loop adds a sample. The latest npm version listed is 0.0.23. A WebGPU compute implementation is in progress with environment/background support, but no WebGPU release was confirmed. — [GitHub](https://github.com/gkjohnson/three-gpu-pathtracer); [npm](https://npmjs.com/package/three-gpu-pathtracer); [three.js forum thread](https://discourse.threejs.org/t/three-gpu-pathtracer-a-modular-shader-based-path-tracing-extension-for-three-js/36903?page=3)
- Shadows: r186 added SunLight with cascaded shadow maps. — [three.js releases](https://www.github.com/mrdoob/three.js/releases)

### Inferences
- **For a fixed "showcase house":**
  - Bake *irradiance-only* lightmaps (light arriving at each surface, without the surface's own albedo) plus AO in Blender, on a second UV set.
  - At runtime: final colour ≈ product base colour × lightmap + specular from a box-projected env map.
  - Swapping a floor product then keeps the lighting plausible without re-baking. The one error is colour bleed: a dark floor would in reality darken the walls slightly. That is acceptable, or bake 2–3 lightmap variants (light, mid and dark floor) and pick the nearest.
- **For the user's own room (generated from dimensions):** no offline bake is possible per user. Use an HDR environment (PMREM) plus one shadow-casting directional "sun through window" light. Add cheap contact AO: GTAO/SSAO on high-tier devices only, or a precomputed AO from a simple shell bake applied by room-corner falloff (shader approximation).
- **Colour management:** sRGB-encoded base colour, linear data maps, `NeutralToneMapping`, exposure fixed per scene (not auto), and neutral (white or near-white) light colours. Product colour then matches the brand's swatch as closely as the asset allows. Show a flat "swatch view" (unlit or neutral-lit sample) next to the 3D view for colour decisions.
- **Photo button:** run three-gpu-pathtracer on demand, after the user stops orbiting, at reduced resolution on phones, accumulating for N seconds. Alternatively render server-side with Blender Cycles from the same layout JSON. Server-side gives predictable quality and a predictable phone battery cost, but has a server cost.

### Gaps
- No public technical write-up was found from Roomvo, Cyncly, Coohom or Tilelook on their real-time lighting.
- There are no mobile performance numbers for three-gpu-pathtracer.

---

## 5. House scene: ready-made vs generated from entered dimensions; glTF practice

### Takeaway
Two modes cover both needs. A **pre-built, baked, furnished showcase house** gives beauty. A **parametric "my room" shell** generated from the dimensions the user enters (or a LiDAR scan) gives accurate counting, populated with a few generic furniture assets placed by rules. Open-source floor-planner projects exist in Three.js, but they are click-to-draw and partly unmaintained. glTF `KHR_materials_variants` is the standard way to ship swappable material sets for fixed models. Floor/wall products in a layout-driven app are better swapped in code.

### Cited Findings
- openPlan3D is a free, open-source 2D/3D floor-plan editor in SvelteKit + Three.js, with click-to-place walls and snapping. react-planner (cvdlab) draws a 2D plan and navigates it in 3D. The original blueprint3d has been unmaintained for years and uses deprecated three.js APIs. There is a TypeScript rewrite targeting three.js r181 ("Blueprint3D Modern"). — [openPlan3D](https://github.com/laanlabs/openPlan3D); [react-planner](https://awesome.ecosyste.ms/projects/github.com%2Fcvdlab%2Freact-planner); [Blueprint3D Modern (three.js forum)](https://discourse.threejs.org/t/blueprint3d-modern-a-full-typescript-three-js-r181-rewrite-of-the-abandoned-blueprint3d-floor-planner/90610)
- Cyncly Scan uses iPhone/iPad LiDAR to capture a room with precise measurements. AI excludes furniture, fixtures and cabinets automatically and builds a 3D model used as the design canvas. — [Cyncly AI page](https://www.cyncly.com/about-us/cyncly-ai)
- An Apple patent (US 12,380,652, Aug 2025) covers floorplan generation from room scanning. — [USPTO gazette](https://patentsgazette.uspto.gov/week31/OG/html/1537-1/US12380652-20250805.html)
- `KHR_materials_variants` defines `variants` at the root and `mappings` on primitives. Three.js has no built-in variant-switching API. Options are model-viewer's VariantMaterialLoaderPlugin (based on takahirox's three-gltf-extensions), threepipe's plugin, and glTF Transform support. — [Khronos spec](https://github.com/KhronosGroup/glTF/blob/master/extensions/2.0/Khronos/KHR_materials_variants); [model-viewer plugin source](https://cdn.jsdelivr.net/npm/@google/model-viewer@4.2.0/src/three-components/gltf-instance/VariantMaterialLoaderPlugin.ts); [gltf-transform](https://gltf-transform.dev/modules/extensions/classes/KHRMaterialsVariants)
- glTF Transform CLI applies KTX2 compression to existing glTF scenes. — [Don McCurdy (2024)](https://www.donmccurdy.com/2024/02/11/web-texture-formats/)

### Inferences
- **Recommended structure:**
  1. **Showcase mode:** 2–4 curated rooms (living room, kitchen, bathroom, terrace) modelled in Blender. They are furnished, lightmap-baked and exported as GLB (Meshopt/Draco geometry, KTX2 textures, separate lightmap files). The floor and the wall finish surfaces are separate meshes, tagged by name, so the app can replace them with layout-generated meshes. The customer sees the product at its best.
  2. **"My room" mode:** the user enters a rectangle, L-shape or free polygon (+ door/window openings and fixed obstacles), or imports a scan on a LiDAR device later. The app extrudes walls, generates the layout, and counts pieces. Lighting is real-time (env + sun) with simpler furniture (sofa, table, rug) auto-placed against the longest wall, scaled to fit, and removable.
  3. Both modes share the same layout engine and product data. Counting comes only from mode 2, or from mode 1 if the showcase room's polygon is used.
- **glTF practice:** keep one GLB per room shell and per furniture set, and load product textures separately per product (KTX2), not inside the GLB. Then the house GLB is cached once and products stream in. Real-world units: metres, Y-up. Keep lightmap UVs on the shell's second UV set.
- `KHR_materials_variants` suits fixed assets (for example a vanity or door colour), but **not** layout-driven floors, whose geometry and UVs change with the room and pattern.

### Gaps
- No source compared customer conversion or satisfaction between "showcase room" and "own room" modes.
- The licence and maintenance status of the open-source planners was not verified.

---

## 6. Getting realistic material assets for real brand products

### Takeaway
There are three routes, from best to worst fidelity:
- **(a) Physical scanning** of actual samples: in-house scanner or a scanning service. TAC7, Vizoo, colormass, HP/Adobe Captis and Nunox are the known devices; only TAC7 and colormass fit BRDFs.
- **(b) Controlled photography** of samples: cross-polarised, ColorChecker-calibrated, then processed with Substance Sampler or an AI photo-to-PBR tool.
- **(c) Deriving textures from the brand's catalogue/face images**: fastest, but colour and relief accuracy is unknown, and it needs written permission.

AI photo-to-PBR tools matured in 2025–2026. Adobe removed Sampler's generative-AI features in Nov 2025, and Ubisoft's CHORD model is research-licence only.

### Cited Findings
**Scanners and services**
- colormass comparison (page © 2026):
  - colormass scanner: samples up to 1.5×1.5 m (up to 64 in parallel), BRDF fitting, more expensive.
  - Vizoo xTex: ~28×20 cm (A4) or 55×37 cm (A2), heuristic only, 1–3 min capture, budget.
  - X-Rite TAC7: ~13×13 cm, BRDF fitting, 15–60 min capture, expensive.
  - Metis DRS: up to 200×120 cm, heuristic, includes photogrammetry.
  - Nunox NX: up to ~35×26 cm, budget.
  - HP Z Captis: 30×30 cm, budget, portable.
  - Heuristic capture takes about 1–2 min; BRDF fitting takes about 10–18 hours per PC. Heuristic maps may need manual editing.
  — [colormass scanner comparison](https://www.colormass.com/technology/scanning/comparison-of-pbr-scanners)
- X-Rite offers a TAC scanning **service**, so samples can be sent instead of buying the device. One search summary of X-Rite's spec sheet says flat samples up to 210×297 mm, which **conflicts** with colormass's "~13×13 cm". Verify with X-Rite. — [X-Rite TAC services](https://xrite.com/tac-services); [X-Rite TAC7](https://www.xrite.com/categories/appearance/tac7)
- Vizoo xTex outputs diffuse, base colour, specular, roughness, metalness, normal, displacement and transparency maps. The A2 model takes 60×40 cm (this conflicts slightly with colormass's 55×37). The scanning service cost €19 per material in 2021 **[pre-2024 price]**. — [Digital Production (2021)](https://digitalproduction.com/2021/02/24/xtex-nahtlose-texturen/)
- Adobe Substance 3D Sampler supports the HP Z Captis device. — [Adobe HP Z Captis FAQ](https://helpx.adobe.com/substance-3d-sampler/pipeline-and-integrations/hp-z-captis-support/faq-hp-z-captis-support-in-sampler.chromeless.html)

**Photo → PBR tools**
- Substance 3D Sampler's "Image to Material" makes a PBR material from one image using either an "AI Powered" algorithm or "B2M". Version 5.1 (2025-08-07) added roughness map generation and automatic physical-size detection. Version 5.1.2 (2025-11-20) lists "Generative AI features removal", with the service ending in older versions on March 5. It is unclear whether this covers the AI-Powered Image to Material option. — [Adobe Image to Material docs](https://helpx.adobe.com/substance-3d-sampler/filters/tools/image-to-material.html); [Sampler 5.1 release notes](https://helpx.adobe.com/substance-3d-sampler/release-notes/version-5-1-substance-3d-sampler.html); [Sampler all changes](https://helpx.adobe.com/substance-3d-sampler/release-notes/all-changes.html)
- Ubisoft La Forge **CHORD** (SIGGRAPH Asia 2025, arXiv 2509.09952) estimates base colour, normal, height, roughness and metalness from a texture image. It was trained on MatSynth (~5,700 materials) and ships with ComfyUI nodes. Comfy says the weights and code are **Research-Only** licensed, so they are not usable commercially without checking. — [Ubisoft La Forge](https://www.ubisoft.com/en-us/studio/laforge/news/1i3YOvQX2iArLlScBPqBZs/generative-base-material-an-opensource-prototype-for-pbr-material-estimation-debuting-at-siggraph-asia-2025); [Comfy case page](https://www.comfy.org/customers/ubisoft-chord); [arXiv](https://arxiv.org/abs/2509.09952v1)
- Commercial photo-to-PBR tools (mostly vendor claims):
  - Chaos AI Material Generator (Cosmos): albedo, normal and roughness from one photo, 2K maximum. Baked shadows and oblique angles cause artifacts.
  - Texturity (Mac): up to 8 maps, removes baked lighting from albedo.
  - Texturology (Blender add-on): maps plus 2×/4× AI upscale.
  - Lumion material generator.
  — [Illustrarch on Chaos](https://illustrarch.com/articles/design-softwares/73964-chaos-ai-material-generator.html); [Texturity](https://www.belightsoft.com/products/texturity/); [Texturology on BlenderKit](https://www.blenderkit.com/addons/9d7fb688-d32f-4b21-acb7-a8726d96ddd9); [Lumion guide](https://lumion.com/tips-guides/how-to-use-material-generator)

**Colour accuracy**
- Research capture rigs use cross-polarised lighting to separate diffuse albedo from specular, calibrate colour with an X-Rite ColorChecker (a quadratic response per channel), and judge accuracy with CIEDE2000. Caveats: cross-polarisation shifts the light's white point and CCT, and colour targets still show reflections under it. — [MDPI Applied Sciences 2025](https://www.mdpi.com/2076-3417/15/20/10911); [arXiv 2010.04143](https://arxiv.org/pdf/2010.04143); [TU Darmstadt dissertation](https://tuprints.ulb.tu-darmstadt.de/26761/1/TUDa_TarekAbuHaila_Informatik_Dissertation.pdf); [Activision reflectometer paper](https://www.activision.com/cdn/research/Reflectometer_Material_Capture.pdf)

**Rights and legal**
- Who owns a manufacturer's product photos depends on the contract with the photographer ("work for hire" or not). The photo and the product depicted can carry separate rights. — [Wood Floor Business legal column](https://www.woodfloorbusiness.com/business/legal-advice/article/15130605/its-your-copy-right-dont-get-sued-by-using-others-content)
- Permission to sell a product does not automatically cover using its photos. Get written permission and keep records. — [Doba guide](https://www.doba.com/blog/doba-guides-and-tools/tools-and-integrations/is-it-legal-to-use-supplier-product-images-for-dropshipping-39820)
- Brands publish internet-selling policies. One wood-floor brand states that all its images are its property and require prior authorisation from its marketing department. — [Wickham Hardwood e-commerce policy (PDF, 2024)](https://wickhamhardwood.com/wp-content/uploads/2024/07/Version-EN-Website-E-commerce-Policy-for-Wickham-Hardwood-Flooring-2.pdf); [Florida Tile internet selling policy](https://floridatile.com/internet-selling-policy)
- A court-related blog reports that using others' product photos to advertise the same product is not fair use (US). — [Harvard tagteam feed item](https://tagteam.harvard.edu/hub_feeds/3621/feed_items/2204635/content)

### Inferences
- **Practical pipeline for many SKUs:**
  1. Ask each brand for its **digital face files**: the original inkjet print designs or high-res scans of each face, with physical size. Tile makers produce these for digital printing, so they are the most accurate colour source and already carry real scale. Get a written licence covering 3D/derivative use in the app.
  2. Where face files are unavailable, scan physical samples. Use a service (TAC/Vizoo) for hero products, or an in-house cross-polarised photo rig with a ColorChecker for the long tail.
  3. Generate normal and roughness with Sampler B2M or an AI tool, then **QA against the physical sample** under D65 light on a calibrated screen.
  4. Large-format tiles exceed most scanner beds (13×13 to 55×37 cm). Use face files or stitched photos for those.
- **Relief and gloss** (matte, satin, polished; R-rating texture) matter as much as colour. Store a per-product roughness value or range and a "finish" class, so the polished-reflection path is enabled only where it is real.
- **Thai-market specifics** (Thai PDPA and copyright law) were not researched. A Thai lawyer should review the brand licence template.

### Gaps
- The scope of Sampler's 2025 GenAI removal (whether AI-Powered Image to Material still works) is unconfirmed.
- Current TAC/Vizoo service prices and Thai/Asian scanning-service availability were not found.
- No source was found on whether Thai tile brands supply face files to visualizer vendors.

---

## 7. How existing visualizers achieve realism and colour

### Takeaway
The market splits into three technical families:
- **Photo-based AI visualizers** (Roomvo): ML segmentation and perspective estimation on the customer's own room photo, then the floor texture mapped in. The realism comes from the real photo's lighting.
- **Cloud-rendered 3D planners** (Tilelook, Coohom): an offline renderer in the cloud with large tile libraries.
- **Real-time browser walkthroughs with baked light** (Shapespark-style).

Public technical detail on colour calibration is scarce everywhere.

### Cited Findings
- **Roomvo**
  - Flow: upload a room photo, pick a product, see it in the room. Works on phones and desktops without an app, and is embedded on retailer and manufacturer sites. Home Depot's flooring visualizer is powered by Roomvo. Vendor claims: visualizing shoppers are "5x more likely to convert" and there have been "1B+" visualizations. — [Roomvo flooring retailers](https://get.roomvo.com/solutions/visualizer-flooring-retailers/); [Home Depot corporate](https://corporate.homedepot.com/news/company/dont-leave-it-imagination-use-home-depots-flooring-visualizer-transform-your-space)
  - Roomvo's patent US10817648B1 (Leap Tools Inc., priority 2020-01-30), from its description: ML semantic segmentation of floors, walls, countertops and furniture; a CNN estimating depth, perspective and viewpoint to build a 3D model of the image; and the product's surface detail texture-mapped onto the segmented floor pixels. Roomvo lists US patents 10,817,648, 11,194,952, 11,200,365 and 12,020,311. The patent list comes from a search-result snippet of a Roomvo page; the exact page was not opened. — [Google Patents US10817648B1](https://patents.google.com/patent/US10817648B1/en); [Roomvo site (patent notice seen in search snippet)](https://get.roomvo.com/blog)
  - A retailer blog says Roomvo accounts for the room angle and plank size so the result is proportionally right (secondary source). — [Flooret blog](https://www.flooret.com/blogs/all/roomvo-visualizing-flooring-with-the-room-studio-tool)
- **Tilelook:** browser-based 3D tile and bathroom design with a library of about 200,000 tiles and a cloud-rendering option for users without powerful computers. It publishes content to SketchUp 3D Warehouse. — [Tilelook download/trial](https://design.tilelook.com/en-GB/download); [Tilelook pro version](https://okgres.tilelook.com/en-GB/pro-version); [SketchUp blog](https://blog.sketchup.com/article/modeling-architectonic-tile-conversation-tilelook)
- **Coohom:** a cloud 3D design platform offering photorealistic visualisation. — [Coohom article](https://www.coohom.com/article/2d-flooring-tile-vs-3d-tile-visualization-key-differences-for-designers)
- **Cyncly:**
  - Cyncly Scan: LiDAR room capture with AI furniture removal.
  - Blueprint.AI (May 2025): commercial-flooring take-offs "blueprint to bid in under 80 seconds".
  - Its flooring page advertises "AI-powered visuals".
  - No photo-based flooring visualizer from Cyncly was confirmed.
  — [Cyncly AI](https://www.cyncly.com/about-us/cyncly-ai); [Floor Trends on Cyncly AI strategy](https://www.floortrendsmag.com/articles/113781-cyncly-advances-ai-and-integration-strategy-after-first-major-industry-conference)
- **Tile e-commerce photoreal renders:** a CGI studio case study for a tile retailer (not read in detail). — [CGIFurniture TileShop case study](https://cgifurniture.com/case-study/photorealistic-tile-visualization-tileshop/)

### Inferences
- Roomvo-style photo visualizers look "real" because the lighting, furniture and camera come from a real photo. They do not, however, give an accurate layout or piece count. A Three.js app's advantage is exact layout and counting plus 3D rotation, so it should not try to compete on photoreal lighting in "my room" mode. It should compete on accuracy, while the showcase scenes with baked light, and an optional path-traced still, carry the beauty.
- A photo-based "see it in my room" feature could be added later via a segmentation model, but that is a separate product; the patents above (US) indicate IP risk in the US, not necessarily in Thailand (unverified).

### Gaps
- No public information was found on how Roomvo, Tilelook or Coohom calibrate product colour, or on what texture specification they require from manufacturers.
- The claims of Roomvo's patents were not read; only the description was.

---

## 8. AR option: WebXR on Android, USDZ Quick Look on iOS

### Takeaway
On Android Chrome, WebXR AR (ARCore) works with hit-testing. Plane detection has long been behind a developer trial or flag, so its shipped status in 2026 is unconfirmed. On iOS, no browser engine supports WebXR AR. The route there is AR Quick Look with a USDZ, which model-viewer can auto-generate at click time. For floors, AR is best used as a "place a sample patch or a room-sized rug of this product" feature, not as true floor replacement.

### Cited Findings
- On Chrome, WebXR uses ARCore on supported Android devices. Google's feature table lists anchors, depth and lighting estimation as shipped, and Plane Detection as "Developer Trial" (page date unknown). A Chromium "Intent to Ship: WebXR Plane Detection" exists, behind the flag `webxr-plane-detection`. — [Google ARCore WebXR comparison](https://developers.google.com/ar/develop/webxr/arcore-comparison?hl=en); [blink-dev Intent to Ship](https://groups.google.com/a/chromium.org/g/blink-dev/c/FaVm-dsox4U); [W3C Plane Detection Module](https://immersive-web.github.io/plane-detection)
- On iOS all browsers use WebKit, which does not implement WebXR AR (forum statement). USDZ is "ready to use in Quick Look for iOS, iPadOS and visionOS". — [Apple developer forum](https://developer.apple.com/forums/thread/744304); [WebKit blog: spatial web](https://webkit.org/?p=17118)
- model-viewer:
  - WebXR is the default AR mode (Chrome 83+ on Android). Scene Viewer and Quick Look are the native fallbacks.
  - `ar-placement` defaults to floor and can be set to wall.
  - If `ios-src` is omitted, the USDZ "will instead be auto-generated when the user clicks the AR button on iOS". The auto-generated USDZ does not support animations.
  - DOM content cannot flow into Scene Viewer or Quick Look. WebXR needs HTTPS (and `xr-spatial-tracking` in iframes). `xr-environment` lighting estimation affects only WebXR.
  — [model-viewer AR examples](https://modelviewer.dev/examples/augmentedreality/)
- Three.js r185 added WebXR support to WebGPURenderer. — [three.js releases](https://www.github.com/mrdoob/three.js/releases)
- Needle Engine claims WebXR AR on iOS via App Clips. This is a vendor claim. — [Needle docs](https://engine.needle.tools/docs/how-to-guides/xr/)

### Inferences
- **Practical AR design:**
  - Export the *currently laid-out floor* (the same merged mesh plus baked textures, clipped to the room polygon or to a 2×2 m sample patch) to GLB for WebXR/Scene Viewer, and to USDZ for Quick Look. Three.js has a `USDZExporter` addon; model-viewer auto-generation also works.
  - The user places it on the floor with floor placement. There is no occlusion by real furniture, and it sits as a plane on top of the existing floor. So it is a "how does this colour or size look in my light" tool, not a renovation preview.
  - Keep textures ≤2K in the export, because Quick Look also has memory limits (unverified).
- Wall finishes in AR would use `ar-placement="wall"` with a sample panel.

### Gaps
- Whether WebXR plane detection is enabled by default in Chrome Android as of late 2026 is unconfirmed.
- No sources were found on AR Quick Look texture or size limits, or on Apple RoomPlan-style web access.
- The `USDZExporter` addon details (supported material features) were not verified in this session.
