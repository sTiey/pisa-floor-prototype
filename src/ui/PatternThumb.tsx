import { memo, useId } from 'react';
import { rectRoom } from '../engine/geometry';
import { layoutRoom } from '../engine/layout';
import type { SurfaceMaps } from '../catalog/types';
import type { PatternId, TileSize } from '../engine/types';

/** A hex colour moved towards black (k < 0) or white (k > 0) by |k|. */
function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const to = k < 0 ? 0 : 255;
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (to - v) * Math.abs(k)));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

const frac = (v: number) => v - Math.floor(v);

/** How many CSS px a thumbnail is across (the sheet's cards, ~29% of 344): its grout is sized for this. */
const THUMB_PX = 100;

/**
 * The pattern drawn by the real layout engine, at the chosen tile's proportions (Tai 2026-12-11: polished):
 * about two and a half tile lengths across, a crisp grout line of ~1.3 px in a darker tone of the tile (not
 * one grey on every product: on wood and grey stone it was lost), soft light over the whole; "and beautiful":
 * each tile shows its own part of the real material picture where the product has one (else a touch lighter
 * or darker), standing a hair above the grout. Laid flat (0°/90°), the frame runs from the middle of one grout line to another:
 * whole tiles along it, no slivers at the edges.
 */
export const PatternThumb = memo(function PatternThumb(props: { tile: TileSize; pattern: PatternId; angleDeg: number; fill: string; material?: SurfaceMaps }) {
  const { tile, pattern, angleDeg, fill, material: m } = props;
  const id = `pt${useId().replace(/[^\w-]/g, "")}`;
  const L = Math.max(tile.lengthMm, tile.widthMm), W = Math.min(tile.lengthMm, tile.widthMm);
  const target = Math.max(2.5 * L, 5 * W);
  const joint = (target * 1.3) / THUMB_PX;
  const flat = angleDeg % 90 === 0;
  // along x a flat tile shows its length (0°) or its width (90°): the frame takes a whole number of them
  const along = (Math.abs(angleDeg) % 180 === 0 ? tile.lengthMm : tile.widthMm) + joint;
  const S = flat ? Math.max(1, Math.round(target / along)) * along : target;
  const l = layoutRoom(rectRoom(S, S), { tile, jointMm: joint, pattern, angleDeg, start: flat ? 'corner' : 'center', seed: 3 });
  const o = flat ? -joint / 2 : 0;
  const px = S / THUMB_PX; // one CSS px, in mm
  return (
    <svg viewBox={`${o} ${o} ${S} ${S}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}l`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.14" />
          <stop offset="0.55" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.05" />
        </linearGradient>
        {/* the tiles stand a hair above the grout: a soft shadow down and right into the joint */}
        <filter id={`${id}d`} x="-5%" y="-5%" width="110%" height="110%">
          <feDropShadow dx={0.35 * px} dy={0.5 * px} stdDeviation={0.45 * px} floodColor="#000" floodOpacity="0.3" />
        </filter>
        {m && (
          <pattern id={`${id}m`} patternUnits="userSpaceOnUse" width={m.sizeMm} height={m.sizeMm}>
            <image href={m.color} width={m.sizeMm} height={m.sizeMm} preserveAspectRatio="none" />
          </pattern>
        )}
      </defs>
      <rect x={o} y={o} width={S} height={S} fill={shade(fill, -0.32)} />
      <g filter={`url(#${id}d)`}>
        {l.pieces.map((p, i) => {
          if (!m) return <polygon key={i} points={p.poly.map((q) => `${q.x},${q.y}`).join(' ')} fill={shade(fill, ((((p.key * 2654435761) >>> 0) % 7) - 3) * 0.018)} />;
          // the real material, each tile its own part of the picture, about half turned end for end
          // (as render/surfaceUV.ts lays it on the 3D floor)
          const ou = frac(Math.sin(p.key * 12.9898) * 43758.5453) * m.sizeMm, ov = frac(Math.sin(p.key * 78.233 + 1.7) * 24634.6345) * m.sizeMm;
          const turned = ((p.key >>> 3) & 1) === 1;
          const at = `translate(${p.cx} ${p.cy}) rotate(${p.rotDeg})${turned ? ' scale(-1 -1)' : ''} translate(${-tile.lengthMm / 2 - ou} ${-tile.widthMm / 2 - ov})`;
          const pts = p.local.map((q) => (turned ? { x: -q.x, y: -q.y } : q)).map((q) => `${q.x + tile.lengthMm / 2 + ou},${q.y + tile.widthMm / 2 + ov}`);
          return <polygon key={i} transform={at} points={pts.join(' ')} fill={`url(#${id}m)`} />;
        })}
      </g>
      <rect x={o} y={o} width={S} height={S} fill={`url(#${id}l)`} />
    </svg>
  );
});
