import type { ListingRow } from '../catalog/backoffice';
import { fmt, T } from '../text';
import { priceChange } from './listPrice';
import { ValueEdit } from './ValueEdit';

const P = T.admin.products;
export const priceText = (v: number) => `฿${fmt(v, v % 1 ? 2 : 0)}`;

/** A product's price, edited in place (ValueEdit): a price of 0 or less is never saved. */
export function PriceEdit(props: { r: ListingRow; onSave: (v: number) => Promise<boolean>; big?: boolean }) {
  const { product: p } = props.r;
  const unit = p.pack ? T.per[p.pack] : `/${P.units[p.priceUnit]}`;
  return (
    <ValueEdit
      start={String(p.priceThb)}
      change={priceChange}
      onSave={props.onSave}
      label={P.editPrice(p.name)}
      spoken={`${priceText(p.priceThb)}${unit}`}
      shown={
        <>
          <b>{priceText(p.priceThb)}</b>
          <small>{unit}</small>
        </>
      }
      prefix="฿"
      unit={props.big ? unit : undefined}
      bad={P.priceMustBeNow}
      look={props.big ? 'big' : undefined}
    />
  );
}
