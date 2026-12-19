import type { CSSProperties, ReactNode } from 'react';
import type { Product } from '../catalog/types';
import { wallKindOf } from '../catalog/wallKinds';
import { useSwatch } from './swatch';

/**
 * A wall finish that is not tiles, on its card: the material itself rather than a floor of it. A slat drawn from a
 * material shows its grooves; a photo of one has them in it already. `flat`: boards lying down.
 */
export function FinishPic({ p, className = '', flat, children }: { p: Product; className?: string; flat?: boolean; children?: ReactNode }) {
  const kind = wallKindOf(p);
  // ('sheet' is the app's own bottom sheet's class)
  const paint = p.materialType === 'wall-coat' && !p.maps; // a colour and nothing more
  const url = useSwatch(paint ? undefined : p);
  const photo = !p.maps && !!p.faceImages?.length;
  const ribs = p.relief?.kind === 'ribs' ? p.relief : undefined;
  return (
    <span
      className={`${className} finish-pic ${kind === 'sheet' ? 'board' : kind}${p.relief?.kind === 'soft' ? ' soft' : ''}${flat ? ' flat' : ''}${photo ? ' photo' : ''}${kind === 'slat' && !ribs ? ' plain' : ''}`.trim()}
      style={{ backgroundColor: p.texture.kind === 'wood' ? p.texture.light : p.texture.base, backgroundImage: url ? `url(${url})` : undefined, '--back': ribs ? (ribs.baseHex ?? 'rgb(var(--black-rgb) / 0.22)') : undefined } as CSSProperties}
    >
      {children}
    </span>
  );
}
