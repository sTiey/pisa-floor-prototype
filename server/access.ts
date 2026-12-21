import type { DatabaseSync } from 'node:sqlite';
import type { Person } from '../src/catalog/backoffice';

/*
 * Who may do what. Checked by the server on every request, not by hiding buttons (spec 2026-12-12 §3).
 * At the port, the person comes from Pisa's sign-in instead of the "acting as" cookie.
 */

/** `settings:edit`: SP's design settings, every shop's at once (no shop of its own). */
export type Action = 'shop:read' | 'shop:edit' | 'products:edit' | 'formulas:edit' | 'settings:edit';

export function can(p: Person, a: Action, shopId: string): boolean {
  if (p.role === 'sp') return true;
  if (a === 'settings:edit') return false;
  if (p.shopId !== shopId) return false;
  if (p.role === 'owner') return true;
  return a === 'shop:read' || a === 'products:edit';
}

/** The shop a request works on: SP staff pick one (`?shop=`); a shop's people always work on their own. */
export function actingShop(p: Person, asked: string | null): string | null {
  return p.role === 'sp' ? asked : (p.shopId ?? null);
}

interface PersonRow {
  id: string;
  name: string;
  role: Person['role'];
  shop_id: string | null;
}

const toPerson = (r: PersonRow): Person => ({ id: r.id, name: r.name, role: r.role, ...(r.shop_id ? { shopId: r.shop_id } : {}) });

export function listPeople(db: DatabaseSync): Person[] {
  return (db.prepare('SELECT * FROM persons ORDER BY role = \'sp\' DESC, shop_id, role, name').all() as unknown as PersonRow[]).map(toPerson);
}

/** The person the "acting as" cookie names; none or unknown = the first SP person. */
export function personFrom(db: DatabaseSync, id: string | undefined): Person {
  const row = (id && db.prepare('SELECT * FROM persons WHERE id = ?').get(id)) || db.prepare("SELECT * FROM persons WHERE role = 'sp' ORDER BY id LIMIT 1").get();
  return toPerson(row as unknown as PersonRow);
}
