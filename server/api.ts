import type { IncomingMessage, ServerResponse } from 'node:http';
import type { FormulaSave, ListingPatch, Person, ProductInput, ShopEdit } from '../src/catalog/backoffice';
import type { SettingsSave } from '../src/catalog/settings';
import { actingShop, can, listPeople, personFrom, type Action } from './access';
import type { ServerCtx } from './context';
import { cookieOf, HttpError, match, readBytes, readJson, send } from './http';
import {
  catalogFor,
  getFormulas,
  getSettings,
  getShop,
  listLibrary,
  listListings,
  listShops,
  patchListing,
  productOwner,
  pullFromLibrary,
  RepoError,
  saveFormulas,
  saveSettings,
  saveOwnProduct,
  saveShop,
  setCard,
  setFace,
  setShopLogo,
  uploadUrl,
} from './repo';
import { commitImport, previewImport } from './importRows';
import { dropUpload, saveUpload, sendUpload } from './uploads';

export { getContext } from './context';

/*
 * The back office's API (spec 2026-12-12 §12). Every route reads and writes through repo.ts; who is asking
 * comes from the "acting as" cookie (no sign-in until Pisa's), and every /api/admin route checks their right
 * to the shop it works on. Returns false for a path it does not serve.
 */

const AS = 'pisa-as';
const MAX_IMAGE = 8 * 1024 * 1024;

export async function handle(req: IncomingMessage, res: ServerResponse, ctx: ServerCtx): Promise<boolean> {
  const url = new URL(req.url ?? '/', 'http://x');
  const path = url.pathname;
  if (!path.startsWith('/api/') && !path.startsWith('/uploads/')) return false;
  const method = req.method ?? 'GET';
  const { db } = ctx;
  try {
    if (method === 'GET' && path.startsWith('/uploads/')) {
      let name = '';
      try {
        name = decodeURIComponent(path.slice('/uploads/'.length));
      } catch {
        /* a broken name: not one of ours */
      }
      return sendUpload(res, ctx.uploadsDir, name) || done(res, 404);
    }
    const me = personFrom(db, cookieOf(req, AS));

    // ---- who is acting
    if (method === 'GET' && path === '/api/people') return done(res, 200, listPeople(db));
    if (method === 'GET' && path === '/api/me') return done(res, 200, me);
    if (method === 'POST' && path === '/api/me') {
      const { personId } = await readJson<{ personId: string }>(req);
      const who = personFrom(db, personId);
      res.setHeader('set-cookie', `${AS}=${encodeURIComponent(who.id)}; Path=/; SameSite=Lax`);
      return done(res, 200, who);
    }

    // ---- the customer's app
    if (method === 'GET' && path === '/api/shops') return done(res, 200, listShops(db));
    let m = match('/api/shops/:id/catalog', path);
    if (method === 'GET' && m) {
      const c = catalogFor(db, m.id);
      return c ? done(res, 200, c) : done(res, 404, { error: 'no such shop' });
    }

    // ---- SP's design settings: every shop's at once, no shop of their own
    if (path === '/api/sp/settings') {
      if (!can(me, 'settings:edit', '')) throw new HttpError(403, 'no right');
      if (method === 'GET') return done(res, 200, getSettings(db));
      if (method === 'PUT') return saveSettings(db, me, await readJson<SettingsSave>(req)), done(res, 200, getSettings(db));
    }

    // ---- the back office: everything works on one shop, the person's right to it checked first
    if (!path.startsWith('/api/admin/')) return done(res, 404, { error: 'not found' });
    const shopId = actingShop(me, url.searchParams.get('shop'));
    if (!shopId) throw new HttpError(400, 'which shop?');
    const need = (a: Action) => {
      if (!can(me, a, shopId)) throw new HttpError(403, 'no right');
    };

    if (path === '/api/admin/shop') {
      if (method === 'GET') return need('shop:read'), done(res, 200, getShop(db, shopId));
      if (method === 'PUT') return need('shop:edit'), saveShop(db, me, shopId, await readJson<ShopEdit>(req)), done(res, 200, getShop(db, shopId));
    }
    if (method === 'PUT' && path === '/api/admin/shop/logo') {
      need('shop:edit');
      const file = saveUpload(ctx.uploadsDir, `logo-${shopId}`, await readBytes(req, MAX_IMAGE));
      dropUpload(ctx.uploadsDir, setShopLogo(db, me, shopId, file));
      return done(res, 200, { url: uploadUrl(file) });
    }
    if (path === '/api/admin/products') {
      if (method === 'GET') return need('shop:read'), done(res, 200, listListings(db, shopId));
      if (method === 'POST') {
        need('products:edit');
        const { input } = await readJson<{ input: ProductInput }>(req);
        return done(res, 200, saveOwnProduct(db, me, shopId, input));
      }
    }
    m = match('/api/admin/products/:id', path);
    if (method === 'PUT' && m) {
      need('products:edit');
      const body = await readJson<{ input?: ProductInput; listing?: ListingPatch }>(req);
      let row = body.input ? saveOwnProduct(db, me, shopId, body.input, m.id) : undefined;
      if (body.listing) row = patchListing(db, me, shopId, m.id, body.listing);
      return done(res, 200, row ?? listListings(db, shopId).find((r) => r.listingId === m!.id));
    }
    if (method === 'GET' && path === '/api/admin/library') {
      need('shop:read');
      const q = url.searchParams;
      return done(res, 200, listLibrary(db, shopId, { brandId: q.get('brand') ?? undefined, text: q.get('q') ?? undefined, type: q.get('type') ?? undefined }));
    }
    if (method === 'POST' && path === '/api/admin/library/pull') {
      need('products:edit');
      const { productIds } = await readJson<{ productIds: string[] }>(req);
      return done(res, 200, pullFromLibrary(db, me, shopId, productIds));
    }
    m = match('/api/admin/faces/:product/:face', path) ?? match('/api/admin/card/:product', path);
    if (m && (method === 'PUT' || method === 'DELETE')) {
      mayPicture(me, shopId, productOwner(db, m.product));
      const face = m.face === undefined ? 0 : Number(m.face);
      if (m.face !== undefined && !(Number.isInteger(face) && face >= 1 && face <= 24)) throw new HttpError(400, 'bad face');
      if (method === 'DELETE') return dropUpload(ctx.uploadsDir, setFace(db, m.product, face, null)), done(res, 200, {});
      const file = saveUpload(ctx.uploadsDir, m.face === undefined ? `${m.product}-card` : `${m.product}-${face}`, await readBytes(req, MAX_IMAGE));
      dropUpload(ctx.uploadsDir, m.face === undefined ? setCard(db, m.product, file) : setFace(db, m.product, face, file, url.searchParams.get('avg') ?? undefined));
      return done(res, 200, { url: uploadUrl(file) });
    }
    if (method === 'POST' && path === '/api/admin/import/preview') {
      need('products:edit');
      const { rows } = await readJson<{ rows: Record<string, string>[] }>(req, 16 * 1024 * 1024);
      return done(res, 200, previewImport(db, shopId, rows));
    }
    if (method === 'POST' && path === '/api/admin/import/commit') {
      need('products:edit');
      const { rows, useLibrary } = await readJson<{ rows: Record<string, string>[]; useLibrary: string[] }>(req, 16 * 1024 * 1024);
      return done(res, 200, commitImport(db, me, shopId, rows, useLibrary ?? []));
    }
    if (path === '/api/admin/formulas') {
      if (method === 'GET') return need('shop:read'), done(res, 200, getFormulas(db, shopId));
      if (method === 'PUT') return need('formulas:edit'), saveFormulas(db, me, shopId, await readJson<FormulaSave>(req)), done(res, 200, getFormulas(db, shopId));
    }
    return done(res, 404, { error: 'not found' });
  } catch (e) {
    if (e instanceof HttpError) return done(res, e.status, { error: e.message });
    if (e instanceof RepoError) return done(res, e.code === 'forbidden' ? 403 : e.code === 'not-found' ? 404 : e.code === 'invalid' ? 400 : 409, { error: e.message, code: e.code });
    throw e;
  }
}

/** Photos: a shop's on its own products; the Library's by SP only. */
function mayPicture(me: Person, shopId: string, owner: string | null) {
  if (owner === null) throw new HttpError(404, 'no such product');
  if (owner === 'library' ? me.role !== 'sp' : owner !== shopId || !can(me, 'products:edit', shopId)) throw new HttpError(403, 'no right');
}

function done(res: ServerResponse, status: number, body?: unknown): true {
  send(res, status, body);
  return true;
}
