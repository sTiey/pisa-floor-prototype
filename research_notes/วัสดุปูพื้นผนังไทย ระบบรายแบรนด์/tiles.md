# Thai-market floor and wall tiles (ceramic, porcelain, granito): sizes, packing, prices, real SKUs, quantity rules, 3D attributes

Research date: 2026-12-04. All HomePro prices were read from live product pages on 2026-12-04. Thai Watsadu prices come from search-result snippets on the same day: the pages return HTTP 403 to automated fetch, so the date the price was posted is unknown. Product rows (51 SKUs/models, 10 brands) are in `tiles_products.csv` in this folder. Session limit: the shared web-search budget ran out partway through. Topics not yet searched are listed under Gaps.

Conventions used below: "list" = the selling price HomePro shows, "orig" = struck-through price, "final" = HomePro's "ราคาสุดท้าย" after extra discount. THB/m2 values marked "computed" are price ÷ m2/box, worked out by me. All other figures are as printed on the source. Citations marked "search snippet" come from search-engine summaries, not a page I opened. Each points to one URL from that result set, so the exact page behind the figure may differ (affects: Siria/Intanin 15x90, COTTO Forest Walnut/River Wood, Liner Wood, KENZAI small formats, 45° grinding fee, Symphony 8 pcs, Thai Watsadu and Boonthavorn prices).

---

## 1. Standard tile sizes (cm and real work size mm) for floors and walls, from common to rare, and usual thickness

### Takeaway
Thai retailers sell tiles by **nominal size**: cm for porcelain and large formats, inches for older ceramic floor and wall formats. The core floor formats are 60x60, 60x120, 30x60, 40x40 (16x16 in), plus wood-look planks 20x120 and 15x90. Wall formats are 25x40 (10x16 in), 30x60, 30x45 (12x18 in), 20x30 (8x12 in) and 20x40 (8x16 in). No retailer page gave a real work size (actual mm). Thickness runs from 8 to 10 mm for floor and wall bodies, 4 mm for glass mosaic, 6 mm for porcelain trim and 16 mm for terracotta stair nosing. No 20 mm product was found.

### Cited Findings
- 60x60 cm (24x24 in) is the dominant floor size. Many COTTO, TARA, CERGRES models are sold as 4 pcs = 1.44 m2/box — [HomePro search results](https://www.homepro.co.th/p/1038687); [COTTO Madrid 60x60, 8 mm](https://www.homepro.co.th/p/1264291)
- 60x60 thicknesses printed: COTTO Madrid 8 mm, COTTO Santorini R11 8 mm, COTTO Pimo R11 8 mm. CERGRES Renato has a depth of .92 cm (≈9.2 mm). TARA Granito Beige Nano has a depth of .88 (≈8.8 mm) — [1264291](https://www.homepro.co.th/p/1264291), [1274522](https://www.homepro.co.th/p/1274522), [1303510](https://www.homepro.co.th/p/1303510), [1141125](https://www.homepro.co.th/p/1141125), [1038687](https://www.homepro.co.th/p/1038687)
- 60x120 cm (24x48 in) is sold as 2 pcs = 1.44 m2/box. Thicknesses: COTTO Quarry 9 mm, COTTO Alba Crema 10 mm, DURAGRES Preen depth .9 cm, DURAGRES Misty depth .82 — [1297053](https://www.homepro.co.th/p/1297053), [1273985](https://www.homepro.co.th/p/1273985), [1282924](https://www.homepro.co.th/p/1282924), [1317431](https://www.homepro.co.th/p/1317431)
- UMI Group markets DURAGRES/CERGRES 60x120 as its "large tile" format — [Kaohoon PR](https://www.kaohoon.com/pr/808664)
- Thai Watsadu lists many 60x120 "กระเบื้องแกรนิตโต้" models (KASSA, DURAGRES), each "(กล่อง 2 แผ่น)" — [Thai Watsadu Marquina Nero](https://www.thaiwatsadu.com/th/product/%E0%B8%81%E0%B8%A3%E0%B8%B0%E0%B9%80%E0%B8%9A%E0%B8%B7%E0%B9%89%E0%B8%AD%E0%B8%87%E0%B9%81%E0%B8%81%E0%B8%A3%E0%B8%99%E0%B8%B4%E0%B8%95%E0%B9%82%E0%B8%95%E0%B9%89-DURAGRES-%E0%B8%A3%E0%B8%B8%E0%B9%88%E0%B8%99-%E0%B8%A1%E0%B8%B2%E0%B8%A3%E0%B9%8C%E0%B8%84%E0%B8%B4%E0%B8%99%E0%B9%88%E0%B8%B2-%E0%B9%80%E0%B8%99%E0%B9%82%E0%B8%A3-%E0%B8%82%E0%B8%99%E0%B8%B2%E0%B8%94-60-x-120-%E0%B8%8B%E0%B8%A1-(%E0%B8%81%E0%B8%A5%E0%B9%88%E0%B8%AD%E0%B8%87-2-%E0%B9%81%E0%B8%9C%E0%B9%88%E0%B8%99)-%E0%B8%AA%E0%B8%B5%E0%B8%94%E0%B8%B3-Random-60343598) (search snippet)
- 30x60 cm (12x24 in) is used for both wall and floor. COTTO Grand Marfil wall has a depth of 0.9 cm. CAMPANA Bituminous floor is 9.2 mm — [1154619](https://www.homepro.co.th/p/1154619), [1210562](https://www.homepro.co.th/p/1210562)
- 40x40 cm (16x16 in) ceramic floor: SOSUCO Sandsamo has a depth field of ".5" cm. That value looks doubtful, so it was left blank in the CSV — [1109418](https://www.homepro.co.th/p/1109418)
- Wood-look planks: 20x120 cm (8x48 in), e.g. COTTO Woodcraft at 1 cm, and 15x90 cm (6x36 in), e.g. TARA Kankrao at 1 cm. The TARA Mayon 20x120 depth field reads "10.5" with an inconsistent unit — [1245600](https://www.homepro.co.th/p/1245600), [1214745](https://www.homepro.co.th/p/1214745), [1251212](https://www.homepro.co.th/p/1251212)
- Wall-tile sizes on HomePro's COTTO wall listing: 10x16 in (25x40 cm, the most numerous), 8x12 in, 12x18 in, 30x45 cm, 25x40 cm, 30x60 cm, 12x24 in — [HomePro COTTO wall listing](https://www.homepro.co.th/brand/COTTOTILES?ca=FLO0207)
- The 10x16 in wall tile is printed as 25x40 cm, depth 0.9 cm (COTTO Gloss White) — [1008813](https://www.homepro.co.th/p/1008813)
- Small formats seen: DURAGRES 8x8 in and 12x12 in floor tiles, DURAGRES 8x16 in wall tiles, KENZAI 30x30 cm and 10x10 cm granito/terracotta — [1317431 related block](https://www.homepro.co.th/p/1317431); KENZAI per search snippet of [HomePro listing](https://www.homepro.co.th/p/1248982)
- Mosaic: 30x30 cm sheets. TARA glass mosaic has a depth of 0.4 cm. One HomePro listing reads "30x30x0.60 ซม." — [1251100](https://www.homepro.co.th/p/1251100), [1036503](https://www.homepro.co.th/p/1036503) (search title)
- Trim: COTTO porcelain stair-nosing/edge piece, 6 mm thick. KENZAI terracotta stair nosing "6x13 นิ้ว", 1.6 cm thick — [1257989](https://www.homepro.co.th/p/1257989), [1272827](https://www.homepro.co.th/p/1272827)
- Searches for 120x120 cm and 120x240 cm in Thailand found only 60x120 at HomePro. The only 120x240 slab results came from a UAE retailer (7 mm) — [search result: Tileking UAE](https://tileking.ae/collections/slabs-1/products/concrea-plain-white)
- A search for 20 mm (2 cm) 60x60 outdoor porcelain found only 8–9 mm products. The R11 outdoor tiles found are 8 mm — [1274522](https://www.homepro.co.th/p/1274522), [1303510](https://www.homepro.co.th/p/1303510)

### Inferences
- Common-to-rare ranking from retailer listing density (my inference). Floors: 60x60 > 60x120 > 30x60 ≈ 40x40 > 20x120 / 15x90 planks > 30x30 / 20x20. Walls: 25x40 > 30x60 > 30x45 / 20x30 / 20x40. 80x80, 120x120, 120x240 and 20 mm pavers were not visible in mainstream retail data and look like special order or project items.
- HomePro's "ความลึก (ซม.)" field is often the thickness in cm (.82, .88, .9, .92). It contains errors (".5", "10.5", "1"), so a web app should store thickness from the manufacturer's sheet, not from retailer fields.

### Gaps
- Real work sizes (e.g. 597x597 or 598x1198 mm) and caliber codes were not printed on any retailer page reached. Manufacturer data sheets are needed.
- Not found in Thai retail data during this session: 80x80, 75x75, 120x120, 120x240+ slabs, 20 mm porcelain pavers. The search budget ran out before targeted brand-site searches.

---

## 2. Pieces per box, m2 per box, box weight — real examples per brand

### Takeaway
Packing is very regular for each size. 60x60 = 4 pcs = 1.44 m2. 60x120 = 2 pcs = 1.44 m2. 30x60 = 8 pcs = 1.44 m2. 40x40 = 6 pcs = 0.96 m2. 25x40 wall = 10 pcs = 1.00 m2. Wood planks vary by brand: 20x120 = 4 pcs/0.96 m2 (COTTO) or 5 pcs/1.20 m2 (TARA), and 15x90 = 8 pcs/1.08 m2 or 9 pcs/1.215 m2. The m2/box figure is always nominal size × pcs. Box weight is not reliably published: HomePro's weight field is ambiguous and inconsistent.

### Cited Findings
- 60x60: 4 pcs, 1.44 m2 — COTTO Madrid [1264291](https://www.homepro.co.th/p/1264291), COTTO Santorini [1274522](https://www.homepro.co.th/p/1274522), CERGRES Renato [1141125](https://www.homepro.co.th/p/1141125), TARA Granito [1038687](https://www.homepro.co.th/p/1038687)
- 60x120: 2 pcs, 1.44 m2 — DURAGRES Misty [1317431](https://www.homepro.co.th/p/1317431), DURAGRES Preen [1282924](https://www.homepro.co.th/p/1282924), COTTO Quarry [1297053](https://www.homepro.co.th/p/1297053), COTTO Alba [1273985](https://www.homepro.co.th/p/1273985). KASSA Travertino Sand at Thai Watsadu: "1 กล่องปูได้ 1.44 ตร.ม." (search snippet)
- 30x60: 8 pcs, 1.44 m2 — COTTO Grand Marfil wall [1154619](https://www.homepro.co.th/p/1154619), CAMPANA Bituminous floor [1210562](https://www.homepro.co.th/p/1210562). All COTTO Symphony / Calliope 30x60 wall models also show 8 pcs per box — [search snippet, HomePro](https://www.homepro.co.th/p/1315909)
- 40x40 (16x16 in): 6 pcs, 0.96 m2 — SOSUCO Sandsamo [1109418](https://www.homepro.co.th/p/1109418). DURAGRES Kara is also 0.96 m2 — [1317431 related](https://www.homepro.co.th/p/1317431)
- 25x40 (10x16 in) wall: 10 pcs, 1 m2 — COTTO Gloss White [1008813](https://www.homepro.co.th/p/1008813)
- 30x45 wall: COTTO Aurora White PM, 0.81 m2/box — [HomePro listing](https://www.homepro.co.th/brand/COTTOTILES?ca=FLO0207)
- 20x120: COTTO Woodcraft is 4 pcs, 0.96 m2 [1245600](https://www.homepro.co.th/p/1245600). TARA Mayon is 5 pcs, 1.2 m2 [1251212](https://www.homepro.co.th/p/1251212). Snippets list COTTO Forest Walnut and River Wood at 4 pcs/0.96 m2 and TARA Ozono at 5 pcs/1.2 m2 — [HomePro search snippets](https://www.homepro.co.th/p/1173035)
- 15x90: TARA Kankrao is 8 pcs, 1.08 m2 [1214745](https://www.homepro.co.th/p/1214745). "Siria" is 9 pcs, 1.215 m2/box. "Intanin" is 8 pcs, 1.08 m2 — [HomePro search snippet](https://www.homepro.co.th/p/1214744)
- Trims: COTTO MT 4SL-Ex-6110 is 20 pcs, 0.05 m2/box [1257989](https://www.homepro.co.th/p/1257989). KENZAI Florence Rosa stair nosing is 6 pcs, 0.50 m2/box [1272827](https://www.homepro.co.th/p/1272827)
- Mosaic is sold per sheet ("EA"), with no box quantity printed — TARA Rocky [1251100](https://www.homepro.co.th/p/1251100). GLASCERA is priced "/Each" — [1291522](https://www.homepro.co.th/p/1291522) (snippet)
- HomePro "น้ำหนัก" values (unit basis not stated): Madrid 60x60 8 mm 4.6 kg; Santorini 60x60 4.6 kg; CERGRES 60x60 7 kg; TARA 60x60 7.1 kg; DURAGRES Misty 60x120 13.75 kg; DURAGRES Preen 60x120 7.25 kg; COTTO Quarry 60x120 9.94 kg; COTTO Alba 60x120 11.11 kg; Grand Marfil 30x60 3.94 kg; CAMPANA 30x60 2.51 kg; COTTO 25x40 wall 1.46 kg — pages listed above

### Inferences
- The m2/box values equal pcs × nominal area exactly: 4×0.36=1.44, 8×0.18=1.44, 6×0.16=0.96, 10×0.10=1.0. An app can derive m2/box = pcs × nominal W × L, but should still store the printed value.
- Weight check (my arithmetic): CERGRES 60x60 at 9.2 mm and 7 kg works out to about 19.4 kg/m2, which fits a per-piece weight for porcelain. DURAGRES Preen 60x120 at 9 mm and 7.25 kg works out to only ~10 kg/m2, which fits neither a per-piece nor a per-box reading. HomePro weight data is therefore unreliable, and no kg/box value was put in the CSV.

### Gaps
- Box weights (kg/box) and pallet quantities were not found from any primary source. Manufacturer catalogues or packing lists are needed.
- No pcs/box figures were seen for 80x80, 120x120 or slab formats.

---

## 3. Real products: 30+ SKUs across brands

### Takeaway
`tiles_products.csv` holds 51 rows across 10 brands: COTTO 24, TARA 9, DURAGRES 7, CERGRES 3, KASSA 3, SOSUCO 1, CAMPANA 1, KENZAI 1, EAST ATHENA 1, GLASCERA 1. 19 rows have a full spec read from the product page; the rest have partial data from related-product blocks, listings or search snippets. The rows cover glazed ceramic floor and wall, glazed porcelain, plain "granito" porcelain, polished/glossy, matte and structured finishes, R10/R11 anti-slip, wood planks 15x90 and 20x120, 60x120 large format, glass and porcelain mosaics, and porcelain and terracotta trims. Gaps: no Dynasty and no UMI-branded SKUs (UMI sells as DURAGRES/CERGRES), no 120x120/slab, no 20 mm paver.

### Cited Findings
Fully specified rows. All prices are per box unless noted, HomePro, 2026-12-04:

| Brand | Model | SKU | Size / thk | pcs / m2 per box | Finish, faces, shade | Absorption, slip | List / orig / final THB | Source |
|---|---|---|---|---|---|---|---|---|
| COTTO | Madrid White PM (glazed ceramic) | 1264291 | 60x60 / 8 mm | 4 / 1.44 | matte, 6 faces, V2 | 3–6% BIIa, NO | 499 / 699 / 484.03 | [link](https://www.homepro.co.th/p/1264291) |
| COTTO | Santorini Beige R11 PM (glazed porcelain) | 1274522 | 60x60 / 8 mm | 4 / 1.44 | rough, 6, V2 | 0.5–3% BIb, R11 | 599 / 719 / 581.03 | [link](https://www.homepro.co.th/p/1274522) |
| COTTO | Pimo Grey R11 PM | 1303510 | 60x60 / 8 mm | 4 / 1.44 | rough, 6, V2 | 0.5–3% BIb, R11 | 599 / 719 / 581.03 | [link](https://www.homepro.co.th/p/1303510) |
| CERGRES | Renato Grey A | 1141125 | 60x60 / ~9.2 | 4 / 1.44 | matte, 4, V1 | –, R10 | 247 / 549 (clearance) | [link](https://www.homepro.co.th/p/1141125) |
| TARA | Granito Beige Nano New | 1038687 | 60x60 / ~8.8 | 4 / 1.44 | glossy, 0, V1 | –, NO | 269 / 419 | [link](https://www.homepro.co.th/p/1038687) |
| DURAGRES | Misty Grey A | 1317431 | 60x120 / ~8.2 | 2 / 1.44 | matte, 6, V2 | –, NO | 599 / 999 / 581.03 | [link](https://www.homepro.co.th/p/1317431) |
| DURAGRES | Preen Pearl Grey A | 1282924 | 60x120 / ~9 | 2 / 1.44 | glossy, 5, V2 | –, NO | 999 / – / 969.03 | [link](https://www.homepro.co.th/p/1282924) |
| COTTO | Quarry White PM | 1297053 | 60x120 / 9 mm | 2 / 1.44 | matte, 5, V2 | 0.5% BIa, NO | 1,699 / – / 1,648.03 | [link](https://www.homepro.co.th/p/1297053) |
| COTTO | Alba Crema Beige PM | 1273985 | 60x120 / 10 mm | 2 / 1.44 | rough MOULDS, 12, V4 | 0.5% BIa, R10 | 2,019 / – / 1,764.43 | [link](https://www.homepro.co.th/p/1273985) |
| CAMPANA | Bituminous Blanco Grey PM | 1210562 | 30x60 / 9.2 mm | 8 / 1.44 | matte, 6 | BIb, NO | 749 / 899 / 726.53 | [link](https://www.homepro.co.th/p/1210562) |
| COTTO | Grand Marfil Beige (HYG), wall | 1154619 | 30x60 / 0.9 cm | 8 / 1.44 | glossy, 8, V2 | – | 899 / – / 857 | [link](https://www.homepro.co.th/p/1154619) |
| COTTO | Gloss White PM, wall | 1008813 | 25x40 / 0.9 cm | 10 / 1.0 | glossy, 0, V1, not rectified | – | 289 / 369 / 280.33 | [link](https://www.homepro.co.th/p/1008813) |
| SOSUCO | Sandsamo Brown A (ceramic) | 1109418 | 40x40 / ? | 6 / 0.96 | matte, 0, V1, not rectified | –, NO | 225 / 279 / 218.25 | [link](https://www.homepro.co.th/p/1109418) |
| COTTO | Woodcraft Ash Grey HYG PM | 1245600 | 20x120 / 10 mm | 4 / 0.96 | rough MOULDS, 12, V2 | –, R10 | 1,099 / – / 1,066.03 | [link](https://www.homepro.co.th/p/1245600) |
| TARA | Mayon Brown A | 1251212 | 20x120 / ? | 5 / 1.2 | matte MOULDS, 5 | –, NO | 557 / 1,199 | [link](https://www.homepro.co.th/p/1251212) |
| TARA | Kankrao Beige | 1214745 | 15x90 / 10 mm | 8 / 1.08 | matte MOULDS, 6 | –, NO | 497 / 899 | [link](https://www.homepro.co.th/p/1214745) |
| TARA | Rocky Two-tone glass mosaic | 1251100 | 30x30 sheet / 4 mm | per sheet | – | wall only | 99 / 159 / 96.03 per sheet | [link](https://www.homepro.co.th/p/1251100) |
| COTTO | MT 4SL-Ex-6110 porcelain nosing/edge | 1257989 | size conflict / 6 mm | 20 / 0.05 | glossy, rounded edge | 0.5–3% | 1,469 | [link](https://www.homepro.co.th/p/1257989) |
| KENZAI | Florence Rosa terracotta stair nosing | 1272827 | 6x13 in (conflict) / 16 mm | 6 / 0.50 | – | <3% | 2,119 / final 1,861.43 | [link](https://www.homepro.co.th/p/1272827) |

- Thai Watsadu 60x120 per box (search snippets): KASSA KS60120-IFG010 Dynamic White 587 (~407.64 THB/m2); KASSA Travertino Sand 877; KASSA NEW-D61231 black 817 (orig 1,438); DURAGRES Marquina Nero 1,150 — [Thai Watsadu search results](https://www.thaiwatsadu.com/th/product/%E0%B8%81%E0%B8%A3%E0%B8%B0%E0%B9%80%E0%B8%9A%E0%B8%B7%E0%B9%89%E0%B8%AD%E0%B8%87%E0%B9%81%E0%B8%81%E0%B8%A3%E0%B8%99%E0%B8%B4%E0%B8%95%E0%B9%82%E0%B8%95%E0%B9%89-KASSA-%E0%B8%A3%E0%B8%B8%E0%B9%88%E0%B8%99-KS60120-IFG010-%E0%B9%84%E0%B8%94%E0%B8%99%E0%B8%B2%E0%B8%A1%E0%B8%B4%E0%B8%84-%E0%B8%82%E0%B8%99%E0%B8%B2%E0%B8%94-60-x-120-%E0%B8%8B%E0%B8%A1-(%E0%B8%81%E0%B8%A5%E0%B9%88%E0%B8%AD%E0%B8%87-2-%E0%B9%81%E0%B8%9C%E0%B9%88%E0%B8%99)-%E0%B8%AA%E0%B8%B5%E0%B8%82%E0%B8%B2%E0%B8%A7-60426650)
- Boonthavorn 60x120 granito: about 1,400–2,300 THB/box depending on design, e.g. "Earth Grey" ≈1,869 and many designs ≈2,300 (search-result summary; the page is JS-rendered and could not be read) — [Boonthavorn granito](https://www.boonthavorn.com/boonthavorn-wall-floor/shop-by-type/granito?p=7)
- Further priced models are in the CSV: TARA Super White Cream 459, Timmy Grey 529, Sugar Beige II 223; COTTO Narella 1,149, Hideaway 999, Dosca 949, Beriche 619, Palermo 20x120 999, Gridstone 16x16 in 339; COTTO walls Symphony 719, Savuti 1,029, Aurora Deco 289, Rita 289, English Garden 359, Luna 235; CERGRES Uzi 549, Bravia 579; COTTO Emstone 959; EAST ATHENA Sela 559; DURAGRES Kara 209, Tex 229, Geo 289, Dizzy Green mosaic 49; GLASCERA mosaic 159; COTTO porcelain mosaic MT 1S-6110 109 — [1038687](https://www.homepro.co.th/p/1038687), [1274522](https://www.homepro.co.th/p/1274522), [COTTO wall listing](https://www.homepro.co.th/brand/COTTOTILES?ca=FLO0207), [1210562](https://www.homepro.co.th/p/1210562), [1154619](https://www.homepro.co.th/p/1154619), [1317431](https://www.homepro.co.th/p/1317431)
- Dynasty: "Dynasty Tiletop" is described as a ceramic/porcelain tile maker and distributor with 201 branches in Thailand. No product or price data was found — [ThaiPR](https://www.thaipr.net/?p=3526484)

### Inferences
- HomePro's "A" suffix (e.g. "Renato Grey A") and "PM" suffix (COTTO) appear to be grade or channel codes. HomePro has a "Grade: PM" field, but no definition was found.
- PEI is not printed on any Thai retail page reached. The app should treat PEI as optional and source it from manufacturer sheets.

### Gaps
- No Dynasty, UMI-branded (other than DURAGRES/CERGRES), Global House, Dohome, Mega Home or SCG Home SKUs. Thai Watsadu returned 403, Boonthavorn is JS-only, and the search budget was exhausted.
- PEI ratings and manufacturer article codes (as opposed to retailer SKUs) are missing for all rows.

---

## 4. Price tiers (THB per m2) per tile type

### Takeaway
The tier figures below are computed from 2026-12-04 retail prices. Promotions are deep (−20% to −55%), so the list price and the struck-through "orig" price differ a lot. An app should store both.

### Cited Findings
Each price below is per box from the cited page. The THB/m2 figure is the price ÷ m2/box.
- 60x60 porcelain/granito: TARA Sugar Beige II 223 (≈155/m2); CERGRES Renato 247 (≈172, clearance); TARA Granito Beige Nano 269 (≈187); TARA Super White 459 (≈319); TARA Timmy 529 (≈367); COTTO R11 outdoor 599 (≈416); COTTO Beriche 619; COTTO Dosca 949; COTTO Hideaway 999; COTTO Narella 1,149. The last four assume 1.44 m2/box, which is not printed in the related block (≈430 / 659 / 694 / 798) — [1038687](https://www.homepro.co.th/p/1038687), [1141125](https://www.homepro.co.th/p/1141125), [1274522](https://www.homepro.co.th/p/1274522)
- 60x60 glazed ceramic: COTTO Madrid 499 (≈347/m2, the page also shows 346.53) — [1264291](https://www.homepro.co.th/p/1264291)
- 60x120: KASSA Dynamic 587 (≈408); DURAGRES Misty 599 (≈416); KASSA NEW-D61231 817 (≈567); KASSA Travertino 877 (≈609); DURAGRES Preen 999 (≈694); DURAGRES Marquina Nero 1,150 (≈799); COTTO Quarry 1,699 (≈1,180); COTTO Alba 2,019 (≈1,402). Boonthavorn models at 1,400–2,300/box work out to ≈972–1,597/m2 — sources in Q3
- Wood planks: TARA Ozono 20x120 547 (≈456); TARA Mayon 557 (≈464); TARA Kankrao 15x90 497 (≈460); TARA Manjaro 899 (≈749); COTTO Woodcraft 1,099 (≈1,145) — [1251212](https://www.homepro.co.th/p/1251212), [1214745](https://www.homepro.co.th/p/1214745), [1245600](https://www.homepro.co.th/p/1245600)
- 30x60 floor porcelain: CERGRES Uzi 549 (≈381); CAMPANA Bituminous 749 (≈520); COTTO Emstone 959 (≈666) — [1210562](https://www.homepro.co.th/p/1210562)
- Wall ceramic: 25x40 at 1 m2/box is 235–289/m2 (COTTO Luna 235 for 8x12 in, Gloss White 289) — [1008813](https://www.homepro.co.th/p/1008813), [listing](https://www.homepro.co.th/brand/COTTOTILES?ca=FLO0207). 30x60 wall: EAST ATHENA Sela 559 (≈388), COTTO Symphony 719 (≈499), COTTO Grand Marfil 899 (≈624) — [1154619](https://www.homepro.co.th/p/1154619)
- 40x40 ceramic floor: SOSUCO Sandsamo 225 (≈234, the page shows 234.38); DURAGRES Kara 209 (≈218) — [1109418](https://www.homepro.co.th/p/1109418)
- Mosaic 30x30 sheet, per sheet: DURAGRES glass 49, TARA glass 99, GLASCERA glass 159, COTTO porcelain 109 — [1251100](https://www.homepro.co.th/p/1251100), [1317431](https://www.homepro.co.th/p/1317431)
- Trim: KENZAI terracotta nosing is ≈4,238 THB/m2 at list (page figure). COTTO porcelain edge piece is 1,469 per 0.05 m2 box — [1272827](https://www.homepro.co.th/p/1272827), [1257989](https://www.homepro.co.th/p/1257989)
- Installation labour (for reference): HomePro's tiling service for ≤10 m2 costs 1,000 THB/m2 incl. VAT. The same page shows 1,250 THB/m2 in another place — [1109418](https://www.homepro.co.th/p/1109418). Grinding a 45° tile edge costs 100 THB per metre (HomePro service listing, search snippet) — [HomePro service](https://www.homepro.co.th/p/263383)

### Inferences
Proposed tiers (THB/m2, from the data above):
- Glazed ceramic floor 40x40/60x60: budget 200–250, mid 300–350.
- Glazed ceramic wall: budget 235–300 (25x40), mid 380–500 (30x60), premium 600–700 (30x60 decor/marble).
- Porcelain/granito 60x60: budget 150–200 (TARA, clearance CERGRES), mid 300–430, premium 650–800+ (COTTO designer lines).
- 60x120: budget ~400–420, mid 550–800, premium 1,000–1,600 (COTTO BIa, Boonthavorn).
- Wood planks: budget 450–470, mid ~750, premium ~1,150.
- Outdoor R11 60x60: ~416.
- Glass mosaic: ~540–1,770/m2 (my arithmetic: 30x30 sheet = 0.09 m2, so about 11.1 sheets/m2).

### Gaps
- No Thai price data for 120x120, slabs, 20 mm pavers, skirting pieces or porcelain stair treads.
- No price history: promotion depth changes weekly.

---

## 5. Calculation and installation rules (joints, patterns, waste %, cuts/offcuts, box rounding, lot/shade)

### Takeaway
The practical quantity rule is: boxes = ceil(net area × (1 + spare %) ÷ m2 per box). HomePro's own calculator only asks for area and a spare % (suggesting ~5%). Generic Thai-language calculators use pattern-based waste: straight 10%, brick 12%, diagonal 15%, herringbone 18%. Thai retail spacers come in 1, 1.5, 2 and 3 mm, and leveling clips in 1.5 mm. Rules on offcut reuse, cut counting, shade lot and caliber were not found in a citable Thai source.

### Cited Findings
- HomePro tile calculator (on tile product pages): the user enters the area, or splits the room into rectangles of width × length. Spare options are "เพิ่มสำรอง" (the page suggests about 5%, or consulting a designer or tiler), "ไม่ต้องการสำรอง", or "อื่นๆ" (custom %). The output is the total m2 and the number of boxes to order. No rounding rule is printed — [1109418](https://www.homepro.co.th/p/1109418)
- Thai-language calculator (miniwebtool) default waste: Straight/grid 10%, Brick 12%, Diagonal 15%, Herringbone 18%. Its guidance says 5–10% for straight, 10–15% for diagonal, 15–20% for herringbone, and +5% for complex rooms with corners or alcoves. Its example (88 tiles → 9 boxes) implies rounding up to whole boxes — [miniwebtool TH tile calculator](https://miniwebtool.com/th/เครื่องคำนวณกระเบื้อง/)
- The same tool's typical joint widths, in inches: 12x12 tile 1/8"–1/4", 12x24 1/8"–3/16", 24x24 1/8"–3/16", 4x4 and 3x6 1/16"–1/8". Unsanded grout for joints ≤1/8", sanded above that — [miniwebtool](https://miniwebtool.com/th/เครื่องคำนวณกระเบื้อง/)
- A miniwebtool grout guide (search snippet) gives about 2–3 mm for standard interior wall tile and 3–5 mm for floor tile — [miniwebtool grout calculator](https://miniwebtool.com/th/เครื่องคำนวณยาแนวกระเบื้อง/)
- Inch Calculator: "For the average installation, 10% extra" (snippet) — [inchcalculator](https://inchcalculator.com/tile-calculator)
- HomePro sells spacers in 1.0, 1.5, 2.0 and 3.0 mm (TARA, Crocodile; one 3 mm pack has 200 pieces) and leveling clips TARA DL-D01 in 1.5 mm — [TARA 1.0 mm](https://www.homepro.co.th/p/1092104), [TARA 2.0 mm](https://www.homepro.co.th/p/1092057), [TARA 3.0 mm](https://www.homepro.co.th/p/1255588), [3 mm 200 pcs](https://www.homepro.co.th/p/1069769), [clips on 1264291](https://www.homepro.co.th/p/1264291)
- Grout joint ranges by product: SikaTile-630 TG Wide Gap is for 1–6 mm joints — [Sika TDS PDF](https://tha.sika.com/content/dam/dms/th01/m/sikatile-630-tgwidegap.pdf). The Sika Thin Gap grout is for 0.5–2 mm (search snippet of the Sika flyer; the PDF returned 404 when fetched) — [SikaTile Flyer](https://tha.sika.com/dam/dms/th01/c/SikaTile%20Flyer.pdf)
- Many large-format items are "PRE-ORDER" and "ไม่สามารถเปลี่ยนคืนสินค้าได้" (non-returnable): DURAGRES Misty and Preen 60x120, COTTO Madrid, COTTO MT nosing — [1317431](https://www.homepro.co.th/p/1317431), [1282924](https://www.homepro.co.th/p/1282924), [1257989](https://www.homepro.co.th/p/1257989)
- Back-butter tiles larger than 10x10 in: "ปาดกาวซีเมนต์บาง ๆ ลงบนหลังกระเบื้องให้ทั่ว" — [Weber 2-in-1 page](https://www.homepro.co.th/p/1107110)

### Inferences
- Suggested app rule set, combining the sources (my synthesis):
  - joint default 1.5–2 mm for rectified porcelain on floors (matching the 1.5 mm clips);
  - 2–3 mm for wall ceramic;
  - 3–5 mm for non-rectified floor ceramic;
  - waste: straight 5–10%, 1/2 or 1/3 offset 10–12%, diagonal 15%, herringbone 15–20%;
  - +5% for rooms with many corners;
  - more waste for large formats in small rooms, because offcuts are rarely reusable when a cut piece is larger than half a tile. This is not sourced; verify with installers.
- Because large-format and special-order items are non-returnable, the "spare from the same lot" practice is commercially important. The app should suggest buying spare boxes in the same order.

### Gaps
- No Thai primary source found for: how cut edge tiles are counted, offcut reuse rules, recommended joint width per brand, or shade/caliber lot advice. The web-search budget ran out before these searches. Suggested next sources: COTTO/SCG installation guides, TIS installation code, Jorakay/Lanko manuals.

---

## 6. Accessories per m2: adhesive, grout, clips/spacers, trims, skirting — consumption and prices

### Takeaway
Grout consumption follows a published Sika table that fits the formula kg/m2 = (L+W)/(L×W) × J × T × ≈1.7 (L, W, J, T in mm). Example: 600x600x10 mm with a 3 mm joint uses 0.17 kg/m2. Adhesive guidance is by notch size: 3 mm for mosaic, 6 mm up to 30x30 or 60x60, 9–10 mm above. Weber prints 4–7 m2 per 20 kg bag, which is ≈2.9–5 kg/m2. Typical retail prices: adhesive 139–438 THB per 20 kg bag, grout 59–63 THB per kg.

### Cited Findings
- SikaTile-630 TG Wide Gap grout consumption (kg/m2; columns are 1/2/3 mm joints, then 4/5/6 mm), TDS version 05.01, April 2569 (2026):
  - 25x25x4: 0.54/1.09/1.63 · 2.18/2.72/3.26
  - 50x50x4: 0.27/0.54/0.82 · 1.09/1.36/1.63
  - 100x100x5: 0.17/0.34/0.51 · 0.68/0.85/1.02
  - 100x100x10: 0.34/0.68/1.02 · 1.36/1.70/2.04
  - 200x200x5: 0.09/0.17/0.26 · 0.34/0.43/0.51
  - 200x200x10: 0.17/0.34/0.51 · 0.68/0.85/1.02
  - 300x300x5: 0.06/0.11/0.17 · 0.23/0.28/0.34
  - 300x300x10: 0.11/0.23/0.34 · 0.45/0.57/0.68
  - 400x400x10: 0.09/0.17/0.26 · 0.34/0.43/0.51
  - 600x600x5: 0.03/0.06/0.09 · 0.11/0.14/0.17
  - 600x600x10: 0.06/0.11/0.17 · 0.23/0.28/0.34
  - Product data: EN13888 CG2WA; 1 kg bag, 10 bags/carton; mix 0.33–0.34 L water per kg; pot life ~60 min at 25°C; grout 24 h after tiling; open to use 24 h after grouting.
  - Source: [Sika TDS](https://tha.sika.com/content/dam/dms/th01/m/sikatile-630-tgwidegap.pdf)
- Sika/Davco calculator trowel guidance: 3 mm notch for tiles <10x10 cm, 6 mm for 10x10–30x30 cm, 9 mm for >30x30 cm. Results are averages — [Sika TA/TG consumption page](https://tha.sika.com/en/davco/ta-tg-consumption.noNavigation.html)
- HomePro adhesive calculator assumptions:
  - mosaic adhesive (4 kg bag): 3 mm bed, 3x3 mm notch;
  - tile adhesive (20 kg): 6 mm bed, 6x6 mm notch; or 10 mm bed, 10x10 mm notch;
  - tile-size choice: "ไม่เกิน 60x60" or "มากกว่า 60x60";
  - substrate assumed already levelled;
  - output is bags; no kg/m2 shown.
  - Source: [Crocodile Blue page](https://www.homepro.co.th/p/1054127)
- Weber coverage and prices:
  - Weber Tile Fix: max tile 60x60, "4 to 7 m2 per 20 kg bag", 219 THB (orig 239) — [1107202](https://www.homepro.co.th/p/1107202)
  - Weber 2-in-1: tiles up to 1 x 1 m, ceramic/granito/marble/granite, "4 - 7 ตร.ม.ต่อถุง 20 กก.", 438 THB (orig 458) — [1107110](https://www.homepro.co.th/p/1107110)
- Adhesive prices (20 kg unless noted, HomePro 2026-12-04):
  - Crocodile Yellow (floor) 139 (167) — [1251100](https://www.homepro.co.th/p/1251100)
  - Crocodile Blue 180 (193) — [1054127](https://www.homepro.co.th/p/1054127)
  - Crocodile Green (floor and wall) 209 (229) — [1257989](https://www.homepro.co.th/p/1257989)
  - Crocodile Red 290 (305) — [1264291](https://www.homepro.co.th/p/1264291)
  - Weber Tile Cem 201 (221) — [1257989](https://www.homepro.co.th/p/1257989)
  - Crocodile Gold white-cement 4 kg 260 (270) — [1251100](https://www.homepro.co.th/p/1251100)
- Grout prices (1 kg):
  - Crocodile Premium Plus (pearl white) 63 (83) — [1264291](https://www.homepro.co.th/p/1264291)
  - COTTO antibacterial (ivory / white / light grey) 59 (79) — [1264291](https://www.homepro.co.th/p/1264291), [1257989](https://www.homepro.co.th/p/1257989)
  - Weber Color Power "snow" 59 (79) — [1264291](https://www.homepro.co.th/p/1264291)
  - Chalawan grout 1 kg in "เทาพิราบ" (pigeon grey) is listed — [1198275](https://www.homepro.co.th/p/1198275) (search title)
- Leveling system prices (TARA, online price): DL-D01 clips 1.5 mm 128.70 (156); DL-D02 wedges 184.50 (216); DL-D03F floor pliers 269.10 (396); DL-D03W wall pliers 269.10 (396). TARA 2.0 mm spacer 18 (26) — [1264291](https://www.homepro.co.th/p/1264291), [1154619](https://www.homepro.co.th/p/1154619), [1257989](https://www.homepro.co.th/p/1257989)
- Mixing data (Crocodile, search snippets): Stonemate white uses 4.0–4.4 L water per 20 kg; Silver white uses 5.60 L per 20 kg — [1099205](https://www.homepro.co.th/p/1099205), [1162315](https://www.homepro.co.th/p/1162315)

### Inferences
- Grout formula check (my arithmetic, matches the Sika table): kg/m2 = ((L+W)/(L·W)) × J × T × ρ with ρ ≈ 1.7. For 300x300x5 with a 1 mm joint: 0.00667 × 1 × 5 × 1.7 = 0.057, which matches the table's 0.06. For 25x25x4 with 1 mm: 0.544, matching 0.54. Use it for any size, including rectangles, and add 10–20% site loss. Sika's TDS says loss depends on site and skill.
- Adhesive app defaults (derived from Weber 4–7 m2/20 kg plus the notch guidance): ≈3 kg/m2 for 6 mm notch / ≤30x30; ≈4–5 kg/m2 for 10 mm notch / 60x60+; higher with back-buttering on 60x120. These are estimates and should be checked against a manufacturer table.
- Clip consumption is not published. Leveling clips are usually placed at each tile edge midpoint and corner region. The per-m2 rate depends on tile size, so the app should derive it from geometry, not a fixed rate.

### Gaps
- No primary kg/m2-by-notch table was obtained. The Weber TDS PDFs (th.weber) return 403, and the Jorakay/Lanko TDS were not reached because the search budget ran out.
- Clip/wedge pack quantities, trim profile (aluminium/PVC edge) prices, and tile skirting (บัวกระเบื้อง) SKUs were not found.

---

## 7. Calculators offered by Thai brands/retailers: inputs, formula, outputs

### Takeaway
HomePro has three calculators on its product pages: tiles, adhesive, and tiling service. They work by area and only output boxes or bags. None asks for tile size, layout pattern or joint width. No calculators were confirmed on COTTO, SCG Home, Thai Watsadu or Boonthavorn in this session. Sika Thailand hosts a Davco-based adhesive/grout consumption calculator.

### Cited Findings
- HomePro tile calculator: inputs are area (m2 / cm2 / in2), or a room split into rectangles with W×L in m/cm/in and "เพิ่มพื้นที่", plus a spare option ("เพิ่มสำรอง" ~5% suggested / none / custom %). Outputs are "รวมขนาดพื้นที่" and "จำนวนกระเบื้องที่ต้องสั่งซื้อ" (boxes) — [1109418](https://www.homepro.co.th/p/1109418)
- HomePro adhesive calculator ("คำนวณกาวซีเมนต์"): inputs are a tile-size class (≤60x60 / >60x60) and area (same splitter). Stated assumptions: 3x3 mm notch at 3 mm (mosaic 4 kg), 6x6 at 6 mm, 10x10 at 10 mm (20 kg); levelled substrate; average values. The output is "จำนวนกาวซีเมนต์ที่ต้องสั่งซื้อ : N ถุง" — [1054127](https://www.homepro.co.th/p/1054127)
- HomePro tiling-service calculator: limited to ≤10 m2, with a rate of 1,000 THB/m2 incl. VAT in the price table and 1,250 in another place — [1109418](https://www.homepro.co.th/p/1109418)
- Sika Thailand TA/TG consumption calculator: based on Davco tile grout and adhesive specifications. It gives trowel guidance (3/6/9 mm by tile size), and results are averages — [Sika](https://tha.sika.com/en/davco/ta-tg-consumption.noNavigation.html)
- Third-party Thai calculator (miniwebtool):
  - inputs: floor or wall; L×W or L×H; tile size presets; joint width; pattern (straight, brick, diagonal, herringbone); waste % per pattern (10/12/15/18) with an override; pcs/box and price/box in THB;
  - outputs: tiles, boxes and total price.
  - Source: [miniwebtool](https://miniwebtool.com/th/เครื่องคำนวณกระเบื้อง/)

### Inferences
- HomePro's formula is probably boxes = ceil(area × (1 + spare%) ÷ m2/box), since it asks for nothing else. It ignores joint width and cut layout, so a geometry-based layout engine in the new app would be a real improvement.

### Gaps
- Not verified whether COTTO (cotto.com), SCG Home, Thai Watsadu, Boonthavorn, Global House or Dohome offer calculators. Thai Watsadu returns 403, Boonthavorn renders by JS, and the search budget ran out. A browser-based check is needed.

---

## 8. Visual attributes for realistic 3D rendering

### Takeaway
Thai retail data already gives most render-relevant attributes per SKU: finish class (glossy / matte / rough), texture (PLAIN vs MOULDS relief), shade variation (V1–V4), number of random faces (0–12), rectified or cut edge, pattern family and colour. It does not give a numeric gloss level, texture or scan files, bevel profile, or real work size.

### Cited Findings
- HomePro attribute schema per tile:
  - พื้นผิวหน้า: ผิวมัน glossy / ผิวด้าน matte / ผิวหยาบ rough;
  - พื้นผิวสัมผัส: PLAIN / MOULDS;
  - Shade Variation: V1 / V2 / V4 / "NO";
  - กระเบื้องคละลาย: number of random faces;
  - ตัดขอบ: มี / ไม่มี;
  - ลาย: หินอ่อนหินแกรนิต, ลายไม้, ราสติก สเลท, เรียบ;
  - colour group; ค่ากันลื่น (R10/R11/NO); water absorption group.
  - Source: [1264291](https://www.homepro.co.th/p/1264291), [1273985](https://www.homepro.co.th/p/1273985), [1245600](https://www.homepro.co.th/p/1245600)
- Face counts observed: 0 (plain TARA granito, COTTO Gloss White wall, SOSUCO), 4 (CERGRES Renato), 5 (DURAGRES Preen, COTTO Quarry, TARA Mayon), 6 (COTTO Madrid, R11 tiles, Misty, CAMPANA, TARA Kankrao), 8 (Grand Marfil wall), 12 (COTTO Woodcraft, COTTO Alba Crema) — CSV sources
- Highest variation seen: COTTO Alba Crema 60x120, with shade V4, 12 faces, MOULDS texture and R10 — [1273985](https://www.homepro.co.th/p/1273985)
- One HomePro wood line ("ไลน์เนอร์วู้ด") is described as having a different pattern on each piece, 5 pcs/box — [HomePro search snippet](https://www.homepro.co.th/p/1281153)
- Thai Watsadu encodes random-face designs with "Random" in the product name (e.g. "Marquina Nero … Random", "Travertino Sand … Random") — [Thai Watsadu search results](https://www.thaiwatsadu.com/th/product/%E0%B8%81%E0%B8%A3%E0%B8%B0%E0%B9%80%E0%B8%9A%E0%B8%B7%E0%B9%89%E0%B8%AD%E0%B8%87%E0%B9%81%E0%B8%81%E0%B8%A3%E0%B8%99%E0%B8%B4%E0%B8%95%E0%B9%82%E0%B8%95%E0%B9%89-KASSA-%E0%B8%A3%E0%B8%B8%E0%B9%88%E0%B8%99-PULPIS-GREY-HI-GLOSS-%E0%B8%82%E0%B8%99%E0%B8%B2%E0%B8%94-60-x-120-%E0%B8%8B%E0%B8%A1-(%E0%B8%81%E0%B8%A5%E0%B9%88%E0%B8%AD%E0%B8%87-2-%E0%B9%81%E0%B8%9C%E0%B9%88%E0%B8%99)-%E0%B8%AA%E0%B8%B5%E0%B9%80%E0%B8%97%E0%B8%B2-Random-60345379). KASSA also uses "HI GLOSS" in names (Pulpis Grey Hi Gloss)
- Edge: porcelain floor tiles at 60x60 and above are mostly "ตัดขอบ: มี". Small ceramic (SOSUCO 40x40, COTTO 25x40 wall) is "ไม่มี". The COTTO nosing piece has rounded edges (ขอบมน) — [1109418](https://www.homepro.co.th/p/1109418), [1008813](https://www.homepro.co.th/p/1008813), [1257989](https://www.homepro.co.th/p/1257989)
- "Nano" in TARA "แกรนิโต้ เบจนาโน" goes with a glossy finish, a plain pattern, V1 and 0 faces — [1038687](https://www.homepro.co.th/p/1038687)
- Data conflicts that matter for rendering: COTTO Woodcraft is "ผิวหยาบ" in the table but described as glossy-glazed. COTTO Quarry is listed as both UNGLAZED and GLAZED porcelain — [1245600](https://www.homepro.co.th/p/1245600), [1297053](https://www.homepro.co.th/p/1297053)
- Grout colours seen: pearl white (Crocodile Premium Plus), ivory, white and light grey (COTTO antibacterial), snow (Weber Color Power), pigeon grey (Chalawan) — see Q6 sources

### Inferences
- Suggested render mapping (my proposal):
  - glossy/polished → roughness ~0.05–0.15 with clear reflections;
  - matte → ~0.5–0.7;
  - rough/R11 → ~0.8+ with a fine normal map;
  - MOULDS → a height/normal map with visible relief (wood grain, stone clefts).
  - Faces count = number of distinct albedo variants to randomise per tile, without repeating neighbours.
  - Shade V1–V4 = per-tile tint/brightness jitter amplitude.
  - The V-scale looks like the ANSI A137.1 shade-variation rating (V1 uniform … V4 random). This comes from background knowledge and was not verified in a Thai source.
- Rectified tiles should render with near-square arrises and thin joints (1.5–2 mm). Non-rectified ceramic should get slightly rounded or cushion edges and 3 mm joints.

### Gaps
- No numeric gloss units (GU), bevel or cushion-edge profile, real work size, or texture/scan downloads were found for any Thai SKU. Brand texture packs need direct brand contact or a site check.

---

## 9. Completeness and structure of each brand's own product data (catalogue, PDF, textures, BIM)

### Takeaway
In practice, the most structured, machine-readable tile data in Thailand sits with the retailers (HomePro), not the brands. Brand-side digital assets were barely visible in this session: COTTO has a few BIMobject entries, and none of the other brands surfaced catalogues, texture or BIM files. Thai Watsadu and Boonthavorn block automated reading. Brand onboarding will probably need direct data feeds or manual catalogue entry.

### Cited Findings
- HomePro product pages expose about 20 structured fields per tile. Examples: size in cm and inches, thickness/depth, pcs/box, m2/box, weight, finish, texture, edge, water absorption (% and group), slip, shade V-rating, faces count, usage, material, grade, list/orig/final price, ≈THB/m2, and stock count — [1273985](https://www.homepro.co.th/p/1273985), [1274522](https://www.homepro.co.th/p/1274522)
- HomePro data-quality problems found:
  - depth-unit errors (".5", "10.5");
  - ambiguous weight;
  - usage field vs description conflicts (outdoor vs indoor/outdoor);
  - finish conflicts;
  - size conflicts on trims (3x10 cm vs 1.2x4 cm; 6x13 in vs 18.5x33 cm).
  - Source: [1109418](https://www.homepro.co.th/p/1109418), [1251212](https://www.homepro.co.th/p/1251212), [1210562](https://www.homepro.co.th/p/1210562), [1257989](https://www.homepro.co.th/p/1257989), [1272827](https://www.homepro.co.th/p/1272827)
- Thai Watsadu product URLs and names encode brand, model, size, pcs per box, colour and "Random". Pages return HTTP 403 to automated fetch — [search result URLs](https://www.thaiwatsadu.com/th/category/%E0%B8%81%E0%B8%A3%E0%B8%B0%E0%B9%80%E0%B8%9A%E0%B8%B7%E0%B9%89%E0%B8%AD%E0%B8%87%E0%B8%9E%E0%B8%B7%E0%B9%89%E0%B8%99%E0%B9%81%E0%B8%81%E0%B8%A3%E0%B8%99%E0%B8%B4%E0%B8%95%E0%B9%82%E0%B8%95%E0%B9%89-560202?page=3&sort=2)
- The Boonthavorn granito category is JS-rendered: the fetch returned only a loading GIF — [Boonthavorn](https://www.boonthavorn.com/boonthavorn-wall-floor/shop-by-type/granito)
- COTTO tiles on BIMobject: "COTTO Floor Tile MIXTURE" and "COTTO Wall Tile FACET". The pages return 403, so file formats are unverified — [BIMobject MIXTURE](https://www.bimobject.com/en-au/cotto-tile/product/cotto_floor_tile_mixture), [BIMobject FACET](https://www.bimobject.com/en-us/cotto-tile/product/cotto_wall_tile_facet)
- Adhesive and grout makers publish Thai TDS PDFs:
  - Sika: fetchable, with full consumption tables, April 2026 version — [Sika TDS](https://tha.sika.com/content/dam/dms/th01/m/sikatile-630-tgwidegap.pdf)
  - Weber: TDS PDFs exist, e.g. webertai max+ V2025, but return 403 — [Weber Max+ PDF](https://www.th.weber/files/th/2025-10/webertai%20max%2B%20V2025%20THA%206.pdf)
- Standards context:
  - TIS 2508-2555 covers ceramic tiles, and a 2020 TISI announcement sets the licensing inspection criteria;
  - TISI licences describe products by forming method and water-absorption group, e.g. "ขึ้นรูปด้วยวิธีอัดแห้ง กลุ่มดูดซึมน้ำต่ำ กลุ่มย่อย a ชนิดเคลือบ";
  - the water-absorption test is in TIS 2398 Part 3.
  - Source: [TISI pr-284](https://appdb.tisi.go.th/tis_devs/p12/file_pr/pr-284.pdf), [TISI licence example](https://appdb.tisi.go.th/tis_dev/p4_license_report/file/ท6859_57_2508.pdf) (search snippets)
- Water-absorption groups as printed by the retailer: BIIa = "3-6%" (COTTO Madrid), BIb = "0.5-3%" (COTTO Santorini/Pimo), BIa = "0.5%" (COTTO Quarry/Alba) — [1264291](https://www.homepro.co.th/p/1264291), [1274522](https://www.homepro.co.th/p/1274522), [1297053](https://www.homepro.co.th/p/1297053)
- UMI's DURAGRES/CERGRES 60x120 launch was published as a PR, not as a data sheet — [Kaohoon](https://www.kaohoon.com/pr/808664)

### Inferences
- Onboarding difficulty by data source:
  - HomePro: easy to read, ~20 fields, but needs cleaning;
  - Thai Watsadu: names are parseable but access is blocked;
  - Boonthavorn: needs a headless browser;
  - brand sites: unverified.
- The BIa ≤0.5%, BIIb 6–10% and BIII >10% thresholds (ISO 13006 / EN 14411) come from background knowledge. Retail data confirms BIa/BIb/BIIa only.

### Gaps
- Not checked, because the search budget ran out and some sites block fetch:
  - whether cotto.com, sosuco/campana, umi/duragres, dynasty and kenzai sites offer downloadable PDF catalogues, high-res textures, scans or BIM/3D files;
  - the formats of the COTTO BIMobject files.
- Exact TIS 2508-2555 clauses (dimensional tolerances, caliber, shade marking) were not read.
