import { mkdtempSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { handle } from './api';
import type { ServerCtx } from './context';
import { migrate, openDb } from './db';
import { seedIfEmpty } from './seed';

/** A seeded in-memory back office on a free port, for the API tests. */
export async function testServer(): Promise<{ url: string; ctx: ServerCtx; close: () => Promise<void> }> {
  const db = openDb(':memory:');
  migrate(db);
  const root = process.cwd();
  seedIfEmpty(db, root);
  const ctx: ServerCtx = { db, root, uploadsDir: mkdtempSync(path.join(tmpdir(), 'pisa-uploads-')) };
  const server: Server = createServer((req, res) => {
    handle(req, res, ctx).then((done) => {
      if (!done) {
        res.statusCode = 404;
        res.end();
      }
    });
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const { port } = server.address() as { port: number };
  return { url: `http://127.0.0.1:${port}`, ctx, close: () => new Promise((ok) => server.close(() => ok())) };
}

/** A fetch that keeps the back office cookie, like a browser. */
export function browser(url: string) {
  let cookie = '';
  return async (pathname: string, init: RequestInit = {}) => {
    const res = await fetch(url + pathname, { ...init, headers: { ...(init.headers as Record<string, string>), ...(cookie ? { cookie } : {}) } });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return res;
  };
}
