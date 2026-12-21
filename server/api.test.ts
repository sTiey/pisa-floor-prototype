import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { browser, testServer } from './testServer';

let t: Awaited<ReturnType<typeof testServer>>;
beforeAll(async () => {
  t = await testServer();
});
afterAll(() => t.close());

const json = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

describe('people and acting as one (the stand-in for Pisa\'s login)', () => {
  test('lists the four people', async () => {
    const res = await fetch(`${t.url}/api/people`);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { id: string }[]).map((p) => p.id).sort()).toEqual(['sample-owner', 'sp', 'tk-owner', 'tk-staff']);
  });

  test('acting as someone sticks, like a sign-in', async () => {
    const go = browser(t.url);
    expect(((await (await go("/api/me")).json()) as { role: string }).role).toBe('sp');
    expect((await go('/api/me', json({ personId: 'tk-staff' }))).status).toBe(200);
    expect(await (await go('/api/me')).json()).toMatchObject({ id: 'tk-staff', role: 'staff', shopId: 'tk-homebase' });
  });

  test('a path that is not the back office\'s is passed on', async () => {
    expect((await fetch(`${t.url}/nope`)).status).toBe(404);
  });
});

const put = (body: unknown): RequestInit => ({ method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const as = async (id: string) => {
  const go = browser(t.url);
  await go('/api/me', json({ personId: id }));
  return go;
};
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]);
const ownInput = {
  code: 'API-1', name: 'ของร้าน', brandName: 'ร้านทำเอง', materialType: 'ceramic', usedOn: 'floor', look: 'plain',
  lengthMm: 600, widthMm: 600, thicknessMm: 9, pcsPerBox: 4, m2PerBox: 1.44, priceThb: 400, priceUnit: 'box',
  rectified: true, finish: 'matte', faces: 1, jointMm: 2,
};

describe('the customer side', () => {
  test('the shop list and a shop\'s catalogue', async () => {
    const shops = (await (await fetch(`${t.url}/api/shops`)).json()) as { id: string }[];
    expect(shops.map((s) => s.id)).toEqual(expect.arrayContaining(['sample', 'tk-homebase']));
    const c = (await (await fetch(`${t.url}/api/shops/tk-homebase/catalog`)).json()) as { products: unknown[] };
    expect(c.products.length).toBeGreaterThan(0);
    expect((await fetch(`${t.url}/api/shops/nope/catalog`)).status).toBe(404);
  });
});

describe('the back office: the server checks every right', () => {
  test('TK staff change a price; not the formulas, not the shop\'s details', async () => {
    const go = await as('tk-staff');
    const rows = (await (await go('/api/admin/products')).json()) as { listingId: string }[];
    expect((await go(`/api/admin/products/${rows[0].listingId}`, put({ listing: { priceThb: 600 } }))).status).toBe(200);
    expect((await go('/api/admin/formulas', put({}))).status).toBe(403);
    expect((await go('/api/admin/shop', put({ name: 'x', address: '', phone: '', features: [] }))).status).toBe(403);
  });

  test('a shop owner asking for another shop still gets their own', async () => {
    const go = await as('tk-owner');
    const rows = (await (await go('/api/admin/products?shop=sample')).json()) as { listingId: string }[];
    expect(rows.every((r) => r.listingId.startsWith('l-tk-homebase-'))).toBe(true);
  });

  test('SP pick the shop they act for, and must pick one', async () => {
    const go = await as('sp');
    const rows = (await (await go('/api/admin/products?shop=sample')).json()) as { listingId: string }[];
    expect(rows.every((r) => r.listingId.startsWith('l-sample-'))).toBe(true);
    expect((await go('/api/admin/products')).status).toBe(400);
  });

  test('a shop changes only the shop\'s side of a Library product, and only its own photos', async () => {
    const go = await as('tk-owner');
    const rows = (await (await go('/api/admin/products')).json()) as { listingId: string; source: string; product: { id: string } }[];
    const lib = rows.find((r) => r.source === 'library')!;
    expect((await go(`/api/admin/products/${lib.listingId}`, put({ input: ownInput }))).status).toBe(403);
    expect((await go(`/api/admin/faces/${lib.product.id}/1`, { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: jpeg })).status).toBe(403);
    const own = (await (await go('/api/admin/products', json({ input: ownInput }))).json()) as { product: { id: string } };
    const up = await go(`/api/admin/faces/${own.product.id}/1?avg=%23aabbcc`, { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: jpeg });
    expect(up.status).toBe(200);
    const { url } = (await up.json()) as { url: string };
    const img = await fetch(t.url + url);
    expect(img.status).toBe(200);
    expect(img.headers.get('content-type')).toBe('image/jpeg');
  });

  test('a replaced or removed photo leaves no file behind', async () => {
    const go = await as('tk-owner');
    const own = (await (await go('/api/admin/products', json({ input: { ...ownInput, code: 'API-2' } }))).json()) as { product: { id: string } };
    const put1 = (await (await go(`/api/admin/faces/${own.product.id}/1`, { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: jpeg })).json()) as { url: string };
    await go(`/api/admin/faces/${own.product.id}/1`, { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: jpeg });
    expect((await fetch(t.url + put1.url)).status).toBe(404);
    const put3 = (await (await go(`/api/admin/faces/${own.product.id}/2`, { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: jpeg })).json()) as { url: string };
    await go(`/api/admin/faces/${own.product.id}/2`, { method: 'DELETE' });
    expect((await fetch(t.url + put3.url)).status).toBe(404);
  });

  test('an upload path cannot reach outside the upload folder; too big is refused', async () => {
    expect((await fetch(`${t.url}/uploads/..%2Fbackoffice.db`)).status).toBe(404);
    expect((await fetch(`${t.url}/uploads/nothing.jpg`)).status).toBe(404);
    const go = await as('sp');
    const big = Buffer.alloc(8 * 1024 * 1024 + 10);
    expect((await go('/api/admin/faces/b-walnut-20120/1?shop=sample', { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: big })).status).toBe(413);
  });
});

describe('importing through the API', () => {
  test('shop staff preview and confirm a sheet', async () => {
    const go = await as('tk-staff');
    const rows = [{ รหัสสินค้า: 'IMP-1', ชื่อสินค้า: 'นำเข้า', แบรนด์: 'ร้านทำเอง', ชนิดวัสดุ: 'ceramic', 'ยาว (มม.)': '600', 'กว้าง (มม.)': '600', 'แผ่น/กล่อง': '4', 'ราคา (บาท)': '300' }];
    const pre = await go('/api/admin/import/preview', json({ rows }));
    expect(pre.status).toBe(200);
    expect(((await pre.json()) as { add: unknown[] }).add).toHaveLength(1);
    const done = await go('/api/admin/import/commit', json({ rows, useLibrary: [] }));
    expect(await done.json()).toEqual({ added: 1, updated: 0, pulled: 0 });
  });
});

describe('SP\'s design settings (/api/sp/settings)', () => {
  test('a shop owner can neither read nor set them, and nothing changes', async () => {
    const go = await as('tk-owner');
    expect((await go('/api/sp/settings')).status).toBe(403);
    const sp = await as('sp');
    const page = await (await sp('/api/sp/settings')).json();
    const body = { types: { ceramic: { ...page.types[0].formula, sparePercent: 12 } }, platform: page.platform };
    expect((await go('/api/sp/settings', put(body))).status).toBe(403);
    expect((await (await sp('/api/sp/settings')).json()).types[0].formula.sparePercent).toBe(page.types[0].formula.sparePercent);
  });

  test('SP: a small tile bigger than a large one is refused with 400; a good value saves', async () => {
    const sp = await as('sp');
    const page = await (await sp('/api/sp/settings')).json();
    const c = page.types.find((t: { id: string }) => t.id === 'ceramic').formula;
    const bad = { types: { ceramic: { ...c, sizes: { ...c.sizes, smallMaxMm: 700 } } }, platform: page.platform };
    expect((await sp('/api/sp/settings', put(bad))).status).toBe(400);
    const good = { types: { ceramic: { ...c, groutFactor: 2 } }, platform: page.platform };
    const res = await sp('/api/sp/settings', put(good));
    expect(res.status).toBe(200);
    expect((await res.json()).types.find((t: { id: string }) => t.id === 'ceramic').formula.groutFactor).toBe(2);
  });
});
