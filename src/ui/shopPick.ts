import type { ShopCard } from '../catalog/backoffice';

interface At {
  lat: number;
  lng: number;
}

/** Great-circle distance (km). */
export function distanceKm(a: At, b: At): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const placeOf = (s: ShopCard): At | null => (s.lat != null && s.lng != null ? { lat: s.lat, lng: s.lng } : null);

/** Nearest first when the customer's place is known (shops with no place last); otherwise by name. */
export function sortShops(shops: ShopCard[], here?: At): ShopCard[] {
  const byName = (a: ShopCard, b: ShopCard) => a.name.localeCompare(b.name, 'th');
  if (!here) return [...shops].sort(byName);
  const d = (s: ShopCard) => {
    const at = placeOf(s);
    return at ? distanceKm(here, at) : Infinity;
  };
  return [...shops].sort((a, b) => d(a) - d(b) || byName(a, b));
}
