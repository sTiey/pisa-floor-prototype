/*
 * The back office database, one migration per step (PRAGMA user_version counts them). Never edit a
 * migration that has run on a real database: add the next one (spec 2026-12-12 §13.1, the data must survive).
 */

import type { DatabaseSync } from 'node:sqlite';
import { recolorWithoutPhotos } from './repo';
import { addWalls, fillSettings } from './seed';

/** A migration: SQL, or a step in code for what SQL cannot work out (`root`: the project's folder). */
export type Migration = string | ((db: DatabaseSync, root: string) => void);

export const MIGRATIONS: Migration[] = [
  `
  CREATE TABLE persons (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('sp', 'owner', 'staff')),
    shop_id TEXT
  );
  CREATE TABLE shops (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    logo TEXT,
    address TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    line TEXT,
    lat REAL,
    lng REAL,
    features TEXT NOT NULL DEFAULT '[]',
    vat_included INTEGER NOT NULL DEFAULT 1,
    terms TEXT NOT NULL DEFAULT '{"minimumLaborThb":0,"deliveryThb":0,"freeDeliveryFromThb":0}',
    status TEXT NOT NULL DEFAULT 'active',
    starts TEXT,
    expires TEXT
  );
  CREATE TABLE shop_supplies (
    shop_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    name TEXT NOT NULL,
    unit TEXT NOT NULL,
    length_mm REAL,
    bag_kg REAL,
    price_thb REAL NOT NULL,
    PRIMARY KEY (shop_id, kind)
  );
  CREATE TABLE shop_grout (
    shop_id TEXT NOT NULL,
    id TEXT NOT NULL,
    name TEXT NOT NULL,
    hex TEXT NOT NULL,
    sort INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (shop_id, id)
  );
  CREATE TABLE shop_formulas (
    shop_id TEXT NOT NULL,
    material_type TEXT NOT NULL,
    overrides TEXT NOT NULL,
    PRIMARY KEY (shop_id, material_type)
  );
  CREATE TABLE brands (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    tagline TEXT,
    color TEXT,
    logo TEXT,
    cover TEXT
  );
  CREATE TABLE material_types (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    used_on TEXT NOT NULL,
    formula TEXT NOT NULL,
    sort INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE products (
    id TEXT PRIMARY KEY,
    owner TEXT NOT NULL,
    brand_id TEXT NOT NULL,
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    material_type TEXT NOT NULL,
    used_on TEXT NOT NULL,
    look TEXT NOT NULL,
    length_mm REAL NOT NULL,
    width_mm REAL NOT NULL,
    thickness_mm REAL NOT NULL,
    pcs_per_box REAL NOT NULL,
    m2_per_box REAL NOT NULL,
    list_price_thb REAL NOT NULL,
    price_unit TEXT NOT NULL,
    rectified INTEGER NOT NULL,
    finish TEXT NOT NULL,
    faces INTEGER NOT NULL,
    joint_mm REAL NOT NULL,
    texture TEXT NOT NULL,
    maps TEXT,
    rules TEXT,
    card_image TEXT,
    status TEXT NOT NULL,
    issues TEXT NOT NULL DEFAULT '[]',
    source TEXT,
    updated TEXT NOT NULL,
    UNIQUE (owner, brand_id, code)
  );
  CREATE TABLE product_faces (
    product_id TEXT NOT NULL,
    face INTEGER NOT NULL,
    file TEXT NOT NULL,
    PRIMARY KEY (product_id, face)
  );
  CREATE TABLE listings (
    id TEXT PRIMARY KEY,
    shop_id TEXT NOT NULL,
    product_id TEXT NOT NULL,
    price_thb REAL NOT NULL,
    stock TEXT NOT NULL DEFAULT 'in',
    lead_days INTEGER NOT NULL DEFAULT 0,
    spare_percent REAL,
    status TEXT NOT NULL,
    updated TEXT NOT NULL,
    UNIQUE (shop_id, product_id)
  );
  CREATE TABLE changes (
    id INTEGER PRIMARY KEY,
    at TEXT NOT NULL,
    person_id TEXT NOT NULL,
    shop_id TEXT,
    entity TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    field TEXT NOT NULL,
    before TEXT,
    after TEXT
  );
  `,
  // 2026-12-14: products with no photo drawn in the colour their name says (UX review 4: a black tile showed light grey)
  (db) => recolorWithoutPhotos(db),
  // 2026-12-19: what else goes on walls (boards, wallpaper, paint): what it is sold in, how its face stands out, and
  // how far a strip, a tube or a can sold with it goes
  `
  ALTER TABLE products ADD COLUMN pack TEXT;
  ALTER TABLE products ADD COLUMN relief TEXT;
  ALTER TABLE shop_supplies ADD COLUMN covers REAL;
  ALTER TABLE shop_supplies ADD COLUMN source TEXT;
  `,
  (db, root) => addWalls(db, root),
  // 2026-12-21: SP's design settings: the platform's own numbers (how long a quote holds)
  `
  CREATE TABLE platform_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  `,
  // and the numbers each kind's formula set now carries, where a row has not got them
  (db) => fillSettings(db),
];
