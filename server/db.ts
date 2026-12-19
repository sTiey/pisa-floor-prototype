import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { MIGRATIONS } from './schema';

/**
 * The back office database file (or ':memory:' in the tests). Everything stays in the one file (no write-ahead
 * log a copy of the file would miss, code review I1); a second process (an audit's dev server) waits its turn.
 */
export function openDb(file: string): DatabaseSync {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = DELETE; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  return db;
}

/** Runs the migrations this database has not had yet, each in one transaction. */
export function migrate(db: DatabaseSync, root = process.cwd()): void {
  const at = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
  for (let v = at; v < MIGRATIONS.length; v++) {
    db.exec('BEGIN');
    try {
      const m = MIGRATIONS[v];
      if (typeof m === 'string') db.exec(m);
      else m(db, root);
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
}

/** A whole copy of the database as `backoffice-<stamp>.db` in `dir`; only the newest `keep` are kept. */
export function backupDb(db: DatabaseSync, dir: string, keep: number, stamp = new Date().toISOString().replace(/[:.]/g, '-')): string {
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `backoffice-${stamp}.db`);
  db.prepare('VACUUM INTO ?').run(file);
  const all = readdirSync(dir).filter((f) => /^backoffice-.*\.db$/.test(f)).sort();
  for (const old of all.slice(0, Math.max(0, all.length - keep))) rmSync(path.join(dir, old), { force: true });
  return file;
}

export { tx } from './tx';
