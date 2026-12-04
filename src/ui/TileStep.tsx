import { useEffect, useState } from 'react';
import { brands, pricePerM2, products } from '../catalog/demo';
import type { Look, Product } from '../catalog/types';
import { T } from '../text';
import { Seg } from './controls';
import { swatchUrl } from './swatch';

function Swatch({ p }: { p: Product }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    // draw after paint so the list shows at once
    const id = setTimeout(() => setUrl(swatchUrl(p)), 0);
    return () => clearTimeout(id);
  }, [p]);
  const base = p.texture.kind === 'wood' ? p.texture.light : p.texture.base;
  return (
    <div className="swatch" style={{ backgroundColor: base, backgroundImage: url ? `url(${url})` : undefined }}>
      <span className="badge-sim small">{T.simulated}</span>
    </div>
  );
}

export function TileStep(props: { product: Product; onProduct: (p: Product) => void }) {
  const [look, setLook] = useState<Look>(props.product.look);
  const [brandId, setBrandId] = useState<string>('all');
  const list = products.filter((p) => p.look === look && (brandId === 'all' || p.brandId === brandId));
  const p = props.product;
  return (
    <div className="step">
      <Seg
        label={T.looks[look]}
        value={look}
        onChange={setLook}
        options={(['wood', 'stone', 'plain'] as Look[]).map((v) => ({ value: v, label: T.looks[v] }))}
      />
      <div className="brand-row" role="group" aria-label={T.allBrands}>
        {[{ id: 'all', name: T.allBrands }, ...brands].map((b) => (
          <button key={b.id} type="button" aria-pressed={brandId === b.id} onClick={() => setBrandId(b.id)}>
            {b.name}
          </button>
        ))}
      </div>
      <div className="products">
        {list.map((q) => (
          <button key={q.id} type="button" className="product" aria-pressed={q.id === p.id} onClick={() => props.onProduct(q)}>
            <Swatch p={q} />
            <span className="product-name">{q.name}</span>
            <span className="product-meta">
              {brands.find((b) => b.id === q.brandId)!.name}
              <br />
              {T.sizeCm(q.tile.lengthMm, q.tile.widthMm)}
            </span>
            <span className="product-price num">
              {T.baht(pricePerM2(q))}
              <small>{T.perM2}</small>
            </span>
          </button>
        ))}
      </div>
      <div className="spec">
        <b>{p.name}</b>
        <span>
          {T.sizeCm(p.tile.lengthMm, p.tile.widthMm)} หนา {p.thicknessMm} {T.mm}
        </span>
        <span>{T.pack(p.pcsPerBox, p.m2PerBox)}</span>
        <span>
          {T.finish[p.finish]}
          {p.rectified ? `, ${T.rectified}` : ''}, {T.faces(p.faces)}
        </span>
      </div>
      <p className="hint">{T.demoNote}</p>
    </div>
  );
}
