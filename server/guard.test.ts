import { describe, expect, test } from 'vitest';
import { guard, type GuardReq } from './guard';

const local = (over: Partial<GuardReq> = {}): GuardReq => ({ method: 'GET', path: '/', remote: '127.0.0.1', headers: { host: 'localhost:5190' }, allowLan: false, ...over });
const lan = (over: Partial<GuardReq> = {}) => local({ remote: '192.168.1.40', headers: { host: '192.168.1.85:5190' }, ...over });

describe('what the dev server lets through (real use on a shared Wi-Fi, no sign-in until Pisa\'s)', () => {
  test('the database, the plan workspace and the docs are never served, to anyone', () => {
    for (const path of ['/@fs/Users/x/pisa/data/backoffice.db', '/data/backoffice.db', '/data/backoffice.db-wal', '/data/reference_catalog.csv', '/.superpowers/sdd/x/progress.md', '/docs/x.md', '/server/repo.ts', '/CLAUDE.md'])
      expect(guard(local({ path }))?.status, path).toBe(404);
  });

  test('a phone on the Wi-Fi gets the customer app, the shop list, catalogues and pictures', () => {
    for (const path of ['/', '/src/main.tsx', '/api/shops', '/api/shops/tk/catalog', '/uploads/a.jpg', '/textures/wood/color.jpg']) expect(guard(lan({ path })), path).toBeNull();
  });

  test('the back office only on the machine running it', () => {
    for (const r of [lan({ path: '/admin' }), lan({ path: '/admin.html' }), lan({ path: '/api/admin/products' }), lan({ path: '/api/people' }), lan({ method: 'POST', path: '/api/me' }), lan({ path: '/src/admin/main.tsx' })])
      expect(guard(r)?.status, r.path).toBe(403);
    expect(guard(local({ path: '/admin' }))).toBeNull();
    expect(guard(local({ path: '/api/admin/products' }))).toBeNull();
  });

  test('BACKOFFICE_LAN lets the Wi-Fi into the back office too', () => {
    expect(guard(lan({ path: '/api/admin/products', allowLan: true }))).toBeNull();
  });

  test('a page from another site cannot write through the browser (cross-site, or a host name that is not this machine)', () => {
    const write = (headers: Record<string, string>) => local({ method: 'POST', path: '/api/admin/products', headers: { host: 'localhost:5190', 'content-type': 'application/json', ...headers } });
    expect(guard(write({ 'sec-fetch-site': 'cross-site' }))?.status).toBe(403);
    expect(guard(write({ origin: 'https://evil.example' }))?.status).toBe(403);
    expect(guard(write({ host: 'evil.example:5190' }))?.status).toBe(403);
    expect(guard(write({ origin: 'null' }))?.status).toBe(403);
    expect(guard(write({ 'sec-fetch-site': 'same-origin', origin: 'http://localhost:5190' }))).toBeNull();
  });

  test('a write must say what it sends: JSON, or a JPEG for a picture', () => {
    const w = (ct: string, path = '/api/admin/products') => local({ method: 'POST', path, headers: { host: 'localhost:5190', 'content-type': ct } });
    expect(guard(w('text/plain'))?.status).toBe(415);
    expect(guard(w('application/json; charset=utf-8'))).toBeNull();
    expect(guard(w('image/jpeg', '/api/admin/faces/p/1'))).toBeNull();
    expect(guard(local({ method: 'DELETE', path: '/api/admin/faces/p/1', headers: { host: 'localhost:5190' } }))).toBeNull();
  });
});

test('SP\'s design settings are the back office too: not from the Wi-Fi', () => {
  expect(guard(lan({ path: '/api/sp/settings' }))?.status).toBe(403);
  expect(guard(local({ path: '/api/sp/settings' }))).toBeNull();
});

test('a path written another way is the same path: no way round the Wi-Fi rule (review 2026-12-21)', () => {
  for (const path of ['/api/./sp/settings', '/api/%2e/sp/settings', '/api/x/../sp/settings', '/api\\sp\\settings', '/api/./admin/products', '/API/SP/settings'])
    expect(guard(lan({ path }))?.status, path).toBe(403);
  expect(guard(lan({ method: 'PUT', path: '/api/./sp/settings', headers: { host: '192.168.1.85:5190', 'content-type': 'application/json' } }))?.status).toBe(403);
});

test('doubled slashes do not hide the database or the back office', () => {
  expect(guard(local({ path: '//data/backoffice.db' }))?.status).toBe(404);
  expect(guard(lan({ path: '//api/sp/settings' }))?.status).toBe(403);
});
