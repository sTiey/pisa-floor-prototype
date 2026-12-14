import type { DatabaseSync } from 'node:sqlite';

/** Changes done together or not at all; nests (a savepoint inside another's transaction). */
let depth = 0;
export function tx<T>(db: DatabaseSync, fn: () => T): T {
  const name = `sp${depth++}`;
  db.exec(`SAVEPOINT ${name}`);
  try {
    const out = fn();
    db.exec(`RELEASE ${name}`);
    return out;
  } catch (e) {
    db.exec(`ROLLBACK TO ${name}`);
    db.exec(`RELEASE ${name}`);
    throw e;
  } finally {
    depth--;
  }
}
