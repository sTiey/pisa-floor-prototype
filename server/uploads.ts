import { randomBytes } from 'node:crypto';
import { createReadStream, existsSync, rmSync, writeFileSync } from 'node:fs';
import type { ServerResponse } from 'node:http';
import path from 'node:path';

/** Pictures the back office receives (face photos, card shots, logos), kept as files beside the database. */

const SAFE = /^[A-Za-z0-9._-]+$/;

/** Writes the bytes as `<prefix>-<random>.jpg` and gives back the file's name. */
export function saveUpload(dir: string, prefix: string, bytes: Buffer): string {
  const name = `${prefix.replace(/[^A-Za-z0-9_-]+/g, '-')}-${randomBytes(4).toString('hex')}.jpg`;
  writeFileSync(path.join(dir, name), bytes);
  return name;
}

/** Sends a saved picture; false for a name that is not one (or reaches outside the folder). */
export function sendUpload(res: ServerResponse, dir: string, name: string): boolean {
  if (!SAFE.test(name) || name.includes('..')) return false;
  const file = path.join(dir, name);
  if (!existsSync(file)) return false;
  res.statusCode = 200;
  res.setHeader('content-type', 'image/jpeg');
  res.setHeader('cache-control', 'public, max-age=31536000, immutable');
  createReadStream(file).pipe(res);
  return true;
}

/** Takes away a picture no longer used (a replaced photo, card or logo). */
export function dropUpload(dir: string, name: string | null): void {
  if (name && SAFE.test(name) && !name.includes('..')) rmSync(path.join(dir, name), { force: true });
}
