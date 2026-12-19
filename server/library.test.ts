import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { textureFor } from '../src/catalog/drawnLook';
import { libraryFromCsv } from './library';

const csv = readFileSync('data/reference_catalog.csv', 'utf8');
const lib = libraryFromCsv(csv);
const byCode = (code: string) => lib.products.find((p) => p.code === code)!;

describe('the Library from the reference catalogue (real Thai retail rows)', () => {
  test('COTTO Madrid White: a live 60x60 floor tile, marble look', () => {
    expect(byCode('1264291')).toMatchObject({
      brand: 'COTTO',
      materialType: 'ceramic',
      usedOn: 'floor',
      look: 'stone',
      finish: 'matte',
      lengthMm: 600,
      widthMm: 600,
      pcsPerBox: 4,
      m2PerBox: 1.44,
      listPriceThb: 499,
      priceUnit: 'box',
      rectified: true,
      status: 'live',
    });
  });

  test('floor and wall tiles, and what else goes on inside walls', () => {
    expect(lib.products).toHaveLength(61);
    expect(new Set(lib.products.map((p) => p.materialType))).toEqual(new Set(['ceramic', 'wall-ceramic', 'wall-slat', 'wall-sheet', 'wall-roll', 'wall-coat']));
    expect(lib.products.filter((p) => p.materialType !== 'ceramic').every((p) => p.usedOn === 'wall')).toBe(true);
  });

  test('a wall finish with a price is ready to sell: what it is sold in, its ribs, its m2', () => {
    const live = (type: string) => lib.products.filter((p) => p.materialType === type && p.status === 'live');
    for (const t of ['wall-slat', 'wall-sheet', 'wall-roll', 'wall-coat']) expect(live(t).length).toBeGreaterThan(0);
    expect(byCode('1246791')).toMatchObject({ look: 'wood', pack: 'pack', pcsPerBox: 3, m2PerBox: 1.336, relief: { kind: 'ribs', count: 5 } });
    expect(byCode('1246791').source.defaults).toContain('ribs');
    expect(byCode('1094954')).toMatchObject({ pack: 'roll', m2PerBox: 5.2 });
    expect(byCode('14999')).toMatchObject({ pack: 'can', m2PerBox: 30 });
  });

  test('a plank is laid along its length: length is the long side', () => {
    expect(byCode('1245600')).toMatchObject({ lengthMm: 1200, widthMm: 200, look: 'wood', finish: 'structured' });
  });

  test('neither pieces nor m2 per box: a draft, flagged bad-pack', () => {
    const p = byCode('1283758');
    expect(p.status).toBe('draft');
    expect(p.issues).toContain('bad-pack');
  });

  test('only m2 per box: pieces worked out from the size, and said so', () => {
    const p = byCode('1251216'); // 20x120, 1.2 m2 per box
    expect(p.pcsPerBox).toBe(5);
    expect(p.source.defaults).toContain('pcs-derived');
    expect(p.status).toBe('live');
  });

  test('no size: a draft', () => {
    expect(byCode('1179223').status).toBe('draft');
  });

  test('a row without a SKU gets a code made from brand and size, the same every run', () => {
    const again = libraryFromCsv(csv);
    expect(again.products.map((p) => p.code)).toEqual(lib.products.map((p) => p.code));
    const tara = lib.products.filter((p) => p.brand === 'TARA' && p.lengthMm === 600 && p.widthMm === 600 && !/^\d+$/.test(p.code));
    expect(tara.map((p) => p.code)).toEqual(['tara-600x600-1', 'tara-600x600-2', 'tara-600x600-3']);
    const keys = lib.products.map((p) => `${p.brand}|${p.code}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  test('every brand of a product is listed', () => {
    expect(new Set(lib.products.map((p) => p.brand))).toEqual(new Set(lib.brands));
  });
});

describe('the drawn look of a product with no photo takes its colour from its name (UX review 4)', () => {
  const base = (t: ReturnType<typeof textureFor>) => (t.kind === 'wood' ? t.light : t.base);
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };

  test('black and nero are dark, white is light, whatever the code', () => {
    expect(lum(base(textureFor('stone', 'x1', 'มาร์คิน่า เนโร (Marquina Nero) Random')))).toBeLessThan(70);
    expect(lum(base(textureFor('plain', 'x2', 'NEW-D61231 ดำ (black)')))).toBeLessThan(70);
    expect(lum(base(textureFor('plain', 'x3', 'ซุปเปอร์ ไวท์ ครีม A (Super White Cream)')))).toBeGreaterThan(200);
  });

  test('grey, beige and brown each read as themselves', () => {
    const grey = base(textureFor('plain', 'g', 'ทิมมี่ เกรย์ A (Timmy Grey)'));
    expect(lum(grey)).toBeGreaterThan(110);
    expect(lum(grey)).toBeLessThan(190);
    expect(lum(base(textureFor('wood', 'w', 'มันจาโร น้ำตาล A (Manjaro Brown)')))).toBeLessThan(140);
  });

  test('no colour word: one of the look\'s sets, the same every time', () => {
    expect(textureFor('stone', 'abc', 'Calacatta')).toEqual(textureFor('stone', 'abc', 'Calacatta'));
  });

  test('the Library rows from the reference catalogue use it', () => {
    const nero = lib.products.find((p) => /Marquina Nero/.test(p.name))!;
    expect(lum(base(nero.texture))).toBeLessThan(70);
  });
});
