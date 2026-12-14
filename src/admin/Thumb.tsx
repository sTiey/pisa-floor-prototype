import type { Product } from '../catalog/types';
import { fmt } from '../text';
import { useSwatch } from '../ui/swatch';

export const sizeText = (p: Product) => `${fmt(p.tile.widthMm / 10, 0)}×${fmt(p.tile.lengthMm / 10, 0)} ซม.`;

/** A product's small picture: its card shot, else its swatch (photos or drawn). */
export function Thumb(props: { p: Product; big?: boolean }) {
  const swatch = useSwatch(props.p.cardImage ? undefined : props.p);
  const src = props.p.cardImage ?? swatch;
  const base = props.p.texture.kind === 'wood' ? props.p.texture.light : props.p.texture.base;
  return <span className={props.big ? 'adm-thumb big' : 'adm-thumb'} style={{ backgroundColor: base, backgroundImage: src ? `url(${src})` : undefined }} />;
}
