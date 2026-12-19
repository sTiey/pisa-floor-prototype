import { formKindOf } from '../catalog/kindForm';
import type { Product } from '../catalog/types';
import { wallKindOf } from '../catalog/wallKinds';
import { fmt, T } from '../text';
import { FinishPic } from '../ui/FinishPic';
import { useSwatch } from '../ui/swatch';

const cm = (mm: number) => fmt(mm / 10, 0);

/** How big it is, as the shelf says it: a tile or a board by its sides, a roll by width and length, a can by what it covers. */
export function sizeText(p: Product): string {
  const kind = formKindOf(p);
  if (kind === 'paint' || kind === 'plaster') return p.m2PerBox > 0 ? `${fmt(p.m2PerBox, p.m2PerBox % 1 ? 1 : 0)} ${T.units.m2}${T.per[p.pack ?? 'can']}` : '–';
  if (kind === 'roll') return `${fmt(p.tile.widthMm / 10, p.tile.widthMm % 10 ? 1 : 0)} ซม. × ${fmt(p.tile.lengthMm / 1000, p.tile.lengthMm % 1000 ? 2 : 0)} ม.`;
  return `${cm(p.tile.widthMm)}×${cm(p.tile.lengthMm)} ซม.`;
}

/** A product's small picture, as the customer's shop shows it: a tile's card shot, else its swatch (photos or drawn); a wall finish its material. */
export function Thumb(props: { p: Product; big?: boolean }) {
  return wallKindOf(props.p) === 'tile' ? <TileThumb {...props} /> : <FinishPic p={props.p} className={props.big ? 'adm-thumb big' : 'adm-thumb'} />;
}

function TileThumb(props: { p: Product; big?: boolean }) {
  const swatch = useSwatch(props.p.cardImage ? undefined : props.p);
  const src = props.p.cardImage ?? swatch;
  const base = props.p.texture.kind === 'wood' ? props.p.texture.light : props.p.texture.base;
  return <span className={props.big ? 'adm-thumb big' : 'adm-thumb'} style={{ backgroundColor: base, backgroundImage: src ? `url(${src})` : undefined }} />;
}
