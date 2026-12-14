import { MapPin, Store } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ShopCard } from '../catalog/backoffice';
import { MATERIAL_TYPES } from '../catalog/formula';
import { fmt, T } from '../text';
import { distanceKm, sortShops } from './shopPick';

const typeName = (id: string) => MATERIAL_TYPES.find((t) => t.id === id)?.name ?? id;

/** A shop as the list shows it: its logo, name, how far and where, what it sells and offers (the back office previews it too). */
export function ShopCardFace(props: { shop: Pick<ShopCard, 'name' | 'logo' | 'address' | 'features' | 'types'>; km: number | null }) {
  const { shop: s, km } = props;
  return (
    <>
      <span className="picker-logo" aria-hidden="true">
        {s.logo ? <img src={s.logo} alt="" /> : <Store size={22} />}
      </span>
      <span className="picker-text">
        <b>{s.name}</b>
        <small>
          {km != null ? (
            <>
              <MapPin size={12} aria-hidden="true" /> {T.picker.km(fmt(km, km < 10 ? 1 : 0))}
              {s.address && ` · ${s.address}`}
            </>
          ) : (
            s.address
          )}
        </small>
        {(s.types.length > 0 || s.features.length > 0) && (
          <span className="picker-tags">
            {s.types.map((t) => (
              <em key={t}>{typeName(t)}</em>
            ))}
            {s.features.map((f) => (
              <em key={f} className="feature">
                {f}
              </em>
            ))}
          </span>
        )}
      </span>
    </>
  );
}

/**
 * The customer's first page (spec 2026-12-12 §4): the shops to design with, nearest first when the phone
 * may say where it is. Not a step of the design. A tap on a shop opens the app on that shop's tiles.
 */
export function ShopPicker(props: { shops: ShopCard[]; failed?: boolean; onPick: (id: string) => void }) {
  const [here, setHere] = useState<{ lat: number; lng: number } | undefined>();
  useEffect(() => {
    if (!navigator.geolocation) return;
    let live = true;
    navigator.geolocation.getCurrentPosition(
      (p) => live && setHere({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => {},
      { timeout: 4000, maximumAge: 10 * 60 * 1000 },
    );
    return () => {
      live = false;
    };
  }, []);
  const list = sortShops(props.shops, here);
  return (
    <main className="picker">
      <header className="picker-head">
        <h1>{T.picker.title}</h1>
        <p>{T.picker.sub}</p>
      </header>
      {props.failed && (
        <p className="picker-failed" role="alert">
          {T.picker.failed}
        </p>
      )}
      {list.length === 0 && <p className="picker-none">{T.picker.none}</p>}
      <ul className="picker-list">
        {list.map((s) => {
          const km = here && s.lat != null && s.lng != null ? distanceKm(here, { lat: s.lat, lng: s.lng }) : null;
          return (
            <li key={s.id}>
              <button type="button" className="picker-shop" onClick={() => props.onPick(s.id)}>
                <ShopCardFace shop={s} km={km} />
              </button>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
