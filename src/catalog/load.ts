import type { ShopCard } from './backoffice';
import { demoCatalog } from './demo';
import type { Catalog } from './types';

/*
 * Which shop the customer's app runs on (spec 2026-12-12 §4: the customer picks a shop before drawing). The
 * shops and their catalogues come from the back office server. Whether there is a server is known when the
 * app is built (the test link has none: the sample shop), never guessed from a failed request: a server that
 * stumbles gets an offline screen, not the sample shop, which would take the plan's tiles off (code review I3).
 */

/** The shop picked last time. */
export const SHOP_KEY = 'pisa-floor:shop';

export async function loadShops(): Promise<ShopCard[]> {
  const res = await fetch('/api/shops');
  if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) throw new Error(`shops: ${res.status}`);
  return (await res.json()) as ShopCard[];
}

export async function loadCatalog(id: string): Promise<Catalog> {
  const res = await fetch(`/api/shops/${encodeURIComponent(id)}/catalog`);
  if (!res.ok) throw new Error(`catalogue of ${id}: ${res.status}`);
  return (await res.json()) as Catalog;
}

/** Shop list or app, and which shop: `?pick` asks again, `?shop=<id>` opens that shop, else the one kept while it is open. */
export function startShop(search: string, stored: string | null, shops: ShopCard[]): { show: 'picker' } | { show: 'app'; shopId: string } {
  const q = new URLSearchParams(search);
  if (q.has('pick')) return { show: 'picker' };
  const open = (id: string | null): id is string => !!id && shops.some((s) => s.id === id);
  const asked = q.get('shop');
  if (asked) return open(asked) ? { show: 'app', shopId: asked } : { show: 'picker' };
  return open(stored) ? { show: 'app', shopId: stored } : { show: 'picker' };
}

export type Boot = { at: 'offline' } | { at: 'picker'; shops: ShopCard[]; failed?: true } | { at: 'app'; shopId: string; catalog: Catalog };

interface BootDeps {
  /** The build has a back office server (the dev server); the test link's static build has none. */
  serverExpected: boolean;
  loadShops: () => Promise<ShopCard[]>;
  loadCatalog: (id: string) => Promise<Catalog>;
}

/** What the app opens on. `?demo` (the audits and shots): the sample shop as built in, server or not. */
export async function boot(search: string, stored: string | null, d: BootDeps): Promise<Boot> {
  if (!d.serverExpected || new URLSearchParams(search).has('demo')) return { at: 'app', shopId: 'sample', catalog: demoCatalog };
  let shops: ShopCard[];
  try {
    shops = await d.loadShops();
  } catch {
    return { at: 'offline' };
  }
  const start = startShop(search, stored, shops);
  return start.show === 'picker' ? { at: 'picker', shops } : openShop(start.shopId, shops, d);
}

/** One shop's catalogue; one that will not load sends the customer back to the list, told so. */
export async function openShop(id: string, shops: ShopCard[], d: Pick<BootDeps, 'loadCatalog'>): Promise<Boot> {
  try {
    return { at: 'app', shopId: id, catalog: await d.loadCatalog(id) };
  } catch {
    return { at: 'picker', shops, failed: true };
  }
}
