import { describe, expect, test } from 'vitest';
import type { Person } from '../src/catalog/backoffice';
import { actingShop, can, personFrom } from './access';
import { migrate, openDb } from './db';
import { seedIfEmpty } from './seed';

const sp: Person = { id: 'sp', name: 'SP', role: 'sp' };
const owner: Person = { id: 'o', name: 'O', role: 'owner', shopId: 'tk' };
const staff: Person = { id: 's', name: 'S', role: 'staff', shopId: 'tk' };

describe('who may do what (the server checks, not the buttons)', () => {
  test('staff edit their shop\'s products, not its formulas or details', () => {
    expect(can(staff, 'products:edit', 'tk')).toBe(true);
    expect(can(staff, 'shop:read', 'tk')).toBe(true);
    expect(can(staff, 'formulas:edit', 'tk')).toBe(false);
    expect(can(staff, 'shop:edit', 'tk')).toBe(false);
  });

  test('an owner does everything in their own shop and nothing in another', () => {
    for (const a of ['shop:read', 'shop:edit', 'products:edit', 'formulas:edit'] as const) {
      expect(can(owner, a, 'tk')).toBe(true);
      expect(can(owner, a, 'sample')).toBe(false);
    }
  });

  test('SP staff do everything in every shop', () => {
    for (const a of ['shop:read', 'shop:edit', 'products:edit', 'formulas:edit'] as const) expect(can(sp, a, 'sample')).toBe(true);
  });

  test('only SP choose the shop they act for; shop people always act for their own', () => {
    expect(actingShop(sp, 'sample')).toBe('sample');
    expect(actingShop(sp, null)).toBeNull();
    expect(actingShop(owner, 'sample')).toBe('tk');
    expect(actingShop(staff, null)).toBe('tk');
  });

  test('no cookie, or one for nobody: the SP person', () => {
    const db = openDb(':memory:');
    migrate(db);
    seedIfEmpty(db, process.cwd());
    expect(personFrom(db, undefined).role).toBe('sp');
    expect(personFrom(db, 'nobody').role).toBe('sp');
    expect(personFrom(db, 'tk-staff')).toEqual({ id: 'tk-staff', name: 'พนักงาน TK Homebase', role: 'staff', shopId: 'tk-homebase' });
  });
});

test('only SP staff set the design settings, whatever shop is named', () => {
  expect(can(sp, 'settings:edit', '')).toBe(true);
  expect(can(owner, 'settings:edit', 'tk')).toBe(false);
  expect(can(staff, 'settings:edit', 'tk')).toBe(false);
});
