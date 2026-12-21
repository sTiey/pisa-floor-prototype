import type { ImportPreview } from '../catalog/importPreview';
import type { FormulaPage, FormulaSave, LibraryRow, ListingPatch, ListingRow, Person, ProductInput, SettingsPage, ShopCard, ShopEdit } from '../catalog/backoffice';
import type { SettingsSave } from '../catalog/settings';

/*
 * The back office screens' calls to its server (server/api.ts). SP staff work for the shop they picked
 * (`?shop=`); a shop's people always for their own (the server decides that, not this file).
 */

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

let acting: string | null = null;
/** The shop SP staff are working for (ignored by the server for a shop's own people). */
export function setActingShop(id: string | null) {
  acting = id;
}

const withShop = (path: string) => (acting ? `${path}${path.includes('?') ? '&' : '?'}shop=${encodeURIComponent(acting)}` : path);

async function call<T>(method: string, path: string, body?: unknown, raw?: Blob): Promise<T> {
  const res = await fetch(withShop(path), {
    method,
    headers: raw ? { 'content-type': 'image/jpeg' } : body === undefined ? undefined : { 'content-type': 'application/json' },
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
  const data = res.headers.get('content-type')?.includes('application/json') ? await res.json() : null;
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string } | null)?.error ?? res.statusText);
  return data as T;
}

export const people = () => call<Person[]>('GET', '/api/people');
export const me = () => call<Person>('GET', '/api/me');
export const actAs = (personId: string) => call<Person>('POST', '/api/me', { personId });
export const shops = () => call<ShopCard[]>('GET', '/api/shops');
export const shop = () => call<ShopEdit>('GET', '/api/admin/shop');
export const saveShop = (e: ShopEdit) => call<ShopEdit>('PUT', '/api/admin/shop', e);
export const uploadLogo = (b: Blob) => call<{ url: string }>('PUT', '/api/admin/shop/logo', undefined, b);
export const listings = () => call<ListingRow[]>('GET', '/api/admin/products');
export const createProduct = (input: ProductInput) => call<ListingRow>('POST', '/api/admin/products', { input });
export const updateListing = (id: string, body: { input?: ProductInput; listing?: ListingPatch }) => call<ListingRow>('PUT', `/api/admin/products/${encodeURIComponent(id)}`, body);
export const library = (q: { brand?: string; q?: string; type?: string } = {}) =>
  call<LibraryRow[]>('GET', `/api/admin/library?${new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][])}`);
export const pull = (productIds: string[]) => call<ListingRow[]>('POST', '/api/admin/library/pull', { productIds });
export const putFace = (productId: string, face: number, b: Blob, avgHex?: string) =>
  call<{ url: string }>('PUT', `/api/admin/faces/${encodeURIComponent(productId)}/${face}${avgHex ? `?avg=${encodeURIComponent(avgHex)}` : ''}`, undefined, b);
export const deleteFace = (productId: string, face: number) => call<object>('DELETE', `/api/admin/faces/${encodeURIComponent(productId)}/${face}`);
export const putCard = (productId: string, b: Blob) => call<{ url: string }>('PUT', `/api/admin/card/${encodeURIComponent(productId)}`, undefined, b);
export const previewImport = (rows: Record<string, string>[]) => call<ImportPreview>('POST', '/api/admin/import/preview', { rows });
export const commitImport = (rows: Record<string, string>[], useLibrary: string[]) =>
  call<{ added: number; updated: number; pulled: number }>('POST', '/api/admin/import/commit', { rows, useLibrary });
export const formulas = () => call<FormulaPage>('GET', '/api/admin/formulas');
export const saveFormulas = (s: FormulaSave) => call<FormulaPage>('PUT', '/api/admin/formulas', s);

/** SP's design settings: every shop's at once, so never sent with a shop (`?shop=`). */
async function bare<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, { method, headers: body === undefined ? undefined : { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = res.headers.get('content-type')?.includes('application/json') ? await res.json() : null;
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string } | null)?.error ?? res.statusText);
  return data as T;
}
export const settings = () => bare<SettingsPage>('GET', '/api/sp/settings');
export const saveSettings = (s: SettingsSave) => bare<SettingsPage>('PUT', '/api/sp/settings', s);
