import type { Product } from '../catalog/types';
import { isSkin, wallKindOf } from '../catalog/wallKinds';
import type { PatternId, TileSize } from '../engine/types';
import { BOARD_MM } from '../plan/walls';
import type { Dir } from '../project/model';
import { T } from '../text';

/*
 * The patterns a wall may be laid in (docs/research/2026-12-19-wall-tile-patterns.md). On a wall a tile lying down
 * and one standing up are two patterns, not one turned (tilers and shops name them apart), so each has its own
 * card; on a floor the way a tile runs is a fine setting. What lays them is the floor's own patterns.
 */

export interface WallCard {
  id: string;
  pattern: PatternId;
  dir: Dir;
  label: string;
}

const isSquare = (t: TileSize) => t.lengthMm === t.widthMm;

/** The cards for a tile, in the order the deck shows them: `allowed` is what the tile's size, its maker and the shop let it be laid in. */
export function wallCards(tile: TileSize, allowed: PatternId[]): WallCard[] {
  const sq = isSquare(tile), N = T.walls.patterns;
  const all: [PatternId, Dir, string, boolean][] = [
    ['straight', 'along', sq ? N.straight : N.straightFlat, true],
    ['straight', 'across', N.straightUp, !sq],
    ['offset-half', 'along', N.brickFlat, true],
    ['offset-half', 'across', N.brickUp, true],
    ['offset-third', 'along', N.thirdFlat, !sq],
    ['offset-third', 'across', N.thirdUp, !sq],
    ['herringbone', 'across', N.herringSlant, true],
    ['herringbone', 'diagonal', N.herringBlock, true],
    ['basketweave', 'along', N.basket, true],
    ['straight', 'diagonal', N.diagonal, sq],
  ];
  return all.filter(([p, , , on]) => on && allowed.includes(p)).map(([pattern, dir, label]) => ({ id: `${pattern}:${dir}`, pattern, dir, label }));
}

/** A wall product's patterns: a tile's are its tile's; boards and slats stand up or lie down; a skin (wallpaper, paint) has none to choose. */
export function cardsOf(p: Pick<Product, 'materialType' | 'tile'>, allowed: PatternId[]): WallCard[] {
  const kind = wallKindOf(p), N = T.walls.patterns;
  const card = (pattern: PatternId, dir: Dir, label: string): WallCard => ({ id: `${pattern}:${dir}`, pattern, dir, label });
  if (isSkin(kind)) return [card('straight', 'across', '')];
  if (kind === 'slat') return [card('straight', 'across', N.up), card('offset-half', 'along', N.flat)];
  if (kind === 'sheet') return p.tile.lengthMm > BOARD_MM ? [card('straight', 'across', N.up), card('straight', 'along', N.flat)] : wallCards(p.tile, allowed.filter((x) => x === 'straight' || x === 'offset-half'));
  return wallCards(p.tile, allowed);
}

/** A row over half a tile's length off the one below, in a tile longer than this, shows its bowed edges (ANSI A108.02 4.3.8.2: 15 in). */
export const WALL_HALF_OFFSET_MM = 381;
