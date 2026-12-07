import type { Pt, TileSize } from '../engine/types';

const frac = (v: number) => v - Math.floor(v);

/**
 * Where a point of a tile reads a material image (one tileable piece of real material covering
 * `sizeMm` of floor). `local` is in the tile's own frame, mm from its centre, x along its length.
 * The grain runs along the length; each tile reads its own part of the image, and about half are
 * turned end for end, so neighbouring planks never repeat. Same `key` -> same part, every time.
 */
export function surfaceUV(local: Pt, tile: TileSize, sizeMm: number, key: number): [number, number] {
  const ou = frac(Math.sin(key * 12.9898) * 43758.5453);
  const ov = frac(Math.sin(key * 78.233 + 1.7) * 24634.6345);
  const turned = ((key >>> 3) & 1) === 1;
  const x = turned ? -local.x : local.x, y = turned ? -local.y : local.y;
  return [(x + tile.lengthMm / 2) / sizeMm + ou, (y + tile.widthMm / 2) / sizeMm + ov];
}
