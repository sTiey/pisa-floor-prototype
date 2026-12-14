import { Store } from 'lucide-react';
import { catalog } from '../catalog/active';
import { T } from '../text';

/** The shop the plan is priced by, at the top bar's left (spec 2026-12-12 §4): its logo; its name too where there is room. */
export function ShopChip() {
  const { shop } = catalog();
  return (
    <span className="store-chip" role="img" aria-label={T.shopOf(shop.name)} title={T.shopOf(shop.name)}>
      <span className="store-chip-logo">{shop.logo ? <img src={shop.logo} alt="" /> : <Store size={20} aria-hidden="true" />}</span>
      <span className="store-chip-name">{shop.name}</span>
    </span>
  );
}
