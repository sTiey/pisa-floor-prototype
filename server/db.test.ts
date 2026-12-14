import { existsSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { backupDb, migrate, openDb } from './db';
import { MIGRATIONS } from './schema';

describe('the back office database', () => {
  test('a new database is brought to the latest version', () => {
    const db = openDb(':memory:');
    migrate(db);
    expect((db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version).toBe(MIGRATIONS.length);
    const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((t) => t.name);
    expect(tables).toEqual(expect.arrayContaining(['persons', 'shops', 'products', 'listings', 'changes', 'material_types']));
  });

  test('migrating again changes nothing', () => {
    const db = openDb(':memory:');
    migrate(db);
    db.prepare("INSERT INTO persons (id, name, role) VALUES ('x', 'x', 'sp')").run();
    migrate(db);
    expect((db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version).toBe(MIGRATIONS.length);
    expect(db.prepare('SELECT count(*) AS n FROM persons').get()).toEqual({ n: 1 });
  });
});

describe('the data survives copies and mistakes (code review I1)', () => {
  test('everything is in the one file: no write-ahead log a copy would miss', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'pisa-db-'));
    const db = openDb(path.join(dir, 'b.db'));
    migrate(db);
    db.prepare("INSERT INTO persons (id, name, role) VALUES ('x', 'x', 'sp')").run();
    expect((db.prepare('PRAGMA journal_mode').get() as { journal_mode: string }).journal_mode).toBe('delete');
    expect(existsSync(path.join(dir, 'b.db-wal'))).toBe(false);
  });

  test('a backup copy is made, and only the newest few are kept', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'pisa-db-'));
    const db = openDb(path.join(dir, 'b.db'));
    migrate(db);
    db.prepare("INSERT INTO persons (id, name, role) VALUES ('x', 'x', 'sp')").run();
    const backups = path.join(dir, 'backups');
    for (let i = 0; i < 4; i++) backupDb(db, backups, 3, `2026-12-14T10-00-0${i}`);
    const files = readdirSync(backups).sort();
    expect(files).toEqual(['backoffice-2026-12-14T10-00-01.db', 'backoffice-2026-12-14T10-00-02.db', 'backoffice-2026-12-14T10-00-03.db']);
    const copy = openDb(path.join(backups, files[2]));
    expect(copy.prepare('SELECT count(*) AS n FROM persons').get()).toEqual({ n: 1 });
  });
});

test('a database made before the colour step gets it once (migration 2)', () => {
  const db = openDb(':memory:');
  db.exec(MIGRATIONS[0] as string);
  db.exec('PRAGMA user_version = 1');
  db.prepare(
    "INSERT INTO products (id, owner, brand_id, code, name, material_type, used_on, look, length_mm, width_mm, thickness_mm, pcs_per_box, m2_per_box, list_price_thb, price_unit, rectified, finish, faces, joint_mm, texture, status, updated) VALUES ('p', 'library', 'b', 'c', 'ดอสก้า ดำ (Dosca Black)', 'ceramic', 'floor', 'plain', 600, 600, 9, 4, 1.44, 100, 'box', 1, 'matte', 1, 2, '{\"kind\":\"cement\",\"base\":\"#d9d6cf\",\"spread\":0.05}', 'live', 'x')",
  ).run();
  migrate(db);
  const t = JSON.parse((db.prepare("SELECT texture FROM products WHERE id = 'p'").get() as { texture: string }).texture);
  expect(t.base).toBe('#2f3033');
  expect((db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version).toBe(MIGRATIONS.length);
});
