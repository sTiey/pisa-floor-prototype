import { memo } from 'react';
import { rectRoom } from '../engine/geometry';
import { layoutRoom } from '../engine/layout';
import type { PatternId, TileSize } from '../engine/types';

/** The pattern drawn by the real layout engine, at the chosen tile's proportions. */
export const PatternThumb = memo(function PatternThumb(props: { tile: TileSize; pattern: PatternId; angleDeg: number; fill: string }) {
  const { tile, pattern, angleDeg } = props;
  const S = Math.max(tile.lengthMm * 2.6, tile.widthMm * 6);
  const joint = S / 90;
  const l = layoutRoom(rectRoom(S, S), { tile, jointMm: joint, pattern, angleDeg, start: 'center', seed: 3 });
  return (
    <svg viewBox={`0 0 ${S} ${S}`} aria-hidden="true">
      <rect width={S} height={S} fill="#8d8a84" />
      {l.pieces.map((p, i) => (
        <polygon
          key={i}
          points={p.poly.map((q) => `${q.x},${S - q.y}`).join(' ')}
          fill={props.fill}
          fillOpacity={0.78 + ((p.key >>> 3) % 5) * 0.055}
        />
      ))}
    </svg>
  );
});
