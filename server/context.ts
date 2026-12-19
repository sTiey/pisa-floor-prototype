import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { backupDb, migrate, openDb } from './db';
import { seedIfEmpty } from './seed';

export interface ServerCtx {
  db: DatabaseSync;
  uploadsDir: string;
  root: string;
}

const KEY = '__pisaBackoffice';

/**
 * The back office's database and upload folder, opened once per dev server (kept on globalThis: the server
 * modules are loaded again when they change). BACKOFFICE_DB / BACKOFFICE_UPLOADS point elsewhere for a trial.
 */
export function getContext(root: string): ServerCtx {
  const g = globalThis as unknown as Record<string, ServerCtx | undefined>;
  if (g[KEY]) return g[KEY];
  const file = process.env.BACKOFFICE_DB ?? path.join(root, 'data/backoffice.db');
  const uploadsDir = process.env.BACKOFFICE_UPLOADS ?? path.join(root, 'data/uploads');
  mkdirSync(path.dirname(file), { recursive: true });
  mkdirSync(uploadsDir, { recursive: true });
  const had = existsSync(file);
  const db = openDb(file);
  // a copy each time the back office opens, before any migration touches it: the newest 20 kept (code review I1)
  if (had) backupDb(db, path.join(path.dirname(file), 'backups'), 20);
  migrate(db, root);
  seedIfEmpty(db, root);
  return (g[KEY] = { db, uploadsDir, root });
}
