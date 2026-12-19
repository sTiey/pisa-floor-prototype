import { expect, test } from 'vitest';
import { allowedPatterns, patternWarnings } from '../engine/layout';
import type { TileSize } from '../engine/types';
import { products } from '../catalog/demo';
import { cardsOf, WALL_HALF_OFFSET_MM, wallCards } from './wallCards';

const cards = (lengthMm: number, widthMm: number) => {
  const t: TileSize = { lengthMm, widthMm };
  return wallCards(t, allowedPatterns(t)).map((c) => c.id);
};
const rows = ['straight:along', 'straight:across', 'offset-half:along', 'offset-half:across', 'offset-third:along', 'offset-third:across'];

test('a wall tile gets a card for each pattern it can be laid in, lying down and standing up apart', () => {
  expect(cards(400, 250)).toEqual(rows);
  expect(cards(600, 300)).toEqual([...rows, 'herringbone:across', 'herringbone:diagonal', 'basketweave:along']);
  // four 7.5 cm tiles and their joints do not make up 30 cm: no basketweave
  expect(cards(300, 75)).toEqual([...rows, 'herringbone:across', 'herringbone:diagonal']);
});

test('a square tile: lying down and standing up are one, and it may be turned on its corner', () => {
  expect(cards(600, 600)).toEqual(['straight:along', 'offset-half:along', 'offset-half:across', 'straight:diagonal']);
});

test('a tile its maker lets be laid only straight has only those cards', () => {
  expect(wallCards({ lengthMm: 600, widthMm: 300 }, ['straight']).map((c) => c.id)).toEqual(['straight:along', 'straight:across']);
});

test('half offset is warned of over 38 cm on a wall; the floor keeps its 45.7 cm', () => {
  const t: TileSize = { lengthMm: 400, widthMm: 250 };
  expect(patternWarnings(t, 'offset-half', WALL_HALF_OFFSET_MM)).toEqual(['offset-over-third']);
  expect(patternWarnings(t, 'offset-half')).toEqual([]);
  expect(patternWarnings(t, 'offset-third', WALL_HALF_OFFSET_MM)).toEqual([]);
});

test('each kind of wall finish has the ways it goes up: slats and boards two, a skin one, tiles theirs', () => {
  const of = (id: string) => {
    const p = products.find((x) => x.id === id)!;
    return cardsOf(p, allowedPatterns(p.tile)).map((c) => c.id);
  };
  expect(of('a-slat-oak')).toEqual(['straight:across', 'offset-half:along']);
  expect(of('a-sheet-marble')).toEqual(['straight:across', 'straight:along']);
  expect(of('d-sheet-soft')).toEqual(['straight:along', 'offset-half:along', 'offset-half:across', 'straight:diagonal']);
  expect(of('e-roll-leaf')).toHaveLength(1);
  expect(of('c-coat-sage')).toHaveLength(1);
  expect(of('a-wall-beige-3060')).toHaveLength(9);
});
