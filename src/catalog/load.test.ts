import { afterEach, describe, expect, test, vi } from 'vitest';
import type { ShopCard } from './backoffice';
import { demoCatalog } from './demo';
import { boot, loadShops, startShop } from './load';

const shops: ShopCard[] = [
  { id: 'tk', name: 'TK', address: '', features: [], types: ['ceramic'] },
  { id: 'sample', name: 'ตัวอย่าง', address: '', features: [], types: ['ceramic'] },
];

describe('which shop the app opens in', () => {
  test('?demo: the sample shop as built in, server or not (the audits and shots run on it)', async () => {
    expect(await boot('?demo', 'tk', { serverExpected: true, loadShops: async () => shops, loadCatalog: () => Promise.reject(new Error('not called')) })).toMatchObject({ at: 'app', shopId: 'sample' });
  });

  test('?pick: the shop list, even with a shop kept', () => {
    expect(startShop('?pick', 'tk', shops)).toEqual({ show: 'picker' });
  });

  test('?shop=: that shop, if it is one', () => {
    expect(startShop('?shop=sample', 'tk', shops)).toEqual({ show: 'app', shopId: 'sample' });
    expect(startShop('?shop=gone', null, shops)).toEqual({ show: 'picker' });
  });

  test('the shop picked last time, while it is still open', () => {
    expect(startShop('', 'tk', shops)).toEqual({ show: 'app', shopId: 'tk' });
    expect(startShop('', 'closed', shops)).toEqual({ show: 'picker' });
  });

  test('first time: the shop list', () => {
    expect(startShop('', null, shops)).toEqual({ show: 'picker' });
  });
});

describe('asking for the shops', () => {
  afterEach(() => vi.unstubAllGlobals());

  test('no server answering: an error, not a quiet empty list', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('failed')));
    await expect(loadShops()).rejects.toThrow();
  });

  test('a page instead of JSON: an error', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } })));
    await expect(loadShops()).rejects.toThrow();
  });

  test('the server\'s list', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(Response.json(shops)));
    expect(await loadShops()).toEqual(shops);
  });
});

describe('opening the app (code review I3, I4: a server that stumbles never wipes the plan or leaves a blank screen)', () => {
  const ok = { serverExpected: true, loadShops: async () => shops, loadCatalog: async () => ({ ...demoCatalog, shop: { ...demoCatalog.shop, id: 'tk' } }) };

  test('a build with no server (the test link): the sample shop, nothing asked of a server', async () => {
    const b = await boot('', null, { ...ok, serverExpected: false, loadShops: () => Promise.reject(new Error('not called')) });
    expect(b).toMatchObject({ at: 'app', shopId: 'sample' });
  });

  test('the server not answering: an offline screen, not the sample shop (which would clear the plan\'s tiles)', async () => {
    expect(await boot('', 'tk', { ...ok, loadShops: () => Promise.reject(new TypeError('failed')) })).toEqual({ at: 'offline' });
  });

  test('the shop will not open: back to the list, saying so', async () => {
    expect(await boot('', 'tk', { ...ok, loadCatalog: () => Promise.reject(new Error('500')) })).toEqual({ at: 'picker', shops, failed: true });
  });

  test('the kept shop opens with its catalogue', async () => {
    expect(await boot('', 'tk', ok)).toMatchObject({ at: 'app', shopId: 'tk', catalog: { shop: { id: 'tk' } } });
  });
});
